// Input validation — trim-then-check.
// Whitespace-only strings do NOT count as present.
// All validation throws ValidationError so route handlers treat it uniformly.
//
// Pure function — no DB, no side effects.

import { ValidationError } from "@/server/errors/domainErrors";

/**
 * Validates title and body for document create/edit.
 * Trims first — "   " is NOT a valid title or body.
 */
export function validateDocumentInput(title: string, body: string): void {
  if (!title || title.trim().length === 0) {
    throw new ValidationError("Title is required and cannot be blank");
  }
  if (!body || body.trim().length === 0) {
    throw new ValidationError("Body is required and cannot be blank");
  }
}

/**
 * Validates the rejection comment.
 * Required for the 'reject' action — whitespace-only is rejected.
 */
export function validateComment(comment: string | undefined | null): void {
  if (!comment || comment.trim().length === 0) {
    throw new ValidationError(
      "A comment is required when rejecting a document"
    );
  }
}

/**
 * Validates that expectedVersion is a positive integer.
 * Every mutating request must include this for optimistic concurrency control.
 */
export function validateExpectedVersion(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new ValidationError(
      "expectedVersion must be a positive integer — include the document's current version in your request"
    );
  }
  return value;
}
