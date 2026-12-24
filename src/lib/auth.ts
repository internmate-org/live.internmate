import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/lib/db";
import * as schema from "@/lib/db/schema";

/**
 * Better Auth needs the D1-backed drizzle instance, which only exists inside a
 * request. Build the instance lazily and cache it per isolate, then expose it
 * through a proxy so every existing `auth.api.getSession(...)` call site keeps
 * working unchanged.
 */

function createAuth() {
  return betterAuth({
    appName: "live.internmate",
    baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
    },
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID ?? "",
        clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        enabled: Boolean(process.env.GOOGLE_CLIENT_ID),
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
  });
}

type Auth = ReturnType<typeof createAuth>;

let cached: Auth | null = null;

function resolve(): Auth {
  if (!cached) cached = createAuth();
  return cached;
}

export const auth = new Proxy({} as Auth, {
  get(_target, prop, receiver) {
    return Reflect.get(resolve(), prop, receiver);
  },
  has(_target, prop) {
    return prop in resolve();
  },
});

export type Session = Auth["$Infer"]["Session"];
