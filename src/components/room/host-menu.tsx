"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, LockOpen, MicOff, MoreVertical, PhoneOff, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export function HostMenu({
  code,
  locked,
  onLockedChange,
}: {
  code: string;
  locked: boolean;
  onLockedChange: (v: boolean) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  async function admin(body: Record<string, unknown>) {
    setBusy(true);
    try {
      await fetch(`/api/meetings/${code}/admin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="grid size-9 place-items-center rounded-lg border border-line bg-surface text-muted shadow-sm transition hover:bg-surface-2 hover:text-fg"
        aria-label="Host controls"
      >
        <MoreVertical className="size-4" />
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-40 w-56 overflow-hidden rounded-xl border border-line bg-surface shadow-2xl shadow-black/15 ring-1 ring-black/5">
          <div className="border-b border-line px-3 py-2 text-[10px] font-medium uppercase tracking-wide text-muted">
            Host controls
          </div>

          <MenuItem
            icon={<MicOff className="size-4" />}
            label="Mute everyone"
            disabled={busy}
            onClick={() => admin({ action: "muteAll" })}
          />
          <MenuItem
            icon={locked ? <LockOpen className="size-4" /> : <Lock className="size-4" />}
            label={locked ? "Unlock room" : "Lock room"}
            disabled={busy}
            onClick={async () => {
              await admin({ action: locked ? "unlock" : "lock" });
              onLockedChange(!locked);
            }}
          />
          <MenuItem
            icon={<ShieldCheck className="size-4" />}
            label="Copy host link"
            onClick={() => navigator.clipboard.writeText(`${window.location.origin}/m/${code}`)}
          />
          <div className="my-1 h-px bg-line" />
          <MenuItem
            icon={<PhoneOff className="size-4" />}
            label="End meeting for all"
            danger
            disabled={busy}
            onClick={async () => {
              if (!confirm("End the meeting for everyone?")) return;
              await admin({ action: "end" });
              router.replace(`/m/${code}`);
            }}
          />
        </div>
      )}
    </div>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  danger,
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition disabled:opacity-50",
        danger ? "text-red-600 hover:bg-danger/10" : "text-fg/90 hover:bg-surface-3",
      )}
    >
      {icon}
      {label}
    </button>
  );
}
