"use client";

import { createAuthClient } from "better-auth/react";

// No baseURL: better-auth defaults to the current origin, so the same build
// works on localhost, a preview tunnel and production without a rebuild.
export const authClient = createAuthClient();

export const { signIn, signUp, signOut, useSession } = authClient;
