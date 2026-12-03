from accounts.models import Role, User
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from rest_framework.response import Response
from rest_framework.views import APIView

from .helpers import clean_str, get_doc, iso
from .permissions import check_permission

NOT_FOUND = {"detail": "Not found."}
SUPER = "Super Admin"

MODULES = ["customers", "leads", "deals", "tasks", "communications", "ai", "reports", "settings", "users"]
ACTIONS = ["view", "create", "edit", "delete", "export", "assign", "approve", "manage"]


def role_name(user):
    return user.role.name if hasattr(user.role, "name") else ""


def is_super(user):
    return role_name(user) == SUPER


def user_to_dict(u):
    role = u.role
    return {
        "id": str(u.id),
        "full_name": u.full_name,
        "email": u.email,
        "role": {"id": str(role.id), "name": role.name} if hasattr(role, "name") else None,
        "is_active": u.is_active,
        "last_login_at": iso(getattr(u, "last_login_at", None)),
        "created_at": iso(getattr(u, "created_at", None)),
    }


def role_to_dict(r, count):
    permissions = r.permissions or {}
    return {
        "id": str(r.id),
        "name": r.name,
        "is_system": bool(r.is_system),
        "user_count": count,
        "permissions": {m: list(permissions.get(m, [])) for m in MODULES},
    }


def clean_permissions(raw):
    """Keep only known modules and actions. Any extra permission also gets 'view'."""
    if not isinstance(raw, dict):
        return None, "Permissions must be an object."
    cleaned = {}
    for module in MODULES:
        wanted = raw.get(module, [])
        if not isinstance(wanted, list):
            return None, f"Permissions for {module} must be a list."
        picked = [a for a in ACTIONS if a in wanted]
        if picked and "view" not in picked:
            picked.insert(0, "view")
        cleaned[module] = picked
    return cleaned, None


# ------------------------------------------------------------------ Users
class UserListCreate(APIView):
    def get(self, request):
        denied = check_permission(request.user, "users", "view")
        if denied:
            return denied
        company = request.user.company
        people = User.objects(company=company).order_by("full_name")
        roles = Role.objects(company=company).order_by("name")
        return Response(
            {
                "results": [user_to_dict(u) for u in people],
                "roles": [{"id": str(r.id), "name": r.name} for r in roles],
            }
        )

    def post(self, request):
        denied = check_permission(request.user, "users", "create")
        if denied:
            return denied
        company = request.user.company
        data = request.data

        full_name = clean_str(data.get("full_name"))[:120]
        email = clean_str(data.get("email")).lower()
        password = str(data.get("password") or "")
        if not full_name:
            return Response({"detail": "Full name is required."}, status=400)
        try:
            validate_email(email)
        except DjangoValidationError:
            return Response({"detail": "Enter a valid email address."}, status=400)
        if len(password) < 8:
            return Response({"detail": "Password must be at least 8 characters."}, status=400)
        role = get_doc(Role, company, data.get("role"))
        if role is None:
            return Response({"detail": "Choose a role."}, status=400)
        if role.name == SUPER and not is_super(request.user):
            return Response({"detail": "Only a Super Admin can create another Super Admin."}, status=403)
        if User.objects(email__iexact=email).first():
            return Response({"detail": "That email is already used."}, status=400)

        member = User(company=company, email=email, full_name=full_name, role=role, is_active=True)
        member.set_password(password)
        member.save()
        return Response(user_to_dict(member), status=201)


class UserDetail(APIView):
    def put(self, request, pk):
        actor = request.user
        denied = check_permission(actor, "users", "edit")
        if denied:
            return denied
        company = actor.company
        target = get_doc(User, company, pk)
        if not target:
            return Response(NOT_FOUND, status=404)
        data = request.data
        mine = str(target.id) == str(actor.id)

        if role_name(target) == SUPER and not is_super(actor):
            return Response({"detail": "Only a Super Admin can change a Super Admin."}, status=403)

        if "full_name" in data:
            name = clean_str(data["full_name"])[:120]
            if not name:
                return Response({"detail": "Full name is required."}, status=400)
            target.full_name = name

        if "role" in data:
            role = get_doc(Role, company, data["role"])
            if role is None:
                return Response({"detail": "Role not found."}, status=400)
            if mine and str(role.id) != str(target.role.id):
                return Response({"detail": "You cannot change your own role."}, status=400)
            if role.name == SUPER and not is_super(actor):
                return Response({"detail": "Only a Super Admin can make a Super Admin."}, status=403)
            target.role = role

        if "is_active" in data:
            active = bool(data["is_active"])
            if mine and not active:
                return Response({"detail": "You cannot deactivate yourself."}, status=400)
            target.is_active = active

        password = str(data.get("password") or "")
        if password:
            if len(password) < 8:
                return Response({"detail": "Password must be at least 8 characters."}, status=400)
            target.set_password(password)

        target.save()
        return Response(user_to_dict(target))

    patch = put


# ------------------------------------------------------------------ Roles
class RoleListCreate(APIView):
    def get(self, request):
        denied = check_permission(request.user, "users", "view")
        if denied:
            return denied
        company = request.user.company
        results = [
            role_to_dict(r, User.objects(company=company, role=r).count())
            for r in Role.objects(company=company).order_by("name")
        ]
        return Response({"results": results, "modules": MODULES, "actions": ACTIONS})

    def post(self, request):
        denied = check_permission(request.user, "settings", "manage")
        if denied:
            return denied
        company = request.user.company
        name = clean_str(request.data.get("name"))[:60]
        if not name:
            return Response({"detail": "Role name is required."}, status=400)
        if Role.objects(company=company, name__iexact=name).first():
            return Response({"detail": "A role with this name already exists."}, status=400)
        permissions, error = clean_permissions(request.data.get("permissions", {}))
        if error:
            return Response({"detail": error}, status=400)
        role = Role(company=company, name=name, permissions=permissions, is_system=False)
        role.save()
        return Response(role_to_dict(role, 0), status=201)


class RoleDetail(APIView):
    def put(self, request, pk):
        actor = request.user
        denied = check_permission(actor, "settings", "manage")
        if denied:
            return denied
        company = actor.company
        role = get_doc(Role, company, pk)
        if not role:
            return Response(NOT_FOUND, status=404)
        if role.name == SUPER:
            return Response({"detail": "The Super Admin role cannot be changed."}, status=400)

        if "name" in request.data:
            name = clean_str(request.data["name"])[:60]
            if not name:
                return Response({"detail": "Role name is required."}, status=400)
            if name != role.name:
                if role.is_system:
                    return Response({"detail": "Built-in roles cannot be renamed."}, status=400)
                if Role.objects(company=company, name__iexact=name).first():
                    return Response({"detail": "A role with this name already exists."}, status=400)
                role.name = name

        if "permissions" in request.data:
            permissions, error = clean_permissions(request.data["permissions"])
            if error:
                return Response({"detail": error}, status=400)
            own = hasattr(actor.role, "id") and str(actor.role.id) == str(role.id)
            if own and "manage" not in permissions["settings"]:
                return Response(
                    {"detail": "You cannot remove Settings: Manage from your own role."}, status=400
                )
            role.permissions = permissions

        role.save()
        return Response(role_to_dict(role, User.objects(company=company, role=role).count()))

    patch = put

    def delete(self, request, pk):
        denied = check_permission(request.user, "settings", "manage")
        if denied:
            return denied
        company = request.user.company
        role = get_doc(Role, company, pk)
        if not role:
            return Response(NOT_FOUND, status=404)
        if role.is_system or role.name == SUPER:
            return Response({"detail": "Built-in roles cannot be deleted."}, status=400)
        if User.objects(company=company, role=role).count():
            return Response({"detail": "Move the users of this role to another role first."}, status=400)
        role.delete()
        return Response(status=204)