"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Copy, ExternalLink, Radio, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";
import type { Meeting } from "@/lib/db/schema";

export function MeetingCard({ meeting }: { meeting: Meeting }) {
  const [copied, setCopied] = useState(false);
  const link = typeof window !== "undefined" ? `${window.location.origin}/m/${meeting.code}` : `/m/${meeting.code}`;

  async function copy() {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="group card-shadow flex flex-col rounded-2xl border border-line bg-surface p-4 transition hover:border-brand/40">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {meeting.status === "live" ? (
            <Badge variant="live">
              <span className="live-dot size-1.5 rounded-full bg-red-500" /> Live
            </Badge>
          ) : meeting.status === "ended" ? (
            <Badge>Ended</Badge>
          ) : (
            <Badge variant="brand">Scheduled</Badge>
          )}
          <Badge>{meeting.mode === "webinar" ? "Webinar" : "Interactive"}</Badge>
        </div>
        <span className="font-mono text-[10px] text-muted">{meeting.code}</span>
      </div>

      <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{meeting.title}</h3>

      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1">
          <Users className="size-3" /> {meeting.maxParticipants.toLocaleString()} max
        </span>
        <span className="inline-flex items-center gap-1">
          <Radio className="size-3" /> {meeting.requireApproval ? "Approval" : "Open"}
        </span>
        <span>{formatDateTime(meeting.scheduledAt ?? meeting.createdAt)}</span>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <Link
          href={`/m/${meeting.code}`}
          className={buttonVariants({
            size: "sm",
            variant: meeting.status === "ended" ? "secondary" : "default",
            className: "flex-1",
          })}
        >
          {meeting.status === "live"
            ? "Open room"
            : meeting.status === "ended"
              ? "Reopen"
              : "Start"}
        </Link>
        <Button size="icon-sm" variant="secondary" onClick={copy} aria-label="Copy link">
          {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
        </Button>
        <a
          href={`/m/${meeting.code}`}
          target="_blank"
          rel="noreferrer"
          aria-label="Open link"
          className={buttonVariants({ size: "icon-sm", variant: "ghost" })}
        >
          <ExternalLink className="size-3.5" />
        </a>
      </div>
    </div>
  );
}
