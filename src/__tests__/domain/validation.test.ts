import { describe, it, expect } from "vitest";
import { validateDocumentInput, validateExpectedVersion } from "../../server/domain/validation";

describe("Validation Domain Logic", () => {
  it("rejects whitespace-only titles and bodies", () => {
    expect(() => validateDocumentInput("   ", "some body")).toThrow("Title is required");
    expect(() => validateDocumentInput("title", "   ")).toThrow("Body is required");
    expect(() => validateDocumentInput("   ", "   ")).toThrow("Title is required");
    expect(() => validateDocumentInput("", "body")).toThrow("Title is required");
  });

  it("accepts valid inputs", () => {
    expect(() => validateDocumentInput("Valid Title", "Valid body")).not.toThrow();
  });

  it("validates expectedVersion correctly", () => {
    expect(validateExpectedVersion(1)).toBe(1);
    expect(validateExpectedVersion(5)).toBe(5);
    
    expect(() => validateExpectedVersion(0)).toThrow();
    expect(() => validateExpectedVersion(-1)).toThrow();
    expect(() => validateExpectedVersion(1.5)).toThrow();
    expect(() => validateExpectedVersion("1")).toThrow();
    expect(() => validateExpectedVersion(null)).toThrow();
  });
});
