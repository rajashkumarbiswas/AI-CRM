import datetime

from accounts.models import User
from rest_framework.response import Response
from rest_framework.views import APIView

from .deal_models import DEFAULT_STAGES, Deal, DealHistory, DealProduct, Pipeline, Stage
from .helpers import clean_str, get_doc, iso, owner_dict
from .models import Customer, utcnow
from .permissions import check_permission

NOT_FOUND = {"detail": "Not found."}


# ------------------------------------------------------------- Pipelines
def ensure_pipeline(company):
    """Return the company's first pipeline, creating a default one if none exists."""
    pipeline = Pipeline.objects(company=company).order_by("created_at").first()
    if pipeline is None:
        pipeline = Pipeline(
            company=company,
            name="Sales Pipeline",
            stages=[Stage(**s) for s in DEFAULT_STAGES],
        )
        pipeline.save()
    return pipeline


def pick_pipeline(company, pipeline_id):
    if pipeline_id:
        return get_doc(Pipeline, company, pipeline_id)
    return ensure_pipeline(company)


def pipeline_to_dict(p):
    return {
        "id": str(p.id),
        "name": p.name,
        "stages": [
            {"key": s.key, "name": s.name, "probability": s.probability, "kind": s.kind}
            for s in p.stages
        ],
    }


class PipelineListCreate(APIView):
    def get(self, request):
        denied = check_permission(request.user, "deals", "view")
        if denied:
            return denied
        company = request.user.company
        ensure_pipeline(company)
        items = Pipeline.objects(company=company).order_by("created_at")
        return Response({"results": [pipeline_to_dict(p) for p in items]})

    def post(self, request):
        denied = check_permission(request.user, "deals", "create")
        if denied:
            return denied
        name = clean_str(request.data.get("name"))
        if not name:
            return Response({"detail": "Pipeline name is required."}, status=400)
        pipeline = Pipeline(
            company=request.user.company,
            name=name[:100],
            stages=[Stage(**s) for s in DEFAULT_STAGES],
        )
        pipeline.save()
        return Response(pipeline_to_dict(pipeline), status=201)


# ----------------------------------------------------------------- Deals
def deal_to_dict(deal, pipeline=None):
    pipeline = pipeline or deal.pipeline
    stage = pipeline.get_stage(deal.stage) if hasattr(pipeline, "get_stage") else None
    customer = deal.customer
    close = deal.expected_close_date
    return {
        "id": str(deal.id),
        "pipeline": str(getattr(pipeline, "id", "")),
        "title": deal.title,
        "stage": deal.stage,
        "stage_name": stage.name if stage else deal.stage,
        "status": stage.kind if stage else "open",
        "value": deal.value,
        "probability": deal.probability,
        "expected_close_date": close.strftime("%Y-%m-%d") if close else None,
        "customer": (
            {"id": str(customer.id), "name": customer.name}
            if customer is not None and hasattr(customer, "name")
            else None
        ),
        "owner": owner_dict(deal.owner),
        "products": [
            {"name": p.name, "quantity": p.quantity, "unit_price": p.unit_price}
            for p in deal.products
        ],
        "discount_percent": deal.discount_percent,
        "tax_percent": deal.tax_percent,
        "notes": deal.notes,
        "history": [
            {"from": h.from_stage, "to": h.to_stage, "by": h.by, "at": iso(h.at)}
            for h in deal.history
        ],
        "created_at": iso(deal.created_at),
        "updated_at": iso(deal.updated_at),
    }


def read_number(data, key, current, low, high, label):
    if key not in data:
        return current, None
    raw = data[key]
    if raw in ("", None):
        return 0, None
    try:
        number = float(raw)
    except (TypeError, ValueError):
        return current, f"{label} must be a number."
    if number < low or number > high:
        return current, f"{label} must be between {low} and {high}."
    return number, None


def change_stage(deal, pipeline, key, user):
    stage = pipeline.get_stage(key)
    if stage is None:
        return "Unknown stage."
    if key != deal.stage:
        deal.history.append(
            DealHistory(from_stage=deal.stage, to_stage=key, by=user.full_name, at=utcnow())
        )
        deal.stage = key
        deal.probability = stage.probability
        deal.stage_changed_at = utcnow()
    return None


def fill_deal(deal, data, company, pipeline, user, creating):
    if "title" in data:
        deal.title = clean_str(data["title"])
    if not deal.title:
        return "Title is required."
    if "notes" in data:
        deal.notes = clean_str(data["notes"])

    # Stage
    if creating:
        key = clean_str(data.get("stage")) or pipeline.stages[0].key
        error = change_stage(deal, pipeline, key, user)
        if error:
            return error
    elif "stage" in data and clean_str(data["stage"]) != deal.stage:
        error = change_stage(deal, pipeline, clean_str(data["stage"]), user)
        if error:
            return error

    # Numbers
    number, error = read_number(data, "probability", deal.probability, 0, 100, "Probability")
    if error:
        return error
    deal.probability = int(number)
    deal.discount_percent, error = read_number(
        data, "discount_percent", deal.discount_percent, 0, 100, "Discount"
    )
    if error:
        return error
    deal.tax_percent, error = read_number(data, "tax_percent", deal.tax_percent, 0, 100, "Tax")
    if error:
        return error

    # Close date
    if "expected_close_date" in data:
        raw = data["expected_close_date"]
        if raw:
            try:
                deal.expected_close_date = datetime.datetime.strptime(str(raw)[:10], "%Y-%m-%d")
            except ValueError:
                return "Expected close date must look like YYYY-MM-DD."
        else:
            deal.expected_close_date = None

    # Customer and owner (must belong to the same company)
    if "customer" in data:
        if data["customer"]:
            customer = get_doc(Customer, company, data["customer"])
            if customer is None:
                return "Customer not found in your company."
            deal.customer = customer
        else:
            deal.customer = None
    if "owner" in data and data["owner"]:
        owner = get_doc(User, company, data["owner"])
        if owner is None:
            return "Owner not found in your company."
        deal.owner = owner
    if deal.owner is None:
        deal.owner = user

    # Products
    if "products" in data:
        raw = data["products"]
        if not isinstance(raw, list):
            return "Products must be a list."
        items = []
        for item in raw[:50]:
            if not isinstance(item, dict):
                return "Invalid product."
            name = clean_str(item.get("name"))
            if not name:
                continue
            try:
                quantity = float(item.get("quantity") or 1)
                unit_price = float(item.get("unit_price") or 0)
            except (TypeError, ValueError):
                return "Product quantity and price must be numbers."
            if quantity <= 0 or unit_price < 0:
                return "Product quantity must be above 0 and price cannot be negative."
            items.append(DealProduct(name=name[:200], quantity=quantity, unit_price=unit_price))
        deal.products = items

    # Value: calculated from products when there are any
    if deal.products:
        subtotal = sum(p.quantity * p.unit_price for p in deal.products)
        after_discount = subtotal * (1 - deal.discount_percent / 100)
        deal.value = round(after_discount * (1 + deal.tax_percent / 100), 2)
    else:
        deal.value, error = read_number(data, "value", deal.value, 0, 1e12, "Value")
        if error:
            return error
    return None


class DealListCreate(APIView):
    def get(self, request):
        denied = check_permission(request.user, "deals", "view")
        if denied:
            return denied
        company = request.user.company
        pipeline = pick_pipeline(company, request.query_params.get("pipeline"))
        if pipeline is None:
            return Response(NOT_FOUND, status=404)
        qs = Deal.objects(company=company, pipeline=pipeline)
        q = request.query_params.get("q", "").strip()
        if q:
            qs = qs.filter(title__icontains=q)
        deals = list(qs.order_by("-updated_at").limit(500))
        return Response({"results": [deal_to_dict(d, pipeline) for d in deals], "total": len(deals)})

    def post(self, request):
        denied = check_permission(request.user, "deals", "create")
        if denied:
            return denied
        company = request.user.company
        pipeline = pick_pipeline(company, request.data.get("pipeline"))
        if pipeline is None:
            return Response({"detail": "Pipeline not found."}, status=404)
        deal = Deal(company=company, pipeline=pipeline)
        error = fill_deal(deal, request.data, company, pipeline, request.user, creating=True)
        if error:
            return Response({"detail": error}, status=400)
        deal.save()
        return Response(deal_to_dict(deal, pipeline), status=201)


class DealDetail(APIView):
    def get(self, request, pk):
        denied = check_permission(request.user, "deals", "view")
        if denied:
            return denied
        deal = get_doc(Deal, request.user.company, pk)
        if not deal:
            return Response(NOT_FOUND, status=404)
        return Response(deal_to_dict(deal))

    def put(self, request, pk):
        denied = check_permission(request.user, "deals", "edit")
        if denied:
            return denied
        company = request.user.company
        deal = get_doc(Deal, company, pk)
        if not deal:
            return Response(NOT_FOUND, status=404)
        error = fill_deal(deal, request.data, company, deal.pipeline, request.user, creating=False)
        if error:
            return Response({"detail": error}, status=400)
        deal.save()
        return Response(deal_to_dict(deal))

    patch = put

    def delete(self, request, pk):
        denied = check_permission(request.user, "deals", "delete")
        if denied:
            return denied
        deal = get_doc(Deal, request.user.company, pk)
        if not deal:
            return Response(NOT_FOUND, status=404)
        deal.delete()
        return Response(status=204)


class DealMove(APIView):
    """Move a deal to another stage (used by Kanban drag and drop)."""

    def post(self, request, pk):
        denied = check_permission(request.user, "deals", "edit")
        if denied:
            return denied
        deal = get_doc(Deal, request.user.company, pk)
        if not deal:
            return Response(NOT_FOUND, status=404)
        error = change_stage(deal, deal.pipeline, clean_str(request.data.get("stage")), request.user)
        if error:
            return Response({"detail": error}, status=400)
        deal.save()
        return Response(deal_to_dict(deal))