from datetime import datetime, timedelta, timezone

import jwt
from django.conf import settings


def create_access_token(user):
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user.id),
        "company": str(user.company.id),
        "iat": now,
        "exp": now + timedelta(hours=settings.JWT_EXPIRES_HOURS),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm="HS256")


def decode_access_token(token):
    return jwt.decode(token, settings.JWT_SECRET, algorithms=["HS256"])