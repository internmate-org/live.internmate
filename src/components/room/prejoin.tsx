"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Mic, MicOff, Video, VideoOff, ShieldCheck, Users, Radio, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getGuestId, getDisplayName, saveJoin, setDisplayName, type JoinPayload } from "@/lib/guest";
import { WaitingScreen } from "./waiting-screen";

type MeetingInfo = {
  code: string;
  title: string;
  description: string | null;
  mode: "interactive" | "webinar";
  status: "scheduled" | "live" | "ended";
  maxParticipants: number;
  requireApproval: boolean;
  locked: boolean;
};

export function PreJoin({
  meeting,
  isHost,
  asGuest,
  defaultName,
}: {
  meeting: MeetingInfo;
  isHost: boolean;
  asGuest: boolean;
  defaultName: string;
}) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [name, setName] = useState(defaultName || getDisplayName());
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [hasMedia, setHasMedia] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<string | null>(null);
  const host = isHost;
  // A webinar viewer never publishes, so requesting camera and microphone would
  // be a permission prompt for nothing — and 99 of them per session.
  const needsMedia = isHost || meeting.mode === "interactive";

  useEffect(() => {
    if (!needsMedia) return;
    let cancelled = false;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setHasMedia(true);
      } catch {
        setHasMedia(false);
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [needsMedia]);

  useEffect(() => {
    streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = micOn));
  }, [micOn]);
  useEffect(() => {
    streamRef.current?.getVideoTracks().forEach((t) => (t.enabled = camOn));
  }, [camOn]);

  async function join() {
    setError(null);
    if (!host && !name.trim()) {
      setError("Please enter your name so the host knows who joined.");
      return;
    }
    setJoining(true);
    try {
      const res = await fetch(`/api/meetings/${meeting.code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), guestId: getGuestId(), asGuest }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(
          data.error === "meeting_locked"
            ? "The host locked this room."
            : data.error === "meeting_ended"
              ? "This meeting has ended."
              : data.error === "room_full"
                ? `This room is full — it holds ${data.capacity} people. Ask the host for a spot.`
                : "Could not join. Try again.",
        );
        return;
      }

      if (data.status === "waiting") {
        setWaiting(data.identity);
        return;
      }

      // Only remember guest names — a host's name must not leak into the
      // "your name" field when they preview the room as a viewer.
      if (!host) setDisplayName(name.trim());
      sessionStorage.setItem(
        "internmate:prefs",
        JSON.stringify({ micOn: micOn && hasMedia, camOn: camOn && hasMedia }),
      );
      streamRef.current?.getTracks().forEach((t) => t.stop());
      saveJoin(meeting.code, data as JoinPayload);
      router.push(`/room/${meeting.code}`);
    } catch {
      setError("Network error. Check your connection.");
    } finally {
      setJoining(false);
    }
  }

  if (waiting) {
    return (
      <WaitingScreen
        code={meeting.code}
        identity={waiting}
        name={name}
        asGuest={asGuest}
        onAdmitted={(payload) => {
          saveJoin(meeting.code, payload);
          router.push(`/room/${meeting.code}`);
        }}
      />
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 px-5 py-8 lg:grid-cols-[1.4fr_1fr] lg:py-14">
      {/* preview */}
      {!needsMedia ? (
        <div className="flex aspect-video flex-col items-center justify-center gap-4 rounded-2xl border border-line bg-surface-2 px-6 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-brand/10">
            <Radio className="size-6 text-brand" />
          </span>
          <div>
            <p className="text-sm font-semibold">You are joining the audience</p>
            <p className="mt-1 max-w-xs text-xs text-muted">
              This is a webinar. Your camera and microphone stay off — you can watch, chat and
              raise your hand.
            </p>
          </div>
        </div>
      ) : (
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-line bg-surface-2">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={cn("h-full w-full object-cover", !camOn && "opacity-0")}
        />
        {(!hasMedia || !camOn) && (
          <div className="absolute inset-0 grid place-items-center">
            {name.trim() ? (
              <Avatar name={name} size={96} />
            ) : (
              <div className="grid size-24 place-items-center rounded-full bg-surface-3">
                <User className="size-10 text-muted" />
              </div>
            )}
          </div>
        )}
        {!hasMedia && (
          <div className="absolute inset-x-0 top-0 bg-amber-100 px-4 py-2 text-center text-xs text-amber-800">
            Camera or microphone not available — you can still join and listen.
          </div>
        )}

        <div
          className={cn(
            "absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 p-4",
            hasMedia && camOn
              ? "bg-gradient-to-t from-black/70 to-transparent"
              : "bg-transparent",
          )}
        >
          <button
            onClick={() => setMicOn((v) => !v)}
            className={cn(
              "grid size-11 place-items-center rounded-full border transition",
              micOn
                ? "border-line bg-surface text-fg shadow-sm hover:bg-surface-2"
                : "border-danger/40 bg-danger/10 text-red-600",
            )}
            aria-label={micOn ? "Mute microphone" : "Unmute microphone"}
          >
            {micOn ? <Mic className="size-5" /> : <MicOff className="size-5" />}
          </button>
          <button
            onClick={() => setCamOn((v) => !v)}
            className={cn(
              "grid size-11 place-items-center rounded-full border transition",
              camOn
                ? "border-line bg-surface text-fg shadow-sm hover:bg-surface-2"
                : "border-danger/40 bg-danger/10 text-red-600",
            )}
            aria-label={camOn ? "Turn camera off" : "Turn camera on"}
          >
            {camOn ? <Video className="size-5" /> : <VideoOff className="size-5" />}
          </button>
        </div>
      </div>
      )}

      {/* details */}
      <div className="flex flex-col justify-center">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {meeting.status === "live" ? (
            <Badge variant="live">
              <span className="live-dot size-1.5 rounded-full bg-red-500" /> Live now
            </Badge>
          ) : (
            <Badge variant="brand">Scheduled</Badge>
          )}
          <Badge>{meeting.mode === "webinar" ? "Webinar" : "Interactive"}</Badge>
          {host && (
            <Badge variant="success">
              <ShieldCheck className="size-3" /> Host
            </Badge>
          )}
        </div>

        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {meeting.title}
        </h1>
        {meeting.description && (
          <p className="mt-2 text-sm leading-relaxed text-muted">{meeting.description}</p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Users className="size-3.5" /> up to {meeting.maxParticipants.toLocaleString()}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Radio className="size-3.5" /> {meeting.mode === "webinar" ? "Host broadcasts" : "Everyone can speak"}
          </span>
          {meeting.requireApproval && !host && (
            <span className="inline-flex items-center gap-1.5 text-amber-700">
              <ShieldCheck className="size-3.5" /> Host approval required
            </span>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-3">
          {!host && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="join-name" className="text-xs font-medium uppercase tracking-wide text-muted">
                Your name
              </label>
              <Input
                id="join-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="How should we call you?"
                maxLength={60}
                onKeyDown={(e) => e.key === "Enter" && join()}
              />
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-red-600">
              {error}
            </p>
          )}

          <Button size="lg" onClick={join} disabled={joining} className="mt-1">
            {joining ? "Joining…" : host ? "Start session" : "Join session"}
          </Button>
          <p className="text-center text-[11px] text-muted">
            By joining you agree to be recorded if the host starts recording.
          </p>
        </div>
      </div>
    </div>
  );
}
