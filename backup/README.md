# D1 backups

A standalone Cloudflare Worker (`internmate-backup`) dumps the production D1 database to
R2 once a day.

```
cron 0 2 * * *  ──▶  internmate-backup  ──▶  D1 binding (read)
                              └──────────▶  R2 internmate-backups/d1/internmate-<stamp>.sql.gz
```

## Why a separate Worker

- **No API token.** It reads D1 and writes R2 through bindings, so there is no credential
  to rotate and no IP allowlist to trip over. The token used to deploy the app is
  IP-locked to a single address, which is exactly why it cannot be used from CI.
- **Independent failure domain.** A broken app deploy cannot take the schedule down.
- **Free.** A few KB a day, well inside R2's free tier.

## What a dump contains

Every table in `src/lib/db/schema.ts`, as `INSERT OR REPLACE` statements — a file you can
feed straight back into `wrangler d1 execute`. Blobs are written as hex literals and
strings are quote-escaped. Tables are read in pages of 500 rows, so the dump is not
bounded by D1's response size.

Retention is **30 dumps**; older objects are pruned on each run.

## Manual run

```bash
curl -X POST https://internmate-backup.internmate.workers.dev/run \
  -H "x-backup-key: $BACKUP_TRIGGER_KEY"
```

```bash
# list what is stored
curl https://internmate-backup.internmate.workers.dev/list \
  -H "x-backup-key: $BACKUP_TRIGGER_KEY"
```

The key is a Worker secret. To rotate it:

```bash
npx wrangler secret put BACKUP_TRIGGER_KEY -c wrangler.backup.jsonc
```

## Restore

```bash
# 1. download (--remote is required; without it wrangler reads local state)
npx wrangler r2 object get internmate-backups/d1/internmate-<stamp>.sql.gz \
  --file=backup.sql.gz --remote

# 2. decompress
gunzip backup.sql.gz

# 3. apply
npx wrangler d1 execute internmate --remote --file=backup.sql
```

Restoring into an empty database needs the schema first:

```bash
npx wrangler d1 execute internmate --remote --file=drizzle/0000_<name>.sql
```

## Deploy

```bash
npx wrangler deploy -c wrangler.backup.jsonc
```

## Verified

A dump taken on 2026-12-24 was restored into a scratch D1 database and matched production
exactly: 1 user, 1 meeting, 2 participants, 3 messages, 1 session.