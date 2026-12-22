import { describe, expect, it } from "vitest";
import {
  canApply,
  canConnect,
  canDiscover,
  canFollow,
  canInvite,
  canMessage,
  groupConflict,
  type Party,
  type Relation,
} from "./policy";

const adult: Party = { id: "a", ageBand: "ADULT" };
const adult2: Party = { id: "b", ageBand: "ADULT" };
const teen: Party = { id: "t", ageBand: "TEEN" };
const teen2: Party = { id: "u", ageBand: "TEEN" };
const rel = (r: Partial<Relation> = {}): Relation => ({
  blocked: false,
  connected: false,
  sharedTeam: false,
  ...r,
});
const free = { paid: false };

describe("adult and teen", () => {
  it("an unconnected adult can't message, connect, follow, invite or find a teen", () => {
    expect(canMessage(adult, teen, rel()).ok).toBe(false);
    expect(canConnect(adult, teen, rel()).ok).toBe(false);
    expect(canFollow(adult, { ...teen, followOnly: true }, rel()).ok).toBe(false);
    expect(canInvite(adult, teen, rel(), free).ok).toBe(false);
    expect(canDiscover(adult, teen, rel())).toBe(false);
  });

  it("sharing a team doesn't open private messages between an adult and a teen", () => {
    expect(canMessage(adult, teen, rel({ sharedTeam: true })).ok).toBe(false);
    expect(canMessage(teen, adult, rel({ sharedTeam: true })).ok).toBe(false);
    expect(canMessage(adult, adult2, rel({ sharedTeam: true })).ok).toBe(true);
  });

  it("a teen may start contact, and a connection opens messages both ways", () => {
    expect(canConnect(teen, adult, rel()).ok).toBe(true);
    expect(canMessage(adult, teen, rel({ connected: true })).ok).toBe(true);
    expect(canInvite(adult, teen, rel({ connected: true }), free).ok).toBe(true);
  });

  it("teens can't take paid seats either way", () => {
    expect(canApply(teen, adult, rel(), { paid: true }).ok).toBe(false);
    expect(canApply(teen, adult, rel(), free).ok).toBe(true);
    expect(canInvite(adult, teen, rel({ connected: true }), { paid: true }).ok).toBe(false);
  });

  it("an adult can't reach a teen by asking to join their project", () => {
    expect(canApply(adult, teen, rel(), free).ok).toBe(false);
    expect(canApply(adult, teen, rel({ connected: true }), free).ok).toBe(true);
  });

  it("the refusal never reveals that the target is a teen", () => {
    const verdict = canConnect(adult, teen, rel());
    expect(verdict).toEqual(canConnect(adult, adult2, rel({ blocked: true })));
  });
});

describe("blocks", () => {
  it("end every kind of contact, even between connected people", () => {
    const r = rel({ blocked: true, connected: true, sharedTeam: true });
    expect(canMessage(adult, adult2, r).ok).toBe(false);
    expect(canConnect(adult, adult2, r).ok).toBe(false);
    expect(canInvite(adult, adult2, r, free).ok).toBe(false);
    expect(canApply(adult, adult2, r, free).ok).toBe(false);
    expect(canDiscover(adult, adult2, r)).toBe(false);
  });
});

describe("follow-only profiles", () => {
  it("can be followed but not connected with, and the reverse", () => {
    const creator = { ...adult2, followOnly: true };
    expect(canConnect(adult, creator, rel()).ok).toBe(false);
    expect(canFollow(adult, creator, rel()).ok).toBe(true);
    expect(canFollow(adult, adult2, rel()).ok).toBe(false);
  });
});

describe("groupConflict", () => {
  it("finds an unconnected adult and teen anywhere in the group", () => {
    const connectedToAdult = (a: Party, b: Party) => rel({ connected: [a.id, b.id].includes("a") });
    expect(groupConflict([adult, teen, teen2], connectedToAdult)).toBeNull();
    expect(groupConflict([adult, adult2, teen], connectedToAdult)).toEqual([adult2, teen]);
  });

  it("refuses a group holding a blocked pair", () => {
    expect(groupConflict([adult, adult2], () => rel({ blocked: true }))).not.toBeNull();
  });
});
