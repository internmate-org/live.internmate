const KEY = "internmate:guestId";

export function getGuestId(): string {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    localStorage.setItem(KEY, id);
  }
  return id;
}

export function getDisplayName(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem("internmate:name") ?? "";
}

export function setDisplayName(name: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem("internmate:name", name);
}

export type JoinPayload = {
  token: string;
  url: string;
  identity: string;
  displayName: string;
  role: "host" | "cohost" | "panelist" | "viewer";
  meeting: {
    code: string;
    title: string;
    mode: "interactive" | "webinar";
    maxParticipants: number;
    recordingEnabled: boolean;
    hlsEnabled: boolean;
  };
};

const joinKey = (code: string) => `internmate:join:${code}`;

export function saveJoin(code: string, payload: JoinPayload) {
  sessionStorage.setItem(joinKey(code), JSON.stringify(payload));
}

export function readJoin(code: string): JoinPayload | null {
  const raw = sessionStorage.getItem(joinKey(code));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as JoinPayload;
  } catch {
    return null;
  }
}

export function clearJoin(code: string) {
  sessionStorage.removeItem(joinKey(code));
}
