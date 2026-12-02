from django.apps import AppConfig


class CrmConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "crm"

    def ready(self):
        # Connect the audit log and automation hooks (see api_hooks.py).
        from . import api_hooks

        api_hooks.install()