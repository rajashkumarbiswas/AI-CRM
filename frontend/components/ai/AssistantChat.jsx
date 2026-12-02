"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  "Which leads should I contact today?",
  "Show inactive high-value customers.",
  "Which deals are currently in negotiation?",
  "What is my revenue forecast?",
  "Which tasks are overdue?",
];

export default function AssistantChat() {
  const [messages, setMessages] = useState([
    { role: "assistant", text: "Hi! Ask me about your leads, customers, deals or tasks.", items: [] },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send(text) {
    const question = text.trim();
    if (!question || busy) return;
    setInput("");
    setBusy(true);
    setMessages((m) => [...m, { role: "user", text: question, items: [] }]);
    try {
      const data = await apiFetch("/ai/assistant/", { method: "POST", body: { message: question } });
      setMessages((m) => [...m, { role: "assistant", text: data.answer, items: data.items, mode: data.mode }]);
    } catch (err) {
      setMessages((m) => [...m, { role: "assistant", text: err.message || "Something went wrong.", items: [] }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-[560px] flex-col rounded-panel bg-white shadow-panel">
      <div className="flex-1 space-y-3 overflow-y-auto p-4 thin-scroll">
        {messages.map((m, i) => (
          <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div
              className={cn(
                "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm",
                m.role === "user" ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-800"
              )}
            >
              <p className="whitespace-pre-wrap">{m.text}</p>
              {m.items?.length ? (
                <ul className="mt-2 space-y-1.5">
                  {m.items.map((it, idx) => (
                    <li key={idx}>
                      <Link href={it.link} className="block rounded-lg bg-white px-3 py-2 text-slate-800 hover:bg-slate-50">
                        <span className="block text-sm font-medium">{it.title}</span>
                        <span className="block text-xs text-slate-500">{it.subtitle}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
              {m.mode ? <p className="mt-1.5 text-[10px] uppercase tracking-wide text-slate-400">{m.mode === "llm" ? "AI model" : "Built-in rules"}</p> : null}
            </div>
          </div>
        ))}
        {busy ? <p className="text-xs text-slate-400">Thinking...</p> : null}
        <div ref={endRef} />
      </div>

      <div className="border-t border-slate-100 p-3">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-slate-300 px-3 py-1 text-xs text-slate-600 hover:bg-slate-50">
              {s}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send(input)}
            placeholder="Ask a question..."
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-500"
          />
          <button type="button" onClick={() => send(input)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-60">
            <Send size={15} /> Send
          </button>
        </div>
      </div>
    </div>
  );
}