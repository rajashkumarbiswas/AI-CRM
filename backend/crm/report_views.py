import csv
import io
from collections import Counter, defaultdict

from accounts.models import User
from django.http import HttpResponse
from rest_framework.response import Response
from rest_framework.views import APIView

from .comm_models import Communication
from .csv_views import safe_cell
from .deal_models import Deal, Pipeline
from .models import Customer, Lead, utcnow
from .notify import audit
from .permissions import check_permission
from .task_models import Task

MAX_ROWS = 5000
PDF_ROWS = 1000


def day(dt):
    return dt.strftime("%Y-%m-%d") if dt else ""


def stamp(dt):
    return dt.strftime("%Y-%m-%d %H:%M") if dt else ""


def person(ref):
    return ref.full_name if hasattr(ref, "full_name") else ""


def label(ref):
    return ref.name if hasattr(ref, "name") else ""


def rid(ref):
    return str(getattr(ref, "id", ref)) if ref is not None else ""


def deals_with_kind(company):
    kinds = {str(p.id): {s.key: s.kind for s in p.stages} for p in Pipeline.objects(company=company)}
    result = []
    for d in Deal.objects(company=company).order_by("-created_at").limit(MAX_ROWS):
        kind = kinds.get(rid(d.pipeline), {}).get(d.stage, "open")
        result.append((d, kind))
    return result


# --------------------------------------------------------------- reports
def report_sales(company):
    columns = ["Deal", "Customer", "Stage", "Status", "Value", "Probability %", "Expected close", "Owner", "Created"]
    rows = [
        [d.title, label(d.customer), d.stage, kind, d.value, d.probability,
         day(d.expected_close_date), person(d.owner), day(d.created_at)]
        for d, kind in deals_with_kind(company)
    ]
    return columns, rows


def report_revenue(company):
    months, total_count, total_value = defaultdict(lambda: [0, 0.0]), 0, 0.0
    for d, kind in deals_with_kind(company):
        if kind != "won":
            continue
        when = d.stage_changed_at or d.updated_at
        if when:
            bucket = months[when.strftime("%Y-%m")]
            bucket[0] += 1
            bucket[1] += d.value
            total_count += 1
            total_value += d.value
    rows = [[m, v[0], round(v[1], 2)] for m, v in sorted(months.items())]
    rows.append(["Total", total_count, round(total_value, 2)])
    return ["Month", "Won deals", "Revenue"], rows


def report_leads(company):
    columns = ["Name", "Company", "Email", "Phone", "Source", "Stage", "Score", "Priority", "Value", "Owner", "Created"]
    leads = Lead.objects(company=company).order_by("-created_at").limit(MAX_ROWS)
    rows = [
        [l.name, l.company_name, l.email, l.phone, l.source, l.stage, l.score, l.priority,
         l.estimated_value, person(l.owner), day(l.created_at)]
        for l in leads
    ]
    return columns, rows


def report_customers(company):
    columns = ["Name", "Industry", "Email", "Phone", "Status", "Contacts", "Tags", "Owner", "Created"]
    customers = Customer.objects(company=company).order_by("-created_at").limit(MAX_ROWS)
    rows = [
        [c.name, c.industry, c.email, c.phone, c.status, len(c.contacts), "; ".join(c.tags),
         person(c.owner), day(c.created_at)]
        for c in customers
    ]
    return columns, rows


def report_employees(company):
    stats = defaultdict(Counter)
    revenue = defaultdict(float)
    for lead in Lead.objects(company=company):
        key = rid(lead.owner)
        stats[key]["leads"] += 1
        if lead.stage == "converted":
            stats[key]["converted"] += 1
    for d, kind in deals_with_kind(company):
        key = rid(d.owner)
        stats[key]["deals"] += 1
        if kind == "won":
            stats[key]["won"] += 1
            revenue[key] += d.value
    for t in Task.objects(company=company):
        key = rid(t.assignee)
        stats[key]["tasks_done" if t.status == "done" else "tasks_open"] += 1

    columns = ["Employee", "Role", "Leads owned", "Leads converted", "Deals owned", "Deals won",
               "Won revenue", "Tasks open", "Tasks done"]
    rows = []
    for u in User.objects(company=company).order_by("full_name"):
        s, key = stats[str(u.id)], str(u.id)
        rows.append([u.full_name, label(u.role), s["leads"], s["converted"], s["deals"], s["won"],
                     round(revenue[key], 2), s["tasks_open"], s["tasks_done"]])
    return columns, rows


def report_conversion(company):
    totals, converted = Counter(), Counter()
    for lead in Lead.objects(company=company):
        source = lead.source or "manual"
        totals[source] += 1
        if lead.stage == "converted":
            converted[source] += 1
    rows = [
        [s, n, converted[s], round(converted[s] / n * 100, 1)]
        for s, n in totals.most_common()
    ]
    all_leads, all_converted = sum(totals.values()), sum(converted.values())
    rate = round(all_converted / all_leads * 100, 1) if all_leads else 0
    rows.append(["All sources", all_leads, all_converted, rate])
    return ["Lead source", "Leads", "Converted", "Conversion %"], rows


def report_activities(company):
    columns = ["When", "Type", "Direction", "Customer", "Subject", "Logged by"]
    comms = Communication.objects(company=company).order_by("-occurred_at").limit(MAX_ROWS)
    rows = [
        [stamp(c.occurred_at), c.kind, c.direction, label(c.customer), c.subject, person(c.created_by)]
        for c in comms
    ]
    return columns, rows


def report_follow_ups(company):
    columns = ["Task", "Type", "Priority", "Status", "Deadline", "Overdue", "Assigned to", "Customer"]
    now = utcnow()
    tasks = Task.objects(company=company).order_by("due_at").limit(MAX_ROWS)
    rows = [
        [t.title, t.kind, t.priority, t.status, stamp(t.due_at),
         "yes" if (t.status == "open" and t.due_at and t.due_at < now) else "no",
         person(t.assignee), label(t.customer)]
        for t in tasks
    ]
    return columns, rows


REPORTS = {
    "sales": ("Sales report", "All deals with stage, value and owner.", report_sales),
    "revenue": ("Revenue report", "Won deals and revenue by month.", report_revenue),
    "leads": ("Leads report", "Every lead with score, source and owner.", report_leads),
    "customers": ("Customers report", "Customers with status, contacts and tags.", report_customers),
    "employee_performance": ("Employee performance", "Leads, deals, revenue and tasks per team member.", report_employees),
    "conversion": ("Conversion report", "Lead-to-customer conversion by source.", report_conversion),
    "activities": ("Activities report", "Logged calls, emails, meetings and notes.", report_activities),
    "follow_ups": ("Follow-ups report", "Tasks and follow-ups with deadlines.", report_follow_ups),
}


# --------------------------------------------------------------- builders
def build_csv(title, columns, rows, filename):
    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response.write("\ufeff")  # lets Excel read UTF-8 correctly
    writer = csv.writer(response)
    writer.writerow(columns)
    for row in rows:
        writer.writerow([safe_cell(v) for v in row])
    response["Content-Disposition"] = f'attachment; filename="{filename}.csv"'
    return response


def build_xlsx(title, columns, rows, filename):
    from openpyxl import Workbook
    from openpyxl.styles import Font

    book = Workbook()
    sheet = book.active
    sheet.title = title[:30]
    sheet.append(columns)
    for cell in sheet[1]:
        cell.font = Font(bold=True)
    for row in rows:
        sheet.append([v if isinstance(v, (int, float)) else safe_cell(v) for v in row])
    for index, column in enumerate(columns, start=1):
        longest = max([len(str(column))] + [len(str(r[index - 1])) for r in rows[:200]])
        sheet.column_dimensions[sheet.cell(row=1, column=index).column_letter].width = min(longest + 2, 40)
    buffer = io.BytesIO()
    book.save(buffer)
    response = HttpResponse(
        buffer.getvalue(),
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    response["Content-Disposition"] = f'attachment; filename="{filename}.xlsx"'
    return response


def build_pdf(title, columns, rows, filename):
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    buffer = io.BytesIO()
    page = landscape(A4)
    doc = SimpleDocTemplate(buffer, pagesize=page, leftMargin=24, rightMargin=24, topMargin=24, bottomMargin=24)
    styles = getSampleStyleSheet()
    cut = lambda v: str(v)[:38]
    data = [[cut(c) for c in columns]] + [[cut(v) for v in row] for row in rows[:PDF_ROWS]]
    width = (page[0] - 48) / max(len(columns), 1)
    table = Table(data, colWidths=[width] * len(columns), repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0b4f6c")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 7),
                ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#cbd5e1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f1f5f9")]),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    note = f"Generated {stamp(utcnow())} UTC. {len(rows)} rows."
    if len(rows) > PDF_ROWS:
        note += f" Showing the first {PDF_ROWS}. Use CSV or Excel for the full data."
    doc.build([Paragraph(title, styles["Title"]), Paragraph(note, styles["Normal"]), Spacer(1, 10), table])
    response = HttpResponse(buffer.getvalue(), content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{filename}.pdf"'
    return response


BUILDERS = {"csv": build_csv, "xlsx": build_xlsx, "pdf": build_pdf}


# ------------------------------------------------------------------ views
class ReportList(APIView):
    def get(self, request):
        denied = check_permission(request.user, "reports", "view")
        if denied:
            return denied
        items = [{"key": k, "title": v[0], "description": v[1]} for k, v in REPORTS.items()]
        return Response({"results": items})


class ReportRun(APIView):
    def get(self, request, name):
        user = request.user
        denied = check_permission(user, "reports", "view")
        if denied:
            return denied
        if name not in REPORTS:
            return Response({"detail": "Not found."}, status=404)

        # "file", not "format": DRF reserves ?format= for its own use.
        file_type = request.query_params.get("file", "")
        if file_type:
            if file_type not in BUILDERS:
                return Response({"detail": "File type must be csv, xlsx or pdf."}, status=400)
            denied = check_permission(user, "reports", "export")
            if denied:
                return denied

        title, _, build = REPORTS[name]
        columns, rows = build(user.company)
        rows = rows[:MAX_ROWS]

        if not file_type:
            return Response({"key": name, "title": title, "columns": columns, "rows": rows[:200], "total": len(rows)})

        filename = f"{name}-{utcnow().strftime('%Y%m%d')}"
        try:
            response = BUILDERS[file_type](title, columns, rows, filename)
        except ImportError:
            return Response(
                {"detail": "Install the export libraries on the server: pip install openpyxl reportlab"},
                status=501,
            )
        audit(user.company, user, "export", "report", name, f"{title} as {file_type}", request.META.get("REMOTE_ADDR", ""))
        return response