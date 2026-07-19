// Audit event writer — always called ONLY from inside a $transaction block.
// Never called standalone — if it were, a crash between state update and audit
// write could leave the document changed with no record of who did it.

import type { DocumentState, Prisma, Role } from "@prisma/client";

type PrismaTransaction = Prisma.TransactionClient;

type WriteAuditEventParams = {
  documentId: string;
  actorId: string;
  actorRole: Role;
  action: string;
  previousState: DocumentState | null; // null on creation — no prior state
  newState: DocumentState;
  comment?: string | null;
};

/**
 * Inserts one AuditLog row.
 * Must receive a transaction client (tx), never the global prisma client.
 * The AuditLog table is append-only — no update or delete of audit rows anywhere.
 */
export async function writeAuditEvent(
  tx: PrismaTransaction,
  params: WriteAuditEventParams
): Promise<void> {
  await tx.auditLog.create({
    data: {
      documentId: params.documentId,
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: params.action,
      previousState: params.previousState ?? undefined,
      newState: params.newState,
      comment: params.comment ?? null,
    },
  });
}
