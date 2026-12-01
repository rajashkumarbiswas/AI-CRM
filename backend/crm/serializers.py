from .helpers import iso, owner_dict


def contact_to_dict(c):
    return {"name": c.name, "email": c.email, "phone": c.phone, "position": c.position}


def customer_to_dict(c):
    return {
        "id": str(c.id),
        "name": c.name,
        "industry": c.industry,
        "website": c.website,
        "email": c.email,
        "phone": c.phone,
        "status": c.status,
        "tags": list(c.tags),
        "contacts": [contact_to_dict(x) for x in c.contacts],
        "custom_fields": dict(c.custom_fields or {}),
        "notes": c.notes,
        "owner": owner_dict(c.owner),
        "created_at": iso(c.created_at),
        "updated_at": iso(c.updated_at),
    }


def lead_to_dict(lead):
    converted = getattr(lead.converted_customer, "id", None)
    return {
        "id": str(lead.id),
        "name": lead.name,
        "company_name": lead.company_name,
        "email": lead.email,
        "phone": lead.phone,
        "source": lead.source,
        "stage": lead.stage,
        "score": lead.score,
        "priority": lead.priority,
        "estimated_value": lead.estimated_value,
        "tags": list(lead.tags),
        "notes": lead.notes,
        "owner": owner_dict(lead.owner),
        "converted_customer_id": str(converted) if converted else None,
        "created_at": iso(lead.created_at),
        "updated_at": iso(lead.updated_at),
    }