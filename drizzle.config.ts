import { defineConfig } from "drizzle-kit";

/**
 * Used only to *generate* SQL from the schema. D1 has no connection string, so
 * there are no dbCredentials here — apply the generated files with:
 *
 *   npm run db:apply:remote -- drizzle/0000_<name>.sql
 *   npm run db:apply:local  -- drizzle/0000_<name>.sql
 *
 * `drizzle-kit push` does not work against D1.
 */
export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "sqlite",
});
