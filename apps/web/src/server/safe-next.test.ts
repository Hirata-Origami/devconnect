import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

const origin = "https://devconnect.example";

describe("safeNext", () => {
  it("keeps same-site paths with query and hash", () => {
    expect(safeNext("/projects/42?tab=seats#open", origin)).toBe("/projects/42?tab=seats#open");
  });

  it.each([
    null,
    "",
    "//evil.com",
    "/\\evil.com",
    "/\t/evil.com",
    "https://evil.com/home",
    "javascript:alert(1)",
    "\\\\evil.com",
    "/.//evil.com",
    "/a/..//evil.com",
    "/%2e//evil.com",
  ])("falls back to /home for %j", (value) => {
    expect(safeNext(value, origin)).toBe("/home");
  });

  it("never returns a value that resolves off-site", () => {
    const tricky = ["/.//evil.com", "/a/..//evil.com", "/./\\evil.com", "/home/../..//evil.com"];
    for (const value of tricky) {
      expect(new URL(safeNext(value, origin), origin).origin).toBe(origin);
    }
  });
});
