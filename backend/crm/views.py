from mongoengine import Q
from rest_framework.response import Response
from rest_framework.views import APIView

from .helpers import apply_common, clean_str, find_duplicates, get_doc, paginate
from .models import CUSTOMER_STATUSES, LEAD_STAGES, Contact, Customer, Lead
from .permissions import check_permission
from .serializers import customer_to_dict, lead_to_dict

NOT_FOUND = {"detail": "Not found."}


def duplicate_response(duplicates, serializer):
    return Response(
        {
            "detail": "A record with the same email or phone already exists.",
            "duplicates": [serializer(d) for d in duplicates],
            "hint": "Send force=true to create it anyway.",
        },
        status=409,
    )


def parse_contacts(raw):
    if not isinstance(raw, list):
        return None, "Contacts must be a list."
    contacts = []
    for item in raw[:20]:
        if not isinstance(item, dict) or not clean_str(item.get("name")):
            return None, "Each contact needs a name."
        contacts.append(
            Contact(
                name=clean_str(item.get("name")),
                email=clean_str(item.get("email")),
                phone=clean_str(item.get("phone")),
                position=clean_str(item.get("position")),
            )
        )
    return contacts, None


# ---------------------------------------------------------------- Customers
CUSTOMER_FIELDS = ["name", "industry", "website", "email", "phone", "status", "notes"]


def fill_customer(customer, data, company):
    error = apply_common(customer, data, company, CUSTOMER_FIELDS)
    if error:
        return error
    if "status" in data and customer.status not in CUSTOMER_STATUSES:
        return f"Status must be one of: {', '.join(CUSTOMER_STATUSES)}."
    if "contacts" in data:
        contacts, error = parse_contacts(data["contacts"])
        if error:
            return error
        customer.contacts = contacts
    if "custom_fields" in data:
        if not isinstance(data["custom_fields"], dict):
            return "Custom fields must be an object."
        customer.custom_fields = data["custom_fields"]
    if not customer.name:
        return "Name is required."
    return None


class CustomerListCreate(APIView):
    def get(self, request):
        denied = check_permission(request.user, "customers", "view")
        if denied:
            return denied
        qs = Customer.objects(company=request.user.company)
        q = request.query_params.get("q", "").strip()
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(email__icontains=q) | Q(industry__icontains=q))
        status = request.query_params.get("status")
        if status:
            qs = qs.filter(status=status)
        tag = request.query_params.get("tag")
        if tag:
            qs = qs.filter(tags=tag)
        return Response(paginate(qs.order_by("-created_at"), request, customer_to_dict))

    def post(self, request):
        denied = check_permission(request.user, "customers", "create")
        if denied:
            return denied
        company = request.user.company
        data = request.data
        customer = Customer(company=company)
        error = fill_customer(customer, data, company)
        if error:
            return Response({"detail": error}, status=400)
        if not data.get("force"):
            dups = find_duplicates(Customer, company, customer.email, customer.phone)
            if dups:
                return duplicate_response(dups, customer_to_dict)
        customer.save()
        return Response(customer_to_dict(customer), status=201)


class CustomerDetail(APIView):
    def get(self, request, pk):
        denied = check_permission(request.user, "customers", "view")
        if denied:
            return denied
        customer = get_doc(Customer, request.user.company, pk)
        if not customer:
            return Response(NOT_FOUND, status=404)
        return Response(customer_to_dict(customer))

    def put(self, request, pk):
        denied = check_permission(request.user, "customers", "edit")
        if denied:
            return denied
        company = request.user.company
        customer = get_doc(Customer, company, pk)
        if not customer:
            return Response(NOT_FOUND, status=404)
        error = fill_customer(customer, request.data, company)
        if error:
            return Response({"detail": error}, status=400)
        customer.save()
        return Response(customer_to_dict(customer))

    patch = put

    def delete(self, request, pk):
        denied = check_permission(request.user, "customers", "delete")
        if denied:
            return denied
        customer = get_doc(Customer, request.user.company, pk)
        if not customer:
            return Response(NOT_FOUND, status=404)
        customer.delete()
        return Response(status=204)


# -------------------------------------------------------------------- Leads
LEAD_FIELDS = ["name", "company_name", "email", "phone", "source", "stage", "notes"]


def fill_lead(lead, data, company):
    error = apply_common(lead, data, company, LEAD_FIELDS)
    if error:
        return error
    if "stage" in data and lead.stage not in LEAD_STAGES:
        return f"Stage must be one of: {', '.join(LEAD_STAGES)}."
    if "estimated_value" in data:
        try:
            lead.estimated_value = float(data["estimated_value"] or 0)
        except (TypeError, ValueError):
            return "Estimated value must be a number."
    if not lead.name:
        return "Name is required."
    return None


class LeadListCreate(APIView):
    def get(self, request):
        denied = check_permission(request.user, "leads", "view")
        if denied:
            return denied
        qs = Lead.objects(company=request.user.company)
        params = request.query_params
        q = params.get("q", "").strip()
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(email__icontains=q) | Q(company_name__icontains=q))
        for field in ("stage", "source"):
            value = params.get(field)
            if value:
                qs = qs.filter(**{field: value})
        owner = params.get("owner")
        if owner:
            qs = qs.filter(owner=owner)
        priority = params.get("priority")
        if priority == "high":
            qs = qs.filter(score__gte=80)
        elif priority == "medium":
            qs = qs.filter(score__gte=50, score__lt=80)
        elif priority == "low":
            qs = qs.filter(score__lt=50)
        return Response(paginate(qs.order_by("-created_at"), request, lead_to_dict))

    def post(self, request):
        denied = check_permission(request.user, "leads", "create")
        if denied:
            return denied
        company = request.user.company
        data = request.data
        lead = Lead(company=company)
        error = fill_lead(lead, data, company)
        if error:
            return Response({"detail": error}, status=400)
        if lead.owner is None:
            lead.owner = request.user  # default owner is the creator
        if not data.get("force"):
            dups = find_duplicates(Lead, company, lead.email, lead.phone)
            if dups:
                return duplicate_response(dups, lead_to_dict)
        lead.save()
        return Response(lead_to_dict(lead), status=201)


class LeadDetail(APIView):
    def get(self, request, pk):
        denied = check_permission(request.user, "leads", "view")
        if denied:
            return denied
        lead = get_doc(Lead, request.user.company, pk)
        if not lead:
            return Response(NOT_FOUND, status=404)
        return Response(lead_to_dict(lead))

    def put(self, request, pk):
        denied = check_permission(request.user, "leads", "edit")
        if denied:
            return denied
        company = request.user.company
        lead = get_doc(Lead, company, pk)
        if not lead:
            return Response(NOT_FOUND, status=404)
        error = fill_lead(lead, request.data, company)
        if error:
            return Response({"detail": error}, status=400)
        lead.save()
        return Response(lead_to_dict(lead))

    patch = put

    def delete(self, request, pk):
        denied = check_permission(request.user, "leads", "delete")
        if denied:
            return denied
        lead = get_doc(Lead, request.user.company, pk)
        if not lead:
            return Response(NOT_FOUND, status=404)
        lead.delete()
        return Response(status=204)


class LeadConvert(APIView):
    """Turn a lead into a customer (lead-to-customer conversion)."""

    def post(self, request, pk):
        denied = check_permission(request.user, "leads", "edit")
        if denied:
            return denied
        denied = check_permission(request.user, "customers", "create")
        if denied:
            return denied
        company = request.user.company
        lead = get_doc(Lead, company, pk)
        if not lead:
            return Response(NOT_FOUND, status=404)
        if lead.converted_customer is not None:
            return Response({"detail": "This lead is already converted."}, status=400)

        customer = Customer(
            company=company,
            name=lead.company_name or lead.name,
            email=lead.email,
            phone=lead.phone,
            status="active",
            tags=list(lead.tags),
            notes=lead.notes,
            owner=lead.owner,
            contacts=[Contact(name=lead.name, email=lead.email, phone=lead.phone)],
        )
        customer.save()
        lead.stage = "converted"
        lead.converted_customer = customer
        lead.save()
        return Response(
            {"lead": lead_to_dict(lead), "customer": customer_to_dict(customer)},
            status=201,
        )