import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Optimistic redirect for signed-out visitors. This only checks that a session cookie exists;
 * real authorization happens server-side in every page and route handler.
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const url = new URL("/sign-in", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/home",
    "/canvases",
    "/documents",
    "/favorites",
    "/shared",
    "/trash",
    "/search",
    "/settings",
    "/folders/:path*",
    "/canvas/:path*",
    "/doc/:path*",
  ],
};
