"use client";

import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { apiFetch, tokenStore } from "@/lib/api";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api";

export default function CsvButtons({ basePath, filename, onImported }) {
  const fileRef = useRef(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleExport() {
    setMessage("");
    try {
      const res = await fetch(`${API_URL}${basePath}/export/`, {
        headers: { Authorization: `Bearer ${tokenStore.get()}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || "Export failed.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setMessage(err.message || "Export failed.");
    }
  }

  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setMessage("");
    try {
      const text = await file.text();
      const r = await apiFetch(`${basePath}/import/`, { method: "POST", body: { csv: text } });
      let msg = `Imported ${r.created}, skipped ${r.skipped_duplicates} duplicates.`;
      if (r.errors?.length) msg += ` Problems: ${r.errors.slice(0, 3).join(" ")}`;
      setMessage(msg);
      onImported?.();
    } catch (err) {
      setMessage(err.message || "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  const btn =
    "inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60";

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <button type="button" onClick={handleExport} className={btn}>
        <Download size={14} /> Export CSV
      </button>
      <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className={btn}>
        <Upload size={14} /> {busy ? "Importing..." : "Import CSV"}
      </button>
      <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
      {message ? <span className="text-xs text-slate-600">{message}</span> : null}
    </div>
  );
}