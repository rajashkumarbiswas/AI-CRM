"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { COMM_KINDS } from "@/lib/comms";
import CommunicationFormModal from "@/components/communications/CommunicationFormModal";
import Timeline from "@/components/communications/Timeline";

const filterClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-brand-500";

export default function CommunicationsPage() {
  const [data, setData] = useState({ results: [], total: 0, page: 1, total_pages: 1 });
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), page_size: "15" });
      if (search.trim()) params.set("q", search.trim());
      if (kind) params.set("kind", kind);
      setData(await apiFetch(`/communications/?${params.toString()}`));
    } catch (err) {
      setError(err.message || "Could not load communications.");
    }
  }, [page, search, kind]);

  useEffect(() => {
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [load]);

  async function handleDelete(item) {
    if (!window.confirm("Delete this entry?")) return;
    try {
      await apiFetch(`/communications/${item.id}/`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err.message || "Could not delete the entry.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Communications</h1>
          <p className="text-sm text-slate-500">{data.total} entries across all customers</p>
        </div>
        <button type="button" onClick={() => setShowForm(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500">
          <Plus size={16} /> Log communication
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-panel bg-white p-3 shadow-panel">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search subject or details"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500"
          />
        </div>
        <select
          className={filterClass}
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All types</option>
          {COMM_KINDS.map((k) => (
            <option key={k.value} value={k.value}>{k.label}</option>
          ))}
        </select>
      </div>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

      <div className="rounded-panel bg-white p-4 shadow-panel">
        <Timeline items={data.results} onDelete={handleDelete} showCustomer />
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm text-slate-600">
          <span>Page {data.page} of {data.total_pages}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40">
              Previous
            </button>
            <button type="button" disabled={page >= data.total_pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40">
              Next
            </button>
          </div>
        </div>
      </div>

      {showForm ? (
        <CommunicationFormModal
          onClose={() => setShowForm(false)}
          onSaved={() => {
            setShowForm(false);
            load();
          }}
        />
      ) : null}
    </div>
  );
}