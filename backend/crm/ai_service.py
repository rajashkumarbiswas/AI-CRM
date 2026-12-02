import datetime
import json
import os
import re
import urllib.error
import urllib.request
from collections import Counter, defaultdict

from .comm_models import Communication
from .deal_models import Deal, Pipeline
from .models import Customer, Lead, utcnow
from .task_models import Task

# --------------------------------------------------------------- LLM (optional)
PROVIDERS = ("gemini", "anthropic", "openai")
LAST_ERROR = {"message": ""}


def _env(name):
    return os.environ.get(name, "").strip()


def llm_enabled():
    return _env("AI_PROVIDER").lower() in PROVIDERS and bool(_env("AI_API_KEY")) and bool(_env("AI_MODEL"))


def llm_status():
    return {
        "enabled": llm_enabled(),
        "provider": _env("AI_PROVIDER").lower() if llm_enabled() else "",
        "model": _env("AI_MODEL") if llm_enabled() else "",
        "last_error": LAST_ERROR["message"],
    }


def _post(url, headers, payload):
    request = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", **headers},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.loads(response.read().decode("utf-8"))


def llm_complete(system, prompt, max_tokens=700):
    """Return text from the configured LLM, or None (then the caller uses rules)."""
    if not llm_enabled():
        return None
    provider, key, model = _env("AI_PROVIDER").lower(), _env("AI_API_KEY"), _env("AI_MODEL")
    try:
        if provider == "gemini":
            data = _post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                {"x-goog-api-key": key},
                {
                    "systemInstruction": {"parts": [{"text": system}]},
                    "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                    "generationConfig": {"maxOutputTokens": max_tokens},
                },
            )
            text = data["candidates"][0]["content"]["parts"][0]["text"]
        elif provider == "anthropic":
            data = _post(
                "https://api.anthropic.com/v1/messages",
                {"x-api-key": key, "anthropic-version": "2023-06-01"},
                {
                    "model": model,
                    "max_tokens": max_tokens,
                    "system": system,
                    "messages": [{"role": "user", "content": prompt}],
                },
            )
            text = data["content"][0]["text"]
        else:
            data = _post(
                "https://api.openai.com/v1/chat/completions",
                {"Authorization": f"Bearer {key}"},
                {
                    "model": model,
                    "max_completion_tokens": max_tokens,
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": prompt},
                    ],
                },
            )
            text = data["choices"][0]["message"]["content"]
        LAST_ERROR["message"] = ""
        return (text or "").strip() or None
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", "ignore")[:200]
        LAST_ERROR["message"] = f"{provider} returned HTTP {err.code}: {body}"
    except Exception as err:  # network problem, bad JSON, unexpected shape
        LAST_ERROR["message"] = f"{provider} call failed: {type(err).__name__}"
    return None


# ------------------------------------------------------------------- helpers
def _id(ref):
    return str(getattr(ref, "id", ref))


def money(value):
    return f"${value:,.0f}"


def priority_of(score):
    return "high" if score >= 80 else "medium" if score >= 50 else "low"


def build_context(company):
    """Interaction counts of the last 30 days, loaded once for many leads."""
    cutoff = utcnow() - datetime.timedelta(days=30)
    lead_counts, cust_counts = Counter(), Counter()
    for c in Communication.objects(company=company, occurred_at__gte=cutoff).no_dereference():
        if c.lead is not None:
            lead_counts[_id(c.lead)] += 1
        if c.customer is not None:
            cust_counts[_id(c.customer)] += 1
    emails = defaultdict(list)
    for cu in Customer.objects(company=company).only("email"):
        if cu.email:
            emails[cu.email.strip().lower()].append(str(cu.id))
    return {"lead": lead_counts, "cust": cust_counts, "emails": emails}


def lead_interactions(lead, ctx):
    count = ctx["lead"].get(str(lead.id), 0)
    email = (lead.email or "").strip().lower()
    if email:
        for cid in ctx["emails"].get(email, []):
            count += ctx["cust"].get(cid, 0)
    return count


def deal_rows(company):
    kinds = {str(p.id): {s.key: s.kind for s in p.stages} for p in Pipeline.objects(company=company)}
    names = {str(c.id): c.name for c in Customer.objects(company=company).only("name")}
    rows = []
    for d in Deal.objects(company=company).no_dereference():
        rows.append(
            {
                "deal": d,
                "kind": kinds.get(_id(d.pipeline), {}).get(d.stage, "open"),
                "customer": names.get(_id(d.customer)) if d.customer is not None else None,
                "customer_id": _id(d.customer) if d.customer is not None else None,
            }
        )
    return rows


# -------------------------------------------------------------- lead scoring
SOURCE_POINTS = {"referral": 15, "website": 12, "linkedin": 10, "event": 9, "email": 7,
                 "manual": 5, "cold_call": 4, "import": 3}
STAGE_POINTS = {"new": 3, "contacted": 8, "qualified": 14, "proposal": 19,
                "negotiation": 25, "converted": 25, "lost": 0}


def score_lead(lead, ctx):
    factors = []

    def add(name, points, maximum, note):
        factors.append({"name": name, "points": points, "max": maximum, "note": note})

    source = (lead.source or "manual").lower()
    add("Lead source", SOURCE_POINTS.get(source, 5), 15, f"Came from {source.replace('_', ' ')}.")
    add("Pipeline stage", STAGE_POINTS.get(lead.stage, 0), 25, f"Currently in the {lead.stage} stage.")

    value = lead.estimated_value or 0
    for limit, pts in ((50000, 20), (20000, 16), (10000, 12), (5000, 8), (1, 4)):
        if value >= limit:
            value_points = pts
            break
    else:
        value_points = 0
    add("Deal value", value_points, 20, f"Estimated value is {money(value)}.")

    interactions = lead_interactions(lead, ctx)
    activity_points = 0 if interactions == 0 else 8 if interactions == 1 else 14 if interactions == 2 else 20
    note = "No logged interactions in 30 days." if interactions == 0 else f"{interactions} interactions in the last 30 days."
    add("Activity frequency", activity_points, 20, note)

    have = [bool(lead.email), bool(lead.phone), bool(lead.company_name)]
    add("Contact details", (4 if have[0] else 0) + (3 if have[1] else 0) + (3 if have[2] else 0), 10,
        "Email, phone and company name make a lead easier to reach.")

    reference = lead.updated_at or lead.created_at or utcnow()
    days = max((utcnow() - reference).days, 0)
    recency = 10 if days <= 7 else 6 if days <= 30 else 3 if days <= 90 else 0
    add("Recent engagement", recency, 10, f"Last updated {days} days ago.")

    total = sum(f["points"] for f in factors)
    if lead.stage == "lost":
        total = min(total, 10)
    return max(0, min(100, total)), factors


def explain_text(score, factors):
    top = sorted(factors, key=lambda f: f["points"], reverse=True)[:2]
    drivers = " and ".join(f["name"].lower() for f in top)
    return f"Score {score}/100 ({priority_of(score)} priority). Biggest drivers: {drivers}."


def rescore_all(company):
    ctx = build_context(company)
    counts = Counter()
    for lead in Lead.objects(company=company):
        score, _ = score_lead(lead, ctx)
        # update() keeps updated_at unchanged, so "recent engagement" stays honest
        Lead.objects(id=lead.id).update_one(set__score=score)
        counts[priority_of(score)] += 1
    return {"updated": sum(counts.values()), "high": counts["high"],
            "medium": counts["medium"], "low": counts["low"]}


# ----------------------------------------------------------- recommendations
RANK = {"high": 0, "medium": 1, "low": 2}


def recommendations(company):
    now = utcnow()
    week_ago = now - datetime.timedelta(days=7)
    ctx = build_context(company)
    items = []

    leads = Lead.objects(company=company, stage__nin=["converted", "lost"]).order_by("-score").limit(60)
    quiet = [l for l in leads if lead_interactions(l, ctx) == 0][:6]
    for l in quiet:
        items.append({"type": "lead", "priority": priority_of(l.score), "link": "/leads",
                      "title": f"Contact {l.name}",
                      "reason": f"Score {l.score}, stage {l.stage}, no logged contact in 30 days."})

    for row in deal_rows(company):
        d = row["deal"]
        if row["kind"] == "open" and d.stage_changed_at and d.stage_changed_at < week_ago:
            days = (now - d.stage_changed_at).days
            items.append({"type": "deal", "priority": "high" if d.value >= 10000 else "medium", "link": "/pipeline",
                          "title": f"Move \"{d.title}\" forward",
                          "reason": f"{money(d.value)} deal has been in {d.stage} for {days} days."})

    for t in Task.objects(company=company, status="open", due_at__lt=now).order_by("due_at").limit(5):
        items.append({"type": "task", "priority": "high", "link": "/tasks",
                      "title": f"Overdue: {t.title}",
                      "reason": f"Was due on {t.due_at.strftime('%d %b %Y')}."})

    for cu in Customer.objects(company=company, status__in=["active", "vip", "at_risk"]).limit(100):
        if ctx["cust"].get(str(cu.id), 0) == 0:
            items.append({"type": "customer", "priority": "medium", "link": f"/customers/{cu.id}",
                          "title": f"Reach out to {cu.name}",
                          "reason": "No interaction logged in the last 30 days."})
            if sum(1 for i in items if i["type"] == "customer") >= 5:
                break

    items.sort(key=lambda i: RANK[i["priority"]])
    return items[:20]


# ------------------------------------------------------ conversation analysis
POSITIVE = ["thank", "great", "good", "excellent", "happy", "love", "interested", "perfect",
            "appreciate", "pleased", "awesome", "excited", "agree", "sounds good"]
NEGATIVE = ["problem", "issue", "complain", "not working", "delay", "late", "refund", "angry",
            "disappointed", "bad", "terrible", "cancel", "unhappy", "frustrat", "poor", "expensive"]
BUYING = ["price", "pricing", "quote", "quotation", "proposal", "buy", "purchase", "demo",
          "interested", "contract", "invoice", "order", "trial", "discount", "budget", "sign"]
COMPLAINT = ["problem", "issue", "complain", "not working", "delay", "refund", "disappointed",
             "unhappy", "frustrat", "broken", "error"]
OBJECTION = ["expensive", "too much", "too high", "budget", "competitor", "not sure",
             "maybe later", "think about", "no need", "cheaper"]
REQUIREMENT = ["need", "require", "want", "looking for", "must have", "should support", "wish"]


def hits(text, words):
    return sum(1 for w in words if w in text)


def push(bucket, sentence):
    sentence = sentence.strip()[:160]
    if sentence and sentence not in bucket and len(bucket) < 5:
        bucket.append(sentence)


def analyze_customer(company, customer, use_llm=True):
    comms = list(Communication.objects(company=company, customer=customer).order_by("-occurred_at").limit(30))
    mood, buy = Counter(), 0
    found = {"requirements": [], "complaints": [], "objections": [], "questions": []}
    for c in comms:
        raw = f"{c.subject}. {c.body}"
        low = raw.lower()
        p, n = hits(low, POSITIVE), hits(low, NEGATIVE)
        mood["positive" if p > n else "negative" if n > p else "neutral"] += 1
        buy += hits(low, BUYING)
        for sentence in re.split(r"(?<=[.!?])\s+|\n+", raw):
            s = sentence.lower()
            if "?" in sentence:
                push(found["questions"], sentence)
            if any(w in s for w in REQUIREMENT):
                push(found["requirements"], sentence)
            if any(w in s for w in COMPLAINT):
                push(found["complaints"], sentence)
            if any(w in s for w in OBJECTION):
                push(found["objections"], sentence)

    if not comms:
        label = "No data"
    elif mood["positive"] > mood["negative"]:
        label = "Positive"
    elif mood["negative"] > mood["positive"]:
        label = "Negative"
    else:
        label = "Neutral"
    intent = "High" if buy >= 3 else "Medium" if buy >= 1 else "Low"

    actions = []
    if found["complaints"]:
        actions.append("Resolve the complaint and confirm with the customer.")
    if found["questions"]:
        actions.append("Answer the open questions.")
    if intent == "High":
        actions.append("Send a proposal or quote while interest is high.")
    if found["objections"]:
        actions.append("Prepare a reply to the price or competitor concerns.")
    last = comms[0].occurred_at if comms else None
    if last is None or (utcnow() - last).days >= 14:
        actions.append("Schedule a follow-up call or email.")
    if not actions:
        actions.append("Keep the relationship warm with a short check-in.")

    if comms:
        summary = (f"{len(comms)} interactions logged. Last one: {comms[0].kind} on "
                   f"{last.strftime('%d %b %Y')}. Overall sentiment is {label.lower()}, buying intent {intent.lower()}.")
    else:
        summary = "No communications logged for this customer yet."

    ai_summary = None
    if use_llm and comms:
        blob = "\n".join(f"[{c.kind}/{c.direction}] {c.subject} {c.body}" for c in reversed(comms))[:4000]
        ai_summary = llm_complete(
            "You summarise customer conversations for a sales team. Reply in under 120 words with "
            "short sections: Key points, Requirements, Concerns, Follow-up actions. Use only the text given.",
            blob, 400)
    return {
        "sentiment": {"label": label, "positive": mood["positive"], "neutral": mood["neutral"],
                      "negative": mood["negative"]},
        "buying_intent": intent,
        **found,
        "summary": summary,
        "ai_summary": ai_summary,
        "next_actions": actions,
        "mode": "llm" if ai_summary else "rules",
    }


# ------------------------------------------------------------ email drafting
PURPOSES = ["follow_up", "proposal", "payment_reminder", "thank_you", "reply"]
SUBJECTS = {
    "follow_up": "Following up on our conversation",
    "proposal": "Our proposal for you",
    "payment_reminder": "Payment reminder",
    "thank_you": "Thank you",
    "reply": "Re: your message",
}
CORE = {
    "follow_up": "I wanted to follow up on our recent conversation and see whether you have any questions.",
    "proposal": "Please find our proposal attached. It covers the scope, timeline and pricing we discussed.",
    "payment_reminder": "This is a reminder that a payment is due. Please let me know if you need the invoice again or have any questions.",
    "thank_you": "Thank you for your time and for working with us. We really appreciate it.",
    "reply": "Thank you for your message. We have received it and will get back to you shortly.",
}


def draft_email(user, customer, purpose, tone, length, notes):
    name = "there"
    if customer is not None:
        name = customer.contacts[0].name if customer.contacts else customer.name
    company_name = getattr(user.company, "name", "")

    if llm_enabled():
        prompt = (f"Sender: {user.full_name} ({company_name})\nRecipient: {name}\nPurpose: {purpose.replace('_', ' ')}\n"
                  f"Tone: {tone}\nLength: {length}\nExtra instructions: {notes or 'none'}")
        reply = llm_complete(
            "You write sales emails. First line must be 'Subject: ...', then a blank line, then the body. "
            "No placeholders such as [Name]. Sign off with the sender's name.", prompt, 600)
        if reply:
            if reply.lower().startswith("subject:"):
                head, _, body = reply.partition("\n")
                return {"subject": head.split(":", 1)[1].strip(), "body": body.strip(), "mode": "llm"}
            return {"subject": SUBJECTS[purpose], "body": reply, "mode": "llm"}

    friendly = tone == "friendly"
    parts = [f"Hi {name}," if friendly else f"Dear {name},", CORE[purpose]]
    if notes:
        parts.append(notes)
    if length == "long":
        parts.append("If it helps, I am happy to set up a short call this week to go through the details. "
                     "Just tell me a time that suits you.")
    parts.append("Best," if friendly else "Kind regards,")
    parts.append(f"{user.full_name}\n{company_name}".strip())
    return {"subject": SUBJECTS[purpose], "body": "\n\n".join(parts), "mode": "rules"}


# ----------------------------------------------------------- sales assistant
HELP = ("I can help with questions like:\n"
        "- Which leads should I contact today?\n"
        "- Show inactive high-value customers.\n"
        "- Which deals are currently in negotiation?\n"
        "- What is my revenue forecast?\n"
        "- Which tasks are overdue?\n"
        "- What should I do next with <customer or lead name>?")
STAGE_WORDS = ["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"]


def find_named(company, message):
    for cu in Customer.objects(company=company):
        if len(cu.name) >= 3 and cu.name.lower() in message:
            return "customer", cu
    for lead in Lead.objects(company=company):
        if len(lead.name) >= 3 and lead.name.lower() in message:
            return "lead", lead
    return None, None


def rules_answer(user, message):
    company = user.company
    m = message.lower()
    kind, record = find_named(company, m)

    if kind == "customer":
        an = analyze_customer(company, record, use_llm=False)
        rows = [r for r in deal_rows(company) if r["customer_id"] == str(record.id) and r["kind"] == "open"]
        text = f"{record.name}: {an['summary']} Open deals: {len(rows)}. Suggested next steps: " + " ".join(an["next_actions"][:3])
        items = [{"title": r["deal"].title, "subtitle": f"{money(r['deal'].value)} · {r['deal'].stage}", "link": "/pipeline"} for r in rows]
        return text, items or [{"title": f"Open {record.name}", "subtitle": "Customer details", "link": f"/customers/{record.id}"}]

    if kind == "lead":
        ctx = build_context(company)
        score, factors = score_lead(record, ctx)
        text = (f"{record.name}: {explain_text(score, factors)} Stage is {record.stage}. "
                + ("Reach out soon, there is no logged contact yet." if lead_interactions(record, ctx) == 0
                   else "Keep the conversation moving toward a proposal."))
        return text, [{"title": record.name, "subtitle": f"Score {score} · {record.stage}", "link": "/leads"}]

    if "inactive" in m or "at risk" in m or "at-risk" in m:
        ctx = build_context(company)
        value = Counter()
        for r in deal_rows(company):
            if r["customer_id"]:
                value[r["customer_id"]] += r["deal"].value
        quiet = [c for c in Customer.objects(company=company) if ctx["cust"].get(str(c.id), 0) == 0]
        quiet.sort(key=lambda c: value.get(str(c.id), 0), reverse=True)
        items = [{"title": c.name, "subtitle": f"No contact in 30 days · deals worth {money(value.get(str(c.id), 0))}",
                  "link": f"/customers/{c.id}"} for c in quiet[:8]]
        return (f"{len(quiet)} customers have no interaction in the last 30 days. Highest value first:" if quiet
                else "Every customer has had recent contact."), items

    if "deal" in m:
        stage = next((s for s in STAGE_WORDS if s in m), None)
        rows = [r for r in deal_rows(company) if (r["deal"].stage == stage if stage else r["kind"] == "open")]
        rows.sort(key=lambda r: r["deal"].value, reverse=True)
        items = [{"title": r["deal"].title, "subtitle": f"{money(r['deal'].value)} · {r['customer'] or 'No customer'} · {r['deal'].probability}%",
                  "link": "/pipeline"} for r in rows[:10]]
        label = f"in {stage}" if stage else "open"
        return f"{len(rows)} deals are {label}, worth {money(sum(r['deal'].value for r in rows))} in total.", items

    if "forecast" in m or "revenue" in m or "expected" in m:
        rows = [r for r in deal_rows(company) if r["kind"] == "open"]
        total = sum(r["deal"].value for r in rows)
        weighted = sum(r["deal"].value * r["deal"].probability / 100 for r in rows)
        return (f"Open pipeline is {money(total)} across {len(rows)} deals. Probability-weighted, "
                f"the expected revenue is about {money(weighted)}."), [{"title": "Open the dashboard", "subtitle": "Revenue forecast chart", "link": "/dashboard"}]

    if "task" in m or "overdue" in m:
        tasks = list(Task.objects(company=company, status="open", due_at__lt=utcnow()).order_by("due_at").limit(10))
        items = [{"title": t.title, "subtitle": f"Due {t.due_at.strftime('%d %b %Y')}", "link": "/tasks"} for t in tasks]
        return (f"You have {len(tasks)} overdue tasks." if tasks else "No overdue tasks. Nice work."), items

    if any(w in m for w in ("lead", "contact", "call", "follow")):
        recs = [r for r in recommendations(company) if r["type"] == "lead"]
        items = [{"title": r["title"], "subtitle": r["reason"], "link": r["link"]} for r in recs]
        return ("These leads need attention first (highest score, no recent contact):" if recs
                else "All your open leads have recent contact."), items

    return HELP, []


def run_assistant(user, message):
    text, items = rules_answer(user, message)
    mode = "rules"
    if llm_enabled():
        facts = text + "\n" + "\n".join(f"- {i['title']}: {i['subtitle']}" for i in items)
        reply = llm_complete(
            "You are a CRM sales assistant. Answer using ONLY the facts provided. Be brief and practical.",
            f"Question: {message}\n\nFacts:\n{facts}", 400)
        if reply:
            text, mode = reply, "llm"
    return {"answer": text, "items": items, "mode": mode}