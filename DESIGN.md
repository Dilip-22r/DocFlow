# Architecture & Engineering Design Note

This document outlines the core architectural decisions, security posture, and data integrity guarantees implemented in **DocFlow**. 

The fundamental philosophy of this project is that **UI constraints are merely suggestions; absolute security must be enforced by the server and the database.**

---

## 1. The Hard Line: Database Enums vs. Application Logic

Relying entirely on application code to prevent invalid data is inherently brittle. To mitigate this, the two most critical invariants in the system—**valid document states** and **user roles**—are strictly hardcoded as PostgreSQL enums at the database level. 

If a stray piece of application logic, a manual database query, or a compromised endpoint attempts to save a document state like `"PUBLISHED_DRAFT"`, the database strictly rejects it at the wire level. It is structurally impossible for the database to contain an invalid state.

## 2. The State Machine as Pure Data

Within the application layer, the core invariant is the workflow state machine. Instead of relying on a fragile web of `if/else` or `switch` statements scattered across route handlers, all 9 valid transitions are extracted into a single array of objects in `workflow.ts`.

The service layer simply queries this array. If a transition is not explicitly defined as pure data in this matrix, it is categorically blocked. This approach makes reasoning about the workflow incredibly simple, perfectly deterministic, and highly testable.

## 3. Two-Stage Permission Gating & Self-Approval Prevention

Permissions are handled by a pure, two-stage gate function evaluated on every single mutation.

1.  **Role Verification:** The system first verifies if the user holds the broad authority to perform an action (e.g., only a `REVIEWER` or `ADMIN` can approve).
2.  **Contextual Ownership Verification:** If the role check passes, the system evaluates ownership flags against the specific document context. 

For example, the `approve` action has a strict `requiresNotOwner` flag. If Bob (a `REVIEWER`) submits his own document, his role check passes, but the ownership check fails. The system guarantees that no author can bypass the review process by approving their own work.

## 4. Concurrency: Optimistic Locks & Stale Writes

Pessimistic database locking (`SELECT ... FOR UPDATE`) or WebSockets were intentionally avoided, as they are heavy and over-engineered for this specific CRUD requirement. Instead, DocFlow guarantees data integrity via **Optimistic Concurrency Control (OCC)**.

Every document row maintains a `version` integer.
1.  When a user loads the page, they receive the current version (e.g., `version: 1`).
2.  When attempting a state transition, the client sends this `expectedVersion` back.
3.  Inside the transaction block, the server validates that the database's current version exactly matches the `expectedVersion`.
4.  If another user changed the document in the meantime, the server aborts the transaction immediately and returns an HTTP `409 Conflict`.

**Seamless UX:** To make this invisible to the user, the frontend catches the `409` error and automatically triggers a fast-refresh of the document data. The user's stale action is blocked, but their screen instantly updates to show the newer, correct state.

## 5. Transactional Audit Consistency

Keeping the audit log perfectly synchronized with state changes is the most critical requirement of the system. If the system crashes between updating a document and writing the log, the history is corrupted.

This is solved by forcing both operations into a single, atomic `prisma.$transaction`. 

The `writeAuditEvent` function is strictly typed to *only* accept a Prisma transaction client (`Prisma.TransactionClient`), not the global Prisma instance. If an engineer attempts to write an audit log outside of the atomic state-change block, the TypeScript compiler fails the build. The state change and the audit log succeed together, or they rollback together. There is no middle ground.

## 6. Information Leaks & Edge Cases

Failures are precisely mapped to specific HTTP status codes rather than relying on generic 500 server errors:
*   Validation errors receive `400 Bad Request`.
*   Role/Ownership violations receive `403 Forbidden`.
*   Stale writes receive `409 Conflict`.
*   Invalid state transitions receive `422 Unprocessable Entity`.

**Deliberate Information Hiding:** If a `VIEWER` attempts to access a draft document directly via its URL, the API returns a `404 Not Found`, not a `403 Forbidden`. Returning a 403 would leak the meta-fact that the document exists in the system. Returning 404 ensures viewers remain completely unaware of unpublished work in progress.

## 7. Future Production Readiness

If this system were to be deployed to a true enterprise production environment, the following immediate upgrades would be applied:
1.  **Immutable Storage:** The audit logs would be streamed to a cryptographically secure, append-only ledger (like AWS QLDB or CloudWatch) to ensure even users with raw database access could not tamper with historical records.
2.  **Query Optimization:** The `listDocuments` dashboard query currently executes sequential fetches for documents and their related audit logs. At scale, this would be refactored into a single joined query.
3.  **Authentication:** The seeded dummy sessions would be replaced by a robust provider like Auth.js, Clerk, or Better Auth with enterprise SSO integration.
