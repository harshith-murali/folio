import { createHmac } from "node:crypto";

/**
 * Environment resolution with zero-config support for Vercel + the Supabase integration.
 *
 * The Vercel Supabase integration injects POSTGRES_URL (pooled, Supavisor), POSTGRES_URL_NON_POOLING
 * (direct), POSTGRES_PRISMA_URL and SUPABASE_JWT_SECRET; Vercel itself injects VERCEL_URL and
 * VERCEL_PROJECT_PRODUCTION_URL. Explicit DATABASE_URL / BETTER_AUTH_* always win.
 */

/** node-postgres defaults `sslmode=require` to full certificate verification; managed poolers
 * (Supabase, Neon…) expect libpq semantics (encrypted, not CA-pinned), and `pgbouncer=true` is a
 * Prisma-only flag that Postgres rejects. */
export function normalizePgUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.searchParams.delete("pgbouncer");
    u.searchParams.delete("supa");
    const mode = u.searchParams.get("sslmode");
    if (mode && mode !== "disable" && mode !== "verify-full" && !u.searchParams.has("uselibpqcompat")) {
      u.searchParams.set("uselibpqcompat", "true");
    }
    return u.toString();
  } catch {
    return raw;
  }
}

/** Runtime connection (pooled when available). */
export function databaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL;
  return raw ? normalizePgUrl(raw) : undefined;
}

/** Public origin of the app. */
export function appUrl(): string | undefined {
  const explicit = process.env.BETTER_AUTH_URL || process.env.APP_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return undefined;
}

/** Origins allowed to call the auth API (production domain + this deployment's URL). */
/**
 * The origin the request was actually served from. Trusting it is a same-origin check: a browser
 * always sends the real host, so a page on another site can't make its requests look like ours.
 * This keeps sign-in working when the project's domain changes, before the next deploy.
 */
export function requestOrigin(request?: Request): string | undefined {
  if (!request) return undefined;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (host) {
    const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || new URL(request.url).protocol.replace(":", "");
    return `${proto}://${host.split(",")[0].trim()}`;
  }
  try {
    return new URL(request.url).origin;
  } catch {
    return undefined;
  }
}

export function trustedOrigins(): string[] {
  const out = new Set<string>();
  const add = (v?: string) => v && out.add(v.startsWith("http") ? v.replace(/\/$/, "") : `https://${v}`);
  add(appUrl());
  add(process.env.VERCEL_URL);
  add(process.env.VERCEL_BRANCH_URL);
  add(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  for (const o of (process.env.TRUSTED_ORIGINS ?? "").split(",")) add(o.trim() || undefined);
  return [...out];
}

/**
 * Auth signing secret. Prefer BETTER_AUTH_SECRET; otherwise derive a stable secret from a
 * server-only secret the Supabase integration already provides, so a fresh deployment is secure
 * without anyone pasting keys. Rotating the source secret signs everyone out.
 */
export function authSecret(): string | undefined {
  if (process.env.BETTER_AUTH_SECRET) return process.env.BETTER_AUTH_SECRET;
  const seed = process.env.SUPABASE_JWT_SECRET || process.env.POSTGRES_PASSWORD;
  if (!seed) return undefined;
  return createHmac("sha256", seed).update("folio/better-auth/v1").digest("base64url");
}

export function emailProviderConfigured() {
  return !!process.env.RESEND_API_KEY || !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD);
}

/**
 * Email verification is enforced whenever emails can actually be delivered (or captured locally).
 * A production deployment without an email provider would otherwise lock every new user out, so
 * there it is relaxed and a warning is logged until RESEND_API_KEY is configured.
 */
export function requireEmailVerification() {
  if (process.env.REQUIRE_EMAIL_VERIFICATION === "1") return true;
  if (process.env.REQUIRE_EMAIL_VERIFICATION === "0") return false;
  if (emailProviderConfigured()) return true;
  return process.env.NODE_ENV !== "production" || process.env.DEV_MAILBOX === "1";
}
