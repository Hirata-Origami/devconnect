# DevConnect design system: "Open seats"

The canvas with all explored directions and the chosen system: https://claude.ai/artifact/BiEVv4nf66rQgbXXs9q2kd (private to the owner).

## The idea

Every project is a table with seats. Filled seats show who is building; **open seats** are the roles still missing. The brand is drawn around that one gap: a dashed ring in seat yellow that closes into a solid circle when someone joins.

Two patterns come from the directions that weren't chosen, because they answer what builders told us they want:

- **Proof, not claims** (from "Strata"). Skills on a profile are bands whose thickness is how much real work backs them: repos, merged PRs, teammates who vouch. A skill still being learned is drawn like an open seat, a dashed gap, not a weakness.
- **Every suggestion says why** (from "Constellation"). No person, project or invite appears without a one-line reason, set in italic: _wrote the Expo sync library you depend on_.

### Why

- Developers' main complaint about LinkedIn is impersonal recruiter spam and irrelevant outreach, and most say it shows their past rather than what they can build. Intent (open seats), proof (evidence bands) and stated reasons are the direct answer.
- The platform is for every tech role (designers, PMs, researchers), not only coders, so the default look is light and calm rather than a dark "terminal" aesthetic. Dark mode is fully supported.

## Tokens

Source of truth: `apps/web/src/app/globals.css`. Components use semantic names only (`bg-canvas`, `text-ink`, `text-ink-quiet`, `bg-surface`, `border-seat`, `bg-joined`...), never raw hex.

| Role      | Light     | Dark      | Use                                                    |
| --------- | --------- | --------- | ------------------------------------------------------ |
| canvas    | `#EDF0F6` | `#161D44` | page background                                        |
| surface   | `#FFFFFF` | `#212A5C` | cards, panels                                          |
| ink       | `#1D2550` | `#EDF0F6` | text, primary actions                                  |
| ink-quiet | `#4A5276` | `#B9C0DA` | secondary text                                         |
| seat      | `#FFB800` | `#FFB800` | open roles, gaps, invitations (never as text on light) |
| joined    | `#0E7C6B` | `#0E7C6B` | filled seats, success                                  |
| focus     | `#3A4690` | `#FFB800` | keyboard focus ring                                    |

Contrast for every text/background pair is enforced by `apps/web/src/app/tokens.test.ts` (WCAG AA, both themes).

## Type

- **Funnel Display** 800 for display and titles, tight tracking (-0.02 to -0.03em).
- **Funnel Sans** 400/500/600 for everything read, italic reserved for reasons.
- Scale: display 48, title 30, heading 20, body 16–18, small 14–15. Body lines stay under 80 characters.

## Rules

- Spend boldness in one place per screen: usually the seats row or the evidence bands.
- Don't chop content into identical cards. Hierarchy comes from size and spacing; radii differ by role (chip 8, control 12, card 22).
- No all-caps eyebrow labels, no gradients as decoration, no emoji in UI.
- Buttons say what happens: "Ask to join", "Invite", "Connect". The resulting toast uses the same verb.
- Empty states are invitations: an empty profile section is drawn as an open seat with the action that fills it.
- Motion only answers an action (a seat ring closing on join). Respect reduced motion.
