"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { getGuestId, type JoinPayload } from "@/lib/guest";

export function WaitingScreen({
  code,
  identity,
  name,
  asGuest,
  onAdmitted,
}: {
  code: string;
  identity: string;
  name: string;
  asGuest: boolean;
  onAdmitted: (payload: JoinPayload) => void;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch(
          `/api/meetings/${code}/status?identity=${encodeURIComponent(identity)}`,
          { cache: "no-store" },
        );
        const data = await res.json();
        if (!alive) return;
        if (data.status === "admitted") {
          const join = await fetch(`/api/meetings/${code}/join`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, guestId: getGuestId(), asGuest }),
          });
          const payload = await join.json();
          if (payload.status === "admitted") onAdmitted(payload as JoinPayload);
        }
        if (data.status === "removed") setError("The host removed you from this session.");
      } catch {
        /* keep polling */
      }
    };
    tick();
    const id = setInterval(tick, 3000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [code, identity, name, asGuest, onAdmitted]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <Avatar name={name || "Guest"} size={72} />
      <h1 className="mt-6 text-xl font-semibold">Waiting for the host</h1>
      <p className="mt-2 text-sm text-muted">
        {error ?? "You're in the waiting room. The host will let you in shortly."}
      </p>
      <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-xs text-muted">
        {error ? (
          <ShieldCheck className="size-4 text-danger" />
        ) : (
          <Loader2 className="size-4 animate-spin text-brand-2" />
        )}
        {error ? "Access denied" : "Waiting for approval"}
      </div>
      <Button
        variant="ghost"
        className="mt-8"
        onClick={() => router.push(`/m/${code}`)}
      >
        Cancel
      </Button>
    </div>
  );
}
