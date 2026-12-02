"""Central hook: after every successful write request, record an audit entry and run automation events."""
import logging
import re

from accounts.models import User
from rest_framework.views import APIView

from . import automation
from .notify import audit, notify_once

logger = logging.getLogger(__name__)

WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
SKIP = ("notifications", "audit-logs", "ai/assistant", "ai/draft")
VERBS = {"convert", "move", "complete", "import", "run", "score-leads"}
ID_RE = re.compile(r"^[0-9a-f]{24}$")
SINGULAR = {
    "customers": "customer", "leads": "lead", "deals": "deal", "pipelines": "pipeline",
    "tasks": "task", "communications": "communication", "automation": "automation", "ai": "ai",
}
ASSIGNABLE = {  # resource -> (label, name field, person field)
    "leads": ("lead", "name", "owner"),
    "deals": ("deal", "title", "owner"),
    "tasks": ("task", "title", "assignee"),
}
LINKS = {"lead": "/leads", "deal": "/pipeline", "task": "/tasks"}
_installed = False


def client_ip(request):
    return request.META.get("REMOTE_ADDR", "")


def classify(method, rest):
    entity = SINGULAR.get(rest[0], rest[0])
    entity_id = next((p for p in rest[1:] if ID_RE.match(p)), "")
    last = rest[-1]
    if method == "DELETE":
        action = "delete"
    elif last in VERBS:
        action = last.replace("-", "_")
    elif method == "POST":
        action = "create"
    else:
        action = "update"
    return entity, entity_id, action


def detail_of(data, action):
    if not isinstance(data, dict):
        return ""
    if action == "import":
        return f"created {data.get('created', 0)}, skipped {data.get('skipped_duplicates', 0)}"
    if action == "convert":
        return str((data.get("lead") or {}).get("name", ""))[:200]
    for key in ("name", "title", "subject", "full_name"):
        if data.get(key):
            return str(data[key])[:200]
    return ""


def handle_auth(request, response, rest):
    step = rest[1] if len(rest) > 1 else ""
    if request.method != "POST" or step not in ("login", "register"):
        return
    data = getattr(response, "data", None)
    if response.status_code < 400 and isinstance(data, dict) and isinstance(data.get("user"), dict):
        person = User.objects(id=data["user"]["id"]).first()
        if person:
            audit(person.company, person, step, "auth", str(person.id), person.email, client_ip(request))
        return
    if step == "login" and response.status_code in (400, 401, 403):
        email = str(request.data.get("email", "")).strip()
        person = User.objects(email__iexact=email).first() if email else None
        if person:
            audit(person.company, None, "login_failed", "auth", str(person.id), email,
                  client_ip(request), user_name=person.full_name)


def notify_assignment(company, actor, first, data):
    label, name_key, person_key = ASSIGNABLE[first]
    person = data.get(person_key)
    if not isinstance(person, dict) or not person.get("id") or person["id"] == str(actor.id):
        return
    target = User.objects(company=company, id=person["id"]).first()
    if target is None:
        return
    notify_once(
        f"assign:{label}:{data['id']}:{person['id']}", company, target,
        f"New {label} assigned to you", f"{data.get(name_key, '')} (by {actor.full_name})",
        LINKS[label], label,
    )


def run_automation(user, method, rest, data):
    company, first, last = user.company, rest[0], rest[-1]
    if first == "ai" and last == "score-leads":
        automation.process_scoring(company)
        return
    if first == "leads" and method == "POST" and len(rest) == 1 and data.get("id"):
        automation.fire_lead_created(company, data["id"])
    if first == "deals" and method in ("POST", "PUT", "PATCH") and (last == "move" or len(rest) == 2):
        automation.fire_deal_stage(company, data.get("id"), user)
    if first in ASSIGNABLE and last != "convert" and data.get("id"):
        notify_assignment(company, user, first, data)


def after_request(request, response):
    if request.method not in WRITE_METHODS:
        return
    parts = [p for p in request.path.split("/") if p]
    if len(parts) < 2 or parts[0] != "api":
        return
    rest = parts[1:]
    if rest[0] == "auth":
        handle_auth(request, response, rest)
        return
    if response.status_code >= 400 or "/".join(rest).startswith(SKIP):
        return
    user = request.user
    if not getattr(user, "is_authenticated", False):
        return
    data = getattr(response, "data", None)
    entity, entity_id, action = classify(request.method, rest)
    if not entity_id and isinstance(data, dict) and isinstance(data.get("id"), str):
        entity_id = data["id"]
    audit(user.company, user, action, entity, entity_id, detail_of(data, action), client_ip(request))
    if isinstance(data, dict):
        run_automation(user, request.method, rest, data)


def install():
    global _installed
    if _installed:
        return
    original = APIView.finalize_response

    def finalize_response(self, request, response, *args, **kwargs):
        response = original(self, request, response, *args, **kwargs)
        try:
            after_request(request, response)
        except Exception:
            logger.exception("api hook failed")
        return response

    APIView.finalize_response = finalize_response
    _installed = True