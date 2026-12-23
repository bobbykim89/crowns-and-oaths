# Phase 18g: insults, and cards for claims

Agreed with the developer on 2026-12-23. It is the seventh PR of
[Phase 18](2026-12-21-phase-18-playtest-revisions-design.md), from the developer's play-test as Seirone.

## Why

**Relationships get stuck.** Each country runs its own improve or damage toward another, ±0.25 a day for 0.5
diplomatic power a day ([doc 08](../../design/08-diplomacy.md#as-built-in-phase-8a)). When one side damages
and the other improves, the two cancel exactly. The monthly drift is also off for that pair, so the value
never moves.

- The developer met it as Seirone: it damaged an AI country, which improved back.
- The soak meets it in seed 1. Aidmir damages the Black Forest to get below 30, the level needed to justify a
  claim. The Black Forest improves back because it wants a non-aggression pact with a stronger neighbour. The
  relationship sits at 34 for 16 years.
  - So in 18f the soak check "AI wars go on into the late game, and take land" was relaxed, with the
    developer, to all seeds but one. This phase puts it back to every seed.

**Claims arrive silently.** Today, nothing tells the player when:

- their justification finishes;
- an event or decision gives them a claim, as Seirone's decisions do on Aidmir and Leon;
- another country starts justifying a claim on them, or gets one.

The Diplomacy panel shows the player's own claim only when that country is selected. It never shows another
country's justified or event claim on the player: its "their claim" line covers only old claims (land the
player took from them).

## Goals

- A country set on souring a relationship can do it, even against a country that improves back. That country
  may be the player or the AI.
- The player hears about every claim that concerns them, at the moment it happens, without the clock stopping.
- The late-game soak check passes in every seed again.

## Non-goals

- Changing how fast improving and damaging run, or what they cost.
- Treaties, embargoes and drift, which stay as they are. An insult blocks only improving.
- Logging insults between two other countries in the world log, or showing them as cards.
- The economy items from the same play-test (coal, minerals, equipment). They are a later phase.

## Anti-goals

- **Chained insults that keep a country blocked for good.** A country waits 12 months between insults on the
  same country, while the block lasts 6. The insulted side always gets a 6-month window to make up (the
  developer).
- **Insult spam by the AI.** The AI insults only its war target, and only while souring the relationship
  toward a claim.
- **Relaxing any other check to make this pass.** If seed 1 still falls short for another reason (Muberk's
  manpower after a lost war is a known one), the builder stops and asks the developer.

## Constraints

- AGENTS.md rules apply:
  - `src/sim` stays headless and uses no `Math.random`.
  - Tuning values are JSON checked by Zod.
  - Every visible string goes through a localization key named in `src/ui/text-keys.ts`.
  - TDD: watch each test fail first.
- **Saves:** older saves lack the new state, so they load with it empty, as `save-file.ts` already does for
  headlines.
- **Speed:** the daily diplomacy step and the yearly-speed tests must stay within noise of master.

## Approaches

- **Chosen: an insult command, with a record of blocks in the diplomacy state.** The player and the AI issue
  the same command, as with improve and damage, and saves keep the record.
- **Not chosen: a general system of timed relationship modifiers.** It would also do the job, but nothing else
  needs one yet.
- **Chosen: cards as new kinds of the player's headlines.** The game writes headlines today when a province is
  taken, and the lower-right card stack shows them.
- **Not chosen: having the interface compare claims from frame to frame.** That needs no change to the game
  rules, but it can't tell an event claim from a justified one. It would also repeat the game's rules in the
  interface.

## The insult

Decided with the developer. The numbers are the builder's starting values; the developer agreed to them as
proposals.

- **A diplomacy command** (`relationAction` gains `insult`, or a command of its own; the builder's call).
- **Tuning** lives in `common/diplomacy.json`, for example `"insult": { "cost": 20, "points": 20,
  "blockMonths": 6, "againMonths": 12 }`:
  - **Cost:** 20 diplomatic power, paid at once. There is no embassy discount: it isn't a treaty.
  - **Effect:** the relationship drops by 20 at once, never below 0.
  - **Block:** for 6 months, the insulted country can't improve its relationship with the insulter.
    - Any improve it has running toward the insulter stops at once.
    - Improving with anyone else, damaging, treaties and embargoes are unaffected.
    - The insulter itself may still improve, and so may anyone else.
- **Refused, with a reason, when:**
  - the target isn't a valid target (the usual checks: itself, a country gone);
  - the two are at war;
  - the relationship is already 0;
  - the insulter lacks the power;
  - the insulter insulted the same target less than 12 months ago ("You insulted them recently: again from
    <date>"). This holds even after the 6-month block has ended.
- **An improve the block forbids is refused**, by the same command check the player and the AI both pass:
  "<Country> insulted us: we can't make up until <date>".
- **Needs nothing else.** It needs no relationship threshold and no embassy, breaks no treaty, and gives no
  claim.
  - Its usual knock-ons follow as they would from any drop: a customs union can break on the 1st when the
    relationship falls below 50.
- **State:** the diplomacy state keeps each insult as the insulter, the insulted country and the day it was
  made. The block (6 months) and the wait (12 months) are worked out from that day. An entry is dropped once
  its wait has passed. A block between countries now at war is harmless, so it simply runs out.

## The AI

- **It insults its war target while souring.** "Souring" is today's rule in `warMoves`: its relationship with
  the target is still at or above the claim and declaration limit. It insults:
  - when the insult isn't refused (power, the 12-month wait since its last insult on them, and the rest);
  - before or alongside its damage action. Damage keeps running as today.
- **When it is insulted, it improves someone else.** Its choice of whom to improve skips any country whose
  insult blocks it, so it never issues a refused improve each think.
  - This applies to both the treaty-want partner and the friend below 70.
- No other AI change.

## The cards

New kinds of the player's headlines, shown by the lower-right card stack like "We took Valdren". All are
decided with the developer.

| When | Card |
|---|---|
| The player's justification finishes | "Our claim on Aidmir is justified" |
| An event or decision gives the player a claim, one card per country it names (a faction effect can name several) | "We gained a claim on Leon" |
| Another country starts justifying a claim on the player | "Muberk is justifying a claim on us" |
| Another country gets a claim on the player, justified or from an event | "Muberk now has a claim on us" |
| Another country insults the player | "Aidmir insulted us: we can't improve relations until 1 Mar 196" |

- **Clicking** one of these cards opens the Diplomacy panel with that country selected. Province cards keep
  showing their province.
- **The builder's call:** the gained-claim card shows only for a claim the player didn't already hold on that
  country. An event that only extends a standing claim makes no card.
- A claim given by an event's declare-war effect still makes its card, before the war's own pop-up.
- **Other claims (my call, from the builder check):**
  - **A great revolt's claim** on the new country, from `wake` in `great-revolts.ts`, makes the gained-claim
    card when it goes to the player. `wake` gives the claim to the country the land was taken from, so the
    player gets it when the revolt took the player's land.
  - **An AI country entering a stage** whose claims cover a region where the player holds land makes the "now
    has a claim on us" card.
  - **No card** for old claims from conquest: the province cards already say what was taken. There is also no
    card for claims from the player's own country's stages.

## The Diplomacy panel

- **An Insult button** sits beside Improve and Damage. It is greyed out with the refusal as its tooltip when
  refused, as the other buttons are.
- **When the player is blocked** from improving with the selected country, Improve is greyed out with the
  date it opens again.
- **When the player's insult blocks them,** a line says until when ("Insulted: they can't make up until 1 Mar
  196"). It also tells the player when they may insult again. This line is the builder's call.
- **The "their claim" line** shows their justified or event claim on the player, with its end date: "Claim on
  us until 12 Mar 199". It also shows "Justifying a claim on us" while they justify. The old-claim text stays
  for old claims.

## How it's measured

- **Unit tests** cover the insult, the refusals, the block, the AI's insult and its skipping of a blocking
  country, each card's trigger, the panel lines, and save loading without the new state.
- **The soak:**
  - "AI wars go on into the late game, and take land" goes back to every seed. Remove the relaxation comment.
  - **New check:** a relationship an AI is damaging toward a claim never sits within 2 points for 12 months
    running. That is the stalemate itself.
  - Report each seed's insults per country, next to the existing stage and war counts.
- **End-to-end:** the player insults a country from the Diplomacy panel, and the relationship drops by 20.
- **The developer's save:** run 10 years from July 190 again, and report the insults and wars against 18f's
  run.

## Docs

- `docs/design/08-diplomacy.md`: "As built in Phase 18g" (the insult, the block, the cards).
- `docs/design/16-ai.md`: the AI's insult and skipping.
- Wiki:
  - `relationships.md` gets an Insult section.
  - `claims.md` says the player hears of claims by card, and that the panel shows claims on them.
- `docs/design/roadmap.md`: the 18g item in Phase 18's row.

## Left to the builder

- The command's shape (a new `relationAction` kind or a command of its own) and the state's field names.
- The headline type's shape for country cards (headlines now carry a province).
- Where in `warMoves` the insult goes, provided it doesn't stop the damage from starting the same think.
- Card wording within the meanings above.
- Whether the panel shows the player's own block line.
