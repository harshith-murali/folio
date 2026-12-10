import { randomBytes } from "node:crypto";

/** 256 bits from the OS CSPRNG, base64url encoded (43 chars). */
export function generateShareToken() {
  return randomBytes(32).toString("base64url");
}

export const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
