"use client";

import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ACTIONS, DEAL_STAGES, PRESETS, TRIGGERS, defaultConfig, entityOf } from "@/lib/automation";
import { SOURCES, STAGES, prettySource } from "@/lib/leads";
import Field from "@/components/ui/Field";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";

const BLANK = {
  name: "",
  trigger: "lead_score",
  config: { min_score: "80" },
  actions: [{ type: "notify_owner", message: "" }],
  is_active: true,
};

const clone = (value) => JSON.parse(JSON.stringify(value));

function actionDefaults(type, roles) {
  if (type === "assign_role" || type === "notify_role") return { type, role: roles[0] || "", message: "" };
  if (type === "create_task") return { type, title: "", due_days: "1", priority: "medium" };
  if (type === "set_lead_stage") return { type, stage: "qualified" };
  return { type, message: "" };
}

export default function RuleFormModal({ rule, roles, onClose, onSaved }) {
  const editing = Boolean(rule);
  const [form, setForm] = useState(() => (rule ? clone(rule) : clone(BLANK)));
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const entity = entityOf(form.trigger);
  const validActions = ACTIONS.filter((a) => a.entities.includes(entity));
  const cfg = form.config || {};

  function changeTrigger(e) {
    const trigger = e.target.value;
    const next = entityOf(trigger);
    setForm((p) => ({
      ...p,
      trigger,
      config: defaultConfig(trigger),
      actions: p.actions.filter((a) => ACTIONS.find((x) => x.value === a.type)?.entities.includes(next)),
    }));
  }

  const setConfig = (key) => (e) => setForm((p) => ({ ...p, config: { ...p.config, [key]: e.target.value } }));
  const patchAction = (i, patch) =>
    setForm((p) => ({ ...p, actions: p.actions.map((a, idx) => (idx === i ? { ...a, ...patch } : a)) }));
  const changeActionType = (i, type) =>
    setForm((p) => ({ ...p, actions: p.actions.map((a, idx) => (idx === i ? actionDefaults(type, roles) : a)) }));

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await apiFetch(editing ? `/automation/rules/${rule.id}/` : "/automation/rules/", {
        method: editing ? "PUT" : "POST",
        body: form,
      });
      onSaved();
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-panel bg-white p-6 shadow-panel thin-scroll">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">{editing ? "Edit rule" : "New automation rule"}</h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {!editing ? (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Start from an example:</span>
            {PRESETS.map((p) => (
              <button key={p.label} type="button" onClick={() => setForm(clone(p.rule))} className="rounded-full border border-slate-300 px-3 py-1 text-slate-600 hover:bg-slate-50">
                {p.label}
              </button>
            ))}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Field id="name" label="Rule name *" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required />

          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <p className="text-sm font-semibold text-slate-800">When</p>
            <select className={inputClass} value={form.trigger} onChange={changeTrigger}>
              {TRIGGERS.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>

            {form.trigger === "lead_created" ? (
              <select className={inputClass} value={cfg.source || ""} onChange={setConfig("source")}>
                <option value="">Any source</option>
                {SOURCES.map((s) => (
                  <option key={s} value={s}>{prettySource(s)}</option>
                ))}
              </select>
            ) : null}
            {form.trigger === "lead_score" ? (
              <Field id="min_score" label="Score is greater than" type="number" min="0" max="99" value={cfg.min_score ?? ""} onChange={setConfig("min_score")} />
            ) : null}
            {form.trigger === "deal_stage_changed" ? (
              <div className="grid grid-cols-2 gap-3">
                <select className={inputClass} value={cfg.stage || ""} onChange={setConfig("stage")}>
                  <option value="">Any stage</option>
                  {DEAL_STAGES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <input className={inputClass} type="number" min="0" placeholder="Minimum value (optional)" value={cfg.min_value ?? ""} onChange={setConfig("min_value")} />
              </div>
            ) : null}
            {form.trigger === "deal_inactive" ? (
              <div className="grid grid-cols-2 gap-3">
                <input className={inputClass} type="number" min="1" max="365" placeholder="Days" value={cfg.days ?? ""} onChange={setConfig("days")} />
                <input className={inputClass} type="number" min="0" placeholder="Minimum value (optional)" value={cfg.min_value ?? ""} onChange={setConfig("min_value")} />
              </div>
            ) : null}
            {form.trigger === "task_overdue" ? (
              <select className={inputClass} value={cfg.priority || ""} onChange={setConfig("priority")}>
                <option value="">Any priority</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            ) : null}
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-800">Then</p>
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, actions: [...p.actions, { type: "notify_owner", message: "" }] }))}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-500 hover:underline"
              >
                <Plus size={14} /> Add action
              </button>
            </div>
            {form.actions.length === 0 ? <p className="text-xs text-slate-500">Add at least one action.</p> : null}
            {form.actions.map((a, i) => (
              <div key={i} className="space-y-2 rounded-lg bg-slate-50 p-2.5">
                <div className="flex gap-2">
                  <select className={inputClass} value={a.type} onChange={(e) => changeActionType(i, e.target.value)}>
                    {validActions.map((x) => (
                      <option key={x.value} value={x.value}>{x.label}</option>
                    ))}
                  </select>
                  <button type="button" onClick={() => setForm((p) => ({ ...p, actions: p.actions.filter((_, idx) => idx !== i) }))} className="rounded p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Remove action">
                    <Trash2 size={16} />
                  </button>
                </div>

                {a.type === "assign_role" || a.type === "notify_role" ? (
                  <select className={inputClass} value={a.role || ""} onChange={(e) => patchAction(i, { role: e.target.value })}>
                    {roles.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                ) : null}
                {a.type === "notify_owner" || a.type === "notify_role" ? (
                  <input className={inputClass} placeholder="Message (optional). {name} = record name" value={a.message || ""} onChange={(e) => patchAction(i, { message: e.target.value })} />
                ) : null}
                {a.type === "create_task" ? (
                  <div className="grid grid-cols-[2fr_1fr_1fr] gap-2">
                    <input className={inputClass} placeholder="Task title. {name} = record name" value={a.title || ""} onChange={(e) => patchAction(i, { title: e.target.value })} />
                    <input className={inputClass} type="number" min="0" max="60" placeholder="Due in days" value={a.due_days ?? ""} onChange={(e) => patchAction(i, { due_days: e.target.value })} />
                    <select className={inputClass} value={a.priority || "medium"} onChange={(e) => patchAction(i, { priority: e.target.value })}>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                ) : null}
                {a.type === "set_lead_stage" ? (
                  <select className={inputClass} value={a.stage || "qualified"} onChange={(e) => patchAction(i, { stage: e.target.value })}>
                    {STAGES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                ) : null}
              </div>
            ))}
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))} />
            Rule is active
          </label>

          {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-60">
              {submitting ? "Saving..." : "Save rule"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}