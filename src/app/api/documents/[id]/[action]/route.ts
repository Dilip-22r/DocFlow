// POST /api/documents/[id]/[action] — transition a document's state
// actions: submit, approve, reject, publish, archive, reopen

import { toHttpStatus } from "@/server/errors/domainErrors";
import { getUser } from "@/server/services/authService";
import { transitionDocument } from "@/server/services/documentService";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; action: string }> }
): Promise<Response> {
  try {
    const user = await getUser(request);
    const { id, action } = await params;
    const body = await request.json();

    const doc = await transitionDocument(user, id, action, {
      expectedVersion: body.expectedVersion,
      comment: body.comment,
    });

    return Response.json(doc, { status: 200 });
  } catch (error) {
    const status = toHttpStatus(error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}
