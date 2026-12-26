import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, Loader2, Send, Sparkles, X } from "lucide-react";
import { apiGet, apiStream } from "@/lib/api";
import { MiniMarkdown } from "./MiniMarkdown";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const SESSION_STORAGE_KEY = "rce-assistant-session";

export function AssistantWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<string | null>(sessionStorage.getItem(SESSION_STORAGE_KEY));
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apiGet<{ suggestions: string[] }>("/assistant/suggestions")
      .then((res) => setSuggestions(res.suggestions))
      .catch(() => setSuggestions([]));
  }, []);

  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener("rce-open-assistant", handler);
    return () => window.removeEventListener("rce-open-assistant", handler);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming]);

  const send = (text: string) => {
    const question = text.trim();
    if (!question || streaming) return;
    setError(null);
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: question }, { role: "assistant", content: "" }]);
    setStreaming(true);

    void apiStream(
      "/assistant/chat",
      { message: question, session_id: sessionRef.current },
      {
        onDelta: (delta) =>
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last?.role !== "assistant") return prev;
            // Immutable update: StrictMode double-invokes updaters, so never mutate `last`.
            return [...prev.slice(0, -1), { ...last, content: last.content + delta }];
          }),
        onDone: (payload) => {
          if (payload.session_id) {
            sessionRef.current = payload.session_id;
            sessionStorage.setItem(SESSION_STORAGE_KEY, payload.session_id);
          }
          setStreaming(false);
        },
        onError: (message) => {
          setError(message);
          setStreaming(false);
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last?.role === "assistant" && !last.content) next.pop();
            return next;
          });
        },
      },
    );
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          data-testid="ai-assistant-toggle"
          aria-label="Open the RCE Knowledge Assistant"
          className="group fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-amber-500 text-[#1C1917] shadow-[0_10px_30px_-8px_rgba(245,158,11,0.6)] transition-transform duration-300 hover:scale-105"
        >
          <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-amber-500/30" />
          <Bot className="relative h-6 w-6" aria-hidden />
        </button>
      )}

      {open && (
        <aside
          data-testid="assistant-panel"
          className="fixed bottom-4 right-4 z-50 flex h-[min(600px,calc(100svh-2rem))] w-[400px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-amber-500/20 bg-[#0D1527] shadow-2xl"
          aria-label="RCE Knowledge Assistant"
        >
          <header className="flex items-center justify-between border-b border-slate-800/80 bg-[#0B1120] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
                <Sparkles className="h-4.5 w-4.5" aria-hidden />
              </span>
              <div>
                <p className="font-heading text-sm font-semibold text-foreground">RCE Knowledge Assistant</p>
                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span className={`h-1.5 w-1.5 rounded-full ${streaming ? "bg-amber-400 animate-pulse" : "bg-emerald-400"}`} aria-hidden />
                  {streaming ? "Thinking…" : "Grounded in the live catalogue"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              data-testid="assistant-close-button"
              aria-label="Close assistant"
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-slate-800 hover:text-foreground"
            >
              <X className="h-4.5 w-4.5" aria-hidden />
            </button>
          </header>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4 [scrollbar-width:thin]">
            {messages.length === 0 && (
              <div className="space-y-3">
                <p className="text-sm leading-relaxed text-slate-300">
                  Namaste! I can find books, check live availability, point you to the exact shelf — or
                  explain borrowing rules. What are you looking for?
                </p>
                <div className="flex flex-wrap gap-2" data-testid="assistant-suggestions">
                  {suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      data-testid="assistant-suggestion-chip"
                      onClick={() => send(s)}
                      className="rounded-full border border-slate-700 px-3 py-1.5 text-left text-xs text-slate-300 transition-colors hover:border-amber-500/50 hover:text-amber-300"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="flex justify-end" data-testid="assistant-message-user">
                  <p className="max-w-[85%] rounded-2xl rounded-br-md bg-[#1E3A8A] px-3.5 py-2.5 text-sm text-white">
                    {m.content}
                  </p>
                </div>
              ) : (
                <div key={i} className="flex justify-start" data-testid="assistant-message-bot">
                  <div className="max-w-[90%] rounded-2xl rounded-bl-md bg-[#1E2A4A] px-3.5 py-2.5 text-sm leading-relaxed text-slate-100">
                    {m.content ? <MiniMarkdown text={m.content} /> : <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden />}
                  </div>
                </div>
              ),
            )}

            {error && (
              <p role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 px-3 py-2 text-xs text-red-300" data-testid="assistant-error">
                {error}{" "}
                <Link to="/discover" onClick={() => setOpen(false)} className="underline">
                  Browse the catalogue instead
                </Link>
              </p>
            )}
          </div>

          <form
            className="flex items-center gap-2 border-t border-slate-800/80 bg-[#0B1120] p-3"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about books, shelves, availability…"
              data-testid="assistant-input"
              aria-label="Message the RCE Knowledge Assistant"
              className="h-10 flex-1 rounded-lg border border-slate-700/80 bg-[#111C35] px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-amber-500/60"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              data-testid="assistant-send-button"
              aria-label="Send message"
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500 text-[#1C1917] transition-opacity disabled:opacity-40"
            >
              {streaming ? <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden /> : <Send className="h-4.5 w-4.5" aria-hidden />}
            </button>
          </form>
        </aside>
      )}
    </>
  );
}