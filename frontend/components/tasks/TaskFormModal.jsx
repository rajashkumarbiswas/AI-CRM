"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { TASK_KINDS, toLocalInput } from "@/lib/tasks";
import Field from "@/components/ui/Field";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";

// task = existing task to edit (or null). initialDue = "YYYY-MM-DDTHH:mm" for a new one.
export default function TaskFormModal({ task, initialDue, onClose, onSaved }) {
  const editing = Boolean(task);
  const [form, setForm] = useState({
    title: task?.title || "",
    kind: task?.kind || "task",
    priority: task?.priority || "medium",
    due_at: task ? toLocalInput(task.due_at) : initialDue || "",
    remind_at: task ? toLocalInput(task.remind_at) : "",
    assignee: task?.assignee?.id || "",
    customer: task?.customer?.id || "",
    description: task?.description || "",
  });
  const [team, setTeam] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch("/team/").then((d) => setTeam(d.results)).catch(() => setTeam([]));
    apiFetch("/customers/?page_size=100").then((d) => setCustomers(d.results)).catch(() => setCustomers([]));
  }, []);

  function update(field) {
    return (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await apiFetch(editing ? `/tasks/${task.id}/` : "/tasks/", {
        method: editing ? "PUT" : "POST",
        body: {
          ...form,
          due_at: form.due_at ? new Date(form.due_at).toISOString() : "",
          remind_at: form.remind_at ? new Date(form.remind_at).toISOString() : "",
        },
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
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-panel bg-white p-6 shadow-panel thin-scroll">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">{editing ? "Edit" : "New"} task</h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <Field id="title" label="Title *" value={form.title} onChange={update("title")} required />

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Type</label>
              <select className={inputClass} value={form.kind} onChange={update("kind")}>
                {TASK_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>{k.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Priority</label>
              <select className={inputClass} value={form.priority} onChange={update("priority")}>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field id="due_at" label="Deadline / start" type="datetime-local" value={form.due_at} onChange={update("due_at")} />
            <Field id="remind_at" label="Remind me at" type="datetime-local" value={form.remind_at} onChange={update("remind_at")} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Assign to</label>
              <select className={inputClass} value={form.assignee} onChange={update("assignee")}>
                <option value="">Me</option>
                {team.map((u) => (
                  <option key={u.id} value={u.id}>{u.full_name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Customer</label>
              <select className={inputClass} value={form.customer} onChange={update("customer")}>
                <option value="">None</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Notes / action items</label>
            <textarea rows={3} className={inputClass} value={form.description} onChange={update("description")} />
          </div>

          {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-60">
              {submitting ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}