// POST /api/auth/logout
// Clears the session cookie.

import { clearSessionCookie } from "@/server/services/authService";

export async function POST(): Promise<Response> {
  await clearSessionCookie();
  return Response.json({ ok: true }, { status: 200 });
}
