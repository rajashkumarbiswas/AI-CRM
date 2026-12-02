import mongoengine as me

from accounts.models import Company, User

from .models import Customer, utcnow

DEFAULT_STAGES = [
    {"key": "new", "name": "New", "probability": 10, "kind": "open"},
    {"key": "contacted", "name": "Contacted", "probability": 20, "kind": "open"},
    {"key": "qualified", "name": "Qualified", "probability": 40, "kind": "open"},
    {"key": "proposal", "name": "Proposal", "probability": 60, "kind": "open"},
    {"key": "negotiation", "name": "Negotiation", "probability": 80, "kind": "open"},
    {"key": "won", "name": "Won", "probability": 100, "kind": "won"},
    {"key": "lost", "name": "Lost", "probability": 0, "kind": "lost"},
]


class Stage(me.EmbeddedDocument):
    key = me.StringField(required=True, max_length=40)
    name = me.StringField(required=True, max_length=60)
    probability = me.IntField(default=0, min_value=0, max_value=100)
    kind = me.StringField(choices=["open", "won", "lost"], default="open")


class Pipeline(me.Document):
    company = me.ReferenceField(Company, required=True)
    name = me.StringField(required=True, max_length=100)
    stages = me.EmbeddedDocumentListField(Stage)
    created_at = me.DateTimeField(default=utcnow)

    meta = {"collection": "pipelines", "indexes": ["company"]}

    def get_stage(self, key):
        for stage in self.stages:
            if stage.key == key:
                return stage
        return None


class DealProduct(me.EmbeddedDocument):
    name = me.StringField(required=True, max_length=200)
    quantity = me.FloatField(default=1)
    unit_price = me.FloatField(default=0)


class DealHistory(me.EmbeddedDocument):
    from_stage = me.StringField(default="")
    to_stage = me.StringField(default="")
    by = me.StringField(default="")
    at = me.DateTimeField(default=utcnow)


class Deal(me.Document):
    company = me.ReferenceField(Company, required=True)
    pipeline = me.ReferenceField(Pipeline, required=True)
    title = me.StringField(required=True, max_length=200)
    stage = me.StringField(default="", max_length=40)
    value = me.FloatField(default=0)
    probability = me.IntField(default=0, min_value=0, max_value=100)
    expected_close_date = me.DateTimeField(null=True)
    customer = me.ReferenceField(Customer, null=True)
    owner = me.ReferenceField(User, null=True)
    products = me.EmbeddedDocumentListField(DealProduct)
    discount_percent = me.FloatField(default=0, min_value=0, max_value=100)
    tax_percent = me.FloatField(default=0, min_value=0, max_value=100)
    notes = me.StringField(default="")
    history = me.EmbeddedDocumentListField(DealHistory)
    created_at = me.DateTimeField(default=utcnow)
    updated_at = me.DateTimeField(default=utcnow)
    stage_changed_at = me.DateTimeField(default=utcnow)

    meta = {
        "collection": "deals",
        "indexes": ["company", {"fields": ["company", "pipeline", "stage"]}],
    }

    def save(self, *args, **kwargs):
        self.updated_at = utcnow()
        return super().save(*args, **kwargs)