"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { kindOf, timeAgo } from "@/lib/notifications";
import { cn } from "@/lib/utils";

export default function NotificationsPage() {
  const [data, setData] = useState({ results: [], total: 0, page: 1, total_pages: 1, unread_count: 0 });
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), page_size: "15" });
      if (unreadOnly) params.set("unread", "1");
      setData(await apiFetch(`/notifications/?${params.toString()}`));
    } catch (err) {
      setError(err.message || "Could not load notifications.");
    }
  }, [page, unreadOnly]);

  useEffect(() => {
    load();
  }, [load]);

  // The bell in the top bar announces every live notification.
  useEffect(() => {
    window.addEventListener("crm:notification", load);
    return () => window.removeEventListener("crm:notification", load);
  }, [load]);

  async function markAll() {
    try {
      await apiFetch("/notifications/mark-read/", { method: "POST", body: { all: true } });
      load();
    } catch (err) {
      setError(err.message || "Could not update.");
    }
  }

  async function markOne(n) {
    if (n.is_read) return;
    try {
      await apiFetch("/notifications/mark-read/", { method: "POST", body: { id: n.id } });
      load();
    } catch {}
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-500">{data.unread_count} unread</p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={unreadOnly} onChange={(e) => { setUnreadOnly(e.target.checked); setPage(1); }} />
            Unread only
          </label>
          <button type="button" onClick={markAll} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Mark all read
          </button>
        </div>
      </div>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

      <div className="rounded-panel bg-white p-2 shadow-panel">
        {data.results.length === 0 ? <p className="py-10 text-center text-sm text-slate-500">No notifications.</p> : null}
        <ul className="divide-y divide-slate-100">
          {data.results.map((n) => {
            const k = kindOf(n.kind);
            const Icon = k.icon;
            const body = (
              <>
                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", k.classes)}>
                  <Icon size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-sm", n.is_read ? "text-slate-600" : "font-semibold text-slate-900")}>{n.title}</span>
                  {n.body ? <span className="block text-xs text-slate-500">{n.body}</span> : null}
                  <span className="block text-[11px] text-slate-400">{timeAgo(n.created_at)}</span>
                </span>
                {!n.is_read ? <span className="h-2 w-2 shrink-0 rounded-full bg-brand-500" /> : null}
              </>
            );
            return (
              <li key={n.id}>
                {n.link ? (
                  <Link href={n.link} onClick={() => markOne(n)} className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-slate-50">{body}</Link>
                ) : (
                  <button type="button" onClick={() => markOne(n)} className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-slate-50">{body}</button>
                )}
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between border-t border-slate-100 px-3 py-3 text-sm text-slate-600">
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