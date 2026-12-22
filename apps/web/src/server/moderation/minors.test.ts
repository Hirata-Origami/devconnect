import { beforeEach, describe, expect, it, vi } from "vitest";

const profile = vi.fn();
const project = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@devconnect/db", () => ({
  getDb: () => ({ profile: { findUnique: profile }, project: { findUnique: project } }),
}));
vi.mock("../session", () => ({ isStaff: () => false }));
vi.mock("../notify", () => ({ notify: vi.fn() }));

const { mayBeMinorsWriting, wasMinor } = await import("./service");
const born = (d: string) => new Date(`${d}T00:00:00Z`);
const target = { subjectId: "a", createdAt: born("2026-06-15") };

describe("mayBeMinorsWriting", () => {
  beforeEach(() => {
    profile.mockResolvedValue({ ageBand: "ADULT", birthDate: born("1990-01-01") });
    project.mockResolvedValue({ hadMinor: false });
  });

  it("lets an adult's own content through", async () => {
    expect(await mayBeMinorsWriting("POST", "p", target)).toBe(false);
    expect(await mayBeMinorsWriting("PROJECT", "p", target)).toBe(false);
  });
  it("holds back a teen's content", async () => {
    profile.mockResolvedValue({ ageBand: "TEEN", birthDate: born("2011-01-01") });
    expect(await mayBeMinorsWriting("PROJECT", "p", target)).toBe(true);
  });
  it("still holds it back once they turn 18", async () => {
    profile.mockResolvedValue({ ageBand: "ADULT", birthDate: born("2008-06-16") });
    expect(await mayBeMinorsWriting("PAGE", "p", target)).toBe(true);
  });
  it("holds back an adult's project a teen has been on", async () => {
    project.mockResolvedValue({ hadMinor: true });
    expect(await mayBeMinorsWriting("PROJECT", "p", target)).toBe(true);
  });
  it("holds back anything it can't look up", async () => {
    profile.mockResolvedValue(null);
    expect(await mayBeMinorsWriting("POST", "p", target)).toBe(true);
  });
});

it("wasMinor ends on the 18th birthday", () => {
  expect(wasMinor(born("2008-06-15"), born("2026-06-14"))).toBe(true);
  expect(wasMinor(born("2008-06-15"), born("2026-06-15"))).toBe(false);
});
