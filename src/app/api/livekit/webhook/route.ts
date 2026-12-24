import { and, eq } from "drizzle-orm";
import { EgressStatus, WebhookReceiver } from "livekit-server-sdk";
import { db, meetings, participants, recordings } from "@/lib/db";
import { env } from "@/lib/env";

const receiver = new WebhookReceiver(env.livekitApiKey, env.livekitApiSecret);

export async function POST(req: Request) {
  const body = await req.text();
  const authHeader = req.headers.get("Authorization") ?? undefined;

  let event;
  try {
    event = await receiver.receive(body, authHeader);
  } catch {
    return Response.json({ error: "invalid_signature" }, { status: 401 });
  }

  const roomName = event.room?.name ?? "";
  const code = roomName.startsWith("meeting-") ? roomName.slice("meeting-".length) : "";

  if (code) {
    const meeting = await db.query.meetings.findFirst({
      where: eq(meetings.code, code),
    });

    if (meeting) {
      if (event.event === "room_finished") {
        await db
          .update(meetings)
          .set({ status: "ended", endedAt: new Date() })
          .where(eq(meetings.id, meeting.id));
      }

      if (event.event === "participant_left" && event.participant) {
        // Scope by meeting: a guest who joined two meetings with the same
        // browser keeps one identity, and an unscoped update would mark them
        // gone from both.
        await db
          .update(participants)
          .set({ status: "left", leftAt: new Date() })
          .where(
            and(
              eq(participants.meetingId, meeting.id),
              eq(participants.identity, event.participant.identity),
            ),
          );
      }
    }
  }

  if (event.event === "egress_ended" && event.egressInfo) {
    const info = event.egressInfo;
    await db
      .update(recordings)
      .set({
        status: info.status === EgressStatus.EGRESS_COMPLETE ? "complete" : "failed",
        url: info.fileResults?.[0]?.location ?? null,
        endedAt: new Date(),
      })
      .where(eq(recordings.egressId, info.egressId));
  }

  return Response.json({ ok: true });
}
