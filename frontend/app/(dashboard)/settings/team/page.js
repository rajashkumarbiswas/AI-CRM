"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Pencil, Plus } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDateTime } from "@/lib/comms";
import Badge from "@/components/ui/Badge";
import UserFormModal from "@/components/settings/UserFormModal";

export default function TeamPage() {
  const [members, setMembers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [error, setError] = useState("");
  const [formState, setFormState] = useState(null); // null | { member: obj|null }

  const load = useCallback(async () => {
    try {
      const data = await apiFetch("/users/");
      setMembers(data.results);
      setRoles(data.roles);
      setError("");
    } catch (err) {
      setError(err.message || "Could not load the team.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      <Link href="/settings" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-500">
        <ArrowLeft size={14} /> Settings
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Team members</h1>
          <p className="text-sm text-slate-500">{members.length} people in your workspace</p>
        </div>
        <button type="button" onClick={() => setFormState({ member: null })} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500">
          <Plus size={16} /> Add member
        </button>
      </div>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

      <div className="overflow-hidden rounded-panel bg-white shadow-panel">
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last sign-in</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{m.full_name}</td>
                  <td className="px-4 py-3 text-slate-600">{m.email}</td>
                  <td className="px-4 py-3"><Badge className="bg-sky-100 text-sky-700">{m.role?.name || "-"}</Badge></td>
                  <td className="px-4 py-3">
                    <Badge className={m.is_active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}>
                      {m.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-slate-500">{m.last_login_at ? formatDateTime(m.last_login_at) : "Never"}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => setFormState({ member: m })} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-500" aria-label={`Edit ${m.full_name}`}>
                      <Pencil size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {formState ? (
        <UserFormModal
          member={formState.member}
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