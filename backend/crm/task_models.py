import mongoengine as me

from accounts.models import Company, User

from .models import Customer, Lead, utcnow

TASK_KINDS = ["task", "follow_up", "call", "meeting"]
TASK_PRIORITIES = ["low", "medium", "high"]


class Task(me.Document):
    company = me.ReferenceField(Company, required=True)
    title = me.StringField(required=True, max_length=200)
    description = me.StringField(default="", max_length=5000)
    kind = me.StringField(choices=TASK_KINDS, default="task")
    priority = me.StringField(choices=TASK_PRIORITIES, default="medium")
    status = me.StringField(choices=["open", "done"], default="open")
    due_at = me.DateTimeField(null=True)
    remind_at = me.DateTimeField(null=True)
    assignee = me.ReferenceField(User, null=True)
    customer = me.ReferenceField(Customer, null=True, reverse_delete_rule=me.NULLIFY)
    lead = me.ReferenceField(Lead, null=True, reverse_delete_rule=me.NULLIFY)
    created_by = me.ReferenceField(User, null=True)
    completed_at = me.DateTimeField(null=True)
    created_at = me.DateTimeField(default=utcnow)
    updated_at = me.DateTimeField(default=utcnow)

    meta = {
        "collection": "tasks",
        "indexes": ["company", {"fields": ["company", "status", "due_at"]}],
    }

    def save(self, *args, **kwargs):
        self.updated_at = utcnow()
        return super().save(*args, **kwargs)