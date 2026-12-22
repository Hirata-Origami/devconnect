import { describe, expect, it } from "vitest";
import {
  matchPeer,
  matchPerson,
  matchProject,
  rank,
  roleFits,
  type Person,
  type ProjectNeed,
} from "./rank";

const person = (p: Partial<Person> = {}): Person => ({
  id: "p",
  roles: ["backend"],
  skills: [],
  tags: [],
  availability: "OPEN",
  timezone: null,
  hoursPerWeek: null,
  ...p,
});
const project = (p: Partial<ProjectNeed> = {}): ProjectNeed => ({
  id: "x",
  stack: ["react", "fastapi"],
  hoursPerWeek: null,
  seats: [{ role: "backend", skills: ["fastapi"] }],
  ...p,
});

describe("roleFits", () => {
  it.each([
    ["senior backend engineer", "backend", true],
    ["backend", "backend engineer", true],
    ["product design", "product design", true],
    ["product designer", "product manager", false],
    ["frontend engineer", "backend engineer", false],
    ["back", "backend", false],
  ])("%s for %s: %s", (have, need, fits) => expect(roleFits(have, need)).toBe(fits));
});

describe("matchProject", () => {
  it("states the role and the proof that counted", () => {
    const m = matchProject(person({ skills: [{ name: "FastAPI", band: "STRONG" }] }), project());
    expect(m?.reason).toBe("Needs backend, which you do, and your repos show FastAPI.");
  });
  it("doesn't call self-declared skills proof", () => {
    const m = matchProject(person({ tags: ["fastapi"] }), project());
    expect(m?.reason).toBe("Needs backend, which you do, and you know fastapi.");
  });
  it("suggests nothing on one weak shared skill", () => {
    expect(
      matchProject(
        person({ roles: ["writer"], skills: [{ name: "React", band: "LEARNING" }] }),
        project(),
      ),
    ).toBeNull();
  });
  it("suggests nothing when no seat is open", () => {
    expect(matchProject(person(), project({ seats: [] }))).toBeNull();
  });
  it("proven depth outranks a claim", () => {
    const deep = matchProject(person({ skills: [{ name: "FastAPI", band: "DEEP" }] }), project());
    const said = matchProject(person({ tags: ["fastapi"] }), project());
    expect(deep!.score).toBeGreaterThan(said!.score);
  });
});

describe("matchPerson", () => {
  it("leaves out people who are busy", () => {
    expect(matchPerson(person({ availability: "BUSY" }), project())).toBeNull();
  });
  it("names the seat they fit", () => {
    const seats = [
      { role: "product design", skills: ["figma"] },
      { role: "backend", skills: ["fastapi"] },
    ];
    const m = matchPerson(
      person({ roles: ["product design"], tags: ["figma"] }),
      project({ seats }),
    );
    expect(m).toMatchObject({
      role: "product design",
      reason: "Works in product design, and they know figma.",
    });
  });
});

describe("matchPeer", () => {
  it("explains mutual connections and shared tools", () => {
    const me = person({ skills: [{ name: "PyTorch", band: "WORKING" }] });
    const other = person({ skills: [{ name: "PyTorch", band: "DEEP" }] });
    expect(matchPeer(me, other, 2)?.reason).toBe(
      "You both know 2 people, and they also build with PyTorch.",
    );
  });
  it("suggests no strangers with nothing in common", () => {
    expect(matchPeer(person(), person({ roles: ["design"] }), 0)).toBeNull();
  });
});

it("rank sorts by score and drops non-matches", () => {
  const items = [{ s: 1 }, { s: 5 }, { s: 3 }];
  const out = rank(items, (i) => (i.s === 1 ? null : { score: i.s, reason: "" }), 5);
  expect(out.map((o) => o.s)).toEqual([5, 3]);
});
