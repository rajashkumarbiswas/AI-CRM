from mongoengine.connection import get_db
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def health_check(request):
    """Report whether the API and MongoDB are up."""
    try:
        get_db().command("ping")
        mongo_status = "connected"
    except Exception:
        mongo_status = "unreachable"
    return Response({"status": "ok", "mongodb": mongo_status})