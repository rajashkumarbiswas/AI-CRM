// Shared constants for the Leads screens.

export const STAGES = [
  { value: "new", label: "New", classes: "bg-sky-100 text-sky-700" },
  { value: "contacted", label: "Contacted", classes: "bg-amber-100 text-amber-700" },
  { value: "qualified", label: "Qualified", classes: "bg-emerald-100 text-emerald-700" },
  { value: "proposal", label: "Proposal", classes: "bg-violet-100 text-violet-700" },
  { value: "negotiation", label: "Negotiation", classes: "bg-orange-100 text-orange-700" },
  { value: "converted", label: "Converted", classes: "bg-green-100 text-green-700" },
  { value: "lost", label: "Lost", classes: "bg-rose-100 text-rose-700" },
];

export const PRIORITIES = {
  high: { label: "High", classes: "bg-rose-100 text-rose-700" },
  medium: { label: "Medium", classes: "bg-amber-100 text-amber-700" },
  low: { label: "Low", classes: "bg-slate-100 text-slate-600" },
};

export const SOURCES = [
  "website",
  "referral",
  "linkedin",
  "email",
  "event",
  "cold_call",
  "manual",
];

export function stageInfo(value) {
  return STAGES.find((s) => s.value === value) || STAGES[0];
}

export function formatMoney(value) {
  const n = Number(value) || 0;
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}

export function prettySource(value) {
  if (!value) return "-";
  return value.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}