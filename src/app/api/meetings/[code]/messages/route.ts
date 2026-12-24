import { and, asc, desc, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { db, messages, participants } from "@/lib/db";
import { newId } from "@/lib/ids";
import { getMeetingByCode } from "@/lib/meetings";

type Ctx = { params: Promise<{ code: string }> };

const PAGE = 500;

/** Highest unix-second timestamp in a page, never below the cursor we were given. */
function cursorOf(rows: { createdAt: Date }[], fallback: number) {
  let max = fallback;
  for (const r of rows) {
    const s = Math.floor(r.createdAt.getTime() / 1000);
    if (s > max) max = s;
  }
  return max;
}

export async function GET(req: Request, { params }: Ctx) {
  const { code } = await params;
  const meeting = await getMeetingByCode(code);
  if (!meeting) return Response.json({ error: "not_found" }, { status: 404 });

  // `since` is a unix-seconds cursor, the same unit the column stores. Every
  // viewer polls this endpoint, so without a cursor a 100-person webinar reads
  // 100 x 12 x 500 = 600k rows a minute and burns D1's 5M rows/day in minutes.
  // With it, a quiet room costs zero rows.
  const raw = new URL(req.url).searchParams.get("since");
  const since = raw === null ? Number.NaN : Number.parseInt(raw, 10);

  if (Number.isFinite(since)) {
    const rows = await db.query.messages.findMany({
      where: and(
        eq(messages.meetingId, meeting.id),
        gt(messages.createdAt, new Date(since * 1000)),
      ),
      orderBy: [asc(messages.createdAt)],
      limit: PAGE,
    });
    return Response.json({ messages: rows, cursor: cursorOf(rows, since) });
  }

  // First load: the newest PAGE messages, not the oldest. A late joiner wants
  // the recent conversation, and `asc` + limit would hand them the opening lines.
  const rows = await db.query.messages.findMany({
    where: eq(messages.meetingId, meeting.id),
    orderBy: [desc(messages.createdAt)],
    limit: PAGE,
  });
  rows.reverse();
  return Response.json({ messages: rows, cursor: cursorOf(rows, 0) });
}

const schema = z.object({
  // The client's own id, so the optimistic bubble and the stored row are the
  // same message. Without it every sender sees their own message twice: once
  // from the data channel, once from the poll under a server-generated id.
  id: z.string().min(8).max(64).optional(),
  identity: z.string().min(1).max(64),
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

  // Only someone who actually joined this meeting may post. Without this the
  // endpoint is an open write on a public URL.
  const member = await db.query.participants.findFirst({
    where: and(
      eq(participants.meetingId, meeting.id),
      eq(participants.identity, parsed.data.identity),
    ),
    columns: { id: true },
  });
  if (!member) return Response.json({ error: "not_a_participant" }, { status: 403 });

  const row = {
    id: parsed.data.id ?? newId(),
    meetingId: meeting.id,
    senderIdentity: parsed.data.identity,
    senderName: parsed.data.name,
    body: parsed.data.body,
    kind: parsed.data.kind,
  };

  // A retried POST (or a client reusing an id) must not 500 on the primary key.
  await db.insert(messages).values(row).onConflictDoNothing();
  return Response.json({ message: row }, { status: 201 });
}