"use client";

import { useEffect, useMemo, useState } from "react";
import {
  RoomAudioRenderer,
  useDataChannel,
  useParticipants,
} from "@livekit/components-react";
import { Check, Copy, Hand, Link2, ShieldCheck, Users, Wifi } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/utils";
import type { JoinPayload } from "@/lib/guest";
import { VideoGrid } from "./video-grid";
import { ControlBar } from "./control-bar";
import { SidePanel } from "./side-panel";
import { HostMenu } from "./host-menu";

const decoder = new TextDecoder();
const encoder = new TextEncoder();

type Raised = Record<string, string>;

export function RoomView({ payload }: { payload: JoinPayload }) {
  const participants = useParticipants();
  const isHost = payload.role === "host";

  const [panel, setPanel] = useState<"chat" | "people" | "qa" | null>(null);
  const [recording, setRecording] = useState(false);
  const [locked, setLocked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [handRaised, setHandRaised] = useState(false);
  const [raised, setRaised] = useState<Raised>({});
  const [notice, setNotice] = useState<string | null>(null);

  const { send: sendHand } = useDataChannel("hand", (msg) => {
    try {
      const d = JSON.parse(decoder.decode(msg.payload)) as {
        identity: string;
        name: string;
        raised: boolean;
      };
      setRaised((prev) => {
        const next = { ...prev };
        if (d.raised) next[d.identity] = d.name;
        else delete next[d.identity];
        return next;
      });
    } catch {
      /* ignore */
    }
  });

  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const joinUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}/m/${payload.meeting.code}`;
  }, [payload.meeting.code]);

  async function copyLink() {
    await navigator.clipboard.writeText(joinUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function toggleHand() {
    const next = !handRaised;
    setHandRaised(next);
    await sendHand(
      encoder.encode(
        JSON.stringify({ identity: payload.identity, name: payload.displayName, raised: next }),
      ),
      { reliable: true },
    );
  }

  async function toggleRecording() {
    const action = recording ? "stop" : "start";
    const res = await fetch(`/api/meetings/${payload.meeting.code}/recording`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      setRecording(!recording);
      return;
    }
    const data = await res.json().catch(() => ({}));
    setNotice(
      data.error === "egress_unavailable"
        ? "Recording needs the egress service — it isn't running on this server yet."
        : "Could not change the recording state.",
    );
  }

  async function admin(action: string, identity: string) {
    await fetch(`/api/meetings/${payload.meeting.code}/admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, identity }),
    });
    setRaised((prev) => {
      const next = { ...prev };
      delete next[identity];
      return next;
    });
  }

  const raisedList = Object.entries(raised);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg">
      {/* No backdrop-filter here: it creates a containing block that clips the
          host menu dropdown. Solid surface keeps the menu visible. */}
      <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-3">
        <div className="flex min-w-0 items-center gap-3">
          <Logo href={null} showWord={false} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-semibold">{payload.meeting.title}</h1>
              {recording && (
                <Badge variant="live">
                  <span className="live-dot size-1.5 rounded-full bg-red-500" /> REC
                </Badge>
              )}
              {locked && <Badge variant="warn">Locked</Badge>}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1">
                <Wifi className="size-3 text-emerald-600" /> {formatDuration(seconds)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="size-3" /> {participants.length}
              </span>
              {payload.role === "host" && (
                <span className="inline-flex items-center gap-1 text-emerald-600">
                  <ShieldCheck className="size-3" /> Host
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={copyLink} className="hidden sm:inline-flex">
            {copied ? <Check className="size-3.5 text-emerald-600" /> : <Link2 className="size-3.5" />}
            {copied ? "Copied" : "Copy link"}
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={copyLink} className="sm:hidden" aria-label="Copy link">
            {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
          </Button>
          {isHost && (
            <HostMenu code={payload.meeting.code} locked={locked} onLockedChange={setLocked} />
          )}
        </div>
      </header>

      {notice && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
          <span>{notice}</span>
          <button
            onClick={() => setNotice(null)}
            className="rounded px-1.5 text-amber-700/70 hover:text-amber-900"
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      )}

      {isHost && raisedList.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
            <Hand className="size-3.5" /> {raisedList.length} hand{raisedList.length > 1 ? "s" : ""} raised
          </span>
          {raisedList.map(([identity, name]) => (
            <span
              key={identity}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 py-0.5 pl-2 pr-1 text-[11px] text-amber-900"
            >
              {name}
              <button
                onClick={() => admin("promote", identity)}
                className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-900 hover:bg-amber-300"
              >
                Allow to speak
              </button>
              <button
                onClick={() => setRaised((p) => { const n = { ...p }; delete n[identity]; return n; })}
                className="px-1 text-amber-700/70 hover:text-amber-900"
                aria-label="Dismiss"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 p-2 sm:p-3">
          <VideoGrid mode={payload.meeting.mode} />
        </main>

        {panel && (
          <div className="absolute inset-y-0 right-0 z-30 w-full sm:static sm:z-auto sm:w-[340px]">
            <SidePanel payload={payload} tab={panel} onClose={() => setPanel(null)} />
          </div>
        )}
      </div>

      <ControlBar
        payload={payload}
        panel={panel}
        onPanel={setPanel}
        recording={recording}
        onToggleRecording={toggleRecording}
        handRaised={handRaised}
        onToggleHand={toggleHand}
      />

      <RoomAudioRenderer />
    </div>
  );
}
