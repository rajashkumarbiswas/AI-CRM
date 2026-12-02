"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Pencil, Plus } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { COMM_KINDS } from "@/lib/comms";
import { customerStatus } from "@/lib/customers";
import { stageStyle, formatDate } from "@/lib/deals";
import { formatMoney } from "@/lib/leads";
import Badge from "@/components/ui/Badge";
import CustomerFormModal from "@/components/customers/CustomerFormModal";
import CommunicationFormModal from "@/components/communications/CommunicationFormModal";
import Timeline from "@/components/communications/Timeline";

function Panel({ title, children }) {
  return (
    <div className="rounded-panel bg-white p-4 shadow-panel">
      <h2 className="mb-3 text-sm font-semibold text-slate-800">{title}</h2>
      {children}
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-3 py-1 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-right text-slate-800">{value || "-"}</span>
    </div>
  );
}

export default function CustomerDetailPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [kind, setKind] = useState("");
  const [showLog, setShowLog] = useState(false);
  const [showEdit, setShowEdit] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await apiFetch(`/customers/${id}/timeline/`));
      setError("");
    } catch (err) {
      setError(err.message || "Could not load the customer.");
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDelete(item) {
    if (!window.confirm("Delete this entry?")) return;
    try {
      await apiFetch(`/communications/${item.id}/`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err.message || "Could not delete the entry.");
    }
  }

  if (error && !data) {
    return (
      <div className="space-y-3">
        <Link href="/customers" className="text-sm text-brand-500 hover:underline">Back to customers</Link>
        <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      </div>
    );
  }
  if (!data) return <p className="text-sm text-slate-500">Loading...</p>;

  const c = data.customer;
  const st = customerStatus(c.status);
  const items = kind ? data.communications.filter((x) => x.kind === kind) : data.communications;

  return (
    <div className="space-y-4">
      <Link href="/customers" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-500">
        <ArrowLeft size={14} /> Customers
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel bg-white p-4 shadow-panel">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-500 text-xl font-semibold text-white">
            {c.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">{c.name}</h1>
            <p className="text-sm text-slate-500">{c.industry || "No industry"}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              <Badge className={st.classes}>{st.label}</Badge>
              {c.tags.map((t) => (
                <Badge key={t} className="bg-slate-100 text-slate-600">{t}</Badge>
              ))}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setShowEdit(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Pencil size={14} /> Edit
          </button>
          <button type="button" onClick={() => setShowLog(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500">
            <Plus size={16} /> Log communication
          </button>
        </div>
      </div>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="rounded-panel bg-white p-4 shadow-panel xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-800">Communication Timeline</h2>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 outline-none focus:border-brand-500"
            >
              <option value="">All types</option>
              {COMM_KINDS.map((k) => (
                <option key={k.value} value={k.value}>{k.label}</option>
              ))}
            </select>
          </div>
          <Timeline items={items} onDelete={handleDelete} />
        </div>

        <div className="space-y-4">
          <Panel title="Details">
            <Row label="Email" value={c.email} />
            <Row label="Phone" value={c.phone} />
            <Row label="Website" value={c.website} />
            <Row label="Owner" value={c.owner?.full_name} />
          </Panel>

          <Panel title={`Contacts (${c.contacts.length})`}>
            {c.contacts.length === 0 ? <p className="text-sm text-slate-500">No contacts.</p> : null}
            <ul className="space-y-2">
              {c.contacts.map((p, i) => (
                <li key={i} className="text-sm">
                  <p className="font-medium text-slate-800">
                    {p.name}
                    {p.position ? <span className="font-normal text-slate-500"> · {p.position}</span> : null}
                  </p>
                  <p className="text-xs text-slate-500">{[p.email, p.phone].filter(Boolean).join(" · ") || "-"}</p>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title={`Deals (${data.deals.length})`}>
            {data.deals.length === 0 ? <p className="text-sm text-slate-500">No deals yet.</p> : null}
            <ul className="space-y-2">
              {data.deals.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-800">{d.title}</p>
                    <p className="text-xs text-slate-500">
                      {formatMoney(d.value)} · close {formatDate(d.expected_close_date)}
                    </p>
                  </div>
                  <Badge className={stageStyle(d.stage).badge}>{d.stage_name}</Badge>
                </li>
              ))}
            </ul>
          </Panel>

          {c.notes ? (
            <Panel title="Notes">
              <p className="whitespace-pre-wrap text-sm text-slate-600">{c.notes}</p>
            </Panel>
          ) : null}
        </div>
      </div>

      {showLog ? (
        <CommunicationFormModal
          customerId={id}
          onClose={() => setShowLog(false)}
          onSaved={() => {
            setShowLog(false);
            load();
          }}
        />
      ) : null}
      {showEdit ? (
        <CustomerFormModal
          customer={c}
          onClose={() => setShowEdit(false)}
          onSaved={() => {
            setShowEdit(false);
            load();
          }}
        />
      ) : null}
    </div>
  );
}