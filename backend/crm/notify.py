from accounts.models import Role, User

from .auto_models import AuditLog, Notification


def notify(company, user, title, body="", link="", kind="info", key=""):
    """Create one notification. Does nothing if the user is missing."""
    if user is None or not hasattr(user, "full_name"):
        return None
    item = Notification(
        company=company,
        user=user,
        kind=kind,
        title=title[:200],
        body=(body or "")[:500],
        link=link or "",
        key=key,
    )
    item.save()
    return item


def notify_once(key, company, user, title, body="", link="", kind="info"):
    """Like notify, but never sends the same key to the same user twice."""
    if user is None or not hasattr(user, "full_name"):
        return False
    if Notification.objects(user=user, key=key).first():
        return False
    notify(company, user, title, body, link, kind, key)
    return True


def notify_role(company, role_name, title, body="", link="", kind="info"):
    """Notify every active user who has this role. Returns how many were notified."""
    role = Role.objects(company=company, name=role_name).first()
    if role is None:
        return 0
    count = 0
    for person in User.objects(company=company, role=role, is_active=True):
        if notify(company, person, title, body, link, kind):
            count += 1
    return count


def audit(company, user, action, entity="", entity_id="", detail="", ip="", user_name=None):
    person = user if hasattr(user, "full_name") else None
    name = user_name or (person.full_name if person else "System")
    AuditLog(
        company=company,
        user=person,
        user_name=name[:120],
        action=action[:40],
        entity=entity[:40],
        entity_id=str(entity_id or "")[:40],
        detail=(detail or "")[:500],
        ip=ip or "",
    ).save()