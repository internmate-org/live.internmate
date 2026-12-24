import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { TrackType } from "livekit-server-sdk";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db, meetings, participants } from "@/lib/db";
import { getMeetingByCode } from "@/lib/meetings";
import {
  endRoom,
  listRoomParticipants,
  muteParticipant,
  removeParticipant,
  setPublishPermission,
} from "@/lib/livekit";

type Ctx = { params: Promise<{ code: string }> };

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("mute"),
    identity: z.string().min(1),
    kind: z.enum(["audio", "video"]).default("audio"),
  }),
  z.object({ action: z.literal("muteAll") }),
  z.object({ action: z.literal("remove"), identity: z.string().min(1) }),
  z.object({ action: z.literal("promote"), identity: z.string().min(1) }),
  z.object({ action: z.literal("demote"), identity: z.string().min(1) }),
  z.object({ action: z.literal("lock") }),
  z.object({ action: z.literal("unlock") }),
  z.object({ action: z.literal("end") }),
  z.object({ action: z.literal("admit"), identity: z.string().min(1) }),
  z.object({ action: z.literal("deny"), identity: z.string().min(1) }),
]);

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
  const input = parsed.data;

  switch (input.action) {
    case "mute":
      await muteParticipant(code, input.identity, input.kind);
      break;

    case "muteAll": {
      const live = await listRoomParticipants(code);
      // Only participants actually publishing audio need a call. In a webinar
      // that is the panel, not the 99-person audience — otherwise this fans out
      // 100 no-op requests at the LiveKit API.
      const targets = live.filter(
        (p) =>
          p.identity !== `host-${session.user.id}` &&
          (p.tracks ?? []).some((t) => t.type === TrackType.AUDIO),
      );
      // Run in small batches so a full panel does not arrive as one burst.
      for (let i = 0; i < targets.length; i += 10) {
        await Promise.all(
          targets
            .slice(i, i + 10)
            .map((p) => muteParticipant(code, p.identity, "audio").catch(() => false)),
        );
      }
      break;
    }

    case "remove":
      await removeParticipant(code, input.identity).catch(() => {});
      await db
        .update(participants)
        .set({ status: "removed", leftAt: new Date() })
        .where(
          and(eq(participants.meetingId, meeting.id), eq(participants.identity, input.identity)),
        );
      break;

    case "promote":
      await setPublishPermission(code, input.identity, true);
      await db
        .update(participants)
        .set({ role: "panelist" })
        .where(
          and(eq(participants.meetingId, meeting.id), eq(participants.identity, input.identity)),
        );
      break;

    case "demote":
      await setPublishPermission(code, input.identity, false);
      await db
        .update(participants)
        .set({ role: "viewer" })
        .where(
          and(eq(participants.meetingId, meeting.id), eq(participants.identity, input.identity)),
        );
      break;

    case "lock":
      await db.update(meetings).set({ locked: true }).where(eq(meetings.id, meeting.id));
      break;

    case "unlock":
      await db.update(meetings).set({ locked: false }).where(eq(meetings.id, meeting.id));
      break;

    case "end":
      // Mark it ended first: deleting the room disconnects everyone, and their
      // clients immediately ask whether the session ended or just dropped.
      await db
        .update(meetings)
        .set({ status: "ended", endedAt: new Date() })
        .where(eq(meetings.id, meeting.id));
      await endRoom(code);
      break;

    case "admit":
      await db
        .update(participants)
        .set({ status: "admitted" })
        .where(
          and(eq(participants.meetingId, meeting.id), eq(participants.identity, input.identity)),
        );
      break;

    case "deny":
      await db
        .update(participants)
        .set({ status: "removed" })
        .where(
          and(eq(participants.meetingId, meeting.id), eq(participants.identity, input.identity)),
        );
      break;
  }

  return Response.json({ ok: true });
}
