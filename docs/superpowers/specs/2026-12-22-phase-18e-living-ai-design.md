# Phase 18e and 18f: an AI that stays alive and changes its aims

From the developer's play-test as Seirone (2026-12-22): the AI countries keep the aims they start with, and
after a while they stop doing anything at all.

## Why

The late game goes quiet. Measured on the developer's save (Seirone, 20 July 190):

- Wars between AI countries were steady until about 177: 18 declared from 156 to 177. After that there were
  two, both Mercia raids that took no land, and none at all from 185 to 190.
- Played on for ten more years headless, the save gives two more Mercia raids that take nothing. No other
  country declares war, although 41 claims stand.
- What each AI is stuck on, in that save (`warTarget` and `readyForWar` in `src/sim/ai-war.ts`):

| Country | Fixed on | Why it never declares |
|---|---|---|
| Muberk | Aidmir | Its side has 0.99 of Aidmir's strength and needs 1.6 |
| Aidmir | Seirone | Manpower at 24% (needs 50%) |
| Leon | Muberk | 0.16 of Muberk's strength, needs 1.4; it never looks elsewhere |
| Sarga | Eccitia | 0.10 of Eccitia's strength, needs 1.3 |
| Madhyavar | Paschimar | Manpower at 0%, with 4,869 gold unspent; 0.96 of the strength it needs 1.5 of |
| Paschimar | Madhyavar | 0.34 against Madhyavar's four allies |
| Mercia, Dagoria, Shvetapur, Himesh, Kanthira, Eccitia | nothing | No rival it may attack (Shvetapur holds 11,090 gold) |

Three causes, from the code:

1. **One target, forever.** `warTarget` returns only the best-scored target, however hopeless. The AI keeps
   rechecking it monthly and never looks at a weaker one.
2. **It recruits to parity but declares only with a lead.** In peace `recruitMoves` (`src/sim/ai-armies.ts`)
   stops at the strongest reachable rival's strength (`peaceThreat`), while `readyForWar` needs 1.3 to 1.6
   times the target side's.
3. **Aims are fixed at the start.** `profileOf` is a lookup, so a country's friends, rivals and willingness
   to attack never change: not with the date, not with its fortunes, not when its land is taken. Muberk's
   only claim is on Midland while Aidmir holds it: if Seirone takes Midland, Muberk has no claim on Seirone,
   and Seirone isn't its rival.

The developer wants a world that keeps moving and answers what the player does: Muberk repairing first and
then expanding, turning on Seirone if Seirone holds Midland and pushing into the Kush lands; the Federation
defensive early and assertive later; an AI-run Seirone dominating the Federation first, then going south for
Aravell when Aidmir is weak, then setting new aims once it holds it.

## Goals

- Every AI country with a reason to fight keeps fighting through the whole campaign, against targets it can
  beat, without suicidal wars.
- Each faction's aims change during the game, set off by its situation, not by the calendar: each faction
  moves through **stages** written in the data.
- Land a country lost (or holds a claim on) gives it a lasting reason to take it back from whoever holds it,
  the player included.
- The player can see what an AI country is after.

## Non-goals

- The AI's war tactics (armies, sieges, fleets), peace terms and treaties: unchanged except where named here.
- New units, buildings or diplomatic actions. Relations (the player's damage being cancelled out) and the
  coal and minerals economy are the next two pieces of play-test work, after this one.
- Stages for the minors that never attack (Black Forest Tribes, the Steppe, the Archipelago Natives, rebel
  states): they keep the `defensive` and `rebel_state` profiles.

## Anti-goals

These would make it a failure even if it technically works:

- **Constant war.** The developer has asked for fewer wars before (Kush wars in 13d; the Federation's 1 in 90
  in 18c). Wars come back in the late game, but a country still rests between them (truces stay 5 years) and
  the soak's existing checks (no war longer than 15 years, no lasting debt, no broke armies) keep passing.
- **Suicide.** An AI never declares on a side it can't beat by its profile's ratio (lowered only by the
  opportunity rule below).
- **Stages flipping back and forth** month to month.
- **Date-scripted behaviour.** No stage changes on a fixed year.
- **Ignoring the player.** The player is a target like any other country, by the same rules.

## Constraints

- Game rules stay in `src/sim/`, headless, using `src/sim/dice.ts` for chance (AGENTS.md).
- Stages, their conditions and their numbers are data in `content/base/common/ai.json`, checked by Zod in
  `src/data/content/`, so they can be tuned without code.
- Stage names and descriptions the player reads are localization keys in `content/base/localization/en/`,
  named in `src/ui/text-keys.ts`.
- Saves: the stage a country is in is game state. Older dev saves without it load in each country's first
  stage, as `withFieldsAdded` in `src/data/saves/save-file.ts` does for headlines.

## Approaches

The developer picked C.

- **A. Reactions only.** Targets come purely from the situation (lost land, weak neighbours, own strength).
  Reacts to anything, but every country feels the same and the lore (Muberk repairing, the Federation
  defending) has no shape.
- **B. Stages by date.** Each faction's stages change on fixed years. Easy to read and full of flavour, but
  it changes on schedule even when the situation makes no sense, and it can't answer the player.
- **C. Stages set off by conditions, plus a general rule for taking back lost land (picked).** Each faction
  keeps its story, the story moves when its situation says so, and the land rule makes every country answer
  what the player takes.

## Part 1 (Phase 18e): the AI never stalls

### Targets it can beat

`warTarget` scores every eligible target as now (eligibility, border weight, rivals doubled), then:

- **Keeps its current target first.** A target it holds a claim on, or is justifying one on, stays the
  choice while it is still eligible and *within reach* (below). The AI doesn't switch targets halfway
  through damaging relations or justifying a claim.
- **Otherwise picks the best-scored target within reach.** *Within reach* means its side's strength is at
  least `reachShare` (data, proposed 0.75) of what it needs to declare (`ratio` times the target side's
  strength, counted with joining allies as `readyForWar` counts them). Recruiting can close that gap.
- **No target within reach: no target.** It starts no relation damage and no claim on a hopeless target.

### Recruiting toward a lead

In peace, with a target, `recruitMoves` recruits toward `ratio` times the target side's strength instead of
parity with its strongest rival (still capped by manpower, gold, supply and `actionsPerMonth` as now).
Without a target it recruits to parity as now.

### Gold that sits idle

A country whose manpower blocks recruiting while its gold covers more than `idleGoldMonths` (data, proposed
24) months of army upkeep turns that gold into strength by the existing mechanics: mercenaries where its
roster has them, otherwise buildings that raise manpower or the economy (`buildMove`). How it splits that
spending is the builder's call; the test is that Madhyavar's and Shvetapur's thousands of gold are spent
rather than kept.

### Taking back lost land

A country has an **old claim** on another while that other country holds:

- a province the first country held on 1 January 149 (the scenario's start), or
- a province in a region the first country holds a scenario claim on (Muberk's Midland claim covers Midland
  whoever holds it, not only Aidmir).

Old claims are a game rule for every country, the player included (decided by the developer, 2026-12-22): they
go into `hasClaim`, so a player who lost a starting province can declare to take it back without justifying a
claim, and the claim checks in the war commands, war sides and the diplomacy view all see them. Old claims are
worked out from the state, not stored, so they appear and vanish as land changes hands. They:

- count as claims for war: no stability penalty for declaring without one, and no need to justify;
- make the holder count as a **rival** for targeting (so `attacks: rivals` profiles can go after it), unless
  both are in the Federation or on the same side;
- never expire, and survive peace (unlike justified claims, which a peace still wipes);
- show where claims show now (the diplomacy view and the province's claims), for the player's own and for
  others';
- make justifying a claim on a country the player already holds an old claim on refused, as for any claim
  it holds.

Examples: Seirone holding Midland gives Muberk an old claim on Seirone. Free colonies that broke away from
Leon give Leon an old claim on them. Seirone retaking Aravell gives Aidmir an old claim on Seirone. A
province a country conquered during the game is not one it "held at the start", so losing it again gives no
old claim (keeps the web of claims from growing without end).

### Striking when a rival is busy

A target already at war with a third country (not with the AI's side) counts as easier: the AI needs
`busyRatio` (data, proposed 0.75) times its usual ratio to declare on it, and the same discount applies to
*within reach*.

## Part 2 (Phase 18f): stages

### How stages work

Each faction profile in `ai.json` gets an ordered list of **stages**. The first is where a country starts.
A stage can override any of the profile's `friends`, `rivals`, `attacks`, `ratio` and `weights`, and lists
its ways out:

```jsonc
"stages": [
  {
    "id": "repair",
    "ratio": 1.6,
    "next": [
      { "to": "expand", "months": 24, "when": [ /* conditions, all must hold */ ] }
    ]
  },
  {
    "id": "expand",
    "friends": [],
    "rivals": ["aidmir", "leon", "mercia", "eccitia", "kush"],
    "attacks": "rivalsAndNeighbours",
    "ratio": 1.3,
    "next": [ { "to": "repair", "months": 6, "when": [ /* fallen on hard times */ ] } ]
  }
]
```

- The `when` conditions use the event conditions (`Condition` in `src/sim/event-rules.ts`, checked by
  `conditionHolds`), plus the few new kinds below. All must hold.
- `months`: the conditions must hold at every monthly think for that many months running before the stage
  changes. The count resets when they stop holding. This keeps stages from flapping.
- A way back (like Muberk falling back to Repair) is just another `next` entry; there is no automatic return.
- Each country records its stage and how many months its pending change has held. `profileOf` becomes a
  function of the country's stage: the profile's values with the stage's overrides on top.
- A country changing stage is logged in the world log (a new `stageChanged` entry), so the soak can count
  it, and the player hears about it as a headline only when the country is a neighbour or a rival of the
  player (the builder's call between headline and notice, matching how other AI news reaches the player).

New condition kinds, as needed by the stages below (the builder may fold them into existing kinds where one
already fits):

- `goldMonths` (gold covers at least N months of army upkeep);
- `peaceMonths` (no war for at least N months);
- `meterEverywhere` (a regional meter at least N in every region; for Aidmir's legitimacy);
- `countryAtWar` / `countryWeak` (a named country is at war, or its stability or its meter is below N; for
  Seirone watching Aidmir);
- `lostWar` (lost a war within the last N months).

### The stages

The numbers are proposals for the developer to tune; the shape is decided. Federation Dominance gates are 30,
not higher: the AI-run Seirone measured 15 to 40 Dominance by year 10 in the 18c soak, and this phase adds no
new way to raise it.

| Faction | Starts as | Moves on when (held for) | Then |
|---|---|---|---|
| **Muberk** | **Repair**: rivals as now, attacks only rivals, needs a 1.6 lead | stability 50+, gold for 12 months of upkeep, Balance of Power out of its danger band (24 months) | **Expand**: Kush stop being friends and become rivals; attacks rivals and neighbours; needs 1.3. Falls back to Repair after losing a war or below stability 20 (6 months) |
| **Federation members** (Sarga, Dagoria, White Mountain, Ipiron) | **Defensive**: attack no one; fight when attacked or called in | the Federation secure: Seirone's Federation Dominance 30+, or no member at war for 60 months (12 months) | **Assertive**: attack their rivals (Aidmir, Mercia, Eccitia) |
| **Seirone** (AI-run) | **Dominate the Federation**: attacks no one; keeps steering Federation Dominance as now | Dominance 30+ and Aidmir weak: at war with someone else, or stability below 30, or legitimacy below 30 in Aravell (3 months) | **Reclaim Aravell**: Aidmir is the target; Seirone holds an old claim on Aravell (as if it had held it at the start); needs 1.3, discounted while Aidmir is busy |
| | Reclaim Aravell | owns every province of Aravell | **Restored kingdom** (decided by the developer): rivals Aidmir and Mercia; goes after its other neighbours outside the Federation too; needs 1.4 |
| **Aidmir** | **Hold**: as now (legitimacy first, `warFrom` 40) | legitimacy 60+ in every region (12 months) | **Push outward**: attacks neighbours too, not only rivals; back to Hold if legitimacy falls below 30 anywhere (3 months) |
| **Leon** | **Guard the colonies**: as now | bond 60+, or Muberk at war with someone else (3 months) | **Strike back**: Muberk is the target; needs 1.2 while Muberk is busy |
| **Mercia** | **Raider**: as now | a mainland power (Aidmir, Muberk, Leon, Seirone) at war (1 month) | **Opportunist**: declares its own war on a rival busy in another war (Leon first, for its colonies), with the busy discount; back to Raider when no mainland war is on (6 months) |
| **Kush kingdoms** | by temperament, as now | owns every province of its Kush region (6 months) | **Unifier**: every other Kush kingdom becomes a rival; attacks rivals and neighbours |

Seirone's old claim on Aravell in Reclaim Aravell is the one claim a stage grants; the builder may model it as
a stage field (`claims: ["aravell"]`, regions the country holds old claims on while in that stage) rather
than a special case.

### What the player sees

The diplomacy view of an AI country shows its stage: one line, the stage's name with a one-sentence
description in a tooltip (for example "Expanding: Muberk is strong again and looking for land."). Old claims
show as claims, marked as old ones. A wiki article on the AI's aims covers stages and old claims, linked from
the diplomacy and claims articles (the base-pack test checks the links).

## How it's measured

- **The developer's save** (`~/.config/crowns-and-oaths/saves/save-aefe915d50c9af6f.crowns`, Seirone,
  20 July 190; measured by a one-off script loading it through `decodeSave`, never committed): from
  20 July 190, ten years headless should give wars from Muberk and from Kush kingdoms that change land,
  where today it gives two Mercia raids.
- **The soak** (`src/data/content/ai-soak.test.ts`, 50 years with `SOAK=1`), new checks for every seed:
  - in years 30 to 50, at least 3 wars between AI countries, and at least one changes land;
  - every faction in the stage table reaches its second stage in at least one seed;
  - no country changes stage more than 6 times in 50 years (no flapping);
  - every existing check still passes (wars end within 15 years, no lasting debt, no broke armies, the
    Federation and navy checks).
- Unit tests for each rule: fallback targets, recruiting toward the lead, idle gold, old claims (including
  the player holding Midland, and the player's own old claim letting it declare without justifying), the busy discount, stage changes and their `months` hold, and the saved stage.

## Delivery

Two PRs, each its own plan, on branches `phase-18/living-ai` (18e, Part 1) and `phase-18/ai-stages` (18f,
Part 2). Part 1 alone fixes the quiet late game; Part 2 builds on it. Docs: `docs/design/16-ai.md` gets "As
built in Phase 18e" and "18f" sections, the goal profiles table is updated, and the roadmap's Phase 18 row
lists 18e and 18f.

## Left to the builder

- How `warTarget`'s ranking and the *within reach* test are factored, and how the current target is
  remembered (claims already mark it).
- How idle gold is split between mercenaries and buildings.
- Exact new condition kinds, folded into existing ones where they fit; "any of" conditions as several `next`
  entries.
- A stage's `attacks` overrides a Kush temperament's.
- Whether stage news is a headline or a notice.
- All numbers marked proposed, within the anti-goals; the soak decides.
