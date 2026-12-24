import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db, participants } from "@/lib/db";
import { getMeetingByCode } from "@/lib/meetings";
import { listRoomParticipants } from "@/lib/livekit";

type Ctx = { params: Promise<{ code: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { code } = await params;
  const meeting = await getMeetingByCode(code);
  if (!meeting) return Response.json({ error: "not_found" }, { status: 404 });

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.id !== meeting.hostId) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const [rows, live] = await Promise.all([
    db.query.participants.findMany({
      where: eq(participants.meetingId, meeting.id),
    }),
    listRoomParticipants(code),
  ]);

  const liveMap = new Map(live.map((p) => [p.identity, p]));

  return Response.json({
    participants: rows.map((r) => {
      const l = liveMap.get(r.identity);
      return {
        id: r.id,
        identity: r.identity,
        displayName: r.displayName,
        role: r.role,
        status: r.status,
        joinedAt: r.joinedAt,
        leftAt: r.leftAt,
        online: Boolean(l),
        micEnabled: l?.tracks?.some((t) => t.type === 0 && !t.muted) ?? false,
        camEnabled: l?.tracks?.some((t) => t.type === 1 && !t.muted) ?? false,
      };
    }),
    waiting: rows
      .filter((r) => r.status === "waiting")
      .map((r) => ({ identity: r.identity, displayName: r.displayName })),
  });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { code } = await params;
  const meeting = await getMeetingByCode(code);
  if (!meeting) return Response.json({ error: "not_found" }, { status: 404 });

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.id !== meeting.hostId) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const identity = new URL(req.url).searchParams.get("identity");
  if (!identity) return Response.json({ error: "missing_identity" }, { status: 400 });

  await db
    .update(participants)
    .set({ status: "removed", leftAt: new Date() })
    .where(
      and(eq(participants.meetingId, meeting.id), eq(participants.identity, identity)),
    );

  return Response.json({ ok: true });
}
