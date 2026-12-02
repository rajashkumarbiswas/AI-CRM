"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Briefcase,
  DollarSign,
  Info,
  Percent,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatMoney, prettySource, stageInfo } from "@/lib/leads";
import { stageStyle } from "@/lib/deals";

const BRAND = "#1389ad";
const BRAND_DARK = "#0b4f6c";

function compact(value) {
  const n = Number(value) || 0;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}k`;
  return `$${n}`;
}

function MetricCard({ icon: Icon, label, value, hint }) {
  return (
    <div className="rounded-panel bg-white p-4 shadow-panel">
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-500">{label}</span>
        <span className="rounded-lg bg-brand-500/10 p-2 text-brand-500">
          <Icon size={16} />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function Panel({ title, children, className = "" }) {
  return (
    <div className={`rounded-panel bg-white p-4 shadow-panel ${className}`}>
      <h2 className="mb-3 text-sm font-semibold text-slate-800">{title}</h2>
      {children}
    </div>
  );
}

function funnelColor(stage) {
  return stageStyle(stage === "converted" ? "won" : stage).bar;
}

const INSIGHT_ICONS = { lead: Sparkles, warning: AlertTriangle, info: Info };

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/dashboard/")
      .then(setData)
      .catch((err) => setError(err.message || "Could not load the dashboard."));
  }, []);

  if (error) {
    return <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>;
  }
  if (!data) {
    return <p className="text-sm text-slate-500">Loading dashboard...</p>;
  }

  const m = data.metrics;
  const maxFunnel = Math.max(...data.lead_funnel.map((f) => f.count), 1);
  const maxSource = Math.max(...data.lead_sources.map((s) => s.count), 1);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Dashboard</h1>
        <p className="text-sm text-slate-500">Key metrics for your company</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <MetricCard icon={Users} label="Total Customers" value={m.total_customers} hint={`${m.new_customers} new in 30 days`} />
        <MetricCard icon={UserPlus} label="New Leads" value={m.new_leads} hint={`${m.total_leads} total, ${m.qualified_leads} qualified`} />
        <MetricCard icon={Percent} label="Conversion Rate" value={`${m.conversion_rate}%`} hint="Leads converted to customers" />
        <MetricCard icon={Briefcase} label="Pipeline Value" value={formatMoney(m.pipeline_value)} hint={`${m.open_deals} open deals`} />
        <MetricCard icon={DollarSign} label="Revenue" value={formatMoney(m.revenue)} hint={`${m.won_deals} won, ${m.lost_deals} lost (${m.win_rate}% win rate)`} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title="Sales Performance (won revenue, last 6 months)" className="xl:col-span-2">
          <div className="h-64 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.sales_performance}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis tickFormatter={compact} fontSize={12} width={55} />
                <Tooltip formatter={(v) => formatMoney(v)} />
                <Bar dataKey="revenue" name="Won revenue" fill={BRAND} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="AI Insights">
          <ul className="space-y-2">
            {data.insights.map((item, i) => {
              const Icon = INSIGHT_ICONS[item.type] || Info;
              return (
                <li key={i} className="flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-sm text-slate-700">
                  <Icon size={16} className="mt-0.5 shrink-0 text-brand-500" />
                  <span>{item.text}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-xs text-slate-400">Rule-based for now. Real AI insights come in a later step.</p>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title="Lead Pipeline Funnel">
          <div className="space-y-2">
            {data.lead_funnel.map((row) => (
              <div key={row.stage} className="flex items-center gap-2">
                <span className="w-24 shrink-0 text-xs text-slate-600">{stageInfo(row.stage).label}</span>
                <div className="flex-1">
                  <div
                    className={`h-6 rounded ${funnelColor(row.stage)}`}
                    style={{ width: `${Math.max((row.count / maxFunnel) * 100, row.count ? 8 : 2)}%` }}
                  />
                </div>
                <span className="w-8 text-right text-xs font-medium text-slate-700">{row.count}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Revenue Forecast (next 6 months)">
          <div className="h-56 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.revenue_forecast}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis tickFormatter={compact} fontSize={12} width={55} />
                <Tooltip formatter={(v) => formatMoney(v)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="expected" name="Expected" fill={BRAND} radius={[4, 4, 0, 0]} />
                <Bar dataKey="weighted" name="Weighted" fill={BRAND_DARK} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Lead Source Performance">
          {data.lead_sources.length === 0 ? (
            <p className="text-sm text-slate-500">No leads yet.</p>
          ) : (
            <div className="space-y-3">
              {data.lead_sources.map((s) => (
                <div key={s.source}>
                  <div className="mb-1 flex justify-between text-xs text-slate-600">
                    <span>{prettySource(s.source)}</span>
                    <span className="font-medium">{s.count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full bg-brand-500" style={{ width: `${(s.count / maxSource) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}