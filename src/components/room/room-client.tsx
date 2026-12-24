"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LiveKitRoom } from "@livekit/components-react";
import "@livekit/components-styles";
import { readJoin, clearJoin, saveJoin, getGuestId, type JoinPayload } from "@/lib/guest";
import { RoomView } from "./room-view";

function readPrefs(): { micOn: boolean; camOn: boolean } {
  try {
    const raw = sessionStorage.getItem("internmate:prefs");
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  return { micOn: true, camOn: true };
}

export function RoomClient({ code }: { code: string }) {
  const router = useRouter();
  const [payload, setPayload] = useState<JoinPayload | null | undefined>(undefined);
  const [prefs] = useState(readPrefs);
  const [disconnected, setDisconnected] = useState(false);
  const [rejoining, setRejoining] = useState(false);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    const p = readJoin(code);
    if (!p) {
      router.replace(`/m/${code}`);
      return;
    }
    // sessionStorage is an external store: it only exists on the client, so the
    // payload has to be read after mount to keep SSR and hydration identical.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPayload(p);
  }, [code, router]);

  // A dropped connection and "the host ended the session" look the same on the
  // wire, so ask the server which one it was before offering a rejoin.
  useEffect(() => {
    if (!disconnected) return;
    let alive = true;
    fetch(`/api/meetings/${code}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (alive && d?.meeting?.status === "ended") setEnded(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [disconnected, code]);

  if (payload === undefined) {
    return (
      <div className="grid h-dvh place-items-center">
        <div className="flex flex-col items-center gap-3 text-sm text-muted">
          <span className="size-6 animate-spin rounded-full border-2 border-line border-t-brand" />
          Connecting to the room…
        </div>
      </div>
    );
  }

  if (!payload) return null;

  // A webinar viewer's token has canPublish: false. Asking the client to publish
  // anyway makes it capture the camera and fail silently, so skip it entirely.
  const canPublish = payload.role !== "viewer";

  return (
    <LiveKitRoom
      token={payload.token}
      serverUrl={payload.url}
      connect
      audio={canPublish && prefs.micOn}
      video={canPublish && prefs.camOn}
      // Bandwidth is the first thing a 100-person webinar runs out of: 100
      // viewers at 720p is ~67 GB/hour against a 50 GB monthly allowance.
      // adaptiveStream downscales each viewer's video to the size of their
      // tile (and pauses it when the tab is hidden); dynacast stops the host
      // publishing simulcast layers nobody is subscribed to.
      options={{ adaptiveStream: true, dynacast: true }}
      className="h-dvh"
      onDisconnected={() => setDisconnected(true)}
    >
      <RoomView payload={payload} />
      {disconnected && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-fg/30 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 text-center">
            <h2 className="text-base font-semibold">
              {ended ? "This session has ended" : "You were disconnected"}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {ended
                ? "The host ended the session for everyone. Thanks for joining."
                : "Your connection dropped. Rejoin the session to continue."}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              {ended ? (
                <button
                  onClick={() => {
                    clearJoin(code);
                    router.replace(`/m/${code}`);
                  }}
                  className="inline-flex h-10 items-center justify-center rounded-lg bg-brand px-4 text-sm font-medium text-white"
                >
                  Back to the meeting page
                </button>
              ) : (
              <button
                disabled={rejoining}
                onClick={async () => {
                  setRejoining(true);
                  try {
                    const res = await fetch(`/api/meetings/${code}/join`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        name: payload.displayName,
                        guestId: getGuestId(),
                        asGuest: payload.role !== "host",
                      }),
                    });
                    const data = await res.json();
                    if (data.status === "admitted") {
                      saveJoin(code, data as JoinPayload);
                      window.location.reload();
                      return;
                    }
                  } catch {
                    /* fall through */
                  }
                  setRejoining(false);
                }}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-brand px-4 text-sm font-medium text-white disabled:opacity-60"
              >
                {rejoining ? "Rejoining…" : "Rejoin"}
              </button>
              )}
              <button
                onClick={() => {
                  clearJoin(code);
                  router.replace(`/m/${code}`);
                }}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-line px-4 text-sm text-muted hover:text-fg"
              >
                {ended ? "Home" : "Leave"}
              </button>
            </div>
          </div>
        </div>
      )}
    </LiveKitRoom>
  );
}
