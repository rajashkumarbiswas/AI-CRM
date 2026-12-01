import jwt
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed

from .jwt_utils import decode_access_token
from .models import User


class JWTAuthentication(BaseAuthentication):
    keyword = b"bearer"

    def authenticate(self, request):
        parts = get_authorization_header(request).split()
        if not parts or parts[0].lower() != self.keyword:
            return None
        if len(parts) != 2:
            raise AuthenticationFailed("Invalid Authorization header.")

        try:
            payload = decode_access_token(parts[1].decode())
        except jwt.ExpiredSignatureError:
            raise AuthenticationFailed("Your session has expired. Please sign in again.")
        except jwt.InvalidTokenError:
            raise AuthenticationFailed("Invalid token.")

        user = User.objects(id=payload["sub"], is_active=True).first()
        if user is None:
            raise AuthenticationFailed("User not found.")
        return (user, payload)

    def authenticate_header(self, request):
        return "Bearer"