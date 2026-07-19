import { describe, it, expect } from "vitest";
import { canPerform } from "../../server/domain/permissions";
import type { TransitionRow } from "../../server/domain/workflow";

describe("Permissions Domain Logic", () => {
  const submitTransition: TransitionRow = {
    from: "DRAFT",
    action: "submit",
    to: "SUBMITTED",
    allowedRoles: ["AUTHOR"],
    requiresOwner: true,
  };

  const approveTransition: TransitionRow = {
    from: "SUBMITTED",
    action: "approve",
    to: "APPROVED",
    allowedRoles: ["REVIEWER"],
    requiresNotOwner: true,
  };

  const publishTransition: TransitionRow = {
    from: "APPROVED",
    action: "publish",
    to: "PUBLISHED",
    allowedRoles: ["REVIEWER", "ADMIN"],
  };

  it("blocks viewers immediately (Stage 1)", () => {
    expect(
      canPerform(
        { id: "viewer-1", role: "VIEWER" },
        submitTransition,
        { authorId: "author-1" }
      )
    ).toBe(false);
  });

  it("prevents self-review (Stage 2: requiresNotOwner)", () => {
    // Bob is a reviewer, but he authored this document
    expect(
      canPerform(
        { id: "bob-1", role: "REVIEWER" },
        approveTransition,
        { authorId: "bob-1" }
      )
    ).toBe(false); // blocked by requiresNotOwner

    // Alice is a reviewer, and someone else authored it
    expect(
      canPerform(
        { id: "alice-1", role: "REVIEWER" },
        approveTransition,
        { authorId: "bob-1" }
      )
    ).toBe(true);
  });

  it("enforces ownership for submit (Stage 2: requiresOwner)", () => {
    // Alice authored it, she can submit
    expect(
      canPerform(
        { id: "alice-1", role: "AUTHOR" },
        submitTransition,
        { authorId: "alice-1" }
      )
    ).toBe(true);

    // Charlie is an author, but didn't author THIS document
    expect(
      canPerform(
        { id: "charlie-1", role: "AUTHOR" },
        submitTransition,
        { authorId: "alice-1" }
      )
    ).toBe(false);
  });

  it("allows actions with no relational constraints", () => {
    // Admin publishing a document they didn't author
    expect(
      canPerform(
        { id: "admin-1", role: "ADMIN" },
        publishTransition,
        { authorId: "alice-1" }
      )
    ).toBe(true);
  });
});
