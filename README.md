# live.internmate

Live sessions for intern programs — mock interviews, cohort classes and placement webinars.
Hosts share one link; viewers join with a name and no account.

**Live at [live.internmate.org](https://live.internmate.org)**

[![CI](https://github.com/internmate-org/live.internmate/actions/workflows/ci.yml/badge.svg)](https://github.com/internmate-org/live.internmate/actions/workflows/ci.yml)

## What it does

- **Hosts** sign in, create a meeting, share one link.
- **Viewers** open the link, type a name, and they are in — no account.
- Two room modes:
  - **Webinar** — host and panelists publish, the audience watches, chats and raises a hand.
  - **Interactive** — everyone can publish. Best for interviews and small classes.
- Host controls: mute all, lock the room, admit from a waiting room, promote a viewer to
  speaker, remove someone, end for everyone.
- Chat, Q&A and raise-hand run over LiveKit data channels and are persisted to D1.

## Architecture

```
browser ──HTTPS──▶ Cloudflare edge ──▶ Worker (Next.js) ──▶ D1 (SQLite)
                                             │
                                             └──WSS──▶ LiveKit Cloud (media)
```

The app is a Cloudflare Worker built with `@opennextjs/cloudflare`. Media never touches
Cloudflare — WebRTC needs UDP, which a Worker cannot carry, so LiveKit Cloud is the SFU.

| Layer | Choice |
| --- | --- |
| App | Next.js 16 (App Router), React 19, TypeScript, Tailwind 4 |
| Runtime | Cloudflare Workers via `@opennextjs/cloudflare` |
| Data | D1 (SQLite) via Drizzle ORM |
| Auth | Better Auth — email + password |
| Media | LiveKit Cloud, `@livekit/components-react` |

## Capacity

**100 concurrent participants per room**, which is the ceiling of the LiveKit **Build**
(free) plan. The limit lives in one constant, `MAX_ROOM_PARTICIPANTS` in
`src/lib/limits.ts`; the API validator, the create-meeting form and the landing copy all
read from it.

Raising it means upgrading LiveKit (Ship = 1,000 concurrent) and bumping that constant.
See [`deploy/README.md`](deploy/README.md#capacity-ceiling).

## Local development

```bash
npm install
npm run dev          # http://localhost:3000
```

`next.config.ts` calls `initOpenNextCloudflareForDev()`, so `getCloudflareContext()` and a
**local D1** work under `next dev`. Local data lives in `.wrangler/state` and is not the
production database.

Secrets for local dev go in `.dev.vars` (gitignored):

```
BETTER_AUTH_SECRET=...
BETTER_AUTH_URL=http://localhost:3000
LIVEKIT_URL=wss://<project>.livekit.cloud
NEXT_PUBLIC_LIVEKIT_URL=wss://<project>.livekit.cloud
LIVEKIT_API_KEY=...
LIVEKIT_API_SECRET=...
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
```

To run the real Worker runtime locally instead:

```bash
npm run cf:dev       # opennextjs-cloudflare build && wrangler dev --port 8787
```

## Google sign-in

Hosts can sign in with Google as well as email/password. The button only appears when both
credentials are set, so the app works without them.

1. Google Cloud Console → **APIs & Services → Credentials → Create credentials → OAuth client ID**
   (Web application).
2. Authorized JavaScript origins:
   - `https://live.internmate.org`
   - `http://localhost:3000` (local dev)
3. Authorized redirect URIs:
   - `https://live.internmate.org/api/auth/callback/google`
   - `http://localhost:3000/api/auth/callback/google` (local dev)
4. Set the credentials:

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

The OAuth consent screen must be published, or the signing-in account added as a test user,
or Google will refuse the sign-in.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Next dev server with local D1 |
| `npm run build` | Next production build |
| `npm run typecheck` | `next typegen` + `tsc --noEmit` for the app and the backup Worker |
| `npm run lint` | ESLint |
| `npm run cf:build` | OpenNext build → `.open-next/worker.js` |
| `npm run cf:dev` | Build and run the Worker on `:8787` |
| `npm run cf:deploy` | `wrangler deploy` |
| `npm run db:generate` | Generate SQL from the Drizzle schema |
| `npm run db:apply:local` | Apply a generated file to local D1 |
| `npm run db:apply:remote` | Apply a generated file to production D1 |
| `npm run db:studio` | Drizzle Studio |

`drizzle-kit push` does **not** work against D1 — generate SQL, then apply it with wrangler.

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Landing page |
| `/login` | Host sign in / sign up |
| `/dashboard` | Host's meetings |
| `/dashboard/new` | Create a meeting |
| `/m/[code]` | Pre-join (name, camera check, waiting room) |
| `/room/[code]` | The live room |
| `/api/meetings/...` | Create, join, admin, chat, recording |
| `/api/livekit/webhook` | LiveKit events (room finished, egress ended) |

## Deploy

See [`deploy/README.md`](deploy/README.md).

## Backups

D1 is dumped to R2 once a day by a separate cron Worker.
See [`backup/README.md`](backup/README.md).

## Project layout

```
src/
  app/            routes (landing, login, dashboard, m/[code], room/[code], api)
  components/     ui primitives, room UI, meeting UI, auth UI
  lib/            db schema, auth, livekit helpers, meetings, guest session
backup/           D1 → R2 backup Worker
deploy/           Cloudflare deploy script, plus reference configs for a self-hosted VPS
drizzle/          generated SQL migrations
PLAN.md           architecture, capacity and cost model, roadmap
```