"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import AssistantChat from "@/components/ai/AssistantChat";
import CustomerInsights from "@/components/ai/CustomerInsights";
import FollowUps from "@/components/ai/FollowUps";
import LeadScoring from "@/components/ai/LeadScoring";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "chat", label: "AI Sales Assistant" },
  { id: "scoring", label: "Lead Scoring" },
  { id: "followups", label: "Follow-up Recommendations" },
  { id: "insights", label: "Insights & Email" },
];

export default function AIAssistantPage() {
  const [tab, setTab] = useState("chat");
  const [status, setStatus] = useState(null);

  useEffect(() => {
    apiFetch("/ai/status/").then(setStatus).catch(() => setStatus(null));
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">AI Assistant</h1>
        {status ? (
          <p className="text-sm text-slate-500">
            {status.enabled
              ? `AI model connected (${status.provider}, ${status.model}).`
              : "Running on built-in rules. Add an AI key in backend/.env to use a language model."}
          </p>
        ) : null}
        {status?.last_error ? (
          <p className="mt-1 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
            Last AI model error (the app used built-in rules instead): {status.last_error}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-1 rounded-panel bg-white p-2 shadow-panel">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium",
              tab === t.id ? "bg-brand-700 text-white" : "text-slate-600 hover:bg-slate-100"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "chat" ? <AssistantChat /> : null}
      {tab === "scoring" ? <LeadScoring /> : null}
      {tab === "followups" ? <FollowUps /> : null}
      {tab === "insights" ? <CustomerInsights /> : null}
    </div>
  );
}