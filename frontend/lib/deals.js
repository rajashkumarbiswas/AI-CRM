export const STAGE_STYLES = {
  new: { bar: "bg-sky-500", badge: "bg-sky-100 text-sky-700" },
  contacted: { bar: "bg-amber-500", badge: "bg-amber-100 text-amber-700" },
  qualified: { bar: "bg-emerald-500", badge: "bg-emerald-100 text-emerald-700" },
  proposal: { bar: "bg-violet-500", badge: "bg-violet-100 text-violet-700" },
  negotiation: { bar: "bg-orange-500", badge: "bg-orange-100 text-orange-700" },
  won: { bar: "bg-green-600", badge: "bg-green-100 text-green-700" },
  lost: { bar: "bg-rose-500", badge: "bg-rose-100 text-rose-700" },
};

const FALLBACK = { bar: "bg-slate-400", badge: "bg-slate-100 text-slate-600" };

export function stageStyle(key) {
  return STAGE_STYLES[key] || FALLBACK;
}

export const STATUS_STYLES = {
  open: "bg-sky-100 text-sky-700",
  won: "bg-green-100 text-green-700",
  lost: "bg-rose-100 text-rose-700",
};

export function formatDate(value) {
  if (!value) return "-";
  const d = new Date(`${value}T00:00:00`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}