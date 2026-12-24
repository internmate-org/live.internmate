const bool = (v: string | undefined, fallback = false) =>
  v === undefined ? fallback : v === "true" || v === "1";

export const env = {
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  // No database URL: D1 is reached through the `DB` binding, not a connection string.

  livekitUrl: process.env.LIVEKIT_URL ?? "ws://localhost:7880",
  publicLivekitUrl:
    process.env.NEXT_PUBLIC_LIVEKIT_URL ??
    process.env.LIVEKIT_URL ??
    "ws://localhost:7880",
  livekitApiKey: process.env.LIVEKIT_API_KEY ?? "devkey",
  livekitApiSecret: process.env.LIVEKIT_API_SECRET ?? "secret",

  hlsViewerThreshold: Number(process.env.NEXT_PUBLIC_HLS_VIEWER_THRESHOLD ?? 200),
  bunnyRtmpUrl: process.env.BUNNY_STREAM_RTMP_URL ?? "",

  s3Endpoint: process.env.S3_ENDPOINT ?? "",
  s3Region: process.env.S3_REGION ?? "auto",
  s3Bucket: process.env.S3_BUCKET ?? "",
  s3AccessKey: process.env.S3_ACCESS_KEY ?? "",
  s3SecretKey: process.env.S3_SECRET_KEY ?? "",

  isProd: process.env.NODE_ENV === "production",
  recordingEnabled: bool(process.env.RECORDING_ENABLED, false),
};

/** ws://host:7880 -> http://host:7880 (LiveKit server SDK needs http) */
export function livekitHttpUrl() {
  return env.livekitUrl.replace(/^ws/, "http");
}
