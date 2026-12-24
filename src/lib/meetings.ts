import { and, desc, eq } from "drizzle-orm";
import { db, meetings, participants } from "@/lib/db";
import type { Meeting } from "@/lib/db/schema";
import { listRoomNames, roomNameFor } from "@/lib/livekit";

/** How long a just-started meeting is exempt from stale-room reconciliation. */
const RECONCILE_GRACE_MS = 60_000;

export async function getMeetingByCode(code: string): Promise<Meeting | null> {
  const row = await db.query.meetings.findFirst({
    where: eq(meetings.code, code),
  });
  return row ?? null;
}

export async function getMeetingById(id: string): Promise<Meeting | null> {
  const row = await db.query.meetings.findFirst({ where: eq(meetings.id, id) });
  return row ?? null;
}

/**
 * A meeting row says "live" until something tells it otherwise. The LiveKit
 * webhook covers the normal case, but a room deleted out of band, an expired
 * room, or a server restart leaves the row stranded — and the dashboard then
 * advertises a room nobody can join. Ask LiveKit what actually exists and close
 * the rest.
 */
export async function reconcileLiveMeetings() {
  const rows = await db.query.meetings.findMany({
    where: eq(meetings.status, "live"),
  });
  if (rows.length === 0) return;

  let live: Set<string>;
  try {
    live = await listRoomNames();
  } catch {
    // LiveKit unreachable — leave the rows alone rather than guess.
    return;
  }

  // LiveKit's listRooms lags a few seconds behind createRoom, so a meeting that
  // started moments ago can be missing from the list while its room is very
  // much alive. Without this window, loading the dashboard right after joining
  // would mark a perfectly healthy meeting as ended.
  const cutoff = Date.now() - RECONCILE_GRACE_MS;

  const stale = rows.filter(
    (row) =>
      !live.has(roomNameFor(row.code)) &&
      (!row.startedAt || row.startedAt.getTime() < cutoff),
  );
  for (const row of stale) {
    await db
      .update(meetings)
      .set({ status: "ended", endedAt: new Date() })
      .where(eq(meetings.id, row.id));
  }
}

export async function listMeetingsForHost(hostId: string) {
  return db.query.meetings.findMany({
    where: eq(meetings.hostId, hostId),
    orderBy: [desc(meetings.createdAt)],
  });
}

export async function getParticipant(meetingId: string, identity: string) {
  return db.query.participants.findFirst({
    where: and(
      eq(participants.meetingId, meetingId),
      eq(participants.identity, identity),
    ),
  });
}

export function publicMeeting(m: Meeting) {
  return {
    id: m.id,
    code: m.code,
    title: m.title,
    description: m.description,
    mode: m.mode,
    status: m.status,
    scheduledAt: m.scheduledAt,
    startedAt: m.startedAt,
    endedAt: m.endedAt,
    maxParticipants: m.maxParticipants,
    requireApproval: m.requireApproval,
    locked: m.locked,
    recordingEnabled: m.recordingEnabled,
    hlsEnabled: m.hlsEnabled,
  };
}
