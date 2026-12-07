# Phase 7a: Events and Decisions — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every few months each country meets a dilemma event drawn from data. The player answers it in a
pop-up that stops the clock, and its effects (gold, food, stability, people, revolts, timed modifiers,
gambles) apply and show in the tooltips. The Decisions panel lets the player hold a royal festival.

**Architecture:** New data files (`common/events.json`, `common/events/*.json`, `common/decisions.json`)
become `GameRules.events` and `GameRules.decisions`. The simulation gains a closed set of condition and
effect kinds (`src/sim/event-effects.ts`), timed modifiers that feed the existing stability, tax, farming
and corruption formulas (`src/sim/modifiers.ts`), and a daily event roll after the economy
(`src/sim/event-firing.ts`). `GameState.player` names the country whose events wait for an answer; every
other country takes the default option at once. Answering, dismissing a gamble's result and taking a
decision are commands. The UI shows the first waiting event in a pop-up, holds the clock while one waits,
and fills the Decisions panel (C).

**Tech Stack:** TypeScript, React, Vitest (+ jsdom, Testing Library), Zod (import `z` from `src/data/zod.ts`),
Playwright, pnpm.

**Spec:** [docs/superpowers/specs/2026-12-05-phase-7-rulers-events-design.md](../specs/2026-12-05-phase-7-rulers-events-design.md)
(the 7a goals, "Costs scale with the country", "Events (7a)", "The events (7a)", "Decisions (7a)", "UI",
"Data", "Testing"). Read it before Task 1. The Phase 6 plans (`2026-12-04-phase-6a-stability.md`,
`2026-12-04-phase-6b-advisors-manpower.md`) show the patterns this one follows.

## Global Constraints

- **Branch:** `phase-7/events` (the spec is already committed there). Commit per task; never push without
  asking the developer.
- **Whole numbers:** every game quantity is a whole number of millionths (`Fixed`); percents and points are
  converted when the data loads (`percent(20)`, `fixed(5)`); days and months are plain whole numbers.
- **Every stock's ledger lines add up to its change**: events get new lines `gold.events` and `food.events`.
- **No `Math.random`** in `src/sim/`; every roll uses `nextFloat` from `src/sim/dice.ts`, countries in rules
  order. **`src/sim/` imports nothing from render, ui, input, app or data.**
- **The daily event roll draws dice every day for every country**, so later rolls (revolts, harvests) land
  on different numbers. A test that pins a particular dice outcome may need a new seed or setup: change the
  setup, never the rule it checks, and ledger each such change as a ruling.
- **Tuning values live in data**; tests use `src/sim/test-rules.ts` and `src/data/content/test-pack.ts`.
- **Visible text goes through localization keys**: `UI_TEXT` / `allCodeKeys` for the UI, and data keys the
  loader checks for events and decisions.
- **A refused command always says why**, and a refusal never changes the state.
- **The state stays plain data**: pending events, modifiers, cooldowns and spreads are records, not
  functions.
- **A change is ready** when `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`,
  `pnpm build:e2e` and `pnpm test:e2e` all pass.

## Decisions this plan makes (for the developer to check)

- **The simulation learns who the player is:** `newGame(rules, seed, player: string | null = null)` keeps
  it as `GameState.player`. Only the player's events wait; with `null` (most tests) every country takes
  defaults.
- **A month is `round(daysInYear × months / 12)` days** for cooldowns, modifiers and spreads' delay (12
  months is 365 days, 6 months 183). A modifier ends on the first 1st on or after its end day.
- **Payment is the only requirement:** an option or decision can't be taken when the gold or food it takes
  up front (not inside a gamble) is more than the stock. Every event must have an option that takes
  nothing up front (the loader checks this), which is the spec's "an option with no requirement".
- **A country event's province** (for `revolt` and `population`) is the most restless one, picked when the
  event fires and named in the pop-up. The spec's "a random province" for the freemen becomes the most
  restless one too, so every country event names at most one province.
- **The pop-up holds the clock without changing pause:** while the player has anything waiting, time
  doesn't pass and Space does nothing. Once the last pop-up is answered, the game runs again if it was
  running before.
- **The `production` modifier kind waits for 7b** (the Engineer trait): no 7a event uses it.
- **The `farming` modifier is its own step** after the harvest, so the farming tooltip shows it as its own
  line ("Events"). The `tax` modifier adds to the tax bonus, as the spec says, and the province's gold
  tooltip names each modifier in its notes, with the months left.
- **An event's population change isn't recorded** in the province's "last month" population lines, which
  describe the month's growth, moves and deaths.
- **Weights** (data): famine 10, harvest festival 8, plague 3, peasant unrest 10, generous patron 5,
  bountiful harvest 6, earthquake 3, freemen 10, nobles refuse 10, corrupt official 6, bandits 8, advisor
  retires 2.

## Review Focus

1. **Two events at once:** an event fires while another waits. Both are kept, the oldest shows first, and
   the clock stays held until every one is answered. (Task 4 test "a second event waits behind the
   first".)
2. **A player with nothing to pay:** gold at or below 0 greys every option that costs gold, with "Not enough
   gold", and the free option still works. (Task 3 test "an option the country can't pay is refused";
   Task 6 test "a greyed option says why".)
3. **Something changed while it waited:** a queued "advisor retires" whose advisor the player has since
   fired, or an earthquake whose building is gone. Answering changes nothing it can't and doesn't throw.
   (Task 5 test "answering an event whose advisor is gone changes nothing else".)
4. **The same source twice:** a second modifier from the same event or decision replaces the first, so
   stacking can't double a bonus. (Task 2 test "a newer modifier from the same source replaces the
   older".)
5. **Months of tax on day one:** before any month has ended, a month of tax is this month's tax so far,
   never less than 10 gold. Aidmir pays more than Mercia for the same option. (Task 3 test "a month of tax
   is never less than the floor".)

---

### Task 1: Event and decision data

**Files:**
- Create: `src/sim/event-rules.ts`, `content/base/common/events.json`, `content/base/common/events/kingdom.json`,
  `content/base/common/decisions.json`, `content/base/localization/en/events.yaml`,
  `content/base/localization/en/decisions.yaml`
- Modify: `src/sim/economy-rules.ts` (`ProvinceRules.region`), `src/sim/game.ts` (`GameRules.events`,
  `GameRules.decisions`), `src/sim/index.ts`, `src/sim/test-rules.ts`, `src/data/content/schemas.ts`,
  `src/data/content/economy-content.ts`, `src/data/content/load-content.ts`, `src/data/content/test-pack.ts`
- Test: `src/data/content/load-content.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces (in `src/sim/event-rules.ts`, exported from `src/sim/index.ts`):

```ts
export type Condition =
  | { kind: 'stabilityBelow'; points: Fixed }
  | { kind: 'stabilityAtLeast'; points: Fixed }
  | { kind: 'taxLevelAtLeast'; level: string }
  | { kind: 'taxLevelAtMost'; level: string }
  | { kind: 'harvest'; in: readonly string[] }
  /** Last month's corruption as a share of last month's tax. */
  | { kind: 'corruptionAtLeast'; share: Fixed }
  | { kind: 'hasAdvisor' }
  /** Today's month number, 1-12. */
  | { kind: 'months'; in: readonly number[] }
  | { kind: 'localStabilityBelow'; points: Fixed }
  /** Null: any building. */
  | { kind: 'hasBuilding'; in: readonly string[] | null }
  | { kind: 'foodShortfall' }
  | { kind: 'anyOf'; conditions: readonly Condition[] }

export type ModifierKind = 'stabilityTarget' | 'localStability' | 'tax' | 'farming' | 'corruption'

export type Effect =
  /** Months of tax (negative takes), or a share of the event's building's gold price. */
  | { kind: 'gold'; months: Fixed }
  | { kind: 'gold'; buildingShare: Fixed }
  | { kind: 'food'; days: number; of: 'province' | 'country' }
  | { kind: 'stability'; points: Fixed }
  | { kind: 'population'; share: Fixed }
  /** Amount in points for stabilityTarget, localStability and corruption; a ratio for tax and farming. */
  | { kind: 'modifier'; modifier: ModifierKind; amount: Fixed; months: number; on: 'country' | 'province' }
  | { kind: 'taxLevel'; steps: number }
  | { kind: 'revolt' }
  | { kind: 'loseBuilding' }
  /** Chance less perInfrastructure per level above 1, halved by `halvedBy`, never below min. */
  | { kind: 'spread'; chance: Fixed; perInfrastructure: Fixed; halvedBy: string | null; min: Fixed }
  | { kind: 'advisorLeaves' }
  | { kind: 'gamble'; outcomes: readonly GambleOutcome[] }

export interface GambleOutcome { id: string; chance: Fixed; effects: readonly Effect[] }
export interface EventOption { id: string; effects: readonly Effect[] }
export interface GameEvent {
  id: string
  scope: 'country' | 'province'
  /** Null: every country. */
  who: readonly string[] | null
  conditions: readonly Condition[]
  weight: number
  cooldownMonths: number
  options: readonly EventOption[]
  defaultOption: string
}
export interface Decision {
  id: string
  who: readonly string[] | null
  conditions: readonly Condition[]
  effects: readonly Effect[]
  cooldownMonths: number
}
export interface EventRules {
  /** Each country's daily chance of an event is 1 in this. */
  oneInDays: number
  /** A month of tax is never less than this. */
  minMonthOfTax: Fixed
  /** What a `revolt` effect adds to the province's local stability, and for how long. */
  revolt: { localStability: Fixed; months: number }
  spreadDelayDays: number
  events: readonly GameEvent[]
}
```

- `GameRules` gains `events: EventRules` and `decisions: readonly Decision[]`; `ProvinceRules` gains
  `region: string`.
- Text keys the loader requires: `event.<id>.title`, `event.<id>.text`, `event.<id>.option.<option>`,
  `event.<id>.outcome.<outcome>` (every gamble outcome), `decision.<id>.name`, `decision.<id>.text`.

- [ ] **Step 1: Write the failing loader tests** in `load-content.test.ts`, each loading `test-pack.ts`
  with one file changed and expecting the problem string:

```ts
test('an event needs 2 or 3 options', …) // → 'common/events/test.json: events.0.options: …'
test('an event needs exactly one default option', …) // "default option \"x\" is not one of its options"
test('an event needs an option that takes nothing up front', …) // 'every option takes gold or food up front'
test('a gamble's chances add up to 100', …) // 'chances add up to 90, not 100'
test('an unknown condition or effect kind is reported', …)
test('every event option needs its English text', …) // 'localization/en: event.test_event.option.b: missing'
test('event and decision ids are unique across files', …)
test('the rules carry events and decisions', () => {
  // rules.events.oneInDays === 150; minMonthOfTax === fixed(10); revolt === { localStability: fixed(-20), months: 6 }
  // the test pack's event loads with percent → ratio and points → Fixed converted
  // rules.provinces[0].region === 'west'
})
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/data/content/load-content.test.ts`
Expected: FAIL (no events files are read yet).

- [ ] **Step 3: Implement the schemas, converters and loader.**
  - `schemas.ts`: `eventsConfigSchema` (`oneInDays` positive whole, `minMonthOfTaxGold`, `revolt:
    { localStability, months }`, `spreadDelayDays`), `eventsFileSchema` (`{ events: [...] }`) and
    `decisionsSchema`, with conditions and effects as `z.discriminatedUnion('kind', …)` in the JSON shape
    below. Gamble outcomes may not hold another gamble. Effect amounts are in data units: gold `months`
    or `buildingPercent`, food `days`, stability `points`, population `percent`, modifier `amount` (points
    or percent by kind), spread `percent`, `percentPerInfrastructure`, `minPercent`.
  - The loader reads every `common/events/*.json` in sorted path order (as it does localization), concatenates
    their events, and checks ids unique across files.
  - `economy-content.ts`: `toEventRules(config, files)` and `toDecisions(file)` convert units;
    `ECONOMY_FILES` gains `events: 'common/events.json'` and `decisions: 'common/decisions.json'`.
  - The loader sets `region` on each land province from `map/provinces.json`.

JSON shape (one event; the rest of `kingdom.json` follows the spec's events table with the weights in
"Decisions this plan makes"):

```json
{ "id": "peasant_unrest", "scope": "country", "weight": 10, "cooldownMonths": 12,
  "conditions": [{ "kind": "stabilityBelow", "points": 40 }],
  "default": "lower_taxes",
  "options": [
    { "id": "lower_taxes", "effects": [
      { "kind": "modifier", "modifier": "tax", "amount": -20, "months": 12, "on": "country" },
      { "kind": "modifier", "modifier": "stabilityTarget", "amount": 10, "months": 12, "on": "country" } ] },
    { "id": "crush", "effects": [
      { "kind": "gold", "months": -1 },
      { "kind": "gamble", "outcomes": [
        { "id": "quiet", "chance": 60, "effects": [{ "kind": "stability", "points": 3 }] },
        { "id": "rising", "chance": 40, "effects": [{ "kind": "revolt" }] } ] } ] } ] }
```

  `common/events.json`: `{ "oneInDays": 150, "minMonthOfTaxGold": 10, "revolt": { "localStability": -20,
  "months": 6 }, "spreadDelayDays": 30 }`. `decisions.json`: `royal_festival`, every country, no
  conditions, effects `[{ gold months -3 }, { modifier stabilityTarget +10, 12 months, country }]`,
  cooldown 60. Freemen has `"who": ["aidmir"]`. The famine uses `anyOf` (food shortfall, or harvest
  `poor`). The plague's spread is 50%, −10 per level, halved by `patrol_office`, at least 5%.
  English text in `events.yaml` and `decisions.yaml`: titles and option labels as the spec writes them;
  texts may name `{province}`, `{building}` and `{advisor}`; one short flavor paragraph per event.

- [ ] **Step 4: Add the test pack's data and the sim test rules.** `test-pack.ts` gains one events file
  (`common/events/test.json`, a country event with a gamble and a province event), `events.json`,
  `decisions.json` and their English. `testRules()` gains `events` with the same two events (`test_country`
  with options `free` (default, no effects) and `pay` (gold −1 month, then a 50/50 gamble of stability +3 or
  `revolt`); `test_province` with `help` (food −30 days of the province) and `ignore` (default; population
  −3%, stability −5)), `oneInDays: 150`, `minMonthOfTax: fixed(10)`, `revolt: { localStability: fixed(-20),
  months: 6 }`, `spreadDelayDays: 30`, and `decisions` with `royal_festival` as in the data. Test provinces
  a, b, e get region `west`; c, d `east`.

- [ ] **Step 5: Pin the base pack** in `base-pack.test.ts`: 12 events load with the spec's ids
  (`famine`, `harvest_festival`, `plague`, `peasant_unrest`, `generous_patron`, `bountiful_harvest`,
  `earthquake`, `freemen`, `nobles_refuse_tax`, `corrupt_official`, `bandits`, `advisor_retires`); only
  `freemen` has `who` (`['aidmir']`); the festival costs `fixed(-3)` months and lasts 12 months with a
  60-month cooldown.

- [ ] **Step 6: Run the loader and base-pack tests**

Run: `pnpm vitest run src/data/content`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add -A src/sim src/data content/base
git commit -m "feat(data): events and decisions load from the content pack"
```

---

### Task 2: Event state, timed modifiers and the Events ledger lines

**Files:**
- Create: `src/sim/modifiers.ts`, `src/sim/modifiers.test.ts`
- Modify: `src/sim/economy-state.ts`, `src/sim/game.ts`, `src/sim/stability.ts`, `src/sim/province-output.ts`,
  `src/sim/index.ts`, `src/sim/test-rules.ts`
- Test: `src/sim/modifiers.test.ts`, `src/sim/stability.test.ts`, `src/sim/province-output.test.ts`

**Interfaces:**
- Consumes: `ModifierKind`, `EventRules` (Task 1).
- Produces:

```ts
// economy-state.ts
export interface EventTargets { province: string | null; building: string | null; advisorType: string | null }
export type PendingEvent =
  | { kind: 'event'; instance: string; event: string; day: number; targets: EventTargets }
  | { kind: 'result'; instance: string; event: string; option: string; outcome: string; day: number; targets: EventTargets }
export interface Modifier {
  from: 'event' | 'decision'
  source: string
  kind: ModifierKind
  amount: Fixed
  /** Null: the whole country. */
  province: string | null
  /** The day it ends; it is removed on the first 1st on or after this day. */
  until: number
}
// CountryState gains:
//   pending: readonly PendingEvent[]          (the player's only; oldest first)
//   modifiers: readonly Modifier[]
//   cooldowns: Readonly<Record<string, number>>  (`<event>` or `<event>@<province>` → first day it may fire again)
//   spreads: readonly { event: string; province: string; day: number }[]
//   decisions: Readonly<Record<string, number>>  (decision → first day it may be taken again)
// Ledger gains gold.events, food.events (stock lines) and stabilityEvents (the month's pushes, not a stock).
// StabilityRecord gains events (the push applied) and causes.modifiers (the sum of stabilityTarget modifiers).
// GameState gains player: string | null.

// modifiers.ts
export function monthsToDays(rules: GameRules, months: number): number
export function addModifier(country: CountryState, modifier: Modifier): CountryState
/** Sum of a kind's amounts: the country's (province null) or, given a province, that province's own. */
export function modifierTotal(country: CountryState, kind: ModifierKind, province: string | null): Fixed
export function expireModifiers(state: GameState, rules: GameRules): GameState
```

- `newGame(rules, seed, player: string | null = null)`.

- [ ] **Step 1: Write the failing tests**

```ts
// modifiers.test.ts
test('a month is a twelfth of the year in days', () => {
  expect(monthsToDays(rules, 12)).toBe(365); expect(monthsToDays(rules, 6)).toBe(183)
})
test('a newer modifier from the same source replaces the older', …) // two stabilityTarget +10 from royal_festival → total fixed(10)
test('modifiers from different sources add up', …)
test('a modifier ends on the first 1st on or after its end day', …) // until = day 20 of a month: still there on day 31, gone on the next 1st
test('a province modifier counts only for its province', …)
// stability.test.ts
test('a stabilityTarget modifier is a cause of the target', …) // +10 → target 60, causes.modifiers === fixed(10)
test("the month's event pushes apply at the close, after the harvest", …) // month.stabilityEvents fixed(-5) → record.events === fixed(-5), clamped like the other pushes
test('a localStability modifier lowers the province's local stability', …)
// province-output.test.ts
test('a tax modifier adds to the tax bonus', …)
test('a farming modifier is its own step after the harvest', …) // farmingParts.events, parts still add up to farming
test('corruption modifier points are added to the rate before the clamp', …) // +5 points: rate + percent(5)
test('a new game records the player', …) // newGame(rules, 1, 'north').player === 'north'; newGame(rules, 1).player === null
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/sim`
Expected: FAIL (no `modifiers.ts`; the new fields don't exist).

- [ ] **Step 3: Implement.** New country fields start empty; `emptyLedger` and `structuredLedger` carry the
  new lines. `stabilityTarget` adds `causes.modifiers = modifierTotal(country, 'stabilityTarget', null)`.
  `closeStability` applies `push(ledger?.stabilityEvents ?? 0)` after the harvest push and records it as
  `events`. `localCauses` gains `events: modifierTotal(owner, 'localStability', key)` and `localStability`
  adds it. `provinceOutput` adds `modifierTotal(owner,'tax',null) + modifierTotal(owner,'tax',key)` to the
  tax bonus, applies farming modifiers as `afterEvents = mul(afterHarvest, ONE + farming)` with
  `farmingParts.events`, and adds corruption points to the rate before the clamp. `advanceDay` calls
  `expireModifiers` on a 1st after `closeMonth` and before `closeStability`.

- [ ] **Step 4: Run the sim tests**

Run: `pnpm vitest run src/sim`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/sim
git commit -m "feat(sim): timed modifiers, event pushes and the Events ledger lines"
```

---

### Task 3: Conditions, prices and effects

**Files:**
- Create: `src/sim/event-effects.ts`, `src/sim/event-effects.test.ts`
- Modify: `src/sim/index.ts`

**Interfaces:**
- Consumes: Task 1's types; Task 2's state, `addModifier`, `monthsToDays`.
- Produces:

```ts
/** Last month's tax before corruption (this month so far before the first close), at least the floor. */
export function monthOfTax(rules: GameRules, country: CountryState): Fixed
export function conditionHolds(state: GameState, rules: GameRules, country: string, province: string | null, condition: Condition): boolean
/** Gold and food taken up front (≥ 0), outside gambles. */
export function upfrontCost(state: GameState, rules: GameRules, country: string, targets: EventTargets, effects: readonly Effect[]): { gold: Fixed; food: Fixed }
/** 'ui.event.needGold' | 'ui.event.needFood' | null. */
export function paymentProblem(state: GameState, rules: GameRules, country: string, targets: EventTargets, effects: readonly Effect[]): string | null
/** The country's most restless province: not in revolt, lowest local stability, ties in map order; null if none. */
export function mostRestless(state: GameState, rules: GameRules, country: string): string | null
export function applyEffects(
  state: GameState, rules: GameRules, country: string, targets: EventTargets,
  effects: readonly Effect[], source: { from: 'event' | 'decision'; id: string },
): { state: GameState; outcome: string | null }
```

- [ ] **Step 1: Write the failing tests** in `event-effects.test.ts`, one per rule (exact values from the
  test rules):

```ts
test('a month of tax is last month\'s tax before corruption', …)
test('a month of tax is never less than the floor', …) // fresh game, day one → fixed(10)
test('each condition kind holds and fails as described', …) // a table over every kind, anyOf included
test('gold months and building shares are priced from the country', …) // −1 month = −monthOfTax; buildingShare 50% of the farm's gold
test('food is priced in days of the province or the country', …)
test('an option the country can\'t pay is refused', …) // paymentProblem → 'ui.event.needGold' with gold below the price; gold inside a gamble doesn't count
test('gold and food go to the Events ledger lines', …) // ledgerChange still equals the stock change
test('stability effects collect as the month\'s event pushes', …) // month.stabilityEvents
test('population changes by its share at once, never below 1', …)
test('a modifier effect starts on the country or the event\'s province', …) // until = day + monthsToDays(months)
test('the tax level moves one step, and not past either end', …)
test('a revolt sets the province rising with the revolt modifier, and recomputes its local stability', …)
test('a revolt with no province does nothing', …)
test('losing a building removes one of it; a building already gone changes nothing', …)
test('an advisor leaving empties the post; an empty post changes nothing', …)
test('a spread schedules the event in another province of the same region and owner', …) // chance, minus per level, halved by patrol office, min; none eligible → no spread; draws dice
test('a gamble rolls its outcomes by chance and reports which', …) // over 2000 seeds the 50/50 lands within 46-54%
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/sim/event-effects.test.ts`
Expected: FAIL (module missing).

- [ ] **Step 3: Implement `src/sim/event-effects.ts`.** Effects apply in order. A gamble draws one
  `nextFloat` and walks its outcomes' chances (as `rollHarvests` does), applies the chosen outcome's
  effects, and returns its id (only one gamble per option, so `outcome` is that gamble's). The spread
  effect draws one float for the chance and, on a hit, one to pick among the eligible provinces (same owner
  and region, not the source, not in revolt, off the event's cooldown), adding to the country's `spreads`
  with `day = state.day + rules.events.spreadDelayDays`. A `revolt` adds the `localStability` modifier from
  `rules.events.revolt` with `from` and `source` of the event, so the province's tooltip names it.

- [ ] **Step 4: Run the tests**

Run: `pnpm vitest run src/sim`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/sim
git commit -m "feat(sim): event conditions, prices in months of tax, and effects"
```

---

### Task 4: Firing events

**Files:**
- Create: `src/sim/event-firing.ts`, `src/sim/event-firing.test.ts`
- Modify: `src/sim/game.ts`, `src/sim/index.ts`

**Interfaces:**
- Consumes: Task 3's `conditionHolds`, `paymentProblem`, `mostRestless`, `applyEffects`.
- Produces:

```ts
/** The option another country takes: the default, or the first it can pay when it can't pay the default. */
export function defaultChoice(state: GameState, rules: GameRules, country: string, event: GameEvent, targets: EventTargets): EventOption
/** Fires `event` for `country` now, in `province` for a province event: the player's waits, others' resolve. Sets the cooldown. */
export function fireEvent(state: GameState, rules: GameRules, country: string, eventId: string, province: string | null): GameState
/** The day's spreads that are due, then each country's roll, in country order. */
export function rollEvents(state: GameState, rules: GameRules): GameState
```

- [ ] **Step 1: Write the failing tests**

```ts
test('each country fires about one event in oneInDays days', …) // over 30 years with 2 countries, rate within 20% of 1/150 a day
test('an event fires only where its conditions hold and it is off cooldown', …)
test('an event fires only for the countries in its who', …)
test('events are drawn by weight', …) // weights 3:1 → ~75%
test('a province event picks an eligible province, never one in revolt', …)
test('a country event names its most restless province', …)
test('an earthquake names one of the province\'s buildings and a retirement one hired advisor', …)
test('another country takes the default option at once', …) // no pending; effects applied; cooldown set
test('another country that can\'t pay the default takes the first option it can', …)
test('the player\'s event waits with its targets', …) // pending[0] = { kind: 'event', instance: `${event}-${day}…`, targets }
test('a second event waits behind the first', …) // two fireEvent calls → pending length 2, oldest first
test('a spread fires a month later if the province can still get it', …)
test('nothing fires when no event can', …)
test('advanceDay rolls events after the day\'s economy, and after the 1st\'s close', …)
test('over a year of events, every month\'s ledger lines add up to each stock\'s change', …) // both countries take defaults; a seed that fires gold and food events

```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/sim/event-firing.test.ts`
Expected: FAIL (module missing).

- [ ] **Step 3: Implement.** `rollEvents`: for each country, fire its due spreads (dropping those that
  can't fire), then draw one float; on `roll < 1 / oneInDays` draw by weight among eligible events (one
  more float), then for a province event pick a province (one more float). Instance ids are
  `${event}-${day}-${n}` with `n` counting that country's pending items, so they are unique. Targets: the
  province (province event) or `mostRestless` (country event); `building` drawn among the province's
  buildings for an event with `hasBuilding`; `advisorType` drawn among hired posts for an event with
  `hasAdvisor`. `advanceDay` calls `rollEvents` last, after manpower on a 1st.

- [ ] **Step 4: Run the sim tests**

Run: `pnpm vitest run src/sim`
Expected: PASS. Earlier tests that pinned dice outcomes may need a new seed or setup (Global Constraints).

- [ ] **Step 5: Commit**

```bash
git add src/sim
git commit -m "feat(sim): events fire for every country, and the player's wait for an answer"
```

---

### Task 5: Answering events and taking decisions

**Files:**
- Modify: `src/sim/commands.ts`, `src/sim/commands.test.ts`
- Create: `src/sim/decisions.ts`, `src/sim/decisions.test.ts`

**Interfaces:**
- Consumes: Tasks 3-4.
- Produces:

```ts
// commands.ts: Command gains
  | { type: 'answerEvent'; instance: string; option: string }
  | { type: 'dismissEvent'; instance: string }
  | { type: 'takeDecision'; decision: string }
// decisions.ts
/** Why `country` can't take `decision` now (each unmet reason), or [] when it can. */
export function decisionProblems(state: GameState, rules: GameRules, country: string, decision: Decision): Refusal[]
```

Refusal keys: `ui.event.gone` (no such pending item, or the wrong kind for the command),
`ui.event.unknownOption`, `ui.event.needGold`, `ui.event.needFood`, `ui.decision.unknown`,
`ui.decision.notYours` (not in its `who`), `ui.decision.cooldown` (params: `months`), `ui.decision.conditions`.

- [ ] **Step 1: Write the failing tests**

```ts
test('answering an event applies its option and removes it', …)
test('answering with a gamble queues its result for the player', …) // pending gains { kind: 'result', outcome }
test('a result is dismissed, not answered', …) // answerEvent on a result → 'ui.event.gone'; dismissEvent removes it
test('answering an event the player can\'t pay is refused and changes nothing', …)
test('answering an event whose advisor is gone changes nothing else', …) // fire the advisor between firing and answering
test('answering an unknown event or option is refused', …)
test('taking the royal festival pays 3 months of tax and starts its modifier', …)
test('a decision on cooldown is refused with the months left', …) // takes it, then again → 'ui.decision.cooldown', months '60'
test('a decision the country can\'t pay is refused', …)
test('a decision for other countries is refused', …)
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/sim/commands.test.ts src/sim/decisions.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** in `commandRefusal` and `applyCommand`; an accepted `takeDecision` applies the
  decision's effects through `applyEffects` with `from: 'decision'` and sets its cooldown day.

- [ ] **Step 4: Run the sim tests**

Run: `pnpm vitest run src/sim`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/sim
git commit -m "feat(sim): answer events and take decisions, by command"
```

---

### Task 6: Views: the pop-up, decisions, modifiers in tooltips, the Events lines

**Files:**
- Create: `src/ui/event-view.ts`, `src/ui/event-view.test.ts`, `src/ui/decisions-view.ts`,
  `src/ui/decisions-view.test.ts`
- Modify: `src/ui/economy-view.ts`, `src/ui/stability-view.ts`, `src/ui/text-keys.ts`,
  `content/base/localization/en/ui.yaml`, and their tests

**Interfaces:**
- Consumes: Tasks 1-5.
- Produces:

```ts
export interface EventOptionView { id: string; label: string; lines: readonly string[]; disabled: string | null }
export interface EventPopupView {
  instance: string
  kind: 'event' | 'result'
  title: string
  body: string
  /** The event's province key, for the title's link; null for none. */
  province: string | null
  /** Options for an event; one ("So be it") for a result. */
  options: readonly EventOptionView[]
  /** How many more wait behind this one. */
  waiting: number
}
export function eventPopupView(game: GameState, rules: GameRules, country: string, text: Text, provinceName: (key: string) => string): EventPopupView | null
/** One line per effect, with real amounts: "Gold −52", "Stability −5 on the 1st", "Kivela: population −3%", "1 in 2: …". */
export function effectLines(game: GameState, rules: GameRules, country: string, targets: EventTargets, effects: readonly Effect[], text: Text, provinceName: (key: string) => string): string[]
export interface DecisionRowView { id: string; name: string; text: string; lines: readonly string[]; disabled: string | null; reasons: readonly string[] }
export function decisionsView(game: GameState, rules: GameRules, country: string, text: Text): DecisionRowView[]
```

- [ ] **Step 1: Write the failing tests**

```ts
// event-view.test.ts
test('the pop-up shows the oldest waiting event with its province named', …)
test('each option lists its effects with real amounts', …) // gold −1 month shows the gold amount monthOfTax gives
test('a greyed option says why', …) // disabled === t('ui.event.needGold')
test('a gamble lists its odds and outcomes', …) // "1 in 2: Stability +3", "1 in 2: Kivela rises in revolt"
test('a result shows what happened with one button', …)
test('a result whose revolt found no province says the unrest came to nothing', …)
// decisions-view.test.ts
test('the royal festival shows its cost and effect', …)
test('a decision on cooldown is greyed with the months left', …)
// stability-view.test.ts
test('the stability tooltip lists each stabilityTarget modifier with its months left', …)
test('the month\'s event pushes show before the 1st', …)
test('the province stability tooltip names a revolt modifier', …)
// economy-view.test.ts
test('the gold and food tooltips have an Events line', …)
test('the province gold tooltip notes its tax and corruption modifiers', …)
test('the farming tooltip has an Events line for a farming modifier', …)
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/ui`
Expected: FAIL.

- [ ] **Step 3: Implement.** New `UI_TEXT` keys (English in `ui.yaml`): `event.needGold` "Not enough
  gold", `event.needFood` "Not enough food", `event.gone`, `event.unknownOption`, `event.soBeIt` "So be
  it", `event.waiting` "An event is waiting", `event.more` "{count} more waiting", `event.noProvince` "The
  unrest came to nothing.", effect lines (`event.effect.gold` "Gold {amount}", `.food`, `.stability`
  "Stability {amount} on the 1st", `.population` "{province}: population {amount}", `.modifier.<kind>`
  "{amount} for {months} months", `.taxLevel`, `.revolt` "{province} rises in revolt", `.loseBuilding`
  "{building} is lost", `.spread` "{chance} it spreads in the region", `.advisorLeaves` "{advisor}
  leaves", `.chance` "{n} in {d}: {effect}"), `decision.cost`, `decision.take` "Take",
  `decision.cooldown` "Cooldown: {months} months left", `decision.unknown`, `decision.notYours`,
  `decision.conditions`, `econ.events` "Events", `province.farmEvents` "Events", and `modifier.left`
  "{source} {amount} · {months} months left". Odds show as the smallest fraction of the chance in hundredths
  (60% → "3 in 5"). Months left round up.

- [ ] **Step 4: Run the UI tests**

Run: `pnpm vitest run src/ui`
Expected: PASS, including `text-keys.test.ts` (English has every key).

- [ ] **Step 5: Commit**

```bash
git add src/ui content/base/localization
git commit -m "feat(ui): the event pop-up, decisions and event modifiers, as views"
```

---

### Task 7: The pop-up, the Decisions panel and the held clock

**Files:**
- Create: `src/ui/EventPopup.tsx`, `src/ui/EventPopup.test.tsx`, `src/ui/DecisionsPanel.tsx`,
  `src/ui/DecisionsPanel.test.tsx`
- Modify: `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/TopBar.tsx`, `src/ui/TopBar.test.tsx`,
  `src/ui/use-game-clock.ts`, `src/ui/game-clock.ts`, `src/ui/e2e-hook.ts`, `src/ui/global.css`

**Interfaces:**
- Consumes: Task 6's views; Task 4's `fireEvent`.
- Produces:
  - `EventPopup` props `{ view: EventPopupView; onCommand(command: Command): void; onSelectProvince(key: string): void }`;
    test IDs `event-popup`, `event-option-<id>`.
  - `DecisionsPanel` props `{ rows: readonly DecisionRowView[]; onCommand(command: Command): void; onClose(): void }`;
    test IDs `decisions-panel`, `decision-<id>`, `take-<id>`.
  - `TopBar` gains `held: boolean`: the speed display shows paused and the pause button's tooltip says
    "An event is waiting".
  - `useGameClock` takes `player: string` (passed to `newGame`) and returns `transform(edit: (s: GameState) => GameState): void`;
    `GameClock.transform` does the same. Only the e2e hook calls it.
  - `installE2EGameHook(hook: { fireEvent(event: string, province: string | null): void }, mode?)` installs
    `globalThis.__e2eGame` in e2e builds only, beside the camera hook.

- [ ] **Step 1: Write the failing tests**

```ts
// EventPopup.test.tsx
test('clicking an option sends answerEvent', …)
test('a disabled option can\'t be clicked and its tooltip says why', …)
test('a result\'s button sends dismissEvent', …)
test('the province in the title selects it', …)
// DecisionsPanel.test.tsx
test('Take sends takeDecision', …)
test('a greyed decision lists its reasons in its tooltip', …)
// App.test.tsx (frames driven by hand, seed fixed)
test('a waiting event holds the clock until it is answered', …) // fire through transform; frames pass; date unchanged; answer; frames pass; date moves
test('Space does nothing while an event waits', …)
test('C opens the Decisions panel', …)
// TopBar.test.tsx
test('a held clock shows paused and says an event is waiting', …)
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/ui`
Expected: FAIL.

- [ ] **Step 3: Implement.** `App` derives `held = game.countries[player].pending.length > 0`; `running`
  adds `&& !held`; `handleAction` drops `speed.pause` while held (read through a ref, like `menuOpen`).
  The pop-up renders inside `.map-area`, centred, above the side panels and below the game menu; it is not
  `inert`-ing anything. The Decisions panel replaces the empty `SidePanel` for `decisions`. The e2e game
  hook is installed from `App` in an effect, behind `import.meta.env.MODE === 'e2e'`.

- [ ] **Step 4: Run the UI tests**

Run: `pnpm vitest run src/ui`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui
git commit -m "feat(ui): event pop-ups hold the clock, and the Decisions panel takes the royal festival"
```

---

### Task 8: Wiki, docs and the end-to-end test

**Files:**
- Create: `content/base/wiki/en/events.md`, `content/base/wiki/en/decisions.md`, `tests/e2e/events.spec.ts`
- Modify: `content/base/wiki/en/stability.md`, `advisors.md`, `gold-and-tax.md`; `content/base/localization/en/wiki.yaml`
  if article keywords need text; `src/data/content/base-pack.test.ts` (article order);
  `tests/e2e/launch-app.ts` (a `fireEvent` helper); `docs/design/14-events-decisions.md`,
  `06-government.md`, `17-ui-controls.md`, `roadmap.md`, `open-questions.md`

- [ ] **Step 1: Write the failing end-to-end test** `tests/e2e/events.spec.ts`:

```ts
test('an event holds the clock until it is answered', async () => {
  // fireEvent(page, 'famine', <a Seirone province key>)
  // expect getByTestId('event-popup') visible, title contains the province name
  // Space; wait 2 s at x5; the date is unchanged
  // click event-option-fend; the pop-up is gone
  // Space; the date moves
})
test('the royal festival is taken from the Decisions panel', async () => {
  // press c; click take-royal_festival; stat-gold drops; the take button is greyed with the cooldown
  // hover stat-stability: the tooltip lists "Hold a royal festival +10"
})
```

- [ ] **Step 2: Build and run it to see it fail**

Run: `pnpm build:e2e && pnpm playwright test tests/e2e/events.spec.ts`
Expected: PASS if Tasks 1-7 are right (the hook and the panel exist); a failure points to the wiring.
(This is the one step that may pass on its first run, as 6b's did; ledger it if so.)

- [ ] **Step 3: Write the wiki and docs.** `events.md` (topic `government`, order 6): how often events
  come, that they are dilemmas, that the pop-up holds the clock, months of tax, timed modifiers,
  gambles and their odds, that other countries take a default. `decisions.md` (order 7): the panel, the
  royal festival, cooldowns. Stability: event pushes and modifiers. Advisors: they may retire. Gold and
  tax: the Events line and months of tax. Update `base-pack.test.ts`'s government article order to
  `['stability', 'tax-level', 'revolts', 'advisors', 'manpower', 'events', 'decisions']`. Design docs: 14
  (the event system and the 12 events as built, dilemma costs on refusals, the royal festival), 06 (event
  pushes, modifiers, advisors retire), 17 (the pop-up and the held clock, the Decisions panel), roadmap
  (Phase 7: 7a built 2026-12-05), open questions #3 (the 12 events built; more to come with later systems).

- [ ] **Step 4: Run every check**

Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add -A content/base docs tests src/data/content/base-pack.test.ts
git commit -m "docs: events and decisions in the wiki and design docs"
```
