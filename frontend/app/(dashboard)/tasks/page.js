"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { TASK_KINDS, TASK_PRIORITIES, formatDue, taskKind } from "@/lib/tasks";
import Badge from "@/components/ui/Badge";
import TaskFormModal from "@/components/tasks/TaskFormModal";
import { cn } from "@/lib/utils";

const TABS = [
  { value: "open", label: "Open" },
  { value: "overdue", label: "Overdue" },
  { value: "done", label: "Done" },
  { value: "", label: "All" },
];

const filterClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-brand-500";

export default function TasksPage() {
  const [data, setData] = useState({ results: [], total: 0, page: 1, total_pages: 1 });
  const [tab, setTab] = useState("open");
  const [mine, setMine] = useState(false);
  const [priority, setPriority] = useState("");
  const [kind, setKind] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [formState, setFormState] = useState(null); // null | { task: obj|null }

  const load = useCallback(async () => {
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), page_size: "15" });
      if (tab) params.set("status", tab);
      if (mine) params.set("mine", "1");
      if (priority) params.set("priority", priority);
      if (kind) params.set("kind", kind);
      if (search.trim()) params.set("q", search.trim());
      setData(await apiFetch(`/tasks/?${params.toString()}`));
    } catch (err) {
      setError(err.message || "Could not load tasks.");
    }
  }, [page, tab, mine, priority, kind, search]);

  useEffect(() => {
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [load]);

  function reset(setter) {
    return (value) => {
      setter(value);
      setPage(1);
    };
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

  async function handleDelete(task) {
    if (!window.confirm(`Delete task "${task.title}"?`)) return;
    try {
      await apiFetch(`/tasks/${task.id}/`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err.message || "Could not delete the task.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Tasks</h1>
          <p className="text-sm text-slate-500">{data.total} tasks in this view</p>
        </div>
        <button
          type="button"
          onClick={() => setFormState({ task: null })}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500"
        >
          <Plus size={16} /> New task
        </button>
      </div>

      <div className="space-y-3 rounded-panel bg-white p-3 shadow-panel">
        <div className="flex flex-wrap gap-1">
          {TABS.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => reset(setTab)(t.value)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium",
                tab === t.value ? "bg-brand-700 text-white" : "text-slate-600 hover:bg-slate-100"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search tasks"
              value={search}
              onChange={(e) => reset(setSearch)(e.target.value)}
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500"
            />
          </div>
          <select className={filterClass} value={kind} onChange={(e) => reset(setKind)(e.target.value)}>
            <option value="">All types</option>
            {TASK_KINDS.map((k) => (
              <option key={k.value} value={k.value}>{k.label}</option>
            ))}
          </select>
          <select className={filterClass} value={priority} onChange={(e) => reset(setPriority)(e.target.value)}>
            <option value="">All priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={mine} onChange={(e) => reset(setMine)(e.target.checked)} />
            My tasks only
          </label>
        </div>
      </div>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

      <div className="overflow-hidden rounded-panel bg-white shadow-panel">
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-10 px-4 py-3" />
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Deadline</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Assigned to</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.results.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">No tasks found.</td></tr>
              ) : null}
              {data.results.map((t) => {
                const k = taskKind(t.kind);
                const pr = TASK_PRIORITIES[t.priority] || TASK_PRIORITIES.medium;
                return (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <input type="checkbox" checked={t.status === "done"} onChange={() => toggleDone(t)} aria-label="Mark done" />
                    </td>
                    <td className={cn("px-4 py-3 font-medium", t.status === "done" ? "text-slate-400 line-through" : "text-slate-900")}>
                      {t.title}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 text-slate-600">
                        <span className={cn("h-2 w-2 rounded-full", k.dot)} /> {k.label}
                      </span>
                    </td>
                    <td className={cn("px-4 py-3", t.overdue ? "font-medium text-rose-600" : "text-slate-600")}>
                      {formatDue(t.due_at)}
                      {t.overdue ? " (overdue)" : ""}
                    </td>
                    <td className="px-4 py-3"><Badge className={pr.classes}>{pr.label}</Badge></td>
                    <td className="px-4 py-3 text-slate-600">{t.assignee?.full_name || "-"}</td>
                    <td className="px-4 py-3 text-slate-600">{t.customer?.name || "-"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button type="button" onClick={() => setFormState({ task: t })} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-500" aria-label="Edit">
                        <Pencil size={16} />
                      </button>
                      <button type="button" onClick={() => handleDelete(t)} className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Delete">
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
          <span>Page {data.page} of {data.total_pages}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40">Previous</button>
            <button type="button" disabled={page >= data.total_pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>

      {formState ? (
        <TaskFormModal
          task={formState.task}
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