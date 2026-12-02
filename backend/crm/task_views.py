import datetime

from accounts.models import User
from mongoengine import Q
from rest_framework.response import Response
from rest_framework.views import APIView

from .comm_models import Communication
from .deal_models import Deal
from .helpers import clean_str, get_doc, iso, paginate
from .models import Customer, Lead, utcnow
from .permissions import check_permission
from .task_models import TASK_KINDS, TASK_PRIORITIES, Task

NOT_FOUND = {"detail": "Not found."}


def name_of(ref):
    return ref.full_name if hasattr(ref, "full_name") else None


def small(ref):
    return {"id": str(ref.id), "name": ref.name} if hasattr(ref, "name") else None


def task_to_dict(t):
    overdue = bool(t.status == "open" and t.due_at and t.due_at < utcnow())
    assignee = t.assignee
    return {
        "id": str(t.id),
        "title": t.title,
        "description": t.description,
        "kind": t.kind,
        "priority": t.priority,
        "status": t.status,
        "overdue": overdue,
        "due_at": iso(t.due_at),
        "remind_at": iso(t.remind_at),
        "assignee": (
            {"id": str(assignee.id), "full_name": assignee.full_name}
            if hasattr(assignee, "full_name")
            else None
        ),
        "customer": small(t.customer),
        "lead": small(t.lead),
        "created_by": name_of(t.created_by),
        "completed_at": iso(t.completed_at),
        "created_at": iso(t.created_at),
    }


def parse_dt(raw):
    """Blank means no date. Returns (naive UTC datetime or None, error)."""
    if raw in (None, ""):
        return None, None
    text = str(raw).strip()
    if text.endswith("Z"):
        text = text[:-1]
    try:
        moment = datetime.datetime.fromisoformat(text)
    except ValueError:
        return None, "Date and time are not valid."
    if moment.tzinfo is not None:
        moment = moment.astimezone(datetime.timezone.utc).replace(tzinfo=None)
    return moment, None


def fill_task(task, data, company, user, creating):
    if "title" in data:
        task.title = clean_str(data["title"])[:200]
    if not task.title:
        return "Title is required."
    if "description" in data:
        task.description = clean_str(data["description"])[:5000]

    if "kind" in data:
        kind = clean_str(data["kind"]).lower()
        if kind not in TASK_KINDS:
            return f"Type must be one of: {', '.join(TASK_KINDS)}."
        task.kind = kind
    if "priority" in data:
        priority = clean_str(data["priority"]).lower()
        if priority not in TASK_PRIORITIES:
            return "Priority must be low, medium or high."
        task.priority = priority

    for field in ("due_at", "remind_at"):
        if field in data:
            value, error = parse_dt(data[field])
            if error:
                return error
            setattr(task, field, value)

    if "assignee" in data and data["assignee"]:
        person = get_doc(User, company, data["assignee"])
        if person is None:
            return "Assignee not found in your company."
        if str(person.id) != str(user.id):
            denied = check_permission(user, "tasks", "assign")
            if denied:
                return "You do not have permission to assign tasks to others."
        task.assignee = person
    elif creating or ("assignee" in data and not data["assignee"]):
        task.assignee = user

    if "customer" in data:
        if data["customer"]:
            customer = get_doc(Customer, company, data["customer"])
            if customer is None:
                return "Customer not found in your company."
            task.customer = customer
        else:
            task.customer = None
    if "lead" in data:
        if data["lead"]:
            lead = get_doc(Lead, company, data["lead"])
            if lead is None:
                return "Lead not found in your company."
            task.lead = lead
        else:
            task.lead = None
    return None


class TaskListCreate(APIView):
    def get(self, request):
        denied = check_permission(request.user, "tasks", "view")
        if denied:
            return denied
        company = request.user.company
        params = request.query_params
        qs = Task.objects(company=company)

        status = params.get("status")
        if status == "overdue":
            qs = qs.filter(status="open", due_at__lt=utcnow())
        elif status in ("open", "done"):
            qs = qs.filter(status=status)
        for field in ("priority", "kind"):
            if params.get(field):
                qs = qs.filter(**{field: params[field]})
        if params.get("mine") == "1":
            qs = qs.filter(assignee=request.user)
        q = params.get("q", "").strip()
        if q:
            qs = qs.filter(Q(title__icontains=q) | Q(description__icontains=q))
        if params.get("customer"):
            customer = get_doc(Customer, company, params["customer"])
            if customer is None:
                return Response(NOT_FOUND, status=404)
            qs = qs.filter(customer=customer)

        start, error = parse_dt(params.get("from"))
        if error:
            return Response({"detail": error}, status=400)
        end, error = parse_dt(params.get("to"))
        if error:
            return Response({"detail": error}, status=400)
        if start:
            qs = qs.filter(due_at__gte=start)
        if end:
            qs = qs.filter(due_at__lt=end)

        order = ("due_at",) if (start or end) else ("-status", "due_at")
        return Response(paginate(qs.order_by(*order), request, task_to_dict))

    def post(self, request):
        denied = check_permission(request.user, "tasks", "create")
        if denied:
            return denied
        company = request.user.company
        task = Task(company=company, created_by=request.user)
        error = fill_task(task, request.data, company, request.user, creating=True)
        if error:
            return Response({"detail": error}, status=400)
        task.save()
        return Response(task_to_dict(task), status=201)


class TaskDetail(APIView):
    def get(self, request, pk):
        denied = check_permission(request.user, "tasks", "view")
        if denied:
            return denied
        task = get_doc(Task, request.user.company, pk)
        if not task:
            return Response(NOT_FOUND, status=404)
        return Response(task_to_dict(task))

    def put(self, request, pk):
        denied = check_permission(request.user, "tasks", "edit")
        if denied:
            return denied
        company = request.user.company
        task = get_doc(Task, company, pk)
        if not task:
            return Response(NOT_FOUND, status=404)
        error = fill_task(task, request.data, company, request.user, creating=False)
        if error:
            return Response({"detail": error}, status=400)
        task.save()
        return Response(task_to_dict(task))

    patch = put

    def delete(self, request, pk):
        denied = check_permission(request.user, "tasks", "delete")
        if denied:
            return denied
        task = get_doc(Task, request.user.company, pk)
        if not task:
            return Response(NOT_FOUND, status=404)
        task.delete()
        return Response(status=204)


class TaskComplete(APIView):
    def post(self, request, pk):
        denied = check_permission(request.user, "tasks", "edit")
        if denied:
            return denied
        task = get_doc(Task, request.user.company, pk)
        if not task:
            return Response(NOT_FOUND, status=404)
        done = request.data.get("done", True)
        task.status = "done" if done else "open"
        task.completed_at = utcnow() if done else None
        task.save()
        return Response(task_to_dict(task))


class TeamList(APIView):
    """Users of the same company (used for the assignee dropdown)."""

    def get(self, request):
        users = User.objects(company=request.user.company, is_active=True).order_by("full_name")
        results = []
        for u in users:
            role = u.role
            results.append(
                {
                    "id": str(u.id),
                    "full_name": u.full_name,
                    "email": u.email,
                    "role": role.name if hasattr(role, "name") else "",
                }
            )
        return Response({"results": results})


class ActivityFeed(APIView):
    """One merged, newest-first feed built from the other modules."""

    def get(self, request):
        user = request.user
        company = user.company

        def can(module):
            return check_permission(user, module, "view") is None

        events = []

        def add(kind, text, at, by=None, link=None):
            if at:
                events.append({"type": kind, "text": text, "at": iso(at), "by": by, "link": link, "_t": at})

        if can("communications"):
            for c in Communication.objects(company=company).order_by("-occurred_at").limit(50):
                label = c.kind.replace("_", " ").title()
                who = small(c.customer)
                text = f"{label} logged" + (f" with {who['name']}" if who else "")
                if c.subject:
                    text += f": {c.subject}"
                add("communication", text, c.occurred_at, name_of(c.created_by),
                    f"/customers/{who['id']}" if who else None)

        if can("tasks"):
            for t in Task.objects(company=company).order_by("-updated_at").limit(50):
                add("task", f"Task created: {t.title}", t.created_at, name_of(t.created_by), "/tasks")
                if t.status == "done" and t.completed_at:
                    add("task", f"Task completed: {t.title}", t.completed_at, name_of(t.assignee), "/tasks")

        if can("deals"):
            for d in Deal.objects(company=company).order_by("-updated_at").limit(50):
                add("deal", f"Deal created: {d.title}", d.created_at, name_of(d.owner), "/deals")
                for h in d.history:
                    arrow = f"{h.from_stage or 'new'} to {h.to_stage}"
                    add("deal", f"Deal \"{d.title}\" moved {arrow}", h.at, h.by, "/pipeline")

        if can("leads"):
            for lead in Lead.objects(company=company).order_by("-created_at").limit(30):
                add("lead", f"Lead added: {lead.name}", lead.created_at, name_of(lead.owner), "/leads")

        if can("customers"):
            for c in Customer.objects(company=company).order_by("-created_at").limit(30):
                add("customer", f"Customer added: {c.name}", c.created_at, name_of(c.owner), f"/customers/{c.id}")

        events.sort(key=lambda e: e["_t"], reverse=True)
        for e in events:
            del e["_t"]
        return Response({"results": events[:100]})