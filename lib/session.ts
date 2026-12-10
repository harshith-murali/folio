import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/http";
import { requireEmailVerification } from "@/lib/env";

export type CurrentUser = { id: string; name: string; email: string; emailVerified: boolean };

/** Returns the signed-in, verified user, or null. Memoized per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return null;
  const { id, name, email, emailVerified } = session.user;
  if (!emailVerified && requireEmailVerification()) return null;
  return { id, name, email, emailVerified };
});

/** For pages: redirects to sign-in when not authenticated. */
export async function requirePageUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return user;
}

/** For API routes: throws 401 when not authenticated. */
export async function requireApiUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "Not signed in");
  return user;
}

/** Every user has one personal workspace, created lazily. */
export const getPersonalWorkspace = cache(async (userId: string) => {
  const existing = await db.workspace.findFirst({ where: { ownerId: userId, personal: true } });
  if (existing) return existing;
  return db.workspace.create({
    data: {
      name: "Personal",
      ownerId: userId,
      personal: true,
      members: { create: { userId, role: "OWNER" } },
    },
  });
});
