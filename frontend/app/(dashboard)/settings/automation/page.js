"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { describeAction, describeTrigger } from "@/lib/automation";
import { formatDateTime } from "@/lib/comms";
import RuleFormModal from "@/components/automation/RuleFormModal";
import { cn } from "@/lib/utils";

export default function AutomationPage() {
  const [rules, setRules] = useState([]);
  const [roles, setRoles] = useState([]);
  const [runs, setRuns] = useState([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [formState, setFormState] = useState(null); // null | { rule: obj|null }

  const load = useCallback(async () => {
    try {
      const [r, h] = await Promise.all([apiFetch("/automation/rules/"), apiFetch("/automation/runs/")]);
      setRules(r.results);
      setRoles(r.roles);
      setRuns(h.results);
      setError("");
    } catch (err) {
      setError(err.message || "Could not load automation rules.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggle(rule) {
    try {
      await apiFetch(`/automation/rules/${rule.id}/`, { method: "PUT", body: { ...rule, is_active: !rule.is_active } });
      load();
    } catch (err) {
      setError(err.message || "Could not update the rule.");
    }
  }

  async function remove(rule) {
    if (!window.confirm(`Delete rule "${rule.name}"?`)) return;
    try {
      await apiFetch(`/automation/rules/${rule.id}/`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err.message || "Could not delete the rule.");
    }
  }

  async function runNow() {
    setBusy(true);
    setMessage("");
    try {
      const r = await apiFetch("/automation/run/", { method: "POST" });
      setMessage(
        `Done. Rules fired: ${r.lead_created + r.lead_score + r.deal_inactive + r.task_overdue}. Reminders sent: ${r.reminders}.`
      );
      load();
    } catch (err) {
      setError(err.message || "Could not run the rules.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Link href="/settings" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-500">
        <ArrowLeft size={14} /> Settings
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Automation rules</h1>
          <p className="text-sm text-slate-500">Event rules run instantly. Scheduled rules run every 10 minutes or with "Run now".</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={runNow} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
            <Play size={14} /> {busy ? "Running..." : "Run now"}
          </button>
          <button type="button" onClick={() => setFormState({ rule: null })} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500">
            <Plus size={16} /> New rule
          </button>
        </div>
      </div>

      {message ? <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</div> : null}
      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

      <div className="space-y-3">
        {rules.length === 0 && !error ? (
          <p className="rounded-panel bg-white p-8 text-center text-sm text-slate-500 shadow-panel">No rules yet. Press "New rule" and pick an example to start.</p>
        ) : null}
        {rules.map((r) => (
          <div key={r.id} className="rounded-panel bg-white p-4 shadow-panel">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">{r.name}</p>
                <p className="mt-1 text-sm text-slate-600"><span className="font-medium text-slate-500">When:</span> {describeTrigger(r)}</p>
                <ul className="mt-1 list-disc pl-5 text-sm text-slate-600">
                  {r.actions.map((a, i) => <li key={i}>{describeAction(a)}</li>)}
                </ul>
                <p className="mt-2 text-xs text-slate-400">
                  Ran {r.run_count} time(s){r.last_run_at ? `, last on ${formatDateTime(r.last_run_at)}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => toggle(r)}
                  className={cn("rounded-full px-3 py-1 text-xs font-medium", r.is_active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500")}
                >
                  {r.is_active ? "Active" : "Paused"}
                </button>
                <button type="button" onClick={() => setFormState({ rule: r })} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-500" aria-label="Edit"><Pencil size={16} /></button>
                <button type="button" onClick={() => remove(r)} className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Delete"><Trash2 size={16} /></button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-panel bg-white shadow-panel">
        <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-800">Recent runs</h2>
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-4 py-2">When</th><th className="px-4 py-2">Rule</th><th className="px-4 py-2">Record</th><th className="px-4 py-2">What happened</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {runs.length === 0 ? <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-500">No runs yet.</td></tr> : null}
              {runs.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap px-4 py-2 text-slate-500">{formatDateTime(r.ran_at)}</td>
                  <td className="px-4 py-2 text-slate-800">{r.rule}</td>
                  <td className="px-4 py-2 text-slate-600">{r.record}</td>
                  <td className="px-4 py-2 text-slate-600">{r.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {formState ? (
        <RuleFormModal
          rule={formState.rule}
          roles={roles}
          onClose={() => setFormState(null)}
          onSaved={() => {
            setFormState(null);
            load();
          }}
        />
      ) : null}
    </div>
  );
}