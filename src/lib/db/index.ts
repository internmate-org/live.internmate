import { drizzle } from "drizzle-orm/d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import * as schema from "./schema";

/**
 * On Cloudflare Workers the D1 binding only exists inside a request, so the
 * client cannot be built at module scope. We expose a lazy proxy instead: the
 * first property access (inside a request) resolves the binding and caches the
 * drizzle instance. D1 bindings are stable for the lifetime of an isolate, so
 * caching across requests is safe.
 *
 * The exported shape is identical to the old libSQL client, which is why none
 * of the `import { db } from "@/lib/db"` call sites had to change.
 */

type DrizzleD1 = ReturnType<typeof drizzle<typeof schema>>;
type D1Binding = Parameters<typeof drizzle>[0];

let cached: DrizzleD1 | null = null;

function resolve(): DrizzleD1 {
  if (cached) return cached;

  const { env } = getCloudflareContext();
  const binding = (env as { DB?: D1Binding }).DB;

  if (!binding) {
    throw new Error(
      "D1 binding 'DB' is missing. Check the d1_databases entry in wrangler.jsonc.",
    );
  }

  cached = drizzle(binding, { schema });
  return cached;
}

export const db = new Proxy({} as DrizzleD1, {
  get(_target, prop, receiver) {
    return Reflect.get(resolve(), prop, receiver);
  },
  has(_target, prop) {
    return prop in resolve();
  },
});

export * from "./schema";
