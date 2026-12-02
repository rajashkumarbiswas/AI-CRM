import {
  CalendarDays,
  Mail,
  MessageCircle,
  MessageSquare,
  MessagesSquare,
  Phone,
  StickyNote,
} from "lucide-react";

export const COMM_KINDS = [
  { value: "email", label: "Email", icon: Mail, classes: "bg-sky-100 text-sky-700" },
  { value: "call", label: "Call", icon: Phone, classes: "bg-amber-100 text-amber-700" },
  { value: "sms", label: "SMS", icon: MessageSquare, classes: "bg-violet-100 text-violet-700" },
  { value: "whatsapp", label: "WhatsApp", icon: MessageCircle, classes: "bg-green-100 text-green-700" },
  { value: "chat", label: "Live chat", icon: MessagesSquare, classes: "bg-teal-100 text-teal-700" },
  { value: "note", label: "Note", icon: StickyNote, classes: "bg-slate-100 text-slate-600" },
  { value: "meeting", label: "Meeting", icon: CalendarDays, classes: "bg-orange-100 text-orange-700" },
];

export const DIRECTIONS = [
  { value: "outbound", label: "Sent / outgoing" },
  { value: "inbound", label: "Received / incoming" },
  { value: "internal", label: "Internal" },
];

export const DIRECTION_WORD = { outbound: "Sent", inbound: "Received", internal: "Internal" };

export function commKind(value) {
  return COMM_KINDS.find((k) => k.value === value) || COMM_KINDS[5];
}

export function formatDateTime(value) {
  if (!value) return "-";
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}