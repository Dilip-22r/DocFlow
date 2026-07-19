// GET /api/auth/me
// Returns the currently authenticated user, or 401 if not logged in.
// Role is re-fetched from DB — always current, never stale from cookie.

import { toHttpStatus } from "@/server/errors/domainErrors";
import { getUser } from "@/server/services/authService";

export async function GET(request: Request): Promise<Response> {
  try {
    const user = await getUser(request);
    return Response.json(
      { id: user.id, name: user.name, email: user.email, role: user.role },
      { status: 200 }
    );
  } catch (error) {
    const status = toHttpStatus(error);
    const message = error instanceof Error ? error.message : "Unauthorized";
    return Response.json({ error: message }, { status });
  }
}
