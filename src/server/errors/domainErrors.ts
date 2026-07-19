// Typed domain errors — each maps to a specific HTTP status.
// Route handlers catch these and call toHttpStatus() to get the right code.
// Never throw generic Error instances from service/domain layer.

export class Unauthorized extends Error {
  readonly type = "Unauthorized" as const;
  constructor(message = "Authentication required") {
    super(message);
    this.name = "Unauthorized";
  }
}

export class Forbidden extends Error {
  readonly type = "Forbidden" as const;
  constructor(message = "Insufficient permissions") {
    super(message);
    this.name = "Forbidden";
  }
}

export class NotFound extends Error {
  readonly type = "NotFound" as const;
  constructor(message = "Resource not found") {
    super(message);
    this.name = "NotFound";
  }
}

export class Conflict extends Error {
  readonly type = "Conflict" as const;
  readonly currentState?: unknown;
  constructor(message = "Conflict — document was modified by another request", currentState?: unknown) {
    super(message);
    this.name = "Conflict";
    this.currentState = currentState;
  }
}

export class InvalidTransition extends Error {
  readonly type = "InvalidTransition" as const;
  constructor(message = "This state transition is not allowed") {
    super(message);
    this.name = "InvalidTransition";
  }
}

export class ValidationError extends Error {
  readonly type = "ValidationError" as const;
  constructor(message = "Invalid input") {
    super(message);
    this.name = "ValidationError";
  }
}

export type DomainError =
  | Unauthorized
  | Forbidden
  | NotFound
  | Conflict
  | InvalidTransition
  | ValidationError;

// Single lookup table — every route's catch block uses this
export function toHttpStatus(error: unknown): number {
  if (error instanceof Unauthorized) return 401;
  if (error instanceof Forbidden) return 403;
  if (error instanceof NotFound) return 404;
  if (error instanceof Conflict) return 409;
  if (error instanceof InvalidTransition) return 422;
  if (error instanceof ValidationError) return 400;
  return 500;
}

export function isDomainError(error: unknown): error is DomainError {
  return (
    error instanceof Unauthorized ||
    error instanceof Forbidden ||
    error instanceof NotFound ||
    error instanceof Conflict ||
    error instanceof InvalidTransition ||
    error instanceof ValidationError
  );
}
