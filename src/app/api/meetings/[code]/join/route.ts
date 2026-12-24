import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db, meetings, participants } from "@/lib/db";
import { newId, newIdentity } from "@/lib/ids";
import { getMeetingByCode, getParticipant } from "@/lib/meetings";
import { createRoomToken, ensureRoom, listRoomParticipants } from "@/lib/livekit";
import { env } from "@/lib/env";

type Ctx = { params: Promise<{ code: string }> };

const joinSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  guestId: z.string().trim().min(6).max(40).optional(),
  asGuest: z.boolean().optional(),
});

export async function POST(req: Request, { params }: Ctx) {
  const { code } = await params;
  const meeting = await getMeetingByCode(code);
  if (!meeting) return Response.json({ error: "not_found" }, { status: 404 });
  if (meeting.status === "ended") {
    return Response.json({ error: "meeting_ended" }, { status: 410 });
  }

  const body = joinSchema.safeParse(await req.json().catch(() => ({})));
  const input = body.success ? body.data : {};

  const session = await auth.api.getSession({ headers: await headers() });
  const isHost = !input.asGuest && session?.user.id === meeting.hostId;

  if (meeting.locked && !isHost) {
    return Response.json({ error: "meeting_locked" }, { status: 403 });
  }

  const displayName =
    (isHost ? session?.user.name : input.name)?.trim() ||
    (isHost ? "Host" : "Guest");

  const identity = isHost
    ? `host-${session!.user.id}`
    : `guest-${input.guestId ?? newIdentity()}`;

  // In an interactive meeting everyone is a speaker; in a webinar the audience
  // is subscribe-only until the host promotes them.
  const role = isHost ? "host" : meeting.mode === "interactive" ? "panelist" : "viewer";

  // Waiting room
  if (meeting.requireApproval && !isHost) {
    const existing = await getParticipant(meeting.id, identity);
    if (!existing || existing.status === "left" || existing.status === "removed") {
      await db.insert(participants).values({
        id: newId(),
        meetingId: meeting.id,
        userId: null,
        identity,
        displayName,
        role: "viewer",
        status: "waiting",
      });
    }
    const row = await getParticipant(meeting.id, identity);
    if (row?.status !== "admitted") {
      return Response.json({ status: "waiting", identity, displayName });
    }
  }

  await ensureRoom(code, meeting.maxParticipants);

  // LiveKit enforces maxParticipants at the SFU, but a rejected connection is
  // indistinguishable from a dropped one on the client. Check first so the
  // 101st person gets a clear "room is full" instead of a dead token and a
  // "You were disconnected" dialog. The host is exempt: locking the host out of
  // their own room would leave nobody able to end it.
  if (!isHost) {
    const live = await listRoomParticipants(code);
    const alreadyIn = live.some((p) => p.identity === identity);
    if (!alreadyIn && live.length >= meeting.maxParticipants) {
      return Response.json(
        { error: "room_full", capacity: meeting.maxParticipants },
        { status: 409 },
      );
    }
  }

  if (meeting.status === "scheduled") {
    await db
      .update(meetings)
      .set({ status: "live", startedAt: new Date() })
      .where(eq(meetings.id, meeting.id));
  }

  const existing = await getParticipant(meeting.id, identity);
  if (existing) {
    await db
      .update(participants)
      .set({ status: "admitted", leftAt: null, displayName })
      .where(eq(participants.id, existing.id));
  } else {
    await db.insert(participants).values({
      id: newId(),
      meetingId: meeting.id,
      userId: isHost ? session!.user.id : null,
      identity,
      displayName,
      role,
      status: "admitted",
    });
  }

  const token = await createRoomToken({
    identity,
    name: displayName,
    meetingCode: code,
    role,
  });

  return Response.json({
    status: "admitted",
    token,
    url: env.publicLivekitUrl,
    identity,
    displayName,
    role,
    meeting: {
      code: meeting.code,
      title: meeting.title,
      mode: meeting.mode,
      maxParticipants: meeting.maxParticipants,
      recordingEnabled: meeting.recordingEnabled,
      hlsEnabled: meeting.hlsEnabled,
    },
  });
}
