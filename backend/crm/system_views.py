import datetime
import json
import time

from bson.errors import InvalidId
from django.http import StreamingHttpResponse
from mongoengine import Q
from mongoengine.errors import ValidationError as MongoValidationError
from accounts.models import Role
from rest_framework.response import Response
from rest_framework.views import APIView

from . import automation
from .auto_models import AuditLog, AutomationRule, Notification, RuleRun
from .helpers import get_doc, iso, paginate
from .models import utcnow
from .permissions import check_permission

NOT_FOUND = {"detail": "Not found."}


def parse_iso(raw):
    if not raw:
        return None
    text = str(raw).strip()
    if text.endswith("Z"):
        text = text[:-1]
    try:
        moment = datetime.datetime.fromisoformat(text)
    except ValueError:
        return None
    if moment.tzinfo is not None:
        moment = moment.astimezone(datetime.timezone.utc).replace(tzinfo=None)
    return moment


def manage(request):
    return check_permission(request.user, "settings", "manage")


# ---------------------------------------------------------- notifications
def notification_to_dict(n):
    return {
        "id": str(n.id), "kind": n.kind, "title": n.title, "body": n.body,
        "link": n.link, "is_read": n.is_read, "created_at": iso(n.created_at),
    }


class NotificationList(APIView):
    def get(self, request):
        user = request.user
        automation.maybe_run_scheduled(user.company)
        qs = Notification.objects(user=user)
        if request.query_params.get("unread") == "1":
            qs = qs.filter(is_read=False)
        data = paginate(qs.order_by("-created_at"), request, notification_to_dict)
        data["unread_count"] = Notification.objects(user=user, is_read=False).count()
        data["server_time"] = iso(utcnow())
        return Response(data)


class NotificationMarkRead(APIView):
    def post(self, request):
        user = request.user
        if request.data.get("all"):
            Notification.objects(user=user, is_read=False).update(set__is_read=True)
        elif request.data.get("id"):
            try:
                Notification.objects(id=request.data["id"], user=user).update(set__is_read=True)
            except (MongoValidationError, InvalidId, ValueError):
                return Response(NOT_FOUND, status=404)
        return Response({"unread_count": Notification.objects(user=user, is_read=False).count()})


def sse_events(user, since):
    """Runs for about 25 seconds, then ends. The browser reconnects with the last time it saw."""
    deadline = time.time() + 25
    yield "retry: 3000\n\n"
    while time.time() < deadline:
        for item in Notification.objects(user=user, created_at__gt=since).order_by("created_at"):
            since = item.created_at
            yield f"event: notification\ndata: {json.dumps(notification_to_dict(item))}\n\n"
        yield ": ping\n\n"
        time.sleep(3)


class NotificationStream(APIView):
    def get(self, request):
        since = parse_iso(request.query_params.get("since")) or utcnow()
        response = StreamingHttpResponse(sse_events(request.user, since), content_type="text/event-stream")
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        return response


# ------------------------------------------------------------- audit logs
def audit_to_dict(a):
    return {
        "id": str(a.id), "user": a.user_name, "action": a.action, "entity": a.entity,
        "entity_id": a.entity_id, "detail": a.detail, "ip": a.ip, "created_at": iso(a.created_at),
    }


class AuditLogList(APIView):
    def get(self, request):
        denied = manage(request)
        if denied:
            return denied
        company = request.user.company
        params = request.query_params
        qs = AuditLog.objects(company=company)
        q = params.get("q", "").strip()
        if q:
            qs = qs.filter(Q(user_name__icontains=q) | Q(detail__icontains=q))
        if params.get("action"):
            qs = qs.filter(action=params["action"])
        if params.get("entity"):
            qs = qs.filter(entity=params["entity"])
        data = paginate(qs.order_by("-created_at"), request, audit_to_dict)
        everything = AuditLog.objects(company=company)
        data["actions"] = sorted(everything.distinct("action"))
        data["entities"] = sorted(e for e in everything.distinct("entity") if e)
        return Response(data)


# ------------------------------------------------------------- automation
def rule_to_dict(r):
    return {
        "id": str(r.id), "name": r.name, "trigger": r.trigger, "config": dict(r.config or {}),
        "actions": [dict(a) for a in r.actions], "is_active": r.is_active,
        "run_count": r.run_count, "last_run_at": iso(r.last_run_at), "created_at": iso(r.created_at),
    }


class RuleListCreate(APIView):
    def get(self, request):
        denied = manage(request)
        if denied:
            return denied
        company = request.user.company
        rules = AutomationRule.objects(company=company).order_by("-created_at")
        roles = [r.name for r in Role.objects(company=company).order_by("name")]
        return Response({"results": [rule_to_dict(r) for r in rules], "roles": roles})

    def post(self, request):
        denied = manage(request)
        if denied:
            return denied
        company = request.user.company
        cleaned, error = automation.clean_rule(request.data, company)
        if error:
            return Response({"detail": error}, status=400)
        rule = AutomationRule(company=company, created_by=request.user, **cleaned)
        rule.save()
        return Response(rule_to_dict(rule), status=201)


class RuleDetail(APIView):
    def put(self, request, pk):
        denied = manage(request)
        if denied:
            return denied
        company = request.user.company
        rule = get_doc(AutomationRule, company, pk)
        if not rule:
            return Response(NOT_FOUND, status=404)
        cleaned, error = automation.clean_rule(request.data, company)
        if error:
            return Response({"detail": error}, status=400)
        rule.name, rule.trigger = cleaned["name"], cleaned["trigger"]
        rule.config, rule.actions, rule.is_active = cleaned["config"], cleaned["actions"], cleaned["is_active"]
        rule.save()
        return Response(rule_to_dict(rule))

    patch = put

    def delete(self, request, pk):
        denied = manage(request)
        if denied:
            return denied
        rule = get_doc(AutomationRule, request.user.company, pk)
        if not rule:
            return Response(NOT_FOUND, status=404)
        rule.delete()
        return Response(status=204)


class RunList(APIView):
    def get(self, request):
        denied = manage(request)
        if denied:
            return denied
        runs = RuleRun.objects(company=request.user.company).order_by("-ran_at").limit(30)
        results = [
            {
                "id": str(r.id),
                "rule": r.rule.name if hasattr(r.rule, "name") else "(deleted rule)",
                "record": r.entity_name, "kind": r.entity_kind,
                "summary": r.summary, "ran_at": iso(r.ran_at),
            }
            for r in runs
        ]
        return Response({"results": results})


class RunNow(APIView):
    def post(self, request):
        denied = manage(request)
        if denied:
            return denied
        return Response(automation.run_scheduled(request.user.company))