"use client";

import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { apiFetch, tokenStore } from "@/lib/api";
import { cn } from "@/lib/utils";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api";

export default function AnalyticsPage() {
  const [reports, setReports] = useState([]);
  const [key, setKey] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    apiFetch("/reports/")
      .then((d) => {
        setReports(d.results);
        setKey(d.results[0]?.key || "");
      })
      .catch((err) => setError(err.message || "Could not load reports."));
  }, []);

  const load = useCallback(async () => {
    if (!key) return;
    setError("");
    setData(null);
    try {
      setData(await apiFetch(`/reports/${key}/`));
    } catch (err) {
      setError(err.message || "Could not run the report.");
    }
  }, [key]);

  useEffect(() => {
    load();
  }, [load]);

  async function download(type) {
    setBusy(type);
    setError("");
    try {
      const res = await fetch(`${API_URL}/reports/${key}/?file=${type}`, {
        headers: { Authorization: `Bearer ${tokenStore.get()}` },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "Download failed.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${key}-report.${type}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || "Download failed.");
    } finally {
      setBusy("");
    }
  }

  const current = reports.find((r) => r.key === key);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Analytics & reports</h1>
        <p className="text-sm text-slate-500">Pick a report, preview it, then export it.</p>
      </div>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
        <div className="rounded-panel bg-white p-3 shadow-panel">
          <h2 className="mb-2 text-sm font-semibold text-slate-800">Reports</h2>
          <ul className="space-y-1">
            {reports.map((r) => (
              <li key={r.key}>
                <button
                  type="button"
                  onClick={() => setKey(r.key)}
                  className={cn(
                    "w-full rounded-lg px-3 py-2 text-left text-sm",
                    r.key === key ? "bg-brand-700 text-white" : "text-slate-700 hover:bg-slate-100"
                  )}
                >
                  {r.title}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="overflow-hidden rounded-panel bg-white shadow-panel xl:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-800">{current?.title || "Report"}</h2>
              <p className="text-xs text-slate-500">{current?.description}</p>
            </div>
            <div className="flex gap-2">
              {["csv", "xlsx", "pdf"].map((type) => (
                <button
                  key={type}
                  type="button"
                  disabled={!key || Boolean(busy)}
                  onClick={() => download(type)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium uppercase text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  <Download size={13} /> {busy === type ? "..." : type === "xlsx" ? "Excel" : type}
                </button>
              ))}
            </div>
          </div>

          {!data && !error ? <p className="p-6 text-sm text-slate-500">Loading...</p> : null}
          {data ? (
            <>
              <div className="overflow-x-auto thin-scroll">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>{data.columns.map((c) => <th key={c} className="px-4 py-3">{c}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.rows.length === 0 ? (
                      <tr><td colSpan={data.columns.length} className="px-4 py-10 text-center text-slate-500">No data.</td></tr>
                    ) : null}
                    {data.rows.map((row, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        {row.map((cell, j) => (
                          <td key={j} className="whitespace-nowrap px-4 py-2.5 text-slate-700">{String(cell)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-400">
                {data.total} rows{data.total > data.rows.length ? ` (preview shows the first ${data.rows.length}, exports have all)` : ""}.
              </p>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}