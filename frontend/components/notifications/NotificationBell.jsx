"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { startNotificationStream } from "@/lib/notificationStream";
import { kindOf, timeAgo } from "@/lib/notifications";
import { cn } from "@/lib/utils";

export default function NotificationBell() {
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const seen = useRef(new Set());
  const boxRef = useRef(null);
  const toastTimer = useRef(null);

  const handleEvent = useCallback((n) => {
    if (seen.current.has(n.id)) return;
    seen.current.add(n.id);
    setItems((list) => [n, ...list].slice(0, 8));
    setUnread((u) => u + 1);
    setToast(n);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
    window.dispatchEvent(new CustomEvent("crm:notification", { detail: n }));
  }, []);

  useEffect(() => {
    let stop = () => {};
    let cancelled = false;
    apiFetch("/notifications/?page_size=8")
      .then((data) => {
        if (cancelled) return;
        data.results.forEach((n) => seen.current.add(n.id));
        setItems(data.results);
        setUnread(data.unread_count);
        stop = startNotificationStream({ since: data.server_time, onEvent: handleEvent });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      stop();
      clearTimeout(toastTimer.current);
    };
  }, [handleEvent]);

  useEffect(() => {
    function onClick(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  async function markRead(n) {
    if (n.is_read) return;
    setItems((list) => list.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
    setUnread((u) => Math.max(0, u - 1));
    try {
      await apiFetch("/notifications/mark-read/", { method: "POST", body: { id: n.id } });
    } catch {}
  }

  async function markAll() {
    setItems((list) => list.map((x) => ({ ...x, is_read: true })));
    setUnread(0);
    try {
      await apiFetch("/notifications/mark-read/", { method: "POST", body: { all: true } });
    } catch {}
  }

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-lg p-2 text-white/90 hover:bg-white/10"
        aria-label="Notifications"
      >
        <Bell size={18} />
        {unread > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-panel bg-white text-slate-800 shadow-panel ring-1 ring-slate-200">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <span className="text-sm font-semibold">Notifications</span>
            <button type="button" onClick={markAll} className="text-xs font-medium text-brand-500 hover:underline">
              Mark all read
            </button>
          </div>
          <ul className="max-h-80 overflow-y-auto thin-scroll">
            {items.length === 0 ? <li className="px-3 py-6 text-center text-sm text-slate-500">Nothing yet.</li> : null}
            {items.map((n) => {
              const k = kindOf(n.kind);
              const Icon = k.icon;
              return (
                <li key={n.id}>
                  <Link
                    href={n.link || "/notifications"}
                    onClick={() => {
                      markRead(n);
                      setOpen(false);
                    }}
                    className={cn("flex gap-2.5 px-3 py-2.5 hover:bg-slate-50", !n.is_read && "bg-sky-50/60")}
                  >
                    <span className={cn("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full", k.classes)}>
                      <Icon size={14} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{n.title}</span>
                      {n.body ? <span className="block truncate text-xs text-slate-500">{n.body}</span> : null}
                      <span className="block text-[11px] text-slate-400">{timeAgo(n.created_at)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-slate-100 px-3 py-2 text-center text-xs font-medium text-brand-500 hover:bg-slate-50">
            See all notifications
          </Link>
        </div>
      ) : null}

      {toast ? (
        <div className="fixed bottom-5 right-5 z-[60] w-72 rounded-panel bg-white p-3 text-slate-800 shadow-panel ring-1 ring-slate-200">
          <p className="text-sm font-semibold">{toast.title}</p>
          {toast.body ? <p className="mt-0.5 text-xs text-slate-500">{toast.body}</p> : null}
        </div>
      ) : null}
    </div>
  );
}