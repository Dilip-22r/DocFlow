// GET /api/documents  — role-filtered document list
// POST /api/documents — create a new draft document

import { toHttpStatus } from "@/server/errors/domainErrors";
import { getUser } from "@/server/services/authService";
import {
  createDocument,
  listDocuments,
} from "@/server/services/documentService";

export async function GET(request: Request): Promise<Response> {
  try {
    const user = await getUser(request);
    const documents = await listDocuments(user);
    return Response.json(documents, { status: 200 });
  } catch (error) {
    const status = toHttpStatus(error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const user = await getUser(request);
    const body = await request.json();
    const doc = await createDocument(user, {
      title: body.title ?? "",
      body: body.body ?? "",
    });
    return Response.json(doc, { status: 201 });
  } catch (error) {
    const status = toHttpStatus(error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}
