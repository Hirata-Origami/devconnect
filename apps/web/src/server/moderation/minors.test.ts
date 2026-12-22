import { beforeEach, describe, expect, it, vi } from "vitest";

const profile = vi.fn();
const teens = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@devconnect/db", () => ({
  getDb: () => ({ profile: { findUnique: profile }, projectMember: { count: teens } }),
}));
vi.mock("../session", () => ({ isStaff: () => false }));
vi.mock("../notify", () => ({ notify: vi.fn() }));

const { mayBeMinorsWriting } = await import("./service");

describe("mayBeMinorsWriting", () => {
  beforeEach(() => {
    profile.mockResolvedValue({ ageBand: "ADULT" });
    teens.mockResolvedValue(0);
  });

  it("lets an adult's own content through", async () => {
    expect(await mayBeMinorsWriting("POST", "p", "a")).toBe(false);
    expect(await mayBeMinorsWriting("PROJECT", "p", "a")).toBe(false);
  });
  it("holds back a teen's content, whoever saved it last", async () => {
    profile.mockResolvedValue({ ageBand: "TEEN" });
    expect(await mayBeMinorsWriting("PROJECT", "p", "t")).toBe(true);
  });
  it("holds back an adult's project a teen has worked on", async () => {
    teens.mockResolvedValue(1);
    expect(await mayBeMinorsWriting("PROJECT", "p", "a")).toBe(true);
  });
  it("holds back anything whose author is unknown", async () => {
    profile.mockResolvedValue(null);
    expect(await mayBeMinorsWriting("POST", "p", "gone")).toBe(true);
  });
});
