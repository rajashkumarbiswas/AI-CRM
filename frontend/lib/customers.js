export const CUSTOMER_STATUSES = [
  { value: "active", label: "Active", classes: "bg-emerald-100 text-emerald-700" },
  { value: "potential", label: "Potential", classes: "bg-sky-100 text-sky-700" },
  { value: "vip", label: "VIP", classes: "bg-violet-100 text-violet-700" },
  { value: "at_risk", label: "At risk", classes: "bg-rose-100 text-rose-700" },
  { value: "inactive", label: "Inactive", classes: "bg-slate-100 text-slate-600" },
];

export function customerStatus(value) {
  return CUSTOMER_STATUSES.find((s) => s.value === value) || CUSTOMER_STATUSES[0];
}