"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useDataChannel, useParticipants } from "@livekit/components-react";
import { Mic, MicOff, Send, ShieldCheck, UserMinus, UserCheck, X, Loader2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { JoinPayload } from "@/lib/guest";

type ChatMsg = {
  id: string;
  identity: string;
  name: string;
  body: string;
  kind: "chat" | "question";
  ts: number;
};

type Waiting = { identity: string; displayName: string };

const decoder = new TextDecoder();
const encoder = new TextEncoder();

export function SidePanel({
  payload,
  tab,
  onClose,
}: {
  payload: JoinPayload;
  tab: "chat" | "people" | "qa";
  onClose: () => void;
}) {
  return (
    <aside className="flex h-full w-full shrink-0 flex-col border-l border-line bg-surface shadow-xl shadow-black/5 sm:w-[340px] sm:shadow-none">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">
          {tab === "chat" ? "Chat" : tab === "people" ? "People" : "Q&A"}
        </h2>
        <button
          onClick={onClose}
          className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg"
          aria-label="Close panel"
        >
          <X className="size-4" />
        </button>
      </div>

      {tab === "chat" && <ChatPanel key="chat" payload={payload} kind="chat" />}
      {tab === "qa" && <ChatPanel key="qa" payload={payload} kind="question" />}
      {tab === "people" && <PeoplePanel payload={payload} />}
    </aside>
  );
}

function ChatPanel({ payload, kind }: { payload: JoinPayload; kind: "chat" | "question" }) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  // Unix-seconds cursor into the message table. Polling with it means a quiet
  // room costs zero rows instead of re-reading the whole backlog every tick.
  const cursorRef = useRef<number | null>(null);

  const { send } = useDataChannel(kind === "chat" ? "chat" : "qa", (msg) => {
    try {
      const m = JSON.parse(decoder.decode(msg.payload)) as ChatMsg;
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
    } catch {
      /* ignore malformed */
    }
  });

  // Data channel messages are not retained, so late joiners (and anyone whose
  // client missed a packet) get the backlog from the database. Polling keeps
  // the panel in sync without a second websocket.
  useEffect(() => {
    let alive = true;
    type DbMessage = {
      id: string;
      senderIdentity: string;
      senderName: string;
      body: string;
      kind: "chat" | "question";
      createdAt: string;
    };

    const load = async () => {
      try {
        const qs = cursorRef.current === null ? "" : `?since=${cursorRef.current}`;
        const res = await fetch(`/api/meetings/${payload.meeting.code}/messages${qs}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const d = (await res.json()) as { messages?: DbMessage[]; cursor?: number };
        if (!alive || !Array.isArray(d.messages)) return;
        if (typeof d.cursor === "number") cursorRef.current = d.cursor;
        const rows: ChatMsg[] = d.messages
          .filter((m) => m.kind === kind)
          .map((m) => ({
            id: m.id,
            identity: m.senderIdentity,
            name: m.senderName,
            body: m.body,
            kind: m.kind,
            ts: new Date(m.createdAt).getTime(),
          }));
        if (rows.length === 0) return;
        setMessages((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          const merged = [...prev, ...rows.filter((r) => !seen.has(r.id))];
          return merged.sort((a, b) => a.ts - b.ts);
        });
      } catch {
        /* keep polling */
      }
    };

    load();
    // Live messages arrive over the data channel; this poll only backfills what
    // a client missed, so it can be slow. 100 viewers at 10s is 36k requests an
    // hour, inside Workers' 100k/day free tier.
    const id = setInterval(load, 10000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [payload.meeting.code, kind]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    const msg: ChatMsg = {
      id: crypto.randomUUID(),
      identity: payload.identity,
      name: payload.displayName,
      body,
      kind,
      ts: Date.now(),
    };
    try {
      await send(encoder.encode(JSON.stringify(msg)), { reliable: true });
      setMessages((prev) => [...prev, msg]);
      setText("");
      fetch(`/api/meetings/${payload.meeting.code}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: msg.id,
          identity: msg.identity,
          name: msg.name,
          body: msg.body,
          kind: msg.kind,
        }),
      }).catch(() => {});
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.length === 0 && (
          <p className="py-10 text-center text-xs text-muted">
            {kind === "chat" ? "No messages yet. Say hello." : "No questions yet."}
          </p>
        )}
        {messages.map((m) => (
          <div key={m.id} className="flex gap-2.5">
            <Avatar name={m.name} size={28} />
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="truncate text-xs font-medium text-fg">{m.name}</span>
                <span className="text-[10px] text-muted">
                  {new Date(m.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-fg/90">{m.body}</p>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-line p-3">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={kind === "chat" ? "Message everyone…" : "Ask a question…"}
          maxLength={2000}
          className="h-9"
        />
        <Button type="submit" size="icon-sm" disabled={!text.trim() || sending} aria-label="Send">
          {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </Button>
      </form>
    </>
  );
}

function PeoplePanel({ payload }: { payload: JoinPayload }) {
  const participants = useParticipants();
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const isHost = payload.role === "host";

  useEffect(() => {
    if (!isHost) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/meetings/${payload.meeting.code}/participants`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        if (alive) setWaiting(data.waiting ?? []);
      } catch {
        /* ignore */
      }
    };
    load();
    const id = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [isHost, payload.meeting.code]);

  async function admin(action: string, identity: string) {
    setBusy(identity);
    try {
      await fetch(`/api/meetings/${payload.meeting.code}/admin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, identity }),
      });
      if (action === "admit" || action === "deny") {
        setWaiting((w) => w.filter((x) => x.identity !== identity));
      }
    } finally {
      setBusy(null);
    }
  }

  const sorted = useMemo(
    () =>
      [...participants].sort((a, b) => {
        if (a.isLocal) return -1;
        if (b.isLocal) return 1;
        return (a.name ?? "").localeCompare(b.name ?? "");
      }),
    [participants],
  );

  return (
    <div className="flex-1 overflow-y-auto">
      {isHost && waiting.length > 0 && (
        <div className="border-b border-line bg-amber-50 p-3">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-amber-700">
            Waiting to join ({waiting.length})
          </p>
          <div className="space-y-2">
            {waiting.map((w) => (
              <div key={w.identity} className="flex items-center gap-2">
                <Avatar name={w.displayName} size={26} />
                <span className="min-w-0 flex-1 truncate text-xs">{w.displayName}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy === w.identity}
                  onClick={() => admin("admit", w.identity)}
                >
                  Admit
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  disabled={busy === w.identity}
                  onClick={() => admin("deny", w.identity)}
                  aria-label="Deny"
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="p-3">
        <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted">
          In the room ({participants.length})
        </p>
        <div className="space-y-1">
          {sorted.map((p) => {
            let role = "viewer";
            try {
              role = JSON.parse(p.metadata || "{}").role ?? "viewer";
            } catch {
              /* ignore */
            }
            const isSelf = p.isLocal;
            return (
              <div
                key={p.identity}
                className="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-surface-2"
              >
                <Avatar name={p.name || p.identity} size={28} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-medium">
                      {p.name || p.identity}
                      {isSelf && " (you)"}
                    </span>
                    {role === "host" && <ShieldCheck className="size-3 shrink-0 text-emerald-600" />}
                    {role === "panelist" && (
                      <span className="rounded bg-brand/10 px-1 text-[9px] font-medium text-brand">speaker</span>
                    )}
                  </div>
                </div>
                {p.isMicrophoneEnabled ? (
                  <Mic className="size-3.5 text-emerald-600" />
                ) : (
                  <MicOff className="size-3.5 text-muted" />
                )}

                {isHost && !isSelf && (
                  <div className="hidden items-center gap-0.5 group-hover:flex">
                    <button
                      onClick={() => admin("mute", p.identity)}
                      className="grid size-6 place-items-center rounded text-muted hover:bg-surface-3 hover:text-fg"
                      title="Mute"
                    >
                      <MicOff className="size-3" />
                    </button>
                    {role === "viewer" ? (
                      <button
                        onClick={() => admin("promote", p.identity)}
                        className="grid size-6 place-items-center rounded text-muted hover:bg-surface-3 hover:text-emerald-600"
                        title="Allow to speak"
                      >
                        <UserCheck className="size-3" />
                      </button>
                    ) : (
                      <button
                        onClick={() => admin("demote", p.identity)}
                        className="grid size-6 place-items-center rounded text-muted hover:bg-surface-3 hover:text-amber-600"
                        title="Make viewer"
                      >
                        <UserMinus className="size-3" />
                      </button>
                    )}
                    <button
                      onClick={() => admin("remove", p.identity)}
                      className="grid size-6 place-items-center rounded text-muted hover:bg-danger/10 hover:text-red-600"
                      title="Remove"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
