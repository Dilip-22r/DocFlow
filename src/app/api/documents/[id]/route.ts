// GET /api/documents/[id] — get a single document
// PATCH /api/documents/[id] — edit a draft/rejected document

import { toHttpStatus } from "@/server/errors/domainErrors";
import { getUser } from "@/server/services/authService";
import { editDocument, getDocument } from "@/server/services/documentService";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const user = await getUser(request);
    const { id } = await params;
    const doc = await getDocument(user, id);
    return Response.json(doc, { status: 200 });
  } catch (error) {
    const status = toHttpStatus(error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const user = await getUser(request);
    const { id } = await params;
    const body = await request.json();
    
    const doc = await editDocument(user, id, {
      title: body.title,
      body: body.body,
      expectedVersion: body.expectedVersion,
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
