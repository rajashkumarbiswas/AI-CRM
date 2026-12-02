import mongoengine as me

from accounts.models import Company, User

from .models import Customer, Lead, utcnow

COMM_KINDS = ["email", "call", "sms", "whatsapp", "chat", "note", "meeting"]
DIRECTIONS = ["inbound", "outbound", "internal"]


class Communication(me.Document):
    company = me.ReferenceField(Company, required=True)
    customer = me.ReferenceField(Customer, null=True, reverse_delete_rule=me.CASCADE)
    lead = me.ReferenceField(Lead, null=True, reverse_delete_rule=me.CASCADE)
    kind = me.StringField(choices=COMM_KINDS, required=True)
    direction = me.StringField(choices=DIRECTIONS, default="outbound")
    subject = me.StringField(default="", max_length=200)
    body = me.StringField(default="", max_length=5000)
    occurred_at = me.DateTimeField(default=utcnow)
    created_by = me.ReferenceField(User, null=True)
    created_at = me.DateTimeField(default=utcnow)

    meta = {
        "collection": "communications",
        "indexes": ["company", {"fields": ["company", "customer", "-occurred_at"]}],
    }