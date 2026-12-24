import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db, meetings } from "@/lib/db";
import { getMeetingByCode, publicMeeting } from "@/lib/meetings";
import { endRoom } from "@/lib/livekit";

type Ctx = { params: Promise<{ code: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { code } = await params;
  const meeting = await getMeetingByCode(code);
  if (!meeting) return Response.json({ error: "not_found" }, { status: 404 });

  const session = await auth.api.getSession({ headers: await headers() });
  const isHost = session?.user.id === meeting.hostId;

  return Response.json({
    meeting: publicMeeting(meeting),
    isHost,
  });
}

const patchSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  scheduledAt: z.string().datetime().nullable().optional(),
  requireApproval: z.boolean().optional(),
  recordingEnabled: z.boolean().optional(),
  status: z.enum(["scheduled", "live", "ended"]).optional(),
});

export async function PATCH(req: Request, { params }: Ctx) {
  const { code } = await params;
  const meeting = await getMeetingByCode(code);
  if (!meeting) return Response.json({ error: "not_found" }, { status: 404 });

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.id !== meeting.hostId) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const parsed = patchSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "invalid_input" }, { status: 400 });

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  const p = parsed.data;
  if (p.title !== undefined) patch.title = p.title;
  if (p.description !== undefined) patch.description = p.description;
  if (p.scheduledAt !== undefined)
    patch.scheduledAt = p.scheduledAt ? new Date(p.scheduledAt) : null;
  if (p.requireApproval !== undefined) patch.requireApproval = p.requireApproval;
  if (p.recordingEnabled !== undefined) patch.recordingEnabled = p.recordingEnabled;
  if (p.status !== undefined) {
    patch.status = p.status;
    if (p.status === "live") patch.startedAt = new Date();
    if (p.status === "ended") patch.endedAt = new Date();
  }

  await db.update(meetings).set(patch).where(eq(meetings.id, meeting.id));

  if (p.status === "ended") await endRoom(code);

  const updated = await getMeetingByCode(code);
  return Response.json({ meeting: updated ? publicMeeting(updated) : null });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { code } = await params;
  const meeting = await getMeetingByCode(code);
  if (!meeting) return Response.json({ error: "not_found" }, { status: 404 });

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.id !== meeting.hostId) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  await endRoom(code);
  await db.delete(meetings).where(eq(meetings.id, meeting.id));
  return Response.json({ ok: true });
}
