// Two-stage permission check — both stages must pass.
// Stage 1: Role gate — is this role ever allowed to attempt this action?
// Stage 2: Relational gate — ownership or anti-self-review check.
//
// This is a PURE function — no database, no side effects, no imports from
// services or lib. It is unit-testable with no server or DB running.

import type { Role } from "@prisma/client";
import type { TransitionRow } from "./workflow";

export type ActorSnapshot = {
  id: string;
  role: Role;
};

export type DocumentSnapshot = {
  authorId: string;
};

/**
 * Returns true only if the actor is allowed to perform this action on this document.
 *
 * Stage 1 — Role gate:
 *   Is the actor's role in the transition row's allowedRoles?
 *   e.g. VIEWER trying to submit → false immediately.
 *
 * Stage 2 — Relational gate (only if stage 1 passes):
 *   requiresOwner: actor must be the document's author
 *   requiresNotOwner: actor must NOT be the document's author (prevents self-review)
 *
 * Both stages must pass. They are never independently sufficient.
 */
export function canPerform(
  actor: ActorSnapshot,
  transitionRow: TransitionRow,
  document: DocumentSnapshot
): boolean {
  // Stage 1 — Role gate
  if (!transitionRow.allowedRoles.includes(actor.role)) {
    return false;
  }

  // Stage 2 — Relational gate
  const isOwner = document.authorId === actor.id;

  if (transitionRow.requiresOwner && !isOwner) {
    return false;
  }

  if (transitionRow.requiresNotOwner && isOwner) {
    // This is the anti-self-review check:
    // A reviewer cannot approve or reject their own document.
    return false;
  }

  return true;
}
