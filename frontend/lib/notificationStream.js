import { tokenStore } from "@/lib/api";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Reads the server-sent-events stream with fetch (so the JWT can go in the Authorization header).
// The server closes the stream every ~25 seconds; this loop simply reconnects.
export function startNotificationStream({ since, onEvent }) {
  let stopped = false;
  let controller = null;
  let cursor = since;

  async function loop() {
    while (!stopped) {
      controller = new AbortController();
      try {
        const res = await fetch(`${API_URL}/notifications/stream/?since=${encodeURIComponent(cursor)}`, {
          headers: { Authorization: `Bearer ${tokenStore.get()}` },
          signal: controller.signal,
        });
        if (res.status === 401) return; // signed out or token expired
        if (!res.ok || !res.body) throw new Error("stream failed");

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (!stopped) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let index;
          while ((index = buffer.indexOf("\n\n")) !== -1) {
            const chunk = buffer.slice(0, index);
            buffer = buffer.slice(index + 2);
            const line = chunk.split("\n").find((l) => l.startsWith("data: "));
            if (line) {
              const item = JSON.parse(line.slice(6));
              cursor = item.created_at;
              onEvent(item);
            }
          }
        }
      } catch {
        if (stopped) return;
        await sleep(5000);
      }
      if (!stopped) await sleep(300);
    }
  }

  loop();
  return () => {
    stopped = true;
    if (controller) controller.abort();
  };
}