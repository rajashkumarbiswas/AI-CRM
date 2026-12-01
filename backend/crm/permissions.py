from rest_framework.response import Response


def check_permission(user, module, action):
    """Return None if the user's role allows the action, else a 403 Response."""
    role = getattr(user, "role", None)
    allowed = []
    if role is not None and hasattr(role, "permissions"):
        allowed = (role.permissions or {}).get(module, [])
    allowed = [str(a).lower() for a in allowed]
    if action.lower() in allowed:
        return None
    return Response(
        {"detail": f"You do not have permission to {action} {module}."},
        status=403,
    )