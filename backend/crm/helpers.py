from bson.errors import InvalidId
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from mongoengine.errors import ValidationError as MongoValidationError

from accounts.models import User


def iso(dt):
    return dt.isoformat() + "Z" if dt else None


def clean_str(value):
    return str(value).strip() if value is not None else ""


def get_doc(model, company, pk):
    """Fetch one document that belongs to this company, or None."""
    try:
        return model.objects(id=pk, company=company).first()
    except (MongoValidationError, InvalidId, ValueError):
        return None


def owner_dict(owner):
    if owner is not None and hasattr(owner, "full_name"):
        return {"id": str(owner.id), "full_name": owner.full_name, "email": owner.email}
    return None


def paginate(queryset, request, serializer):
    try:
        page = max(int(request.query_params.get("page", 1)), 1)
        size = min(max(int(request.query_params.get("page_size", 10)), 1), 100)
    except ValueError:
        page, size = 1, 10
    total = queryset.count()
    start = (page - 1) * size
    items = [serializer(doc) for doc in queryset.skip(start).limit(size)]
    return {
        "results": items,
        "page": page,
        "page_size": size,
        "total": total,
        "total_pages": max((total + size - 1) // size, 1),
    }


def apply_common(doc, data, company, simple_fields):
    """Copy simple fields, tags and owner from request data. Return an error message or None."""
    for field in simple_fields:
        if field in data:
            setattr(doc, field, clean_str(data[field]))

    if "email" in data and doc.email:
        try:
            validate_email(doc.email)
        except DjangoValidationError:
            return "Enter a valid email address."

    if "tags" in data:
        tags = data["tags"]
        if isinstance(tags, str):
            tags = tags.split(",")
        if not isinstance(tags, list):
            return "Tags must be a list."
        doc.tags = [clean_str(t) for t in tags if clean_str(t)][:20]

    if "owner" in data:
        if data["owner"]:
            owner = get_doc(User, company, data["owner"])
            if owner is None:
                return "Owner not found in your company."
            doc.owner = owner
        else:
            doc.owner = None
    return None


def find_duplicates(model, company, email="", phone="", exclude_id=None):
    """Return documents in the same company with the same email or phone."""
    from mongoengine import Q

    query = None
    if email:
        query = Q(email__iexact=email)
    if phone:
        phone_q = Q(phone=phone)
        query = phone_q if query is None else (query | phone_q)
    if query is None:
        return []
    qs = model.objects(company=company).filter(query)
    if exclude_id:
        qs = qs.filter(id__ne=exclude_id)
    return list(qs.limit(5))