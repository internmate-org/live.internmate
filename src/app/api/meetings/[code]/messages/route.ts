import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, messages } from "@/lib/db";
import { newId } from "@/lib/ids";
import { getMeetingByCode } from "@/lib/meetings";

type Ctx = { params: Promise<{ code: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { code } = await params;
  const meeting = await getMeetingByCode(code);
  if (!meeting) return Response.json({ error: "not_found" }, { status: 404 });

  const rows = await db.query.messages.findMany({
    where: eq(messages.meetingId, meeting.id),
    orderBy: [asc(messages.createdAt)],
    limit: 500,
  });

  return Response.json({ messages: rows });
}

const schema = z.object({
  identity: z.string().min(1),
  name: z.string().min(1).max(60),
  body: z.string().min(1).max(2000),
  kind: z.enum(["chat", "question"]).default("chat"),
});

export async function POST(req: Request, { params }: Ctx) {
  const { code } = await params;
  const meeting = await getMeetingByCode(code);
  if (!meeting) return Response.json({ error: "not_found" }, { status: 404 });

  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "invalid_input" }, { status: 400 });

  const row = {
    id: newId(),
    meetingId: meeting.id,
    senderIdentity: parsed.data.identity,
    senderName: parsed.data.name,
    body: parsed.data.body,
    kind: parsed.data.kind,
  };

  await db.insert(messages).values(row);
  return Response.json({ message: row }, { status: 201 });
}
