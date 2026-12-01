"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import { SOURCES, STAGES, prettySource } from "@/lib/leads";
import Field from "@/components/ui/Field";

const EMPTY = {
  name: "",
  company_name: "",
  email: "",
  phone: "",
  source: "manual",
  stage: "new",
  estimated_value: "",
  tags: "",
  notes: "",
};

const selectClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";

export default function LeadFormModal({ onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [duplicates, setDuplicates] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  function update(field) {
    return (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  }

  async function save(force) {
    setError("");
    setSubmitting(true);
    try {
      await apiFetch("/leads/", {
        method: "POST",
        body: {
          ...form,
          estimated_value: form.estimated_value === "" ? 0 : Number(form.estimated_value),
          tags: form.tags,
          force,
        },
      });
      onSaved();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setDuplicates(err.data?.duplicates || []);
      } else {
        setError(err.message || "Something went wrong.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    setDuplicates([]);
    save(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-panel bg-white p-6 shadow-panel thin-scroll">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Add Lead</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <Field id="name" label="Full name *" value={form.name} onChange={update("name")} required />
          <Field id="company_name" label="Company" value={form.company_name} onChange={update("company_name")} />
          <div className="grid grid-cols-2 gap-3">
            <Field id="email" label="Email" type="email" value={form.email} onChange={update("email")} />
            <Field id="phone" label="Phone" value={form.phone} onChange={update("phone")} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Source</label>
              <select className={selectClass} value={form.source} onChange={update("source")}>
                {SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {prettySource(s)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Stage</label>
              <select className={selectClass} value={form.stage} onChange={update("stage")}>
                {STAGES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field
              id="estimated_value"
              label="Estimated value ($)"
              type="number"
              min="0"
              value={form.estimated_value}
              onChange={update("estimated_value")}
            />
            <Field id="tags" label="Tags (comma separated)" value={form.tags} onChange={update("tags")} />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Notes</label>
            <textarea
              rows={3}
              className={selectClass}
              value={form.notes}
              onChange={update("notes")}
            />
          </div>

          {duplicates.length > 0 ? (
            <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <p className="font-medium">A lead with the same email or phone already exists:</p>
              <ul className="mt-1 list-disc pl-5">
                {duplicates.map((d) => (
                  <li key={d.id}>
                    {d.name} ({d.email || d.phone})
                  </li>
                ))}
              </ul>
              <button
                type="button"
                disabled={submitting}
                onClick={() => save(true)}
                className="mt-2 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-60"
              >
                Create anyway
              </button>
            </div>
          ) : null}

          {error ? (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-60"
            >
              {submitting ? "Saving..." : "Save lead"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}