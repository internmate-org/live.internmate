export async function GET() {
  return Response.json({ ok: true, service: "live.internmate", ts: Date.now() });
}
