"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import Field from "@/components/ui/Field";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";

export default function DealFormModal({ deal, pipeline, onClose, onSaved }) {
  const editing = Boolean(deal);
  const [form, setForm] = useState({
    title: deal?.title || "",
    customer: deal?.customer?.id || "",
    stage: deal?.stage || pipeline.stages[0].key,
    probability: deal ? String(deal.probability) : String(pipeline.stages[0].probability),
    expected_close_date: deal?.expected_close_date || "",
    value: deal ? String(deal.value) : "",
    discount_percent: deal ? String(deal.discount_percent) : "0",
    tax_percent: deal ? String(deal.tax_percent) : "0",
    notes: deal?.notes || "",
  });
  const [products, setProducts] = useState(
    deal?.products?.map((p) => ({
      name: p.name,
      quantity: String(p.quantity),
      unit_price: String(p.unit_price),
    })) || []
  );
  const [customers, setCustomers] = useState([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch("/customers/?page_size=100")
      .then((data) => setCustomers(data.results))
      .catch(() => setCustomers([]));
  }, []);

  const hasProducts = products.some((p) => p.name.trim());

  function update(field) {
    return (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  }

  function changeStage(e) {
    const key = e.target.value;
    const stage = pipeline.stages.find((s) => s.key === key);
    setForm((prev) => ({
      ...prev,
      stage: key,
      probability: stage ? String(stage.probability) : prev.probability,
    }));
  }

  function updateProduct(index, field, value) {
    setProducts((list) => list.map((p, i) => (i === index ? { ...p, [field]: value } : p)));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await apiFetch(editing ? `/deals/${deal.id}/` : "/deals/", {
        method: editing ? "PUT" : "POST",
        body: {
          ...form,
          pipeline: pipeline.id,
          products: products.filter((p) => p.name.trim()),
        },
      });
      onSaved();
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-panel bg-white p-6 shadow-panel thin-scroll">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            {editing ? "Edit Deal" : "Add Deal"}
          </h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <Field id="title" label="Deal title *" value={form.title} onChange={update("title")} required />

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Customer</label>
              <select className={inputClass} value={form.customer} onChange={update("customer")}>
                <option value="">No customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Stage</label>
              <select className={inputClass} value={form.stage} onChange={changeStage}>
                {pipeline.stages.map((s) => (
                  <option key={s.key} value={s.key}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Field
              id="value"
              label={hasProducts ? "Value (auto from products)" : "Value ($)"}
              type="number"
              min="0"
              value={hasProducts ? "" : form.value}
              onChange={update("value")}
              disabled={hasProducts}
            />
            <Field id="probability" label="Probability (%)" type="number" min="0" max="100" value={form.probability} onChange={update("probability")} />
            <Field id="expected_close_date" label="Expected close" type="date" value={form.expected_close_date} onChange={update("expected_close_date")} />
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">Products / services</span>
              <button
                type="button"
                onClick={() => setProducts((l) => [...l, { name: "", quantity: "1", unit_price: "0" }])}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-500 hover:underline"
              >
                <Plus size={14} /> Add product
              </button>
            </div>
            {products.length === 0 ? <p className="text-xs text-slate-500">No products. Enter the value manually above.</p> : null}
            {products.map((p, i) => (
              <div key={i} className="grid grid-cols-[2fr_1fr_1fr_auto] gap-2">
                <input className={inputClass} placeholder="Name" value={p.name} onChange={(e) => updateProduct(i, "name", e.target.value)} />
                <input className={inputClass} placeholder="Qty" type="number" min="0" value={p.quantity} onChange={(e) => updateProduct(i, "quantity", e.target.value)} />
                <input className={inputClass} placeholder="Unit price" type="number" min="0" value={p.unit_price} onChange={(e) => updateProduct(i, "unit_price", e.target.value)} />
                <button type="button" onClick={() => setProducts((l) => l.filter((_, idx) => idx !== i))} className="rounded p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Remove product">
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <Field id="discount_percent" label="Discount (%)" type="number" min="0" max="100" value={form.discount_percent} onChange={update("discount_percent")} />
              <Field id="tax_percent" label="Tax (%)" type="number" min="0" max="100" value={form.tax_percent} onChange={update("tax_percent")} />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Notes</label>
            <textarea rows={3} className={inputClass} value={form.notes} onChange={update("notes")} />
          </div>

          {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-60">
              {submitting ? "Saving..." : "Save deal"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}