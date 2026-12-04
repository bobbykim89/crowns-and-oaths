# Phase 5a: The Economy Runs — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every country's provinces produce gold, food, minerals, goods and luxuries each day; population grows,
moves and dies with food each month; the top bar shows the player's real stocks and last month's change with
breakdown tooltips that link to the wiki; the province panel shows population, output and buildings.

**Architecture:** The game rules (`src/sim/`) gain fixed-point quantities, the economy's rules as plain data
(assembled by the content loader from three new or extended data files), per-province and per-country state,
and a daily step that recomputes every province's output from scratch and adds it into a monthly record. The
UI reads the game state the clock already owns, turns it into display rows with pure view functions, and draws
them with a new tooltip component. 5b (commands, building, upkeep) is a separate plan.

**Tech Stack:** TypeScript, React, Vitest (+ jsdom, Testing Library), Zod (import `z` from `src/data/zod.ts`),
Playwright for e2e, pnpm.

**Spec:** [docs/superpowers/specs/2026-12-03-phase-5-economy-design.md](../specs/2026-12-03-phase-5-economy-design.md)
(5a part, plus "Rules", "UI", "Data"). Read it before Task 1.

## Global Constraints

- **Branch:** `phase-5/economy`. Commit per task; never push without asking the developer.
- **Whole numbers:** every game quantity (stocks, daily amounts, the monthly record) is a whole number of
  **millionths** (`Fixed`). Each formula step that divides rounds to the nearest millionth, halves away from
  zero, in the order the spec writes the formulas. No floating-point result is ever stored in the state.
- **Products stay safe:** every multiplication in the rules must stay below 2^53; `mul` and `roundDiv` throw a
  `RangeError` when it doesn't. Only per-province daily amounts and populations are multiplied by ratios,
  never national stocks.
- **Population** is a whole number of people; each change rounds to the nearest person.
- **No `Math.random`** in `src/sim/`; the harvest uses `nextFloat` from `src/sim/dice.ts`. Countries are
  processed in `common/countries.json` order and provinces in `map/provinces.json` order.
- **`src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`.**
- **Tuning values live in data** (`content/base/common/`), never in code. Tests use hand-made rules.
- **Visible text goes through localization keys** named in `src/ui/text-keys.ts` (or data keys the loader
  checks). English goes in `content/base/localization/en/`.
- **The map's JSON files keep one entry per line** and stay out of Prettier.
- **The tooltip's lines add up** to the total it shows (largest-remainder rounding).
- **The state stays plain data**: `JSON.parse(JSON.stringify(state))` equals the state.
- **A change is ready** when `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`,
  `pnpm build:e2e` and `pnpm test:e2e` all pass.

## Review Focus

1. **Month and year boundaries:** a 28-day February, 31 December → 1 January. The month record must close on
   the 1st of every month and the harvest roll on every 1 January, never twice and never skipped. (Task 7
   test "the month closes on every 1st and the harvest rolls on every 1 January for two years".)
2. **Stock changes that don't match their lines:** spoilage at the store cap and unmet demand when the store
   empties are where a tooltip's lines and the stock most easily disagree. (Task 6 test "over a year, each
   month's lines add up to each stock's change".)
3. **Speed 5 on the real map:** 10 days a second over 291 provinces. (Task 6 base-pack test "a year of the
   base game runs in well under a second".)
4. **Moving the mouse from a number into its tooltip to click a link:** the tooltip must not close in the gap.
   (Task 9 test "the tooltip stays open while the mouse crosses into it".)
5. **Unowned land and countries with no surplus province:** native lands must never change, and people with
   nowhere to go must stay. (Task 7 tests "unowned land never changes" and "with no surplus province, nobody
   moves".)

---

## File structure

| File | Responsibility |
|---|---|
| `src/sim/fixed.ts` (new) | Fixed-point type and arithmetic |
| `src/sim/economy-rules.ts` (new) | The economy's rule types (`EconomyRules`, `BuildingRules`, `ProvinceRules`, …) |
| `src/sim/economy-state.ts` (new) | State types, the empty ledger, starting state |
| `src/sim/province-output.ts` (new) | One province's daily output: the single source every number comes from |
| `src/sim/economy-day.ts` (new) | The daily step for every country |
| `src/sim/month.ts` (new) | Closing a month: the record rollover and population change; the harvest roll |
| `src/sim/game.ts` | `GameRules` and `GameState` grow; `newGame` and `advanceDay` call the above |
| `src/sim/test-rules.ts` (new, tests only) | Small hand-made rules every sim test uses |
| `src/data/content/schemas.ts`, `load-content.ts` | New files checked and assembled into `GameRules` |
| `src/data/content/test-pack.ts` | The test pack gains the new files |
| `content/base/common/economy.json`, `buildings.json` (new), `terrain.json`, `map/provinces.json`, `scenarios/149/scenario.json` | Data |
| `src/data/localization.ts` | `Text` gains number formatting |
| `src/ui/round-to-total.ts` (new) | Largest-remainder rounding |
| `src/ui/Tooltip.tsx`, `src/ui/wiki-link.tsx` (new) | The tooltip and links into the wiki |
| `src/ui/economy-view.ts` (new) | Pure functions: game state → top-bar and province-panel rows |
| `src/ui/use-game-clock.ts`, `App.tsx`, `TopBar.tsx`, `ProvincePanel.tsx`, `text-keys.ts`, `global.css` | Wiring and drawing |
| `content/base/wiki/en/*.md`, `wiki/topics.json` | The Economy topic's articles |
| `tests/e2e/economy.spec.ts` (new) | End-to-end checks |

---

### Task 1: Fixed-point arithmetic

**Files:**
- Create: `src/sim/fixed.ts`, `src/sim/fixed.test.ts`
- Modify: `src/sim/index.ts` (export it)

**Interfaces:**
- Produces:
  ```ts
  /** A quantity in whole millionths: 1.5 gold is 1_500_000. Ratios use the same scale: 20% is 200_000. */
  export type Fixed = number
  export const ONE: Fixed // 1_000_000
  /** For data and tests only: a decimal to the nearest millionth. */
  export function fixed(value: number): Fixed
  /** A percentage as a ratio: percent(20) is 200_000, percent(0.5) is 5_000. */
  export function percent(p: number): Fixed
  /** numerator / divisor rounded to the nearest whole number, halves away from zero. */
  export function roundDiv(numerator: number, divisor: number): number
  /** a × b, both Fixed, rounded: mul(fixed(1.5), percent(20)) is 300_000. */
  export function mul(a: Fixed, b: Fixed): Fixed
  /** For display only. */
  export function toNumber(f: Fixed): number
  ```

- [ ] **Step 1: Write the failing tests** in `src/sim/fixed.test.ts`:
  ```ts
  test('fixed and percent convert to millionths', () => {
    expect(fixed(0.1)).toBe(100_000)
    expect(fixed(1.5)).toBe(1_500_000)
    expect(percent(20)).toBe(200_000)
    expect(percent(0.5)).toBe(5_000)
    expect(percent(-20)).toBe(-200_000)
  })
  test('roundDiv rounds halves away from zero', () => {
    expect(roundDiv(5, 2)).toBe(3)
    expect(roundDiv(-5, 2)).toBe(-3)
    expect(roundDiv(2_000_000, 30)).toBe(66_667)
    expect(roundDiv(1_137_500_000, 12_000_000)).toBe(95)
    expect(roundDiv(7, 7)).toBe(1)
  })
  test('mul multiplies two Fixed values', () => {
    expect(mul(fixed(1.5), percent(20))).toBe(300_000)
    expect(mul(66_667, percent(20))).toBe(13_333)
    expect(mul(-fixed(2), percent(50))).toBe(-fixed(1))
  })
  test('a product past 2^53 is a RangeError, not a silent wrong number', () => {
    expect(() => mul(2 ** 40, 2 ** 20)).toThrow(RangeError)
    expect(() => roundDiv(2 ** 54, 3)).toThrow(RangeError)
    expect(() => roundDiv(10, 0)).toThrow(RangeError)
  })
  ```
- [ ] **Step 2: Run** `pnpm vitest run src/sim/fixed.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement `src/sim/fixed.ts`.** `roundDiv` throws unless `Number.isSafeInteger(numerator)`,
  `Number.isSafeInteger(2 * Math.abs(numerator) + divisor)` and `divisor` is a positive safe integer; then
  `Math.sign(n) * Math.floor((2 * Math.abs(n) + d) / (2 * d))`. `mul` is `roundDiv(a * b, ONE)` after checking
  `Number.isSafeInteger(a * b)`. `fixed` and `percent` use `Math.round` (data loading only).
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sim): fixed-point quantities in millionths`.

---

### Task 2: Economy data files: schemas and loading

**Files:**
- Create: `src/sim/economy-rules.ts`
- Modify: `src/sim/game.ts` (`GameRules` fields only), `src/sim/index.ts`, `src/data/content/schemas.ts`,
  `src/data/content/load-content.ts`, `src/data/content/test-pack.ts`, `src/data/content/load-content.test.ts`,
  `src/sim/game.test.ts` (its `RULES` constant now comes from Task 4's `testRules`; until then give the new
  fields empty values so it compiles)

**Interfaces:**
- Produces, in `src/sim/economy-rules.ts`:
  ```ts
  export type StockId = 'gold' | 'food' | 'minerals' | 'equipment' | 'goods'
  export interface Harvest { id: string; bonus: Fixed; chance: number /* whole percent; all sum to 100 */ }
  export interface EconomyRules {
    tax: { gold: Fixed; perPopulation: number }               // 0.1 gold a month per 5,000 people
    corruption: { base: Fixed; cutPerInfrastructure: Fixed; max: Fixed } // 20%, 10%, 90%
    food: { base: Fixed; perInfrastructure: Fixed; eatenPerPopulation: number; storeDays: number } // 2, 1, 50,000, 180
    harvests: readonly Harvest[]                              // bountiful +20% (20), normal 0 (65), poor -20% (15)
    minerals: { perInfrastructure: Fixed }                    // 1
    goods: { perInfrastructure: Fixed }                       // 1
    luxuries: { wanted: Fixed; perPopulation: number }        // 0.5 a day per 50,000 people
    population: { growth: Fixed; surplusBonus: Fixed; moveAway: Fixed; deaths: Fixed } // yearly: 1%, 0.5%, 2%, 2%
    start: { gold: Fixed; goods: Fixed; minerals: Fixed; equipment: Fixed; foodDays: number } // 100, 100, 0, 0, 90
  }
  export interface BuildingEffects {
    taxBonus: Fixed; corruptionCut: Fixed; foodBonus: Fixed; foodPerDay: Fixed
    mineralsBonus: Fixed; mineralsPerDay: Fixed; luxuriesPerDay: Fixed
    workshop: { mineralsPerDay: Fixed; goodsPerDay: Fixed; equipmentPerDay: Fixed } | null
  }
  export interface BuildingRules {
    id: string
    where: { capital: boolean; features: readonly string[]; notTerrains: readonly string[]; notFeatures: readonly string[] }
    stackable: boolean
    effects: BuildingEffects
    /** Effects that replace the base ones in a province of that terrain (farm and mine in mountains). */
    inTerrain: Readonly<Record<string, Partial<BuildingEffects>>>
    cost: { gold: Fixed; goods: Fixed; days: number }        // used by 5b
    upkeepPerMonth: Fixed                                     // used by 5b
  }
  export interface InfrastructureRules { baseSlots: number; maxLevel: number; goldPerLevel: Fixed; goodsPerLevel: Fixed; days: number }
  export interface ProvinceRules {
    key: string; terrain: string; features: readonly string[]; owner: string | null; capital: boolean
  }
  /** Where a building may stand, ignoring slots and limits: null, or the reason's localization key. */
  export function placementProblem(building: BuildingRules, province: ProvinceRules): string | null
  ```
- `GameRules` (in `src/sim/game.ts`) gains:
  ```ts
  /** Land provinces only, in map order. Sea zones and wasteland take no part in the economy. */
  provinces: readonly ProvinceRules[]
  /** Country IDs in file order: the order countries are processed in. */
  countries: readonly string[]
  /** Farming modifier of each terrain and feature, as a ratio: hills -15% is -150_000. */
  farming: Readonly<Record<string, Fixed>>
  economy: EconomyRules
  buildings: readonly BuildingRules[]
  infrastructure: InfrastructureRules
  start: {
    population: Readonly<Record<string, number>>
    infrastructure: Readonly<Record<string, number>>  // absent means 1
    buildings: Readonly<Record<string, readonly string[]>>
  }
  ```
- Data formats (plain units; the loader converts with `fixed()` and `percent()`):
  - `common/terrain.json`: every terrain and feature gains `"farming": <percent>`; features may include
    `{ "id": "minerals", "farming": 0 }`. `farming` is required; `sea` has 0.
  - `common/economy.json`:
    ```json
    { "tax": { "goldPerMonth": 0.1, "perPopulation": 5000 },
      "corruption": { "basePercent": 20, "cutPercentPerInfrastructure": 10, "maxPercent": 90 },
      "food": { "base": 2, "perInfrastructure": 1, "eatenPerPopulation": 50000, "storeDays": 180 },
      "harvests": [ { "id": "bountiful", "percent": 20, "chance": 20 },
                    { "id": "normal", "percent": 0, "chance": 65 },
                    { "id": "poor", "percent": -20, "chance": 15 } ],
      "minerals": { "perInfrastructure": 1 }, "goods": { "perInfrastructure": 1 },
      "luxuries": { "wantedPerDay": 0.5, "perPopulation": 50000 },
      "population": { "growthPercent": 1, "surplusBonusPercent": 0.5, "moveAwayPercent": 2, "deathsPercent": 2 },
      "start": { "gold": 100, "goods": 100, "minerals": 0, "equipment": 0, "foodDays": 90 } }
    ```
  - `common/buildings.json`: `{ "infrastructure": { "baseSlots": 4, "maxLevel": 5, "goldPerLevel": 50,
    "goodsPerLevel": 20, "days": 180 }, "buildings": [ … ] }`; each building
    `{ "id", "where"?: { "capital"?, "features"?, "notTerrains"?, "notFeatures"? }, "stackable"?: false,
    "effects": { "taxPercent"?, "corruptionCutPercent"?, "foodPercent"?, "foodPerDay"?, "mineralsPercent"?,
    "mineralsPerDay"?, "luxuriesPerDay"?, "workshop"?: { "mineralsPerDay", "goodsPerDay", "equipmentPerDay" } },
    "inTerrain"?: { "<terrain>": { …effects } }, "cost": { "gold", "goods", "days" }, "upkeepGoldPerMonth"?: 0 }`.
  - `scenarios/149/scenario.json` gains `population` (province → whole number ≥ 1), `infrastructure`
    (province → 1-5), `buildings` (province → building IDs).
- The loader reports, as "file: field: message" (the existing style): unknown terrain or feature in
  `farming` lookups; harvest chances not summing to 100; a building or `inTerrain` naming an unknown
  terrain or feature; a scenario `population` for a non-land province, a land province with no population,
  a population that is not a whole number ≥ 1; an infrastructure level outside 1-`maxLevel`; a building ID
  that doesn't exist, that `placementProblem` refuses there, a non-stackable building listed twice, or more
  buildings than `baseSlots + level - 1` slots. English must have `building.<id>.name` and
  `harvest.<id>.name` for every building and harvest (added to the loader's `needed` list).
- `placementProblem` keys (English added in Task 3): `ui.build.needsCapital`, `ui.build.needsFeature`
  (`{feature}`), `ui.build.notTerrain` (`{terrain}`), `ui.build.notFeature` (`{feature}`). Checked in this
  order: capital, required features, excluded terrains, excluded features. It returns the key; the caller
  fills the parameter (the first failing feature or terrain). Export a companion
  `placementParams(building, province): Record<string, string>` returning that parameter's ID.

- [ ] **Step 1: Write the failing tests** in `src/data/content/load-content.test.ts`, using `testPack` /
  `testPackWith` (extend `test-pack.ts` first so the test pack is valid: farming on its terrains
  (plains 0, hills -15, forest -30, sea 0) and features (river 50, shore -30, cold -30, tropical 40,
  minerals 0); `economy.json` as above; `buildings.json` with `royal_palace` (capital, tax 20, corruption cut
  50) and `farm` (notTerrains desert, notFeatures shore, stackable, food 50, inTerrain mountains food 30);
  scenario `population: { a: 150000, b: 100000, c: 75000 }`, `infrastructure: { a: 5, c: 5 }`,
  `buildings: { a: ['royal_palace'], c: ['royal_palace'] }`; English for both buildings and three harvests):
  ```ts
  test('the economy loads into the rules as millionths', () => {
    const { rules } = loaded(testPack())
    expect(rules.economy.tax).toEqual({ gold: 100_000, perPopulation: 5000 })
    expect(rules.economy.harvests.map((h) => [h.id, h.bonus, h.chance])).toEqual([
      ['bountiful', 200_000, 20], ['normal', 0, 65], ['poor', -200_000, 15]])
    expect(rules.farming.hills).toBe(-150_000)
    expect(rules.provinces.map((p) => [p.key, p.owner, p.capital])).toEqual([
      ['a', 'north', true], ['b', 'north', false], ['c', 'south', true]])
    expect(rules.countries).toEqual(['north', 'south'])
    expect(rules.start.population.b).toBe(100000)
    expect(rules.buildings.find((b) => b.id === 'farm')!.inTerrain.mountains!.foodBonus).toBe(300_000)
  })
  test.each([
    ['a sea zone with a population', (s) => { s.population.s = 1000 }, 'scenarios/149/scenario.json: population.s: "s" is not a land province'],
    ['a land province with none', (s) => { delete s.population.b }, 'scenarios/149/scenario.json: population: land province "b" has no population'],
    ['a population of 0', (s) => { s.population.b = 0 }, 'scenarios/149/scenario.json: population.b'],
    ['infrastructure 6', (s) => { s.infrastructure.b = 6 }, 'scenarios/149/scenario.json: infrastructure.b'],
    ['an unknown building', (s) => { s.buildings.b = ['castle'] }, 'scenarios/149/scenario.json: buildings.b: unknown building "castle"'],
    ['a palace outside a capital', (s) => { s.buildings.b = ['royal_palace'] }, 'scenarios/149/scenario.json: buildings.b: royal_palace can\'t stand in "b"'],
    ['a second palace', (s) => { s.buildings.a = ['royal_palace', 'royal_palace'] }, 'scenarios/149/scenario.json: buildings.a: only one royal_palace'],
    ['more buildings than slots', (s) => { s.buildings.b = ['farm', 'farm', 'farm', 'farm', 'farm'] }, 'scenarios/149/scenario.json: buildings.b: 5 buildings in 4 slots'],
  ])('%s is a problem', (_, edit, expected) => {
    expect(problems(testPackWith('scenarios/149/scenario.json', TEST_SCENARIO, edit))).toContainEqual(expect.stringContaining(expected))
  })
  test('harvest chances must add up to 100', () => { /* edit economy.json: chance 65 → 60; expect "common/economy.json: harvests: chances add up to 95, not 100" */ })
  test('building and harvest names must exist in English', () => { /* drop building.farm.name; expect "localization/en: building.farm.name: missing" */ })
  ```
  (`loaded` and `problems` are the file's existing helpers or two-line ones you add: load, then return
  `content` or `problems`.) Also a unit test of `placementProblem` in `src/sim/economy-rules.test.ts`: the
  farm on a shore province → `'ui.build.notFeature'` with `{ feature: 'shore' }`; the palace off the capital →
  `'ui.build.needsCapital'`; the farm on plains → `null`.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/load-content.test.ts src/sim/economy-rules.test.ts`.
  Expected: FAIL (new fields and files unknown).
- [ ] **Step 3: Implement** the types, schemas (strict objects, as the existing ones) and the loader's
  assembly and cross-file checks. Optional JSON fields default to 0 / `false` / `[]` / `null` in the loader.
- [ ] **Step 4: Run** `pnpm vitest run src/data src/sim` then `pnpm typecheck`. Expected: PASS. (The base
  pack test fails until Task 3; that is expected here and noted in the ledger.)
- [ ] **Step 5: Commit** `feat(data): economy, buildings and population data in the rules`.

---

### Task 3: The base game's economy data

**Files:**
- Create: `content/base/common/economy.json`, `content/base/common/buildings.json`
- Modify: `content/base/common/terrain.json`, `content/base/map/provinces.json`,
  `content/base/scenarios/149/scenario.json`, `content/base/localization/en/map.yaml` (feature, building and
  harvest names), `content/base/localization/en/ui.yaml` (the four `ui.build.*` keys),
  `src/data/content/base-pack.test.ts`, `AGENTS.md` (Gotchas: adding a province)

**Interfaces:**
- Consumes: Task 2's data formats.
- Produces: the real data every later task and the e2e tests read.

- [ ] **Step 1: Write the failing base-pack tests:**
  ```ts
  test('every land province has a population; sea and wasteland none', () => {
    const { rules, map } = content()
    const land = map.provinces.filter((p) => p.kind === 'land').map((p) => p.key)
    expect(Object.keys(rules.start.population).sort()).toEqual([...land].sort())
    expect(Object.values(rules.start.population).every((n) => n % 1000 === 0)).toBe(true)
  })
  test('the world holds roughly 30 million people', () => {
    const total = Object.values(content().rules.start.population).reduce((a, b) => a + b, 0)
    expect(total).toBeGreaterThan(20_000_000)
    expect(total).toBeLessThan(45_000_000)
  })
  test('every capital starts at infrastructure 5 with a royal palace; nothing else starts built', () => {
    const { rules, map } = content()
    const capitals = map.countries.map((c) => map.provinces[c.capital! - 1]!.key).sort()
    expect(Object.keys(rules.start.infrastructure).sort()).toEqual(capitals)
    expect(Object.values(rules.start.infrastructure).every((l) => l === 5)).toBe(true)
    expect(Object.entries(rules.start.buildings).sort()).toEqual(capitals.map((k) => [k, ['royal_palace']]))
  })
  test('every mountain province and about a third of hill provinces have minerals', () => {
    const land = content().map.provinces.filter((p) => p.kind === 'land')
    expect(land.filter((p) => p.terrain === 'mountains').every((p) => p.features.includes('minerals'))).toBe(true)
    const hills = land.filter((p) => p.terrain === 'hills')
    const share = hills.filter((p) => p.features.includes('minerals')).length / hills.length
    expect(share).toBeGreaterThan(0.25)
    expect(share).toBeLessThan(0.42)
    expect(land.filter((p) => p.features.includes('minerals') && !['mountains', 'hills'].includes(p.terrain))).toEqual([])
  })
  test('the eight working buildings are defined, with the spec\'s costs', () => {
    const b = Object.fromEntries(content().rules.buildings.map((x) => [x.id, x]))
    expect(Object.keys(b).sort()).toEqual(['artisan_guild', 'farm', 'fishing_port', 'irrigation', 'mine', 'royal_palace', 'tax_office', 'workshop'])
    expect([b.farm!.cost.gold, b.farm!.cost.goods, b.farm!.cost.days]).toEqual([fixed(50), fixed(40), 120])
    expect(b.mine!.inTerrain.mountains!.mineralsBonus).toBe(percent(70))
    expect(b.tax_office!.upkeepPerMonth).toBe(fixed(0.5))
  })
  ```
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/base-pack.test.ts`. Expected: FAIL.
- [ ] **Step 3: Write the data.**
  - `terrain.json` farming: plains 0, hills -15, forest -30, mountains -30, desert -100, jungle -40, marsh -20,
    sea 0; river 50, shore -30, cold -30, tropical 40, minerals 0. Add the `minerals` feature.
  - `economy.json` exactly as in Task 2.
  - `buildings.json` from the spec's building table (Rules → Buildings): royal_palace (capital; tax 20,
    corruption cut 50; 200/100/365), tax_office (tax 20, corruption cut 10; 100/50/180; upkeep 0.5),
    farm (not desert, not shore; stackable; food 50, in mountains 30; 50/40/120), irrigation (needs river;
    food 50; 80/60/180), fishing_port (needs shore; food per day 5, food 30; 60/40/120), mine (needs
    minerals; stackable; minerals per day 5, minerals 50, in mountains 70; 60/40/150), workshop (stackable;
    workshop 5/5/5; 80/60/180), artisan_guild (luxuries per day 5; 100/60/240); infrastructure 4/5/50/20/180.
  - **A throwaway script in the scratchpad (not committed)** reads `map/provinces.json` and
    `scenario.json` and rewrites them in their one-entry-per-line format:
    - population of each **land** province (not wasteland) = base × modifiers, rounded to the nearest 1,000:
      plains 150,000, hills 100,000, forest 75,000, marsh 60,000, jungle 60,000, mountains 40,000,
      desert 20,000; × 1.5 river, × 0.7 cold, × 1.2 tropical, × 2 capital;
    - `minerals` appended to the features of every land mountain province and of the hill land provinces at
      positions 0, 3, 6, … among the hill land provinces in file order;
    - `infrastructure: { <capital>: 5 }` and `buildings: { <capital>: ["royal_palace"] }` for every capital.
  - English: `feature.minerals.name: Minerals`; `building.<id>.name` (Royal palace, Tax office, Farm,
    Irrigation, Fishing port, Mine, Workshop, Artisan guild); `harvest.<id>.name` (Bountiful, Normal, Poor);
    `ui.build.needsCapital: Only in a capital`, `ui.build.needsFeature: 'Needs {feature}'`,
    `ui.build.notTerrain: 'Not in {terrain}'`, `ui.build.notFeature: 'Not on {feature}'`. The caller fills
    `{feature}` and `{terrain}` with the localized name as it is, without changing its case.
  - `AGENTS.md` "To add a province": add "its population under `population` in
    `scenarios/149/scenario.json` (land only, required)".
- [ ] **Step 4: Run** `pnpm vitest run src/data` and `pnpm format:check`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(content): population, minerals and starting buildings for the 149 world`.

---

### Task 4: Game state and a new game

**Files:**
- Create: `src/sim/economy-state.ts`, `src/sim/test-rules.ts`, `src/sim/economy-state.test.ts`
- Modify: `src/sim/game.ts`, `src/sim/game.test.ts`, `src/sim/index.ts`

**Interfaces:**
- Consumes: Tasks 1-2.
- Produces:
  ```ts
  export interface Ledger {
    gold: { tax: Fixed; corruption: Fixed }                  // corruption ≤ 0
    food: { farming: Fixed; eaten: Fixed; spoiled: Fixed }    // eaten, spoiled ≤ 0
    minerals: { mined: Fixed; workshops: Fixed }              // workshops ≤ 0
    goods: { made: Fixed; workshops: Fixed }
    equipment: { workshops: Fixed }
    /** Not stock changes: demand that wasn't met, and luxuries made and wanted. */
    foodUnmet: Fixed; luxuriesMade: Fixed; luxuriesWanted: Fixed
  }
  export function emptyLedger(): Ledger
  /** A stock's change over a ledger: the sum of its lines. */
  export function ledgerChange(ledger: Ledger, stock: StockId): Fixed
  export interface PopulationChange { grew: number; movedAway: number; movedIn: number; died: number }
  export interface ProvinceState {
    population: number; infrastructure: number; buildings: readonly string[]
    /** This month so far: what its own farming made and what its people ate. */
    foodMade: Fixed; foodEaten: Fixed
    lastChange: PopulationChange | null
  }
  export interface CountryState {
    stock: Readonly<Record<StockId, Fixed>>
    harvest: string                // a harvest ID, rolled each 1 January
    month: Ledger                  // this month so far
    lastMonth: Ledger | null       // null until the first month ends
    workshopShare: Fixed           // the share of workshop demand met on the last day; ONE at start
  }
  // GameState gains: provinces: Readonly<Record<string, ProvinceState>> (land only, by key);
  //                  countries: Readonly<Record<string, CountryState>>
  /** One country's daily food demand: the sum over its provinces of roundDiv(population × ONE, eatenPerPopulation). */
  export function foodDemand(state: GameState, rules: GameRules, country: string): Fixed
  ```
- `src/sim/test-rules.ts` exports `testRules(): GameRules` (tests only) with the standard 12-month calendar,
  start 1 January 149, the base economy values of Task 2, the eight buildings of Task 3, base farming values,
  countries `['north', 'south']` and land provinces:

  | key | terrain | features | owner | capital | population | infrastructure | buildings |
  |---|---|---|---|---|---|---|---|
  | a | plains | – | north | yes | 150,000 | 5 | royal_palace |
  | b | hills | minerals | north | no | 100,000 | 1 | – |
  | e | plains | shore, cold | north | no | 105,000 | 1 | – |
  | c | desert | – | south | yes | 20,000 | 5 | royal_palace |
  | d | plains | – | (none) | no | 150,000 | 1 | – |

  and `withRules(edit: (r: Mutable<GameRules>) => void): GameRules` for one-off changes.

- [ ] **Step 1: Write the failing tests:**
  ```ts
  test('a new game starts each country with its stocks and 90 days of food', () => {
    const g = newGame(testRules(), 1)
    const north = g.countries.north!
    expect(north.stock.gold).toBe(fixed(100))
    expect(north.stock.goods).toBe(fixed(100))
    expect(north.stock.minerals).toBe(0)
    expect(foodDemand(g, testRules(), 'north')).toBe(fixed(3 + 2 + 2.1))
    expect(north.stock.food).toBe(fixed(7.1) * 90)
    expect(north.lastMonth).toBeNull()
    expect(north.month).toEqual(emptyLedger())
  })
  test('provinces start from the scenario; unowned land is in the state too', () => {
    const g = newGame(testRules(), 1)
    expect(g.provinces.a).toMatchObject({ population: 150_000, infrastructure: 5, buildings: ['royal_palace'], lastChange: null })
    expect(g.provinces.b!.infrastructure).toBe(1)
    expect(g.provinces.d!.population).toBe(150_000)
  })
  test('the start year\'s harvest is rolled at once, from the dice', () => {
    const g = newGame(testRules(), 7)
    expect(['bountiful', 'normal', 'poor']).toContain(g.countries.north!.harvest)
    expect(g.dice).not.toEqual(seedDice(7)) // two rolls were made
    expect(newGame(testRules(), 7)).toEqual(g)
  })
  test('the harvest odds match the data over many seeds', () => {
    const counts = { bountiful: 0, normal: 0, poor: 0 } as Record<string, number>
    for (let seed = 0; seed < 10_000; seed++) counts[newGame(testRules(), seed).countries.north!.harvest]!++
    expect(counts.bountiful! / 10_000).toBeCloseTo(0.2, 1)
    expect(counts.normal! / 10_000).toBeCloseTo(0.65, 1)
    expect(counts.poor! / 10_000).toBeCloseTo(0.15, 1)
  })
  test('ledgerChange sums a stock\'s lines', () => {
    const l = { ...emptyLedger(), food: { farming: fixed(10), eaten: -fixed(7), spoiled: -fixed(1) } }
    expect(ledgerChange(l, 'food')).toBe(fixed(2))
  })
  ```
  Update `game.test.ts` to use `testRules()`; its existing tests stay.
- [ ] **Step 2: Run** `pnpm vitest run src/sim`. Expected: FAIL.
- [ ] **Step 3: Implement.** The harvest roll lives in `src/sim/month.ts` as
  `rollHarvests(state: GameState, rules: GameRules): GameState`: for each country in `rules.countries` order,
  `nextFloat` once; the roll × 100 picks the first harvest whose running total of `chance` exceeds it.
  `newGame` builds provinces from `rules.provinces` and `rules.start`, countries with `start` stocks and
  food = `foodDemand × start.foodDays`, then calls `rollHarvests`.
- [ ] **Step 4: Run** `pnpm vitest run src/sim` and `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sim): provinces and countries in the game state`.

---

### Task 5: One province's daily output

**Files:**
- Create: `src/sim/province-output.ts`, `src/sim/province-output.test.ts`
- Modify: `src/sim/index.ts`

**Interfaces:**
- Consumes: Tasks 1, 2, 4.
- Produces:
  ```ts
  export interface ProvinceOutput {
    tax: Fixed; corruption: Fixed            // corruption ≤ 0; gold = tax + corruption
    corruptionRate: Fixed
    farming: Fixed; eaten: Fixed              // eaten ≥ 0 here: the province's own demand
    minerals: Fixed
    goods: Fixed                              // infrastructure goods only
    workshops: number                         // workshop buildings here
    luxuries: Fixed; luxuriesWanted: Fixed
    /** The parts of farming, for the tooltip. */
    farmingParts: { base: Fixed; terrain: Fixed; buildings: Fixed; harvest: Fixed; flat: Fixed }
  }
  /** What a province makes and eats in a day, at today's state. The economy step and every view read this. */
  export function provinceOutput(state: GameState, rules: GameRules, key: string): ProvinceOutput
  ```
- The formulas, in this order, each `mul`/`roundDiv` rounding as it goes (spec, Rules):
  - effects: for each building in the province, its `effects` overlaid with `inTerrain[province.terrain]`;
    bonuses of one kind add together.
  - `monthlyTax = roundDiv(population × tax.gold, tax.perPopulation)`; `daily = roundDiv(monthlyTax, 30)`;
    `tax = mul(daily, ONE + taxBonus)`.
  - `corruptionRate = base`, then `mul(rate, ONE − cut)` for each building with a cut, in building order,
    then `mul(rate, ONE − cutPerInfrastructure × (infrastructure − 1))`, clamped to `0..max`;
    `corruption = −mul(tax, corruptionRate)`.
  - `farmBase = food.base + food.perInfrastructure × infrastructure`; terrain modifier = farming of the
    terrain plus every feature, clamped to `−ONE..ONE`; `farming = mul(mul(mul(farmBase, ONE + terrainMod),
    ONE + foodBonus), ONE + harvestBonus) + foodPerDay` (harvest from the owner's country; unowned: normal).
  - `eaten = roundDiv(population × ONE, food.eatenPerPopulation)`.
  - `minerals = hasMinerals ? mul(mineralsPerInfrastructure × infrastructure, ONE + mineralsBonus) +
    mineralsPerDay : 0`.
  - `goods = goods.perInfrastructure × infrastructure`; `luxuries = luxuriesPerDay`;
    `luxuriesWanted = roundDiv(population × luxuries.wanted, luxuries.perPopulation)`.
  - `farmingParts`: `base` = farmBase; each later part = the change that step made (so the parts add up to
    `farming`).

- [ ] **Step 1: Write the failing tests** (set the harvest by editing the state: `withHarvest(g, 'north',
  'normal')`, a test helper in the test file):
  ```ts
  test('tax and corruption in a plain hill province', () => {
    const o = provinceOutput(normal(newGame(testRules(), 1)), testRules(), 'b')
    expect([o.tax, o.corruption, o.corruptionRate]).toEqual([66_667, -13_333, 200_000])
  })
  test('a capital at infrastructure 5 with a palace: +20% tax, corruption 20% x 0.5 x 0.6', () => {
    const o = provinceOutput(normal(newGame(testRules(), 1)), testRules(), 'a')
    expect([o.tax, o.corruptionRate, o.corruption]).toEqual([120_000, 60_000, -7_200])
  })
  test('farming adds terrain and features, capped at -100%', () => {
    const g = normal(newGame(testRules(), 1))
    expect(provinceOutput(g, testRules(), 'a').farming).toBe(fixed(7))
    expect(provinceOutput(g, testRules(), 'b').farming).toBe(fixed(2.55))
    expect(provinceOutput(g, testRules(), 'e').farming).toBe(fixed(1.2))   // shore + cold: -60%
    expect(provinceOutput(g, testRules(), 'c').farming).toBe(0)            // desert
  })
  test('a poor harvest takes 20% of farming but not the flat +5 of a fishing port', () => {
    const g = withBuildings(withHarvest(newGame(testRules(), 1), 'north', 'poor'), 'e', ['fishing_port'])
    // 3 x 0.4 x 1.3 x 0.8 + 5
    expect(provinceOutput(g, testRules(), 'e').farming).toBe(fixed(1.248) + fixed(5))
  })
  test('a farm in mountains gives +30%, not +50%', () => { /* withRules: b's terrain mountains; farm; expect farmBase x 0.7 x 1.3 */ })
  test('mines: the +5 is added after the percentage', () => {
    const one = withBuildings(normal(newGame(testRules(), 1)), 'b', ['mine'])
    expect(provinceOutput(one, testRules(), 'b').minerals).toBe(fixed(1.5) + fixed(5))
    const two = withBuildings(normal(newGame(testRules(), 1)), 'b', ['mine', 'mine'])
    expect(provinceOutput(two, testRules(), 'b').minerals).toBe(fixed(2) + fixed(10))
  })
  test('no minerals feature, no minerals', () => {
    expect(provinceOutput(normal(newGame(testRules(), 1)), testRules(), 'a').minerals).toBe(0)
  })
  test('eating, goods and luxury demand scale with population and infrastructure', () => {
    const o = provinceOutput(normal(newGame(testRules(), 1)), testRules(), 'a')
    expect([o.eaten, o.goods, o.luxuriesWanted]).toEqual([fixed(3), fixed(5), fixed(1.5)])
  })
  test('farming parts add up to farming', () => { /* for each province: base + terrain + buildings + harvest + flat === farming */ })
  ```
- [ ] **Step 2: Run** `pnpm vitest run src/sim/province-output.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `provinceOutput`.**
- [ ] **Step 4: Run** the same. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sim): a province's daily output`.

---

### Task 6: The daily economy

**Files:**
- Create: `src/sim/economy-day.ts`, `src/sim/economy-day.test.ts`
- Modify: `src/sim/game.ts` (`advanceDay` runs it), `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: Tasks 4-5.
- Produces: `export function runEconomyDay(state: GameState, rules: GameRules): GameState` — the day's
  economy for every country, before `advanceDay` moves the date.
- The step, per country in `rules.countries` order (only provinces it owns; unowned land does nothing):
  1. Sum every owned province's `provinceOutput`. Add `tax + corruption` to gold, `minerals` to minerals,
     `goods` to goods; record `tax`, `corruption`, `mined`, `made`, `luxuriesMade`, `luxuriesWanted`; add each
     province's `farming` and `eaten` to its own `foodMade` / `foodEaten`.
  2. **Workshops:** `need = workshops × workshop.mineralsPerDay`; `share = need === 0 ? ONE :
     min(ONE, roundDiv(stock.minerals × ONE, need))`; minerals −= `mul(need, share)`; goods +=
     `mul(workshops × goodsPerDay, share)`; equipment += `mul(workshops × equipmentPerDay, share)`; record all
     three; store `workshopShare = share`.
  3. **Food:** stock += farming; stock −= demand; if negative, `unmet = −stock`, stock = 0;
     record `farming`, `eaten = −(demand − unmet)`, `foodUnmet += unmet`; then `cap = demand × storeDays`;
     if stock > cap, record `spoiled = −(stock − cap)` and stock = cap.

- [ ] **Step 1: Write the failing tests:**
  ```ts
  test('a day adds each province\'s net tax to gold and records it', () => {
    const g0 = normal(newGame(testRules(), 1))
    const g1 = runEconomyDay(g0, testRules())
    const n = g1.countries.north!
    expect(n.stock.gold - g0.countries.north!.stock.gold).toBe(120_000 - 7_200 + 66_667 - 13_333 + taxOf('e'))
    expect(n.month.gold.tax + n.month.gold.corruption).toBe(n.stock.gold - g0.countries.north!.stock.gold)
  })
  test('food: farming in, eating out, and the unmet share when the store runs dry', () => {
    const g = setStock(normal(newGame(testRules(), 1)), 'south', 'food', 0)
    const s = runEconomyDay(g, testRules()).countries.south!
    expect(s.stock.food).toBe(0)
    expect(s.month.foodUnmet).toBe(fixed(0.4))   // the desert capital eats 0.4 and grows nothing
    expect(s.month.food.eaten).toBe(0)
  })
  test('food over 180 days of demand spoils', () => {
    const g = setStock(normal(newGame(testRules(), 1)), 'north', 'food', fixed(7.1) * 180)
    const n = runEconomyDay(g, testRules()).countries.north!
    expect(n.stock.food).toBe(fixed(7.1) * 180)
    expect(n.month.food.spoiled).toBe(-(fixed(7 + 2.55 + 1.2) - fixed(7.1)))
  })
  test('workshops short of minerals all work at the same share', () => {
    // b gets two workshops (need 10 a day); minerals stock 4, plus b's own 1 mined today → share 0.5
    const n = runEconomyDay(twoWorkshopsWithMinerals(4), testRules()).countries.north!
    expect(n.workshopShare).toBe(percent(50))
    expect(n.month.equipment.workshops).toBe(fixed(5))
    expect(n.stock.minerals).toBe(0)
  })
  test('unowned land produces for no one', () => { /* d's foodMade stays 0; no country's numbers include d */ })
  test('over a year, each month\'s lines add up to each stock\'s change', () => {
    let g = newGame(testRules(), 3)
    for (let day = 0; day < 365; day++) {
      const before = g
      g = advanceDay(g, testRules())
      if (currentDate(g, testRules()).day === 1) {
        for (const id of ['north', 'south']) for (const stock of STOCKS) {
          const start = monthStart(id, stock)   // remember each stock at the previous 1st
          expect(ledgerChange(g.countries[id]!.lastMonth!, stock)).toBe(g.countries[id]!.stock[stock] - start)
        }
      }
    }
  })
  ```
  (Write `monthStart` with a map updated on every 1st; `STOCKS` is the five stock IDs. This test needs
  Task 7's month close; mark it `test.todo` until Task 7 and turn it on there.)
  Base-pack test: `'a year of the base game runs in well under a second'`: from `newGame(content.rules, 1)`,
  365 `advanceDay` calls, `console.log` the time, `expect(seconds).toBeLessThan(2)` (loose for CI; the goal is
  under 0.2 s on the developer's machine).
- [ ] **Step 2: Run** `pnpm vitest run src/sim/economy-day.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `runEconomyDay`; `advanceDay` calls it, then moves the date.**
- [ ] **Step 4: Run** `pnpm vitest run src/sim src/data`. Expected: PASS (the yearly test still `todo`).
- [ ] **Step 5: Commit** `feat(sim): the daily economy`.

---

### Task 7: Closing a month: the record and population change

**Files:**
- Create: `src/sim/month.test.ts`
- Modify: `src/sim/month.ts`, `src/sim/game.ts`, `src/sim/economy-day.test.ts` (turn on the yearly test)

**Interfaces:**
- Consumes: Tasks 4-6.
- Produces: `export function closeMonth(state: GameState, rules: GameRules): GameState`. `advanceDay`: run the
  day, move the date; if the new date is a 1st, `closeMonth`; if it is 1 January, `rollHarvests`.
- `closeMonth`, per country in order (unowned provinces are skipped entirely and never change):
  1. `lastMonth = month`; `month = emptyLedger()`.
  2. `shortage = lastMonth.foodUnmet > 0`; `demand = −lastMonth.food.eaten + lastMonth.foodUnmet`;
     `unmetShare = shortage ? roundDiv(foodUnmet × ONE, demand) : 0`.
  3. For each owned province, with `own = foodMade − foodEaten` and `pop` its population before any change:
     - `grew = !shortage && own >= 0 ? roundDiv(pop × (growth + bonus), ONE × 12) : 0`, where
       `bonus = foodEaten === 0 ? surplusBonus : min(surplusBonus, mul(surplusBonus, roundDiv(own × ONE, foodEaten)))`;
     - `movedAway = own < 0 ? roundDiv(pop × mul(moveAway, min(ONE, roundDiv(−own × ONE, foodEaten))), ONE × 12) : 0`;
     - `died = shortage ? roundDiv(pop × mul(deaths, unmetShare), ONE × 12) : 0`.
  4. The country's movers (the sum of `movedAway`) go to its provinces with `own > 0`, shared by `own` with
     the largest-remainder method (ties: map order), so none are lost or made. If it has no such province,
     every `movedAway` is set to 0: nobody moves.
  5. `population += grew − movedAway + movedIn − died` (never below 1); `lastChange = { grew, movedAway,
     movedIn, died }`; `foodMade = foodEaten = 0`.
- Largest remainder, here and in Task 8: give each share `floor(total × weight / sum)`, then hand the
  leftover one at a time to the largest remainders.

- [ ] **Step 1: Write the failing tests:**
  ```ts
  test('after January, a hill province with a small surplus grows by 95', () => {
    const g = runDays(normal(newGame(testRules(), 1)), 31)   // 1 Jan → 1 Feb
    expect(g.provinces.b!.lastChange!.grew).toBe(95)
  })
  test('a big surplus grows at most 1.5% a year: 188 in the capital', () => {
    const g = runDays(normal(newGame(testRules(), 1)), 31)
    expect(g.provinces.a!.lastChange!.grew).toBe(188)
  })
  test('a province short of its own food sends people to the surplus provinces, by surplus', () => {
    const g = runDays(normal(newGame(testRules(), 1)), 31)
    const { a, b, e } = g.provinces
    expect(e!.lastChange!.movedAway).toBeGreaterThan(0)
    expect(a!.lastChange!.movedIn + b!.lastChange!.movedIn).toBe(e!.lastChange!.movedAway)
    expect(a!.lastChange!.movedIn).toBeGreaterThan(b!.lastChange!.movedIn)
  })
  test('with no surplus province, nobody moves', () => {
    const g = runDays(normal(newGame(testRules(), 1)), 31)
    expect(g.provinces.c!.lastChange).toEqual({ grew: 0, movedAway: 0, movedIn: 0, died: 0 })
    expect(g.provinces.c!.population).toBe(20_000)
  })
  test('in a month the store ran dry, nobody grows and every province loses people', () => {
    let g = setStock(normal(newGame(testRules(), 1)), 'south', 'food', 0)
    g = runDays(g, 31)
    expect(g.provinces.c!.lastChange!.died).toBe(roundDiv(20_000 * percent(2), ONE * 12)) // unmet share 100%
  })
  test('unowned land never changes', () => {
    const g = runDays(newGame(testRules(), 1), 400)
    expect(g.provinces.d).toMatchObject({ population: 150_000, lastChange: null })
  })
  test('the month closes on every 1st and the harvest rolls on every 1 January for two years', () => {
    let g = newGame(testRules(), 5)
    let closes = 0, rolls = 0
    for (let i = 0; i < 730; i++) {
      const next = advanceDay(g, testRules())
      if (next.countries.north!.lastMonth !== g.countries.north!.lastMonth) closes++
      if (next.dice !== g.dice) rolls++
      g = next
    }
    expect(closes).toBe(24)
    expect(rolls).toBe(2)
  })
  test('a month\'s population change conserves movers and leaves the state plain data', () => { /* JSON round trip; sum of movedIn === sum of movedAway */ })
  ```
  (`runDays(g, n)` and `normal(g)` — every country's harvest set to normal — are helpers in
  `src/sim/test-rules.ts`.) Turn the Task 6 yearly test on.
- [ ] **Step 2: Run** `pnpm vitest run src/sim`. Expected: FAIL.
- [ ] **Step 3: Implement `closeMonth` and the `advanceDay` order.**
- [ ] **Step 4: Run** `pnpm vitest run src/sim src/data`. Expected: PASS, including the yearly ledger test.
- [ ] **Step 5: Commit** `feat(sim): population grows, moves and dies with food each month`.

---

### Task 8: Numbers on screen

**Files:**
- Create: `src/ui/round-to-total.ts`, `src/ui/round-to-total.test.ts`
- Modify: `src/data/localization.ts`, `src/data/localization.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // localization.ts: Text gains
  /** A number in the language's format, e.g. 1,210 or +8.2. `signed` shows + on positives (none on 0). */
  number(value: number, options: { decimals: number; signed?: boolean }): string
  // round-to-total.ts
  /** Rounds each value to `decimals` so the rounded values add up to the rounded total (largest remainder). */
  export function roundToTotal(values: readonly number[], decimals: number): number[]
  ```

- [ ] **Step 1: Write the failing tests:**
  ```ts
  test('numbers use the language format', () => {
    const t = createText(new Map())
    expect(t.number(1210, { decimals: 0 })).toBe('1,210')
    expect(t.number(8.25, { decimals: 1, signed: true })).toBe('+8.3')
    expect(t.number(-24, { decimals: 0, signed: true })).toBe('-24')
    expect(t.number(0, { decimals: 1, signed: true })).toBe('0.0')
  })
  test('rounded lines add up to the rounded total', () => {
    expect(roundToTotal([15.24, -3.03, -4.0], 1)).toEqual([15.2, -3.0, -4.0])
    expect(roundToTotal([0.33, 0.33, 0.34], 1)).toEqual([0.3, 0.3, 0.4])
    const parts = roundToTotal([1.05, 1.05, 1.05], 1)
    expect(parts.reduce((a, b) => a + b, 0)).toBeCloseTo(3.2, 10)
  })
  ```
- [ ] **Step 2: Run** `pnpm vitest run src/ui/round-to-total.test.ts src/data/localization.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `number` with `Intl.NumberFormat(language, { minimumFractionDigits,
  maximumFractionDigits, signDisplay: signed ? 'exceptZero' : 'auto' })` (one formatter per option set,
  cached); `roundToTotal` works in integer units of `10^-decimals` (signed values: round the total, then
  share the difference by remainder size).
- [ ] **Step 4: Run** the same. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): number formatting and lines that add up`.

---

### Task 9: Tooltips that link into the wiki

**Files:**
- Create: `src/ui/Tooltip.tsx`, `src/ui/Tooltip.test.tsx`, `src/ui/wiki-link.tsx`
- Modify: `src/ui/global.css`, `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`

**Interfaces:**
- Produces:
  ```tsx
  export const TOOLTIP_DELAY_MS = 300   // before it shows
  export const TOOLTIP_GRACE_MS = 150   // after the mouse leaves both the trigger and the tooltip
  /** Shows `content` beside `children` on hover; stays open while the mouse is on either. */
  export function Tooltip(props: { content: ReactNode; children: ReactNode; testId?: string }): JSX.Element
  // wiki-link.tsx
  export interface WikiLinks { title(articleId: string): string; open(articleId: string): void }
  export const WikiLinksProvider: Provider<WikiLinks>
  /** A link to a wiki article, labelled with its title. */
  export function WikiLink(props: { article: string }): JSX.Element
  ```
- The tooltip renders in a `role="tooltip"` element with `data-testid="tooltip"` (or `testId`), positioned
  under its trigger (CSS: absolute, `z-index` above panels, the panel colors of `global.css`). `WikiLink` is a
  `<button className="wiki-link">` (keyboard-reachable) whose label is `UI_TEXT.tooltipSee` = `'See {article}'`
  filled with the article's title.

- [ ] **Step 1: Write the failing tests** (Testing Library with `vi.useFakeTimers()`):
  ```tsx
  test('the tooltip shows after the delay, not before', async () => { /* hover trigger; advance 299 ms → no tooltip; 1 ms more → tooltip */ })
  test('the tooltip stays open while the mouse crosses into it', () => {
    /* hover trigger; advance 300; pointerLeave trigger; advance 100; pointerEnter tooltip; advance 1000 → still open */
  })
  test('the tooltip closes after the grace period once the mouse leaves both', () => { /* leave tooltip; advance 150 → gone */ })
  test('a wiki link shows the article title and opens it', () => {
    const open = vi.fn()
    render(<WikiLinksProvider value={{ title: () => 'Gold and tax', open }}><WikiLink article="gold-and-tax" /></WikiLinksProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'See Gold and tax' }))
    expect(open).toHaveBeenCalledWith('gold-and-tax')
  })
  ```
- [ ] **Step 2: Run** `pnpm vitest run src/ui/Tooltip.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** with pointer events and two timers; clicking a link closes the tooltip.
- [ ] **Step 4: Run** the same plus `pnpm vitest run src/ui/text-keys.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): tooltips that stay open and link into the wiki`.

---

### Task 10: The top bar with real numbers

**Files:**
- Create: `src/ui/economy-view.ts`, `src/ui/economy-view.test.ts`
- Modify: `src/ui/use-game-clock.ts`, `src/ui/App.tsx`, `src/ui/TopBar.tsx`, `src/ui/TopBar.test.tsx`,
  `src/ui/App.test.tsx`, `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`, `src/ui/global.css`

**Interfaces:**
- Consumes: Tasks 4-9.
- Produces:
  ```ts
  // use-game-clock.ts: useGameClock now returns { date: string; game: GameState } (re-rendering once per day, as now)
  export interface TooltipRow { label: string; value: string }
  export interface Breakdown { title: string; rows: TooltipRow[]; notes: string[]; article: string | null }
  export interface StatView {
    id: ResourceId; text: string; direction: 'up' | 'down' | 'none'; greyed: boolean; breakdown: Breakdown | null
  }
  /** The top bar's resources for `country`: stocks, last month's change (or this month so far), breakdowns. */
  export function topBarView(game: GameState, rules: GameRules, country: string, text: Text): StatView[]
  ```
- What each stat shows (texts are localization keys added to `UI_TEXT`, English in `ui.yaml`):
  - gold, food, minerals, equipment, goods: `ui.topBar.resource` (`{name} {value} {change}`), stock with 0
    decimals, change with 1 decimal signed; `direction` from the change's sign. Change = `ledgerChange` of
    `lastMonth`, or of `month` while `lastMonth` is null.
  - luxuries: `ui.topBar.luxuries` (`{name} {value}%`), the met share `min(100, made / wanted × 100)`,
    0 decimals; no direction. 0 wanted shows 100%.
  - manpower: `greyed`, value 0, no breakdown. Stability and the faction meter stay as today but greyed.
  - Breakdown title: `ui.econ.lastMonth` (`'{name} · {change} last month'`) or `ui.econ.thisMonth`
    (`'{name} · {change} this month so far'`). Rows, each rounded with `roundToTotal` so they add up to the
    title's change: gold: `ui.econ.tax` (`'Tax ({count} provinces)'`), `ui.econ.corruption`; food:
    `ui.econ.farming` (`'Farming ({count} provinces)'`), `ui.econ.eaten` (`'Eaten ({people} people)'`),
    `ui.econ.spoiled`; minerals: `ui.econ.mined`, `ui.econ.workshops`; goods: `ui.econ.made`,
    `ui.econ.workshops`; equipment: `ui.econ.workshops`; luxuries: `ui.econ.luxuriesMade`,
    `ui.econ.luxuriesWanted` (not a sum: values shown as is). Rows that are 0 for the month are left out.
  - Notes: food adds `ui.econ.harvest` (`'Harvest this year: {harvest}'`), `ui.econ.stored`
    (`'Stored: {value} of {max}'`), and `ui.econ.unmet` (`'Short {share}% of what was eaten'`) when unmet > 0,
    and `ui.econ.shortageLater` (`'Running short will hurt stability (Phase 6).'`); gold adds
    `ui.econ.taxNote` (`'Tax comes from population.'`).
  - Articles: gold → `gold-and-tax`, food → `food`, minerals/equipment/goods → `minerals-and-goods`,
    luxuries → `luxuries`.
- `TopBar` takes `stats: readonly StatView[]` instead of drawing placeholders; each stat is a
  `<span className="stat" data-testid={`stat-${id}`}>` wrapped in a `Tooltip` when it has a breakdown, with
  `up`/`down`/`greyed` classes (green #8fc77a, red #e07a6a, grey #7d838e). `App` computes
  `topBarView(game, content.rules, content.defaultCountry, content.text)` with `useMemo` on `game`, and
  provides `WikiLinks` (`title` from `wiki.library.articles`, `open` dispatching `wikiOpen`).

- [ ] **Step 1: Write the failing tests:**
  ```ts
  // economy-view.test.ts (testRules, a fixed seed, normal harvests)
  test('before a month ends, the change is this month so far', () => {
    const g = runDays(normal(newGame(testRules(), 1)), 10)
    const gold = topBarView(g, testRules(), 'north', englishText()).find((s) => s.id === 'gold')!
    expect(gold.breakdown!.title).toMatch(/this month so far$/)
  })
  test('after a month, the stat shows the stock and last month\'s change, and its rows add up', () => {
    const g = runDays(normal(newGame(testRules(), 1)), 31)
    const gold = topBarView(g, testRules(), 'north', englishText()).find((s) => s.id === 'gold')!
    expect(gold.text).toBe(`Gold ${fmt(g.countries.north!.stock.gold, 0)} ${fmtSigned(ledgerChange(g.countries.north!.lastMonth!, 'gold'), 1)}`)
    expect(sumRows(gold.breakdown!.rows)).toBeCloseTo(toNumber(ledgerChange(g.countries.north!.lastMonth!, 'gold')), 1)
    expect(gold.breakdown!.article).toBe('gold-and-tax')
  })
  test('luxuries show the share of demand met', () => { /* artisan guild in a: made 5, wanted 1.5+1+1.05 → 100% capped; none → 0% */ })
  test('manpower is a greyed placeholder', () => { /* greyed true, breakdown null */ })
  // App.test.tsx
  test('the top bar shows the default country\'s real gold, and it changes after a month', () => { /* manualFrames: unpause at x5, advance until 1 February, expect stat-gold text to change and contain + */ })
  test('a top-bar tooltip link opens the wiki at its article', () => { /* hover stat-gold, advance timers, click "See Gold and tax", expect the wiki panel heading */ })
  ```
  (`englishText()` builds `Text` from the base pack's English via `tests/support/base-content`.)
- [ ] **Step 2: Run** `pnpm vitest run src/ui`. Expected: FAIL.
- [ ] **Step 3: Implement.** Remove the "Phase 1 placeholders" comment and `RESOURCE_IDS`' placeholder note.
- [ ] **Step 4: Run** `pnpm vitest run src/ui` and `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): the top bar shows real stocks and how last month added up`.

---

### Task 11: The province panel's economy sections

**Files:**
- Modify: `src/ui/economy-view.ts`, `src/ui/economy-view.test.ts`, `src/ui/ProvincePanel.tsx`,
  `src/ui/ProvincePanel.test.tsx`, `src/ui/App.tsx`, `src/ui/text-keys.ts`,
  `content/base/localization/en/ui.yaml`, `src/ui/global.css`

**Interfaces:**
- Consumes: Tasks 5, 8-10.
- Produces:
  ```ts
  export interface ProvinceEconomyView {
    population: { text: string; breakdown: Breakdown }        // last month's change and why
    infrastructure: string                                     // "2 / 5"
    produces: { id: ResourceId; text: string; breakdown: Breakdown | null }[]
    buildings: { slotsText: string; names: string[] }          // "3 of 5 slots"
  }
  /** Null for sea zones and wasteland. */
  export function provinceEconomyView(game: GameState, rules: GameRules, key: string, text: Text): ProvinceEconomyView | null
  ```
- Sections (layout A, the developer's pick), under the existing lines, each with a small heading:
  `ui.province.sectionProvince` ("Province": population, infrastructure), `ui.province.sectionProduces`
  ("Produces per month": the province's `provinceOutput` × 30, 1 decimal signed: gold = tax + corruption,
  food = farming with `ui.province.eats` "(eats {value})", minerals only with the feature, goods, luxuries
  only when > 0, equipment only with workshops), `ui.province.sectionBuildings` ("Buildings · {used} of
  {slots} slots", then each building's name). Population's breakdown: `ui.province.grew`,
  `ui.province.movedAway`, `ui.province.movedIn`, `ui.province.died`, or the note
  `ui.province.noChangeYet` while `lastChange` is null; article `population`. Gold's breakdown lists tax and
  corruption (`corruptionRate` as a note); food's lists `farmingParts`; article as in Task 10.
- Unowned land shows population and buildings but no "Produces" section (it produces for no one).
- `ProvincePanel` gains `economy: ProvinceEconomyView | null`; `App` computes it for the selected province.

- [ ] **Step 1: Write the failing tests:**
  ```ts
  test('a capital shows its population, infrastructure, monthly output and palace', () => {
    const v = provinceEconomyView(normal(newGame(testRules(), 1)), testRules(), 'a', englishText())!
    expect(v.population.text).toBe('150,000')
    expect(v.infrastructure).toBe('5 / 5')
    expect(v.produces.find((p) => p.id === 'gold')!.text).toBe('+3.4')   // (120,000 − 7,200) × 30
    expect(v.buildings).toEqual({ slotsText: 'Buildings · 1 of 8 slots', names: ['Royal palace'] })
  })
  test('minerals show only where the province has them', () => { /* b has a minerals row, a doesn't */ })
  test('population\'s tooltip explains last month\'s change', () => { /* after 31 days, b's breakdown has a "Grew +95" row */ })
  test('sea zones have no economy', () => { /* key of a sea zone → null */ })
  // ProvincePanel.test.tsx
  test('the panel draws the three sections for a land province', () => { /* headings Province, Produces per month, Buildings · 1 of 8 slots */ })
  ```
- [ ] **Step 2: Run** `pnpm vitest run src/ui`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm vitest run src/ui`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): the province panel shows population, output and buildings`.

---

### Task 12: The Economy wiki articles

**Files:**
- Create: `content/base/wiki/en/population.md`, `gold-and-tax.md`, `food.md`, `minerals-and-goods.md`,
  `luxuries.md`, `buildings.md`
- Modify: `content/base/wiki/topics.json` (topic `economy` after `world`), `content/base/localization/en/wiki.yaml`
  (`wiki.topic.economy: Economy`), `src/data/content/base-pack.test.ts` (the articles-in-order test)

**Interfaces:**
- Consumes: the article ids Tasks 10-11 link to: `population`, `gold-and-tax`, `food`, `minerals-and-goods`,
  `luxuries`, `buildings`.

- [ ] **Step 1: Update the failing test:** the articles-in-order test expects a fourth topic
  `['population', 'gold-and-tax', 'food', 'minerals-and-goods', 'luxuries', 'buildings']`.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/base-pack.test.ts`. Expected: FAIL.
- [ ] **Step 3: Write the articles** (header: title, topic `economy`, order 1-6, keywords). Player-facing
  explanations of the rules in the spec, with the base game's numbers in prose: what makes each number, what
  changes it, which buildings help, and what is coming in later phases (stability effects, trade, armies).
  `buildings.md` lists the eight buildings' effects and where they may stand (costs arrive with building in
  5b), and explains infrastructure and slots. Link between articles with `wiki:` links.
- [ ] **Step 4: Run** `pnpm vitest run src/data src/wiki`. Expected: PASS (the wiki validator checks links and
  placeholders).
- [ ] **Step 5: Commit** `docs(wiki): the Economy articles`.

---

### Task 13: End-to-end checks

**Files:**
- Create: `tests/e2e/economy.spec.ts`

**Interfaces:**
- Consumes: `launchApp`, `waitForMap` (`tests/e2e/launch-app.ts`), `selectCapital` (`tests/e2e/map-helpers.ts`),
  the `stat-*`, `tooltip` and `date` test IDs.

- [ ] **Step 1: Write the tests:**
  ```ts
  test('gold and food change once a month has run', async () => {
    /* launch; read stat-gold text; set speed x5 (press ">" four times) and unpause (Space);
       wait until the date shows February (expect.poll on getByTestId('date')); pause;
       expect stat-gold text to differ from the start and stat-food to match /[+-]\d/ */
  })
  test('the gold tooltip shows tax and its link opens the wiki', async () => {
    /* hover stat-gold; expect getByTestId('tooltip') toContainText('Tax'); move into the tooltip;
       click the "See Gold and tax" button; expect the wiki panel's article heading 'Gold and tax' */
  })
  test('the capital shows its population and royal palace', async () => {
    /* selectCapital(page); expect the province panel toContainText('Population') and ('Royal palace') */
  })
  ```
- [ ] **Step 2: Run** `pnpm build:e2e && pnpm test:e2e tests/e2e/economy.spec.ts`. Expected: PASS. Then
  disable the feature in one place (e.g. make `TopBar` render the old placeholders) and confirm the first two
  fail; restore. Record that in the ledger (the tests were written after the code, by this plan's order).
- [ ] **Step 3: Run** the whole e2e suite `pnpm test:e2e`. Expected: PASS.
- [ ] **Step 4: Commit** `test(e2e): the economy in the top bar, its tooltip and the province panel`.

---

### Task 14: Design docs

**Files:**
- Modify: `docs/design/03-map-and-provinces.md`, `docs/design/04-resources-economy.md`,
  `docs/design/06-government.md`, `docs/design/17-ui-controls.md`

- [ ] **Step 1: Update the docs** to match what 5a built, leaving 5b's parts (`05-buildings.md`, the roadmap)
  for the 5b plan:
  - 03: population per province lives in the scenario; the `minerals` feature and which provinces have it.
  - 04: the economy runs daily with monthly totals (no longer Proposed); food values with the 5x per-person
    rates (1 food a day per 50,000), store 180 days, harvest odds, shortage recorded with effects later;
    minerals, goods and workshops as built; luxuries as share of demand met (5x rate).
  - 06: population (5x starting numbers, growth 1% + up to 0.5%, moving away up to 2%, deaths up to 2% in a
    shortage, monthly; slaves, war and stability later); tax (0.1 gold a month per 5,000) and corruption as
    built (no longer Proposed).
  - 17: the top bar shows real values (built in Phase 5a), tooltips with wiki links, the province panel's
    Province / Produces per month / Buildings sections.
- [ ] **Step 2: Run** `pnpm format:check`. Expected: PASS.
- [ ] **Step 3: Commit** `docs: the economy as built in Phase 5a`.

---

## Final check

Run the whole `check` job locally: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
&& pnpm build:e2e && pnpm test:e2e`. Expected: all pass.
