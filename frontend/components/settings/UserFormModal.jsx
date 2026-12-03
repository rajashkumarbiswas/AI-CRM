"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import Field from "@/components/ui/Field";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";

export default function UserFormModal({ member, roles, onClose, onSaved }) {
  const editing = Boolean(member);
  const [form, setForm] = useState({
    full_name: member?.full_name || "",
    email: member?.email || "",
    role: member?.role?.id || roles.find((r) => r.name === "Sales Executive")?.id || roles[0]?.id || "",
    password: "",
    is_active: member ? member.is_active : true,
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const update = (field) => (e) => setForm((p) => ({ ...p, [field]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const body = { full_name: form.full_name, role: form.role, is_active: form.is_active };
      if (form.password) body.password = form.password;
      if (!editing) body.email = form.email;
      await apiFetch(editing ? `/users/${member.id}/` : "/users/", {
        method: editing ? "PUT" : "POST",
        body,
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
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-panel bg-white p-6 shadow-panel thin-scroll">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">{editing ? "Edit member" : "Add team member"}</h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <Field id="full_name" label="Full name *" value={form.full_name} onChange={update("full_name")} required />
          <Field id="email" label="Email *" type="email" value={form.email} onChange={update("email")} disabled={editing} required />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Role</label>
            <select className={inputClass} value={form.role} onChange={update("role")}>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>
          <Field
            id="password"
            label={editing ? "New password (leave empty to keep)" : "Password * (at least 8 characters)"}
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={update("password")}
            required={!editing}
          />
          {editing ? (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))} />
              Account is active (can sign in)
            </label>
          ) : null}

          {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-60">
              {submitting ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}