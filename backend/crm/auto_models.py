import mongoengine as me

from accounts.models import Company, User

from .models import utcnow

NOTIFICATION_KINDS = ["info", "lead", "deal", "task", "meeting", "ai", "automation"]
TRIGGER_KEYS = ["lead_created", "lead_score", "deal_stage_changed", "deal_inactive", "task_overdue"]


class Notification(me.Document):
    company = me.ReferenceField(Company, required=True)
    user = me.ReferenceField(User, required=True, reverse_delete_rule=me.CASCADE)
    kind = me.StringField(choices=NOTIFICATION_KINDS, default="info")
    title = me.StringField(required=True, max_length=200)
    body = me.StringField(default="", max_length=500)
    link = me.StringField(default="", max_length=200)
    key = me.StringField(default="", max_length=200)  # used to avoid duplicate reminders
    is_read = me.BooleanField(default=False)
    created_at = me.DateTimeField(default=utcnow)

    meta = {
        "collection": "notifications",
        "indexes": [{"fields": ["user", "-created_at"]}, {"fields": ["user", "key"]}],
    }


class AuditLog(me.Document):
    company = me.ReferenceField(Company, required=True)
    user = me.ReferenceField(User, null=True)
    user_name = me.StringField(default="", max_length=120)
    action = me.StringField(required=True, max_length=40)
    entity = me.StringField(default="", max_length=40)
    entity_id = me.StringField(default="", max_length=40)
    detail = me.StringField(default="", max_length=500)
    ip = me.StringField(default="", max_length=60)
    created_at = me.DateTimeField(default=utcnow)

    meta = {"collection": "audit_logs", "indexes": [{"fields": ["company", "-created_at"]}]}


class AutomationRule(me.Document):
    company = me.ReferenceField(Company, required=True)
    name = me.StringField(required=True, max_length=120)
    trigger = me.StringField(choices=TRIGGER_KEYS, required=True)
    config = me.DictField()
    actions = me.ListField(me.DictField())
    is_active = me.BooleanField(default=True)
    run_count = me.IntField(default=0)
    last_run_at = me.DateTimeField(null=True)
    created_by = me.ReferenceField(User, null=True)
    created_at = me.DateTimeField(default=utcnow)

    meta = {"collection": "automation_rules", "indexes": ["company"]}


class RuleRun(me.Document):
    company = me.ReferenceField(Company, required=True)
    rule = me.ReferenceField(AutomationRule, required=True, reverse_delete_rule=me.CASCADE)
    entity_kind = me.StringField(default="")
    entity_id = me.StringField(default="")
    entity_name = me.StringField(default="", max_length=200)
    key = me.StringField(default="", max_length=200)  # one rule never runs twice for the same key
    summary = me.StringField(default="", max_length=500)
    ran_at = me.DateTimeField(default=utcnow)

    meta = {
        "collection": "automation_runs",
        "indexes": [{"fields": ["rule", "key"]}, {"fields": ["company", "-ran_at"]}],
    }