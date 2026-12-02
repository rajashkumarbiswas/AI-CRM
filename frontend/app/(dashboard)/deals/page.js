"use client";

import { useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatMoney } from "@/lib/leads";
import { STATUS_STYLES, formatDate, stageStyle } from "@/lib/deals";
import usePipelineData from "@/lib/usePipelineData";
import Badge from "@/components/ui/Badge";
import DealFormModal from "@/components/deals/DealFormModal";

const filterClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-brand-500";

export default function DealsPage() {
  const { pipelines, pipeline, pipelineId, setPipelineId, deals, loading, error, setError, reload } =
    usePipelineData();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [formState, setFormState] = useState(null);

  const visible = deals.filter(
    (d) =>
      (!status || d.status === status) &&
      (!search.trim() || d.title.toLowerCase().includes(search.trim().toLowerCase()))
  );

  async function handleDelete(deal) {
    if (!window.confirm(`Delete deal "${deal.title}"?`)) return;
    try {
      await apiFetch(`/deals/${deal.id}/`, { method: "DELETE" });
      reload();
    } catch (err) {
      setError(err.message || "Could not delete the deal.");
    }
  }

  function historyText(deal) {
    return deal.history.map((h) => `${h.from || "created"} → ${h.to}`).join(", ");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Deals</h1>
          <p className="text-sm text-slate-500">{deals.length} deals in this pipeline</p>
        </div>
        <button
          type="button"
          disabled={!pipeline}
          onClick={() => setFormState({ deal: null })}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-60"
        >
          <Plus size={16} /> Add Deal
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-panel bg-white p-3 shadow-panel">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search deal title"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500"
          />
        </div>
        <select className={filterClass} value={pipelineId} onChange={(e) => setPipelineId(e.target.value)}>
          {pipelines.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select className={filterClass} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All (open, won, lost)</option>
          <option value="open">Open</option>
          <option value="won">Won</option>
          <option value="lost">Lost</option>
        </select>
      </div>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

      <div className="overflow-hidden rounded-panel bg-white shadow-panel">
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Deal</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Value</th>
                <th className="px-4 py-3">Probability</th>
                <th className="px-4 py-3">Expected close</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && visible.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-slate-500">Loading...</td></tr>
              ) : null}
              {!loading && visible.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-slate-500">No deals found.</td></tr>
              ) : null}
              {visible.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{d.title}</td>
                  <td className="px-4 py-3 text-slate-600">{d.customer?.name || "-"}</td>
                  <td className="px-4 py-3">
                    <span title={historyText(d)}>
                      <Badge className={stageStyle(d.stage).badge}>{d.stage_name}</Badge>
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatMoney(d.value)}</td>
                  <td className="px-4 py-3 text-slate-600">{d.probability}%</td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(d.expected_close_date)}</td>
                  <td className="px-4 py-3 text-slate-600">{d.owner?.full_name || "-"}</td>
                  <td className="px-4 py-3">
                    <Badge className={STATUS_STYLES[d.status]}>{d.status}</Badge>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <button type="button" onClick={() => setFormState({ deal: d })} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-500" aria-label={`Edit ${d.title}`}>
                      <Pencil size={16} />
                    </button>
                    <button type="button" onClick={() => handleDelete(d)} className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label={`Delete ${d.title}`}>
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {formState && pipeline ? (
        <DealFormModal
          deal={formState.deal}
          pipeline={pipeline}
          onClose={() => setFormState(null)}
          onSaved={() => {
            setFormState(null);
            reload();
          }}
        />
      ) : null}
    </div>
  );
}