"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { PRIORITIES } from "@/lib/leads";
import Badge from "@/components/ui/Badge";

export default function FollowUps() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/ai/recommendations/")
      .then((d) => setItems(d.results))
      .catch((err) => setError(err.message || "Could not load recommendations."));
  }, []);

  if (error) return <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>;
  if (!items) return <p className="text-sm text-slate-500">Loading...</p>;
  if (items.length === 0) return <p className="rounded-panel bg-white p-6 text-center text-sm text-slate-500 shadow-panel">Nothing needs attention right now.</p>;

  return (
    <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {items.map((r, i) => {
        const pr = PRIORITIES[r.priority] || PRIORITIES.low;
        return (
          <li key={i}>
            <Link href={r.link} className="block rounded-panel bg-white p-4 shadow-panel hover:bg-slate-50">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">{r.title}</p>
                <Badge className={pr.classes}>{pr.label}</Badge>
              </div>
              <p className="mt-1 text-xs text-slate-500">{r.reason}</p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}