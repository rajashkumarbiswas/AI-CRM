from .models import Role

MODULES = [
    "customers",
    "leads",
    "deals",
    "tasks",
    "communications",
    "ai",
    "reports",
    "settings",
    "users",
]

ACTIONS = ["view", "create", "edit", "delete", "export", "assign", "approve", "manage"]

FULL = list(ACTIONS)
WORK = ["view", "create", "edit"]
CRUD = ["view", "create", "edit", "delete"]
SALES = ["view", "create", "edit", "delete", "export", "assign", "approve"]

DEFAULT_ROLES = {
    "Super Admin": {m: FULL for m in MODULES},
    "Admin": {**{m: FULL for m in MODULES}, "settings": ["view", "edit"]},
    "Sales Manager": {
        "customers": SALES,
        "leads": SALES,
        "deals": SALES,
        "tasks": CRUD,
        "communications": CRUD,
        "ai": ["view", "create"],
        "reports": ["view", "export"],
        "users": ["view"],
    },
    "Sales Executive": {
        "customers": WORK,
        "leads": WORK,
        "deals": WORK,
        "tasks": WORK,
        "communications": WORK,
        "ai": ["view", "create"],
        "reports": ["view"],
    },
    "Marketing Manager": {
        "customers": ["view", "edit", "export"],
        "leads": ["view", "create", "edit", "export", "assign"],
        "communications": WORK,
        "ai": ["view", "create"],
        "reports": ["view", "export"],
    },
    "Support Executive": {
        "customers": ["view", "edit"],
        "leads": ["view"],
        "tasks": WORK,
        "communications": WORK,
    },
    "Finance Manager": {
        "customers": ["view"],
        "deals": ["view", "approve", "export"],
        "reports": ["view", "export"],
    },
    "Viewer": {
        "customers": ["view"],
        "leads": ["view"],
        "deals": ["view"],
        "tasks": ["view"],
        "communications": ["view"],
        "reports": ["view"],
    },
}


def seed_default_roles(company):
    """Create the 8 default roles for a new company. Returns {name: Role}."""
    roles = {}
    for name, perms in DEFAULT_ROLES.items():
        full_map = {module: perms.get(module, []) for module in MODULES}
        roles[name] = Role(
            company=company, name=name, permissions=full_map, is_system=True
        ).save()
    return roles