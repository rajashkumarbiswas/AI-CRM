import csv
import io
import re

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.http import HttpResponse
from rest_framework.response import Response
from rest_framework.views import APIView

from .helpers import clean_str, find_duplicates
from .models import CUSTOMER_STATUSES, LEAD_STAGES, Customer, Lead
from .permissions import check_permission

MAX_ROWS = 1000
MAX_CHARS = 2_000_000

LEAD_COLUMNS = ["name", "company_name", "email", "phone", "source", "stage", "estimated_value", "tags", "notes"]
CUSTOMER_COLUMNS = ["name", "industry", "website", "email", "phone", "status", "tags", "notes"]


def safe_cell(value):
    """Stop spreadsheet formula injection (cells starting with = + - @)."""
    text = "" if value is None else str(value)
    if text[:1] in ("=", "+", "-", "@"):
        return "'" + text
    return text


def csv_response(docs, columns, row_fn, filename):
    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    writer = csv.writer(response)
    writer.writerow(columns)
    for doc in docs:
        writer.writerow([safe_cell(v) for v in row_fn(doc)])
    return response


def read_rows(request):
    text = request.data.get("csv")
    if not isinstance(text, str) or not text.strip():
        return None, "CSV content is missing."
    if len(text) > MAX_CHARS:
        return None, "CSV file is too large."
    reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
    rows = []
    for raw in reader:
        rows.append({(k or "").strip().lower(): v for k, v in raw.items() if k})
        if len(rows) > MAX_ROWS:
            return None, f"Maximum {MAX_ROWS} rows per import."
    if not rows:
        return None, "No data rows found."
    return rows, None


def split_tags(value):
    return [t.strip() for t in re.split(r"[;,]", value or "") if t.strip()][:20]


def check_email(email):
    if not email:
        return True
    try:
        validate_email(email)
        return True
    except DjangoValidationError:
        return False


def summary(created, skipped, errors):
    return Response({"created": created, "skipped_duplicates": skipped, "errors": errors[:20]})


class LeadExport(APIView):
    def get(self, request):
        denied = check_permission(request.user, "leads", "export")
        if denied:
            return denied
        qs = Lead.objects(company=request.user.company).order_by("-created_at")
        return csv_response(
            qs,
            LEAD_COLUMNS,
            lambda d: [d.name, d.company_name, d.email, d.phone, d.source, d.stage,
                       d.estimated_value, ";".join(d.tags), d.notes],
            "leads.csv",
        )


class LeadImport(APIView):
    def post(self, request):
        denied = check_permission(request.user, "leads", "create")
        if denied:
            return denied
        rows, error = read_rows(request)
        if error:
            return Response({"detail": error}, status=400)
        company = request.user.company
        created = skipped = 0
        errors = []
        for i, row in enumerate(rows, start=2):
            name = clean_str(row.get("name"))
            email = clean_str(row.get("email"))
            phone = clean_str(row.get("phone"))
            if not name:
                errors.append(f"Row {i}: name is required.")
                continue
            if not check_email(email):
                errors.append(f"Row {i}: invalid email.")
                continue
            try:
                value = float(clean_str(row.get("estimated_value")) or 0)
            except ValueError:
                errors.append(f"Row {i}: estimated_value must be a number.")
                continue
            if find_duplicates(Lead, company, email, phone):
                skipped += 1
                continue
            stage = clean_str(row.get("stage")).lower()
            Lead(
                company=company,
                name=name,
                company_name=clean_str(row.get("company_name")),
                email=email,
                phone=phone,
                source=clean_str(row.get("source")) or "import",
                stage=stage if stage in LEAD_STAGES else "new",
                estimated_value=value,
                tags=split_tags(row.get("tags")),
                notes=clean_str(row.get("notes")),
                owner=request.user,
            ).save()
            created += 1
        return summary(created, skipped, errors)


class CustomerExport(APIView):
    def get(self, request):
        denied = check_permission(request.user, "customers", "export")
        if denied:
            return denied
        qs = Customer.objects(company=request.user.company).order_by("-created_at")
        return csv_response(
            qs,
            CUSTOMER_COLUMNS,
            lambda d: [d.name, d.industry, d.website, d.email, d.phone, d.status,
                       ";".join(d.tags), d.notes],
            "customers.csv",
        )


class CustomerImport(APIView):
    def post(self, request):
        denied = check_permission(request.user, "customers", "create")
        if denied:
            return denied
        rows, error = read_rows(request)
        if error:
            return Response({"detail": error}, status=400)
        company = request.user.company
        created = skipped = 0
        errors = []
        for i, row in enumerate(rows, start=2):
            name = clean_str(row.get("name"))
            email = clean_str(row.get("email"))
            phone = clean_str(row.get("phone"))
            if not name:
                errors.append(f"Row {i}: name is required.")
                continue
            if not check_email(email):
                errors.append(f"Row {i}: invalid email.")
                continue
            if find_duplicates(Customer, company, email, phone):
                skipped += 1
                continue
            status = clean_str(row.get("status")).lower()
            Customer(
                company=company,
                name=name,
                industry=clean_str(row.get("industry")),
                website=clean_str(row.get("website")),
                email=email,
                phone=phone,
                status=status if status in CUSTOMER_STATUSES else "active",
                tags=split_tags(row.get("tags")),
                notes=clean_str(row.get("notes")),
                owner=request.user,
            ).save()
            created += 1
        return summary(created, skipped, errors)