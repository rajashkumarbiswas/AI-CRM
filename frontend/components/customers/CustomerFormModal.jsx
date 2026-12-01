"use client";

import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import { CUSTOMER_STATUSES } from "@/lib/customers";
import Field from "@/components/ui/Field";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";

const EMPTY_CONTACT = { name: "", email: "", phone: "", position: "" };

export default function CustomerFormModal({ customer, onClose, onSaved }) {
  const editing = Boolean(customer);
  const [form, setForm] = useState({
    name: customer?.name || "",
    industry: customer?.industry || "",
    website: customer?.website || "",
    email: customer?.email || "",
    phone: customer?.phone || "",
    status: customer?.status || "active",
    tags: customer ? customer.tags.join(", ") : "",
    notes: customer?.notes || "",
  });
  const [contacts, setContacts] = useState(customer?.contacts?.length ? customer.contacts : []);
  const [error, setError] = useState("");
  const [duplicates, setDuplicates] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  function update(field) {
    return (e) => setForm((p) => ({ ...p, [field]: e.target.value }));
  }

  function updateContact(index, field, value) {
    setContacts((list) => list.map((c, i) => (i === index ? { ...c, [field]: value } : c)));
  }

  async function save(force) {
    setError("");
    setSubmitting(true);
    try {
      const body = {
        ...form,
        contacts: contacts.filter((c) => c.name.trim()),
        ...(force ? { force: true } : {}),
      };
      await apiFetch(editing ? `/customers/${customer.id}/` : "/customers/", {
        method: editing ? "PUT" : "POST",
        body,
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
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-panel bg-white p-6 shadow-panel thin-scroll">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            {editing ? "Edit Customer" : "Add Customer"}
          </h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <Field id="name" label="Company / customer name *" value={form.name} onChange={update("name")} required />
          <div className="grid grid-cols-2 gap-3">
            <Field id="industry" label="Industry" value={form.industry} onChange={update("industry")} />
            <Field id="website" label="Website" value={form.website} onChange={update("website")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field id="email" label="Email" type="email" value={form.email} onChange={update("email")} />
            <Field id="phone" label="Phone" value={form.phone} onChange={update("phone")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Status</label>
              <select className={inputClass} value={form.status} onChange={update("status")}>
                {CUSTOMER_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
            <Field id="tags" label="Tags (comma separated)" value={form.tags} onChange={update("tags")} />
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">Contacts</span>
              <button
                type="button"
                onClick={() => setContacts((l) => [...l, { ...EMPTY_CONTACT }])}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-500 hover:underline"
              >
                <Plus size={14} /> Add contact
              </button>
            </div>
            {contacts.length === 0 ? <p className="text-xs text-slate-500">No contacts yet.</p> : null}
            {contacts.map((c, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] gap-2">
                <input className={inputClass} placeholder="Name" value={c.name} onChange={(e) => updateContact(i, "name", e.target.value)} />
                <input className={inputClass} placeholder="Email" value={c.email} onChange={(e) => updateContact(i, "email", e.target.value)} />
                <input className={inputClass} placeholder="Phone" value={c.phone} onChange={(e) => updateContact(i, "phone", e.target.value)} />
                <input className={inputClass} placeholder="Position" value={c.position} onChange={(e) => updateContact(i, "position", e.target.value)} />
                <button
                  type="button"
                  onClick={() => setContacts((l) => l.filter((_, idx) => idx !== i))}
                  className="rounded p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label="Remove contact"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Notes</label>
            <textarea rows={3} className={inputClass} value={form.notes} onChange={update("notes")} />
          </div>

          {duplicates.length > 0 ? (
            <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <p className="font-medium">A customer with the same email or phone already exists:</p>
              <ul className="mt-1 list-disc pl-5">
                {duplicates.map((d) => (
                  <li key={d.id}>{d.name} ({d.email || d.phone})</li>
                ))}
              </ul>
              <button
                type="button"
                disabled={submitting}
                onClick={() => save(true)}
                className="mt-2 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-60"
              >
                Save anyway
              </button>
            </div>
          ) : null}

          {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-60">
              {submitting ? "Saving..." : "Save customer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}