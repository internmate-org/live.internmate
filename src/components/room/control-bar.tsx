"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useLocalParticipant, useRoomContext } from "@livekit/components-react";
import { ParticipantEvent } from "livekit-client";
import {
  Hand,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Users,
  Video,
  VideoOff,
  Circle,
  Square,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { clearJoin, type JoinPayload } from "@/lib/guest";

type Props = {
  payload: JoinPayload;
  panel: "chat" | "people" | "qa" | null;
  onPanel: (p: "chat" | "people" | "qa" | null) => void;
  recording: boolean;
  onToggleRecording: () => void;
  handRaised: boolean;
  onToggleHand: () => void;
};

export function ControlBar({
  payload,
  panel,
  onPanel,
  recording,
  onToggleRecording,
  handRaised,
  onToggleHand,
}: Props) {
  const router = useRouter();
  const room = useRoomContext();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } =
    useLocalParticipant();
  const [busy, setBusy] = useState(false);

  const isHost = payload.role === "host";

  // Live permission, so a viewer promoted by the host gets the mic controls
  // without having to rejoin. Falls back to the token role before connect.
  const subscribePermissions = useCallback(
    (onChange: () => void) => {
      localParticipant.on(ParticipantEvent.ParticipantPermissionsChanged, onChange);
      return () => localParticipant.off(ParticipantEvent.ParticipantPermissionsChanged, onChange);
    },
    [localParticipant],
  );
  const canPublish = useSyncExternalStore(
    subscribePermissions,
    () => localParticipant.permissions?.canPublish ?? payload.role !== "viewer",
    () => payload.role !== "viewer",
  );

  async function leave() {
    clearJoin(payload.meeting.code);
    await room.disconnect();
    router.replace(`/m/${payload.meeting.code}`);
  }

  async function toggle(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 border-t border-line bg-surface/90 px-3 py-2.5 backdrop-blur">
      <div className="flex items-center gap-1.5">
        {isHost && payload.meeting.recordingEnabled && (
          <button
            onClick={onToggleRecording}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition",
              recording
                ? "border-danger/40 bg-danger/10 text-red-600"
                : "border-line bg-surface-2 text-muted hover:text-fg",
            )}
            title={recording ? "Stop recording" : "Start recording"}
          >
            {recording ? <Square className="size-3.5 fill-current" /> : <Circle className="size-3.5 fill-current" />}
            {recording ? "Recording" : "Record"}
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        {canPublish && (
          <>
            <IconButton
              active={isMicrophoneEnabled}
              danger={!isMicrophoneEnabled}
              disabled={busy}
              onClick={() => toggle(() => localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled))}
              label={isMicrophoneEnabled ? "Mute" : "Unmute"}
            >
              {isMicrophoneEnabled ? <Mic className="size-5" /> : <MicOff className="size-5" />}
            </IconButton>

            <IconButton
              active={isCameraEnabled}
              danger={!isCameraEnabled}
              disabled={busy}
              onClick={() => toggle(() => localParticipant.setCameraEnabled(!isCameraEnabled))}
              label={isCameraEnabled ? "Turn camera off" : "Turn camera on"}
            >
              {isCameraEnabled ? <Video className="size-5" /> : <VideoOff className="size-5" />}
            </IconButton>

            <IconButton
              active={isScreenShareEnabled}
              disabled={busy}
              onClick={() => toggle(() => localParticipant.setScreenShareEnabled(!isScreenShareEnabled))}
              label="Share screen"
            >
              <MonitorUp className="size-5" />
            </IconButton>
          </>
        )}

        {!canPublish && (
          <button
            onClick={onToggleHand}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition",
              handRaised
                ? "border-amber-400 bg-amber-100 text-amber-800"
                : "border-line bg-surface-2 text-muted hover:text-fg",
            )}
          >
            <Hand className="size-4" />
            {handRaised ? "Hand raised" : "Raise hand"}
          </button>
        )}

        <div className="mx-1 h-8 w-px bg-line" />

        <IconButton active={panel === "chat"} onClick={() => onPanel(panel === "chat" ? null : "chat")} label="Chat">
          <MessageSquare className="size-5" />
        </IconButton>
        <IconButton active={panel === "people"} onClick={() => onPanel(panel === "people" ? null : "people")} label="People">
          <Users className="size-5" />
        </IconButton>

        <button
          onClick={leave}
          className="ml-1 inline-flex h-10 items-center gap-2 rounded-full bg-danger px-4 text-sm font-medium text-white transition hover:bg-danger/90"
        >
          <PhoneOff className="size-4" />
          Leave
        </button>
      </div>

      <div className="hidden w-[92px] sm:block" />
    </div>
  );
}

function IconButton({
  children,
  active,
  danger,
  disabled,
  onClick,
  label,
}: {
  children: React.ReactNode;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        "grid size-10 place-items-center rounded-full border transition disabled:opacity-50",
        danger
          ? "border-danger/40 bg-danger/10 text-red-600"
          : active
            ? "border-brand/40 bg-brand/10 text-brand-2"
            : "border-line bg-surface-2 text-muted hover:text-fg",
      )}
    >
      {children}
    </button>
  );
}
