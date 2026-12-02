"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import Badge from "@/components/ui/Badge";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-500";

const SENTIMENT_STYLE = {
  Positive: "bg-emerald-100 text-emerald-700",
  Neutral: "bg-slate-100 text-slate-600",
  Negative: "bg-rose-100 text-rose-700",
  "No data": "bg-slate-100 text-slate-500",
};

function ListBlock({ title, items }) {
  if (!items?.length) return null;
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-700">
        {items.map((t, i) => <li key={i}>{t}</li>)}
      </ul>
    </div>
  );
}

export default function CustomerInsights() {
  const [customers, setCustomers] = useState([]);
  const [customer, setCustomer] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [draft, setDraft] = useState(null);
  const [form, setForm] = useState({ purpose: "follow_up", tone: "professional", length: "short", notes: "" });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch("/customers/?page_size=100").then((d) => setCustomers(d.results)).catch(() => setCustomers([]));
  }, []);

  async function analyze() {
    if (!customer) return setError("Choose a customer first.");
    setError("");
    setBusy("analyze");
    try {
      setAnalysis(await apiFetch(`/ai/customers/${customer}/analysis/`));
    } catch (err) {
      setError(err.message || "Analysis failed.");
    } finally {
      setBusy("");
    }
  }

  async function generate() {
    setError("");
    setBusy("draft");
    try {
      setDraft(await apiFetch("/ai/draft/", { method: "POST", body: { ...form, customer } }));
    } catch (err) {
      setError(err.message || "Could not write the draft.");
    } finally {
      setBusy("");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(`Subject: ${draft.subject}\n\n${draft.body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Could not copy. Select the text and copy it by hand.");
    }
  }

  const set = (field) => (e) => setForm((p) => ({ ...p, [field]: e.target.value }));
  const total = analysis ? analysis.sentiment.positive + analysis.sentiment.neutral + analysis.sentiment.negative : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-panel bg-white p-3 shadow-panel">
        <select className={`${inputClass} max-w-xs`} value={customer} onChange={(e) => { setCustomer(e.target.value); setAnalysis(null); }}>
          <option value="">Choose a customer</option>
          {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button type="button" onClick={analyze} disabled={busy === "analyze"} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-60">
          {busy === "analyze" ? "Analyzing..." : "Analyze conversations"}
        </button>
      </div>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="space-y-3 rounded-panel bg-white p-4 shadow-panel">
          <h2 className="text-sm font-semibold text-slate-800">Sentiment & Intent Analysis</h2>
          {!analysis ? <p className="text-sm text-slate-500">Choose a customer and press "Analyze conversations".</p> : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge className={SENTIMENT_STYLE[analysis.sentiment.label]}>Sentiment: {analysis.sentiment.label}</Badge>
                <Badge className="bg-sky-100 text-sky-700">Buying intent: {analysis.buying_intent}</Badge>
                <span className="text-[10px] uppercase tracking-wide text-slate-400">{analysis.mode === "llm" ? "AI model" : "Built-in rules"}</span>
              </div>
              {total > 0 ? (
                <div className="flex h-3 overflow-hidden rounded-full bg-slate-200">
                  <div className="bg-emerald-500" style={{ width: `${(analysis.sentiment.positive / total) * 100}%` }} />
                  <div className="bg-slate-400" style={{ width: `${(analysis.sentiment.neutral / total) * 100}%` }} />
                  <div className="bg-rose-500" style={{ width: `${(analysis.sentiment.negative / total) * 100}%` }} />
                </div>
              ) : null}
              <p className="text-sm text-slate-700">{analysis.summary}</p>
              {analysis.ai_summary ? <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{analysis.ai_summary}</p> : null}
              <ListBlock title="Requirements" items={analysis.requirements} />
              <ListBlock title="Complaints" items={analysis.complaints} />
              <ListBlock title="Objections" items={analysis.objections} />
              <ListBlock title="Questions" items={analysis.questions} />
              <ListBlock title="Recommended next actions" items={analysis.next_actions} />
            </>
          )}
        </div>

        <div className="space-y-3 rounded-panel bg-white p-4 shadow-panel">
          <h2 className="text-sm font-semibold text-slate-800">AI Email Assistant</h2>
          <div className="grid grid-cols-3 gap-2">
            <select className={inputClass} value={form.purpose} onChange={set("purpose")}>
              <option value="follow_up">Follow-up</option>
              <option value="proposal">Proposal</option>
              <option value="payment_reminder">Payment reminder</option>
              <option value="thank_you">Thank you</option>
              <option value="reply">Reply</option>
            </select>
            <select className={inputClass} value={form.tone} onChange={set("tone")}>
              <option value="professional">Professional</option>
              <option value="friendly">Friendly</option>
            </select>
            <select className={inputClass} value={form.length} onChange={set("length")}>
              <option value="short">Short</option>
              <option value="long">Long</option>
            </select>
          </div>
          <textarea rows={2} className={inputClass} placeholder="Extra instructions (optional)" value={form.notes} onChange={set("notes")} />
          <button type="button" onClick={generate} disabled={busy === "draft"} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-60">
            {busy === "draft" ? "Writing..." : "Generate email"}
          </button>
          {draft ? (
            <div className="space-y-2 rounded-lg border border-slate-200 p-3">
              <p className="text-sm font-semibold text-slate-900">Subject: {draft.subject}</p>
              <p className="whitespace-pre-wrap text-sm text-slate-700">{draft.body}</p>
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wide text-slate-400">{draft.mode === "llm" ? "AI model" : "Template"}</span>
                <button type="button" onClick={copy} className="text-xs font-medium text-brand-500 hover:underline">{copied ? "Copied!" : "Copy"}</button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}