import datetime

from mongoengine import Q
from rest_framework.response import Response
from rest_framework.views import APIView

from .comm_models import COMM_KINDS, DIRECTIONS, Communication
from .deal_models import Deal
from .deal_views import deal_to_dict
from .helpers import clean_str, get_doc, iso, paginate
from .models import Customer, Lead, utcnow
from .permissions import check_permission
from .serializers import customer_to_dict

NOT_FOUND = {"detail": "Not found."}


def comm_to_dict(c):
    cust, lead, by = c.customer, c.lead, c.created_by
    return {
        "id": str(c.id),
        "kind": c.kind,
        "direction": c.direction,
        "subject": c.subject,
        "body": c.body,
        "occurred_at": iso(c.occurred_at),
        "customer": {"id": str(cust.id), "name": cust.name} if hasattr(cust, "name") else None,
        "lead": {"id": str(lead.id), "name": lead.name} if hasattr(lead, "name") else None,
        "created_by": by.full_name if hasattr(by, "full_name") else None,
    }


def parse_when(raw):
    """Accept an ISO date-time. Returns (naive UTC datetime, error)."""
    if not raw:
        return utcnow(), None
    text = str(raw).strip()
    if text.endswith("Z"):
        text = text[:-1]
    try:
        moment = datetime.datetime.fromisoformat(text)
    except ValueError:
        return None, "Date and time are not valid."
    if moment.tzinfo is not None:
        moment = moment.astimezone(datetime.timezone.utc).replace(tzinfo=None)
    return moment, None


def allowed(user, module):
    return check_permission(user, module, "view") is None


class CommunicationListCreate(APIView):
    def get(self, request):
        denied = check_permission(request.user, "communications", "view")
        if denied:
            return denied
        company = request.user.company
        qs = Communication.objects(company=company)
        params = request.query_params

        customer_id = params.get("customer")
        if customer_id:
            customer = get_doc(Customer, company, customer_id)
            if customer is None:
                return Response(NOT_FOUND, status=404)
            qs = qs.filter(customer=customer)
        kind = params.get("kind")
        if kind:
            qs = qs.filter(kind=kind)
        q = params.get("q", "").strip()
        if q:
            qs = qs.filter(Q(subject__icontains=q) | Q(body__icontains=q))
        return Response(paginate(qs.order_by("-occurred_at"), request, comm_to_dict))

    def post(self, request):
        denied = check_permission(request.user, "communications", "create")
        if denied:
            return denied
        company = request.user.company
        data = request.data

        kind = clean_str(data.get("kind")).lower()
        if kind not in COMM_KINDS:
            return Response({"detail": f"Type must be one of: {', '.join(COMM_KINDS)}."}, status=400)
        direction = clean_str(data.get("direction")).lower()
        if not direction:
            direction = "internal" if kind in ("note", "meeting") else "outbound"
        if direction not in DIRECTIONS:
            return Response({"detail": "Direction is not valid."}, status=400)

        subject = clean_str(data.get("subject"))[:200]
        body = clean_str(data.get("body"))[:5000]
        if not subject and not body:
            return Response({"detail": "Write a subject or some details."}, status=400)

        customer = lead = None
        if data.get("customer"):
            customer = get_doc(Customer, company, data["customer"])
            if customer is None:
                return Response({"detail": "Customer not found in your company."}, status=400)
        if data.get("lead"):
            lead = get_doc(Lead, company, data["lead"])
            if lead is None:
                return Response({"detail": "Lead not found in your company."}, status=400)
        if customer is None and lead is None:
            return Response({"detail": "Choose a customer or a lead."}, status=400)

        when, error = parse_when(data.get("occurred_at"))
        if error:
            return Response({"detail": error}, status=400)

        comm = Communication(
            company=company,
            customer=customer,
            lead=lead,
            kind=kind,
            direction=direction,
            subject=subject,
            body=body,
            occurred_at=when,
            created_by=request.user,
        )
        comm.save()
        return Response(comm_to_dict(comm), status=201)


class CommunicationDetail(APIView):
    def delete(self, request, pk):
        denied = check_permission(request.user, "communications", "delete")
        if denied:
            return denied
        comm = get_doc(Communication, request.user.company, pk)
        if not comm:
            return Response(NOT_FOUND, status=404)
        comm.delete()
        return Response(status=204)


class CustomerTimeline(APIView):
    """Everything the customer details page needs in one call."""

    def get(self, request, pk):
        user = request.user
        denied = check_permission(user, "customers", "view")
        if denied:
            return denied
        customer = get_doc(Customer, user.company, pk)
        if not customer:
            return Response(NOT_FOUND, status=404)

        comms, deals = [], []
        if allowed(user, "communications"):
            qs = Communication.objects(company=user.company, customer=customer)
            comms = [comm_to_dict(c) for c in qs.order_by("-occurred_at").limit(200)]
        if allowed(user, "deals"):
            qs = Deal.objects(company=user.company, customer=customer)
            deals = [deal_to_dict(d) for d in qs.order_by("-updated_at").limit(100)]
        return Response(
            {"customer": customer_to_dict(customer), "communications": comms, "deals": deals}
        )