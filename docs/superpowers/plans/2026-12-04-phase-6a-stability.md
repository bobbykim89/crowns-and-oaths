# Phase 6a: Stability and Revolts — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every country has a stability that walks toward a target set by its tax level, luxuries and
treasury, is pushed by food shortages and harvests, and feeds back into tax, production and corruption;
provinces below 30 local stability may revolt and leave their owner's economy until they recover; the player
sets the tax level from the Government panel, builds patrol offices, and sees it all in the top bar, the
province panel and the Stability map mode.

**Architecture:** A new data file (`common/government.json`) becomes `GameRules.government`. The state gains
national stability, the tax level and a monthly stability record per country, and local stability, last
month's food shortfall and a revolt flag per province. A new `src/sim/stability.ts` holds the target, the
monthly close, local stability and revolts; `provinceOutput` applies the tax level, the luxuries bonus and
stability's modifier; `runEconomyDay`, `closeMonth`, construction and commands skip provinces in revolt.
The UI reads it through new view functions, a Government panel and a map-mode color function. 6b
(advisors, manpower) is a separate plan.

**Tech Stack:** TypeScript, React, PixiJS, Vitest (+ jsdom, Testing Library), Zod (import `z` from
`src/data/zod.ts`), Playwright, pnpm.

**Spec:** [docs/superpowers/specs/2026-12-04-phase-6-government-design.md](../specs/2026-12-04-phase-6-government-design.md)
(the 6a goals, "Rules" except Advisors and Manpower, "UI", "Data"). Read it before Task 1.

## Global Constraints

- **Branch:** `phase-6/stability`, from `master`. Commit per task; never push without asking the developer.
- **Whole numbers:** every game quantity is a whole number of millionths (`Fixed`). Stability is stored in
  points as `Fixed` (50 is `fixed(50)`), clamped to 0-100. Ratios use the same scale (0.4% is
  `percent(0.4)`).
- **Every stock's ledger lines add up to its change**, with provinces in revolt left out of the economy.
- **No `Math.random`** in `src/sim/`; revolts roll with `nextFloat` from `src/sim/dice.ts`, countries in
  rules order and provinces in map order. **`src/sim/` imports nothing from render, ui, input, app or data.**
- **Tuning values live in data**; tests use `src/sim/test-rules.ts`.
- **Visible text goes through localization keys** (`UI_TEXT` / `allCodeKeys`, or data keys the loader
  checks).
- **A refused command always says why**, and a refusal never changes the state.
- **The state stays plain data.** **Other countries stay at Moderate tax** and never build.
- **A change is ready** when `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`,
  `pnpm build:e2e` and `pnpm test:e2e` all pass.

## Decisions this plan makes (for the developer to check)

- **Stability multiplies whole totals**, flat amounts included (the spec's "production x (1 + modifier)"),
  as the last step of each: farming, minerals, goods, luxuries and each workshop's recipe. Farming's tooltip
  gains a "Stability" step so its lines still add up.
- **Tax** = Phase 5's daily tax with (1 + building bonus + luxuries bonus), then x (1 + tax level), then
  x (1 + stability modifier), each step rounded in that order.
- **On the 1st:** close the month (record, population, each province's food shortfall), then on 1 January
  roll the harvests, then close stability (movement, food push, harvest push on 1 January, local stability),
  then revolts (recovery and new rolls, in province order).
- **The stability tooltip:** its rows are last month's change (moved toward the target, food shortage,
  harvest), adding up to the change; its notes give the target and each cause.
- **Map colors:** local stability from red `#c0392b` (0) through yellow `#e6c229` (50) to green `#3c9a4a`
  (100); in revolt `#5a0f12`; unowned land grey.
- **A Government topic** joins the wiki for the new articles.

## Review Focus

1. **Ledger with a revolt:** a province in revolt mid-month must drop out of tax, food, upkeep and
   population at once, and every stock's lines still add up. (Task 4 test "over a year with a revolt, every
   month's lines add up".)
2. **Switching tax level mid-month:** the target counts each level by its days. (Task 2 test "a tax level
   held 10 days of 31 counts for 10/31".)
3. **The 1st's order:** the harvest push uses the harvest just rolled, and revolts roll on the stability
   the month just closed. (Task 2 test "on 1 January the push uses the harvest just rolled"; Task 4 test
   "revolts roll on the stability the month just closed".)
4. **People and a revolting province:** it neither grows nor sends nor receives movers. (Task 4 test "a
   province in revolt keeps its people, and nobody moves into it".)
5. **Clamping:** pushes past 0 or 100 stop there; the target too. (Task 2 test "stability and its target
   stay within 0-100".)

---

## File structure

| File | Responsibility |
|---|---|
| `src/sim/government-rules.ts` (new) | `GovernmentRules`, `TaxLevel` |
| `src/sim/stability.ts` (new) | Modifier, target, monthly close, local stability, revolt risk and rolls |
| `src/sim/economy-state.ts`, `economy-rules.ts`, `game.ts` | New state fields, `localStability` effect, `advanceDay` order |
| `src/sim/province-output.ts`, `economy-day.ts`, `month.ts`, `construction.ts`, `commands.ts` | Effects; revolts left out; `setTaxLevel` |
| `src/data/content/schemas.ts`, `economy-content.ts`, `load-content.ts`, `test-pack.ts` | `government.json`; patrol office effect; `taxLevel.<id>.name` keys |
| `content/base/common/government.json` (new), `buildings.json`, `localization/en/*.yaml`, `wiki/` | Data, text, articles |
| `src/ui/stability-view.ts` (new) | Top bar, Government panel and province stability views; map shades |
| `src/ui/GovernmentPanel.tsx` (new), `TopBar.tsx`, `ProvincePanel.tsx`, `App.tsx`, `SidePanel.tsx`, `ui-state.ts`, `action-info.ts`, `text-keys.ts`, `global.css` | Drawing and wiring |
| `src/render/map-modes.ts`, `map-renderer.ts`, `src/ui/MapView.tsx` | The Stability map mode |
| `tests/e2e/stability.spec.ts` (new) | End to end |

---

### Task 1: Government rules, data and the patrol office

**Files:**
- Create: `src/sim/government-rules.ts`, `content/base/common/government.json`
- Modify: `src/sim/game.ts` (`GameRules.government`), `src/sim/economy-rules.ts` (`BuildingEffects.localStability`),
  `src/sim/test-rules.ts`, `src/sim/index.ts`, `src/data/content/schemas.ts`, `economy-content.ts`,
  `load-content.ts`, `test-pack.ts`, `load-content.test.ts`, `base-pack.test.ts`,
  `content/base/common/buildings.json`, `content/base/localization/en/map.yaml`

**Interfaces:**
- Produces:
  ```ts
  export interface TaxLevel { id: string; tax: Fixed /* ratio: +40% is 400_000 */; stability: Fixed /* points */ }
  export interface GovernmentRules {
    /** Lowest to highest. */
    taxLevels: readonly TaxLevel[]
    startTaxLevel: string
    stability: {
      base: Fixed; movePerMonth: Fixed; luxuries: Fixed; negativeTreasury: Fixed; foodShortage: Fixed
      /** Harvest ID → points on 1 January; absent means 0. */
      harvests: Readonly<Record<string, Fixed>>
      /** Tax, production and corruption change per point away from base (0.4% is 4_000). */
      effectPerPoint: Fixed
    }
    local: { foodShortfall: Fixed }
    revolt: { threshold: Fixed; riskPerPoint: Fixed /* 0.5% is 5_000 */ }
    /** Tax bonus at full luxury demand met. */
    luxuriesTax: Fixed
  }
  // BuildingEffects gains localStability: Fixed (points)
  ```
- `government.json` (spec values):
  ```json
  {
    "taxLevels": [
      { "id": "very_low", "taxPercent": -40, "stability": 20 },
      { "id": "low", "taxPercent": -20, "stability": 10 },
      { "id": "moderate", "taxPercent": 0, "stability": 0 },
      { "id": "high", "taxPercent": 20, "stability": -10 },
      { "id": "very_high", "taxPercent": 40, "stability": -20 }
    ],
    "startTaxLevel": "moderate",
    "stability": { "base": 50, "movePerMonth": 2, "luxuries": 10, "negativeTreasury": -10,
      "foodShortage": -20, "harvests": { "bountiful": 5, "poor": -5 }, "effectPercentPerPoint": 0.4 },
    "localStability": { "foodShortfall": -20 },
    "revolt": { "threshold": 30, "riskPercentPerPoint": 0.5 },
    "luxuries": { "taxPercent": 10 }
  }
  ```
- Patrol office in `buildings.json`: `{ "id": "patrol_office", "effects": { "localStability": 20 }, "cost":
  { "gold": 80, "goods": 40, "days": 180 }, "upkeepGoldPerMonth": 0.5 }`; English name "Patrol office",
  effect "Local stability +20", where "Anywhere". The test rules gain the same building and the same
  government values.
- Loader checks (errors name `common/government.json` and the field): `startTaxLevel` names a level whose
  tax and stability are both 0 (the spec's "Moderate at 0"); tax level IDs are unique; `stability.harvests` keys are harvest IDs from `economy.json`; base and threshold
  within 0-100. English must have `taxLevel.<id>.name` for every level.

- [ ] **Step 1: Write the failing tests** in `load-content.test.ts`: "the government loads into the rules as
  millionths" (`rules.government.taxLevels[4]` is `{ id: 'very_high', tax: 400_000, stability: -20_000_000 }`,
  `effectPerPoint` 4_000, `revolt` `{ threshold: 30_000_000, riskPerPoint: 5_000 }`, `harvests.bountiful`
  5_000_000, `luxuriesTax` 100_000); "a start tax level that isn't a level is a problem"; "a harvest the
  economy doesn't have is a problem"; "a start tax level that changes tax or stability is a problem"; "tax
  level names must exist in English". In `base-pack.test.ts`: "the
  patrol office can be built anywhere and adds 20 local stability".
- [ ] **Step 2: Run** `pnpm vitest run src/data`. Expected: FAIL.
- [ ] **Step 3: Implement** the schema, `toGovernmentRules(file)`, the checks, `GameRules.government`, the
  effect kind and the data. Add `ECONOMY_FILES.government`. Add tax level names to English
  (`taxLevel.very_low.name: Very low`, …, `Very high`) in `map.yaml`, and to the test pack.
- [ ] **Step 4: Run** `pnpm vitest run src` and `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(data): government rules and the patrol office`.

### Task 2: Stability: the target, the monthly close and local stability

**Files:**
- Create: `src/sim/stability.ts`, `src/sim/stability.test.ts`
- Modify: `src/sim/economy-state.ts`, `src/sim/economy-day.ts`, `src/sim/month.ts`, `src/sim/game.ts`,
  `src/sim/test-rules.ts` (`setStability`, `setTaxLevel` helpers), `src/sim/index.ts`

**Interfaces:**
- Consumes: `GameRules.government`, `BuildingEffects.localStability` (Task 1).
- Produces:
  ```ts
  // economy-state.ts
  export interface StabilityRecord {
    before: Fixed; target: Fixed
    causes: { taxLevel: Fixed; luxuries: Fixed; treasury: Fixed }
    moved: Fixed; food: Fixed; harvest: Fixed
  }
  // CountryState gains: stability: Fixed; taxLevel: string; lastStability: StabilityRecord | null
  // ProvinceState gains: stability: Fixed (local; 0 on unowned land); shortfall: Fixed (last month's own
  //   food shortfall as a share of what it ate, 0..ONE); revolt: boolean
  // Ledger gains: taxStability: Fixed (the day's tax-level stability effect, summed); days: number
  // stability.ts
  export function stabilityModifier(rules: GameRules, stability: Fixed): Fixed // (s − base) × effectPerPoint
  /** Last month's share of luxury demand met, 0..ONE; 0 with no record or no demand. */
  export function luxuriesShare(ledger: Ledger | null): Fixed
  /** The target and its causes for `country`, from last month's record (null: today's tax level, no luxuries). */
  export function stabilityTarget(state: GameState, rules: GameRules, country: string, ledger: Ledger | null):
    { target: Fixed; causes: StabilityRecord['causes'] }
  /** National + the province's local causes, clamped 0-100. */
  export function localStability(state: GameState, rules: GameRules, key: string): Fixed
  /** The monthly close: movement, the food push, on `newYear` the harvest push, then every local stability. */
  export function closeStability(state: GameState, rules: GameRules, newYear: boolean): GameState
  ```
- `newGame`: every country's stability is its target (`stabilityTarget(…, null)`), `taxLevel` is
  `startTaxLevel`, `lastStability` null; every owned province's local stability is computed; `shortfall` 0;
  `revolt` false.
- `runEconomyDay` adds the country's current tax level's `stability` to `month.taxStability` and 1 to
  `month.days`. The tax cause is `roundDiv(ledger.taxStability, ledger.days)`.
- **Food push** = `foodShortage x foodUnmetShare(lastMonth)`. Move the share `closeMonth` already computes
  (`ratio(foodUnmet, -food.eaten + foodUnmet)`, 0 with no unmet food) into an exported
  `foodUnmetShare(ledger: Ledger): Fixed` in `economy-state.ts`, used by both.
- **Own shortfall** (set by `closeMonth` before it resets `foodMade`/`foodEaten`) =
  `ratio(max(0, foodEaten - foodMade), foodEaten)`, 0 when it ate nothing.
- **Luxuries share** = `min(ONE, ratio(luxuriesMade, luxuriesWanted))`, 0 when nothing was wanted.
- `advanceDay` on the 1st: `closeMonth` → (1 January) `rollHarvests` → `closeStability(…, newYear)` →
  revolts (Task 4 adds them).

- [ ] **Step 1: Write the failing tests** in `stability.test.ts` (north owns a, b, e; south owns c; d is
  unowned):
  ```ts
  test('every country starts at its target, 50, and so does local stability', () => {
    const g = newGame(testRules(), 1)
    expect(g.countries.north!.stability).toBe(fixed(50))
    expect(g.countries.north!.taxLevel).toBe('moderate')
    expect(g.provinces.b!.stability).toBe(fixed(50))
    expect(g.provinces.d!.stability).toBe(0)
  })
  test('stability walks up to 2 a month toward its target', () => {
    const g = runDays(setTaxLevel(normal(newGame(testRules(), 1)), 'north', 'very_high'), 31)
    expect(g.countries.north!.lastStability).toMatchObject({ target: fixed(30), moved: -fixed(2) })
    expect(g.countries.north!.stability).toBe(fixed(48))
    expect(runDays(g, 28).countries.north!.stability).toBe(fixed(46))
  })
  test('it stops at the target', () => {
    const g = setStability(setTaxLevel(normal(newGame(testRules(), 1)), 'north', 'very_high'), 'north', fixed(31))
    expect(runDays(g, 31).countries.north!.stability).toBe(fixed(30))
  })
  test('a tax level held 10 days of 31 counts for 10/31', () => {
    const g = setTaxLevel(runDays(normal(newGame(testRules(), 1)), 21), 'north', 'very_high')
    expect(runDays(g, 10).countries.north!.lastStability!.causes.taxLevel).toBe(roundDiv(-fixed(20) * 10, 31))
  })
  test('a month with no food pushes stability down by 20', () => {
    const g = setStock(normal(newGame(testRules(), 1)), 'south', 'food', 0) // c is desert: farms nothing
    const south = runDays(g, 31).countries.south!
    expect(south.lastStability).toMatchObject({ target: fixed(50), moved: 0, food: -fixed(20) })
    expect(south.stability).toBe(fixed(30))
  })
  test('on 1 January the new harvest pushes stability', () => {
    const g = withHarvest(normal(newGame(testRules(), 1)), 'north', 'bountiful')
    expect(closeStability(g, testRules(), true).countries.north!.lastStability!.harvest).toBe(fixed(5))
    expect(closeStability(g, testRules(), false).countries.north!.lastStability!.harvest).toBe(0)
  })
  test('on 1 January the push uses the harvest just rolled', () => {
    // From 31 December, one day: the record's harvest push matches the harvest the new year rolled.
    const dec31 = runDays(normal(newGame(testRules(), 7)), 364)
    const jan1 = runDays(dec31, 1)
    const push = testRules().government.stability.harvests[jan1.countries.north!.harvest] ?? 0
    expect(jan1.countries.north!.lastStability!.harvest).toBe(push)
  })
  test('stability and its target stay within 0-100', () => {
    let g = setTaxLevel(setStability(setStock(normal(newGame(testRules(), 1)), 'south', 'food', 0), 'south', fixed(5)), 'south', 'very_high')
    g = runDays(g, 31)
    expect(g.countries.south!.stability).toBe(0)
    // 99 moves to 97 toward 50, then a bountiful harvest's +5 stops at 100.
    const high = withHarvest(setStability(normal(newGame(testRules(), 1)), 'north', fixed(99)), 'north', 'bountiful')
    expect(closeStability(high, testRules(), true).countries.north!.stability).toBe(fixed(100))
    const generous = withRules((r) => { r.government = { ...r.government, stability: { ...r.government.stability, base: fixed(95) } } })
    const low = setTaxLevel(newGame(generous, 1), 'north', 'very_low')
    expect(stabilityTarget(low, generous, 'north', null).target).toBe(fixed(100)) // 95 + 20
  })
  test("local stability adds the patrol office and the province's own food shortfall", () => {
    const g = runDays(normal(newGame(testRules(), 1)), 31)
    const e = g.provinces.e! // a cold shore: farms less than it eats
    expect(e.shortfall).toBeGreaterThan(0)
    expect(e.stability).toBe(g.countries.north!.stability - mul(fixed(20), e.shortfall))
    const guarded = runDays(withBuildings(normal(newGame(testRules(), 1)), 'e', ['patrol_office']), 31)
    expect(guarded.provinces.e!.stability).toBe(e.stability + fixed(20))
  })
  test('the luxuries share and a negative treasury move the target', () => {
    const guild = runDays(withBuildings(normal(newGame(testRules(), 1)), 'a', ['royal_palace', 'artisan_guild']), 31)
    const share = luxuriesShare(guild.countries.north!.lastMonth)
    expect(share).toBeGreaterThan(0)
    expect(guild.countries.north!.lastStability!.causes.luxuries).toBe(mul(fixed(10), share))
    expect(luxuriesShare({ ...emptyLedger(), luxuriesMade: fixed(3), luxuriesWanted: fixed(4) })).toBe(750_000)
    expect(luxuriesShare({ ...emptyLedger(), luxuriesMade: fixed(5), luxuriesWanted: fixed(4) })).toBe(ONE)
    expect(luxuriesShare({ ...emptyLedger(), luxuriesMade: fixed(5), luxuriesWanted: 0 })).toBe(0)
    const broke = runDays(setStock(normal(newGame(testRules(), 1)), 'north', 'gold', -fixed(1000)), 31)
    expect(broke.countries.north!.lastStability!.causes.treasury).toBe(-fixed(10))
  })
  ```
- [ ] **Step 2: Run** `pnpm vitest run src/sim/stability.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the Interfaces. Treasury cause reads gold at the close. `setStability(state,
  country, value)` and `setTaxLevel(state, country, level)` join `test-rules.ts`.
- [ ] **Step 4: Run** `pnpm vitest run src/sim` and `pnpm typecheck`. Expected: PASS (5a/5b tests unchanged:
  at 50 the modifier is 0 and nothing else reads stability yet).
- [ ] **Step 5: Commit** `feat(sim): stability walks toward its target each month`.

### Task 3: Stability's effects, the tax level and luxuries on the economy

**Files:**
- Modify: `src/sim/province-output.ts`, `src/sim/province-output.test.ts`, `src/sim/economy-day.ts`,
  `src/sim/economy-day.test.ts`, `src/ui/economy-view.ts` (farming's Stability row),
  `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`

**Interfaces:**
- Consumes: `stabilityModifier`, `luxuriesShare` (Task 2).
- Produces: `ProvinceOutput.farmingParts.stability: Fixed`; `ProvinceOutput.workshop` already scaled;
  `UI_TEXT.provinceFarmStability = 'ui.province.farmStability'` ("Stability").
- Order (spec): tax = `mul(mul(mul(roundDiv(monthlyTax, 30), ONE + buildingBonus + mul(luxuriesTax,
  share)), ONE + level.tax), ONE + mod)`; corruption rate gains `x (ONE - mod)` before the clamp; farming =
  `mul(afterHarvest + flat, ONE + mod)` with `farmingParts.stability` the difference; minerals, goods,
  luxuries and each workshop's three amounts `x (ONE + mod)` last. National stability and today's tax
  level are the owner's; unowned land uses base stability and the start tax level.

- [ ] **Step 1: Write the failing tests** in `province-output.test.ts`:
  - "tax follows the tax level": at 50, `very_high` tax for b is `mul(moderate tax, fixed(1.4))`, `very_low`
    is `mul(moderate tax, fixed(0.6))`.
  - "stability 100 adds 20% to tax and production, and cuts corruption by a fifth": with
    `setStability(…, 'north', fixed(100))`, b's tax is `mul(tax at 50, fixed(1.2))`, its minerals
    `mul(minerals at 50, fixed(1.2))`, goods likewise, and `corruptionRate` is `mul(rate at 50, fixed(0.8))`.
  - "stability 0 takes 20% off": the same at 0 with `fixed(0.8)` and corruption `x 1.2`.
  - "farming's steps still add up with stability": at 80, the five parts plus `stability` equal `farming`.
  - "a workshop's whole recipe scales with stability": at 100, b with a workshop needs `fixed(6)` minerals and
    makes `fixed(6)` goods and equipment.
  - "luxuries met last month add up to 10% tax": after a month with a guild in a (100% met), a's tax bonus
    includes +10%: tax equals `mul(roundDiv(monthly, 30), ONE + percent(20) + percent(10))` at 50.
  In `economy-day.test.ts`: "the 5a ledger still adds up at stability 80 and very high tax" (the year-long
  add-up test, run with those settings).
- [ ] **Step 2: Run** `pnpm vitest run src/sim`. Expected: FAIL.
- [ ] **Step 3: Implement** in `provinceOutput`; add the farming row to the province view.
- [ ] **Step 4: Run** `pnpm vitest run src`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sim): stability and the tax level change tax, production and corruption`.

### Task 4: Revolts

**Files:**
- Modify: `src/sim/stability.ts`, `src/sim/stability.test.ts`, `src/sim/economy-day.ts`,
  `src/sim/economy-state.ts` (`foodDemand`), `src/sim/month.ts`, `src/sim/construction.ts`,
  `src/sim/commands.ts`, `src/sim/commands.test.ts`, `src/sim/game.ts`, `src/sim/test-rules.ts`
  (`setRevolt` helper)

**Interfaces:**
- Produces:
  ```ts
  /** The chance a month, 0..ONE: (threshold − local) × riskPerPoint below the threshold, else 0. */
  export function revoltRisk(rules: GameRules, local: Fixed): Fixed
  /** Recovery (local ≥ threshold) and new revolts (a roll below the risk), owned provinces in map order. */
  export function rollRevolts(state: GameState, rules: GameRules): GameState
  ```
- A province in revolt: `runEconomyDay` skips it (no tax, output, upkeep, food made or eaten);
  `foodDemand` leaves it out; `closeMonth` leaves its population, `lastChange` and `shortfall` as they were
  and gives it no share of movers; `advanceConstruction` leaves its construction as it is; `commandRefusal`
  refuses build and raise there with `ui.build.inRevolt` (checked right after `notYours`).
- Rolls only for provinces below the threshold, so the dice sequence is unchanged while nothing is below
  it.

- [ ] **Step 1: Write the failing tests** in `stability.test.ts`:
  - "the risk is (30 − local) × 0.5% a month": `revoltRisk(rules, fixed(10))` is `percent(10)`,
    `revoltRisk(rules, fixed(30))` is 0, `revoltRisk(rules, 0)` is `percent(15)`.
  - "about one in ten provinces at 10 revolt in a month": over seeds 1-1000, `rollRevolts` on a state with
    b's local stability `fixed(10)` revolts b between 70 and 130 times.
  - "a province at 30 or above never revolts and draws no dice": dice unchanged after `rollRevolts`.
  - "revolts roll on the stability the month just closed": south with food 0 from 1 January (c at local 50,
    no risk, during January); over seeds 1-200, c is in revolt on 1 February in at least one game (the
    close took national to 30 and c, all short of food, to 10).
  - "a province in revolt pays, makes and eats nothing, and costs no upkeep": b in revolt with a tax office;
    a day's `month.gold.tax` equals a's + e's tax, `month.gold.upkeep` is 0, `b.foodMade`/`foodEaten` 0.
  - "a province in revolt keeps its people, and nobody moves into it": after a month, b's population and
    `lastChange` unchanged, and movers from e (short of food) go only to a.
  - "it recovers on the first 1st its local stability is 30 or above, keeping its shortfall": b in revolt,
    shortfall 0, national 50 → revolt false after the next close; with `shortfall` ONE and national 40
    (local 20) it stays in revolt.
  - "over a year with a revolt, every month's lines add up" (b in revolt from day 10).
  In `commands.test.ts`: "nothing can be built or raised in a province in revolt"; in `construction.test.ts`:
  "a construction pauses while its province is in revolt".
- [ ] **Step 2: Run** `pnpm vitest run src/sim`. Expected: FAIL.
- [ ] **Step 3: Implement**; `advanceDay` calls `rollRevolts` last on the 1st. English for
  `ui.build.inRevolt`: "In revolt".
- [ ] **Step 4: Run** `pnpm vitest run src`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sim): provinces below 30 stability may revolt`.

### Task 5: The tax-level command

**Files:**
- Modify: `src/sim/commands.ts`, `src/sim/commands.test.ts`, `src/ui/economy-view.ts` (`commandCost`'s
  narrower type), `content/base/localization/en/ui.yaml`

**Interfaces:**
- Produces:
  ```ts
  export type BuildCommand =
    | { type: 'build'; province: string; building: string }
    | { type: 'raiseInfrastructure'; province: string }
  export type Command = BuildCommand | { type: 'setTaxLevel'; level: string }
  // commandCost(state, rules, command: BuildCommand)
  ```
  Refusals: `ui.tax.unknown` ("No such tax level") for a level not in the rules; a country not in the state
  is `ui.build.notYours`. Setting the current level is accepted and changes nothing.

- [ ] **Step 1: Write the failing tests:** "setting the tax level applies at once and tax follows the next
  day" (`applyCommand(…, { type: 'setTaxLevel', level: 'high' })` → `taxLevel` 'high'; one day later
  `month.gold.tax` equals `mul(moderate day's tax, fixed(1.2))` summed over provinces, per province);
  "an unknown tax level is refused".
- [ ] **Step 2: Run** `pnpm vitest run src/sim/commands.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm vitest run src` and `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sim): the tax level is a command`.

### Task 6: Stability views

**Files:**
- Create: `src/ui/stability-view.ts`, `src/ui/stability-view.test.ts`
- Modify: `src/ui/economy-view.ts` (province view), `src/ui/economy-view.test.ts`, `src/ui/text-keys.ts`,
  `content/base/localization/en/ui.yaml`

**Interfaces:**
- Produces:
  ```ts
  export interface StabilityView {
    /** "Stability 46 −2" (last month's change) or "Stability 50" before a month ends. */
    text: string; change: string | null; direction: 'up' | 'down' | 'none'; breakdown: Breakdown
  }
  export function stabilityView(game: GameState, rules: GameRules, country: string, text: Text): StabilityView
  export interface GovernmentView {
    stability: StabilityView
    /** Lowest to highest; `pressed` on the current one; tooltip "High: tax +20%, stability target −10". */
    taxLevels: { id: string; name: string; pressed: boolean; tooltip: string }[]
    /** The current level's tooltip text, shown under the buttons. */
    taxNote: string
    /** The country's provinces in revolt, in map order. */
    revolts: { key: string; name: string }[]
  }
  export function governmentView(game: GameState, rules: GameRules, country: string, text: Text): GovernmentView
  // ProvinceEconomyView gains:
  //   stability: { text: string; breakdown: Breakdown; risk: string } | null   (null on unowned land)
  //   revolt: string | null   ("In revolt: pays and makes nothing until stability reaches 30")
  //   and `produces` is empty while in revolt
  ```
- Stability breakdown: title `econLastMonth` ("Stability · −2 last month") or "Stability" before the first
  close; rows "Moved toward target", "Food shortage", "Harvest" (left out when 0), rounded to add up to
  the change (0 decimals); notes: "Heading to {target}", "Base {base}", "Tax level ({name}) {±n}",
  "Luxuries ({share}% met) {±n}", "Negative treasury {−n}" (only when not 0), then "No month has ended
  yet." before the first close; article `stability`. Province stability breakdown: title "Stability {n}",
  rows "National" and each local cause (Patrol office, Own food shortfall), article `stability`; `risk`:
  "Revolt risk: none" or "Revolt risk: {n}% a month" (1 decimal); article `revolts` in the revolt note.
- `econShortageLater` becomes "Running short lowers stability." Province names come from
  `province.<key>.name`.

- [ ] **Step 1: Write the failing tests** in `stability-view.test.ts`: "before a month ends, stability shows
  50 and its target"; "after a month at very high tax, it shows 48 −2 and why" (text `Stability 48 -2`,
  rows `[{ label: 'Moved toward target', value: '-2' }]`, notes contain `Heading to 30` and `Tax level (Very
  high) -20`); "the rows add up to the change with a food shortage" (south, food 0); "the Government view
  presses the current tax level and lists revolts" (b in revolt → `revolts` `[{ key: 'b', name: … }]`).
  In `economy-view.test.ts`: "a province shows its local stability and revolt risk" (e after a month: risk
  "Revolt risk: none"; at national 20, e shows a risk with its percent); "a province in revolt produces
  nothing and says why"; "unowned land has no stability".
- [ ] **Step 2: Run** `pnpm vitest run src/ui`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm vitest run src`. Expected: PASS (text-keys test included).
- [ ] **Step 5: Commit** `feat(ui): stability views for the top bar, the panels and the province`.

### Task 7: The top bar, the Government panel and the province panel

**Files:**
- Create: `src/ui/GovernmentPanel.tsx`, `src/ui/GovernmentPanel.test.tsx`
- Modify: `src/ui/TopBar.tsx`, `TopBar.test.tsx`, `src/ui/ProvincePanel.tsx`, `ProvincePanel.test.tsx`,
  `src/ui/App.tsx`, `App.test.tsx`, `src/ui/global.css`

**Interfaces:**
- Consumes: `stabilityView`, `governmentView`, the province view's `stability` and `revolt` (Task 6);
  `Command` (Task 5).
- Produces: `TopBar` prop `stability: StabilityView` (drawn with a `Tooltip` like the stats,
  `data-testid="stat-stability"`; the faction meter stays a greyed placeholder);
  `GovernmentPanel({ view, onCommand, onSelectProvince, onClose })`: header "Government" with a close button
  that sends `panel.government`; the stability line with its tooltip; one `GameButton` per tax level
  (`testId="tax-<id>"`, `pressed`, tooltip) sending `{ type: 'setTaxLevel', level }`; the note; "In revolt ·
  {n}" and each province as a button that selects it (`testId="revolt-<key>"`). App opens it for
  `openPanel === 'government'` instead of `SidePanel`, selects via the map province ID of the key.
  ProvincePanel draws `stability` (with tooltip, `data-testid="province-stability"`), `risk`, and `revolt`
  (`data-testid="province-revolt"`).

- [ ] **Step 1: Write the failing tests:** `TopBar.test.tsx` "stability shows its value with a tooltip"
  (replace the greyed-stability assertion); `GovernmentPanel.test.tsx` "the tax buttons send the command
  and show the current level pressed", "a revolting province's button selects it"; `ProvincePanel.test.tsx`
  "the province shows its stability and revolt risk", "a province in revolt says so"; `App.test.tsx` "G opens
  the Government panel, and Very high tax applies while paused" (top bar's gold unchanged, `tax-very_high`
  `aria-pressed="true"`).
- [ ] **Step 2: Run** `pnpm vitest run src/ui`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm vitest run src`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): stability in the top bar and the Government panel`.

### Task 8: The Stability map mode

**Files:**
- Modify: `src/render/map-modes.ts`, `map-modes.test.ts`, `src/render/map-renderer.ts`, `src/ui/MapView.tsx`,
  `src/ui/App.tsx`, `src/ui/ui-state.ts`, `ui-state.test.ts`, `src/ui/action-info.ts`,
  `src/ui/BottomBar.tsx` (the mode's button), `src/ui/stability-view.ts`, `stability-view.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // map-modes.ts
  export type MapModeId = 'political' | 'terrain' | 'stability'
  export interface StabilityShade { local: number /* 0-100 */; revolt: boolean }
  /** Red (0) → yellow (50) → green (100), each channel interpolated; in revolt #5a0f12. */
  export function stabilityColor(shade: StabilityShade): number
  // provinceColor(province, mode, colors, shades?: ReadonlyMap<number, StabilityShade>): unowned land grey
  // MapRenderer gains setStability(shades: ReadonlyMap<number, StabilityShade>): re-tints only in stability mode
  // MapViewProps gains stability: ReadonlyMap<number, StabilityShade>
  // stability-view.ts
  /** Each owned land province's shade, by map province ID. */
  export function stabilityShades(game: GameState, map: GameMap): Map<number, StabilityShade>
  ```
- F6 (`mapMode.stability`) switches to it; `action-info` drops it from the "coming later" list. App
  memoizes the shades on a key of every province's local stability and revolt, so the renderer re-tints
  only when they change.

- [ ] **Step 1: Write the failing tests:** `map-modes.test.ts` "stability colors run red to yellow to green"
  (`stabilityColor({ local: 0, revolt: false })` is `0xc0392b`, 50 → `0xe6c229`, 100 → `0x3c9a4a`, any in
  revolt → `0x5a0f12`), "unowned land and sea keep their colors in stability mode"; `ui-state.test.ts` "F6
  switches to the stability map mode"; `stability-view.test.ts` "shades follow local stability and
  revolts".
- [ ] **Step 2: Run** `pnpm vitest run src/render src/ui`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm vitest run src` and `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(render): the Stability map mode`.

### Task 9: The wiki

**Files:**
- Create: `content/base/wiki/en/stability.md`, `tax-level.md`, `revolts.md`
- Modify: `content/base/wiki/topics.json` (a `government` topic after `economy`),
  `localization/en/wiki.yaml` (`wiki.topic.government: Government`), `gold-and-tax.md`, `food.md`,
  `luxuries.md`, `buildings.md`, `src/data/content/base-pack.test.ts`

- [ ] **Step 1: Write** the three articles (topic `government`): Stability (target, causes, movement,
  pushes, its effects, local stability, the map mode, the tooltip), Tax level (the five levels as a table of
  tax and stability, the Government panel, days averaged), Revolts (threshold, risk, what a revolt does,
  how it ends, patrol offices prevent, Phase 9 for armies). Update Gold and tax (tax level, stability,
  luxuries bonus), Food (shortage lowers stability; own shortfall lowers local stability), Luxuries (stability
  and tax bonus), Buildings (patrol office). Link with `wiki:` links; the base-pack test checks them.
- [ ] **Step 2: Add to `base-pack.test.ts`:** "the Government topic lists Stability, Tax level and
  Revolts"; "every country starts at 50 and no province starts in revolt". Run `pnpm vitest run src/data`.
  Expected: PASS.
- [ ] **Step 3: Commit** `docs(wiki): stability, tax level and revolts`.

### Task 10: End to end

**Files:**
- Create: `tests/e2e/stability.spec.ts`

- [ ] **Step 1: Write** "very high tax lowers stability over the months": press `g`, click `tax-very_high`,
  close the panel, press `5` and Space; when the date reaches April, `stat-stability`'s number is below 50
  (it falls 2 a month toward 30). "F6 colors the map by stability" (press F6; the map-mode button for
  stability is pressed). "the capital shows its stability and no revolt risk" (`selectCapital`;
  `province-stability` visible; text contains "Revolt risk: none").
- [ ] **Step 2: Run** `pnpm build:e2e && pnpm test:e2e tests/e2e/stability.spec.ts`. Expected: PASS.
- [ ] **Step 3: Commit** `test(e2e): stability and the tax level`.

### Task 11: Design docs

**Files:**
- Modify: `docs/design/06-government.md`, `04-resources-economy.md`, `05-buildings.md`, `17-ui-controls.md`,
  `roadmap.md`

- [ ] **Step 1: Update** to what 6a built: 06 — tax level, stability (target model, causes, movement,
  pushes, effects, local stability), revolts (B) as built, slaves moved to Phase 12; 04 — luxuries'
  stability and tax bonus; 05 — patrol office as built; 17 — stability in the top bar, the Government panel's
  stability and tax, the Stability map mode; roadmap — Phase 6a built, slaves under Phase 12.
- [ ] **Step 2: Run** `pnpm format:check`. Expected: PASS.
- [ ] **Step 3: Commit** `docs: stability and revolts as built in Phase 6a`.

---

## Final check

Run the whole `check` job locally: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
&& pnpm build:e2e && pnpm test:e2e`. Expected: all pass.
