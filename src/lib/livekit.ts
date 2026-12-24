import {
  AccessToken,
  EgressClient,
  RoomServiceClient,
  TrackType,
} from "livekit-server-sdk";
import { env, livekitHttpUrl } from "@/lib/env";

export type Role = "host" | "cohost" | "panelist" | "viewer";

export function roomNameFor(meetingCode: string) {
  return `meeting-${meetingCode}`;
}

export function roomService() {
  return new RoomServiceClient(
    livekitHttpUrl(),
    env.livekitApiKey,
    env.livekitApiSecret,
  );
}

export function egressClient() {
  return new EgressClient(
    livekitHttpUrl(),
    env.livekitApiKey,
    env.livekitApiSecret,
  );
}

export async function createRoomToken(opts: {
  identity: string;
  name: string;
  meetingCode: string;
  role: Role;
  metadata?: Record<string, unknown>;
}) {
  const at = new AccessToken(env.livekitApiKey, env.livekitApiSecret, {
    identity: opts.identity,
    name: opts.name,
    ttl: "6h",
    metadata: JSON.stringify({ role: opts.role, ...opts.metadata }),
  });

  const canPublish = opts.role !== "viewer";

  at.addGrant({
    roomJoin: true,
    room: roomNameFor(opts.meetingCode),
    canPublish,
    canSubscribe: true,
    canPublishData: true,
    roomAdmin: opts.role === "host",
    roomCreate: opts.role === "host",
    roomRecord: opts.role === "host",
  });

  return at.toJwt();
}

export async function ensureRoom(meetingCode: string, maxParticipants: number) {
  const svc = roomService();
  const name = roomNameFor(meetingCode);
  try {
    await svc.createRoom({
      name,
      emptyTimeout: 300,
      departureTimeout: 20,
      maxParticipants,
    });
  } catch (err) {
    // createRoom rejects when the room already exists, which is the normal path
    // for every join after the first. Anything else is a real failure and must
    // not be swallowed: a token minted for a room that does not exist leaves the
    // viewer staring at a generic connection error.
    const message = err instanceof Error ? err.message : String(err);
    if (/already exists|already_exists|AlreadyExists/i.test(message)) return name;

    const rooms = await svc.listRooms([name]).catch(() => null);
    if (rooms && rooms.length > 0) return name;
    throw err;
  }
  return name;
}

export async function listRoomNames(): Promise<Set<string>> {
  const rooms = await roomService().listRooms();
  return new Set(rooms.map((r) => r.name));
}

export async function endRoom(meetingCode: string) {
  try {
    await roomService().deleteRoom(roomNameFor(meetingCode));
  } catch {
    // already gone
  }
}

export async function muteParticipant(
  meetingCode: string,
  identity: string,
  kind: "audio" | "video" = "audio",
) {
  const svc = roomService();
  const room = roomNameFor(meetingCode);
  const participant = await svc.getParticipant(room, identity);
  const tracks = participant.tracks ?? [];
  const target = tracks.find((t) =>
    kind === "audio" ? t.type === TrackType.AUDIO : t.type === TrackType.VIDEO,
  );
  if (!target) return false;
  await svc.mutePublishedTrack(room, identity, target.sid, true);
  return true;
}

export async function removeParticipant(meetingCode: string, identity: string) {
  await roomService().removeParticipant(roomNameFor(meetingCode), identity);
}

export async function setPublishPermission(
  meetingCode: string,
  identity: string,
  canPublish: boolean,
) {
  await roomService().updateParticipant(roomNameFor(meetingCode), identity, {
    permission: {
      canPublish,
      canSubscribe: true,
      canPublishData: true,
    },
  });
}

export async function listRoomParticipants(meetingCode: string) {
  try {
    return await roomService().listParticipants(roomNameFor(meetingCode));
  } catch {
    return [];
  }
}
