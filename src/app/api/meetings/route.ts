import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db, meetings } from "@/lib/db";
import { newId, newMeetingCode } from "@/lib/ids";
import { listMeetingsForHost, publicMeeting } from "@/lib/meetings";
import { MAX_ROOM_PARTICIPANTS, MIN_ROOM_PARTICIPANTS } from "@/lib/limits";

const createSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2000).optional(),
  mode: z.enum(["interactive", "webinar"]).default("webinar"),
  scheduledAt: z.string().datetime().optional(),
  maxParticipants: z
    .number()
    .int()
    .min(MIN_ROOM_PARTICIPANTS)
    .max(MAX_ROOM_PARTICIPANTS)
    .default(MAX_ROOM_PARTICIPANTS),
  requireApproval: z.boolean().default(false),
  recordingEnabled: z.boolean().default(false),
});

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return Response.json({ error: "unauthorized" }, { status: 401 });

  const rows = await listMeetingsForHost(session.user.id);
  return Response.json({ meetings: rows.map(publicMeeting) });
}

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return Response.json({ error: "unauthorized" }, { status: 401 });

  const parsed = createSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return Response.json(
      { error: "invalid_input", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const input = parsed.data;

  const id = newId();
  const code = newMeetingCode();

  await db.insert(meetings).values({
    id,
    code,
    title: input.title,
    description: input.description ?? null,
    hostId: session.user.id,
    mode: input.mode,
    status: "scheduled",
    scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
    maxParticipants: input.maxParticipants,
    requireApproval: input.requireApproval,
    recordingEnabled: input.recordingEnabled,
  });

  const created = await db.query.meetings.findFirst({
    where: eq(meetings.id, id),
  });

  return Response.json({ meeting: created ? publicMeeting(created) : null }, { status: 201 });
}
