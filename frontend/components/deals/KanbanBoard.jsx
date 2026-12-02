"use client";

import { useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { formatMoney } from "@/lib/leads";
import { formatDate, stageStyle } from "@/lib/deals";
import { cn } from "@/lib/utils";

function DealCard({ deal, onEdit, overlay }) {
  return (
    <div
      onClick={onEdit ? () => onEdit(deal) : undefined}
      className={cn(
        "cursor-grab rounded-lg border border-slate-200 bg-white p-3 shadow-sm",
        overlay && "rotate-2 shadow-lg"
      )}
    >
      <p className="text-sm font-semibold text-slate-900">{deal.title}</p>
      <p className="mt-0.5 text-xs text-slate-500">{deal.customer?.name || "No customer"}</p>
      <p className="mt-2 text-base font-semibold text-brand-700">{formatMoney(deal.value)}</p>
      <div className="mt-2 space-y-0.5 text-xs text-slate-500">
        <p>Expected close: {formatDate(deal.expected_close_date)}</p>
        <p>Probability: {deal.probability}%</p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full bg-brand-500" style={{ width: `${deal.probability}%` }} />
      </div>
      {deal.owner ? (
        <p className="mt-2 text-xs text-slate-400">Owner: {deal.owner.full_name}</p>
      ) : null}
    </div>
  );
}

function DraggableCard({ deal, onEdit }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: deal.id });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={isDragging ? "opacity-40" : ""}
    >
      <DealCard deal={deal} onEdit={onEdit} />
    </div>
  );
}

function Column({ stage, deals, onEdit }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.key });
  const style = stageStyle(stage.key);
  const total = deals.reduce((sum, d) => sum + (d.value || 0), 0);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "w-[260px] shrink-0 rounded-panel bg-slate-100 transition",
        isOver && "ring-2 ring-brand-500"
      )}
    >
      <div className={cn("h-1.5 rounded-t-panel", style.bar)} />
      <div className="px-3 py-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-800">{stage.name}</span>
          <span className="rounded-full bg-white px-2 py-0.5 text-xs text-slate-600">{deals.length}</span>
        </div>
        <p className="text-xs text-slate-500">{formatMoney(total)}</p>
      </div>
      <div className="min-h-[120px] space-y-2 px-2 pb-3">
        {deals.map((deal) => (
          <DraggableCard key={deal.id} deal={deal} onEdit={onEdit} />
        ))}
      </div>
    </div>
  );
}

export default function KanbanBoard({ stages, deals, onMove, onEdit }) {
  const [activeId, setActiveId] = useState(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );
  const activeDeal = deals.find((d) => d.id === activeId) || null;

  function handleDragEnd(event) {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;
    const deal = deals.find((d) => d.id === active.id);
    if (deal && deal.stage !== over.id) onMove(deal, over.id);
  }

  return (
    <DndContext
      id="deal-kanban"
      sensors={sensors}
      onDragStart={(e) => setActiveId(e.active.id)}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <div className="flex gap-3 overflow-x-auto pb-3 thin-scroll">
        {stages.map((stage) => (
          <Column
            key={stage.key}
            stage={stage}
            deals={deals.filter((d) => d.stage === stage.key)}
            onEdit={onEdit}
          />
        ))}
      </div>
      <DragOverlay>
        {activeDeal ? <DealCard deal={activeDeal} overlay /> : null}
      </DragOverlay>
    </DndContext>
  );
}