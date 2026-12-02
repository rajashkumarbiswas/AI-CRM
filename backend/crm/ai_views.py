from rest_framework.response import Response
from rest_framework.views import APIView

from . import ai_service as ai
from .helpers import clean_str, get_doc
from .models import Customer, Lead
from .permissions import check_permission

NOT_FOUND = {"detail": "Not found."}


def guard(user, module="ai", action="view"):
    return check_permission(user, module, action)


class AIStatus(APIView):
    def get(self, request):
        denied = guard(request.user)
        if denied:
            return denied
        return Response(ai.llm_status())


class ScoreLeads(APIView):
    def post(self, request):
        for module, action in (("ai", "view"), ("leads", "edit")):
            denied = guard(request.user, module, action)
            if denied:
                return denied
        return Response(ai.rescore_all(request.user.company))


class ExplainLead(APIView):
    def get(self, request, pk):
        denied = guard(request.user)
        if denied:
            return denied
        company = request.user.company
        lead = get_doc(Lead, company, pk)
        if not lead:
            return Response(NOT_FOUND, status=404)
        score, factors = ai.score_lead(lead, ai.build_context(company))
        return Response(
            {
                "lead": {"id": str(lead.id), "name": lead.name},
                "score": score,
                "priority": ai.priority_of(score),
                "factors": factors,
                "summary": ai.explain_text(score, factors),
            }
        )


class Recommendations(APIView):
    def get(self, request):
        denied = guard(request.user)
        if denied:
            return denied
        return Response({"results": ai.recommendations(request.user.company)})


class Assistant(APIView):
    def post(self, request):
        denied = guard(request.user)
        if denied:
            return denied
        message = clean_str(request.data.get("message"))[:500]
        if not message:
            return Response({"detail": "Type a question first."}, status=400)
        return Response(ai.run_assistant(request.user, message))


class CustomerAnalysis(APIView):
    def get(self, request, pk):
        denied = guard(request.user)
        if denied:
            return denied
        denied = guard(request.user, "communications", "view")
        if denied:
            return denied
        company = request.user.company
        customer = get_doc(Customer, company, pk)
        if not customer:
            return Response(NOT_FOUND, status=404)
        return Response(ai.analyze_customer(company, customer))


class DraftEmail(APIView):
    def post(self, request):
        denied = guard(request.user)
        if denied:
            return denied
        data = request.data
        purpose = clean_str(data.get("purpose")) or "follow_up"
        if purpose not in ai.PURPOSES:
            return Response({"detail": "Unknown purpose."}, status=400)
        tone = "friendly" if clean_str(data.get("tone")) == "friendly" else "professional"
        length = "long" if clean_str(data.get("length")) == "long" else "short"
        customer = None
        if data.get("customer"):
            customer = get_doc(Customer, request.user.company, data["customer"])
            if customer is None:
                return Response({"detail": "Customer not found in your company."}, status=400)
        notes = clean_str(data.get("notes"))[:500]
        return Response(ai.draft_email(request.user, customer, purpose, tone, length, notes))