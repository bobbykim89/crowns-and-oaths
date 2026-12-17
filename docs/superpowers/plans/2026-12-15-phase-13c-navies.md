# Phase 13c: Navies for Everyone Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open the navy to every country and give the AI its fleets, as the spec's 13c rules lay out.
- Every country gets its own naval dominance.
- Pirates prey on every country's sea routes.
- Admirals and ship replacements work for every country.
- The AI builds warships within a navy budget. It patrols its routes, convoys its best route and raids enemy shores in war, and it lands armies where no land path reaches the enemy.
- Mercia raids its neighbours in peace, and the world log records raids.

**Architecture:** Three systems that today are the player's alone change their state shape:
- dominance (`navy.dominance` becomes per country);
- admiral candidates (`navy.admiralCandidates` becomes per country);
- replacements (`replacementsDay` runs for every port's owner).

Pirates (`pirates.ts`) read every country's routes and fight every country's ships. The AI gains two files, each listing ordinary commands that go through `applyCommand`, as 13a's and 13b's steps do:
- `ai-navy.ts`: the navy budget, ship targets, admirals and the navy crisis.
- `ai-fleets.ts`: the fleets' jobs and Mercia's raiding season.

Landings for AI armies go in `ai-landings.ts`, called from 13a's `armyOrder`.

**Tech Stack:** TypeScript, React, Vitest, Playwright, Zod (via `src/data/zod.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-14-phase-13-ai-design.md`. The sections that apply:
- Intent;
- Goals 13c;
- "Rules: navies (13c)";
- The AI's turn (crisis first: debt from warships lands here);
- "Commanders and admirals for everyone" (admirals in 13c);
- Notices and the world log (raids);
- Testing (the 13c soak and speed);
- Docs to update.

**Design sources:**
- `docs/design/12-navy.md`: the "As built" sections of Phases 10a, 10b, 10c and 12a, which define what 13c opens to everyone.
- `docs/design/16-ai.md`: "As built in Phase 13a" and "As built in Phase 13b", which 13c extends.

## Global Constraints

- **Headless rules:** `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`. Rules take their data as arguments, and randomness comes only from `src/sim/dice.ts`.
- **Data, not code:** every AI number is a tuning value in `content/base/common/ai.json`, never in code. Amounts are `Fixed` (millionths).
- **Visible text:** every string the player reads is a localization key in `content/base/localization/en/`, named in `src/ui/text-keys.ts`.
- **Zod and TDD:** `import { z } from '../zod'`. Each step's test is written and seen to fail before the code.
- **Same rules (spec):** the AI acts only through `applyCommand`, so it is refused exactly as the player is. It never gets resources, discounts or knowledge the player doesn't.
- **Dominance (spec):** dominance is kept for every country with fleets at sea, per sea zone, by the existing rule. It is stored only for zones a country has sailed (sparse). Landings, convoys and the colonial link read the right country's dominance.
- **Pirates (spec):** pirates roll on every country's moving sea routes where that country's dominance is below 50, under the existing caps per body of water, and they fight any country's ships.
- **The AI's fleets (spec):**
  - It builds toward its profile's navy share of income (Leon, Mercia and Muberk high).
  - It patrols the zones of its routes, convoys its most valuable route and raids enemy shores in war.
  - It lands armies where land paths don't reach the enemy.
  - Ship replacements run for every country.
- **Admirals (spec):** admiral candidates roll for every country. An AI hires the best one it can afford for its largest fleet.
- **Mercia's raids (spec):** Mercia's `raids` habit sends a fleet to raid a neighbour's shore in peace, under the peacetime raid rules of Phase 12a. The target is the neighbour the profile likes least. The raided country's relations and notices follow those rules.
- **The world log (spec):** it records raids. Notices follow 13a's rule: a notice only for what touches the player.
- **Anti-goals (spec):**
  - No rubber band.
  - No frozen or bankrupt AI. Since 13b, the soak has excused debt from warships alone; 13c's crisis sheds warships, so the excuse goes.
  - No slow game: a year of the base game with every AI acting stays under the 2-second test limit. On CI the limit is `max(2 s, 3 × the year without the AI)`, and 13b left about 15% of headroom. Measure after Tasks 2, 3 and 6.

## Decisions this plan makes (for the developer to check)

1. **Wars are still declared only on targets reachable by land.**
   - Landings serve wars the AI is already in, such as a war it was called into as an ally, or a declaration from across the sea.
   - The reason is the war count. Your 2026-12-15 note asks that 13b and 13d make wars rarer. Mercia is an island, so every country that names it a rival reaches it only by sea, and so do all of Mercia's own rivals. Opening sea targets would add wars on Mercia that today can't start.
   - Mercia's fight with its neighbours is its raids.
2. **With the AI on, AI fleets leave their stations.**
   - Today a standing fleet holds its station, and `stationDay` sails it back whenever it is idle, which would pull a patrol off its beat.
   - With the AI on, `stationDay` leaves AI countries' fleets alone, and the AI places them. With the AI off (tests, a still world), stations stay as they are.
3. **New profile fields.**

   | Field | What it means | Values |
   |---|---|---|
   | `navySharePercent` | Share of income its warships' gold and admirals' salaries stay within | leon 15, mercia 15, muberk 12, seirone 10, federation 10, aidmir 8, kush 8, defensive 5, rebel_state 0 |
   | `guardsColonialLanes` | Its patrol adds the scenario's `colonialLanes` | leon true, the rest false |
   | `habits.raids` | `{ months: number[] }`: the months of the year it raids in peace | mercia `{ months: [4, 5, 6] }`, the rest none |

   The `navy` block in `ai.json` adds `readyPercent` 50 and `splitFrom` 6:
   - `readyPercent`: a fleet takes a job only at 50% or more of its full hull and of its maximum morale.
   - `splitFrom`: an idle fleet of 6 or more ships splits to staff a job no other fleet can take.
4. **Ships.**
   - The AI builds only caravels and carracks. It orders a carrack while it has at least one caravel per carrack, and otherwise a caravel. That ratio is the one at which carracks escape the galley penalty.
   - Galleys are left out: they can't sail the deep sea, and a patrol through deep water would refuse them.
   - It builds through its home port's replacement **targets** (`setShipTarget`), so losses are replaced by the existing replacement rule.
   - It builds no navy buildings. Every AI fleet's home port already has a shipyard and a military port, and a country without a military port keeps no navy.
5. **The pirates' chance in a zone** crossed by several countries' routes uses the **highest** dominance among those countries. A zone that anyone patrols draws fewer pirates. The existing caps (one fleet a zone, one per 10 zones of a body of water) are unchanged.
6. **Raid logging.**
   - A raid is logged once per operation and victim, on the day it first takes something from that victim.
   - The player gets a notice when the raid touches them, by 13a's rule, applied to the raider and the victim.
   - The player's own raids are logged without a notice, as 13b does for the player's own treaties.
7. **The navy crisis.** It applies when the country is in debt, or when its gold can't carry `reserveMonths` of navy spending, and that spending is over its navy budget. In that case the AI:
   - sets its port targets to what it keeps;
   - dismisses admirals leading no fleet;
   - scraps or decommissions docked warships, costliest first, until spending fits the budget;
   - sends every other fleet not in a battle home, so a later think can shed its ships.
8. **Where an AI army lands.** At war with nothing to besiege by land, it picks the enemy shore province it would most like to besiege (capital first, then weight), reached by a sea path from its own shore.
   - It lands only when its merchant fleet carries the army and no hostile fleet stands in the voyage's zones.
   - An army too big for the transports splits until it fits.
   - An army not on its own shore marches to the nearest own shore province from which such a voyage starts.

## Review Focus

1. **A port that changes hands** while it holds replacement targets. The new owner must never inherit the old owner's orders. Task 4 pins this.
2. **Pirates and the player.** A pirate fleet that spawned for an AI's route fights the player's fleets too. The player hears only of pirates on their own routes and of their own lost cargo, never of an AI's losses. Task 3 pins this.
3. **A landing that can't go:** not enough transports, a hostile fleet in the voyage's zones, an army already at sea, or a target taken while it sails. The AI issues no command the rules would refuse, and it never throws. Task 8 pins this.
4. **A damaged, fighting or retreating fleet.** It takes no job, the AI never orders it, and a fleet already on a job is left on it. Task 6 pins this.
5. **A country with no military port or no fleet** (the inland Kush kingdoms, the Black Forest, a woken dormant country). Every navy step issues nothing for it and never throws. Task 5 pins this.

---

## File structure

| File | Responsibility |
|---|---|
| `content/base/common/ai.json`, `src/data/content/ai-schemas.ts`, `ai-content.ts`, `src/sim/ai-rules.ts`, `src/sim/test-rules.ts`, `src/data/content/test-pack.ts` | The 13c profile fields and the `navy` numbers |
| `src/sim/dominance.ts`, `navy.ts`, `landings.ts`, `meters.ts`, `tasks.ts`, `event-effects.ts`, `src/ui/fleet-view.ts`, `src/ui/App.tsx` | Dominance per country, and every reader asking for the right country |
| `src/sim/pirates.ts` | Pirate waters, chances, battles and sinkings for every country's routes |
| `src/sim/admirals.ts`, `navy-commands.ts`, `navy-day.ts`, `ownership.ts`, `src/ui/navy-view.ts` | Admiral candidates per country, replacements for every port owner, targets cleared on cession, stations left to the AI |
| `src/sim/ai-navy.ts` (new) | `navyBudget`, `navySpending`, `homePort`, `navySettingMoves`, `shipMove`, `admiralMove`, `navyCrisisMoves` |
| `src/sim/ai-fleets.ts` (new) | `fleetReady`, `patrolZones`, `raidZone`, `fleetMoves`, Mercia's season |
| `src/sim/operations-day.ts`, `navy.ts` (`Operation.victims`), `world-log.ts`, `src/ui/world-log-view.ts` | `raidYield`; the `raid` log entry and its notice |
| `src/sim/ai-landings.ts` (new), `ai-armies.ts` | `landingOrder`, called from `armyOrder` |
| `src/sim/ai.ts` | The think: navy crisis, the navy setting, fleets' jobs, ships and admirals |
| `src/data/content/ai-soak.test.ts`, docs, wiki | The 13c soak, the speed, the docs |

---

### Task 1: Profile fields and numbers for 13c

**Files:**
- Modify: `content/base/common/ai.json`, `src/data/content/ai-schemas.ts`, `src/data/content/ai-content.ts`, `src/sim/ai-rules.ts`, `src/sim/test-rules.ts`, `src/data/content/test-pack.ts`
- Test: `src/data/content/ai-content.test.ts`

**Interfaces:**
- Produces:
  - `AiProfile` gains `navyShare: Fixed` (from `navySharePercent`), `guardsColonialLanes: boolean` and `habits: { raids?: { months: readonly number[] } }`.
  - `AiRules` gains `navy: { ready: Fixed; splitFrom: number }` (`ready` from `readyPercent`).

- [ ] **Step 1: Write the failing test** `'ai.json gives each profile its navy share, lanes and habits'`:
  - `profileOf(rules, 'leon')` matches `{ navyShare: percent(15), guardsColonialLanes: true, habits: {} }`.
  - `profileOf(rules, 'mercia').habits` equals `{ raids: { months: [4, 5, 6] } }`.
  - `rules.ai.navy` equals `{ ready: percent(50), splitFrom: 6 }`.
  - A schema test: a raid month outside the calendar's months (1..12 in the base calendar) is reported.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/ai-content.test.ts`. Expected: FAIL, the fields are undefined.
- [ ] **Step 3: Implement.** Add the fields to the schema (`habits` defaults to `{}`) and the values from Decision 3 to `ai.json`. Give the test AI rules `navyShare: percent(10)`, `guardsColonialLanes: false`, `habits: {}` and `navy: { ready: percent(50), splitFrom: 6 }`.
- [ ] **Step 4: Run** the content tests and `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ai): profile navy share, colonial lanes and the raids habit`.

### Task 2: Dominance for every country

**Files:**
- Modify: `src/sim/dominance.ts`, `src/sim/navy.ts` (`NavyState.dominance`), `src/sim/landings.ts`, `src/sim/meters.ts`, `src/sim/tasks.ts`, `src/sim/event-effects.ts`, `src/sim/pirates.ts` (its one read, until Task 3), `src/ui/fleet-view.ts`, `src/ui/App.tsx`
- Test: `src/sim/dominance.test.ts`, `src/sim/landings.test.ts`, `src/sim/colonies.test.ts`

**Interfaces:**
- Produces:
  - `NavyState.dominance: Readonly<Record<string, Readonly<Record<string, Fixed>>>>`, keyed country → zone. A country or zone missing means 0.
  - `dominanceOf(state: GameState, country: string, zone: string): Fixed`.
  - `landingPath(state, rules, country: string, from, to)`: the country argument is new.
  - `laneDominance(state, rules, country: string)`.

- [ ] **Step 1: Write the failing tests** in `dominance.test.ts`:
  - `'every country with a fleet at sea gains dominance in its zone'`: with no player (`newGame(rules, 1, null)`), south's fleet in `south_sea` makes `dominanceOf(s, 'south', 'south_sea')` 5 after a day.
  - `'two countries at war in one zone each hold their own share'`: north and south each have fleets in `north_deep`. Each one's dominance moves toward 100 × its power ÷ the sum of both powers.
  - `'dominance is kept only where a country has sailed'`: after north's fleet sails `north_sea` → `north_deep`, `Object.keys(s.navy.dominance.north)` lists those two zones, and `s.navy.dominance.south` is undefined.
  - Adapt the existing dominance tests to `dominanceOf(s, 'north', zone)`.
- [ ] **Step 2: Write the failing readers' tests:**
  - `landings.test.ts`: `'a landing follows its own country's dominance, not the player's'`. South lands with north as the player, and the path takes the zone where south's dominance is higher.
  - `landings.test.ts`: `'landing support counts its own country's dominance'`.
  - `colonies.test.ts`: `'the colonial link reads the meter country's dominance'`. `laneDominance(s, rules, 'south')` averages south's lanes.
- [ ] **Step 3: Run** the three files. Expected: FAIL. `dominanceOf` takes no country, and the player's map is flat.
- [ ] **Step 4: Implement.**
  - `dominanceDay` loops over the countries that hold a dominance record or have fleets at sea, pirates excluded, in `rules.countries` order. Each one runs the existing rule, with `navalHostile(state, country, other)` deciding who is hostile.
  - A country whose zones all fall to 0 is dropped.
  - Each reader asks for its own country: the landing army's country, the support fleet's country, the task's country, the pirate invasion's country (drop its `state.player === country` gate; the dominance is now that country's own), and the meter's country.
  - The UI asks for the player's: the F4 map mode and the zone tooltip.
  - Convoys read no dominance today, so nothing changes there.
- [ ] **Step 5: Run** the touched sim and UI test files, then `pnpm typecheck`. Expected: PASS.
- [ ] **Step 6: Check the speed:** `pnpm vitest run src/data/content/base-pack.test.ts -t "every AI acting"`. Expected: PASS. Note the seconds in the ledger.
- [ ] **Step 7: Commit** `feat(navy): dominance for every country`.

### Task 3: Pirates on every country's routes

**Files:**
- Modify: `src/sim/pirates.ts`, `src/sim/navy.ts` (the `PIRATES` doc)
- Test: `src/sim/pirates.test.ts`

**Interfaces:**
- Produces:
  - `navalHostile(state, a, b)`: pirates against any country's fleets.
  - `pirateWaters(state, rules): { zone: string; owners: readonly string[] }[]`, in map order: the zones of every country's moving sea routes, each with the owners whose routes cross it.

- [ ] **Step 1: Write the failing tests:**
  - `'pirates fight every country's fleets'`: `navalHostile(s, PIRATES, 'south')` is true with north as the player. Pirates against pirates is false.
  - `'pirates roll on an AI country's sea routes'`: south owns the only sea route, and north (the player) has none. On the 1st, with the dice forced (as the existing spawn tests do), a pirate fleet spawns in a zone of south's route. The player gets no `piratesAppeared` notice.
  - `'a zone crossed by several countries' routes rolls by the highest dominance there'`: north's dominance is 60 and south's is 10 in one zone, and both have routes through it. No spawn there.
  - `'pirates sink the cargo of the route with the most capacity through their zone, whoever owns it'`: south's merchant fleet loses a caravel, and the Pirates line is charged to south. No `piratesSank` notice reaches the player.
  - `'the player hears only of pirates on their own routes'`: a spawn in a zone of north's route notifies north.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/pirates.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `navalHostile`: `if (pa || pb) return pa !== pb`.
  - `spawnPiratesDay` runs with or without a player. It rolls per zone of `pirateWaters`, using `spawnChance(rules, max over owners of dominanceOf(s, owner, zone))`. It notifies the player only when the player is one of the zone's owners.
  - `sinkCargoDay`'s `routeThrough` considers every owner's running sea route. Sinking comes out of the route owner's merchant fleet, and the notice goes only to the player, for the player's own losses.
  - Compute each route's `seaRouteZones` once per call, not once per zone. It isn't cached, and this runs over every route now.
- [ ] **Step 4: Run** the pirates, naval battle and navy day tests. Expected: PASS.
- [ ] **Step 5: Check the speed** as in Task 2. Expected: PASS. Note the seconds.
- [ ] **Step 6: Commit** `feat(navy): pirates on every country's routes`.

### Task 4: Admirals, replacements and stations for every country

**Files:**
- Modify: `src/sim/admirals.ts`, `src/sim/navy.ts` (`admiralCandidates`), `src/sim/navy-commands.ts` (hire), `src/sim/navy-day.ts` (`replacementsDay`, `stationDay`), `src/sim/ownership.ts` (`cedeProvince`), `src/ui/navy-view.ts`
- Test: `src/sim/admirals.test.ts`, `src/sim/navy.test.ts`, `src/sim/ownership.test.ts`

**Interfaces:**
- Produces:
  - `NavyState.admiralCandidates: Readonly<Record<string, readonly Commander[]>>`.
  - `rollAdmirals` rolls for every landed country, the player first, as `rollCommanders` does.
  - `hireAdmiral` takes the candidate from `admiralCandidates[country]`.

- [ ] **Step 1: Write the failing tests:**
  - `admirals.test.ts`: `'every landed country gets three admiral candidates, the player's rolled first'`. With north as the player, north's candidates equal those of the same seed with south absent.
  - `admirals.test.ts`: `'an AI country hires an admiral from its own candidates'`. `applyCommand(s, rules, 'south', { type: 'hireAdmiral', candidate })` succeeds. Hiring north's candidate as south is refused ("noCandidate").
  - `navy.test.ts`: `'an AI country's port orders replacements below its target'`. South sets a caravel target of 1 at its military port and has no caravel there. `replacementsDay` places a replacement order paid by south.
  - `ownership.test.ts`: `'a ceded port drops its ship targets and their wait'`. After `cedeProvince(s, rules, 'e', 'south')`, `s.navy.targets.e` and `s.navy.waiting.e` are undefined, and no order follows the next day.
  - `navy.test.ts`: `'with the AI on, an AI fleet off its station stays where it is'`. With the AI off, the same fleet sails back to its station (the existing test, kept).
- [ ] **Step 2: Run** the three files. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `replacementsDay` uses each port's owner in place of the player, and returns without a player. The "ship finished" notice is unchanged: it goes to the player for the player's own ships.
  - `cedeProvince` deletes the port's `targets` and `waiting` entries.
  - `stationDay` skips a fleet whose country is in `aiCountries(state, rules)` while `state.ai`. To keep imports one-way, pass the set in from `navyDay`, or test `state.ai && country !== state.player`.
  - The Navy panel reads `admiralCandidates[player] ?? []`.
- [ ] **Step 4: Run** the touched files, the UI navy tests and `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(navy): admirals, replacements and stations for every country`.

### Task 5: The AI's navy budget, ships, admirals and crisis

**Files:**
- Create: `src/sim/ai-navy.ts`, `src/sim/ai-navy.test.ts`
- Modify: `src/sim/ai.ts`, `src/sim/index.ts`

**Interfaces:**
- Consumes: Task 1's `navyShare`, Task 4's per-country candidates and replacements, 13a's `incomeOf` and `reserveMonths`, and 13b's `expensesOf`.
- Produces:
  - `navyBudget(state, rules, country): Fixed`: `navyShare` × `incomeOf`.
  - `navySpending(state, rules, country): Fixed`: a month of its warships' gold (`warshipGold` over ships in fleets, refits and replacement orders) plus its admirals' salaries.
  - `homePort(state, rules, country): string | null`: the military port it owns (no `portProblem`) with a shipyard that the most of its warships call home. Ties go by map order, and it is null when there is none.
  - `navySettingMoves(state, rules, country): Command[]`: at the home port, `setShipTarget` raises each type's target to the warships calling it home, when that differs.
  - `shipMove(state, rules, country): Command | null`: raises one target by 1, carrack or caravel by Decision 4. It does so only while spending plus the new ship's `warshipGold` stays within the budget, the port has room (`portCapacity`), and gold covers `reserveMonths` × `expensesOf` plus the ship's gold cost.
  - `admiralMove(state, rules, country): Command | null`. It assigns an idle admiral to its largest fleet without one. Failing that, it hires the best candidate (offense + defense, ties by order) when its largest fleet has no admiral, the salary keeps spending within the budget, and gold covers the reserve.
  - `navyCrisisMoves(state, rules, country): Command[]`, by Decision 7.

- [ ] **Step 1: Write the failing tests** in `ai-navy.test.ts`. Use `withSeaLane()`, south as an AI with a military port, and `addFleet`.
  - `'the budget is the navy share of income; spending counts warships and admirals'`.
  - `'the home port is the military port most of its warships call home'`. A country with no military port gets null, and every navy step returns nothing for it (Review Focus 5).
  - `'the AI keeps its fleet: targets rise to the ships it has'`. Two caravels home at its port with no target give `setShipTarget` caravel 2.
  - `'within its budget and reserve it orders a carrack once it has a caravel per carrack, else a caravel'`.
  - `'over its budget, or short of its reserve, it orders no ship'`.
  - `'it hires the best admiral it can afford for its largest fleet, and assigns an idle one first'`.
  - `'in debt over its navy budget it stops replacements, dismisses idle admirals and sheds docked warships, costliest first'`. Expect `setShipTarget` to the kept count, `dismissAdmiral`, then `scrapShip` for a galley and `decommissionShip` for a carrack before a caravel. Fleets at sea get `moveFleet` home.
  - `ai.test.ts`: `'a think runs the navy crisis, the navy setting, then ships and admirals one each'`. Give south a navy that triggers each step, and assert the commands land in that order.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/ai-navy.test.ts src/sim/ai.test.ts`. Expected: FAIL, the module is missing.
- [ ] **Step 3: Implement** `ai-navy.ts`. In `ai.ts`:
  - append `navyCrisisMoves` to the crisis;
  - add `navySettingMoves` to the settings;
  - append `shipMove` and `admiralMove` to `ONE_EACH`.
- [ ] **Step 4: Run** the AI tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ai): navy budget, ships, admirals and the navy crisis`.

### Task 6: The AI's fleets at work

**Files:**
- Create: `src/sim/ai-fleets.ts`, `src/sim/ai-fleets.test.ts`
- Modify: `src/sim/operations-day.ts` (extract `raidYield`), `src/sim/ai.ts`, `src/sim/index.ts`

**Interfaces:**
- Consumes: Task 5's `homePort`, Task 1's `navy` numbers, and the operation commands (`startPatrol`, `startConvoy`, `startRaid`, `joinOperation`, `endOperation`, `splitFleet`).
- Produces:
  - `raidYield(state, rules, raider, zone): Fixed`: what one day of raiding `zone` would take, gold plus food at its trade value. `raidDay`'s own arithmetic is extracted into it.
  - `fleetReady(state, rules, fleet): boolean`. The fleet is not in a battle, not retreating and on no operation, and holds at least `navy.ready` of its full hull and of `maxFleetMorale`.
  - `patrolZones(state, rules, country): string[]`, in map order: the zones of its moving sea routes, plus `rules.start.colonialLanes` for `guardsColonialLanes`.
  - `raidZone(state, rules, country): string | null`. Among zones of its home port's body of water touching a shore it may raid (`enemyShore`), it takes the highest `raidYield` not held by a hostile fleet stronger than its strongest ready fleet (by `navalPower`). Ties go by map order. In peace it is null, except in Task 7's season.
  - `fleetMoves(state, rules, country): Command[]`.

- [ ] **Step 1: Write the failing tests** in `ai-fleets.test.ts`:
  - `'a damaged, fighting, retreating or busy fleet takes no job'` (Review Focus 4).
  - `'in peace a ready fleet convoys its country's most valuable sea route'`.
  - `'a second ready fleet patrols the zones of its sea routes'`.
  - `'Leon's patrol adds the colonial lanes'`: a profile with `guardsColonialLanes`.
  - `'at war a ready fleet raids the enemy shore that yields most'`, and `'it skips a zone held by a stronger hostile fleet'`.
  - `'an idle fleet of six ships splits when a job has no fleet'`, and `'a fleet of five does not'`.
  - `'a patrol whose zones no longer match its routes ends'`.
  - `'a fleet whose order is refused tries the next job'`: a galley fleet refused a deep patrol takes the convoy.
  - `'with no job left, extra ready fleets join the patrol, else stay'`.
  - `operations-day.test.ts`: `'raidYield is what raidDay takes in a day'`.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/ai-fleets.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `fleetMoves`.** Each think:
  1. End its patrol when `patrolZones` changed.
  2. Make the wanted jobs, in order:
     - a raid on `raidZone` when it is not null;
     - a convoy on its running sea route with the most `monthlyCapacity`;
     - a patrol of `patrolZones`, when not empty.
     A job already staffed counts as done.
  3. Give each ready idle fleet, in fleet-number order, the first unstaffed job its command is accepted for. It tries the job with `commandRefusal` first, so a refusal moves on to the next job.
  4. Remaining ready fleets join the patrol, else the raid, else stay.
  5. When a job is still unstaffed and a ready idle fleet has `splitFrom` ships or more, it splits that fleet. The next think staffs the job.

  In `ai.ts`, issue `fleetMoves` after the capped steps, outside `actionsPerMonth`. Fleets are one country's standing jobs, like 13b's settings.
- [ ] **Step 4: Run** the AI and operations tests. Expected: PASS.
- [ ] **Step 5: Check the speed** as in Task 2. Expected: PASS. Note the seconds.
- [ ] **Step 6: Commit** `feat(ai): fleets patrol, convoy and raid`.

### Task 7: Mercia's raiding season and raids in the world log

**Files:**
- Modify: `src/sim/ai-fleets.ts`, `src/sim/navy.ts` (`Operation.victims`), `src/sim/operations-day.ts`, `src/sim/world-log.ts`, `src/ui/world-log-view.ts`, `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/sim/ai-fleets.test.ts`, `src/sim/operations-day.test.ts`, `src/ui/world-log-view.test.ts`

**Interfaces:**
- Produces:
  - `Operation.victims: readonly string[]`: everyone the operation has taken from, over its whole life. It starts empty.
  - `LogEntry` gains `{ kind: 'raid'; raider: string; victim: string; zone: string }`.
  - `raidZone` in peace, for a profile with `habits.raids`, in a month listed in `months` (`fromDayNumber(...).month`). Among countries it may raid at peace (`mayRaid`) whose shore touches its home port's body of water, it targets the one with the lowest relationship, ties by country list order. The zone is that victim's highest `raidYield`.

- [ ] **Step 1: Write the failing tests:**
  - `'in its raiding months Mercia sends a fleet to raid the neighbour it likes least'`: Mercia's profile in the test rules, two raidable neighbours, the lower relation chosen.
  - `'out of season the peace raid ends and no new one starts'`.
  - `'Mercia never raids a country it holds a treaty with beyond an embassy'` (Phase 12a's rule).
  - `operations-day.test.ts`: `'a raid is logged once per victim, on the day it first takes from them'`. Two days of raiding give one entry, and a new victim gives a second.
  - `'a raid on the player's shore is a notice; the player's own raid is logged without one'`.
  - `world-log-view.test.ts`: `'a raid reads "Mercia raided the shores of Muberk off <zone>"'`.
- [ ] **Step 2: Run** the three files. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - When `raidDay` adds a victim to `took` and the victim is not in the operation's `victims`, it adds it there and calls `withNews(s, rules, entry, [raider, victim])`. For the player's own raids it calls `withLog` instead.
  - Localize `ui.log.raid` as `'{raider} raided the shores of {victim} off {zone}'`, named in `text-keys.ts`.
- [ ] **Step 4: Run** the touched files and the text-key test. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ai): Mercia's raiding season; raids in the world log`.

### Task 8: AI armies land across the sea

**Files:**
- Create: `src/sim/ai-landings.ts`, `src/sim/ai-landings.test.ts`
- Modify: `src/sim/ai-armies.ts` (`armyOrder`)

**Interfaces:**
- Consumes: Task 2's `landingPath(state, rules, country, from, to)`, `landingProblem`, `cargoNeeded`, `cargoOf`, and 13a's `reach`, `strengthIn` and `siegeTarget` ordering.
- Produces: `landingOrder(state, rules, army, steps: Map<string, number>): Command | null`, by Decision 8. `armyOrder` calls it at war when `siegeTarget` is null, before standing.

- [ ] **Step 1: Write the failing tests** in `ai-landings.test.ts`. Use `withSeaLane()`: north holds e on the north sea and south holds c on the south sea, with no land path between them for the test.
  - `'at war with no land path, an army on its own shore lands at the enemy's best shore province'`: a `landArmy` to c.
  - `'an army off its shore marches to its nearest shore province first'`: a `moveArmy`.
  - `'an army too big for its transports splits'`, and `'a one-regiment army too big stands'`.
  - `'no landing while a hostile fleet stands in the voyage's zones'`.
  - `'no landing on a province held by a stronger enemy army'`.
  - `'an army at sea or in battle gets no landing order'`, and `'with a land path, it marches as before'`.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/ai-landings.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `landingOrder`. Choose the target by `siegeTarget`'s order (capital, weight, fewest zones), among enemy shore provinces with a `landingPath` from one of its own shore provinces. Check `landingProblem` before issuing `landArmy`, so the AI issues only commands the rules accept.
- [ ] **Step 4: Run** the AI army and landing tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ai): armies land where no land path reaches the enemy`.

### Task 9: The soak, the speed and the docs

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`, `docs/design/12-navy.md` (As built in Phase 13c), `docs/design/16-ai.md` (As built in Phase 13c), `docs/design/roadmap.md`, and the wiki: `content/base/wiki/en/the-ai.md`, `naval-dominance.md`, `pirates.md`, `admirals.md`, `operations.md`, `world-log.md`

- [ ] **Step 1: Write the failing soak assertions** `'seed %i: AI navies sail, Mercia raids and pirates find AI routes'`:
  - **Fleets at sea:** on at least half of the 1sts of the month, Leon and Mercia each have a fleet not docked.
  - **Mercia raids:** every full 5-year window of the run has at least one day on which `navy.raided` holds a Mercian record with a victim.
  - **Pirates:** at least one pirate fleet appears in a zone of an AI country's sea route. Track new `PIRATES` fleets daily against `pirateWaters`.
  - **Debt:** remove the excuse for "debt from warships alone" from the debt rule, and keep the other excuses.
  - Keep the 13a and 13b assertions.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/ai-soak.test.ts`, then `pnpm test:soak`. Expected: PASS. A failure is tuning (Decision 3's shares or the `navy` numbers): ledger it as a ruling and settle it in data.
- [ ] **Step 3: Check the speed:** `pnpm vitest run src/data/content/base-pack.test.ts -t "every AI acting"` passes. Note the seconds, and the ratio to the run without the AI.
- [ ] **Step 4: Measure war frequency** (your 2026-12-15 note), with a temporary probe that is deleted afterwards. Run seeds 1 and 2 for 20 years. Record wars declared and the Kush-on-Kush share against 13b's numbers in `16-ai.md`: seed 1 had 20 (7), seed 2 had 13 (5). Report this in the final message; it is not asserted.
- [ ] **Step 5: Write the docs.**
  - `12-navy.md` "As built in Phase 13c": dominance per country, pirates for everyone, admirals and replacements for everyone, stations with the AI on.
  - `16-ai.md` "As built in Phase 13c": the navy budget, ships, admirals, the fleets' jobs, Mercia's season, landings, the crisis addition and the speed.
  - Mark 13c built in `roadmap.md`.
  - Wiki: explain how other countries' fleets and pirates now behave, and what a raid on your shore looks like.
- [ ] **Step 6: Run the ready check:** `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`, then `pnpm test:soak`. Expected: all pass.
- [ ] **Step 7: Commit** `test(ai): the 13c soak; docs for navies for everyone`.
