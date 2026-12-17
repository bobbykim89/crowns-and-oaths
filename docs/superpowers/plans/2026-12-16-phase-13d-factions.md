# Phase 13d: Factions for Everyone Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every faction's mechanics run for AI countries, and the AI plays them by its goal profile, as the spec's 13d rules lay out.
- Meters, triggers, tasks, rebels, great revolts, emigration, coal and colonization run for every country that holds them.
- Faction events and decisions lose their `isPlayer` condition. The AI answers events by scoring each option and takes decisions at its think.
- Per faction: Aidmir suppresses and pardons, Seirone bribes and reclaims Aravell, Leon explores, settles and invests, Mercia runs Raiders, Estrangement and the Council's orders, Muberk keeps the Balance near 50, and each Kush kingdom plays its temperament.
- Estrangement is built.

**Architecture:**
- The faction systems lose their `state.player` gates. Their notices stay the player's own, and news of other countries goes to the world log (`withNews`, as 13a-13c do).
- The AI gains three files, each listing ordinary commands that go through `applyCommand` or choosing options the rules already offer:
  - `ai-choices.ts`: the option scorer for events and decisions;
  - `ai-factions.ts`: the decision step, the meter crisis and the Kush temperaments;
  - `ai-colonies.ts`: Leon's exploring and settling.
- `fireEvent` asks `ai-choices.ts` for an AI country's option when the AI is on. With it off, other countries take the default, as they have since Phase 7.

**Tech Stack:** TypeScript, React, Vitest, Playwright, Zod (via `src/data/zod.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-14-phase-13-ai-design.md`. The sections that apply:
- Intent;
- Goals 13d;
- "Rules: factions (13d)";
- The AI's turn (crisis first: a meter in its breaking band);
- Goal profiles (weights, habits: `temperament`);
- Notices and the world log (great revolts, colonies settled, committing decisions);
- Testing (the 13d soak and speed);
- Docs to update.

**Design sources:**
- `docs/design/15-faction-mechanics.md`: "As built in Phase 12a" to "12d", which define the systems 13d opens to everyone.
- `docs/design/14-events-decisions.md`: Mercia (Estrangement) and the "As built" sections.
- `docs/design/16-ai.md`: "Goal profiles", "Event choices" and "As built in Phase 13a" to "13c", which 13d extends.

## Global Constraints

- **Headless rules:** `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`. Rules take their data as arguments, and randomness comes only from `src/sim/dice.ts`.
- **Data, not code:** every AI number is a tuning value in `content/base/common/ai.json`; every event and decision is content. Amounts are `Fixed` (millionths).
- **Visible text:** every string the player reads is a localization key in `content/base/localization/en/`, named in `src/ui/text-keys.ts`. A new log entry or notice needs its line.
- **Zod and TDD:** `import { z } from '../zod'`. Each step's test is written and seen to fail before the code.
- **Same rules (spec):** the AI acts only through `applyCommand` and the options the rules offer it, so it is refused exactly as the player is. No rubber band: no resources, discounts or knowledge the player lacks. The scorer reads an option's stated chances, never the dice it will roll.
- **Character first (spec):** the AI plays its faction's character, then its best move.
- **No flood (spec):** a notice only for what touches the player. Every notice a now-opened system sends goes to the player only when the player is the country concerned; other countries' news is a log entry through `withNews`.
- **No frozen or bankrupt AI (spec):** a decision never takes an AI below its gold reserve, except in a meter crisis, and never below 0.
- **Speed (spec):** a year of the base game with every AI acting stays under the test limit: on CI `max(2 s, 3 × the year without the AI)`. 13c left about 8% of headroom (about 2.7 s against 0.97 s). Measure after Tasks 1, 5, 6 and 8.
- **Wars (developer, 2026-12-15):** Kush-on-Kush wars were left for 13d's temperaments. Measure wars per 20 years and the Kush-on-Kush share on seeds 1 and 2 (Task 10). Don't tune the Kush profile in data as a stopgap; report the numbers.

## Decisions this plan makes (for the developer to check)

1. **The faction rules run for every country, the AI on or off.** They are game rules, not AI. With the AI off, other countries take each event's default at once, as every country but the player has since Phase 7. Tests that relied on other countries' meters staying frozen are rewritten to the new rule. `pirate_invasion` keeps `isPlayer`: it is the player's own pirate threat, and 13c already sends pirates against everyone's routes.
2. **New profile fields** in `common/ai.json`:

   | Field | What it means | Values |
   |---|---|---|
   | `weights` | `{ gold, stability, meter, relations, land, safety }`: the score of a month of income, a point of stability, a point closer to its meter target, a point of relation with a friend (or federation fellow; minus with a rival), a claim or war it can use, and a claim or war against it | default `{3, 1, 1, 0.2, 10, 15}`; aidmir meter 2, land 15; leon meter 2; seirone meter 1.5, relations 0.3; mercia gold 4, relations 0.3; muberk meter 2, land 5, safety 25; defensive, federation and rebel_state meter 0 |
   | `meter` | `{ id, min, max, war?: {min, max}, danger?: {below?, above?}, warFrom? }`: the band it steers its faction meter to (`war` while at war), the breaking band it treats as a crisis, and the lowest value it declares war at | aidmir legitimacy 50-100, danger below 20, warFrom 40; seirone federationDominance 90-100, danger below 30; leon bond 50-100, danger below 20; mercia councilPower 50-69; muberk balanceOfPower 40-59, danger below 15 or above 85; kush casteRigidity 60-100, war 0-40; others none |
   | `habits.temperament` | `{ kinds: [{ id, chancePercent, attacks?, pactsWithNeighbours?, decisions: [{ id, strengthRatio? }] }] }` | kush: content 50 (attacks `rivals`, pacts true, no decisions); ambitious 35 (`claim_kush_throne` at 1.5); zealous 15 (attacks `rivalsAndNeighbours`, `claim_kush_throne` at 1.0, `form_kush_empire`) |
   | `habits.suppression` | `{ below }`: in peace its armies stand in the regions where its regional meter is below this | aidmir `{ below: 50 }` |
   | `habits.colonizes` | `{ sites }`: how many colonies it makes at once | leon `{ sites: 2 }` |

   A new top-level block `choices`: `localStabilityShare` 0.25, `bonusPerPercent` 0.5, `treatyAsRelation` 10, `taskChancePercent` 50.
3. **How an option scores** (Task 5), the sum of its effects' values, ties to the default option:

   | Effect | Value |
   |---|---|
   | `gold`, `food`, `goods`, `equipment` | its gold worth (food by days of demand, goods and equipment at trade value) ÷ last month's income (at least 1 gold) × `weights.gold` |
   | `stability` | amount × `weights.stability` |
   | `modifier` stabilityTarget / localStability / tax | amount × months ÷ 12 × `weights.stability` (localStability × `localStabilityShare`); a tax percent × months ÷ 100 × `weights.gold` |
   | `meter` | points its meter moves closer to its target band (a lean adds perMonth × months) × `weights.meter`; minus when it moves away |
   | `relation` | amount × `weights.relations`, + for a friend or federation fellow, - for a rival, 0 otherwise |
   | `claim` | `weights.land` once when the claim is on a country it would attack (its `attacks` rule); a claim on itself `-weights.safety` |
   | `declareWar` | `weights.land` when `readyForWar`, else `-weights.safety` |
   | `forcedPeace` | `weights.safety` when it is losing a war (its side's points below 0), else `-weights.land` |
   | `embargo`, `treaty` | `treatyAsRelation` × the relation value of the partner (embargo: of a rival +, else -) |
   | `bonus` | percent × `bonusPerPercent` |
   | `coalition`, `leaveFederation` | `-weights.safety` |
   | `task` | its success effects × the chance (1 for a `wait` task, else `taskChancePercent`) + its failure effects × the rest |
   | `gamble`, `raiders`, `estrangement` | each outcome's value × its stated chance |
   | anything else | 0 |
4. **Decisions.** One a think (outside `actionsPerMonth`), the best with a score above 0 that it may take, leaving its gold above `reserveMonths` of last month's expenses. A decision a temperament names is taken only by that temperament and is not scored: it is taken when allowed, affordable and, with a `strengthRatio`, when its strength is at least that × the strongest other country of its faction with land. A temperament isn't shown to the player.
5. **The meter crisis.** With its meter in the `danger` band, the decision step runs right after the crisis and may spend below the reserve (never below 0), taking the best decision that moves the meter toward its target.
6. **Aidmir.** It declares no war while its lowest legitimacy is below `warFrom` (40). Below its meter's `min` (50) it recruits no unit whose `onRecruit` lowers its meter (Slave Infantry), which also keeps its armies able to suppress. In peace its armies without slave regiments stand in its regions below 50, lowest first, one army each. Pardon is an event, scored.
7. **Kush temperaments** roll at game start when the AI is on, for each AI country whose profile has them, from dice of their own (`seedDice(seed ^ TEMPERAMENT_DICE)`), so they shift none of the game's other rolls. A content kingdom attacks only its rivals (the coalition's targets), and proposes a non-aggression pact to every land neighbour that isn't a rival, however strong. No Kush kingdom owns a whole Kush region at the start, so a throne claim needs a conquest first.
8. **Leon** keeps at most `sites` (2) colonies in the making. At its think it settles an explored site, else explores the native province next to its colonies that costs least (ties by map order), when its gold covers `reserveMonths` of last month's expenses plus the cost.
9. **Estrangement** is a Mercian event (weight 3, cooldown 36), options `send` and `refrain`. `send` picks a victim among Aidmir, Leon, Muberk and Seirone that has a moving sea route, and a different one of them to disguise the pirates as. The chance is 60%, or 10% while one of the victim's routes has a convoy. Success: the victim's relation with the disguise -25, Council +3. Failure: Mercia's relation with both -20, and each left below 30 gains a claim on Mercia. With no victim, nothing happens. A player who is the victim or the disguise gets a notice; so does a player struck by an AI Mercia's Raiders.
10. **The world log** adds great revolts (rose, beaten, broke away), colonies settled, committing decisions (every `once` decision) and a member leaving the federation.
11. **Not built:** the AI accepts tasks but doesn't work toward them (it meets one when its other moves happen to); the AI never leaves the federation (`leave_federation` scores below 0); tasks keep their player-facing notices only.

## Review Focus

1. **The flood.** An AI's meter, task, rebels, emigration or colonization sends the player nothing unless it touches them. Test in Task 2.
2. **Pending stays the player's.** An AI's event never waits in its `pending`; it is answered in `fireEvent`. Test in Task 5.
3. **A decision never bankrupts.** The decision step leaves gold at or above the reserve outside a crisis, and never below 0. Test in Task 6.
4. **Determinism.** The same seed gives the same temperaments, and a game with the AI off rolls none and leaves `dice` as before. Test in Task 4.
5. **An Estrangement with nothing to strike** (no target with a sea route, or one target only) changes nothing and costs nothing. Test in Task 9.

---

### Task 1: Meters for every country

**Files:**
- Modify: `src/sim/meters.ts` (`countColonyWork`, `factionLines`, `factionBonus`, `provinceFactionLines`, `metersMonth`, `moveMeter`, the `memberLeaves` trigger's notice), `src/sim/event-effects.ts` (the `meter` effect's gate), `src/sim/manpower.ts` (`colonyManpowerShare`), `src/sim/coal.ts` (`burnsCoal`), `src/sim/war-sides.ts` (`memberRefusal`), `src/sim/world-log.ts`, `src/sim/game.ts` (the `factions` doc), `src/ui/world-log-view.ts`, `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts`
- Test: `src/sim/meters.test.ts`, `src/sim/coal.test.ts`, `src/sim/war-sides.test.ts`, `src/ui/world-log-view.test.ts`

**Interfaces:**
- Produces: every function above works for any country. `LogEntry` gains `{ kind: 'leftFederation'; member: string }`. `metersMonth` runs each country's meters in `rules.countries` order.

- [ ] **Step 1: Write the failing tests**
  - `an AI country's meters drift and trigger as the player's do`: with player `seirone`, Muberk's `balanceOfPower` set to 86 → after `metersMonth`, Muberk's Patriarchs' great revolt has risen; Aidmir's legitimacy in Aravell falls by its drift.
  - `an AI country's bands change its stats`: Kush `madhyavar` at rigidity 0 → `factionBonus(..., 'madhyavar', 'production')` is 20%.
  - `an event's meter effect moves an AI's meter`: `applyEffects` with `{ kind: 'meter', meter: 'bond', amount: 5 }` for `leon`, the player `seirone` → bond 65.
  - `AI Seirone burns coal`: `burnsCoal(state, rules, 'seirone')` is true with player `leon`.
  - `an AI Seirone's members refuse by Federation Dominance`: dominance 30, an allied member called → refuses, dominance -5.
  - `a member leaving the federation is logged, not noticed, far from the player`: an AI member leaves → a `leftFederation` entry; the player (`mercia`) gets no notice.
  - Rewrite the existing tests that pin other countries' meters as frozen to the new rule.
- [ ] **Step 2: Run them to see them fail.** Run: `node_modules/.bin/vitest run src/sim/meters.test.ts src/sim/coal.test.ts src/sim/war-sides.test.ts src/ui/world-log-view.test.ts`. Expected: FAIL (meters frozen, coal false, no refusal, no entry).
- [ ] **Step 3: Remove each `state.player` gate.** `metersMonth` loops over `rules.countries` that hold land and meters; `memberLeaves` uses `withNews` with `[member, 'seirone']` and notifies the player only when the player leaves or is Seirone, as today. Add the log line `ui.log.leftFederation: '{member} left the federation'` (key `logLeftFederation`).
- [ ] **Step 4: Run the tests to see them pass**, then `pnpm test` and fix what pinned the old rule.
- [ ] **Step 5: Measure speed.** Run: `node_modules/.bin/vitest run src/data/content/base-pack.test.ts -t "every AI acting" --silent=false`. Expected: under `max(2, 3 × without)`. Ledger both numbers.
- [ ] **Step 6: Commit** `feat(factions): every country's meters run`.

### Task 2: Rebels, great revolts, tasks, emigration and colonies for every country

**Files:**
- Modify: `src/sim/rebels.ts` (`rebelsDay`, the `rebelsRose` and `brokeAway` notices), `src/sim/great-revolts.ts` (the three notices), `src/sim/tasks.ts` (`tasksDay`, its notices), `src/sim/event-effects.ts` (the `task` effect's gate), `src/sim/emigration.ts`, `src/sim/colonization.ts` (its notices), `src/sim/world-log.ts`, `src/ui/world-log-view.ts`, `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts`
- Test: `src/sim/rebels.test.ts`, `src/sim/great-revolts.test.ts`, `src/sim/tasks.test.ts`, `src/sim/emigration.test.ts`, `src/sim/colonization.test.ts`, `src/ui/world-log-view.test.ts`

**Interfaces:**
- Produces: `LogEntry` gains `{ kind: 'greatRevolt'; country: string; cause: string; stage: 'rose' | 'beaten' | 'brokeAway' }` and `{ kind: 'colonySettled'; country: string; province: string }`. `tasksDay` checks every country's tasks.

- [ ] **Step 1: Write the failing tests**
  - `rebels rise in an AI country's province in revolt`, and the player hears nothing of it.
  - `an AI's great revolt is logged at each stage`: rose, then beaten → two `greatRevolt` entries; a player bordering it gets a `world` notice, a player far away none.
  - `an AI country's task succeeds and fails as the player's`, with no notice to the player.
  - `an AI Leon's people emigrate on 1 January`, with no notice to the player.
  - `an AI Leon's colony settled is logged`, and `explored` and `siteLost` send the player nothing.
  - Review Focus 1, `the player hears nothing of a far AI's faction systems`: a month of an AI Leon colonizing with rebels in its land and a task open → the player's (`muberk`) `pending` gains no notice.
- [ ] **Step 2: Run them to see them fail.** Expected: FAIL (no rebels, no entries, notices to the player).
- [ ] **Step 3: Open each system and guard each notice.** A notice goes to the player only when the player is the country concerned; great revolts and colonies settled go through `withNews` with the country (and, for a revolt, the new country). Log lines: `ui.log.greatRevoltRose: '{cause} rose in {country}'`, `ui.log.greatRevoltBeaten: '{country} put down {cause}'`, `ui.log.greatRevoltBrokeAway: '{cause} broke away from {country}'` (`{cause}` is the cause's existing name, e.g. "The Eccitian slave rebellion"), `ui.log.colonySettled: '{country} settled {province}'`.
- [ ] **Step 4: Run the tests to see them pass**, then `pnpm test`.
- [ ] **Step 5: Commit** `feat(factions): rebels, revolts, tasks and colonies for every country`.

### Task 3: Faction events and decisions open to every country

**Files:**
- Modify: `content/base/common/events/{aidmir,federation,kush,leon,mercia,muberk}.json`, `content/base/common/decisions.json`, `src/sim/event-firing.ts` (`scheduleYearly`, `yearlyDay`)
- Test: `src/data/content/base-pack.test.ts`, `src/sim/event-firing.test.ts`

**Interfaces:**
- Produces: `scheduleYearly` and `yearlyDay` run for every country with land, each in its own `CountryState.yearly`.

- [ ] **Step 1: Write the failing tests**
  - `only pirate_invasion is the player's alone`: no event or decision in the base pack but `pirate_invasion` has an `isPlayer` condition.
  - `an AI Seirone holds its yearly Council`: with the AI off and player `leon`, a year on → Seirone's federation relations rose by 10 (the default `friendship`).
- [ ] **Step 2: Run them to see them fail.**
- [ ] **Step 3: Remove the `isPlayer` conditions** (keep the one-entry-per-line layout) and loop the yearly functions over countries.
- [ ] **Step 4: Run the tests to see them pass**, then `pnpm test`. Fix tests that relied on still-world countries never taking faction events, by the rule in Decision 1.
- [ ] **Step 5: Commit** `feat(factions): faction events and decisions for every country`.

### Task 4: Profiles, choices and temperaments in data

**Files:**
- Modify: `content/base/common/ai.json`, `src/data/content/ai-schemas.ts`, `src/data/content/ai-content.ts` (`toAiRules`, `checkAi`), `src/sim/ai-rules.ts`, `src/sim/faction-rules.ts` (`FactionState.temperament?: string`), `src/sim/game.ts` (`newGame`), `src/sim/ai-war.ts` (`warTarget`), `src/sim/ai-diplomacy.ts` (`treatyWants`)
- Create: `src/sim/ai-factions.ts`
- Test: `src/data/content/ai-content.test.ts`, `src/sim/ai-factions.test.ts`, `src/sim/ai-war.test.ts`, `src/sim/ai-diplomacy.test.ts`

**Interfaces:**
- Produces:
  - `AiProfile.weights: AiWeights`, `AiProfile.meter: MeterTarget | null`, `AiProfile.habits.temperament?: { kinds: readonly Temperament[] }`, `habits.suppression?: { below: number }`, `habits.colonizes?: { sites: number }`; `AiRules.choices: ChoiceRules`.
  - `temperamentOf(state, rules, country): Temperament | null` and `attacksOf(state, rules, country): AiProfile['attacks']` in `ai-factions.ts`.
  - `meterTargetOf(state, country, target: MeterTarget): { min: number; max: number }` (the `war` band while it is at war).

- [ ] **Step 1: Write the failing tests**
  - `ai.json loads weights, meter targets and the Kush temperaments`, with Decision 2's values.
  - `checkAi refuses temperament chances that don't add up to 100`, an unknown decision in a temperament, and a meter target naming a meter its faction lacks.
  - Review Focus 4, `temperaments roll from their own dice`: `newGame(rules, 1, null, { ai: true })` twice gives the same temperaments, every AI Kush kingdom has one, the player's has none; `newGame(rules, 1, null)` has none and the same `dice` as the AI-on game.
  - `a content kingdom attacks only its rivals`: `warTarget` for a content Kush kingdom with a weak Kush neighbour is null; with the coalition formed against that neighbour it is the neighbour.
  - `a content kingdom wants a non-aggression pact with every neighbour`: `treatyWants` lists a weaker Kush neighbour.
- [ ] **Step 2: Run them to see them fail.**
- [ ] **Step 3: Implement.** Schema with `.strict()` objects; `checkAi` as above. `newGame` rolls after building the state: for each country in list order but the player, whose profile has `habits.temperament`, one `nextFloat` picks a kind by `chancePercent`. `warTarget` reads `attacksOf`; `treatyWants` skips the strength test for a temperament with `pactsWithNeighbours`.
- [ ] **Step 4: Run the tests to see them pass**, then `pnpm test`.
- [ ] **Step 5: Commit** `feat(ai): weights, meter targets and Kush temperaments`.

### Task 5: The AI answers events by its profile

**Files:**
- Create: `src/sim/ai-choices.ts`
- Modify: `src/sim/event-firing.ts` (`fireEvent`)
- Test: `src/sim/ai-choices.test.ts`, `src/sim/event-firing.test.ts`

**Interfaces:**
- Consumes: Task 4's profile fields, `readyForWar` (`ai-war.ts`), `incomeOf` (`ai-armies.ts`), `effectGold` (`event-effects.ts`), `meterValue` (`meters.ts`), `eventOptionProblem` (`plots.ts`).
- Produces:
  - `effectsScore(state, rules, country, effects: readonly Effect[], targets: EventTargets): number`, by Decision 3's table.
  - `aiChoice(state, rules, country, event: GameEvent, targets: EventTargets): EventOption`: the allowed option with the highest score; the default on a tie; `defaultChoice` when none is allowed.

- [ ] **Step 1: Write the failing tests** (constructed states, the AI on):
  - `Muberk picks the side that pulls the Balance toward 50`: at 70, `muberk_court_quarrel` → `back_patriarch`; at 30 → `back_emperor`.
  - `Seirone helps a federation member below its dominance target`: `federation_financial_problem` at dominance 50 → `help`.
  - `Aidmir pardons where legitimacy is lowest`: `aidmir_pardon` in a region at 15 → `pardon`.
  - `Mercia obeys the Council when it can't refuse`: `mercia_order_embargo_leon` at Council 75 → `obey` (`refuse` is not allowed); at 55 → `obey` too (an embargo on a rival and 2 months of gold outscore 10 stability).
  - `a Kush kingdom loosens its castes at war and tightens them in peace`: `kush_talent` at rigidity 60 → `open_ranks` at war, `keep_castes` in peace.
  - `a war order is refused when the war couldn't be won`: `mercia_order_war_leon` at Council 55 with Leon far stronger → `refuse`.
  - Review Focus 2, `an AI's event is answered, never left waiting`: `fireEvent` for an AI country with the AI on leaves its `pending` empty and applies `aiChoice`'s option.
  - `with the AI off, others take the default`, as today.
- [ ] **Step 2: Run them to see them fail.** Expected: FAIL, `aiChoice` not defined.
- [ ] **Step 3: Implement `ai-choices.ts`** and call `aiChoice` from `fireEvent` when `state.ai` is on and the country isn't the player.
- [ ] **Step 4: Run the tests to see them pass**, then `pnpm test`, then the speed test (Task 1 Step 5's command).
- [ ] **Step 5: Commit** `feat(ai): events answered by goal profile`.

### Task 6: Decisions at the think, and the meter crisis

**Files:**
- Modify: `src/sim/ai-factions.ts`, `src/sim/ai.ts` (`think`, `ONE_EACH`), `src/sim/commands.ts` (the `takeDecision` branch: log a `once` decision), `src/sim/world-log.ts`, `src/ui/world-log-view.ts`, `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts`
- Test: `src/sim/ai-factions.test.ts`, `src/sim/ai.test.ts`, `src/ui/world-log-view.test.ts`

**Interfaces:**
- Consumes: `effectsScore` (Task 5), `decisionProblems` (`decisions.ts`), `expensesOf` (`ai-economy.ts`), `temperamentOf` (Task 4), `strengthOf`.
- Produces:
  - `decisionMove(state, rules, country): Command | null` (Decision 4), placed in `ONE_EACH` after `diplomacyMove`.
  - `meterCrisisMove(state, rules, country): Command | null` (Decision 5), run in `think` right after `navyCrisisMoves`.
  - `LogEntry` gains `{ kind: 'decision'; country: string; decision: string }`, written for every `once` decision anyone takes (`withNews`; the player's own with `withLog`).

- [ ] **Step 1: Write the failing tests**
  - `Leon invests in its colonies when the bond falls low`: bond 40, gold enough → `takeDecision leon_invest_in_colonies`; at 60 → null.
  - `Seirone bribes a member below its dominance target`.
  - `a content kingdom never claims the throne; an ambitious one does when strong enough`: a kingdom owning a whole Kush region, stability 40, 200 gold, ambitious, 1.6 × the strongest other Kush kingdom → `claim_kush_throne`; at 1.4 → not; content → never.
  - `a zealous kingdom forms the Kush Empire once it can`.
  - Review Focus 3, `a decision leaves the reserve`: Leon with gold just over the cost but under the reserve → null; in a bond crisis (bond 15) → the invest decision; with gold below the cost → null.
  - `a committing decision is logged`: `claim_kush_throne` taken → a `decision` entry; `bribe_sarga` → none.
- [ ] **Step 2: Run them to see them fail.**
- [ ] **Step 3: Implement**, with the log line `ui.log.decision: '{country} decided: {decision}'`, `{decision}` being the decision's existing localized name.
- [ ] **Step 4: Run the tests to see them pass**, then `pnpm test`, then the speed test.
- [ ] **Step 5: Commit** `feat(ai): decisions at the think and the meter crisis`.

### Task 7: Aidmir keeps its legitimacy

**Files:**
- Modify: `src/sim/ai-war.ts` (`readyForWar`), `src/sim/ai-armies.ts` (`recruitMoves`, the peace branch of `armyOrder`)
- Test: `src/sim/ai-war.test.ts`, `src/sim/ai-armies.test.ts`

**Interfaces:**
- Consumes: `profileOf(...).meter`, `habits.suppression`, `meterValue`, `meterRegions` (`meters.ts`), `hasSlaveRegiments` (`legitimacy.ts`).

- [ ] **Step 1: Write the failing tests**
  - `Aidmir declares no war below its legitimacy's warFrom`: everything ready, lowest region at 35 → `readyForWar` false; at 45 → true.
  - `Aidmir recruits no Slave Infantry while its legitimacy is low`: lowest region 40 → no `slave_infantry` recruit; at 60 the roster's order is as before.
  - `Aidmir's armies stand where legitimacy is lowest`: in peace, regions at 30 and 45, two armies without slave regiments → army 1 to the region at 30, army 2 to the one at 45; an army with Slave Infantry keeps 13a's station.
- [ ] **Step 2: Run them to see them fail.**
- [ ] **Step 3: Implement.** Each army takes the lowest region left whose provinces it can reach, and stands in the one of its own provinces there with the fewest steps.
- [ ] **Step 4: Run the tests to see them pass**, then `pnpm test`.
- [ ] **Step 5: Commit** `feat(ai): Aidmir suppresses and waits on its legitimacy`.

### Task 8: Leon colonizes

**Files:**
- Create: `src/sim/ai-colonies.ts`
- Modify: `src/sim/ai.ts` (`ONE_EACH`, after `decisionMove`)
- Test: `src/sim/ai-colonies.test.ts`

**Interfaces:**
- Consumes: `exploreProblem` (`colonization.ts`), `colonyCommandRefusal` (`colony-commands.ts`), `expensesOf`, `habits.colonizes`.
- Produces: `colonyMove(state, rules, country): Command | null` (Decision 8).

- [ ] **Step 1: Write the failing tests**
  - `Leon settles an explored site first`.
  - `Leon explores the cheapest native province next to its colonies`: a jungle and a plains site → the plains one.
  - `Leon keeps two colonies in the making at most`.
  - `Leon waits while its gold is below the reserve plus the cost`.
  - `a country without the habit colonizes nothing`.
- [ ] **Step 2: Run them to see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests to see them pass**, then `pnpm test`, then the speed test.
- [ ] **Step 5: Commit** `feat(ai): Leon explores and settles`.

### Task 9: Estrangement, and the raided player hears of it

**Files:**
- Modify: `src/data/content/event-schemas.ts` (the `estrangement` effect), `src/sim/event-rules.ts`, `src/sim/event-effects.ts` (the effect, and notices for a player struck by `raiders`), `src/sim/succession.ts` (`Notice`), `src/sim/ai-choices.ts` (its value), `content/base/common/events/mercia.json`, `content/base/localization/en/events.yaml`, `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts`, `src/ui/event-view.ts` (the notices' text)
- Test: `src/sim/event-effects.test.ts`, `src/sim/ai-choices.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces: `Effect` `{ kind: 'estrangement'; targets: readonly string[]; chance: Fixed; convoyChance: Fixed; relation: Fixed; exposed: Fixed; claimBelow: Fixed; success: Outcome; failure: Outcome }`; notices `{ notice: 'estranged'; by: string }` (the victim, told the disguise did it), `{ notice: 'framed'; victim: string }`, `{ notice: 'estrangementExposed'; as: string }` and `{ notice: 'raided'; by: string; province: string; took: boolean }`.

- [ ] **Step 1: Write the failing tests**
  - `a successful Estrangement sours the two neighbours`: the dice set to succeed → relation(disguise, victim) -25, Council +3.
  - `a convoy makes Estrangement fail`: a convoy on the victim's route, the roll at 0.5 → failure: Mercia -20 with both, a claim on Mercia where below 30.
  - Review Focus 5, `an Estrangement with nothing to strike changes nothing`: no target with a moving sea route → the state but the event's cooldown is unchanged; only one target with land → unchanged.
  - `the player struck by the Raiders hears of it`, and the player as the victim or disguise of an Estrangement gets its notice.
  - `the AI weighs an Estrangement by its stated chance`.
  - `mercia_estrangement loads`, with Decision 9's numbers.
- [ ] **Step 2: Run them to see them fail.**
- [ ] **Step 3: Implement** the effect (one `nextFloat` for the victim, one for the disguise, one for the roll, as `raiders` draws), the event, its text and the notices' text.
- [ ] **Step 4: Run the tests to see them pass**, then `pnpm test`.
- [ ] **Step 5: Commit** `feat(mercia): Estrangement; raided players hear of it`.

### Task 10: The 13d soak, the war count, speed and docs

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`, `docs/design/16-ai.md`, `docs/design/15-faction-mechanics.md`, `docs/design/14-events-decisions.md`, `docs/design/17-ui-controls.md` (new log entries), `docs/design/roadmap.md`, `content/base/wiki/en/the-ai.md`, `world-log.md`, `merchant-council.md`, `kush-unification.md`, `colonization.md`, `great-revolts.md`, `faction-meters.md`

**Interfaces:**
- Consumes: the `decision`, `colonySettled` and `greatRevolt` log entries; `profileOf(...).meter.danger`.

- [ ] **Step 1: Write the soak assertions** in a new test `seed %i: factions play their meters, Leon settles, the Kush choose`:
  - each faction's meter with a `danger` band is in it on fewer than half of the 1sts of the month on which its country holds land and the meter;
  - Leon settles a colony within 30 years (`colonySettled`); with the default 10 years, it orders an exploration;
  - across the seeds, when there are 3: `claim_kush_throne` taken in at least one and not in all.
  - In `run`, count the wars started within 20 years and those with a Kush leader on each side, and print them (`console.log`) per seed.
- [ ] **Step 2: Run the soak.** Run: `pnpm test:soak`. Expected: PASS. A failure is tuned in `ai.json` (weights, meter targets), never by loosening the assertion, and each tuning goes in the ledger.
- [ ] **Step 3: Measure wars.** Run: `SOAK=1 node_modules/.bin/vitest run src/data/content/ai-soak.test.ts --silent=false -t "seed 1|seed 2"` and read the printed counts. Compare with 13c's 16 (5 Kush on Kush) on seed 1 and 13 (6) on seed 2. If the Kush-on-Kush count didn't fall on both seeds, stop and report to the developer before any tuning.
- [ ] **Step 4: Measure speed** with Task 1 Step 5's command. Expected: under the limit.
- [ ] **Step 5: Docs.** "As built in Phase 13d" in `16-ai.md` (the turn as extended, profile fields, scoring, decisions, the crisis, temperaments, Aidmir, Leon, Estrangement, wars and speed measured); the shared-machinery and per-faction notes in `15-faction-mechanics.md` updated for every country; Estrangement as built in `14-events-decisions.md`; the world log entries in `17-ui-controls.md`; 13d built in the roadmap; the wiki articles above in player terms (the base-pack test checks links and placeholders).
- [ ] **Step 6: Run the ready check** (`pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`) and `pnpm test:soak`. Expected: all pass.
- [ ] **Step 7: Commit** `test(ai): the 13d soak; docs for factions for everyone`.
