// Auth service — session verification and user/role requirements.
// Every route handler that needs authentication calls getUser() first.
// Role is ALWAYS re-fetched from the database — never trusted from the cookie.

import { cookies } from "next/headers";
import type { Role } from "@prisma/client";
import { Forbidden, Unauthorized } from "@/server/errors/domainErrors";
import { prisma } from "@/server/lib/prisma";
import { COOKIE_OPTIONS, verifySession } from "@/server/lib/session";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

/**
 * Reads the session cookie, verifies its signature, then performs a fresh
 * database lookup for the user and their current role.
 *
 * Throws Unauthorized if:
 *  - cookie is missing
 *  - cookie signature is invalid (tampered)
 *  - userId in cookie no longer exists in the database
 */
export async function getUser(request: Request): Promise<SessionUser> {
  // Read cookie from the incoming request headers directly
  // (works in both Route Handlers and Server Components)
  const cookieHeader = request.headers.get("cookie") ?? "";
  const token = parseCookie(cookieHeader, COOKIE_OPTIONS.name);

  if (!token) throw new Unauthorized();

  const userId = await verifySession(token);
  if (!userId) throw new Unauthorized("Invalid or expired session");

  // Fresh DB lookup every request — role is never cached or trusted from cookie
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new Unauthorized("User no longer exists");

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

/**
 * Require that the authenticated user has one of the specified roles.
 * Throws Forbidden if the role doesn't match.
 */
export function requireRole(user: SessionUser, ...roles: Role[]): void {
  if (!roles.includes(user.role)) {
    throw new Forbidden(`Role ${user.role} is not allowed to perform this action`);
  }
}

/**
 * Sets the session cookie on the response using Next.js cookies() API.
 * Must be called inside a Route Handler or Server Function.
 */
export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_OPTIONS.name, token, {
    httpOnly: COOKIE_OPTIONS.httpOnly,
    secure: COOKIE_OPTIONS.secure,
    sameSite: COOKIE_OPTIONS.sameSite,
    path: COOKIE_OPTIONS.path,
    maxAge: COOKIE_OPTIONS.maxAge,
  });
}

/**
 * Clears the session cookie.
 */
export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_OPTIONS.name, "", { maxAge: 0, path: "/" });
}

// Minimal cookie parser — avoids importing a full cookie library
function parseCookie(header: string, name: string): string | undefined {
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key.trim() === name) return rest.join("=").trim();
  }
  return undefined;
}
