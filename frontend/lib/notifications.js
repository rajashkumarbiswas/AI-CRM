import { Bell, Briefcase, CalendarDays, CheckSquare, Sparkles, UserPlus, Zap } from "lucide-react";

export const NOTIFICATION_KINDS = {
  info: { icon: Bell, classes: "bg-slate-100 text-slate-600" },
  lead: { icon: UserPlus, classes: "bg-emerald-100 text-emerald-700" },
  deal: { icon: Briefcase, classes: "bg-violet-100 text-violet-700" },
  task: { icon: CheckSquare, classes: "bg-amber-100 text-amber-700" },
  meeting: { icon: CalendarDays, classes: "bg-orange-100 text-orange-700" },
  ai: { icon: Sparkles, classes: "bg-sky-100 text-sky-700" },
  automation: { icon: Zap, classes: "bg-teal-100 text-teal-700" },
};

export function kindOf(value) {
  return NOTIFICATION_KINDS[value] || NOTIFICATION_KINDS.info;
}

export function timeAgo(iso) {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}