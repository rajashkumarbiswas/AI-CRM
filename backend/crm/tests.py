"""API tests. They run on an in-memory fake MongoDB (mongomock), never on Atlas."""
import mongoengine
import mongomock
from django.core.cache import cache
from django.test import SimpleTestCase
from mongoengine.base.common import _document_registry
from rest_framework.test import APIClient

from accounts.models import User


def api(token=None):
    client = APIClient()
    if token:
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    return client


class ApiTestCase(SimpleTestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        mongoengine.disconnect_all()
        mongoengine.connect("crm_test", alias="default", mongo_client_class=mongomock.MongoClient)
        # Forget collections cached from the real connection.
        for doc in _document_registry.values():
            if hasattr(doc, "_collection"):
                doc._collection = None
        # Safety stop: never run these tests on the real database.
        assert isinstance(mongoengine.get_connection(), mongomock.MongoClient)

    @classmethod
    def tearDownClass(cls):
        mongoengine.disconnect_all()
        super().tearDownClass()

    def setUp(self):
        mongoengine.get_connection().drop_database("crm_test")
        cache.clear()  # reset the rate limit counters

    def register(self, company, email, password="Password123"):
        res = api().post(
            "/api/auth/register/",
            {"company_name": company, "full_name": "Owner", "email": email, "password": password},
            format="json",
        )
        self.assertEqual(res.status_code, 201, res.data)
        return res.data["token"]


class AuthTests(ApiTestCase):
    def test_register_login_and_me(self):
        token = self.register("Acme", "owner@acme.com")
        res = api(token).get("/api/auth/me/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["user"]["role"]["name"], "Super Admin")
        login = api().post("/api/auth/login/", {"email": "owner@acme.com", "password": "Password123"}, format="json")
        self.assertEqual(login.status_code, 200)
        self.assertIn("token", login.data)

    def test_wrong_password_is_rejected(self):
        self.register("Acme", "owner@acme.com")
        res = api().post("/api/auth/login/", {"email": "owner@acme.com", "password": "wrong"}, format="json")
        self.assertIn(res.status_code, (400, 401))

    def test_password_is_stored_hashed(self):
        self.register("Acme", "owner@acme.com", "Password123")
        user = User.objects(email="owner@acme.com").first()
        self.assertNotEqual(user.password_hash, "Password123")
        self.assertTrue(user.check_password("Password123"))

    def test_api_needs_a_token(self):
        self.assertEqual(api().get("/api/leads/").status_code, 401)

    def test_login_is_rate_limited(self):
        self.register("Acme", "owner@acme.com")
        codes = [
            api().post("/api/auth/login/", {"email": "owner@acme.com", "password": "bad"}, format="json").status_code
            for _ in range(40)
        ]
        self.assertIn(429, codes)


class TenantTests(ApiTestCase):
    def test_companies_cannot_see_each_others_data(self):
        a = api(self.register("Company A", "a@a.com"))
        b = api(self.register("Company B", "b@b.com"))
        lead = a.post("/api/leads/", {"name": "Secret Lead", "email": "x@x.com"}, format="json")
        self.assertEqual(lead.status_code, 201)
        lead_id = lead.data["id"]

        self.assertEqual(b.get("/api/leads/").data["total"], 0)
        self.assertEqual(b.get(f"/api/leads/{lead_id}/").status_code, 404)
        self.assertEqual(b.delete(f"/api/leads/{lead_id}/").status_code, 404)
        self.assertEqual(a.get(f"/api/leads/{lead_id}/").status_code, 200)


class LeadTests(ApiTestCase):
    def test_duplicate_lead_is_blocked_unless_forced(self):
        c = api(self.register("Acme", "owner@acme.com"))
        body = {"name": "Sarah", "email": "sarah@abc.com"}
        self.assertEqual(c.post("/api/leads/", body, format="json").status_code, 201)
        self.assertEqual(c.post("/api/leads/", body, format="json").status_code, 409)
        self.assertEqual(c.post("/api/leads/", {**body, "force": True}, format="json").status_code, 201)

    def test_invalid_email_is_rejected(self):
        c = api(self.register("Acme", "owner@acme.com"))
        res = c.post("/api/leads/", {"name": "Bad", "email": "not-an-email"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_convert_lead_creates_customer(self):
        c = api(self.register("Acme", "owner@acme.com"))
        lead = c.post("/api/leads/", {"name": "Mia", "company_name": "Mia Ltd", "email": "mia@m.com"}, format="json")
        res = c.post(f"/api/leads/{lead.data['id']}/convert/")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["lead"]["stage"], "converted")
        self.assertEqual(c.get("/api/customers/").data["total"], 1)


class DealTests(ApiTestCase):
    def test_moving_a_deal_to_won_updates_status(self):
        c = api(self.register("Acme", "owner@acme.com"))
        pipeline = c.get("/api/pipelines/").data["results"][0]
        deal = c.post("/api/deals/", {"title": "Big deal", "value": 1000, "pipeline": pipeline["id"]}, format="json")
        self.assertEqual(deal.status_code, 201)
        moved = c.post(f"/api/deals/{deal.data['id']}/move/", {"stage": "won"}, format="json")
        self.assertEqual(moved.status_code, 200)
        self.assertEqual(moved.data["status"], "won")
        self.assertEqual(moved.data["probability"], 100)


class PermissionTests(ApiTestCase):
    def test_viewer_cannot_create_leads(self):
        owner = api(self.register("Acme", "owner@acme.com"))
        roles = owner.get("/api/roles/").data["results"]
        viewer_role = next(r for r in roles if r["name"] == "Viewer")["id"]
        made = owner.post(
            "/api/users/",
            {"full_name": "View Only", "email": "viewer@acme.com", "password": "Viewer12345", "role": viewer_role},
            format="json",
        )
        self.assertEqual(made.status_code, 201, made.data)
        login = api().post("/api/auth/login/", {"email": "viewer@acme.com", "password": "Viewer12345"}, format="json")
        viewer = api(login.data["token"])
        self.assertEqual(viewer.post("/api/leads/", {"name": "Nope"}, format="json").status_code, 403)
        self.assertEqual(viewer.get("/api/audit-logs/").status_code, 403)

    def test_super_admin_role_cannot_be_changed(self):
        owner = api(self.register("Acme", "owner@acme.com"))
        roles = owner.get("/api/roles/").data["results"]
        super_id = next(r for r in roles if r["name"] == "Super Admin")["id"]
        res = owner.put(f"/api/roles/{super_id}/", {"permissions": {}}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_cannot_deactivate_yourself(self):
        owner = api(self.register("Acme", "owner@acme.com"))
        me = owner.get("/api/auth/me/").data["user"]["id"]
        res = owner.put(f"/api/users/{me}/", {"is_active": False}, format="json")
        self.assertEqual(res.status_code, 400)


class AuditTests(ApiTestCase):
    def test_writes_are_recorded_in_the_audit_log(self):
        c = api(self.register("Acme", "owner@acme.com"))
        c.post("/api/leads/", {"name": "Logged Lead"}, format="json")
        logs = c.get("/api/audit-logs/").data["results"]
        self.assertTrue(any(l["action"] == "create" and l["entity"] == "lead" for l in logs))