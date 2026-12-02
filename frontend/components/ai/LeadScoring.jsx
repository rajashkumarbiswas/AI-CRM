"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { PRIORITIES, stageInfo } from "@/lib/leads";
import Badge from "@/components/ui/Badge";

export default function LeadScoring() {
  const [leads, setLeads] = useState([]);
  const [detail, setDetail] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch("/leads/?page_size=100");
      setLeads([...data.results].sort((a, b) => b.score - a.score));
    } catch (err) {
      setMessage(err.message || "Could not load leads.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function recalc() {
    setBusy(true);
    setMessage("");
    try {
      const r = await apiFetch("/ai/score-leads/", { method: "POST" });
      setMessage(`Scored ${r.updated} leads: ${r.high} high, ${r.medium} medium, ${r.low} low.`);
      await load();
    } catch (err) {
      setMessage(err.message || "Scoring failed.");
    } finally {
      setBusy(false);
    }
  }

  async function explain(lead) {
    try {
      setDetail(await apiFetch(`/ai/leads/${lead.id}/explain/`));
    } catch (err) {
      setMessage(err.message || "Could not explain the score.");
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <div className="overflow-hidden rounded-panel bg-white shadow-panel xl:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3">
          <p className="text-sm text-slate-600">{message || "Scores use source, stage, value, activity, contact details and recency."}</p>
          <button type="button" onClick={recalc} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-500 disabled:opacity-60">
            <RefreshCw size={13} className={busy ? "animate-spin" : ""} /> Recalculate scores
          </button>
        </div>
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Lead</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leads.length === 0 ? <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No leads yet.</td></tr> : null}
              {leads.map((l) => {
                const st = stageInfo(l.stage);
                const pr = PRIORITIES[l.priority] || PRIORITIES.low;
                return (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{l.name}<span className="block text-xs font-normal text-slate-500">{l.company_name}</span></td>
                    <td className="px-4 py-3"><Badge className={st.classes}>{st.label}</Badge></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200">
                          <div className="h-full bg-brand-500" style={{ width: `${l.score}%` }} />
                        </div>
                        <span className="text-xs text-slate-600">{l.score}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3"><Badge className={pr.classes}>{pr.label}</Badge></td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => explain(l)} className="text-xs font-medium text-brand-500 hover:underline">Why?</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-panel bg-white p-4 shadow-panel">
        <h2 className="mb-3 text-sm font-semibold text-slate-800">AI Lead Scoring Breakdown</h2>
        {!detail ? <p className="text-sm text-slate-500">Click "Why?" on a lead to see what drives its score.</p> : (
          <div>
            <p className="text-sm font-semibold text-slate-900">{detail.lead.name}</p>
            <p className="mb-3 text-xs text-slate-500">{detail.summary}</p>
            <div className="space-y-3">
              {detail.factors.map((f) => (
                <div key={f.name}>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>{f.name}</span>
                    <span className="font-medium">{f.points}/{f.max}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full bg-brand-500" style={{ width: `${(f.points / f.max) * 100}%` }} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">{f.note}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}