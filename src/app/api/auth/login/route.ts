// POST /api/auth/login { email }
// Looks up the user by email, issues a signed session cookie.
// No password — only seeded emails are valid.

import { z } from "zod";
import { prisma } from "@/server/lib/prisma";
import { signSession } from "@/server/lib/session";
import { setSessionCookie } from "@/server/services/authService";

const loginSchema = z.object({
  email: z.string().email(),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return Response.json({ error: "Invalid email" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email },
    });

    if (!user) {
      // Return 401 — not 404 — to avoid confirming which emails are registered
      return Response.json({ error: "Invalid email" }, { status: 401 });
    }

    const token = await signSession(user.id);
    await setSessionCookie(token);

    return Response.json({ name: user.name, role: user.role }, { status: 200 });
  } catch (error) {
    console.error("[login] unexpected error:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
