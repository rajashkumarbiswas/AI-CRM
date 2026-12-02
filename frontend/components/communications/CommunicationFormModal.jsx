"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { COMM_KINDS, DIRECTIONS } from "@/lib/comms";
import Field from "@/components/ui/Field";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";

function nowLocal() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

// If customerId is given the log is for that customer, otherwise the user picks one.
export default function CommunicationFormModal({ customerId, onClose, onSaved }) {
  const [form, setForm] = useState({
    customer: customerId || "",
    kind: "call",
    direction: "outbound",
    subject: "",
    body: "",
    occurred_at: nowLocal(),
  });
  const [customers, setCustomers] = useState([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (customerId) return;
    apiFetch("/customers/?page_size=100")
      .then((data) => setCustomers(data.results))
      .catch(() => setCustomers([]));
  }, [customerId]);

  function update(field) {
    return (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  }

  function changeKind(e) {
    const kind = e.target.value;
    setForm((prev) => ({
      ...prev,
      kind,
      direction: kind === "note" || kind === "meeting" ? "internal" : prev.direction === "internal" ? "outbound" : prev.direction,
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!form.customer) {
      setError("Please choose a customer.");
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch("/communications/", {
        method: "POST",
        body: {
          ...form,
          occurred_at: form.occurred_at ? new Date(form.occurred_at).toISOString() : "",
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
          <h2 className="text-lg font-semibold text-slate-900">Log communication</h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {!customerId ? (
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Customer *</label>
              <select className={inputClass} value={form.customer} onChange={update("customer")}>
                <option value="">Choose a customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Type</label>
              <select className={inputClass} value={form.kind} onChange={changeKind}>
                {COMM_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>{k.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Direction</label>
              <select className={inputClass} value={form.direction} onChange={update("direction")}>
                {DIRECTIONS.map((d) => (
                  <option key={d.value} value={d.value}>{d.label}</option>
                ))}
              </select>
            </div>
          </div>

          <Field id="subject" label="Subject" value={form.subject} onChange={update("subject")} />

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Details</label>
            <textarea rows={4} className={inputClass} value={form.body} onChange={update("body")} />
          </div>

          <Field id="occurred_at" label="When" type="datetime-local" value={form.occurred_at} onChange={update("occurred_at")} />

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