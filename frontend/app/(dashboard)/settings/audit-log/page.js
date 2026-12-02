"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Search } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDateTime } from "@/lib/comms";
import Badge from "@/components/ui/Badge";

const filterClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-brand-500";

function actionStyle(action) {
  if (action === "delete" || action === "login_failed") return "bg-rose-100 text-rose-700";
  if (action === "create" || action === "register") return "bg-emerald-100 text-emerald-700";
  if (action === "login") return "bg-sky-100 text-sky-700";
  if (action === "automation_run") return "bg-teal-100 text-teal-700";
  return "bg-slate-100 text-slate-600";
}

export default function AuditLogPage() {
  const [data, setData] = useState({ results: [], total: 0, page: 1, total_pages: 1, actions: [], entities: [] });
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [entity, setEntity] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), page_size: "20" });
      if (search.trim()) params.set("q", search.trim());
      if (action) params.set("action", action);
      if (entity) params.set("entity", entity);
      setData(await apiFetch(`/audit-logs/?${params.toString()}`));
    } catch (err) {
      setError(err.message || "Could not load the audit log.");
    }
  }, [page, search, action, entity]);

  useEffect(() => {
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [load]);

  const reset = (setter) => (e) => {
    setter(e.target.value);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <Link href="/settings" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-500">
        <ArrowLeft size={14} /> Settings
      </Link>
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Audit log</h1>
        <p className="text-sm text-slate-500">{data.total} recorded actions</p>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-panel bg-white p-3 shadow-panel">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input type="text" placeholder="Search user or detail" value={search} onChange={reset(setSearch)} className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500" />
        </div>
        <select className={filterClass} value={action} onChange={reset(setAction)}>
          <option value="">All actions</option>
          {data.actions.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <select className={filterClass} value={entity} onChange={reset(setEntity)}>
          <option value="">All records</option>
          {data.entities.map((e) => <option key={e} value={e}>{e}</option>)}
        </select>
      </div>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

      <div className="overflow-hidden rounded-panel bg-white shadow-panel">
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">When</th><th className="px-4 py-3">User</th><th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Record</th><th className="px-4 py-3">Detail</th><th className="px-4 py-3">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.results.length === 0 ? <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">Nothing recorded yet.</td></tr> : null}
              {data.results.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">{formatDateTime(a.created_at)}</td>
                  <td className="px-4 py-2.5 font-medium text-slate-800">{a.user}</td>
                  <td className="px-4 py-2.5"><Badge className={actionStyle(a.action)}>{a.action}</Badge></td>
                  <td className="px-4 py-2.5 text-slate-600">{a.entity || "-"}</td>
                  <td className="px-4 py-2.5 text-slate-600">{a.detail || "-"}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-400">{a.ip || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
          <span>Page {data.page} of {data.total_pages}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40">Previous</button>
            <button type="button" disabled={page >= data.total_pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>
    </div>
  );
}