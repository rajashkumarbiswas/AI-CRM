import datetime
from collections import Counter, defaultdict

from rest_framework.response import Response
from rest_framework.views import APIView

from .deal_models import Deal, Pipeline
from .models import LEAD_STAGES, Customer, Lead, utcnow

MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def shift_month(year, month, offset):
    index = year * 12 + (month - 1) + offset
    return index // 12, index % 12 + 1


def month_buckets(now, start_offset, end_offset):
    """List of (key, label) from start_offset to end_offset months around now."""
    buckets = []
    for offset in range(start_offset, end_offset + 1):
        y, m = shift_month(now.year, now.month, offset)
        buckets.append((f"{y}-{m:02d}", f"{MONTH_NAMES[m - 1]} {str(y)[2:]}"))
    return buckets


def ref_id(ref):
    return str(getattr(ref, "id", ref))


class DashboardView(APIView):
    def get(self, request):
        company = request.user.company
        now = utcnow()
        month_ago = now - datetime.timedelta(days=30)

        # ----- Customers and leads
        customers = Customer.objects(company=company)
        leads = Lead.objects(company=company)
        total_customers = customers.count()
        new_customers = customers.filter(created_at__gte=month_ago).count()
        total_leads = leads.count()
        new_leads = leads.filter(created_at__gte=month_ago).count()
        qualified_leads = leads.filter(stage__in=["qualified", "proposal", "negotiation"]).count()
        converted_leads = leads.filter(stage="converted").count()
        conversion_rate = round(converted_leads / total_leads * 100, 1) if total_leads else 0

        # ----- Lead funnel and sources
        stage_counts = Counter()
        source_counts = Counter()
        lead_months = Counter()
        high_priority = 0
        for lead in leads.no_dereference():
            stage_counts[lead.stage] += 1
            source_counts[lead.source or "manual"] += 1
            if lead.created_at:
                lead_months[lead.created_at.strftime("%Y-%m")] += 1
            if lead.score >= 80 and lead.stage not in ("converted", "lost"):
                high_priority += 1
        funnel = [{"stage": s, "count": stage_counts.get(s, 0)} for s in LEAD_STAGES]
        sources = [{"source": k, "count": v} for k, v in source_counts.most_common(6)]

        # ----- Deals
        kinds = {}
        for p in Pipeline.objects(company=company):
            kinds[str(p.id)] = {s.key: s.kind for s in p.stages}

        open_count = won_count = lost_count = 0
        pipeline_value = revenue = weighted = 0.0
        stalled = overdue = 0
        won_by_month = defaultdict(float)
        forecast = defaultdict(lambda: {"expected": 0.0, "weighted": 0.0})
        past = month_buckets(now, -5, 0)
        future = month_buckets(now, 0, 5)
        future_keys = {k for k, _ in future}
        current_key = future[0][0]
        stalled_before = now - datetime.timedelta(days=7)

        for deal in Deal.objects(company=company).no_dereference():
            kind = kinds.get(ref_id(deal.pipeline), {}).get(deal.stage, "open")
            if kind == "won":
                won_count += 1
                revenue += deal.value
                when = deal.stage_changed_at or deal.updated_at
                if when:
                    won_by_month[when.strftime("%Y-%m")] += deal.value
            elif kind == "lost":
                lost_count += 1
            else:
                open_count += 1
                pipeline_value += deal.value
                weighted += deal.value * deal.probability / 100
                if deal.stage_changed_at and deal.stage_changed_at < stalled_before:
                    stalled += 1
                close = deal.expected_close_date
                if close:
                    if close < now:
                        overdue += 1
                    key = close.strftime("%Y-%m")
                    if close < now:
                        key = current_key  # overdue deals count in this month
                    if key in future_keys:
                        forecast[key]["expected"] += deal.value
                        forecast[key]["weighted"] += deal.value * deal.probability / 100

        closed = won_count + lost_count
        win_rate = round(won_count / closed * 100, 1) if closed else 0

        sales_performance = [
            {"month": label, "revenue": round(won_by_month.get(key, 0), 2), "new_leads": lead_months.get(key, 0)}
            for key, label in past
        ]
        revenue_forecast = [
            {
                "month": label,
                "expected": round(forecast[key]["expected"], 2),
                "weighted": round(forecast[key]["weighted"], 2),
            }
            for key, label in future
        ]

        # ----- Simple rule-based insights (real AI arrives in Step 7)
        insights = []
        if high_priority:
            insights.append({"type": "lead", "text": f"{high_priority} high-priority leads need attention."})
        if stalled:
            insights.append({"type": "warning", "text": f"{stalled} open deals have not moved for 7+ days."})
        if overdue:
            insights.append({"type": "warning", "text": f"{overdue} open deals are past their expected close date."})
        if sources:
            insights.append({"type": "info", "text": f"Top lead source: {sources[0]['source']} ({sources[0]['count']} leads)."})
        if closed:
            insights.append({"type": "info", "text": f"Your win rate is {win_rate}% across {closed} closed deals."})
        if not insights:
            insights.append({"type": "info", "text": "Add leads and deals to see insights here."})

        return Response(
            {
                "metrics": {
                    "total_customers": total_customers,
                    "new_customers": new_customers,
                    "total_leads": total_leads,
                    "new_leads": new_leads,
                    "qualified_leads": qualified_leads,
                    "conversion_rate": conversion_rate,
                    "open_deals": open_count,
                    "won_deals": won_count,
                    "lost_deals": lost_count,
                    "win_rate": win_rate,
                    "revenue": round(revenue, 2),
                    "pipeline_value": round(pipeline_value, 2),
                    "weighted_forecast": round(weighted, 2),
                },
                "sales_performance": sales_performance,
                "lead_funnel": funnel,
                "lead_sources": sources,
                "revenue_forecast": revenue_forecast,
                "insights": insights,
            }
        )