# Phase 9a: Armies — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The player recruits regiments of their faction's named units in their own provinces, watches them
train, gathers them into armies with commanders and mercenaries, and right-clicks to march them across the
map with the path and its days showing. Every country's standing armies stand on the map as counters. Armies
cost gold, food, equipment and manpower, line by line, and suffer attrition over their supply limit. The
Military panel (M) and the army in the left panel show it all.

**Architecture:** New data (`common/units.json`, `common/rosters.json`, `common/military.json`, a `roster`
on each country, the barrack and stable, the manpower refill, `scenarios/149/armies.json`) becomes
`GameRules.military` and `GameRules.start.armies`. The state gains `GameState.military` (armies, training,
commanders, candidates), `CountryState.manpowerPool` and new ledger lines. Soldiers' food is eaten inside
`runEconomyDay` (so a short store is shared with the people); everything else runs in a new daily step,
`militaryDay`, after construction: training, movement, attrition, refill, morale, upkeep, salaries,
contracts. Player actions are commands in `src/sim/military-commands.ts`. Commanders' rolls use the game's
dice.

**Tech Stack:** TypeScript, React, PixiJS, Vitest (+ jsdom, Testing Library), Zod (import `z` from
`src/data/zod.ts`), Playwright, pnpm.

**Spec:** [docs/superpowers/specs/2026-12-08-phase-9-armies-war-design.md](../specs/2026-12-08-phase-9-armies-war-design.md)
(the 9a goals; "Units", "Rosters", "Manpower", "Recruiting", "Armies and movement", "Supply, attrition,
upkeep and food", "Commanders", "Mercenaries", "Standing armies"; "UI", "Data", "Testing"). Read it before
Task 1. The 8b plan ([2026-12-07-phase-8b-trade.md](2026-12-07-phase-8b-trade.md)) and its code
(`src/sim/trade*.ts`, `src/data/content/trade-content.ts`, `src/ui/trade-view.ts`, `src/ui/TradePanel.tsx`)
show the patterns this one follows; the advisors (`src/sim/advisors.ts`) are the pattern for commanders.

## Global Constraints

- **Branch:** `phase-9/armies` (the spec is its first commit). Commit per task; never push without asking
  the developer.
- **Whole numbers:** every game quantity is a whole number of millionths (`Fixed`); data loads through
  `fixed()` and `percent()`. A regiment's soldiers are `Fixed` (1,000 soldiers is `fixed(1000)`); the manpower
  pool is `Fixed` soldiers. **Multiply per regiment, never a country's total soldiers by a ratio**: `mul`
  throws past 2^53, and 447,750 soldiers × a ratio is past it. Days are whole numbers.
- **No `Math.random`** in `src/sim/`, and `src/sim/` imports nothing from render, ui, input, app or data.
- **Commander candidates roll with the game's dice**, on the start date and each 1 January, after the
  advisors' roll, **for the player's country only** (`state.player`; none when it is null). Base-content tests
  that pin a dice outcome with a player may land on new numbers: change the setup (seed or state), never the
  rule it checks, and ledger each such change as a ruling (as 8a did).
- **Every stock's ledger lines add up to its change**, for every country, and the manpower pool's lines add
  up to its change. The army never moves gold, food, equipment or manpower without a line.
- **Visible text goes through localization keys** (`UI_TEXT`, plurals where a number is counted); data keys
  the loader requires: `unit.<id>.name`, `roster.<id>.name`, `building.<id>.name|effect|where` for the barrack
  and stable.
- **A refused command always says why** (`ui.military.refusal.*`), and a refusal never changes the state.
- **Other countries' armies never move, recruit, merge, split or hire.** Only the player's commands touch the
  military state; the daily step treats every country's armies alike (upkeep, food, supply, refill).
- **A change is ready** when `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`,
  `pnpm build:e2e` and `pnpm test:e2e` all pass.

## Decisions this plan makes (for the developer to check)

- **Trait attack and defense take hold in 9b**, with the battles that use them; 9a leaves them in
  `LATER_TRAIT_EFFECTS`. Showing "in force" for a bonus nothing can use would mislead.
- **"Allies' land" means an alliance treaty or fellow Federation membership** (the Federation's standing
  pact). Unowned land is open; wasteland, sea and every other country's land are closed.
- **Soldiers eat inside the day's economy**, after the people: the day's demand is people + soldiers; when
  the store runs short, the unmet food is shared by their demands, and the ledger shows `food.eaten`
  (people) and `food.armies` (soldiers) as what each actually ate.
- **The food shortage that weakens armies** is last month's national share unmet, `foodUnmet ÷ (people's
  and soldiers' demand)`, rounded down to whole 10% steps.
- **The manpower pool** is a new `CountryState.manpowerPool` (Fixed soldiers); `CountryState.manpower` stays
  the maximum, recomputed on each 1st as now, and the pool is cut to it. The pool refills on the 1st after the
  maximum is set. A month's manpower lines: `refill`, `recruiting`, `refilling`, `disbanded`.
- **Training ends at the start of a day**: a regiment recruited today with 30 days to train joins an army 30
  days later. It joins the player's army in that province that has no path, the lowest-numbered first; else a
  new army.
- **A move's path is found once, when ordered** (fastest by days at order time); each day's progress counts
  toward the next province's days as computed that day, so a slower regiment merged in mid-step slows it.
- **Merge** takes every idle army of the player in the selected army's province (no path); the result keeps
  the selected army's ID, number and commander, and has no path. Other commanders become unassigned.
- **Split** needs 2 or more regiments; regiments sorted by unit then ID alternate between the old army and a
  new one with the lowest free number, no commander, the same morale and no path.
- **Disband** returns each non-mercenary regiment's soldiers to the pool; a commander on it becomes
  unassigned. A training regiment cancelled refunds its gold, equipment and manpower.
- **Armies are numbered per country**; a number is free again once its army is gone.
- **Standing armies are generated once** by a throwaway script from the base pack's numbers, then saved as
  `scenarios/149/armies.json` and edited by hand; the data test checks the result, not the script.
- **The counters are drawn by PixiJS** in a screen-space layer above the map, laid out by a pure function
  (`counterLayout`) that the renderer draws from and `MapView` hit-tests against, so a click on a counter
  selects its army and never reaches the province under it.
- **The wiki gains an Army topic** (after Trade) with Armies, Units, Recruiting, Commanders, Mercenaries and
  Supply and attrition.

## Review Focus

1. **Big numbers:** Aidmir's 45 regiments and 447,750-soldier pool through a year of upkeep, refill and
   attrition never throw from `mul` or `roundDiv`. (Task 4 test "Aidmir's whole army runs a year without
   overflow".)
2. **Impossible moves:** ordering a move to the province it stands in, to an island, to a sea zone or
   wasteland, into a foreign country's land, or for another country's army is refused with its reason and
   changes nothing. (Task 3 test "every impossible move is refused and changes nothing".)
3. **The last coin and the last soldier:** recruiting with exactly the gold, equipment and 1,000 manpower
   succeeds and leaves 0; one millionth short is refused; refilling with a pool or equipment smaller than the
   day's need refills only what they pay for, and the lines add up. (Task 2 test "recruiting with exactly
   enough leaves nothing"; Task 4 test "refill stops at what the pool and equipment can pay".)
4. **Armies that vanish:** a mercenary contract ending, a merge or a disband removes an army the UI has
   selected; the left panel closes and nothing throws. A mercenary leaving a mixed army takes only its own
   regiment. (Task 5 test "a contract's end takes only its regiment, and an emptied army is gone"; Task 8
   test "the left panel closes when its army is gone".)
5. **A regiment trained beside a marching army:** training ends in a province whose only army is moving; it
   forms a new army instead of joining one mid-march. (Task 2 test "a trained regiment never joins an army on
   the move".)

---

### Task 1: Military data

**Files:**
- Create: `src/sim/military-rules.ts`, `src/data/content/military-content.ts` (schemas and conversion),
  `content/base/common/units.json`, `content/base/common/rosters.json`, `content/base/common/military.json`,
  `content/base/localization/en/military.yaml`
- Modify: `src/sim/game.ts` (`GameRules.military`), `src/sim/government-rules.ts` (manpower
  `refillMonths`), `src/sim/economy-rules.ts` (`BuildingEffects.trainingCut`), `src/sim/index.ts`,
  `src/data/content/schemas.ts` (country `roster`, building effect `trainingCutPercent`),
  `src/data/content/economy-content.ts`, `src/data/content/load-content.ts`,
  `src/data/content/test-pack.ts`, `src/sim/test-rules.ts` (`TEST_MILITARY_RULES`),
  `content/base/common/countries.json`, `content/base/common/buildings.json`,
  `content/base/common/government.json`, `content/base/localization/en/map.yaml` (barrack, stable)
- Test: `src/data/content/load-content.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces (in `src/sim/military-rules.ts`, exported from `src/sim/index.ts`):

```ts
export const UNIT_CLASSES = ['base', 'lightInfantry', 'auxiliary', 'heavyInfantry', 'lightCavalry', 'heavyCavalry'] as const
export type UnitClass = (typeof UNIT_CLASSES)[number]
export interface UnitRules {
  id: string
  class: UnitClass
  /** Matchup tags: infantry, light_infantry, heavy_infantry, cavalry, light_cavalry, heavy_cavalry, shock, artillery, base, armored. */
  tags: readonly string[]
  attack: Fixed; defense: Fixed; mobility: Fixed; morale: Fixed
  gold: Fixed; equipment: Fixed; upkeepPerMonth: Fixed
  trainDays: number
  elite: boolean
  strongAgainst: readonly string[]; weakAgainst: readonly string[]
  /** Terrain or feature ID → ratios; absent is 0. */
  terrain: Readonly<Record<string, { attack: Fixed; defense: Fixed; mobility: Fixed }>>
  /** Archers' attack, engineers' mobility and food saving, per regiment (ratios); 0 for others. */
  auxiliary: { attack: Fixed; mobility: Fixed; food: Fixed }
  /** Null unless hired as a mercenary: its contract in days, and the most days it may run in total. */
  mercenary: { days: number; maxDays: number } | null
  /** Recruitable only with an active international route with a country of this roster (Siege Artillery: 'kush'). */
  needsRouteWithRoster: string | null
}
export interface MilitaryRules {
  units: readonly UnitRules[]                       // data order
  /** Roster ID → unit IDs in data order. */
  rosters: Readonly<Record<string, readonly string[]>>
  /** Country ID → roster ID. */
  countryRoster: Readonly<Record<string, string>>
  regimentSize: Fixed                               // fixed(1000)
  movement: { daysBase: number; terrainCost: Readonly<Record<string, Fixed>>; infrastructurePerLevel: Fixed }
  supply: { base: number; perInfrastructure: number; ownLand: Fixed; desert: Fixed; coldWinter: Fixed; winterMonths: readonly number[] }
  attrition: { perTenPercentOver: Fixed; desert: Fixed; perTenPercentShort: Fixed }
  food: { perSoldiers: number; perDay: Fixed }     // 0.15 a day per 5,000
  shortage: { perTenPercent: Fixed }               // −5% attack, defense, mobility
  refillPerMonth: Fixed                             // 10% of full strength
  moraleRecovery: { friendly: Fixed; elsewhere: Fixed }  // 10%, 5% of max a day
  moraleScale: Fixed                                // max morale = weighted morale × 10
  commanders: { candidates: number; statChances: readonly number[]; ageMin: number; ageMax: number; salaryPerPoint: Fixed;
    death: { base: Fixed; fromAge: number; perYear: Fixed }; retire: { fromAge: number; chance: Fixed } }
  mercenaries: { costMultiplier: Fixed; upkeepMultiplier: Fixed; noticeDays: number }
  /** The roster of the countries that aren't playable. */
  minorRoster: string
}
```

  `GovernmentRules.manpower` gains `refillMonths: number` (120). `BuildingEffects` gains
  `trainingCut: { infantry: Fixed; cavalry: Fixed }` (barrack 20% infantry, stable 20% cavalry; infantry is
  the base, light infantry, heavy infantry and auxiliary classes; cavalry the two cavalry classes).
- `TEST_MILITARY_RULES` in `src/sim/test-rules.ts`: a small set used by Tasks 2-6: rosters `test` (units
  `levy` base 2/2, `spear` light infantry, `knight` heavy cavalry, `archer` auxiliary archers, `engineer`
  auxiliary engineers, `sellsword` light infantry mercenary 12/36 months) and `other` (`levy`, `siege`
  with `needsRouteWithRoster: 'test'`); every test country on `test` except `east` on `other`. Values as the
  spec's base pack.

- [ ] **Step 1: Write the failing data tests:**

```ts
// load-content.test.ts
test('the military data loads into the rules', …)              // a unit's stats, a roster, a country's roster
test('an unknown unit in a roster is reported by name', …)      // "common/rosters.json: rosters.test: unknown unit \"nope\""
test('a country with no roster is reported', …)
test('a unit needs its name text', …)                           // "unit.<id>.name"
// base-pack.test.ts
test('every faction recruits its own roster', …)
//   leon: levy_farmers, pikemen, auxiliary_archers, auxiliary_engineers, auxiliary_artillery, heavy_pikemen,
//         arquebusiers, pistolier, knights_of_the_realm, hussar; the 12 Kush kingdoms share 'kush';
//   dagoria, white_mountain, ipiron, sarga, black_forest, eccitia, steppe, archipelago_natives use 'minor'
test('units carry the class stats of the Units doc', …)
//   pikemen 6/4, mobility 5, morale 2, 20 gold, 0 equipment, 0.5 upkeep, 90 days;
//   heavy_pikemen 8/8, 40 gold, 10 equipment, 180 days; knights_of_the_realm 10/7, 60 gold, 15 equipment, 240 days;
//   slave_infantry 1/1, 5 gold, 0.1; conscripts 2/1, 8 gold, 0.15; levy_farmers 2/2, 10, 0.2; militia 3/3, 15, 0.3;
//   hussar (special light cavalry) attack 5.75, defense 3.45, 42 gold, 0.96 upkeep; rangers 6/4, mobility 6, 360 days;
//   war_elephants attack 12.5, upkeep 2.25
test('mercenaries and the siege artillery carry their conditions', …)
//   pirate_mercenary { days: 180, maxDays: 180 }; dagorian_nomads { days: 360, maxDays: 1080 };
//   siege_artillery needsRouteWithRoster 'kush'
test('the barrack and stable cut training by 20%', …)
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/data`, FAIL (no military files).

- [ ] **Step 3: Implement** the schemas and conversion (`military-content.ts`, as `trade-content.ts`), the
  data files (stats from the spec's class table; specials +15% attack and defense and +20% gold, equipment
  and upkeep, rounded to the millionth; Rangers and War Elephants as the spec says; terrain effects from the
  spec's terrain rules, keyed by terrain or feature ID, `marsh` for "muddy"), the rosters, `roster` on every
  country, the two buildings (60 gold, 30 goods, 120 days, 0.5 gold a month, one per province), the refill
  months, the English names, and the loader's checks (unknown unit, roster, tag in a matchup, missing text).
  A unit's `trainDays` is its months × 30.

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint` — PASS.

- [ ] **Step 5: Commit** — `feat(data): units, rosters and military rules load from the content pack`.

---

### Task 2: Manpower pool, recruiting and training

**Files:**
- Create: `src/sim/military.ts` (state types, helpers), `src/sim/military-commands.ts`,
  `src/sim/military-day.ts`, `src/sim/military.test.ts`
- Modify: `src/sim/game.ts` (`GameState.military`, `newGame`, `advanceDay`), `src/sim/economy-state.ts`
  (`CountryState.manpowerPool`, `Ledger.gold.recruiting`, `Ledger.equipment.recruiting`, `Ledger.manpower`),
  `src/sim/manpower.ts` (pool refill and cut), `src/sim/commands.ts` (`MilitaryCommand` joins `Command`),
  `src/sim/index.ts`, `content/base/localization/en/ui.yaml` (refusals)

**Interfaces:**
- Consumes: Task 1's `MilitaryRules`, `UnitRules`.
- Produces (in `src/sim/military.ts`):

```ts
export interface Regiment {
  id: string
  unit: string
  /** Soldiers, 0 to the regiment size. */
  soldiers: Fixed
  /** Null for a recruited regiment; a mercenary's contract: its last day, and the days it has run in total so far. */
  mercenary: { ends: number; totalDays: number } | null
}
export interface Army {
  id: string
  country: string
  /** Shown as "Army 3": the lowest number free in its country when it formed. */
  number: number
  province: string
  regiments: readonly Regiment[]
  /** A commander's ID, or null. */
  commander: string | null
  /** Current morale points (0..maxMorale). */
  morale: Fixed
  /** Provinces still to enter, next first; empty when idle. */
  path: readonly string[]
  /** Days already spent toward path[0]. */
  progress: number
}
export interface Training { id: string; country: string; province: string; unit: string; daysLeft: number }
export interface Commander { id: string; given: string; family: string; offense: number; defense: number; born: number }
export interface MilitaryState {
  armies: Readonly<Record<string, Army>>
  training: readonly Training[]
  /** Hired commanders by country. */
  commanders: Readonly<Record<string, readonly Commander[]>>
  /** The player's candidates. */
  candidates: readonly Commander[]
  /** The next number for army, regiment, training and commander IDs ("army-7", "regiment-12", …). */
  nextId: number
}
export function emptyMilitary(): MilitaryState
export function armiesOf(state: GameState, country: string): Army[]          // by number
export function unitOf(rules: GameRules, id: string): UnitRules              // throws on unknown
export function maxMorale(rules: GameRules, army: Army): Fixed              // weighted morale × moraleScale
export function trainingDays(state: GameState, rules: GameRules, province: string, unit: string): number  // barrack/stable cut, rounded up
export function recruitCost(rules: GameRules, unit: string): { gold: Fixed; equipment: Fixed; manpower: Fixed }
export function recruitProblem(state: GameState, rules: GameRules, country: string, province: string, unit: string): Refusal | null
export function hasRouteWithRoster(state: GameState, rules: GameRules, country: string, roster: string): boolean
```

  `military-commands.ts`: `export type MilitaryCommand = { type: 'recruit'; province: string; unit: string }
  | { type: 'cancelTraining'; training: string } | …` (Tasks 3 and 5 add the rest),
  `isMilitaryCommand`, `militaryCommandRefusal(state, rules, country, command): Refusal | null`,
  `applyMilitaryCommand(state, rules, country, command): GameState`.
  `military-day.ts`: `export function militaryDay(state: GameState, rules: GameRules): GameState` (this task:
  training only), called in `advanceDay` after `advanceConstruction`.
  `Ledger.manpower: { refill: Fixed; recruiting: Fixed; refilling: Fixed; disbanded: Fixed }`.
  Refusal keys: `ui.military.refusal.notOwned`, `.inRevolt`, `.notInRoster`, `.mercenary` (hire it instead),
  `.gold`, `.equipment`, `.manpower`, `.needsRoute` (param `roster`), `.noTraining`.

- [ ] **Step 1: Write the failing tests** (`military.test.ts`, test rules):

```ts
test('recruiting pays gold, equipment and 1,000 manpower at once and starts training', …)
//   knight: gold −60, equipment −15, pool −1000, Ledger gold.recruiting −60, equipment.recruiting −15,
//   manpower.recruiting −1000; training daysLeft 240
test('recruiting with exactly enough leaves nothing; a millionth short is refused', …)
test('a refused recruit says why and changes nothing', …)   // not owned, revolt, other roster, gold, manpower, equipment
test('a barrack cuts infantry training by 20%, a stable cavalry', …)  // spear 90 → 72; knight 240 → 192; levy with stable 30
test('siege needs an active route with a country of its roster', …)  // refused 'needsRoute' {roster:'test'}; with an open, active route to a 'test' country: ok
test('a trained regiment joins the idle army there, or forms Army N', …)
//   full soldiers (1000), morale = max morale; numbers: first army 1, next 2; a disbanded number is reused
test('a trained regiment never joins an army on the move', …)
test('cancelling training refunds gold, equipment and manpower', …)
test('the pool refills 1/120 of the maximum on the 1st and never passes it', …)
test('the pool starts full and is cut to a lower maximum', …)
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/sim/military.test.ts`, FAIL.

- [ ] **Step 3: Implement** the types, helpers, the two commands, training in `militaryDay`, the pool in
  `withManpower` (refill `roundDiv(max × ONE, refillMonths)`, never above the maximum, line
  `manpower.refill`), `newGame` with `emptyMilitary()` and a full pool. The pool's month lines go into
  `Ledger.manpower` and reset with the ledger.

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint` — PASS (fix pinned base-content numbers
  only by setup, with a ruling each).

- [ ] **Step 5: Commit** — `feat(sim): recruiting from a manpower pool, with training sped by the barrack and stable`.

---

### Task 3: Armies on the move

**Files:**
- Create: `src/sim/army-paths.ts`, `src/sim/army-paths.test.ts`
- Modify: `src/sim/military.ts`, `src/sim/military-commands.ts`, `src/sim/military-day.ts`,
  `src/sim/military.test.ts`, `content/base/localization/en/ui.yaml`

**Interfaces:**
- Consumes: Task 2's state and commands.
- Produces:

```ts
// army-paths.ts
/** Whether `country`'s armies may stand in `province`: its own, an ally's (alliance or Federation), or unowned land. */
export function mayEnter(state: GameState, rules: GameRules, country: string, province: string): boolean
/** The army's mobility entering `province` today (Fixed): slowest regiment after terrain, × (1 + engineers + infrastructure), less shortage. */
export function armyMobility(state: GameState, rules: GameRules, army: Army, province: string): Fixed
/** Whole days to enter `province`: ceil(daysBase ÷ mobility × terrain cost). */
export function stepDays(state: GameState, rules: GameRules, army: Army, province: string): number
/** The fastest path by days (Dijkstra over land neighbours `mayEnter` allows; ties by province order), or null. */
export function findPath(state: GameState, rules: GameRules, army: Army, to: string): { path: string[]; days: number } | null
```

  Commands: `{ type: 'moveArmy'; army: string; to: string }`, `{ type: 'stopArmy'; army: string }`,
  `{ type: 'mergeArmies'; army: string }`, `{ type: 'splitArmy'; army: string }`,
  `{ type: 'disbandArmy'; army: string }`. Refusals: `.notYourArmy`, `.alreadyThere`, `.noLandPath`,
  `.closed` (param `province`: another country's land), `.notMoving`, `.nothingToMerge`, `.tooSmallToSplit`.
  `militaryDay` moves every army with a path one day (progress + 1; on reaching `stepDays`, it enters
  `path[0]`, progress 0, and continues).

- [ ] **Step 1: Write the failing tests:**

```ts
// army-paths.test.ts
test('days to enter a province follow mobility and terrain', …)
//   light infantry (5) into plains: 10; into mountains: 20; heavy cavalry (5, −50% mobility in mountains) into mountains: 40;
//   infrastructure 3 in the entered province: 50 / (5 × 1.10) = 9.09 → 10
test('an army moves at its slowest regiment, sped by engineers', …)  // spear + knight → knight's 5; + 2 engineers +10%
test('the fastest path goes around slow ground', …)
test('allies\' and unowned land are open; other countries\' closed', …)
// military.test.ts
test('a moving army enters each province when its days are done and stops at the end', …)
test('every impossible move is refused and changes nothing', …)
//   to its own province, an island (no land path), a closed country's land, another country's army, an unknown province
test('stop lets the army finish the step it is on', …)
test('merge gathers idle armies in the province into the selected one', …)  // commanders of the others unassigned
test('split alternates regiments by unit into a new army', …)               // 1 regiment: refused tooSmallToSplit
test('disband returns soldiers to the pool and frees the commander', …)
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/sim`, FAIL.

- [ ] **Step 3: Implement** the paths, the five commands and daily movement. A province's terrain cost uses
  its terrain; the regiment's terrain mobility effect uses its terrain and each of its features (`cold`,
  `shore`), summed.

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint` — PASS.

- [ ] **Step 5: Commit** — `feat(sim): armies march the fastest land path, and merge, split, stop and disband`.

---

### Task 4: Upkeep, food, supply, attrition and refill

**Files:**
- Modify: `src/sim/military-day.ts`, `src/sim/economy-day.ts` (soldiers eat), `src/sim/economy-state.ts`
  (`Ledger.gold.armies`, `Ledger.food.armies`, `Ledger.equipment.refilling`), `src/sim/military.ts`
  (`supplyLimit`, `foodShort`, `soldiersOf`), `src/sim/military.test.ts`

**Interfaces:**
- Produces (in `military.ts`):

```ts
/** Regiments the province supplies for `country` today. */
export function supplyLimit(state: GameState, rules: GameRules, country: string, province: string): number
/** Last month's national food shortfall, rounded down to whole 10% steps (0, 100_000, … ONE). */
export function foodShort(state: GameState, country: string): Fixed
/** A country's soldiers in armies (Fixed), and their food a day after engineers' savings. */
export function soldiersOf(state: GameState, country: string): Fixed
export function soldierFood(state: GameState, rules: GameRules, country: string): Fixed
```

- [ ] **Step 1: Write the failing tests:**

```ts
test('every regiment costs its upkeep a day, as the gold line Armies', …)   // spear 0.5/30; training pays none; mercenary ×1.5
test('soldiers eat 0.15 food a day per 5,000, less engineers\' saving', …)  // 12 regiments → 0.36; 2 engineers −20%
test('a short store is shared by people and soldiers, line by line', …)
test('the supply limit doubles at home, halves in desert and cold winters', …)  // infra 5: 10 abroad, 20 at home; cold in January ½
test('an army over supply loses 1% a month for each 10% over', …)          // 22 regiments at a 20 limit: 10% over → 1%/month, a 30th a day
test('armies in desert lose 1% a month; a food shortage adds 1% per 10% short', …)
test('refill restores 10% a month at home, paid from the pool and equipment', …)  // not abroad, not mercenaries
test('refill stops at what the pool and equipment can pay', …)
test('morale recovers 10% of its maximum a day at home, 5% abroad', …)
test('Aidmir\'s whole army runs a year without overflow', …)              // base pack, 45 regiments, every line adds up
test('a year of armies keeps every ledger adding up', …)                    // gold, food, equipment and the manpower pool, every country
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/sim`, FAIL.

- [ ] **Step 3: Implement** in the order: soldiers' food inside `runEconomyDay` (demand people + soldiers,
  unmet shared by demand), then in `militaryDay` after movement: attrition (per army: over-supply steps,
  desert, shortage; losses per regiment by soldiers), refill, morale, upkeep. Attrition and refill are per
  regiment, rounded to the millionth.

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint` — PASS.

- [ ] **Step 5: Commit** — `feat(sim): armies cost upkeep and food, suffer attrition over supply and refill at home`.

---

### Task 5: Commanders and mercenaries

**Files:**
- Create: `src/sim/commanders.ts`, `src/sim/commanders.test.ts`
- Modify: `src/sim/military-commands.ts`, `src/sim/military-day.ts`, `src/sim/game.ts` (`newGame`, 1
  January), `src/sim/succession.ts` (`Notice` gains `commanderGone` and `contractEnding`),
  `src/sim/economy-state.ts` (`Ledger.gold.commanders`), `content/base/localization/en/ui.yaml`

**Interfaces:**
- Produces:

```ts
// commanders.ts
/** The player's candidates replaced (none when state.player is null): offense, defense, given, family, age, in that order each. */
export function rollCommanders(state: GameState, rules: GameRules): GameState
export function commanderSalary(rules: GameRules, c: Commander): Fixed      // 0.5 × (offense + defense) a month
export function ageOf(rules: GameRules, c: Commander, day: number): number   // whole years
```

  Commands: `{ type: 'hireCommander'; candidate: string }`, `{ type: 'assignCommander'; commander: string;
  army: string }` (swaps with the army's), `{ type: 'unassignCommander'; commander: string }`,
  `{ type: 'dismissCommander'; commander: string }`, `{ type: 'hireMercenary'; unit: string }` (in the
  capital, gold only: unit gold × 1.5, line `gold.recruiting`; joins the capital's idle army or forms one),
  `{ type: 'extendContract'; regiment: string }` (pays again; refused `.contractMax` past `maxDays`).
  Notices: `{ notice: 'commanderGone'; country; commander: Commander; how: 'died' | 'retired' }`,
  `{ notice: 'contractEnding'; country; unit: string; army: string; ends: number }`.

- [ ] **Step 1: Write the failing tests:**

```ts
test('three candidates roll on the start date and each 1 January, for the player only', …)
test('hiring, assigning, swapping, unassigning and dismissing a commander', …)
test('salaries are paid daily as the gold line Commanders', …)            // 4/2 → 3 a month
test('a commander may die or retire on their birthday, with a notice', …) // dice-pinned: age 60, retire; dies at 2% + 1%/year over 50
test('a mercenary is hired at 1.5x for gold alone, ready at once', …)      // no manpower, no equipment
test('a contract extends a year at a time up to three; a pirate\'s never', …)
test('a notice comes a month before a contract ends', …)
test('a contract\'s end takes only its regiment, and an emptied army is gone', …)
test('mercenaries never refill', …)
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/sim`, FAIL.

- [ ] **Step 3: Implement.** Stats roll from `statChances` (25, 25, 20, 15, 10, 5); age uniform in 20..35 and a
  day of the year, kept as `born`. Death chance on the birthday: `death.base + max(0, age − fromAge) ×
  perYear`; retirement `retire.chance` from age 55; one die each, death first. The notice goes to `pending`
  like a treaty notice.

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint` — PASS.

- [ ] **Step 5: Commit** — `feat(sim): commanders to hire and assign, and mercenaries on contract`.

---

### Task 6: Standing armies

**Files:**
- Create: `content/base/scenarios/149/armies.json`
- Modify: `src/data/content/military-content.ts` (the armies schema), `src/data/content/load-content.ts`,
  `src/sim/game.ts` (`GameRules.start.armies`, `newGame` places them), `src/data/content/test-pack.ts`
- Test: `src/data/content/load-content.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces: `GameRules.start.armies: readonly { country: string; province: string; regiments: Readonly<Record<string, number>> }[]`
  (unit ID → count). `newGame` turns each into an army (numbered from 1 per country, full soldiers, full
  morale, no commander).

- [ ] **Step 1: Write the failing tests:**

```ts
// load-content.test.ts
test('a standing army must stand in its own country\'s land and use its roster', …)
// base-pack.test.ts
test('every country starts with about one regiment per 10,000 manpower, at least 2', …)  // within ±1 of the rounded figure
test('no standing army starts over its province\'s supply limit', …)
test('standing armies cost under a quarter of each country\'s tax', …)                    // a month's upkeep vs a month's tax, from a game run 30 days
test('the first army stands in the capital, the rest in cities and then the most populous provinces', …)
test('a year with every standing army and 20 player armies on the march stays fast', …)  // the existing year test's 2 s limit
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/data`, FAIL.

- [ ] **Step 3: Generate** `armies.json` with a throwaway script (not committed) from the base pack: count
  `round(manpower ÷ 10,000)`, at least 2; half base units (rounded up), one heavy cavalry per 10 regiments,
  the rest the roster's cheapest non-base unit that is neither a mercenary nor route-bound; the capital's army
  up to its supply limit, the rest split into armies of at most each province's limit, placed in cities
  (infrastructure 3 or more) then by population, one per province. Shrink a country's count until its
  upkeep is under a quarter of its tax, and ledger each shrunk country. Then implement the schema, loading
  and `newGame`.

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint` — PASS.

- [ ] **Step 5: Commit** — `feat(data): every country starts with standing armies`.

---

### Task 7: Views

**Files:**
- Create: `src/ui/military-view.ts`, `src/ui/military-view.test.ts`
- Modify: `src/ui/economy-view.ts` (gold, food, equipment and manpower rows; the province's Recruit
  options), `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`, `src/ui/event-view.ts` (the two
  notices)

**Interfaces:**
- Consumes: Tasks 2-6.
- Produces (in `military-view.ts`):

```ts
export interface ArmyView {
  id: string; title: string /* "Army 1 of Leon" */; whereText: string /* "In Valdren · marching to Hessmoor, 9 days" */
  soldiersText: string /* "12,000 / 12,000" */; morale: { text: string; share: number }
  commander: { text: string; id: string } | null
  regiments: { text: string; soldiersText: string }[]   // grouped by unit: "Pikemen ×4", "4,000"
  upkeepText: string; supplyText: string /* "12 of 15 regiments" */
  /** Null for another country's army: it shows no buttons. */
  actions: { split: string | null; merge: string | null; stop: string | null; disband: string | null } | null  // each the greyed reason or null
}
export interface CounterView { army: string; province: string; country: string; soldiersText: string; morale: number /* 0..1 */; selected: boolean }
export interface MilitaryPanelView {
  armies: { id: string; title: string; soldiersText: string; moraleText: string; whereText: string; doingText: string }[]
  training: { id: string; text: string /* "Pikemen ×2, 41 days" */; province: string }[]
  commanders: { id: string; text: string; armyText: string; assignTo: { army: string; title: string }[] }[]
  candidates: { id: string; text: string; salaryText: string }[]
  mercenaries: { unit: string; name: string; costText: string; refusal: string | null }[] | null   // null for rosters without any
  contracts: { regiment: string; text: string; extendRefusal: string | null }[]
  costs: { upkeepText: string; foodText: string; manpowerText: string }
}
export interface RecruitOption { unit: string; name: string; costText: string /* "40 gold · 10 eq." */; tooltip: string; refusal: string | null }
export function armyView(game: GameState, rules: GameRules, army: string, text: Text, player: string): ArmyView | null  // null when gone
export function counterViews(game: GameState, rules: GameRules, text: Text, selected: string | null): CounterView[]
export function militaryPanelView(game: GameState, rules: GameRules, player: string, text: Text): MilitaryPanelView
export function recruitOptions(game: GameState, rules: GameRules, province: string, player: string, text: Text): RecruitOption[] | null  // null unless the player's own, not in revolt
```

- [ ] **Step 1: Write the failing view tests:**

```ts
test('an army view shows where it is, where it goes and in how many days', …)
test('another country\'s army shows no buttons', …)
test('a gone army has no view', …)
test('counters show soldiers and morale; the selected one is marked', …)
test('the Military panel lists armies, training, commanders, candidates and costs', …)
test('Recruit lists the roster with costs; a greyed unit says why', …)   // tooltip: stats, "Strong against cavalry"
test('the gold, food, equipment and manpower tooltips gain the army lines', …)
//   gold: Armies, Commanders, Recruiting; food: Armies; equipment: Recruiting, Refilling; manpower: pool, Refill, Recruited, Refilled
test('commander and contract notices read as pop-ups', …)
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/ui`, FAIL.

- [ ] **Step 3: Implement** the views and text. The top bar's manpower becomes "Manpower 18,400 / 21,450".

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint` — PASS.

- [ ] **Step 5: Commit** — `feat(ui): armies, counters, recruiting and the military costs, as views`.

---

### Task 8: The map, the left panel and the Military panel

**Files:**
- Create: `src/ui/ArmyPanel.tsx`, `src/ui/ArmyPanel.test.tsx`, `src/ui/MilitaryPanel.tsx`,
  `src/ui/MilitaryPanel.test.tsx`, `src/render/army-counters.ts`, `src/render/army-counters.test.ts`
- Modify: `src/input/pointer.ts` (right clicks), `src/input/controller.ts` (`onRightClick`),
  `src/ui/ui-state.ts` (`selectedArmy`), `src/ui/MapView.tsx` (`counters`, `path`, `onArmyClick`,
  `onRightClick`), `src/render/map-renderer.ts` (`setCounters`, `setPath`), `src/ui/ProvincePanel.tsx`
  (Recruit), `src/ui/App.tsx`, `src/ui/e2e-hook.ts` (`counterAt`), `src/ui/global.css`
- Test: `src/input/pointer.test.ts`, `src/input/controller.test.ts`, `src/ui/ui-state.test.ts`,
  `src/ui/App.test.tsx`, `src/ui/ProvincePanel.test.tsx`

**Interfaces:**
- Consumes: Task 7's views.
- Produces:
  - `ClickTracker` tracks the right button too; `InputController.onRightClick(listener(x, y))`: a right
    release less than `DRAG_THRESHOLD` from its press that never became a drag.
  - `UiState.selectedArmy: string | null`; `UiEvent` `{ type: 'selectArmy'; army: string | null }`.
    Selecting an army clears the province, and a province clears the army; Esc closes the side panel, then
    the left panel (army or province).
  - `counterLayout(counters: readonly { army: string; at: Point }[], camera: Camera): { army: string; x: number; y: number; width: number; height: number }[]`
    in `army-counters.ts`: screen rectangles, 52 × 18 plus a 4-pixel morale bar under, armies in one
    province side by side centred on its centre, 4 pixels apart; `counterAt(layout, x, y): string | null`.
  - `MapRenderer.setCounters(counters: readonly (CounterView & { at: Point })[])` drawn in a screen-space
    layer, and `setPath(points: readonly Point[] | null, daysText: string)`: the dashed path from the army to
    its destination with the days in a pill at the end.
  - `MapView` props: `counters`, `path`, `onArmyClick(army)`, `onRightClick(provinceId | null)`.
  - `ArmyPanel({ view, onCommand, onSelectProvince, onClose })` with test IDs `army-panel`,
    `army-split`, `army-merge`, `army-stop`, `army-disband`. `MilitaryPanel({ view, onCommand, onSelectArmy,
    onClose })` with `military-panel`, `military-army-<id>`, `military-hire-<candidate>`,
    `military-assign-<commander>` (a select), `military-mercenary-<unit>`. The province panel's Recruit rows:
    `recruit-<unit>`.
  - `E2EHook.counterAt(army: string): { x: number; y: number } | null`: a counter's centre in window
    coordinates.

- [ ] **Step 1: Write the failing tests:**

```ts
// pointer.test.ts / controller.test.ts
test('a right press released in place is a right click; a right drag is not', …)
// army-counters.test.ts
test('counters keep their screen size and sit side by side in a province', …)
test('a point inside a counter finds its army', …)
// ui-state.test.ts
test('selecting an army clears the province and back; Esc closes the left panel', …)
// App.test.tsx
test('clicking a counter opens the army on the left; a right click orders the move', …)
test('the left panel closes when its army is gone', …)          // disband from the panel
test('a refused right-click shows why above the bottom bar', …)  // right-click an island: map-notice "No land path" 
test('M opens the Military panel; hiring a commander lists them', …)
test('Recruit in the province panel starts training and shows in the Military panel', …)
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/ui src/input src/render`, FAIL.

- [ ] **Step 3: Implement** the input, layout, renderer layer (the counters' text with PixiJS `Text`, redrawn
  when the counters or the camera change), the panels (styled as the drafts the developer agreed: the army as
  in the left panel draft, the Military panel's sections in order Armies, Training, Commanders, Mercenaries,
  Costs; Wars waits for 9c), the Recruit section, App wiring, and the e2e hook. The Military panel replaces
  the "coming in Phase 9" placeholder. **A refused move** has no button to grey, so App shows its reason
  (`refusalText`, with province names) in a short notice above the bottom bar (`map-notice`) for 3 seconds
  of real time; nothing else shows refusals this way.

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint` — PASS.

- [ ] **Step 5: Commit** — `feat(ui): army counters, right-click to march, the army panel and the Military panel`.

---

### Task 9: Wiki, docs and the end-to-end test

**Files:**
- Create: `content/base/wiki/en/armies.md`, `units.md`, `recruiting.md`, `commanders.md`, `mercenaries.md`,
  `supply-and-attrition.md`, `tests/e2e/armies.spec.ts`
- Modify: `content/base/wiki/topics.json` (`army` after `trade`), `content/base/localization/en/wiki.yaml`,
  the wiki articles Manpower, Food, Gold and tax, Buildings, Panels and menu, Hotkeys (right-click),
  `src/data/content/base-pack.test.ts` (article order), `docs/design/10-units.md` ("As built in Phase 9a"),
  `docs/design/04-resources-economy.md` (manpower pool, soldiers' food, equipment spent),
  `docs/design/05-buildings.md` (barrack, stable), `docs/design/06-government.md` (manpower refill),
  `docs/design/17-ui-controls.md` (right-click, counters, the army panel, the M panel),
  `docs/design/roadmap.md` (9a built), `docs/design/open-questions.md` (equipment balance: what recruiting
  spends against the mines and workshops)

- [ ] **Step 1: Write the failing e2e tests:**

```ts
test('recruiting a regiment shows it training in the Military panel', …)
//   select the capital, Recruit → recruit-<cheapest unit>; M → "Training" lists it
test('selecting an army and right-clicking moves it, showing the path and days', …)
//   counterAt(player's army 1) → click → army-panel visible; right-click a neighbouring own province →
//   army-panel says "marching to" and "days"
```

- [ ] **Step 2: Run to verify they fail** — `pnpm build:e2e && pnpm exec playwright test tests/e2e/armies.spec.ts`, FAIL.

- [ ] **Step 3: Write** the articles (every term the UI links), the topic, the doc updates, and make the e2e
  tests pass.

- [ ] **Step 4: Run** the whole ready check: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test &&
  pnpm build && pnpm build:e2e && pnpm test:e2e` — PASS.

- [ ] **Step 5: Commit** — `docs: armies, units, recruiting, commanders, mercenaries and supply in the wiki and design docs`.
