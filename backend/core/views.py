from mongoengine.connection import get_db
from rest_framework.decorators import api_view
from rest_framework.response import Response


@api_view(["GET"])
def health_check(request):
    """Report whether the API and MongoDB are up."""
    try:
        get_db().command("ping")
        mongo_status = "connected"
    except Exception:
        mongo_status = "unreachable"
    return Response({"status": "ok", "mongodb": mongo_status})