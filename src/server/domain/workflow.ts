// The transition table — single source of truth for all valid document state changes.
// Any transition NOT in this table is illegal.
// Route handlers and services NEVER contain their own transition logic — only this file does.

import type { DocumentState, Role } from "@prisma/client";

export type TransitionRow = {
  from: DocumentState;
  action: string;
  to: DocumentState;
  allowedRoles: Role[];
  requiresOwner?: true;       // actor MUST be the document's author
  requiresNotOwner?: true;    // actor MUST NOT be the document's author (self-review prevention)
};

// Exhaustive — exactly 9 rows from SPEC.md §4
export const TRANSITIONS: readonly TransitionRow[] = [
  {
    from: "DRAFT",
    action: "submit",
    to: "SUBMITTED",
    allowedRoles: ["AUTHOR"],
    requiresOwner: true,
  },
  {
    from: "SUBMITTED",
    action: "approve",
    to: "APPROVED",
    allowedRoles: ["REVIEWER"],
    requiresNotOwner: true,
  },
  {
    from: "SUBMITTED",
    action: "reject",
    to: "REJECTED",
    allowedRoles: ["REVIEWER"],
    requiresNotOwner: true,
  },
  {
    from: "REJECTED",
    action: "reopen",
    to: "DRAFT",
    allowedRoles: ["AUTHOR"],
    requiresOwner: true,
  },
  {
    from: "APPROVED",
    action: "publish",
    to: "PUBLISHED",
    allowedRoles: ["REVIEWER", "ADMIN"],
  },
  {
    from: "DRAFT",
    action: "archive",
    to: "ARCHIVED",
    allowedRoles: ["ADMIN"],
  },
  {
    from: "SUBMITTED",
    action: "archive",
    to: "ARCHIVED",
    allowedRoles: ["ADMIN"],
  },
  {
    from: "APPROVED",
    action: "archive",
    to: "ARCHIVED",
    allowedRoles: ["ADMIN"],
  },
  {
    from: "PUBLISHED",
    action: "archive",
    to: "ARCHIVED",
    allowedRoles: ["ADMIN"],
  },
] as const;

/**
 * Returns the matching TransitionRow if the transition is legal, null otherwise.
 * null === the transition is not in the table === reject with InvalidTransition.
 * Never returns a partial match — both `from` state AND `action` must match exactly.
 */
export function canTransition(
  currentState: DocumentState,
  action: string
): TransitionRow | null {
  return (
    TRANSITIONS.find(
      (row) => row.from === currentState && row.action === action
    ) ?? null
  );
}
