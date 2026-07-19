// GET /api/documents/[id]/audit — fetch chronological audit log for a document

import { toHttpStatus } from "@/server/errors/domainErrors";
import { getUser } from "@/server/services/authService";
import { getAuditLog } from "@/server/services/documentService";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const user = await getUser(request);
    const { id } = await params;
    
    const logs = await getAuditLog(user, id);
    
    return Response.json(logs, { status: 200 });
  } catch (error) {
    const status = toHttpStatus(error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}
