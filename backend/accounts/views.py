import re

from django.utils.text import slugify
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .defaults import seed_default_roles
from .jwt_utils import create_access_token
from .models import Company, User, utcnow

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def serialize_user(user):
    return {
        "id": str(user.id),
        "email": user.email,
        "full_name": user.full_name,
        "company": {
            "id": str(user.company.id),
            "name": user.company.name,
            "slug": user.company.slug,
        },
        "role": {
            "name": user.role.name,
            "permissions": user.role.permissions,
        },
    }


def unique_slug(name):
    base = slugify(name) or "company"
    slug, n = base, 2
    while Company.objects(slug=slug).first():
        slug = f"{base}-{n}"
        n += 1
    return slug


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def register(request):
    """Create a new company, its 8 default roles and a Super Admin user."""
    data = request.data
    company_name = (data.get("company_name") or "").strip()
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    errors = {}
    if not company_name:
        errors["company_name"] = "Company name is required."
    if not full_name:
        errors["full_name"] = "Your name is required."
    if not EMAIL_RE.match(email):
        errors["email"] = "Enter a valid email address."
    if len(password) < 8:
        errors["password"] = "Password must be at least 8 characters."
    if not errors and User.objects(email=email).first():
        errors["email"] = "This email is already registered."
    if errors:
        return Response({"errors": errors}, status=400)

    company = Company(name=company_name, slug=unique_slug(company_name)).save()
    roles = seed_default_roles(company)

    user = User(
        company=company,
        email=email,
        full_name=full_name,
        role=roles["Super Admin"],
    )
    user.set_password(password)
    user.save()

    return Response(
        {"token": create_access_token(user), "user": serialize_user(user)},
        status=201,
    )


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def login(request):
    email = (request.data.get("email") or "").strip().lower()
    password = request.data.get("password") or ""

    user = User.objects(email=email).first()
    if user is None or not user.is_active or not user.check_password(password):
        return Response({"detail": "Invalid email or password."}, status=401)

    user.update(set__last_login_at=utcnow())
    return Response({"token": create_access_token(user), "user": serialize_user(user)})


@api_view(["GET"])
def me(request):
    return Response({"user": serialize_user(request.user)})