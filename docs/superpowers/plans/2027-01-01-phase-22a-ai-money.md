# Phase 22, first PR: AI money by its aims — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each AI country splits its income between army, navy, building and trade by its stage and its situation, and no area can spend what another has saved.

**Architecture:**
- **`src/sim/ai-savings.ts`** (new) holds the four savings: a country's free income, its shares this month, what each area has saved, and what it may spend. The savings live in `CountryState.savings` and are updated once a month, at the start of the country's think.
- **The steps that spend** (`recruitMoves`, `shipMove`, `buildMove`, `routeMove`, and the daily `payableBy` for imports) ask `available` or `importRoom` instead of the old shares and reserves.
- **The shares are data:** `priorities` on each profile and stage in `content/base/common/ai.json`.

**Tech Stack:** TypeScript, Vitest, Zod (via `src/data/zod.ts`), fixed point (`ONE = 1e6`).

**Spec:** [docs/superpowers/specs/2027-01-01-phase-22-ai-priorities-design.md](../specs/2027-01-01-phase-22-ai-priorities-design.md), rules 1 to 4, 6, 7 and 9. Rules 5 and 8 and the difficulty stars are the second PR.

## Global Constraints

- **Branch:** `phase-22/ai-priorities`, from `master` at `cd2b950`.
- **Headless sim:** `src/sim` imports nothing from render, ui, input, app or data, and never calls `Math.random`.
- **Data:** numbers go in `common/ai.json`, checked by Zod (`z` from `src/data/zod.ts`). Keep `ai.json`'s layout.
- **TDD:** write each failing test first and watch it fail.
- **AI countries only.** Nothing the player may do, no price and no need changes.
- **Savings limits:** army 300, navy 300, building 400, trade 250.
- **Shifts:** war moves 50% of building's and of trade's share to the army; under 0.5 times the strongest rival's strength moves 33% of building's to the army; under 75% of the luxuries wanted moves 33% of building's to trade. Only one applies, in that order.
- **Targets over 40 AI-only worlds of 20 years:** small kingdoms' trade at least 0 a month in years 11 to 20, and at least 31 wars.
- **Soak checks:** only the two changes the developer approved on 2027-01-01 (minerals by routes: 10% on average, no minimum for a world; the Steppe's cataphracts: 8). Any other failing check or speed limit stops the work until the developer decides.
- **E2E** always runs on the virtual screen: `pnpm test:e2e:hidden`, after the unit tests, not beside them.
- **Ask the developer before pushing.**
- **Commits** end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Decided here

- **Spending is counted from the ledger,** not recorded at each command: at a think, each area is charged what the ledgers show since the last think. So gold that leaves between thinks (upkeep, repairs, imports) is counted too.
- **What belongs to no area** (advisors, decisions, colonies, making cores, event costs) keeps today's rules on the whole treasury. When it takes gold the areas had saved, all four shrink in proportion.
- **Before a country's first think** it has no savings, and every area may use the treasury. That is a new game's first month, or up to a month after loading an older save.
- **War readiness, commanders and admirals** keep their six months of reserve: war on the whole treasury, commanders on the army's savings, admirals on the whole treasury, as in the trial.
- **`goldMonths` goes.** Only Muberk's Repair used it.

## Review Focus

1. **A save made before this change, loaded in the middle of a month:** it loads, the next day runs, and the first think splits the treasury (Task 2).
2. **A country in debt, or with less gold than its savings add up to:** no area is offered gold that isn't there (Task 2).
3. **Spending on both sides of a month's end:** each gold piece is charged to its area once (Task 2).
4. **The player's routes,** and a game with the AI off: no import limit appears (Task 4).
5. **A country whose whole land revolts or is lost:** it stops paying for an army or advisors it can't afford, and rearms afterwards (Tasks 3 and 7).

---

### Task 1: Priorities as data

**Files:**
- Modify: `src/data/content/{ai-schemas,ai-content,test-pack}.ts`, `src/sim/{ai-rules,test-rules}.ts`, `content/base/common/ai.json`
- Test: `src/data/content/{ai-content,base-pack}.test.ts`, `src/sim/ai-rules.test.ts`

**Interfaces:**
- Produces, in `ai-rules.ts`:

```ts
export const AREAS = ['army', 'navy', 'building', 'trade'] as const
export type Area = (typeof AREAS)[number]
/** An amount for each area. */
export type ByArea = Readonly<Record<Area, Fixed>>
// AiProfile gains `priorities: ByArea` (fractions of ONE); AiStage gains `priorities?: ByArea`, which profileOf lays over it.
// AiRules gains:
savings: {
  limits: ByArea // gold
  war: Fixed // the part of building's and trade's shares that goes to the army
  threatRatio: Fixed
  threat: Fixed
  luxuriesBelow: Fixed
  unhappy: Fixed
}
```

- The old shares and budgets stay until the task that replaces each.

- [ ] **Step 1: Write the failing tests**
  - `ai-content.test.ts`: priorities load as fractions; `priorities` that don't add up to 100, on a profile or a stage, are a problem naming the path (`profiles.0.stages.1.priorities`: `adds up to 95, not 100`).
  - `ai-rules.test.ts`: `a stage's priorities replace its profile's`: with a stage that has them `profileOf` returns the stage's, and the profile's own for a stage without.
  - `base-pack.test.ts`, `what each aim puts first, by the Phase 22 spec`:

```ts
const shares = (p: ByArea) => AREAS.map((a) => p[a] / 10_000)
const table = Object.fromEntries(
  content().rules.ai.profiles.flatMap((p) =>
    p.stages.length === 0
      ? [[p.id, shares(p.priorities)]]
      : p.stages.map((s) => [`${p.id}.${s.id}`, shares(s.priorities ?? p.priorities)]),
  ),
)
expect(table).toEqual({
  'muberk.repair': [25, 5, 45, 25], 'muberk.expand': [50, 10, 20, 20],
  'seirone.dominate': [30, 5, 40, 25], 'seirone.reclaim': [50, 5, 20, 25], 'seirone.restored': [45, 10, 25, 20],
  'aidmir.hold': [35, 5, 40, 20], 'aidmir.pushOutward': [55, 5, 20, 20],
  'leon.guard': [30, 15, 35, 20], 'leon.strikeBack': [40, 20, 20, 20],
  'mercia.raider': [30, 20, 25, 25], 'mercia.opportunist': [40, 20, 20, 20],
  'federation.defensive': [30, 5, 40, 25], 'federation.assertive': [45, 5, 25, 25],
  'kush.temperament': [35, 5, 35, 25], 'kush.unifier': [50, 5, 25, 20],
  defensive: [35, 5, 35, 25], rebel_state: [35, 5, 35, 25],
})
expect(content().rules.ai.savings.limits).toEqual({
  army: fixed(300), navy: fixed(300), building: fixed(400), trade: fixed(250),
})
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/data/content/ai-content.test.ts src/data/content/base-pack.test.ts src/sim/ai-rules.test.ts`
Expected: FAIL: no `priorities`, no `savings`.

- [ ] **Step 3: Implement**
  - Schema: `priorities` is a strict object of the four areas in percent, required on a profile, optional on a stage. The sum check sits with the other profile checks in `ai-content.ts`.
  - `ai.json` gains `"savings": { "limits": { "army": 300, "navy": 300, "building": 400, "trade": 250 }, "warPercent": 50, "threatRatio": 0.5, "threatPercent": 33, "luxuriesBelowPercent": 75, "unhappyPercent": 33 }`.
  - Test rules and test pack: profiles get `priorities` 40 / 10 / 30 / 20 (so the army and navy figures in today's tests stay), and the same `savings`.

- [ ] **Step 4: Run them again, with `pnpm typecheck`.** Expected: PASS, and no type errors.
- [ ] **Step 5: Commit** `feat: each AI aim has its priorities, as data`

---

### Task 2: Four savings

**Files:**
- Create: `src/sim/ai-savings.ts`, `src/sim/ai-savings.test.ts`
- Modify: `src/sim/{economy-state,ai,ai-armies}.ts` (`otherBills` exported), `src/data/saves/save-file.ts`
- Test: `src/data/saves/save-file.test.ts`

**Interfaces:**
- Consumes: `Area`, `ByArea`, `AREAS`, `rules.ai.savings` (Task 1); `incomeOf`, `otherBills`, `peaceThreat` (`ai-armies.ts`).
- Produces:

```ts
// economy-state.ts: CountryState gains `savings: Savings | null`, null for the player and before its first think
export interface Savings {
  /** Each area's share of free income this month, set at the think. */
  shares: ByArea
  saved: ByArea
  /** What of this month's spending the last think already took off. */
  counted: ByArea
}
// ai-savings.ts
/** What `country`'s own routes paid last month for minerals, goods, coal and luxuries (≥ 0). */
export function importsLast(state: GameState, country: string): Fixed
/** Last month's income with `importsLast` added back, less the bills of no area; never below 0. */
export function freeIncome(state: GameState, country: string): Fixed
/** The stage's priorities, shifted by war, then threat, then unhappy people. */
export function sharesNow(state: GameState, rules: GameRules, country: string): ByArea
/** This month's shares: the savings', or the profile's own priorities before the first think. */
export function sharesOf(state: GameState, rules: GameRules, country: string): ByArea
/** `state` with `country`'s savings as its think starts: last month's share in, spending out, within the limits and the treasury. */
export function withSavings(state: GameState, rules: GameRules, country: string): GameState
/** What these areas may spend together: the treasury less what the other areas saved; never below 0. */
export function available(state: GameState, country: string, ...areas: readonly Area[]): Fixed
/** `fee`, just paid for a route that earns, taken from trade's savings as far as they go and the rest from building's. */
export function investFee(state: GameState, country: string, fee: Fixed): GameState
```

- [ ] **Step 1: Write the failing tests** in `ai-savings.test.ts`, with a helper `south(gold, tax, edit)` giving south that gold, that tax last month and no rival's army, and `saving(s, saved, counted?)` setting its savings:

```ts
test('free income adds last month’s imports back and takes off the bills of no area', () => {
  // Tax 100; imports cost 30 net of trade; upkeep 5, advisors 4, cargo ships 1; warships and regiments are areas' own.
  // 100 − 30 + 30 − 10.
  expect(freeIncome(billed, 'south')).toBe(fixed(90))
})
test('each area saves its share and pays for its own', () => {
  // 50 saved in each. Last month: regiments 10, construction 80, route fees 15.
  expect(saved(withSavings(s, rules, 'south'))).toEqual([80, 60, 0, 55])
})
test('spending on both sides of a month’s end is charged once', () => {
  // The think counts 6 paid for regiments this month; at the next, last month's total is 14.
  const first = withSavings(paid(s, { armies: 6 }), rules, 'south')
  expect(saved(first)[0]).toBe(50 + 40 - 10 - 6)
  expect(saved(withSavings(nextMonth(first, { armies: 14 }), rules, 'south'))[0]).toBe(74 + 40 - 8)
})
test('no area saves past its limit, and the rest is free for any area', () => {
  // Army at 290 of 300; the treasury holds 1,000.
  expect(saved(full)[0]).toBe(300)
  expect(available(full, 'south', 'army')).toBe(fixed(1000) - sum(others(full, 'army')))
})
test('with less gold than the savings add up to, all shrink in proportion; in debt none has any', () => {
  expect(saved(withSavings(setStock(even, 'south', 'gold', fixed(20)), rules, 'south'))).toEqual([…]) // each × 20 ÷ their sum
  const owing = withSavings(setStock(even, 'south', 'gold', -fixed(20)), rules, 'south')
  expect(saved(owing)).toEqual([0, 0, 0, 0])
  for (const area of AREAS) expect(available(owing, 'south', area)).toBe(0)
})
test('war moves half of building’s and trade’s shares to the army', () => {
  expect(percents(sharesNow(atWar, rules, 'south'))).toEqual([65, 10, 15, 10])
})
test('under half as strong as its strongest rival, a third of building’s share goes to the army', …) // 49.9, 10, 20.1, 20
test('with under 75% of the luxuries its people want, a third of building’s share goes to trade', …) // 40, 10, 20.1, 29.9; at 75% none; at war or threatened, theirs comes first
test('a fee for a route that earns takes trade’s savings first, then building’s, and is charged once', () => {
  // Trade 10, building 50, a fee of 25: 0 and 35. At the next think trade's share isn't charged building's 15.
})
test('the player never has savings', …) // a year of days with a player: null for the player, set for every AI country with land
```

  The `[…]` and `…` bodies follow the comment beside each; every figure is in it.
  - `save-file.test.ts`: `a save from before the AI's savings (Phase 22) loads, and its first think splits the treasury`: 40 days in, `savings` deleted from every country; it loads with `null`; after 31 more days every AI country with land has savings that add up to no more than its treasury at the think, and every gold is finite.

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/ai-savings.test.ts src/data/saves/save-file.test.ts`
Expected: FAIL: no module `./ai-savings`.

- [ ] **Step 3: Implement**
  - An area's spending, by ledger kind: army = `armies`, `commanders`, `recruiting`, `mercenaries`; navy = `navy`, `admirals`, `shipbuilding`, `repairs`; building = `construction`; trade = `routes`, plus `importsLast`.
  - At a think: saved + share × `freeIncome` − (last month's spending − `counted` + this month's so far), never below 0; then the limits; then the treasury. The first think, and one before a month has closed, splits the treasury by the shares, within the limits.
  - `investFee` adds what building paid to `counted.trade`, so the next think doesn't charge trade for it.
  - `think` calls `withSavings` right after `stageStep`, for AI countries.
  - `withFieldsAdded` fills `savings: null`.

- [ ] **Step 4: Run them again, then `pnpm test`.** Expected: PASS. Nothing spends by the savings yet.
- [ ] **Step 5: Commit** `feat: an AI country saves for its army, navy, buildings and trade`

---

### Task 3: The army and the navy spend their own

**Files:**
- Modify: `src/sim/{ai-armies,ai-navy,ai,ai-rules,test-rules}.ts`, `src/data/content/{ai-schemas,ai-content,test-pack}.ts`, `content/base/common/ai.json`
- Test: `src/sim/{ai-armies,ai-navy}.test.ts`

**Interfaces:**
- Consumes: `sharesOf`, `freeIncome`, `available` (Task 2).
- Produces: `armyBudget`, `navyBudget` and `isRich` keep their signatures. `armyShare`, `warArmyShare` and `navyShare` are gone, from the data too.

- [ ] **Step 1: Write the failing tests**
  - `the army's budget is its share of free income`: tax 100, imports of 30, shares 40: 40, where 40% of the income after imports was 28. Today's test on bills and debt keeps its figures.
  - `a country where no province earns has no army budget`: south's only province in revolt, tax 100 last month: 0. In debt with one regiment and a commander, its think sheds both. (Ipiron in seed 8 kept a regiment a month longer.)
  - `recruits are paid from the army's savings`: gold 1,000, army savings 25, others full so that nothing is free: one spear (20), not two; with army savings 15, none.
  - `a recruit needs its cost and a month of upkeep, not six`: a levy costs 10: recruited at 11 gold, not at 10.
  - `a country with full army savings recruits its best unit`: savings at 300: `isRich` and a knight; at 299: a spear.
  - `ai-navy.test.ts`: `a warship is paid from the navy's savings`: a carrack costs 60: ordered with 60 saved and nothing free, not with 59. The budget is the navy's share of free income.
- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/ai-armies.test.ts src/sim/ai-navy.test.ts`
Expected: FAIL on each new test.

- [ ] **Step 3: Implement**
  - `armyBudget`: 0 when every province is `outsideEconomy`; else the smaller of share × `freeIncome` and what income leaves after the other bills and debt, plus the drawdown, as now.
  - `isRich`: also true when the army's savings are at their limit. Its "usual army" is the army's share of `freeIncome`.
  - `recruitMoves` starts from `available(state, country, 'army')`; `shipMove` needs only `available(state, country, 'navy')` to cover the ship.
  - Update today's tests whose reserve this replaces, each with the new figure, not a looser check.
- [ ] **Step 4: Run them again, with `pnpm typecheck`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: the AI's army and navy spend their own savings`

---

### Task 4: Trade spends its own

**Files:**
- Modify: `src/sim/{ai-savings,trade-day,ai-trade,ai-route-value,ai,ai-rules,test-rules}.ts`, `src/data/content/{ai-schemas,ai-content,test-pack}.ts`, `content/base/common/ai.json`
- Test: `src/sim/{trade-day,ai-trade,ai-route-value}.test.ts`

**Interfaces:**
- Consumes: `available`, `importsLast`, `investFee`, `sharesOf` (Task 2).
- Produces:

```ts
// ai-savings.ts
/** The gold `country` may pay this month for minerals, goods, coal and luxuries: trade's share or its savings, whichever is more; its treasury before its first think. */
export function importRoom(state: GameState, rules: GameRules, country: string): Fixed
// ai-route-value.ts
/** Whether a route of `country`'s own sold some `good` abroad last month. */
export function sellsNow(state: GameState, country: string, good: TradeGood): boolean
```

- `importBudget` (the function), `importBudgetPercent` and `luxuryBudgetPercent` are gone. `payableBy` keeps its signature; `paid` counts all four goods.

- [ ] **Step 1: Write the failing tests**
  - `trade-day.test.ts`: `an AI's imports share trade's savings`: savings of 30 and two routes, ore and luxuries: after a month they have paid 30 together and both stop for `gold`; with a share of 40 and savings of 30 they pay 40. The same routes owned by the player, and with no savings, aren't limited. This replaces the three tests of the old budgets.
  - `ai-trade.test.ts`:
    - `a route that sells may use building's savings, one that buys may not`: a fee of 25, trade 10, building 50, nothing free: the sale opens and the purchase doesn't; with trade at 25 both may. A domestic route and a middleman route follow the sale.
    - `one more merchant, and closing a route, cost nothing`: both still happen with no savings.
    - `a think charges the fee to trade, then building`: after `think`, trade 0 and building 35.
    - `with its month's imports spent, a route buying is worth nothing` (`offerWorth` 0), but food and equipment in a crisis still open.
    - `the AI stops buying ore once nobody wants its equipment`: the last line changes: a buyer abroad keeps the ore coming only if south's own route sold equipment last month.
- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/trade-day.test.ts src/sim/ai-trade.test.ts src/sim/ai-route-value.test.ts`
Expected: FAIL on each new or changed test.

- [ ] **Step 3: Implement**
  - `tradeDay` keeps one running total an owner instead of two.
  - `routeMove` filters what it weighs by what may pay the opening: `available(…, 'trade')` for a route that buys, `available(…, 'trade', 'building')` for the rest.
  - `think` calls `investFee` with what `routeMove`'s commands cost, when one of them opened a route that sells, a middleman route or a domestic route.
  - `outputWorth` for equipment it doesn't want is 0 unless `sellsNow`.
- [ ] **Step 4: Run them again, with `pnpm typecheck`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: the AI's trade spends its own savings, and buys no ore for unused equipment`

---

### Task 5: Building spends its own

**Files:**
- Modify: `src/sim/ai-economy.ts`
- Test: `src/sim/ai-economy.test.ts`

**Interfaces:**
- Consumes: `available`, `importRoom`, `importsLast` (Tasks 2 and 4), `sellsNow` (Task 4).
- Produces: `buildMove` and `economyOutlook` keep their signatures. `EconomyOutlook` gains `equipmentIdle: boolean`.

- [ ] **Step 1: Write the failing tests**
  - `the best project is paid from building's savings`: with nothing free, started when the savings cover its cost and not a gold less, with no six months of expenses. This replaces `the AI builds nothing while its gold doesn't cover 6 months…`.
  - `while equipment is short, a workshop may use any savings`: building at 0, the treasury at the workshop's cost: built; a gold less: not. This replaces the test on the reserve.
  - `equipment it neither wants nor sells is worth nothing in a new workshop`: no equipped regiment and no route selling: value 0 for its equipment; with a route that sold some last month, its full value.
  - `ore from a new route counts only if trade can pay for a merchant's worth`: in `a country with no ore counts one merchant's load…`, import room one gold below `merchantGoldPerMonth` gives 0.
  - `no guild for export while luxuries lie unsold`: making 4 a day past its want: room 16 while it sells those 4, 0 while it sells none; what its own people lack still counts.
- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/ai-economy.test.ts`
Expected: FAIL on each new or changed test.

- [ ] **Step 3: Implement.** "Unsold" is more than half a unit a day made past the want and not sold last month. Ore's limit is `importRoom − importsLast`.
- [ ] **Step 4: Run them again, then `pnpm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: the AI builds from its own savings, and nothing nobody uses`

---

### Task 6: Repair ends when the country is rebuilt

**Files:**
- Modify: `src/sim/{ai-rules,ai-stages}.ts`, `src/data/content/{ai-schemas,ai-content}.ts`, `content/base/common/ai.json`
- Test: `src/sim/ai-stages.test.ts`, `src/data/content/{ai-content,base-pack}.test.ts`

**Interfaces:**
- Produces: `StageCondition` loses `goldMonths` and gains `{ kind: 'builtPerProvince'; atLeast: Fixed }` (in the data `atLeast: 2.5`).

- [ ] **Step 1: Write the failing tests**
  - `ai-stages.test.ts`, replacing the `goldMonths` test: `builtPerProvince: buildings and infrastructure levels, averaged over its land`: two provinces with 5 together hold at 2.5, with 4 they don't; a country with no land never meets it.
  - `base-pack.test.ts`: Muberk's Repair asks for `{ kind: 'builtPerProvince', atLeast: fixed(2.5) }`, still with stability 50, its balance of power and 24 months.
- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/ai-stages.test.ts src/data/content/ai-content.test.ts src/data/content/base-pack.test.ts`
Expected: FAIL: unknown kind `builtPerProvince`.

- [ ] **Step 3: Implement** the condition in `stageConditionHolds`, the schema and `ai.json`.
- [ ] **Step 4: Run them again, with `pnpm typecheck`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: Muberk's repairs end once its land is built up`

---

### Task 7: No advisor it can't afford

**Files:**
- Modify: `src/sim/{ai-economy,ai,ai-rules,test-rules}.ts`, `src/data/content/{ai-schemas,ai-content,test-pack}.ts`, `content/base/common/ai.json`
- Test: `src/sim/{ai-economy,ai}.test.ts`

**Interfaces:**
- Produces: `wageRoom(state, rules, country): Fixed` in `ai-economy.ts`: how much more a month its advisors may cost, below 0 when they cost too much. `rules.ai.economy.advisorShare` (`advisorSharePercent: 33`).

- [ ] **Step 1: Write the failing tests**
  - `a country that lost its land lets its costliest advisor go`: income 7, no army, advisors costing 2 and 4, gold 30 and no debt: one think fires the one costing 4, the next keeps the other (33% of 7 is 2.31).
  - `it hires none whose wage passes a third of its income`: income 9: an advisor costing 2 is hired, not one costing 4, though its gold rises by 9.
  - `a beaten country rearms`: south with one province, an income of 7, a 6-gold advisor, 30 gold and a rival's army next door has a regiment within 12 months. (Mercia had none for eight years.)
- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/ai-economy.test.ts src/sim/ai.test.ts`
Expected: FAIL: the advisor stays, and no regiment in 12 months.

- [ ] **Step 3: Implement.** The wages are weighed against last month's income with imports added back, less every other running bill. `crisisMoves` fires the costliest advisor when in debt, as now, or when `wageRoom` is below 0; one a think. `advisorMove` passes over a candidate whose salary is above `wageRoom`. Neither acts before a month has closed.
- [ ] **Step 4: Run them again, then `pnpm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: the AI lets advisors go when they cost over a third of its income`

---

### Task 8: The soak, and 40 worlds

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`

- [ ] **Step 1: Add the new checks,** each with `mostSeeds` over the first 20 years:
  - `in its first 20 years no great power goes without an army for over 12 months`: Seirone, Aidmir, Leon, Muberk and Mercia, counting 1sts of the month with land and no regiment. Mercia is added to the spec's four, since Task 7 fixes it.
  - `Muberk reaches Expand within 20 years`, from the run's stages.
- [ ] **Step 2: Watch them fail on `master`'s game code:** run the new test file in a temporary worktree of `cd2b950`.

Run: `pnpm test:soak`
Expected: both new checks FAIL there.

- [ ] **Step 3: Change the two limits the developer approved,** each with a comment giving the date and the reason (small kingdoms no longer buy minerals for equipment nobody uses, which had made the Steppe rich):
  - minerals by routes: `toBeGreaterThanOrEqual(0.1)` on the average, no minimum for a seed; the test's name says "a tenth".
  - the Steppe's cataphracts: at least 8.
- [ ] **Step 4: Run `pnpm test:soak` on the branch.** Expected: every check passes. If another fails, find out why (systematic-debugging); if it takes a changed check, stop and ask.
- [ ] **Step 5: Measure 40 worlds** of 20 years with a throwaway script outside the repo, and compare with the spec's final trial. Expected: small kingdoms' trade at least 0 (the trial: +0.53 ± 0.32), at least 31 wars (33.7 ± 1.1), and Seirone, Aidmir and Muberk over a year without an army in at most 2 of the 40. Below either target: stop and ask.
- [ ] **Step 6: Replay the developer's Leon save** for five years and note Muberk's and Seirone's regiments each year (the trial's Muberk: 6, 21, 15, 24, 29).
- [ ] **Step 7: Commit** `test: the soak checks that great powers keep an army and Muberk moves on`

---

### Task 9: Docs, wiki and the full check

**Files:**
- Modify: `docs/design/{16-ai,09-trade,roadmap}.md`, `content/base/wiki/en/{the-ai,ai-aims}.md`, the spec (the measured figures)

- [ ] **Step 1: Design docs.** `16-ai.md` gains "As built in Phase 22, first part": the four savings, the table, the shifts, Repair's end, rule 7, the advisor limit, and the figures of Task 8. Where older sections give the 40% and 60% shares, the navy share, the building reserve, both import budgets and the two soak limits, they point to it. `09-trade.md`'s "Budget" line becomes the trade savings. `roadmap.md` gains row 22 with its two PRs, the first built.
- [ ] **Step 2: Wiki.** `the-ai.md`: "Each month", "How it trades" (one budget, not two), recruiting, "rich" and "Navies" say what is true now, in the player's words, with no file or field names. `ai-aims.md` says that a country's aims decide where its money goes, and that Muberk's repairs end when its land is built up. `pnpm vitest run src/data/content/base-pack.test.ts` checks links and placeholders. Expected: PASS.
- [ ] **Step 3: The full check,** one after another: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e:hidden`. Expected: all pass.
- [ ] **Step 4: Commit** `docs: how the AI spends by its aims (Phase 22, first part)`

Then the whole-branch review by a fresh reviewer on the most capable model, one fix pass, and the developer's word before pushing.
