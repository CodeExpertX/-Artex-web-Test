import { describe, expect, it } from "vitest";
import { safeReturnPath } from "@/lib/auth/redirect";

describe("safeReturnPath", () => {
  it("defaults to the workspace root when no path is supplied", () => {
    expect(safeReturnPath(undefined)).toBe("/");
    expect(safeReturnPath(null)).toBe("/");
    expect(safeReturnPath(12)).toBe("/");
  });

  it("keeps same-origin workspace paths and their query strings", () => {
    expect(safeReturnPath("/projects?view=recent#top")).toBe("/projects?view=recent#top");
  });

  it.each([
    "https://attacker.invalid",
    "//attacker.invalid",
    "/\\attacker.invalid",
    "javascript:alert(1)",
    "https://artex.invalid.evil.test/path",
    "/sign-in",
    "/sign-in?next=/projects",
  ])("rejects unsafe or looping redirect path %s", (candidate) => {
    expect(safeReturnPath(candidate)).toBe("/");
  });

  it("rejects control characters and backslashes", () => {
    expect(safeReturnPath("/projects\nSet-Cookie: bad" )).toBe("/");
    expect(safeReturnPath("/\\\\evil.test")).toBe("/");
  });
});
