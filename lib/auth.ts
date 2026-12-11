import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { haveIBeenPwned } from "better-auth/plugins";
import { db } from "@/lib/db";
import { resetPasswordEmail, sendMail, verificationEmail } from "@/lib/email";
import { appUrl, authSecret, requestOrigin, requireEmailVerification, trustedOrigins } from "@/lib/env";
import { storage } from "@/lib/storage";

const verify = requireEmailVerification();
if (!verify) {
  console.warn("[auth] No email provider configured (RESEND_API_KEY): email verification is not enforced.");
}

/**
 * Email + password authentication only. Social/OAuth providers can be added later through
 * `socialProviders` without schema changes (the Account table already supports them).
 */
export const auth = betterAuth({
  appName: "Folio",
  baseURL: appUrl(),
  secret: authSecret(),
  // Configured origins plus the one this request was served from (see requestOrigin).
  trustedOrigins: async (request) => {
    const own = requestOrigin(request);
    return own ? [...trustedOrigins(), own] : trustedOrigins();
  },
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: verify,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: !verify,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      await sendMail(resetPasswordEmail(user.email, url));
    },
  },
  emailVerification: {
    sendOnSignUp: verify,
    sendOnSignIn: verify,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      await sendMail(verificationEmail(user.email, url));
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    // No cookie cache: every request re-checks the session row, so password resets and
    // "sign out other devices" take effect immediately.
    cookieCache: { enabled: false },
  },
  user: {
    deleteUser: {
      enabled: true,
      // Remove the user's files from object storage; database rows cascade with the user.
      beforeDelete: async (user) => {
        const files = await db.attachment.findMany({ where: { ownerId: user.id }, select: { storageKey: true } });
        await Promise.allSettled(files.map((f) => storage().delete(f.storageKey)));
      },
    },
  },
  rateLimit: {
    enabled: process.env.NODE_ENV === "production" && process.env.DISABLE_RATE_LIMIT !== "1",
    // Stored in Postgres so limits hold across serverless instances.
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 60, max: 5 },
      "/request-password-reset": { window: 60, max: 5 },
      "/send-verification-email": { window: 60, max: 5 },
      "/change-password": { window: 60, max: 5 },
      "/delete-user": { window: 60, max: 5 },
    },
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production" && !appUrl()?.startsWith("http://"),
  },
  plugins: [
    // Rejects passwords found in known breaches (k-anonymity: only 5 hash characters leave the server).
    haveIBeenPwned({
      enabled: process.env.NODE_ENV === "production" && process.env.DISABLE_PWNED_CHECK !== "1",
      customPasswordCompromisedMessage: "This password has appeared in a data breach. Please choose a different one.",
    }),
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
