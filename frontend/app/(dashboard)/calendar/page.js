"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDue, taskKind } from "@/lib/tasks";
import TaskFormModal from "@/components/tasks/TaskFormModal";
import { cn } from "@/lib/utils";

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function dayKey(d) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function pad(n) {
  return String(n).padStart(2, "0");
}

export default function CalendarPage() {
  const [cursor, setCursor] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [selected, setSelected] = useState(() => new Date());
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [formState, setFormState] = useState(null); // null | { task, due }

  // 6 weeks of days starting on the Sunday on or before the 1st
  const days = useMemo(() => {
    const start = new Date(cursor.getFullYear(), cursor.getMonth(), 1 - cursor.getDay());
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [cursor]);

  const load = useCallback(async () => {
    setError("");
    try {
      const from = days[0];
      const to = new Date(days[41].getFullYear(), days[41].getMonth(), days[41].getDate() + 1);
      const params = new URLSearchParams({
        from: from.toISOString(),
        to: to.toISOString(),
        page_size: "100",
      });
      const data = await apiFetch(`/tasks/?${params.toString()}`);
      setItems(data.results);
    } catch (err) {
      setError(err.message || "Could not load the calendar.");
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const byDay = useMemo(() => {
    const map = {};
    for (const t of items) {
      if (!t.due_at) continue;
      const key = dayKey(new Date(t.due_at));
      (map[key] = map[key] || []).push(t);
    }
    return map;
  }, [items]);

  const todayKey = dayKey(new Date());
  const selectedItems = byDay[dayKey(selected)] || [];
  const title = cursor.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  function shift(months) {
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() + months, 1));
  }

  function newOnSelected() {
    const due = `${selected.getFullYear()}-${pad(selected.getMonth() + 1)}-${pad(selected.getDate())}T09:00`;
    setFormState({ task: null, due });
  }

  async function toggleDone(task) {
    try {
      await apiFetch(`/tasks/${task.id}/complete/`, {
        method: "POST",
        body: { done: task.status !== "done" },
      });
      load();
    } catch (err) {
      setError(err.message || "Could not update the task.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Calendar</h1>
          <p className="text-sm text-slate-500">Tasks, follow-ups, calls and meetings</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => shift(-1)} className="rounded-lg border border-slate-300 bg-white p-2 hover:bg-slate-50" aria-label="Previous month">
            <ChevronLeft size={16} />
          </button>
          <span className="min-w-[140px] text-center text-sm font-semibold text-slate-800">{title}</span>
          <button type="button" onClick={() => shift(1)} className="rounded-lg border border-slate-300 bg-white p-2 hover:bg-slate-50" aria-label="Next month">
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              const n = new Date();
              setCursor(new Date(n.getFullYear(), n.getMonth(), 1));
              setSelected(n);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Today
          </button>
        </div>
      </div>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="overflow-hidden rounded-panel bg-white shadow-panel xl:col-span-2">
          <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50 text-center text-xs font-medium text-slate-500">
            {WEEK.map((w) => (
              <div key={w} className="py-2">{w}</div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const key = dayKey(d);
              const list = byDay[key] || [];
              const inMonth = d.getMonth() === cursor.getMonth();
              const isSelected = key === dayKey(selected);
              return (
                <button
                  type="button"
                  key={key}
                  onClick={() => setSelected(d)}
                  className={cn(
                    "min-h-[84px] border-b border-r border-slate-100 p-1.5 text-left align-top hover:bg-slate-50",
                    !inMonth && "bg-slate-50/60 text-slate-400",
                    isSelected && "ring-2 ring-inset ring-brand-500"
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs",
                      key === todayKey && "bg-brand-700 font-semibold text-white"
                    )}
                  >
                    {d.getDate()}
                  </span>
                  <span className="mt-1 block space-y-0.5">
                    {list.slice(0, 2).map((t) => (
                      <span key={t.id} className="flex items-center gap-1 truncate text-[11px] text-slate-700">
                        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", taskKind(t.kind).dot)} />
                        <span className={cn("truncate", t.status === "done" && "line-through opacity-60")}>{t.title}</span>
                      </span>
                    ))}
                    {list.length > 2 ? <span className="block text-[11px] text-slate-400">+{list.length - 2} more</span> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-panel bg-white p-4 shadow-panel">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">
              {selected.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}
            </h2>
            <button type="button" onClick={newOnSelected} className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-500">
              <Plus size={14} /> Add
            </button>
          </div>
          {selectedItems.length === 0 ? <p className="text-sm text-slate-500">Nothing scheduled.</p> : null}
          <ul className="space-y-2">
            {selectedItems.map((t) => {
              const k = taskKind(t.kind);
              return (
                <li key={t.id} className="flex items-start gap-2 rounded-lg border border-slate-200 p-2.5">
                  <input type="checkbox" className="mt-1" checked={t.status === "done"} onChange={() => toggleDone(t)} aria-label="Mark done" />
                  <button type="button" onClick={() => setFormState({ task: t, due: "" })} className="min-w-0 flex-1 text-left">
                    <span className={cn("block truncate text-sm font-medium text-slate-900", t.status === "done" && "line-through opacity-60")}>
                      {t.title}
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-slate-500">
                      <span className={cn("h-2 w-2 rounded-full", k.dot)} /> {k.label} · {formatDue(t.due_at)}
                    </span>
                    {t.customer ? <span className="block text-xs text-slate-400">{t.customer.name}</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {formState ? (
        <TaskFormModal
          task={formState.task}
          initialDue={formState.due}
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