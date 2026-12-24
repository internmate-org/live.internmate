import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db, recordings } from "@/lib/db";
import { newId } from "@/lib/ids";
import { getMeetingByCode } from "@/lib/meetings";
import { egressClient, roomNameFor } from "@/lib/livekit";
import { EncodedFileOutput, EncodedFileType } from "livekit-server-sdk";

type Ctx = { params: Promise<{ code: string }> };

const schema = z.object({ action: z.enum(["start", "stop"]) });

export async function POST(req: Request, { params }: Ctx) {
  const { code } = await params;
  const meeting = await getMeetingByCode(code);
  if (!meeting) return Response.json({ error: "not_found" }, { status: 404 });

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.id !== meeting.hostId) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "invalid_input" }, { status: 400 });

  const svc = egressClient();

  if (parsed.data.action === "start") {
    const output = new EncodedFileOutput({
      filepath: `recordings/${code}-${Date.now()}.mp4`,
      fileType: EncodedFileType.MP4,
    });

    let info;
    try {
      info = await svc.startRoomCompositeEgress(roomNameFor(code), output, {
        layout: "grid",
      });
    } catch {
      // No egress worker reachable — tell the host instead of failing silently.
      return Response.json({ error: "egress_unavailable" }, { status: 503 });
    }

    await db.insert(recordings).values({
      id: newId(),
      meetingId: meeting.id,
      egressId: info.egressId,
      status: "starting",
    });

    return Response.json({ ok: true, egressId: info.egressId });
  }

  const active = await db.query.recordings.findFirst({
    where: and(eq(recordings.meetingId, meeting.id), eq(recordings.status, "active")),
  });
  const starting = active
    ? null
    : await db.query.recordings.findFirst({
        where: and(eq(recordings.meetingId, meeting.id), eq(recordings.status, "starting")),
      });

  const target = active ?? starting;
  if (target?.egressId) {
    await svc.stopEgress(target.egressId).catch(() => {});
    await db
      .update(recordings)
      .set({ status: "complete", endedAt: new Date() })
      .where(eq(recordings.id, target.id));
  }

  return Response.json({ ok: true });
}
