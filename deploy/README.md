# Deploy — live.internmate

## Where it actually runs

```
browser ──HTTPS──▶ Cloudflare edge ──▶ Worker "internmate-live" ──▶ D1 (SQLite)
                                              │
                                              └──WSS──▶ LiveKit Cloud (media)
```

| Piece | What it is |
| --- | --- |
| **App** | Cloudflare Worker `internmate-live` (Next.js 16 via `@opennextjs/cloudflare`) |
| **Database** | D1 `internmate` — `e80244fe-14be-4315-ad82-aa26b99e4565`, region APAC |
| **Hostname** | `live.internmate.org` (Workers custom domain) + `internmate-live.internmate.workers.dev` |
| **Media** | LiveKit Cloud project `live-internmate-u5ud2q47` |
| **Account** | `099a2e5072e9f958346ffeeb4ebf094b` (Mandapallidevasainandini@gmail.com) |
| **Zone** | `internmate.org` — `384b466a6104917d13717c0ce5f0a375` |

> The apex `internmate.org` is a **different** Worker called `internmate`. Do not
> deploy over it. This project only owns `live.internmate.org`.

### Why media is not on Cloudflare

It can be — Cloudflare Realtime SFU is $0.05/GB with the first 1,000 GB free,
and RealtimeKit is $0.002/participant-minute with 10,000 free. But both are a
rewrite of the room layer: LiveKit's `@livekit/components-react`, data channels
and RoomService have no drop-in equivalent. LiveKit Cloud stays until there is a
reason to move it.

The app host, by contrast, moved cleanly — it was always just tokens, sessions
and SQLite.

## Deploy

```powershell
$env:CLOUDFLARE_API_TOKEN = "..."
powershell -ExecutionPolicy Bypass -File deploy\cf-deploy.ps1
```

The token needs, on account `099a2e5072e9f958346ffeeb4ebf094b`:

- **Workers Scripts:Edit**
- **D1:Edit**
- **Zone:Read** (to bind the custom domain)

What the script does:

1. Sets `NEXT_PUBLIC_*` — these are **inlined at build time**, so they must be in
   the environment when building. Setting them only in `wrangler.jsonc` is not
   enough.
2. `npx opennextjs-cloudflare build` → `.open-next/worker.js`
3. `npx wrangler deploy`
4. Hits `/api/health`

### Secrets

Runtime secrets live in the Worker, not in the repo:

```powershell
npx wrangler secret put BETTER_AUTH_SECRET
npx wrangler secret put LIVEKIT_API_KEY
npx wrangler secret put LIVEKIT_API_SECRET
```

Non-secret values are `vars` in `wrangler.jsonc`.

## Local development

```powershell
npm run dev
```

`next.config.ts` calls `initOpenNextCloudflareForDev()`, so `getCloudflareContext()`
and a **local D1** work under `next dev`. Local data lives in `.wrangler/state` —
it is not the production database.

Secrets for local dev go in `.dev.vars` (gitignored):

```
BETTER_AUTH_SECRET=...
BETTER_AUTH_URL=http://localhost:3000
LIVEKIT_API_KEY=...
LIVEKIT_API_SECRET=...
```

To run the real Worker runtime locally instead:

```powershell
npx opennextjs-cloudflare build
npx wrangler dev --port 8787
```

## Database

Schema lives in `src/lib/db/schema.ts`. D1 is SQLite, so the schema is unchanged
from the old libSQL setup.

```powershell
# 1. generate SQL from the schema
npx drizzle-kit generate

# 2. apply to production D1
npx wrangler d1 execute internmate --remote --file=drizzle\0000_<name>.sql

# 3. apply to local D1
npx wrangler d1 execute internmate --local --file=drizzle\0000_<name>.sql
```

`drizzle-kit push` does **not** work against D1 — generate the SQL and apply it
with wrangler.

### D1 constraints to remember

- 100 bound parameters per query (SQLite allows 999)
- No interactive transactions — use `batch()`
- 10 GB per database

## Backups

D1 is dumped to R2 daily by a separate Worker, `internmate-backup`:

```
cron 0 2 * * *  ──▶  internmate-backup  ──▶  R2 internmate-backups/d1/internmate-<stamp>.sql.gz
```

It uses D1 and R2 **bindings**, not an API token, so it is unaffected by the IP lock on
the deploy token. Retention is 30 dumps. Deploy and restore steps are in
[`backup/README.md`](../backup/README.md).

## Capacity ceiling

The LiveKit project is on the **Build** (free) plan: **100 concurrent
participants**, hard-capped, shared across every free project on the account.
Bandwidth is 50 GB/month, which runs out before minutes do.

The cap lives in one place — `MAX_ROOM_PARTICIPANTS` in `src/lib/limits.ts`. The
API validator, the create-meeting form and the landing copy all read from it.

To raise it: upgrade LiveKit to Ship (1,000 concurrent), set
`MAX_ROOM_PARTICIPANTS = 1000`, update the two hardcoded strings in
`src/app/page.tsx` and the webinar `ModeCard` body in
`src/components/meeting/create-meeting-form.tsx`, then redeploy.

## Decommissioned: vps03

The app used to run on `vps03.nxtgensec.org` — an OrbStack container on a Mac,
behind a Cloudflare Tunnel, supervised by pm2. It has been **fully removed**:

- pm2 processes `internmate` and `tunnel` deleted
- `/opt/internmate` removed (810 MB reclaimed)
- Cloudflare Tunnel `internmate` (`9d95671d-…`) deleted
- `live.internmate.org` CNAME to the tunnel removed

A snapshot of its SQLite database is in `backups/vps03-internmate-*.db` at the
repo root. `/opt/node` was left in place — it is a general Node install, not part
of this deployment.

There is no rollback path to that box any more. To go back to a self-hosted
setup you would redeploy from scratch using `deploy/docker-compose.yml` and
`deploy/bootstrap.sh`, which still describe the full stack (Caddy, LiveKit,
Redis, Egress, app) for a machine with a public IPv4.

### Why vps03 could never host media

It has no public IPv4 (only `192.168.215.6` on a Docker bridge), its egress is a
home ISP at ~75 Mbps up, and Cloudflare Tunnel carries HTTP/WebSocket only — not
the UDP that WebRTC needs. 1,000 viewers at 720p would need ~1,500 Mbps. The box
tops out around 30–50 viewers, which is why media was always on LiveKit.
