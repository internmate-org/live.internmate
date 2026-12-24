/**
 * D1 backup Worker for live.internmate.
 *
 * Runs on a Cloudflare cron trigger, reads the production D1 database through
 * its binding, renders a restorable SQL dump, gzips it and writes it to R2.
 *
 * Deliberately a separate Worker from the app:
 *   - no API token, so nothing to rotate and no IP allowlist to trip over
 *   - a bad app deploy cannot take the backup schedule down with it
 *   - the D1 and R2 bindings are the only credentials involved
 *
 * Restore:
 *   npx wrangler r2 object get internmate-backups/d1/internmate-<stamp>.sql.gz --file=backup.sql.gz
 *   (gunzip it, then)
 *   npx wrangler d1 execute internmate --remote --file=backup.sql
 */

interface Env {
  DB: D1Database;
  BACKUPS: R2Bucket;
  /** Shared secret for the manual trigger. Set with `wrangler secret put`. */
  BACKUP_TRIGGER_KEY: string;
}

/** Dependency order — parents before children. */
const TABLES = [
  "user",
  "session",
  "account",
  "verification",
  "meetings",
  "participants",
  "messages",
  "recordings",
] as const;

const PAGE_SIZE = 500;
/** How many daily dumps to retain. */
const KEEP = 30;
const PREFIX = "d1/";

function sqlValue(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
  if (typeof value === "boolean") return value ? "1" : "0";
  if (value instanceof ArrayBuffer) {
    const hex = [...new Uint8Array(value)].map((b) => b.toString(16).padStart(2, "0")).join("");
    return `X'${hex}'`;
  }
  if (ArrayBuffer.isView(value)) {
    const hex = [...new Uint8Array(value.buffer, value.byteOffset, value.byteLength)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return `X'${hex}'`;
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

async function dump(env: Env): Promise<{ sql: string; counts: Record<string, number> }> {
  const lines: string[] = [];
  const counts: Record<string, number> = {};
  const startedAt = new Date().toISOString();

  lines.push("-- live.internmate — D1 backup");
  lines.push(`-- generated: ${startedAt}`);
  lines.push("-- restore: npx wrangler d1 execute internmate --remote --file=<this file>");
  lines.push("PRAGMA foreign_keys=OFF;");
  lines.push("");

  for (const table of TABLES) {
    let offset = 0;
    let total = 0;

    for (;;) {
      // Table names come from the allowlist above, never from input.
      const { results } = await env.DB.prepare(
        `SELECT * FROM ${table} LIMIT ? OFFSET ?`,
      )
        .bind(PAGE_SIZE, offset)
        .all<Record<string, unknown>>();

      const rows = results ?? [];
      if (rows.length === 0) break;

      for (const row of rows) {
        const columns = Object.keys(row);
        lines.push(
          `INSERT OR REPLACE INTO ${table} (${columns.join(", ")}) VALUES (${columns
            .map((c) => sqlValue(row[c]))
            .join(", ")});`,
        );
      }

      total += rows.length;
      offset += rows.length;
      if (rows.length < PAGE_SIZE) break;
    }

    counts[table] = total;
    lines.push(`-- ${table}: ${total} row(s)`);
  }

  lines.push("");
  return { sql: lines.join("\n"), counts };
}

async function gzip(text: string): Promise<ArrayBuffer> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return await new Response(stream).arrayBuffer();
}

async function prune(env: Env): Promise<string[]> {
  const listed = await env.BACKUPS.list({ prefix: PREFIX, limit: 1000 });
  // Keys embed an ISO timestamp, so lexicographic order is chronological.
  const keys = listed.objects.map((o) => o.key).sort();
  const excess = keys.slice(0, Math.max(0, keys.length - KEEP));
  if (excess.length > 0) await env.BACKUPS.delete(excess);
  return excess;
}

async function run(env: Env) {
  const { sql, counts } = await dump(env);
  const body = await gzip(sql);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const key = `${PREFIX}internmate-${stamp}.sql.gz`;

  await env.BACKUPS.put(key, body, {
    httpMetadata: { contentType: "application/gzip" },
    customMetadata: {
      rows: String(Object.values(counts).reduce((a, b) => a + b, 0)),
      tables: String(TABLES.length),
    },
  });

  const pruned = await prune(env);

  return { key, bytes: body.byteLength, counts, pruned };
}

const worker = {
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      run(env).catch((err) => {
        console.error("backup failed", err);
        throw err;
      }),
    );
  },

  async fetch(req: Request, env: Env) {
    const url = new URL(req.url);

    if (url.pathname === "/health") {
      return Response.json({ ok: true, service: "internmate-backup" });
    }

    const provided = req.headers.get("x-backup-key") ?? "";
    if (!env.BACKUP_TRIGGER_KEY || provided !== env.BACKUP_TRIGGER_KEY) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    if (url.pathname === "/list") {
      const listed = await env.BACKUPS.list({ prefix: PREFIX, limit: 1000 });
      return Response.json({
        count: listed.objects.length,
        objects: listed.objects
          .map((o) => ({ key: o.key, size: o.size, uploaded: o.uploaded?.toISOString() }))
          .sort((a, b) => (a.key < b.key ? 1 : -1)),
      });
    }

    if (url.pathname === "/run" && req.method === "POST") {
      return Response.json(await run(env));
    }

    return Response.json({ error: "not_found" }, { status: 404 });
  },
};

export default worker;
