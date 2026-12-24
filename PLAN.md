# live.internmate — Architecture & Capacity Plan

> Status: planning only. No code written yet.
> Date: 2026-12-23

---

## 0. Current state of the folder

`C:\Users\Savir\OneDrive\Desktop\live.internmate` contains only leftovers from an earlier
Cloudflare Workers attempt:

- `node_modules/`, `.wrangler/`
- `dev.out.log`, `dev.err.log` — wrangler dev started, then the build failed
  (`Could not resolve "@cloudflare/unenv-preset/node/process"`, missing `modules-watch-stub.js`)

There is **no source code, no package.json, no config**. So this is effectively greenfield.
Recommendation: delete `node_modules`, `.wrangler`, and the logs before starting, and re-init cleanly.

---

## 1. The one decision that decides everything: media architecture

A "Google Meet" is 90% a **media routing** problem and 10% UI. Three options:

| Model | How it works | Max people | Server cost | Verdict |
|---|---|---|---|---|
| **P2P mesh** | every browser sends to every other browser | **2–4** | $0 | only for 1:1 |
| **SFU** (Selective Forwarding Unit) | each person uploads **once**; server forwards streams to others | **~150 per node**, 500–1,000 multi-node | 1 VPS or per-minute billing | **the 2026 default** |
| **MCU** | server decodes + mixes into one stream | high, but huge CPU | very expensive | avoid |

Everything below assumes **SFU**. LiveKit, mediasoup, Janus, Jitsi, Cloudflare Realtime are all SFUs.

---

## 2. How many people can we actually support?

These are real, published numbers, not guesses.

### 2.1 Per-room capacity

| Setup | Concurrent participants in one room | Source / assumption |
|---|---|---|
| P2P mesh | 2–4 | browser upload bandwidth |
| 1 SFU node, 4 vCPU / 8 GB | ~25–40 @ 720p | ~0.1 vCPU per 720p subscriber |
| 1 SFU node, 8 vCPU / 16 GB | ~60–80 @ 720p | linear scaling |
| 1 SFU node, 16 vCPU (c2-standard-16) | **150 two-way 720p** at 85% CPU | LiveKit official benchmark 2026 |
| Multi-node + cascading + region | **500–1,000** | LiveKit/mediasoup cascading |
| Webinar mode (1 publisher → N viewers) | **3,000 viewers per node** | LiveKit benchmark, 92% CPU |
| HLS/RTMP fan-out | 10,000+ viewers | YouTube-style, seconds of latency |
| Google Meet scale (100k livestream) | 100k+ | Google's own global infra + YouTube |

**Important:** Google Meet's "100 participants" is a **product limit**, not a technical one.
Meet's 100k livestream is YouTube infrastructure, not Meet's SFU.

### 2.2 Practical limits that bite before the server does

- **Browser rendering**: above ~25–30 video tiles, laptops drop frames. Real apps show 9–16 tiles
  and paginate/spotlight the rest.
- **Upload bandwidth**: 720p ≈ 1.2–1.5 Mbps up per person. 100 people = 150 Mbps ingress to the SFU.
- **Download bandwidth**: with simulcast + adaptive layers, a viewer pulls ~2–6 Mbps regardless of
  room size (they only get the visible tiles at the resolution they can handle).
- **TURN relay**: ~10–20% of corporate/mobile users cannot connect P2P and need TURN. Budget for it.

### 2.3 What that means for internmate

| Product scenario | People | What you need |
|---|---|---|
| Mock interview (1:1) | 2 | nothing special, even P2P works |
| Mentor office hours | 5–10 | 1 small SFU node / free tier |
| Cohort class | 25–50 | 1 node (4–8 vCPU) |
| All-hands / bootcamp lecture | 100–200 | 16-core node or webinar mode |
| Placement-drive webinar | 500–2,000 | webinar mode + HLS |
| Recorded course playback | unlimited | object storage + CDN |

**Recommended launch target: 50 participants per room, 20 concurrent rooms (≈200 concurrent users).**
That is one 8 vCPU node, or comfortably inside a managed free/entry tier.

---

## 3. Tech stack — three viable options

### Option A — LiveKit + Next.js + Postgres  ⭐ recommended

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind, shadcn/ui | fastest to build a Meet-like UI |
| Media | **LiveKit** (Cloud first → self-host later, same SDK) | open source, best docs, simulcast, E2EE, recording, data channels |
| API | Next.js route handlers (or Hono on Node) | one deployable |
| DB | Postgres (Neon) + Drizzle ORM | relational fits rooms/sessions/attendance |
| Auth | Better Auth (self-hosted) or Clerk | JWT minting for LiveKit tokens |
| Realtime app data | LiveKit **data channels** (chat, reactions, raise hand) | no extra socket server |
| Whiteboard | tldraw + Yjs over LiveKit data channel | no extra server |
| Recording | LiveKit **Egress** → R2/S3 → HLS | built in |
| Captions/AI notes | Deepgram or Whisper + LLM summary | post-meeting value |
| Deploy | Vercel (app) + LiveKit Cloud (media) + Neon (DB) + R2 (files) | zero ops |

**Why:** you can ship a working Meet clone in weeks, and if the bill grows you move LiveKit to your
own VPS **without changing a line of frontend code**. That escape hatch is the main reason to pick it.

### Option B — Cloudflare-native

| Layer | Choice |
|---|---|
| Compute | Workers + Hono |
| Room state / presence | Durable Objects |
| DB | D1 (SQLite) |
| Files | R2 |
| Media | **RealtimeKit** (managed) or raw **Realtime SFU** (you build signaling) |

**Pros:** one vendor, edge latency, cheap egress, you already have wrangler installed.
**Cons:** RealtimeKit is less customizable than LiveKit; raw SFU means writing your own room/signaling
logic; D1 has limits; Durable Object costs add up with many rooms.
**Good if** the team is already Cloudflare-committed and wants zero servers.

### Option C — Self-hosted LiveKit on a VPS (Hetzner/DO)

Cheapest at scale (~$35–80/mo for 150-person capacity), full control, but you own: TURN, TLS,
scaling, recording workers, upgrades, monitoring.

**Use this from day one only if** you have someone comfortable with Docker + Linux ops.

### Recommendation

**Start with Option A (LiveKit Cloud + Next.js + Neon).** Move media to Option C when you cross
~200k participant-minutes/month. Option B only if Cloudflare is a hard requirement.

---

## 4. Reference architecture

```
                        ┌──────────────────────────────┐
   Browser (React)      │  Next.js app (Vercel)        │
   ┌──────────────┐     │  • auth / sessions           │
   │  Meet UI     │────▶│  • room CRUD, scheduling     │
   │  (grid, chat)│     │  • mint LiveKit JWT          │
   └──────┬───────┘     │  • webhooks (room ended)     │
          │             └───────┬──────────┬───────────┘
          │ WSS (media+data)    │          │
          ▼                     ▼          ▼
   ┌──────────────┐      ┌──────────┐  ┌──────────────┐
   │ LiveKit SFU  │      │ Postgres │  │ R2 / S3      │
   │ • simulcast  │      │ users    │  │ recordings   │
   │ • TURN       │      │ rooms    │  │ whiteboards  │
   │ • E2EE       │      │ sessions │  │ avatars      │
   └──────┬───────┘      │ attendance│ └──────────────┘
          │              └──────────┘
          ▼
   ┌──────────────┐      ┌──────────────┐
   │ Egress       │─────▶│ Queue        │──▶ transcription,
   │ (recording)  │      │ (BullMQ/     │    AI summary,
   └──────────────┘      │  QStash)     │    email invites
                         └──────────────┘
```

**Request flow for joining a meeting**

1. User hits `/r/:roomId` → Next.js checks auth + room membership.
2. Server calls LiveKit `createRoom` (idempotent) and mints a **JWT** with
   `roomJoin`, `canPublish`, `canSubscribe`, `roomAdmin` grants.
3. Browser connects to `wss://<project>.livekit.cloud` with that token.
4. Media flows browser ⇄ SFU. Chat/reactions/raise-hand go over the **data channel**.
5. On room end, LiveKit webhook → Next.js → write attendance + trigger Egress upload.

**Key security rules**

- Never expose the LiveKit API secret to the browser. Tokens are minted server-side only.
- Room tokens are short-lived (≤ 6 h) and scoped to one room.
- Host/moderation actions are server-verified, not client-trusted.
- Recordings are private by default; signed URLs only.

---

## 5. Cost model (real numbers, Dec 2026)

### 5.1 Per 1,000 participant-minutes

| Provider | Price | Notes |
|---|---|---|
| **LiveKit Cloud** | **$0.50** | $0.0005/min; plan fee $50–500/mo |
| Cloudflare raw SFU | ~$0.90–1.50 | $0.05/GB egress, 1 TB free |
| **Cloudflare RealtimeKit** | **$2.00** | $0.002/min, 10k free |
| Agora (HD) | $3.99 | 10k free |
| Daily | $4.00 | 10k free |
| 100ms | $4.00 | |
| Self-hosted LiveKit | ~$0.10–0.30 | VPS + bandwidth, at scale |

### 5.2 Scenario: 50 concurrent users, 2 h/day, 22 days = **132,000 participant-min/mo**

| Option | Monthly |
|---|---|
| LiveKit Cloud | ~$66 + $50 plan ≈ **$116** |
| Cloudflare RealtimeKit | **$264** |
| Agora / Daily / 100ms | **$527–528** |
| Self-hosted (8 vCPU Hetzner + 20 TB) | **~$35** + ops |

### 5.3 Scenario: 10× growth = **1.32M participant-min/mo**

| Option | Monthly |
|---|---|
| LiveKit Cloud | ~$660 + plan |
| RealtimeKit | $2,640 |
| Self-hosted (2–3 nodes) | ~$150–250 |

### 5.4 Recording storage

1 h of 720p recording ≈ 0.5–1.5 GB.
R2: $0.015/GB/mo, **zero egress** → 1,000 hours ≈ 1 TB ≈ **$15/mo**.
(S3 would add $0.09/GB every time someone watches it — avoid.)

---

## 6. What we need to actually run this

**Must have**
- [ ] Domain + TLS (e.g. `live.internmate.com`)
- [ ] LiveKit project (Cloud) or 1 VPS with Docker
- [ ] **TURN** (LiveKit ships one; Cloudflare TURN as backup) — without it ~15% of users fail to connect
- [ ] Postgres + migrations
- [ ] Object storage (R2) for recordings/whiteboards
- [ ] Auth + server-side JWT minting
- [ ] Email (Resend) for invites/reminders
- [ ] Sentry + basic metrics (room count, join failures, packet loss)

**Should have**
- [ ] Calendar integration (Google Calendar / ICS)
- [ ] Rate limiting + abuse prevention (public links get scanned)
- [ ] Recording consent + retention policy (DPDP/GDPR if Indian/EU users)
- [ ] Load test script (k6 + headless Chrome bots) before any launch

**Nice to have**
- [ ] SIP dial-in
- [ ] RTMP push to YouTube/LinkedIn
- [ ] Mobile apps (React Native + LiveKit SDK)
- [ ] E2EE
- [ ] AI notes / action items

---

## 7. Feature scope for "sophisticated like Meet"

**v1 — must ship**
join by link · pre-join lobby (camera/mic test) · grid + speaker view · screen share ·
chat · reactions · raise hand · mute all · host controls (mute/kick/lock) · waiting room ·
device switching · reconnect handling · network stats

**v2 — differentiation**
recording + share link · live captions · breakout rooms · polls/Q&A · whiteboard ·
attendance report · scheduling + recurring rooms · background blur / noise suppression

**v3 — scale**
webinar mode (1 → 1,000) · RTMP livestream · AI summary + action items · SIP dial-in ·
mobile apps · E2EE

---

## 8. Phased roadmap

| Phase | Duration | Deliverable | Exit criteria |
|---|---|---|---|
| **0. Spike** | 3–5 days | LiveKit Cloud + Next.js, 1:1 and 10-person room, screen share, chat | two browsers talk, <300 ms glass-to-glass |
| **1. Core meeting** | 2–3 weeks | auth, room lifecycle, lobby, host controls, waiting room | 25-person room stable for 1 h |
| **2. Product** | 3–4 weeks | scheduling, cohorts, attendance, recording, captions | recording auto-uploads to R2 |
| **3. Scale** | 3–4 weeks | breakout, whiteboard, polls, webinar mode | 200-person webinar, 500 viewers |
| **4. Ops** | ongoing | self-host migration, load tests, monitoring, cost tuning | cost/participant-minute < $0.001 |

---

## 9. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Corporate firewalls block UDP | users can't join | TURN over TCP/TLS 443, test on Jio/Airtel/college Wi-Fi |
| Bandwidth bill explodes | cost | simulcast + subscribe only visible tiles + cap resolution |
| Browser can't render 50 tiles | bad UX | pagination, spotlight, disable video for large rooms |
| Vendor lock-in | pricing power | LiveKit is open source — self-host escape hatch |
| Recording privacy | legal | consent banner, retention policy, private buckets |
| OneDrive folder + node_modules | slow builds, file locks | move project out of OneDrive (recommended) |

> **Note:** the project currently lives inside OneDrive. `node_modules` + OneDrive sync is a known
> source of file-lock and slow-install problems. Recommend moving to `C:\dev\live.internmate`.

---

## 10. Open questions (need answers before Phase 0)

1. **Session types** — 1:1 interviews only, cohort classes, or also large webinars?
2. **Max room size at launch** — 10 / 50 / 200 / 1,000?
3. **Managed vs self-hosted** — LiveKit Cloud (fast) vs own VPS (cheap)?
4. **Cloud preference** — Vercel+Neon, Cloudflare-only, or plain VPS?
5. **v1 must-haves** — recording? whiteboard? captions? attendance?
6. **Timeline + team size** — solo? 2 weeks or 2 months?
7. **Integration** — does this plug into an existing internmate app (shared auth/cohorts)?
8. **Compliance** — India DPDP? recordings retention? E2EE required?


---

# REVISION 2 — locked decisions (2026-12-23)

Answers received:

- **Scope:** all session types, up to **1,000+ webinar viewers**
- **Media:** **self-hosted LiveKit on a VPS**
- **v1:** schedule a meeting → share link → audience receives host video/audio → host sees participants → host admin controls
- **Team:** solo, build fast, proper architecture, no issues

This changes the design from "meeting app" to **"webinar-first platform"**. That is actually
*simpler* and *cheaper* than a full Meet clone, because the audience is subscribe-only.

---

## R2.1 Two room modes (the core idea)

| Mode | Who publishes | Who subscribes | Use case | Transport |
|---|---|---|---|---|
| **Interactive** | everyone (cap 25–50) | everyone | interviews, small classes | WebRTC (SFU) |
| **Webinar** | host + panelists only | audience (up to 1,000+) | bootcamp lectures, placement drives | WebRTC ≤200, **HLS >200** |

The host is **always** on WebRTC. Only the audience transport changes with size.
Both modes use the same room, same token API, same UI shell — one flag: `room.mode`.

---

## R2.2 Why 1,000 viewers cannot be pure WebRTC on one VPS

| Viewers | Download at 2 Mbps each | Fits a 1 Gbps port? |
|---|---|---|
| 50 | 100 Mbps | yes |
| 200 | 400 Mbps | yes |
| 500 | 1 Gbps | borderline |
| 1,000 | **2 Gbps** | **no** |
| 5,000 | 10 Gbps | no |

So the rule is:

- **≤ 200 viewers → WebRTC** (latency ~200 ms, interactive, raise hand, chat)
- **> 200 viewers → HLS** via LiveKit **Egress → RTMP → Bunny Stream** (latency 5–15 s, scales to 100k)

LiveKit Egress can do both **from the same room at the same time**, so the first 200 people get
low-latency WebRTC and everyone else gets HLS. No separate product.

---

## R2.3 Bandwidth + cost math for a 1,000-viewer webinar

- 720p HLS ≈ 1.5 Mbps
- 1,000 viewers × 1.5 Mbps = **1.5 Gbps at the CDN edge**, but only **1.5 Mbps from your VPS**
- Data per hour: 1,000 × 1.5 Mbps × 3600 / 8 = **675 GB/hour**
- 2-hour webinar = **1,350 GB**

| Delivery | Cost per 2 h webinar (1,000 viewers) |
|---|---|
| Bunny Stream (Volume, $0.005/GB) | **~$6.75** |
| Bunny Stream (Standard, $0.01/GB) | ~$13.50 |
| Cloudflare Stream ($5 / 1,000 min) | ~$600 ❌ |
| Self-hosted nginx + 1 Gbps port | impossible (needs 1.5 Gbps) |

**Verdict: Bunny Stream for HLS.** Cheap, has Mumbai/Chennai PoPs, supports RTMP ingest.

---

## R2.4 Self-hosted LiveKit sizing

| Tier | Spec | Interactive participants | WebRTC viewers | ~Cost/mo |
|---|---|---|---|---|
| Small | 4 vCPU / 8 GB / 1 Gbps | 25–40 | ~80 | $25–40 |
| **Medium (start here)** | **8 vCPU / 16 GB / 1 Gbps** | **60–80** | **~200** | **$50–90** |
| Large | 16 vCPU / 32 GB / 1 Gbps | 150 | ~400 | $100–180 |

**The limit is egress bandwidth, not CPU.** 200 viewers × 2 Mbps = 400 Mbps — a 1 Gbps port is
the real ceiling. Above that, HLS.

**Region matters.** If users are in India, do not deploy in Germany — 150 ms+ RTT hurts.
Pick: DigitalOcean Bangalore, Vultr Mumbai, E2E Networks (India), or AWS ap-south-1.

**Egress (recording) needs its own 4 CPU / 4 GB per concurrent job.** On a Medium box, run
max 1–2 concurrent recordings, or move Egress to a second VPS.

---

## R2.5 Final stack (locked)

| Layer | Choice |
|---|---|
| App | Next.js 15 (App Router), React 19, TypeScript, Tailwind, shadcn/ui |
| Media | **LiveKit self-hosted** (Docker: livekit-server + redis + egress + caddy) |
| Client SDK | `@livekit/components-react` + `livekit-client` |
| DB | Postgres + Drizzle ORM (same VPS for v1, Neon later) |
| Auth | Better Auth — email OTP + Google |
| Chat / Q&A / raise hand | LiveKit **data channels** (WebRTC viewers) + SSE fallback (HLS viewers) |
| Recording | LiveKit Egress → R2 (MP4/HLS) |
| Large webinars | Egress → RTMP → **Bunny Stream** |
| Deploy | 1 VPS, Docker Compose, Caddy for TLS |
| Monitoring | Sentry + LiveKit built-in metrics + Uptime Kuma |

---

## R2.6 v1 feature list (exactly what was asked)

**Host**
- [ ] Create/schedule a meeting (title, time, mode, max viewers)
- [ ] Copy join link
- [ ] Publish camera + mic + screen
- [ ] See participants (grid/list)
- [ ] Admin: mute all, mute one, turn off camera, remove, lock room, promote to speaker, end meeting
- [ ] Start/stop recording

**Viewer**
- [ ] Join via link (no account needed, name only)
- [ ] Receive host video + audio
- [ ] Chat + Q&A + raise hand
- [ ] Auto-fallback to HLS when room is large

**System**
- [ ] Waiting room (optional per meeting)
- [ ] Attendance log (join/leave timestamps)
- [ ] Reconnect handling
- [ ] Mobile-responsive UI

---

## R2.7 Build order (fast, no rework)

| Step | What | Est. |
|---|---|---|
| 1 | Repo scaffold: Next.js + TS + Tailwind + shadcn + Drizzle + Better Auth | 0.5 d |
| 2 | DB schema + migrations (users, meetings, participants, messages, recordings) | 0.5 d |
| 3 | LiveKit token API + room create/end + webhooks | 0.5 d |
| 4 | Host room UI (publish, grid, controls) | 2 d |
| 5 | Viewer room UI (subscribe, chat, raise hand, HLS fallback) | 2 d |
| 6 | Scheduling + join links + waiting room | 1 d |
| 7 | Docker Compose (LiveKit + Redis + Egress + Caddy + Postgres) | 1 d |
| 8 | VPS deploy + TLS + TURN verification | 1 d |
| 9 | Recording → R2 + attendance export | 1 d |
| 10 | Load test (k6 + headless bots) + hardening | 1 d |

**≈ 10 working days** for a solid v1.

---

## R2.8 Prerequisites you must provide

1. **VPS** — 8 vCPU / 16 GB / 1 Gbps, India region, Ubuntu 24.04, public IPv4
2. **Domain** — e.g. `live.internmate.com` (A record → VPS IP)
3. **Bunny Stream account** (only needed when you cross ~200 viewers)
4. **R2 bucket** (recordings) — or use the VPS disk for v1
5. **Google OAuth client** (optional, for host login)

Until the VPS exists, development runs against a **local LiveKit server** (Docker) or the
**LiveKit Cloud free tier** — same SDK, zero code changes when you switch.
