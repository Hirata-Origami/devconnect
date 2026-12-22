/**
 * Who may contact whom. Every rule about age, blocks and contact lives here, as pure
 * functions, so messaging, invites, connections and suggestions can't disagree.
 *
 * An adult never starts contact with a teen they aren't connected with. Teens may start.
 * Team rooms are exempt: the whole team sees them, and every message can be reported.
 */
export interface Party {
  id: string;
  ageBand: "TEEN" | "ADULT";
  followOnly?: boolean;
}

export interface Relation {
  /** Either one blocked the other. */
  blocked: boolean;
  connected: boolean;
  /** Both are currently on one project team. */
  sharedTeam: boolean;
}

export type Verdict = { ok: true } | { ok: false; reason: string };

const OK: Verdict = { ok: true };
const no = (reason: string): Verdict => ({ ok: false, reason });
const UNAVAILABLE = no("This person isn't available.");

const mixedAges = (a: Party, b: Party) => a.ageBand !== b.ageBand;

export function canMessage(actor: Party, target: Party, rel: Relation): Verdict {
  if (actor.id === target.id) return no("You can't message yourself.");
  if (rel.blocked) return UNAVAILABLE;
  if (rel.connected) return OK;
  if (rel.sharedTeam && !mixedAges(actor, target)) return OK;
  return no("Connect first. Messages open once you're connected or on a team together.");
}

export function canConnect(actor: Party, target: Party, rel: Relation): Verdict {
  if (actor.id === target.id) return no("That's you.");
  if (rel.blocked) return UNAVAILABLE;
  if (rel.connected) return no("You're already connected.");
  if (target.followOnly) return no("This person can be followed, not connected with.");
  if (actor.ageBand === "ADULT" && target.ageBand === "TEEN") return UNAVAILABLE;
  return OK;
}

export function canFollow(actor: Party, target: Party, rel: Relation): Verdict {
  if (actor.id === target.id) return no("You can't follow yourself.");
  if (rel.blocked) return UNAVAILABLE;
  if (!target.followOnly) return no("This person connects both ways. Send a request instead.");
  if (actor.ageBand === "ADULT" && target.ageBand === "TEEN") return UNAVAILABLE;
  return OK;
}

/** `actor` leads the team; `target` would take the seat. */
export function canInvite(
  actor: Party,
  target: Party,
  rel: Relation,
  project: { paid: boolean },
): Verdict {
  if (actor.id === target.id) return no("You're already on the team.");
  if (rel.blocked) return UNAVAILABLE;
  if (actor.ageBand === "ADULT" && target.ageBand === "TEEN" && !rel.connected) return UNAVAILABLE;
  if (target.ageBand === "TEEN" && project.paid) return UNAVAILABLE;
  return OK;
}

export function canApply(
  actor: Party,
  owner: Party,
  rel: Relation,
  project: { paid: boolean },
): Verdict {
  if (rel.blocked) return no("This project isn't available.");
  if (actor.id === owner.id) return no("This is your project.");
  // Asking to join opens contact and carries a message, so the age rule holds here too.
  if (actor.ageBand === "ADULT" && owner.ageBand === "TEEN" && !rel.connected)
    return no("This project isn't available.");
  if (actor.ageBand === "TEEN" && project.paid)
    return no("Paid seats are for people 18 and older.");
  return OK;
}

/** Whether `target` may appear in the viewer's search, suggestions or people lists. */
export function canDiscover(viewer: Party, target: Party, rel: Relation): boolean {
  if (viewer.id === target.id || rel.blocked) return false;
  return rel.connected || !mixedAges(viewer, target);
}

/** The first pair who may not share an ad-hoc group, if any. Pairs come from `relationOf`. */
export function groupConflict(
  members: Party[],
  relationOf: (a: Party, b: Party) => Relation,
): [Party, Party] | null {
  for (const [i, a] of members.entries()) {
    for (const b of members.slice(i + 1)) {
      const rel = relationOf(a, b);
      if (rel.blocked || (mixedAges(a, b) && !rel.connected)) return [a, b];
    }
  }
  return null;
}
