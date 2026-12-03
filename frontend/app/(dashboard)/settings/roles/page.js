"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ACTIONS, MODULES } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const SUPER = "Super Admin";

function emptyDraft(source) {
  const draft = {};
  MODULES.forEach((m) => {
    draft[m.key] = [...(source?.[m.key] || [])];
  });
  return draft;
}

export default function RolesPage() {
  const [roles, setRoles] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState(emptyDraft());
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (keepId) => {
    try {
      const data = await apiFetch("/roles/");
      setRoles(data.results);
      setSelectedId((current) => keepId || current || data.results[0]?.id || "");
      setError("");
    } catch (err) {
      setError(err.message || "Could not load roles.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const role = roles.find((r) => r.id === selectedId) || null;

  useEffect(() => {
    setDraft(emptyDraft(role?.permissions));
    setMessage("");
  }, [role]);

  const locked = !role || role.name === SUPER;

  function toggle(module, action) {
    if (locked) return;
    setDraft((prev) => {
      const list = new Set(prev[module]);
      if (list.has(action)) {
        list.delete(action);
        if (action === "view") list.clear(); // no access at all
      } else {
        list.add(action);
        list.add("view"); // any permission needs view
      }
      return { ...prev, [module]: ACTIONS.map((a) => a.key).filter((a) => list.has(a)) };
    });
  }

  async function save() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiFetch(`/roles/${role.id}/`, { method: "PUT", body: { permissions: draft } });
      setMessage("Saved. Members see the change the next time they sign in.");
      await load(role.id);
    } catch (err) {
      setError(err.message || "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  async function createRole() {
    const name = window.prompt("New role name:");
    if (!name || !name.trim()) return;
    try {
      const created = await apiFetch("/roles/", { method: "POST", body: { name: name.trim(), permissions: {} } });
      await load(created.id);
    } catch (err) {
      setError(err.message || "Could not create the role.");
    }
  }

  async function removeRole() {
    if (!window.confirm(`Delete role "${role.name}"?`)) return;
    try {
      await apiFetch(`/roles/${role.id}/`, { method: "DELETE" });
      setSelectedId("");
      await load("");
    } catch (err) {
      setError(err.message || "Could not delete the role.");
    }
  }

  return (
    <div className="space-y-4">
      <Link href="/settings" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-500">
        <ArrowLeft size={14} /> Settings
      </Link>
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Roles & permissions</h1>
        <p className="text-sm text-slate-500">Choose what each role can do in every module.</p>
      </div>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}
      {message ? <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</div> : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
        <div className="rounded-panel bg-white p-3 shadow-panel">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">Roles</h2>
            <button type="button" onClick={createRole} className="inline-flex items-center gap-1 text-xs font-medium text-brand-500 hover:underline">
              <Plus size={14} /> New role
            </button>
          </div>
          <ul className="space-y-1">
            {roles.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(r.id)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm",
                    r.id === selectedId ? "bg-brand-700 text-white" : "text-slate-700 hover:bg-slate-100"
                  )}
                >
                  <span>{r.name}</span>
                  <span className={cn("text-xs", r.id === selectedId ? "text-white/80" : "text-slate-400")}>{r.user_count} users</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="overflow-hidden rounded-panel bg-white shadow-panel xl:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-800">{role ? `${role.name} permissions` : "Permissions"}</h2>
            <div className="flex items-center gap-2">
              {role && !role.is_system && role.name !== SUPER ? (
                <button type="button" onClick={removeRole} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50">
                  <Trash2 size={13} /> Delete role
                </button>
              ) : null}
              <button type="button" onClick={save} disabled={locked || busy} className="rounded-lg bg-brand-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-brand-500 disabled:opacity-50">
                {busy ? "Saving..." : "Save changes"}
              </button>
            </div>
          </div>
          {role?.name === SUPER ? (
            <p className="bg-amber-50 px-4 py-2 text-xs text-amber-800">The Super Admin role always has full access and cannot be changed.</p>
          ) : null}
          <div className="overflow-x-auto thin-scroll">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Module</th>
                  {ACTIONS.map((a) => (
                    <th key={a.key} className="px-2 py-3 text-center">{a.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MODULES.map((m) => (
                  <tr key={m.key} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-800">{m.label}</td>
                    {ACTIONS.map((a) => (
                      <td key={a.key} className="px-2 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={(role?.name === SUPER ? role.permissions[m.key] : draft[m.key])?.includes(a.key) || false}
                          disabled={locked}
                          onChange={() => toggle(m.key, a.key)}
                          aria-label={`${m.label} ${a.label}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}