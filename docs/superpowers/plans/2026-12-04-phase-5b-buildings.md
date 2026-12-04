# Phase 5b: Building — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The player builds in their own provinces and raises their infrastructure: a command pays at once,
one construction per province runs at a speed set by the province's goods, and the building works from the
day it finishes; tax offices cost upkeep; the wiki's building table comes from the data.

**Architecture:** The sim gains commands (`applyCommand` returns the new state or a refusal whose reason is a
localization key, like 5a's `placementProblem`), a construction record on each province that `advanceDay`
moves forward after the day's economy, and two new ledger lines (construction and upkeep) so every stock
still adds up. The game clock applies commands to the state it owns, at once, paused or not. The province
panel's view gains the construction, a Raise button and a Build list, each greyed with its reason.

**Tech Stack:** TypeScript, React, Vitest (+ jsdom, Testing Library), Zod (import `z` from `src/data/zod.ts`),
Playwright for e2e, pnpm.

**Spec:** [docs/superpowers/specs/2026-12-03-phase-5-economy-design.md](../specs/2026-12-03-phase-5-economy-design.md)
(the 5b goals, plus "Rules → Gold, Buildings, Construction", "UI", "Testing"). Read it before Task 1. 5a is
merged; its code is the base (`src/sim/economy-*.ts`, `province-output.ts`, `src/ui/economy-view.ts`).

## Global Constraints

- **Branch:** `phase-5/buildings`, from `master`. Commit per task; never push without asking the developer.
- **Whole numbers:** every game quantity is a whole number of **millionths** (`Fixed`, `src/sim/fixed.ts`).
  Each division rounds with `roundDiv` (halves away from zero) in the order the spec writes the formula.
- **Every stock's ledger lines add up to its change**, including gold and goods paid for a command and gold
  paid in upkeep.
- **No `Math.random`** in `src/sim/`. **`src/sim/` imports nothing from `src/render/`, `src/ui/`,
  `src/input/`, `src/app/` or `src/data/`.**
- **Tuning values live in data** (`content/base/common/`); tests use `src/sim/test-rules.ts`.
- **Visible text goes through localization keys**: UI keys in `src/ui/text-keys.ts` (`UI_TEXT` and
  `allCodeKeys`), data keys checked by the loader. English goes in `content/base/localization/en/`.
- **A refused command always says why**, and a refusal never changes the state.
- **The state stays plain data**: `JSON.parse(JSON.stringify(state))` equals the state.
- **Only the player's country builds** in Phase 5 (the scenario's `defaultCountry`).
- **A change is ready** when `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`,
  `pnpm build:e2e` and `pnpm test:e2e` all pass.

## Decisions this plan makes (for the developer to check)

- **Refusal order:** not yours → unknown building → where it can stand (the 5a placement reasons) → already
  built (one-only buildings) → already building here → no free slot → not enough gold → not enough goods.
  Raise: not yours → already building here → highest level → gold → goods.
- **What the Build list shows:** a building the province can't take (placement or already built) is a greyed
  row with its reason and no button; any other refusal greys the Build button, and the button's tooltip
  gives the reason.
- **The build time shown is this province's**, at today's speed (for example 125 days for a 150-day mine at
  1.2x), so the list and the progress bar's days left agree. The wiki table shows the base days.
- **Construction speed's "10"** is data: `construction.goodsPerSpeed` in `common/buildings.json`.
- **Paying shows in the ledger** as a "Construction" line under gold and goods; upkeep as "Building upkeep
  (N)" under gold, N being the buildings that cost upkeep.
- **The end-to-end build is a farm in the capital**, not a mine: the default country's capital (Seirone) has
  no minerals, and the e2e helpers can already select the capital. A farm checks the same path (pay, build,
  finish, output rises).

## Review Focus

1. **Paying mid-month:** a build paid on the 5th must show in that month's lines, so gold's and goods' lines
   still add up to their change. (Task 1 test "a build paid mid-month still adds up in the month's lines".)
2. **Exactly enough:** gold or goods equal to the cost is enough; one millionth less is refused.
   (Task 1 test "exactly the cost is enough; a millionth less is not".)
3. **Finishing:** the building must appear on the day progress reaches 1, never a day early or late, and
   Raise must add the slot. (Task 2 tests "a farm in the capital finishes on day 80" and "raising
   infrastructure adds a level and a slot".)
4. **Other countries' and unowned provinces:** no Build list and no Raise button; their numbers still show.
   (Task 4 test "another country's province shows no Build list or Raise button".)
5. **A greyed button that is clicked:** nothing changes, and the tooltip names the reason. (Task 5 test
   "a greyed Build button does nothing and its tooltip says why".)

---

## File structure

| File | Responsibility |
|---|---|
| `src/sim/commands.ts` (new) | Command types, refusal checks, applying a command |
| `src/sim/construction.ts` (new) | Construction speed, days left, the daily step |
| `src/sim/economy-state.ts` | `ProvinceState.construction`; ledger lines `gold.upkeep`, `gold.construction`, `goods.construction` |
| `src/sim/economy-rules.ts` | `ConstructionRules` |
| `src/sim/province-output.ts`, `economy-day.ts`, `game.ts` | Upkeep; `advanceDay` runs construction |
| `src/sim/test-rules.ts` | `construction` in the test rules; `setConstruction` helper |
| `src/data/content/schemas.ts`, `economy-content.ts`, `load-content.ts` | `construction` in `buildings.json`; `building.<id>.effect` / `.where` keys |
| `src/ui/game-clock.ts`, `use-game-clock.ts` | Applying a command to the clock's state |
| `src/ui/economy-view.ts` | Upkeep and construction rows; the province's construction, Raise and Build list |
| `src/ui/ProvincePanel.tsx`, `App.tsx`, `text-keys.ts`, `global.css` | Drawing and wiring |
| `src/wiki/placeholders.ts`, `src/wiki/text.ts`, `src/ui/wiki/BuildingsTable.tsx` (new), `ArticleView.tsx` | `{table:buildings}` |
| `content/base/…` | `buildings.json`, `localization/en/ui.yaml`, `map.yaml`, `wiki/en/buildings.md`, `gold-and-tax.md` |
| `tests/e2e/buildings.spec.ts` (new) | Building a farm end to end |

---

### Task 1: Commands: build and raise infrastructure

**Files:**
- Create: `src/sim/commands.ts`, `src/sim/commands.test.ts`
- Modify: `src/sim/economy-state.ts`, `src/sim/economy-day.ts` (`structuredLedger`), `src/sim/index.ts`,
  `src/sim/test-rules.ts`, `src/sim/economy-state.test.ts` (if it pins `emptyLedger`)

**Interfaces:**
- Produces (in `economy-state.ts`):
  ```ts
  export type Construction =
    | { kind: 'building'; building: string; progress: Fixed }
    | { kind: 'infrastructure'; progress: Fixed }
  // ProvinceState gains: construction: Construction | null   (null in startingProvinces)
  // Ledger gains: gold.construction, goods.construction (≤ 0; Task 3 adds gold.upkeep)
  ```
- Produces (in `commands.ts`):
  ```ts
  export type Command =
    | { type: 'build'; province: string; building: string }
    | { type: 'raiseInfrastructure'; province: string }
  /** A localization key and the IDs its text names (a feature or terrain ID, never a number). */
  export interface Refusal { reason: string; params: Record<string, string> }
  export type CommandResult = { ok: true; state: GameState } | { ok: false; refusal: Refusal }
  export function commandRefusal(state: GameState, rules: GameRules, country: string, command: Command): Refusal | null
  export function applyCommand(state: GameState, rules: GameRules, country: string, command: Command): CommandResult
  /** Gold, goods and base days of a command's project. */
  export function commandCost(state: GameState, rules: GameRules, command: Command): { gold: Fixed; goods: Fixed; days: number }
  ```
- Reason keys: `ui.build.notYours`, `ui.build.unknown`, the four 5a placement keys (from
  `placementProblem` / `placementParams`), `ui.build.alreadyBuilt`, `ui.build.busy`, `ui.build.noSlot`,
  `ui.build.needGold`, `ui.build.needGoods`, `ui.build.maxInfrastructure`.
- `test-rules.ts` gains `setConstruction(state, key, construction: Construction | null): GameState`.

- [ ] **Step 1: Write the failing tests** in `src/sim/commands.test.ts` (north owns a, b, e; a is the
  level-5 capital with a palace; b is level-1 hills with minerals; e a cold shore; c is south's):
  ```ts
  const g = () => normal(newGame(testRules(), 1))
  const refusal = (s: GameState, c: Command) => commandRefusal(s, testRules(), 'north', c)
  const build = (province: string, building: string): Command => ({ type: 'build', province, building })
  const raise = (province: string): Command => ({ type: 'raiseInfrastructure', province })

  test('building pays gold and goods at once and starts the construction', () => {
    const r = applyCommand(g(), testRules(), 'north', build('a', 'farm'))
    if (!r.ok) throw new Error(r.refusal.reason)
    const north = r.state.countries.north!
    expect(north.stock.gold).toBe(fixed(50))
    expect(north.stock.goods).toBe(fixed(60))
    expect(north.month.gold.construction).toBe(-fixed(50))
    expect(north.month.goods.construction).toBe(-fixed(40))
    expect(r.state.provinces.a!.construction).toEqual({ kind: 'building', building: 'farm', progress: 0 })
    expect(r.state.provinces.a!.buildings).toEqual(['royal_palace'])
  })
  test('raising infrastructure costs 50 gold and 20 goods times the new level', () => {
    const r = applyCommand(g(), testRules(), 'north', raise('b'))
    if (!r.ok) throw new Error(r.refusal.reason)
    expect(r.state.countries.north!.stock.gold).toBe(0) // 100 − 50 × 2
    expect(r.state.countries.north!.stock.goods).toBe(fixed(60)) // 100 − 20 × 2
    expect(r.state.provinces.b!.construction).toEqual({ kind: 'infrastructure', progress: 0 })
    expect(commandCost(g(), testRules(), raise('b')).days).toBe(180)
  })
  test('each refusal names its reason', () => {
    expect(refusal(g(), build('c', 'farm'))?.reason).toBe('ui.build.notYours')
    expect(refusal(g(), build('d', 'farm'))?.reason).toBe('ui.build.notYours')
    expect(refusal(g(), build('no_such', 'farm'))?.reason).toBe('ui.build.notYours')
    expect(refusal(g(), build('a', 'castle'))?.reason).toBe('ui.build.unknown')
    expect(refusal(g(), build('e', 'farm'))).toEqual({ reason: 'ui.build.notFeature', params: { feature: 'shore' } })
    expect(refusal(g(), build('b', 'royal_palace'))?.reason).toBe('ui.build.needsCapital')
    expect(refusal(g(), build('a', 'royal_palace'))?.reason).toBe('ui.build.alreadyBuilt')
    const busy = setConstruction(g(), 'a', { kind: 'infrastructure', progress: 0 })
    expect(refusal(busy, build('a', 'farm'))?.reason).toBe('ui.build.busy')
    expect(refusal(busy, raise('a'))?.reason).toBe('ui.build.busy')
    const full = withBuildings(g(), 'b', ['workshop', 'workshop', 'workshop', 'workshop'])
    expect(refusal(full, build('b', 'workshop'))?.reason).toBe('ui.build.noSlot')
    expect(refusal(g(), raise('a'))?.reason).toBe('ui.build.maxInfrastructure')
    expect(refusal(setStock(g(), 'north', 'goods', 0), build('a', 'farm'))?.reason).toBe('ui.build.needGoods')
  })
  test('exactly the cost is enough; a millionth less is not', () => {
    expect(refusal(setStock(g(), 'north', 'gold', fixed(50)), build('a', 'farm'))).toBeNull()
    expect(refusal(setStock(g(), 'north', 'gold', fixed(50) - 1), build('a', 'farm'))?.reason).toBe('ui.build.needGold')
  })
  test('a refused command leaves the state as it was', () => {
    const s = g()
    const r = applyCommand(s, testRules(), 'north', build('c', 'farm'))
    expect(r).toEqual({ ok: false, refusal: { reason: 'ui.build.notYours', params: {} } })
    expect(s).toEqual(g())
  })
  test('a build paid mid-month still adds up in the month\'s lines', () => {
    const start = g()
    const before = runDays(start, 4)
    const r = applyCommand(before, testRules(), 'north', build('a', 'farm'))
    if (!r.ok) throw new Error(r.refusal.reason)
    const after = runDays(r.state, 27) // to 1 February
    const ledger = after.countries.north!.lastMonth!
    for (const stock of ['gold', 'goods'] as const) {
      expect(ledgerChange(ledger, stock)).toBe(after.countries.north!.stock[stock] - start.countries.north!.stock[stock])
    }
  })
  ```
- [ ] **Step 2: Run** `pnpm vitest run src/sim/commands.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the Interfaces above. Add `construction: 0` to `gold` and `goods` in
  `emptyLedger` and copy them in `structuredLedger`; `startingProvinces` sets `construction: null`.
  `applyCommand` copies only the country and province it changes. A province that isn't in
  `rules.provinces` or isn't owned by `country` is `notYours`. Slots are `slotsAt(rules.infrastructure,
  level)` against `buildings.length`.
- [ ] **Step 4: Run** `pnpm vitest run src/sim`. Expected: PASS (5a's ledger tests still pass: the new lines
  are 0 without commands).
- [ ] **Step 5: Commit** `feat(sim): build and raise-infrastructure commands`.

### Task 2: Construction

**Files:**
- Create: `src/sim/construction.ts`, `src/sim/construction.test.ts`
- Modify: `src/sim/economy-rules.ts`, `src/sim/game.ts`, `src/sim/test-rules.ts`, `src/sim/index.ts`,
  `src/data/content/schemas.ts`, `src/data/content/economy-content.ts`, `src/data/content/load-content.ts`,
  `src/data/content/test-pack.ts`, `content/base/common/buildings.json`, the loader's tests

**Interfaces:**
- Consumes: `Construction`, `ProvinceState.construction` (Task 1).
- Produces:
  ```ts
  // economy-rules.ts
  export interface ConstructionRules {
    /** Every this many goods a day the province makes adds the base speed once more (spec: 10). */
    goodsPerSpeed: number
  }
  // GameRules gains: construction: ConstructionRules
  // construction.ts
  /** 1 + the province's goods per day / goodsPerSpeed, as a ratio (1.1x is 1_100_000). Goods include its
   *  workshops at the owner's workshop share. */
  export function constructionSpeed(state: GameState, rules: GameRules, key: string): Fixed
  /** Progress a day: roundDiv(speed, baseDays). */
  export function progressPerDay(state: GameState, rules: GameRules, key: string, baseDays: number): Fixed
  /** Whole days until `progress` reaches ONE at today's speed (rounded up). */
  export function daysToFinish(state: GameState, rules: GameRules, key: string, baseDays: number, progress?: Fixed): number
  /** The base days of a construction already started. */
  export function baseDaysOf(rules: GameRules, construction: Construction): number
  /** Every owned province's construction moves one day; one that reaches ONE finishes. */
  export function advanceConstruction(state: GameState, rules: GameRules): GameState
  ```
- Data: `buildings.json` gains `"construction": { "goodsPerSpeed": 10 }` (positive whole number), loaded
  into `GameRules.construction`.

- [ ] **Step 1: Write the failing tests** in `src/sim/construction.test.ts`:
  ```ts
  const start = (key: string, c: Construction) => setConstruction(normal(newGame(testRules(), 1)), key, c)
  test('speed is 1 + goods a day / 10', () => {
    const g = normal(newGame(testRules(), 1))
    expect(constructionSpeed(g, testRules(), 'b')).toBe(fixed(1.1)) // level 1
    expect(constructionSpeed(g, testRules(), 'a')).toBe(fixed(1.5)) // level 5
  })
  test("a province's workshops speed its building, at the workshop share", () => {
    const g = withBuildings(normal(newGame(testRules(), 1)), 'b', ['workshop'])
    expect(constructionSpeed(g, testRules(), 'b')).toBe(fixed(1.6)) // 1 + 5 workshop goods at full share
  })
  test('a farm in the capital finishes on day 80', () => {
    const s = start('a', { kind: 'building', building: 'farm', progress: 0 })
    expect(daysToFinish(s, testRules(), 'a', 120)).toBe(80)
    const day79 = runDays(s, 79)
    expect(day79.provinces.a!.buildings).toEqual(['royal_palace'])
    const day80 = runDays(s, 80)
    expect(day80.provinces.a!.buildings).toEqual(['royal_palace', 'farm'])
    expect(day80.provinces.a!.construction).toBeNull()
  })
  test('a mine at level 1 takes 137 days', () => {
    // 1.1 / 150 = 7,333 millionths a day; 137 days reach 1.
    const s = start('b', { kind: 'building', building: 'mine', progress: 0 })
    expect(runDays(s, 136).provinces.b!.buildings).toEqual([])
    expect(runDays(s, 137).provinces.b!.buildings).toEqual(['mine'])
  })
  test('raising infrastructure adds a level and a slot', () => {
    const s = start('b', { kind: 'infrastructure', progress: 0 })
    const done = runDays(s, 164) // 1.1 / 180 = 6,111 a day
    expect(runDays(s, 163).provinces.b!.infrastructure).toBe(1)
    expect(done.provinces.b!.infrastructure).toBe(2)
    expect(slotsAt(testRules().infrastructure, done.provinces.b!.infrastructure)).toBe(5)
  })
  test('a finished building works from the next day', () => {
    const s = start('b', { kind: 'building', building: 'mine', progress: ONE - 1 })
    const next = runDays(s, 1)
    expect(next.provinces.b!.buildings).toEqual(['mine'])
    expect(provinceOutput(next, testRules(), 'b').minerals).toBe(fixed(6.5)) // 1 × 1.5 + 5
  })
  ```
  Add to the loader's tests: `buildings.json` without `construction`, or with `goodsPerSpeed: 0`, is a
  problem naming `common/buildings.json` and `construction.goodsPerSpeed`.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/construction.test.ts src/data`. Expected: FAIL.
- [ ] **Step 3: Implement.** `advanceDay` becomes economy → construction → date → month close → harvest:
  `advanceConstruction(runEconomyDay(state, rules), rules)`, so speed reads that day's workshop share.
  Constructions outside the owner's provinces never exist (only commands start them), but
  `advanceConstruction` skips unowned land anyway. Progress past ONE is dropped when it finishes.
- [ ] **Step 4: Run** `pnpm vitest run src/sim src/data`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sim): construction runs daily at the province's goods speed`.

### Task 3: Upkeep, and the new lines in the top bar

**Files:**
- Modify: `src/sim/economy-state.ts`, `src/sim/province-output.ts`, `src/sim/economy-day.ts`,
  `src/sim/economy-day.test.ts`, `src/ui/economy-view.ts`, `src/ui/economy-view.test.ts`,
  `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`

**Interfaces:**
- Produces: `Ledger.gold.upkeep` (≤ 0); `ProvinceOutput.upkeep: Fixed` (≥ 0, a day: each building's
  `upkeepPerMonth` summed, then `roundDiv(sum, 30)`); `UI_TEXT.econUpkeep = 'ui.econ.upkeep'`
  (`'Building upkeep ({count})'`), `UI_TEXT.econConstruction = 'ui.econ.construction'` (`'Construction'`).

- [ ] **Step 1: Write the failing tests.** In `economy-day.test.ts`:
  ```ts
  test('a tax office costs 0.5 gold a month, taken daily', () => {
    const g = withBuildings(normal(newGame(testRules(), 1)), 'b', ['tax_office'])
    const month = runDays(g, 30).countries.north!.month
    expect(month.gold.upkeep).toBe(-30 * 16_667) // roundDiv(500_000, 30) a day
  })
  test('gold below zero is not clamped: the day just adds its lines', () => {
    const g = setStock(withBuildings(normal(newGame(testRules(), 1)), 'b', ['tax_office']), 'north', 'gold', -fixed(1000))
    const next = runDays(g, 1).countries.north!
    expect(next.stock.gold).toBe(-fixed(1000) + ledgerChange(next.month, 'gold'))
  })
  ```
  In `economy-view.test.ts`:
  ```ts
  test("gold's tooltip lists upkeep and construction when there are any", () => {
    let g = withBuildings(normal(newGame(testRules(), 1)), 'b', ['tax_office'])
    const r = applyCommand(g, testRules(), 'north', { type: 'build', province: 'a', building: 'farm' })
    if (!r.ok) throw new Error()
    g = runDays(r.state, 31)
    const gold = stat(g, 'gold')
    expect(gold.breakdown!.rows.map((row) => row.label)).toEqual(['Tax (3 provinces)', 'Corruption', 'Building upkeep (1)', 'Construction'])
    expect(sumRows(gold.breakdown!.rows)).toBeCloseTo(shown(ledgerChange(g.countries.north!.lastMonth!, 'gold')), 10)
    expect(stat(g, 'goods').breakdown!.rows.map((row) => row.label)).toContain('Construction')
  })
  ```
- [ ] **Step 2: Run** `pnpm vitest run src/sim/economy-day.test.ts src/ui/economy-view.test.ts`.
  Expected: FAIL.
- [ ] **Step 3: Implement.** `runEconomyDay` takes each owned province's `upkeep` from gold into
  `month.gold.upkeep`. `topBarView`'s gold lines become tax, corruption, upkeep (count = buildings with
  upkeep in the country's provinces), construction; goods lines gain construction.
- [ ] **Step 4: Run** `pnpm vitest run src`. Expected: PASS (the 5a year-long ledger test still adds up).
- [ ] **Step 5: Commit** `feat(sim): tax offices cost upkeep, shown in the gold tooltip`.

### Task 4: The province view: construction, Raise and the Build list

**Files:**
- Modify: `src/ui/economy-view.ts`, `src/ui/economy-view.test.ts`, `src/ui/App.tsx` (pass the player),
  `src/ui/text-keys.ts`, `src/ui/text-keys.test.ts` (if it lists plural keys), `content/base/localization/en/ui.yaml`

**Interfaces:**
- Consumes: `commandRefusal`, `commandCost`, `daysToFinish`, `baseDaysOf`, `placementProblem` /
  `placementParams`.
- Produces:
  ```ts
  /** `player` is the country whose provinces show Build and Raise. */
  export function provinceEconomyView(game: GameState, rules: GameRules, key: string, text: Text, player: string): ProvinceEconomyView | null
  export interface BuildOption {
    building: string
    name: string
    /** "60 gold · 40 goods · 125 days": the time at this province's speed today. */
    costText: string
    /** Why the province can't take it (placement or one already built), or null. Greys the whole row. */
    unavailable: string | null
    /** Why Build is greyed now (busy, slots, gold, goods), or null. The button's tooltip. */
    refusal: string | null
  }
  // ProvinceEconomyView gains:
  //   construction: { name: string; daysLeftText: string; progress: number /* 0..1 */ } | null
  //   raise: { costText: string; refusal: string | null } | null   // null unless the player's province
  //   build: BuildOption[] | null                                  // null unless the player's province
  ```
- New `UI_TEXT` keys and English (`ui.yaml`):
  `provinceSectionBuild` `ui.province.sectionBuild` "Build"; `buildButton` `ui.build.button` "Build";
  `raiseButton` `ui.build.raise` "Raise"; `buildCost` `ui.build.cost` "{gold} gold · {goods} goods · {days}";
  `raiseCost` `ui.build.raiseCost` "Raise to level {level}: {cost}"; `provinceConstructing`
  `ui.province.constructing` "{name} (building, {days} left)"; `provinceInfrastructureProject`
  `ui.province.infrastructureProject` "Infrastructure level {level}"; and every reason key from Task 1:
  notYours "Not your province", unknown "No such building", needsCapital "Only in the capital",
  needsFeature "Needs {feature}", notTerrain "Not in {terrain}", notFeature "Not on {feature}",
  alreadyBuilt "Already built here", busy "Already building here", noSlot "No free slot",
  needGold "Not enough gold", needGoods "Not enough goods", maxInfrastructure "Already at the highest level".
  A plural key `BUILD_DAYS = 'ui.build.days'` ("{count} day" / "{count} days") joins `allCodeKeys` like
  `SPEED_PER_DAY`. A reason's `feature` / `terrain` param is translated with `featureNameKey` /
  `terrainNameKey` before it fills the text.

- [ ] **Step 1: Write the failing tests** in `economy-view.test.ts` (change the `province` helper to pass
  `'north'`):
  ```ts
  test("the player's province lists every building with its cost at this province's speed", () => {
    const v = province(normal(newGame(testRules(), 1)), 'b')!
    expect(v.build!.map((o) => o.building)).toEqual(testRules().buildings.map((b) => b.id))
    expect(v.build!.find((o) => o.building === 'mine')).toMatchObject({
      name: 'Mine', costText: '60 gold · 40 goods · 137 days', unavailable: null, refusal: null,
    })
  })
  test("a building the province can't take is greyed with its reason", () => {
    const v = province(normal(newGame(testRules(), 1)), 'e')!
    expect(v.build!.find((o) => o.building === 'farm')!.unavailable).toBe('Not on Shore')
    expect(province(normal(newGame(testRules(), 1)), 'a')!.build!.find((o) => o.building === 'royal_palace')!.unavailable).toBe('Already built here')
  })
  test('Build is refused with a reason when gold runs short', () => {
    const poor = setStock(normal(newGame(testRules(), 1)), 'north', 'gold', fixed(10))
    expect(province(poor, 'a')!.build!.find((o) => o.building === 'farm')!.refusal).toBe('Not enough gold')
  })
  test('a construction shows its name, days left and progress, and greys every Build', () => {
    const r = applyCommand(normal(newGame(testRules(), 1)), testRules(), 'north', { type: 'build', province: 'a', building: 'farm' })
    if (!r.ok) throw new Error()
    const v = province(runDays(r.state, 20), 'a')!
    expect(v.construction).toEqual({ name: 'Farm', daysLeftText: '60 days', progress: 0.25 })
    expect(v.build!.every((o) => o.unavailable !== null || o.refusal === 'Already building here')).toBe(true)
    expect(v.raise!.refusal).toBe('Already building here') // busy is checked before the highest level
  })
  test('Raise shows the next level\'s cost', () => {
    expect(province(normal(newGame(testRules(), 1)), 'b')!.raise).toEqual({
      costText: 'Raise to level 2: 100 gold · 40 goods · 164 days', refusal: null,
    })
  })
  test("another country's province shows no Build list or Raise button", () => {
    const g = normal(newGame(testRules(), 1))
    expect(province(g, 'c')).toMatchObject({ build: null, raise: null, construction: null })
    expect(province(g, 'd')).toMatchObject({ build: null, raise: null })
  })
  ```
  (Infrastructure construction shows as "Infrastructure level {level + 1}". Gold and goods in `costText` are
  whole numbers.)
- [ ] **Step 2: Run** `pnpm vitest run src/ui/economy-view.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** For each building in rules order: `unavailable` is the placement reason, or
  `alreadyBuilt` for a one-only building already standing; otherwise `refusal` is `commandRefusal`'s text.
  At the highest level, Raise's `costText` shows the current level's text without a cost: use
  `provinceInfrastructureLevel`, and `refusal` is the max-level reason. Pass
  `content.defaultCountry` from `App.tsx`.
- [ ] **Step 4: Run** `pnpm vitest run src/ui`. Expected: PASS, including the text-keys test (English has
  every new key).
- [ ] **Step 5: Commit** `feat(ui): the province view lists what can be built and why not`.

### Task 5: Build and Raise in the province panel

**Files:**
- Modify: `src/ui/game-clock.ts`, `src/ui/game-clock.test.ts`, `src/ui/use-game-clock.ts`,
  `src/ui/use-game-clock.test.ts`, `src/ui/ProvincePanel.tsx`, `src/ui/ProvincePanel.test.tsx`,
  `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/global.css`

**Interfaces:**
- Consumes: `applyCommand`, `Command`, `CommandResult` (Task 1); `ProvinceEconomyView` (Task 4).
- Produces:
  ```ts
  // GameClock
  apply(country: string, command: Command): CommandResult   // replaces the state when ok
  // useGameClock returns ClockView & { apply(country: string, command: Command): CommandResult }
  // ProvincePanel gains prop: onCommand: (command: Command) => void
  ```
- The panel draws: next to the infrastructure line, a `GameButton` "Raise" (`testId="raise"`, tooltip the
  raise `costText` or the refusal, `disabled` when refused); under Buildings, the construction as
  "{name} (building, {days} left)" with a `role="progressbar"` element (`aria-valuenow` the whole percent,
  `data-testid="construction"`); a **Build** section, one row per option (`data-testid="build-<id>"`): the
  name and cost, then either the `unavailable` reason in a greyed row (class `unavailable`, no button) or a
  `GameButton` "Build" (`testId="build-button-<id>"`, tooltip the cost or the refusal, `disabled` when
  refused).

- [ ] **Step 1: Write the failing tests.**
  - `game-clock.test.ts` "a command applies at once, even with no frame run": `clock.apply('north', build a
    farm)` is ok and `clock.state.countries.north.stock.gold` is 50; a refused command leaves `clock.state`
    the same object.
  - `use-game-clock.test.ts` "apply re-renders with the new state while paused".
  - `ProvincePanel.test.tsx`: "Build sends the build command" (click `build-button-farm`, `onCommand` called
    with `{ type: 'build', province: 'a', building: 'farm' }`); "a greyed Build button does nothing and its
    tooltip says why" (`aria-disabled="true"`, `title` "Not enough gold", click → `onCommand` not called);
    "a building the province can't take shows its reason and no button"; "a construction shows a progress
    bar" (`aria-valuenow="25"`); "Raise sends the raise command"; "another country's province has no Build
    section or Raise button".
  - `App.test.tsx` "building in the capital while paused takes the gold at once": select the capital with
    `clickProvince`, click `build-button-farm`, the top bar's gold drops by 50 without a frame running.
- [ ] **Step 2: Run** `pnpm vitest run src/ui`. Expected: FAIL.
- [ ] **Step 3: Implement** the Interfaces. The App's `onCommand` is
  `(c) => apply(content.defaultCountry, c)`; a refusal can't reach the button (it's greyed), so the result
  is ignored there. Style the progress bar and greyed rows in `global.css` with the existing panel colors.
- [ ] **Step 4: Run** `pnpm vitest run src`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): build and raise infrastructure from the province panel`.

### Task 6: The wiki's building table from the data

**Files:**
- Create: `src/ui/wiki/BuildingsTable.tsx`
- Modify: `src/wiki/placeholders.ts`, `src/wiki/placeholders.test.ts`, `src/wiki/text.ts`,
  `src/wiki/text.test.ts`, `src/ui/wiki/ArticleView.tsx`, `src/ui/wiki/ArticleView.test.tsx`,
  `src/data/content/load-content.ts` (needed keys), `src/ui/text-keys.ts`,
  `content/base/localization/en/map.yaml`, `ui.yaml`, `content/base/wiki/en/buildings.md`, `gold-and-tax.md`

**Interfaces:**
- Produces:
  ```ts
  // placeholders.ts — 'buildings' joins TABLES
  export interface BuildingRow { id: string; name: string; effect: string; where: string; gold: number; goods: number; days: number; upkeep: number }
  /** Every building in rules order, then raising infrastructure (id "infrastructure", gold and goods per level). */
  export function buildingRows(data: Pick<PlaceholderData, 'rules' | 'text'>): BuildingRow[]
  ```
- Data keys `building.<id>.effect` and `building.<id>.where` (English from the current hand-written table
  in `buildings.md`), required by the loader like `building.<id>.name`.
- UI keys `ui.wiki.buildings.{building,effect,where,gold,goods,days,upkeep}` (headings),
  `ui.wiki.buildings.infrastructure` "Raise infrastructure", `.infrastructureEffect` "One more building
  slot", `.infrastructureWhere` "Up to level {max}", `.perLevel` "{value} × new level". Upkeep 0 shows empty.

- [ ] **Step 1: Write the failing tests.** `placeholders.test.ts`: `{table:buildings}` has no problem;
  `buildingRows(base content)` lists the eight buildings then infrastructure, and the mine row is
  `{ gold: 60, goods: 40, days: 150, upkeep: 0 }`, the tax office's upkeep 0.5. `ArticleView.test.tsx`
  "the buildings table shows each building's costs from the data". `text.test.ts`: the article's search text
  includes "Artisan guild". Loader test: a missing `building.farm.effect` is reported.
- [ ] **Step 2: Run** `pnpm vitest run src/wiki src/ui/wiki src/data`. Expected: FAIL.
- [ ] **Step 3: Implement**, following `CountriesTable` and the terrains search text. Rewrite `buildings.md`:
  replace the hand table with `{table:buildings}`; add sections "Building" (the Build list, paying at
  once, one construction at a time, speed 1 + goods a day / 10, why a row is greyed), "Raising
  infrastructure" and "Upkeep"; drop "Coming next". In `gold-and-tax.md`, add upkeep and construction as
  what gold is spent on.
- [ ] **Step 4: Run** `pnpm vitest run src`. Expected: PASS, including the base-pack test (links and
  placeholders).
- [ ] **Step 5: Commit** `feat(wiki): the building table comes from the data`.

### Task 7: End to end: build a farm

**Files:**
- Create: `tests/e2e/buildings.spec.ts`

- [ ] **Step 1: Write the test** "building a farm in the capital pays for it, finishes, and raises its
  food": `selectCapital`; read `produces-food`'s text and the top bar's gold; click `build-button-farm`
  while paused; gold drops by 50 at once and `construction` shows; press `5` and `Space`; within 20 s the
  construction is gone, the Buildings list contains "Farm" and `produces-food`'s first number is higher.
  Also "a farm on the capital is offered; a royal palace there is not" (`build-royal_palace` contains
  "Already built here").
- [ ] **Step 2: Run** `pnpm build:e2e && pnpm test:e2e tests/e2e/buildings.spec.ts`. Expected: PASS (the
  UI exists from Task 5; if it fails, the fault is in the app, not the test).
- [ ] **Step 3: Commit** `test(e2e): building a farm in the capital`.

### Task 8: Design docs

**Files:**
- Modify: `docs/design/05-buildings.md`, `docs/design/04-resources-economy.md`,
  `docs/design/17-ui-controls.md`, `docs/design/roadmap.md`

- [ ] **Step 1: Update** to match what was built: 05 — the eight buildings' costs and times, construction
  speed, one construction per province, infrastructure cost and slots, tax office upkeep (no longer
  Proposed; the other nine buildings stay Proposed); 04 — upkeep and construction as gold and goods
  expenses; 17 — the Build list and Raise button, greyed with reasons; roadmap — Phase 5 built.
- [ ] **Step 2: Run** `pnpm format:check`. Expected: PASS.
- [ ] **Step 3: Commit** `docs: building as built in Phase 5b`.

---

## Final check

Run the whole `check` job locally: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
&& pnpm build:e2e && pnpm test:e2e`. Expected: all pass.
