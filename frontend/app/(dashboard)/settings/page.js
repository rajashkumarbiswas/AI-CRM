import Link from "next/link";
import { ScrollText, ShieldCheck, Zap } from "lucide-react";

const CARDS = [
  { href: "/settings/automation", icon: Zap, title: "Automation rules", text: "Trigger-based and scheduled workflows." },
  { href: "/settings/audit-log", icon: ScrollText, title: "Audit log", text: "Who did what, and when." },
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
        <div className="flex items-start gap-3 rounded-panel bg-white p-4 opacity-60 shadow-panel">
          <span className="rounded-lg bg-slate-100 p-2 text-slate-500"><ShieldCheck size={18} /></span>
          <span>
            <span className="block text-sm font-semibold text-slate-900">Team, roles & permissions</span>
            <span className="block text-xs text-slate-500">Coming in the next step.</span>
          </span>
        </div>
      </div>
    </div>
  );
}