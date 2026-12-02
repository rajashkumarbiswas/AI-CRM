"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Briefcase, CheckSquare, MessagesSquare, UserPlus, Users } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDateTime } from "@/lib/comms";
import { cn } from "@/lib/utils";

const TYPES = {
  communication: { label: "Communication", icon: MessagesSquare, classes: "bg-sky-100 text-sky-700" },
  task: { label: "Task", icon: CheckSquare, classes: "bg-amber-100 text-amber-700" },
  deal: { label: "Deal", icon: Briefcase, classes: "bg-violet-100 text-violet-700" },
  lead: { label: "Lead", icon: UserPlus, classes: "bg-emerald-100 text-emerald-700" },
  customer: { label: "Customer", icon: Users, classes: "bg-teal-100 text-teal-700" },
};

export default function ActivitiesPage() {
  const [items, setItems] = useState(null);
  const [type, setType] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/activities/")
      .then((d) => setItems(d.results))
      .catch((err) => setError(err.message || "Could not load activities."));
  }, []);

  const visible = (items || []).filter((i) => !type || i.type === type);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Activities</h1>
          <p className="text-sm text-slate-500">Latest activity across your CRM</p>
        </div>
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-brand-500"
        >
          <option value="">All activity</option>
          {Object.entries(TYPES).map(([value, t]) => (
            <option key={value} value={value}>{t.label}</option>
          ))}
        </select>
      </div>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}
      {!items && !error ? <p className="text-sm text-slate-500">Loading...</p> : null}

      {items ? (
        <div className="rounded-panel bg-white p-2 shadow-panel">
          {visible.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No activity yet.</p>
          ) : null}
          <ul className="divide-y divide-slate-100">
            {visible.map((e, i) => {
              const t = TYPES[e.type] || TYPES.task;
              const Icon = t.icon;
              const body = (
                <>
                  <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", t.classes)}>
                    <Icon size={15} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-slate-800">{e.text}</span>
                    <span className="block text-xs text-slate-400">
                      {formatDateTime(e.at)}
                      {e.by ? ` · ${e.by}` : ""}
                    </span>
                  </span>
                </>
              );
              return (
                <li key={i}>
                  {e.link ? (
                    <Link href={e.link} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-50">
                      {body}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 px-3 py-2.5">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}