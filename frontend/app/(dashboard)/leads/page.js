"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Trash2, UserCheck } from "lucide-react";
import CsvButtons from "@/components/ui/CsvButtons";
import { apiFetch } from "@/lib/api";
import {
  PRIORITIES,
  SOURCES,
  STAGES,
  formatMoney,
  prettySource,
  stageInfo,
} from "@/lib/leads";
import Badge from "@/components/ui/Badge";
import LeadFormModal from "@/components/leads/LeadFormModal";

const filterClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-brand-500";

function scoreColor(score) {
  if (score >= 80) return "bg-rose-500";
  if (score >= 50) return "bg-amber-500";
  return "bg-slate-400";
}

export default function LeadsPage() {
  const [data, setData] = useState({ results: [], total: 0, page: 1, total_pages: 1 });
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("");
  const [source, setSource] = useState("");
  const [priority, setPriority] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), page_size: "10" });
      if (search.trim()) params.set("q", search.trim());
      if (stage) params.set("stage", stage);
      if (source) params.set("source", source);
      if (priority) params.set("priority", priority);
      setData(await apiFetch(`/leads/?${params.toString()}`));
    } catch (err) {
      setError(err.message || "Could not load leads.");
    } finally {
      setLoading(false);
    }
  }, [page, search, stage, source, priority]);

  // Wait 300 ms after typing before calling the API.
  useEffect(() => {
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [load]);

  function changeFilter(setter) {
    return (e) => {
      setter(e.target.value);
      setPage(1);
    };
  }

    async function handleConvert(lead) {
    if (!window.confirm(`Convert "${lead.name}" to a customer?`)) return;
    try {
      await apiFetch(`/leads/${lead.id}/convert/`, { method: "POST" });
      load();
    } catch (err) {
      setError(err.message || "Could not convert the lead.");
    }
  }

  async function handleDelete(lead) {
    if (!window.confirm(`Delete lead "${lead.name}"?`)) return;
    try {
      await apiFetch(`/leads/${lead.id}/`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err.message || "Could not delete the lead.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Leads</h1>
                    <p className="text-sm text-slate-500">{data.total} total leads</p>
          <CsvButtons basePath="/leads" filename="leads.csv" onImported={load} />
        </div>
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500"
        >
          <Plus size={16} /> Add Lead
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-panel bg-white p-3 shadow-panel">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search name, email or company"
            value={search}
            onChange={changeFilter(setSearch)}
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500"
          />
        </div>
        <select className={filterClass} value={stage} onChange={changeFilter(setStage)}>
          <option value="">All stages</option>
          {STAGES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <select className={filterClass} value={source} onChange={changeFilter(setSource)}>
          <option value="">All sources</option>
          {SOURCES.map((s) => (
            <option key={s} value={s}>
              {prettySource(s)}
            </option>
          ))}
        </select>
        <select className={filterClass} value={priority} onChange={changeFilter(setPriority)}>
          <option value="">All priorities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      {error ? (
        <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      ) : null}

      <div className="overflow-hidden rounded-panel bg-white shadow-panel">
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Company</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Lead Score (AI)</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Value</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && data.results.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                    Loading...
                  </td>
                </tr>
              ) : null}
              {!loading && data.results.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                    No leads found.
                  </td>
                </tr>
              ) : null}
              {data.results.map((lead) => {
                const st = stageInfo(lead.stage);
                const pr = PRIORITIES[lead.priority] || PRIORITIES.low;
                return (
                  <tr key={lead.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{lead.name}</td>
                    <td className="px-4 py-3 text-slate-600">{lead.company_name || "-"}</td>
                    <td className="px-4 py-3 text-slate-600">{lead.email || "-"}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full ${scoreColor(lead.score)}`}
                            style={{ width: `${lead.score}%` }}
                          />
                        </div>
                        <span className="text-xs text-slate-600">{lead.score}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={st.classes}>{st.label}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{lead.owner?.full_name || "-"}</td>
                    <td className="px-4 py-3">
                      <Badge className={pr.classes}>{pr.label}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatMoney(lead.estimated_value)}</td>
                                        <td className="whitespace-nowrap px-4 py-3 text-right">
                      {lead.stage !== "converted" ? (
                        <button
                          type="button"
                          onClick={() => handleConvert(lead)}
                          title="Convert to customer"
                          className="rounded p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600"
                          aria-label={`Convert ${lead.name}`}
                        >
                          <UserCheck size={16} />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => handleDelete(lead)}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Delete ${lead.name}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
          <span>
            Page {data.page} of {data.total_pages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= data.total_pages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {showForm ? (
        <LeadFormModal
          onClose={() => setShowForm(false)}
          onSaved={() => {
            setShowForm(false);
            setPage(1);
            load();
          }}
        />
      ) : null}
    </div>
  );
}