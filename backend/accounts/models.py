from datetime import datetime, timezone

from django.contrib.auth.hashers import check_password, make_password
from mongoengine import (
    CASCADE,
    BooleanField,
    DateTimeField,
    DictField,
    Document,
    EmailField,
    ReferenceField,
    StringField,
)


def utcnow():
    return datetime.now(timezone.utc)


class Company(Document):
    """A tenant. Every other record belongs to exactly one company."""

    name = StringField(required=True, max_length=120)
    slug = StringField(required=True, unique=True)
    created_at = DateTimeField(default=utcnow)

    meta = {"collection": "companies"}


class Role(Document):
    """A role with a permission map like {"leads": ["view", "create"]}."""

    company = ReferenceField(Company, required=True, reverse_delete_rule=CASCADE)
    name = StringField(required=True, max_length=60)
    permissions = DictField()
    is_system = BooleanField(default=False)

    meta = {
        "collection": "roles",
        "indexes": [{"fields": ["company", "name"], "unique": True}],
    }


class User(Document):
    company = ReferenceField(Company, required=True, reverse_delete_rule=CASCADE)
    email = EmailField(required=True, unique=True)
    full_name = StringField(required=True, max_length=120)
    password_hash = StringField(required=True)
    role = ReferenceField(Role, required=True)
    is_active = BooleanField(default=True)
    created_at = DateTimeField(default=utcnow)
    last_login_at = DateTimeField()

    meta = {"collection": "users"}

    # DRF checks this attribute to decide if a request is authenticated.
    @property
    def is_authenticated(self):
        return True

    def set_password(self, raw_password):
        self.password_hash = make_password(raw_password)

    def check_password(self, raw_password):
        return check_password(raw_password, self.password_hash)