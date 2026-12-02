import datetime
import logging
import time

from accounts.models import Role, User

from .auto_models import AutomationRule, RuleRun
from .comm_models import Communication
from .deal_models import Deal, Pipeline
from .helpers import clean_str
from .models import LEAD_STAGES, Lead, utcnow
from .notify import audit, notify, notify_once, notify_role
from .task_models import Task

logger = logging.getLogger(__name__)

TRIGGERS = {
    "lead_created": {"entity": "lead"},
    "lead_score": {"entity": "lead"},
    "deal_stage_changed": {"entity": "deal"},
    "deal_inactive": {"entity": "deal"},
    "task_overdue": {"entity": "task"},
}
ACTION_ENTITIES = {
    "assign_role": ("lead", "deal"),
    "create_task": ("lead", "deal", "task"),
    "notify_owner": ("lead", "deal", "task"),
    "notify_role": ("lead", "deal", "task"),
    "set_lead_stage": ("lead",),
}
PRIORITIES = ("low", "medium", "high")


# ------------------------------------------------------------- validation
def as_number(value, low, high):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if low <= number <= high else None


def read_min_value(raw):
    value = raw.get("min_value")
    if value in (None, ""):
        return None, None
    number = as_number(value, 0, 1e12)
    if number is None:
        return None, "Minimum value must be a positive number."
    return number, None


def clean_rule(data, company):
    """Validate a rule from the request. Returns (cleaned dict, error message)."""
    name = clean_str(data.get("name"))[:120]
    if not name:
        return None, "Rule name is required."
    trigger = clean_str(data.get("trigger"))
    if trigger not in TRIGGERS:
        return None, "Choose a valid trigger."
    entity = TRIGGERS[trigger]["entity"]
    raw = data.get("config") if isinstance(data.get("config"), dict) else {}
    config = {}

    if trigger == "lead_created":
        source = clean_str(raw.get("source")).lower()[:40]
        if source:
            config["source"] = source
    elif trigger == "lead_score":
        number = as_number(raw.get("min_score"), 0, 99)
        if number is None:
            return None, "Score must be a number from 0 to 99."
        config["min_score"] = int(number)
    elif trigger == "deal_stage_changed":
        stage = clean_str(raw.get("stage"))[:40]
        if stage:
            config["stage"] = stage
        value, error = read_min_value(raw)
        if error:
            return None, error
        if value is not None:
            config["min_value"] = value
    elif trigger == "deal_inactive":
        number = as_number(raw.get("days"), 1, 365)
        if number is None:
            return None, "Days must be a number from 1 to 365."
        config["days"] = int(number)
        value, error = read_min_value(raw)
        if error:
            return None, error
        if value is not None:
            config["min_value"] = value
    elif trigger == "task_overdue":
        priority = clean_str(raw.get("priority")).lower()
        if priority:
            if priority not in PRIORITIES:
                return None, "Priority must be low, medium or high."
            config["priority"] = priority

    raw_actions = data.get("actions")
    if not isinstance(raw_actions, list) or not raw_actions:
        return None, "Add at least one action."
    if len(raw_actions) > 6:
        return None, "A rule can have at most 6 actions."

    actions = []
    for item in raw_actions:
        if not isinstance(item, dict):
            return None, "Invalid action."
        kind = clean_str(item.get("type"))
        if kind not in ACTION_ENTITIES or entity not in ACTION_ENTITIES[kind]:
            return None, f"Action \"{kind}\" cannot be used with this trigger."
        action = {"type": kind}
        if kind in ("assign_role", "notify_role"):
            role = clean_str(item.get("role"))
            if not Role.objects(company=company, name=role).first():
                return None, f"Role \"{role}\" does not exist in your company."
            action["role"] = role
        if kind in ("notify_owner", "notify_role"):
            action["message"] = clean_str(item.get("message"))[:300]
        if kind == "create_task":
            raw_due = item.get("due_days")
            due = 1 if raw_due in (None, "") else as_number(raw_due, 0, 60)
            if due is None:
                return None, "Task due days must be from 0 to 60."
            priority = clean_str(item.get("priority")).lower() or "medium"
            if priority not in PRIORITIES:
                return None, "Task priority is not valid."
            action.update(
                {"title": clean_str(item.get("title"))[:200], "due_days": int(due), "priority": priority}
            )
        if kind == "set_lead_stage":
            stage = clean_str(item.get("stage"))
            if stage not in LEAD_STAGES:
                return None, "Lead stage is not valid."
            action["stage"] = stage
        actions.append(action)

    return (
        {
            "name": name,
            "trigger": trigger,
            "config": config,
            "actions": actions,
            "is_active": bool(data.get("is_active", True)),
        },
        None,
    )


# ----------------------------------------------------------------- engine
def owner_of(kind, entity):
    ref = entity.assignee if kind == "task" else entity.owner
    return ref if hasattr(ref, "full_name") else None


def describe(kind, entity):
    if kind == "lead":
        return entity.name, "/leads"
    if kind == "deal":
        return entity.title, "/pipeline"
    return entity.title, "/tasks"


def pick_user(company, role_name, kind):
    """The active user with this role who currently has the least work of this kind."""
    role = Role.objects(company=company, name=role_name).first()
    if role is None:
        return None
    best, best_load = None, None
    for person in User.objects(company=company, role=role, is_active=True):
        if kind == "lead":
            load = Lead.objects(company=company, owner=person, stage__nin=["converted", "lost"]).count()
        else:
            load = Deal.objects(company=company, owner=person).count()
        if best is None or load < best_load:
            best, best_load = person, load
    return best


def run_action(rule, kind, entity, action):
    company = rule.company
    name, link = describe(kind, entity)
    kind_type = action.get("type")
    fallback = rule.created_by if hasattr(rule.created_by, "full_name") else None
    message = (action.get("message") or "").replace("{name}", name)

    if kind_type == "assign_role":
        person = pick_user(company, action.get("role", ""), kind)
        if person is None:
            return f"Could not assign: no active user with role {action.get('role')}"
        model = Lead if kind == "lead" else Deal
        model.objects(id=entity.id).update_one(set__owner=person)
        entity.owner = person
        notify(company, person, f"New {kind} assigned to you", f"{name} (automation: {rule.name})", link, kind)
        return f"Assigned to {person.full_name}"

    if kind_type == "create_task":
        title = (action.get("title") or "").replace("{name}", name).strip() or f"Follow up: {name}"
        due = utcnow() + datetime.timedelta(days=int(action.get("due_days", 1)))
        assignee = owner_of(kind, entity) or fallback
        task = Task(
            company=company,
            title=title[:200],
            kind="follow_up",
            priority=action.get("priority", "medium"),
            due_at=due,
            assignee=assignee,
            created_by=fallback,
        )
        if kind == "lead":
            task.lead = entity
        else:
            if hasattr(entity.customer, "name"):
                task.customer = entity.customer
            if kind == "task" and hasattr(entity.lead, "name"):
                task.lead = entity.lead
        task.save()
        notify(company, assignee, "New task assigned to you", title, "/tasks", "task")
        return f"Created task \"{title}\""

    if kind_type == "notify_owner":
        person = owner_of(kind, entity) or fallback
        if person is None:
            return "No owner to notify"
        notify(company, person, f"Automation: {rule.name}", message or name, link, "automation")
        return f"Notified {person.full_name}"

    if kind_type == "notify_role":
        count = notify_role(company, action.get("role", ""), f"Automation: {rule.name}", message or name, link, "automation")
        return f"Notified {count} people with role {action.get('role')}"

    if kind_type == "set_lead_stage":
        Lead.objects(id=entity.id).update_one(set__stage=action["stage"])
        entity.stage = action["stage"]
        return f"Moved lead to {action['stage']}"

    return f"Unknown action {kind_type}"


def execute(rule, kind, entity):
    done = []
    for action in rule.actions:
        try:
            done.append(run_action(rule, kind, entity, action))
        except Exception as err:
            logger.exception("automation action failed")
            done.append(f"{action.get('type')} failed ({type(err).__name__})")
    return done


def record(rule, kind, entity, key, done):
    name, _ = describe(kind, entity)
    summary = "; ".join(done)[:500]
    RuleRun(
        company=rule.company,
        rule=rule,
        entity_kind=kind,
        entity_id=str(entity.id),
        entity_name=name[:200],
        key=key,
        summary=summary,
        ran_at=utcnow(),
    ).save()
    AutomationRule.objects(id=rule.id).update_one(inc__run_count=1, set__last_run_at=utcnow())
    audit(rule.company, None, "automation_run", "automation", str(rule.id),
          f"{rule.name} on {name}: {summary}", user_name="Automation")


def matches(rule, entity, ctx):
    cfg = rule.config or {}
    trigger = rule.trigger
    if trigger == "lead_created":
        return not cfg.get("source") or (entity.source or "").lower() == cfg["source"]
    if trigger == "lead_score":
        return entity.stage not in ("converted", "lost") and entity.score > int(cfg.get("min_score", 80))
    if trigger == "deal_stage_changed":
        if cfg.get("stage") and entity.stage != cfg["stage"]:
            return False
        return (entity.value or 0) >= (cfg.get("min_value") or 0)
    if trigger == "deal_inactive":
        last = ctx.get("last", {}).get(str(entity.id))
        if last is None:
            return False
        idle = utcnow() - last
        return idle >= datetime.timedelta(days=int(cfg.get("days", 7))) and (entity.value or 0) >= (cfg.get("min_value") or 0)
    if trigger == "task_overdue":
        if cfg.get("priority") and entity.priority != cfg["priority"]:
            return False
        return entity.status == "open" and entity.due_at is not None and entity.due_at < utcnow()
    return False


def by_id(entity, ctx):
    return str(entity.id)


def apply_rules(company, trigger, entities, key_of=by_id, ctx=None):
    """Run every active rule of this trigger on the entities. Returns how many times rules fired."""
    rules = list(AutomationRule.objects(company=company, trigger=trigger, is_active=True))
    if not rules or not entities:
        return 0
    kind = TRIGGERS[trigger]["entity"]
    ctx = ctx or {}
    fired = 0
    for rule in rules:
        seen = set(RuleRun.objects(rule=rule).scalar("key"))
        for entity in entities:
            try:
                if not matches(rule, entity, ctx):
                    continue
                key = key_of(entity, ctx)
                if key in seen:
                    continue
                seen.add(key)
                record(rule, kind, entity, key, execute(rule, kind, entity))
                fired += 1
            except Exception:
                logger.exception("automation rule %s failed", rule.id)
    return fired


# ------------------------------------------------------------ event hooks
def fire_lead_created(company, lead_id):
    try:
        lead = Lead.objects(company=company, id=lead_id).first()
    except Exception:
        return
    if lead:
        apply_rules(company, "lead_created", [lead])


def fire_deal_stage(company, deal_id, actor):
    try:
        deal = Deal.objects(company=company, id=deal_id).first()
    except Exception:
        return
    if not deal or not deal.history:
        return
    last = deal.history[-1]
    if not last.from_stage or (utcnow() - last.at).total_seconds() > 60:
        return  # creation, or an old move that was not just made
    stamp = f"{deal.id}:{last.at.isoformat()}"
    owner = deal.owner
    if hasattr(owner, "full_name") and actor is not None and str(owner.id) != str(actor.id):
        notify_once(f"dealmove:{stamp}", company, owner, f"Deal updated: {deal.title}",
                    f"Moved to {deal.stage} by {actor.full_name}", "/pipeline", "deal")
    apply_rules(company, "deal_stage_changed", [deal], lambda e, c: stamp)


def process_scoring(company):
    """After lead scores change: AI alerts for new high-priority leads, then lead_score rules."""
    leads = list(Lead.objects(company=company, stage__nin=["converted", "lost"]))
    for lead in leads:
        if lead.score >= 80 and hasattr(lead.owner, "full_name"):
            notify_once(f"aihigh:{lead.id}", company, lead.owner, f"AI alert: {lead.name} is high priority",
                        f"Score {lead.score}/100. Contact this lead soon.", "/leads", "ai")
    return apply_rules(company, "lead_score", leads)


# ------------------------------------------------------------- scheduled
def deal_context(company, now):
    kinds = {str(p.id): {s.key: s.kind for s in p.stages} for p in Pipeline.objects(company=company)}
    last_comm = {}
    since = now - datetime.timedelta(days=90)
    for comm in Communication.objects(company=company, occurred_at__gte=since).no_dereference():
        if comm.customer is not None:
            cid = str(getattr(comm.customer, "id", comm.customer))
            if comm.occurred_at and (cid not in last_comm or comm.occurred_at > last_comm[cid]):
                last_comm[cid] = comm.occurred_at
    open_deals = []
    for deal in Deal.objects(company=company):
        pid = str(getattr(deal.pipeline, "id", ""))
        if kinds.get(pid, {}).get(deal.stage, "open") == "open":
            open_deals.append(deal)
    last = {}
    for deal in open_deals:
        moments = [deal.updated_at, deal.stage_changed_at, deal.created_at]
        if hasattr(deal.customer, "id"):
            moments.append(last_comm.get(str(deal.customer.id)))
        last[str(deal.id)] = max(m for m in moments if m)
    return {"open": open_deals, "last": last}


def send_reminders(company, now):
    count = 0
    soon = now + datetime.timedelta(days=1)
    for task in Task.objects(company=company, status="open", remind_at__lte=now,
                             remind_at__gte=now - datetime.timedelta(days=2)):
        label = "Meeting reminder" if task.kind == "meeting" else "Reminder"
        kind = "meeting" if task.kind == "meeting" else "task"
        if notify_once(f"remind:{task.id}", company, task.assignee, f"{label}: {task.title}",
                       "Your reminder time has arrived.", "/tasks", kind):
            count += 1
    for task in Task.objects(company=company, status="open", due_at__gte=now, due_at__lte=soon):
        if notify_once(f"duesoon:{task.id}", company, task.assignee, f"Due soon: {task.title}",
                       f"Deadline: {task.due_at.strftime('%d %b %H:%M')} UTC", "/tasks", "task"):
            count += 1
    return count


def run_scheduled(company):
    """Time-based work: rescoring, catch-up rules, inactive deals, overdue tasks, reminders."""
    from .ai_service import rescore_all

    now = utcnow()
    result = {"lead_created": 0, "lead_score": 0, "deal_inactive": 0, "task_overdue": 0, "reminders": 0}
    try:
        rescore_all(company)
    except Exception:
        logger.exception("rescoring failed")

    recent = list(Lead.objects(company=company, created_at__gte=now - datetime.timedelta(days=2)))
    result["lead_created"] = apply_rules(company, "lead_created", recent)
    result["lead_score"] = process_scoring(company)

    ctx = deal_context(company, now)
    result["deal_inactive"] = apply_rules(
        company, "deal_inactive", ctx["open"],
        lambda e, c: f"{e.id}:{c['last'][str(e.id)].isoformat()}", ctx)

    overdue = list(Task.objects(company=company, status="open", due_at__lt=now))
    result["task_overdue"] = apply_rules(company, "task_overdue", overdue)
    result["reminders"] = send_reminders(company, now)
    return result


_LAST_RUN = {}


def maybe_run_scheduled(company, every_seconds=600):
    """Run the scheduled work at most once per interval per company."""
    key = str(company.id)
    if time.time() - _LAST_RUN.get(key, 0) < every_seconds:
        return None
    _LAST_RUN[key] = time.time()
    try:
        return run_scheduled(company)
    except Exception:
        logger.exception("scheduled automation failed")
        return None