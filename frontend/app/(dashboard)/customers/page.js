"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { CUSTOMER_STATUSES, customerStatus } from "@/lib/customers";
import Badge from "@/components/ui/Badge";
import CsvButtons from "@/components/ui/CsvButtons";
import CustomerFormModal from "@/components/customers/CustomerFormModal";

const filterClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-brand-500";

export default function CustomersPage() {
  const [data, setData] = useState({ results: [], total: 0, page: 1, total_pages: 1 });
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formState, setFormState] = useState(null); // null | { customer: obj|null }

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), page_size: "10" });
      if (search.trim()) params.set("q", search.trim());
      if (status) params.set("status", status);
      setData(await apiFetch(`/customers/?${params.toString()}`));
    } catch (err) {
      setError(err.message || "Could not load customers.");
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [load]);

  async function handleDelete(c) {
    if (!window.confirm(`Delete customer "${c.name}"?`)) return;
    try {
      await apiFetch(`/customers/${c.id}/`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err.message || "Could not delete the customer.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Customers</h1>
          <p className="text-sm text-slate-500">{data.total} total customers</p>
          <CsvButtons basePath="/customers" filename="customers.csv" onImported={load} />
        </div>
        <button
          type="button"
          onClick={() => setFormState({ customer: null })}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500"
        >
          <Plus size={16} /> Add Customer
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-panel bg-white p-3 shadow-panel">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search name, email or industry"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500"
          />
        </div>
        <select
          className={filterClass}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          {CUSTOMER_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      </div>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

      <div className="overflow-hidden rounded-panel bg-white shadow-panel">
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Industry</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Contacts</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Tags</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && data.results.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">Loading...</td></tr>
              ) : null}
              {!loading && data.results.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">No customers found.</td></tr>
              ) : null}
              {data.results.map((c) => {
                const st = customerStatus(c.status);
                return (
                  <tr key={c.id} className="hover:bg-slate-50">
                                        <td className="px-4 py-3 font-medium text-slate-900">
                      <Link href={`/customers/${c.id}`} className="hover:text-brand-500 hover:underline">
                        {c.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{c.industry || "-"}</td>
                    <td className="px-4 py-3 text-slate-600">{c.email || "-"}</td>
                    <td className="px-4 py-3 text-slate-600">{c.contacts.length}</td>
                    <td className="px-4 py-3"><Badge className={st.classes}>{st.label}</Badge></td>
                    <td className="px-4 py-3 text-slate-600">{c.owner?.full_name || "-"}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {c.tags.map((t) => (
                          <Badge key={t} className="bg-slate-100 text-slate-600">{t}</Badge>
                        ))}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setFormState({ customer: c })}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-500"
                        aria-label={`Edit ${c.name}`}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Delete ${c.name}`}
                      >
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
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40">
              Previous
            </button>
            <button type="button" disabled={page >= data.total_pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40">
              Next
            </button>
          </div>
        </div>
      </div>

      {formState ? (
        <CustomerFormModal
          customer={formState.customer}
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