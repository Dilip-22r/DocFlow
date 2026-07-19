import { describe, it, expect } from "vitest";
import { canTransition } from "../../server/domain/workflow";

describe("Workflow Domain Logic", () => {
  it("allows valid transitions", () => {
    const submit = canTransition("DRAFT", "submit");
    expect(submit).not.toBeNull();
    expect(submit?.to).toBe("SUBMITTED");

    const approve = canTransition("SUBMITTED", "approve");
    expect(approve).not.toBeNull();
    expect(approve?.to).toBe("APPROVED");

    const publish = canTransition("APPROVED", "publish");
    expect(publish).not.toBeNull();
    expect(publish?.to).toBe("PUBLISHED");
  });

  it("rejects invalid transitions", () => {
    expect(canTransition("DRAFT", "approve")).toBeNull();
    expect(canTransition("PUBLISHED", "submit")).toBeNull();
    expect(canTransition("ARCHIVED", "reopen")).toBeNull(); // ARCHIVED is terminal
    expect(canTransition("REJECTED", "publish")).toBeNull();
  });
});
