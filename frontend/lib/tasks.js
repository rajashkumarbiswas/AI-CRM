import { CalendarDays, CheckSquare, Phone, RotateCw } from "lucide-react";

export const TASK_KINDS = [
  { value: "task", label: "Task", icon: CheckSquare, dot: "bg-sky-500" },
  { value: "follow_up", label: "Follow-up", icon: RotateCw, dot: "bg-amber-500" },
  { value: "call", label: "Call", icon: Phone, dot: "bg-violet-500" },
  { value: "meeting", label: "Meeting", icon: CalendarDays, dot: "bg-orange-500" },
];

export const TASK_PRIORITIES = {
  high: { label: "High", classes: "bg-rose-100 text-rose-700" },
  medium: { label: "Medium", classes: "bg-amber-100 text-amber-700" },
  low: { label: "Low", classes: "bg-slate-100 text-slate-600" },
};

export function taskKind(value) {
  return TASK_KINDS.find((k) => k.value === value) || TASK_KINDS[0];
}

// ISO string from the server -> value for <input type="datetime-local">
export function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export function formatDue(iso) {
  if (!iso) return "No deadline";
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}