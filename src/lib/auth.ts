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
  const googleClientId = process.env.GOOGLE_CLIENT_ID;
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const googleEnabled = Boolean(googleClientId && googleClientSecret);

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
    // Only register the provider when both halves of the credential exist.
    // Registering it with an empty clientId sends the browser to Google with a
    // broken client, where it fails with an opaque error instead of here.
    socialProviders: googleEnabled
      ? {
          google: {
            clientId: googleClientId!,
            clientSecret: googleClientSecret!,
          },
        }
      : {},
    // A host who signed up with a password and later clicks "Continue with
    // Google" on the same address should land in the same account rather than
    // hit "account not linked". Google is trusted because it verifies email;
    // Better Auth still requires the local row's email to be verified before
    // it will link, which is the safe default.
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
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