"use client";

import { useMemo } from "react";
import { Track, type Participant } from "livekit-client";
import {
  useParticipants,
  useTracks,
  VideoTrack,
  type TrackReference,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { MicOff, MonitorUp, Radio } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

/**
 * Whether a participant is allowed to publish.
 *
 * LiveKit's permission is authoritative and updates live when the host promotes
 * or demotes someone, so it wins over the role baked into the token metadata —
 * that metadata goes stale the moment a viewer is promoted to speaker.
 */
function isPublisher(p: Participant): boolean {
  if (p.permissions) return p.permissions.canPublish;
  try {
    const role = JSON.parse(p.metadata || "{}").role;
    return role === "host" || role === "cohost" || role === "panelist";
  } catch {
    return false;
  }
}

function Tile({ trackRef }: { trackRef: TrackReferenceOrPlaceholder }) {
  const participant = trackRef.participant;
  const pub = trackRef.publication;
  const isScreen = trackRef.source === Track.Source.ScreenShare;
  const isLocal = participant.isLocal;
  const hasVideo = Boolean(pub) && !pub?.isMuted;
  const micMuted = !participant.isMicrophoneEnabled;
  const label = participant.name || participant.identity;

  return (
    <div
      className={cn(
        "group relative min-h-0 overflow-hidden rounded-xl border border-line bg-surface-2",
        isScreen && "ring-1 ring-brand/40",
      )}
    >
      {hasVideo ? (
        <>
          <VideoTrack
            trackRef={trackRef as TrackReference}
            className={cn(
              "h-full w-full",
              isScreen ? "object-contain" : "object-cover",
              isLocal && !isScreen && "-scale-x-100",
            )}
          />
          {/* A dark scrim stays here on purpose: it has to read against
              whatever the camera is pointing at. */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/70 via-black/20 to-transparent px-2.5 pb-2 pt-6">
            <span className="flex min-w-0 items-center gap-1.5 rounded-md bg-black/45 px-1.5 py-0.5 text-[11px] font-medium text-white/95 backdrop-blur">
              {isScreen && <MonitorUp className="size-3 shrink-0" />}
              <span className="truncate">
                {label}
                {isLocal && " (you)"}
              </span>
            </span>
            {micMuted && (
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-danger text-white">
                <MicOff className="size-3" />
              </span>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[radial-gradient(circle_at_50%_28%,#fbfcfe,#eaeef5)]">
            <Avatar name={label} size={72} />
            <span className="max-w-[80%] truncate text-xs font-medium text-muted">
              {label}
              {isLocal && " (you)"}
            </span>
          </div>
          {micMuted && (
            <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-danger text-white shadow-sm">
              <MicOff className="size-3.5" />
            </span>
          )}
        </>
      )}
    </div>
  );
}

export function VideoGrid({ mode }: { mode: "webinar" | "interactive" }) {
  const participants = useParticipants();
  const tracks = useTracks(
    [
      { source: Track.Source.ScreenShare, withPlaceholder: false },
      { source: Track.Source.Camera, withPlaceholder: true },
    ],
    { onlySubscribed: false },
  );

  // In a webinar the audience is subscribe-only. Giving each of 100 viewers a
  // placeholder tile would render a 20-row grid of avatars, so only publishers
  // get a tile. Interactive rooms keep placeholders for everyone.
  const publisherIds = useMemo(
    () => new Set(participants.filter(isPublisher).map((p) => p.identity)),
    [participants],
  );

  const visible =
    mode === "webinar" ? tracks.filter((t) => publisherIds.has(t.participant.identity)) : tracks;

  const screen = visible.filter((t) => t.source === Track.Source.ScreenShare);
  const cameras = visible.filter((t) => t.source === Track.Source.Camera);
  const ordered = [...screen, ...cameras];

  if (ordered.length === 0) {
    return (
      <div className="grid h-full place-items-center rounded-xl border border-dashed border-line bg-surface-2">
        <div className="flex flex-col items-center gap-2 px-6 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-surface-3">
            <Radio className="size-5 text-muted" />
          </span>
          <p className="text-sm font-medium">Waiting for the host to go live</p>
          <p className="max-w-xs text-xs text-muted">
            You are in the audience. The broadcast appears here as soon as the host starts.
          </p>
        </div>
      </div>
    );
  }

  const count = Math.max(ordered.length, 1);
  const cols = count === 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : count <= 16 ? 4 : 5;

  return (
    <div
      className="grid h-full min-h-0 gap-2"
      style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        gridAutoRows: "minmax(0, 1fr)",
      }}
    >
      {ordered.map((t) => (
        <Tile key={`${t.participant.identity}-${t.source}`} trackRef={t} />
      ))}
    </div>
  );
}