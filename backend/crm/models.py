import datetime

import mongoengine as me

from accounts.models import Company, User

LEAD_STAGES = ["new", "contacted", "qualified", "proposal", "negotiation", "converted", "lost"]
CUSTOMER_STATUSES = ["active", "inactive", "vip", "at_risk", "potential"]


def utcnow():
    # Naive UTC datetime (MongoEngine stores datetimes in UTC).
    return datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)


class Contact(me.EmbeddedDocument):
    name = me.StringField(required=True, max_length=120)
    email = me.StringField(max_length=200, default="")
    phone = me.StringField(max_length=40, default="")
    position = me.StringField(max_length=120, default="")


class Customer(me.Document):
    company = me.ReferenceField(Company, required=True)
    name = me.StringField(required=True, max_length=200)
    industry = me.StringField(max_length=120, default="")
    website = me.StringField(max_length=200, default="")
    email = me.StringField(max_length=200, default="")
    phone = me.StringField(max_length=40, default="")
    status = me.StringField(choices=CUSTOMER_STATUSES, default="active")
    tags = me.ListField(me.StringField(max_length=40))
    contacts = me.EmbeddedDocumentListField(Contact)
    custom_fields = me.DictField()
    notes = me.StringField(default="")
    owner = me.ReferenceField(User, null=True)
    created_at = me.DateTimeField(default=utcnow)
    updated_at = me.DateTimeField(default=utcnow)

    meta = {
        "collection": "customers",
        "indexes": ["company", {"fields": ["company", "email"]}],
    }

    def save(self, *args, **kwargs):
        self.updated_at = utcnow()
        return super().save(*args, **kwargs)


class Lead(me.Document):
    company = me.ReferenceField(Company, required=True)
    name = me.StringField(required=True, max_length=200)
    company_name = me.StringField(max_length=200, default="")
    email = me.StringField(max_length=200, default="")
    phone = me.StringField(max_length=40, default="")
    source = me.StringField(max_length=60, default="manual")
    stage = me.StringField(choices=LEAD_STAGES, default="new")
    score = me.IntField(default=0, min_value=0, max_value=100)
    estimated_value = me.FloatField(default=0)
    tags = me.ListField(me.StringField(max_length=40))
    notes = me.StringField(default="")
    owner = me.ReferenceField(User, null=True)
    converted_customer = me.ReferenceField(Customer, null=True)
    created_at = me.DateTimeField(default=utcnow)
    updated_at = me.DateTimeField(default=utcnow)

    meta = {
        "collection": "leads",
        "indexes": ["company", {"fields": ["company", "email"]}, {"fields": ["company", "stage"]}],
    }

    @property
    def priority(self):
        if self.score >= 80:
            return "high"
        if self.score >= 50:
            return "medium"
        return "low"

    def save(self, *args, **kwargs):
        self.updated_at = utcnow()
        return super().save(*args, **kwargs)