import { getMeetingByCode, getParticipant } from "@/lib/meetings";

type Ctx = { params: Promise<{ code: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { code } = await params;
  const meeting = await getMeetingByCode(code);
  if (!meeting) return Response.json({ error: "not_found" }, { status: 404 });

  const identity = new URL(req.url).searchParams.get("identity") ?? "";
  if (!identity) return Response.json({ error: "missing_identity" }, { status: 400 });

  const row = await getParticipant(meeting.id, identity);
  return Response.json({
    status: row?.status ?? "unknown",
    meetingStatus: meeting.status,
    locked: meeting.locked,
  });
}
