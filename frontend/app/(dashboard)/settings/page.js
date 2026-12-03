import Link from "next/link";
import { BarChart3, ScrollText, ShieldCheck, Users, Zap } from "lucide-react";

const CARDS = [
  { href: "/settings/team", icon: Users, title: "Team members", text: "Add people, change roles, deactivate accounts." },
  { href: "/settings/roles", icon: ShieldCheck, title: "Roles & permissions", text: "Control what each role can view, edit, export and manage." },
  { href: "/settings/automation", icon: Zap, title: "Automation rules", text: "Trigger-based and scheduled workflows." },
  { href: "/settings/audit-log", icon: ScrollText, title: "Audit log", text: "Who did what, and when." },
  { href: "/analytics", icon: BarChart3, title: "Reports & export", text: "CSV, Excel and PDF reports." },
];

export default function SettingsPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500">Workspace configuration</p>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {CARDS.map(({ href, icon: Icon, title, text }) => (
          <Link key={href} href={href} className="flex items-start gap-3 rounded-panel bg-white p-4 shadow-panel hover:bg-slate-50">
            <span className="rounded-lg bg-brand-500/10 p-2 text-brand-500"><Icon size={18} /></span>
            <span>
              <span className="block text-sm font-semibold text-slate-900">{title}</span>
              <span className="block text-xs text-slate-500">{text}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}