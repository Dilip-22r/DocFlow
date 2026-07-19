// Document service — the core of the system.
// Every mutation runs through one shape: the 7-step $transaction sequence from SPEC.md §9.
// State change and audit event are ALWAYS in the same transaction — never split.

import type { Document, DocumentState } from "@prisma/client";
import {
  Conflict,
  Forbidden,
  InvalidTransition,
  NotFound,
} from "@/server/errors/domainErrors";
import { canPerform } from "@/server/domain/permissions";
import {
  validateComment,
  validateDocumentInput,
  validateExpectedVersion,
} from "@/server/domain/validation";
import { canTransition } from "@/server/domain/workflow";
import { prisma } from "@/server/lib/prisma";
import type { SessionUser } from "@/server/services/authService";
import { writeAuditEvent } from "@/server/services/auditService";

// ─── Types ───────────────────────────────────────────────────────────────────

export type DocumentWithAuthor = Document & {
  author: { id: string; name: string; email: string };
};

// ─── Create ──────────────────────────────────────────────────────────────────

export async function createDocument(
  actor: SessionUser,
  input: { title: string; body: string }
): Promise<DocumentWithAuthor> {
  // Only AUTHORS can create documents
  if (actor.role !== "AUTHOR") {
    throw new Forbidden("Only authors can create documents");
  }

  // Validate input — trim-then-check
  validateDocumentInput(input.title, input.body);

  return prisma.$transaction(async (tx) => {
    const doc = await tx.document.create({
      data: {
        title: input.title.trim(),
        body: input.body.trim(),
        state: "DRAFT",
        version: 1,
        authorId: actor.id,
      },
      include: { author: { select: { id: true, name: true, email: true } } },
    });

    // Audit event in the same transaction — previousState is null for creation
    await writeAuditEvent(tx, {
      documentId: doc.id,
      actorId: actor.id,
      actorRole: actor.role,
      action: "create",
      previousState: null,
      newState: "DRAFT",
    });

    return doc;
  });
}

// ─── Edit ─────────────────────────────────────────────────────────────────────

export async function editDocument(
  actor: SessionUser,
  documentId: string,
  input: {
    title?: string;
    body?: string;
    expectedVersion: number;
  }
): Promise<DocumentWithAuthor> {
  validateExpectedVersion(input.expectedVersion);

  return prisma.$transaction(async (tx) => {
    // 1. Lock and re-read the document row
    const doc = await tx.document.findUnique({
      where: { id: documentId },
      include: { author: { select: { id: true, name: true, email: true } } },
    });
    if (!doc) throw new NotFound("Document not found");

    // 2. Version check — optimistic concurrency
    if (doc.version !== input.expectedVersion) {
      throw new Conflict(
        "Document was modified by another request — please reload and try again",
        doc
      );
    }

    // 3. State check — only DRAFT or REJECTED documents can be edited
    if (doc.state !== "DRAFT" && doc.state !== "REJECTED") {
      throw new InvalidTransition(
        `Cannot edit a document in ${doc.state} state`
      );
    }

    // 4. Ownership check — only the document's author can edit it
    if (doc.authorId !== actor.id) {
      throw new Forbidden("You can only edit your own documents");
    }

    // 5. Validate new values if provided
    const newTitle = input.title !== undefined ? input.title : doc.title;
    const newBody = input.body !== undefined ? input.body : doc.body;
    validateDocumentInput(newTitle, newBody);

    // 6. Apply update + increment version
    const updated = await tx.document.update({
      where: { id: documentId },
      data: {
        title: newTitle.trim(),
        body: newBody.trim(),
        version: { increment: 1 },
      },
      include: { author: { select: { id: true, name: true, email: true } } },
    });

    // 7. Audit event — same transaction
    await writeAuditEvent(tx, {
      documentId: doc.id,
      actorId: actor.id,
      actorRole: actor.role,
      action: "edit",
      previousState: doc.state,
      newState: doc.state, // state doesn't change on edit
    });

    return updated;
  });
}

// ─── Transition ───────────────────────────────────────────────────────────────
// Single reusable sequence for: submit, approve, reject, publish, archive, reopen

export async function transitionDocument(
  actor: SessionUser,
  documentId: string,
  action: string,
  input: {
    expectedVersion: number;
    comment?: string;
  }
): Promise<DocumentWithAuthor> {
  validateExpectedVersion(input.expectedVersion);

  return prisma.$transaction(async (tx) => {
    // 1. Lock and re-read the document row
    const doc = await tx.document.findUnique({
      where: { id: documentId },
      include: { author: { select: { id: true, name: true, email: true } } },
    });
    if (!doc) throw new NotFound("Document not found");

    // 2. Version check — optimistic concurrency
    if (doc.version !== input.expectedVersion) {
      throw new Conflict(
        "Document was modified by another request — please reload and try again",
        doc
      );
    }

    // 3. Check the transition is legal
    const transitionRow = canTransition(doc.state, action);
    if (!transitionRow) {
      throw new InvalidTransition(
        `Cannot perform '${action}' on a document in ${doc.state} state`
      );
    }

    // 4. Check permission — role AND relationship (both stages must pass)
    if (!canPerform(actor, transitionRow, { authorId: doc.authorId })) {
      throw new Forbidden(
        `You do not have permission to '${action}' this document`
      );
    }

    // 5. Business rule validation
    if (action === "reject") {
      validateComment(input.comment);
    }

    // 6. Apply state change + increment version
    const updated = await tx.document.update({
      where: { id: documentId },
      data: {
        state: transitionRow.to,
        version: { increment: 1 },
      },
      include: { author: { select: { id: true, name: true, email: true } } },
    });

    // 7. Write audit event — same transaction, always
    await writeAuditEvent(tx, {
      documentId: doc.id,
      actorId: actor.id,
      actorRole: actor.role,
      action,
      previousState: doc.state,
      newState: transitionRow.to,
      comment: input.comment ?? null,
    });

    return updated;
  });
}

// ─── Queries ──────────────────────────────────────────────────────────────────

/**
 * Returns documents filtered by the actor's role.
 * SPEC.md §12 — role-based visibility rules.
 */
const authorInclude = {
  author: { select: { id: true, name: true, email: true } },
} as const;

export async function listDocuments(actor: SessionUser): Promise<DocumentWithAuthor[]> {
  switch (actor.role) {
    case "VIEWER":
      return prisma.document.findMany({
        where: { state: "PUBLISHED" },
        orderBy: { updatedAt: "desc" },
        include: authorInclude,
      });

    case "AUTHOR":
      return prisma.document.findMany({
        where: { authorId: actor.id },
        orderBy: { updatedAt: "desc" },
        include: authorInclude,
      });

    case "REVIEWER": {
      // Submitted queue + documents the reviewer has acted on
      const actedOnIds = await prisma.auditLog
        .findMany({
          where: { actorId: actor.id },
          select: { documentId: true },
          distinct: ["documentId"],
        })
        .then((rows) => rows.map((r) => r.documentId));

      return prisma.document.findMany({
        where: {
          OR: [
            { state: "SUBMITTED" },
            { id: { in: actedOnIds } },
          ],
        },
        orderBy: { updatedAt: "desc" },
        include: authorInclude,
      });
    }

    case "ADMIN":
      return prisma.document.findMany({
        orderBy: { updatedAt: "desc" },
        include: authorInclude,
      });
  }
}

/**
 * Returns a single document, enforcing VIEWER visibility rules.
 * VIEWERs requesting a non-published document get NotFound (not Forbidden)
 * to avoid confirming the document's existence.
 */
export async function getDocument(
  actor: SessionUser,
  documentId: string
): Promise<DocumentWithAuthor> {
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    include: { author: { select: { id: true, name: true, email: true } } },
  });

  if (!doc) throw new NotFound("Document not found");

  // VIEWER can only see PUBLISHED documents — return 404 not 403
  if (actor.role === "VIEWER" && doc.state !== "PUBLISHED") {
    throw new NotFound("Document not found");
  }

  // AUTHORS can only see their own documents or published ones
  if (
    actor.role === "AUTHOR" &&
    doc.authorId !== actor.id &&
    doc.state !== "PUBLISHED"
  ) {
    throw new NotFound("Document not found");
  }

  return doc;
}

/**
 * Returns the full audit history for a document in chronological order.
 */
export async function getAuditLog(
  actor: SessionUser,
  documentId: string
) {
  // First verify the document is accessible to this actor
  await getDocument(actor, documentId);

  return prisma.auditLog.findMany({
    where: { documentId },
    include: {
      actor: { select: { id: true, name: true, email: true, role: true } },
    },
    orderBy: { createdAt: "asc" },
  });
}

// Export state type for use in route handlers
export type { DocumentState };
