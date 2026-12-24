"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { MAX_ROOM_PARTICIPANTS, MIN_ROOM_PARTICIPANTS } from "@/lib/limits";

export function CreateMeetingForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [mode, setMode] = useState<"webinar" | "interactive">("webinar");
  const [maxParticipants, setMaxParticipants] = useState(MAX_ROOM_PARTICIPANTS);
  const [requireApproval, setRequireApproval] = useState(false);
  const [recordingEnabled, setRecordingEnabled] = useState(true);
  const [scheduledAt, setScheduledAt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description: description || undefined,
          mode,
          maxParticipants,
          requireApproval,
          recordingEnabled,
          scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError("Could not create the meeting. Check the fields and try again.");
        return;
      }
      router.push(`/m/${data.meeting.code}`);
    } catch {
      setError("Network error. Is the server running?");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-col gap-5 pt-5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="title">Meeting title</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Placement prep — DSA mock round"
              required
              minLength={3}
              maxLength={120}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="description">Description (optional)</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What will you cover? Who should join?"
              maxLength={2000}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label>Session type</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              <ModeCard
                active={mode === "webinar"}
                onClick={() => setMode("webinar")}
                title="Webinar"
                body="Host broadcasts. Audience watches, chats and raises hands. Up to 100 live."
              />
              <ModeCard
                active={mode === "interactive"}
                onClick={() => setMode("interactive")}
                title="Interactive"
                body="Everyone can speak and share. Best for interviews and small classes."
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="max">Max participants</Label>
              <Input
                id="max"
                type="number"
                min={MIN_ROOM_PARTICIPANTS}
                max={MAX_ROOM_PARTICIPANTS}
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(Number(e.target.value))}
              />
              <p className="text-[11px] text-muted">
                Capped at {MAX_ROOM_PARTICIPANTS} by the current LiveKit plan.
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="when">Schedule (optional)</Label>
              <Input
                id="when"
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface-2 p-4">
            <ToggleRow
              title="Waiting room"
              body="Approve each viewer before they enter."
              checked={requireApproval}
              onChange={setRequireApproval}
            />
            <div className="h-px bg-line" />
            <ToggleRow
              title="Allow recording"
              body="Show the record button in the room."
              checked={recordingEnabled}
              onChange={setRecordingEnabled}
            />
          </div>

          {error && (
            <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-red-600">
              {error}
            </p>
          )}

          <Button type="submit" size="lg" disabled={loading}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : null}
            {loading ? "Creating…" : "Create meeting"}
          </Button>
        </CardContent>
      </Card>
    </form>
  );
}

function ModeCard({
  active,
  onClick,
  title,
  body,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  body: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-xl border p-3 text-left transition",
        active
          ? "border-brand/60 bg-brand/10 ring-1 ring-brand/30"
          : "border-line bg-surface hover:bg-surface-2",
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{title}</span>
        <span
          className={cn(
            "size-3.5 rounded-full border",
            active ? "border-brand bg-brand" : "border-line",
          )}
        />
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-muted">{body}</p>
    </button>
  );
}

function ToggleRow({
  title,
  body,
  checked,
  onChange,
}: {
  title: string;
  body: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <div className="text-sm font-medium">{title}</div>
        <div className="text-[11px] text-muted">{body}</div>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
