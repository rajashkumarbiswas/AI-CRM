"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatMoney } from "@/lib/leads";
import usePipelineData from "@/lib/usePipelineData";
import DealFormModal from "@/components/deals/DealFormModal";
import KanbanBoard from "@/components/deals/KanbanBoard";

const selectClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-brand-500";

export default function SalesPipelinePage() {
  const {
    pipelines,
    pipeline,
    pipelineId,
    setPipelineId,
    deals,
    setDeals,
    loading,
    error,
    setError,
    reload,
    loadPipelines,
  } = usePipelineData();
  const [formState, setFormState] = useState(null); // null | { deal: obj|null }

  const openDeals = deals.filter((d) => d.status === "open");
  const openValue = openDeals.reduce((s, d) => s + d.value, 0);
  const weighted = openDeals.reduce((s, d) => s + (d.value * d.probability) / 100, 0);
  const wonValue = deals.filter((d) => d.status === "won").reduce((s, d) => s + d.value, 0);

  async function handleMove(deal, stageKey) {
    const previous = deals;
    const stage = pipeline.stages.find((s) => s.key === stageKey);
    // Update the screen first so the drop feels instant.
    setDeals((list) =>
      list.map((d) =>
        d.id === deal.id
          ? { ...d, stage: stageKey, probability: stage.probability, status: stage.kind }
          : d
      )
    );
    try {
      const updated = await apiFetch(`/deals/${deal.id}/move/`, {
        method: "POST",
        body: { stage: stageKey },
      });
      setDeals((list) => list.map((d) => (d.id === updated.id ? updated : d)));
    } catch (err) {
      setDeals(previous);
      setError(err.message || "Could not move the deal.");
    }
  }

  async function handleNewPipeline() {
    const name = window.prompt("New pipeline name:");
    if (!name || !name.trim()) return;
    try {
      const created = await apiFetch("/pipelines/", { method: "POST", body: { name: name.trim() } });
      await loadPipelines(created.id);
    } catch (err) {
      setError(err.message || "Could not create the pipeline.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Sales Pipeline</h1>
          <p className="text-sm text-slate-500">
            Open: {formatMoney(openValue)} · Weighted: {formatMoney(weighted)} · Won: {formatMoney(wonValue)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className={selectClass} value={pipelineId} onChange={(e) => setPipelineId(e.target.value)}>
            {pipelines.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <button type="button" onClick={handleNewPipeline} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            New pipeline
          </button>
          <button
            type="button"
            disabled={!pipeline}
            onClick={() => setFormState({ deal: null })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-60"
          >
            <Plus size={16} /> Add Deal
          </button>
        </div>
      </div>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

      {pipeline ? (
        <KanbanBoard
          stages={pipeline.stages}
          deals={deals}
          onMove={handleMove}
          onEdit={(deal) => setFormState({ deal })}
        />
      ) : (
        <p className="text-sm text-slate-500">{loading ? "Loading..." : "No pipeline found."}</p>
      )}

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