# Phase 20a: trade in every resource — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Countries buy what they lack and sell what they can spare in every good, at prices that follow scarcity, and the player and the AI see what a route would bring before opening it.

**Architecture:**
- **`src/sim/market.ts`** works out each country's want, spare and price for each good. The trade day, the forecast, the AI and the panel all read it.
- **`src/sim/forecast.ts`** estimates a route before it opens. The panel shows it, and **`src/sim/ai-route-value.ts`** turns it into what a route is worth to an AI.
- **`ai-trade.ts`** keeps the moves, and `ai-economy.ts` reads the best routes' worth for merchant buildings.

**Tech Stack:** TypeScript, Vitest, Playwright, Zod (via `src/data/zod.ts`), React views fed by `src/ui/*-view.ts`, fixed point (`ONE = 1e6`).

**Spec:** [docs/superpowers/specs/2026-12-30-phase-20a-trade-design.md](../specs/2026-12-30-phase-20a-trade-design.md)

## Global Constraints

- **Branch:** `phase-20/trade`.
- **Headless sim:** `src/sim` imports nothing from render, ui, input, app or data, and never calls `Math.random`.
- **Zod:** import `z` from `src/data/zod.ts`.
- **Text:** every visible string goes through a key in `content/base/localization/en/` named in `src/ui/text-keys.ts`.
- **TDD:** write each failing test first and watch it fail.
- **Tuning lives in JSON:**
  - `trade.json`:
    - `stocks`: `minerals` and `coal` `{ wantDays: 90, spareDays: 180 }`; `goods` `{ wantDays: 90, wantPlus: 200, spareDays: 180, sparePlus: 1000 }`; `equipment` `{ wantMonths: 12, wantPlus: 500, spareMonths: 36, sparePlus: 500 }`;
    - `prices`: `{ empty: 2, wanted: 1, spare: 0.75, glut: 0.5, food: { wantDays: 90, spareDays: 180 }, luxuriesGlut: 2 }`;
    - `merchantGoldPerMonth` 30; `domestic.merchantGoldPerMonth` 15; `reserveMonthsOfTax` 3; `food.reserveMonthsOfTax` 1;
  - `research.json`: Trade Contracts `trade.capacity` 30 and `trade.domesticCapacity` 10 a level;
  - `navy.json`: `cargoPerGold` 10;
  - `ai.json` `economy`: `importBudgetPercent` 30, `importBelowPercent` 33, `routePaybackMonths` 60, `swapPercent` 150. `equipmentUpkeepMonths`, `equipmentSurplusYears` and `equipmentFloor` leave this file: `trade.json` `stocks.equipment` holds them now.
- **Base price** is `trade.values[good]`. Only what a route pays, and its tariffs, use a country's own price. Capacity, cargo ships, pirates, events and building worth stay at base price.
- **The test packs** (`src/sim/test-rules.ts`, `src/data/content/test-pack.ts`) keep `merchantGoldPerMonth` 15, `cargoPerGold` 5 and `reserveMonthsOfTax` 1, so existing arithmetic stays readable. They get the new fields with the values above.
- **An AI-owned route** is one whose `owner !== state.player`.
- **Checks:** never relax an existing soak check or speed limit. If one fails, stop and ask the developer. The yearly
  speed limits on this branch are 2 s until PR #65 (2.5 s, approved) is merged and brought in.
- **E2E** always runs on the virtual screen: `pnpm test:e2e:hidden`, after the unit tests, not beside them.
- **Before any push:** the full ready check, and the soak for seeds 1 to 3. Ask the developer before pushing.
- **Commits** end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. **An older save, loaded mid-month,** with a route selling a partner goods it doesn't need: the day runs without NaN, the route moves nothing, and its row says the partner has all it needs (Tasks 1, 2 and 4).
2. **Two routes filling the same partner on one day:** the second sells only what is still wanted, and the partner's stock never passes its want (Task 4).
3. **A country with no use for a good** (no workshops, no armies, no people): its price is half the base, with no division by zero (Task 2).
4. **A new game, still paused on its first day:** prices, best deals and the forecast show real numbers, though no month has closed (Tasks 2, 5 and 8).
5. **A partner conquered, dormant or at war while the form still points at it:** no forecast and no row, and the panel doesn't crash (Tasks 5 and 8).

---

### Task 1: Wants and spares

**Files:**
- Create: `src/sim/market.ts`, `src/sim/market.test.ts`
- Modify: `content/base/common/{trade,ai}.json`, `src/data/content/{trade-content,ai-schemas,ai-content,test-pack}.ts`, `src/sim/{trade-rules,ai-rules,test-rules}.ts`
- Modify: `src/sim/economy-state.ts` (`CountryState.flows`), `src/sim/economy-day.ts` (sets it), `src/sim/ai-economy.ts`, `src/sim/ai-armies.ts`, `src/sim/index.ts`
- Modify: `src/data/saves/save-file.ts` (`withFieldsAdded`), `src/data/saves/save-file.test.ts`

**Interfaces:**
- Produces, in `trade-rules.ts`: `StockGood = Exclude<TradeGood, 'luxuries'>`, and `TradeRules.stocks` with the JSON's fields (`wantPlus` and `sparePlus` as Fixed).
- Produces, in `economy-state.ts`: `DayFlows = Readonly<Record<StockGood, { made: Fixed; used: Fixed }>>` and `CountryState.flows: DayFlows | null`, a day's production and full use, null before a day has run.
- Produces, in `market.ts`:
  - `dayFlows(state, rules, country): DayFlows`: `flows`, or worked out from `provinceOutput` when null;
  - `equipmentWanted`, `equipmentInSurplus`, `shortOfFood`, `shortOfEquipment`: moved from `ai-economy.ts` with the same signatures and meaning;
  - `stockLevels(state, rules, country, good: StockGood): { want: Fixed; spare: Fixed }`: the stock it buys up to, and the stock it sells above;
  - `wantOf(state, rules, country, good: TradeGood, here?: CountryState): Fixed` (≥ 0): units it still wants. Luxuries: today's, as units bought (÷ `foreignWeight`);
  - `spareOf(state, rules, country, good: TradeGood, here?: CountryState): Fixed` (≥ 0). Luxuries: today's made less sold.
  - `here` defaults to `state.countries[country]`. The trade day passes the country as the day's earlier routes left it.

**Uses at full work:** minerals, the workshops' and guilds' recipes at a full share; goods, the people's wants; food, `foodDemand`; coal, `coalWanted`; equipment, `equipmentUpkeepOf` ÷ 30. Food's levels stay 90 (want) and 60 (spare), from `trade.food`.

- [ ] **Step 1: Write the failing tests** in `market.test.ts`, on `newGame(testRules(), 1, 'north')` with stocks and `flows` set by hand:

```ts
test('minerals are wanted up to 90 days of full use and spared above 180', ...)
  // used 10 a day: stock 100 → want fixed(800), spare 0; stock 2000 → want 0, spare fixed(200)
test('goods add 200 to the want and 1,000 to the reserve', ...)
  // used 1 a day: stockLevels → { want: fixed(290), spare: fixed(1180) }
test('equipment is wanted up to 12 months of upkeep, the repairs and 500 more, and spared above 36 months and 500', ...)
  // upkeep 30 a month: { want: fixed(860), spare: fixed(1580) }
test('a country with no army wants 500 equipment but is not short of it', ...)
  // stock 0: wantOf === fixed(500), shortOfEquipment === false
test('a country with no use for minerals or coal wants none and spares all of it', ...)
test('food and luxuries keep their rules', ...)
  // food: want to 90 days, spare above 60; luxuries: wanted 15, made 0, bought 4 → want ratio(fixed(9), fixed(1.5)) = fixed(6)
test('a day of the economy records what each country makes and would use', ...)
  // after advanceDay: flows.minerals.used is the workshops' full recipe though the stock was 0
test('flows not yet recorded are worked out, and match the day that follows', ...)
```

Add to `save-file.test.ts`: `'a save from before trade by need loads with no flows, and its next day runs'` (delete `flows` from every country; decode; expect null; `advanceDay`; no NaN in any stock).

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/market.test.ts src/data/saves/save-file.test.ts`
Expected: FAIL (`./market` not found).

- [ ] **Step 3: Implement**
  - Add the rules, schemas and JSON. Remove the three AI figures, and point `ai-armies.ts:787` and the moved functions at `rules.trade.stocks.equipment`.
  - Fill `flows` in `runEconomyDay` from the sums it already makes. Start it null in `startingCountries` and in `withFieldsAdded`.
  - `ai-economy.ts` imports the moved functions. Its tests for them move to `market.test.ts` unchanged.

- [ ] **Step 4: Run the whole suite**

Run: `pnpm test && pnpm typecheck`
Expected: PASS. Behaviour hasn't changed yet, so only tests naming the three moved fields need editing.

- [ ] **Step 5: Commit** — `feat: every good has a want and a spare`

### Task 2: Prices that follow scarcity

**Files:**
- Modify: `src/sim/market.ts`, `src/sim/market.test.ts`, `src/sim/economy-state.ts` (`CountryState.prices`), `src/sim/trade-day.ts` (`closeTrade`, `tradeDay`), `src/sim/trade-rules.ts`
- Modify: `content/base/common/trade.json`, `src/data/content/{trade-content,test-pack}.ts`, `src/sim/test-rules.ts`, `src/data/saves/save-file.ts`
- Test: `src/sim/trade-day.test.ts`, `src/data/saves/save-file.test.ts`

**Interfaces:**
- Consumes: `stockLevels`, `dayFlows` (Task 1).
- Produces:
  - `TradeRules.prices` with the JSON's fields as Fixed ratios and whole days;
  - `Prices = Readonly<Record<TradeGood, Fixed>>` and `CountryState.prices: Prices | null`: gold a unit, held for the month;
  - `priceFactor(rules: GameRules, stock: Fixed, want: Fixed, spare: Fixed): Fixed`;
  - `monthPrices(state, rules, country): Prices`, from today's stocks;
  - `priceOf(state, rules, country, good): Fixed`: the saved price, or `monthPrices`' when null.

**The factor:** straight lines through (0, empty), (want, wanted), (spare, spare) and (2 × spare, glut), then flat. A want of 0 gives glut. A stock below 0 counts as 0. Food uses `prices.food`'s days. Goods, minerals, coal and equipment use `stockLevels`. Luxuries use last month: met share 0 → empty, 1 → wanted, and made ÷ wanted from 1 to `luxuriesGlut` → wanted to glut; before a month has closed, wanted.

- [ ] **Step 1: Write the failing tests**

```ts
// market.test.ts
test('the price factor runs from 2 with none to 1 at the want, 0.75 at the spare and 0.5 at twice that', ...)
  // want 90, spare 180: 0→2, 45→1.5, 90→1, 135→0.875, 180→0.75, 270→0.625, 360→0.5, 9999→0.5, -5→2
test('a good with no use costs half its base price', ...)      // want 0, spare 0, stock 0 → fixed(0.5)
test('want and spare at the same level leave no gap to divide by', ...) // 500/500: 499 → just above 1; 500 → 0.75
test('luxuries are dear when none of the want was met and cheap when twice it was made', ...)
  // met 0 → 2; half → 1.5; all → 1; made twice the want → 0.5; no month closed → 1
test('food uses its own days', ...)                             // 90 days' food → base price
// trade-day.test.ts
test('prices are set on the 1st and hold for the month', ...)
  // empty the stock on the 10th: priceOf is unchanged until the next 1st, then higher
test('prices are set on the 1st even with no routes anywhere', ...)
test('the first day sets prices that were never worked out', ...)
// save-file.test.ts
test('a save from before prices loads and sets them on its next day', ...)
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/market.test.ts src/sim/trade-day.test.ts src/data/saves/save-file.test.ts`
Expected: FAIL (`priceFactor` is not exported).

- [ ] **Step 3: Implement.** `closeTrade` sets every country's prices, before its early return for no routes. `tradeDay` sets any that are null first.

- [ ] **Step 4: Run the whole suite.** Run: `pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit** — `feat: each country has its own price for each good, set by scarcity`

### Task 3: Capacity

**Files:**
- Modify: `content/base/common/{trade,research,navy}.json`, `src/data/content/{trade-content,test-pack}.ts`, `src/sim/{trade-rules,test-rules,research-rules,trade,navy}.ts`
- Modify: `src/ui/{research-view,text-keys}.ts`, `src/ui/trade-view.ts` (its research list), `content/base/localization/en/ui.yaml`
- Test: `src/sim/trade.test.ts`, `src/sim/navy.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces: `TradeRules.domestic.merchantGoldPerMonth: Fixed`; the research stat `'trade.domesticCapacity'` (percent); `baseCapacity(rules, route: Route): Fixed`, a month's gold at base price before Trade Contracts. `monthlyCapacity` keeps its signature.

- [ ] **Step 1: Write the failing tests**

```ts
// trade.test.ts
test("a domestic route has its own capacity and its own share of Trade Contracts", ...)
  // international 30, domestic 15 a merchant; 'trade.capacity' 30 and 'trade.domesticCapacity' 10 a level
  // → at 100, level 1: fixed(39) abroad, fixed(16.5) at home
// navy.test.ts
test('Trade Contracts carry more without needing more cargo ships', ...)
  // routeNeed is the same with and without the research
// base-pack.test.ts
test('a merchant carries 300 minerals a month at a full relationship, 570 with every Trade Contract', ...)
test('a sea route needs no more ships than before the phase, at every relationship and level', ...)
  // for relationship 20..100 and levels 0..3: routeNeed ≤ max(1, ceil(15 × relationship% × (1 + 10% × level) ÷ 5))
test("a domestic route's capacity is unchanged", ...)   // 15, 16.5, 18, 19.5 at levels 0..3
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/trade.test.ts src/sim/navy.test.ts src/data/content/base-pack.test.ts`
Expected: FAIL (`trade.domesticCapacity` is not a known stat).

- [ ] **Step 3: Implement.** `routeNeed` divides `baseCapacity` by `cargoPerGold`. The new stat's text is `researchStatDomesticCapacity`: "Domestic route capacity {amount}".

- [ ] **Step 4: Run the whole suite.** Run: `pnpm test`. Expected: PASS once the base-pack pins (`merchantGoldPerMonth` 15, `cargoPerGold` 5) hold the new values.

- [ ] **Step 5: Commit** — `feat: merchants carry twice as much abroad, and Trade Contracts add 30%`

### Task 4: The trade day, by need and at the partner's price

**Files:**
- Modify: `src/sim/trade-day.ts` (`routeDay`), `src/sim/trade-rules.ts`, `src/sim/ai-rules.ts`, `src/sim/test-rules.ts`
- Modify: `content/base/common/{trade,ai}.json`, `src/data/content/{trade-content,ai-schemas,ai-content,test-pack}.ts`
- Test: `src/sim/trade-day.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: `wantOf`, `spareOf`, `priceOf`.
- Produces:
  - `payableBy(state, rules, route, here: CountryState): Fixed`: the gold the buyer may still spend on the route today;
  - `importBudget(state, rules, country): Fixed`: `importBudgetPercent` × `monthOfTax`, plus what its selling routes earned last month;
  - `TradeRules.food.reserveMonthsOfTax: number`; `AiRules.economy.importBudget: Fixed`.

| Side | Sells | Buys |
|---|---|---|
| Partner | from its spare | up to its want, from gold above 3 months of tax (food: 1) |
| Player as owner | food and luxuries from the spare; the whole stock of the rest | without limit, from any gold above 0 |
| AI as owner | from its spare | food and equipment without limit; minerals, goods and coal up to its want and within `importBudget` this month |

- [ ] **Step 1: Write the failing tests**

```ts
test.each(['minerals', 'goods', 'equipment', 'coal'])('a partner buys %s only up to its want', ...)
  // at its want: units 0, limit 'wants'; 1 below: units at most 1
test('two routes on one day share what the partner wants', ...)
  // want 10, two owners each able to carry 8: they move 8 and 2, and the stock equals the want
test("a partner sells only from its spare", ...)                      // limit 'spare'
test("the player may sell its whole stock, an AI only its spare", ...)
test("the player may buy past its want, an AI stops at it", ...)      // minerals
test('an AI buying equipment or food in a crisis fills past its want', ...)
test("a route pays the partner's price, and both tariffs follow it", ...)
  // factor 1.8, base 0.2, 10 units: 3.6 gold; the same units as at the base price
test('a partner keeps 3 months of its tax, 1 for food', ...)
test("an AI's imports stop at its month's budget, counting every such route", ...)
  // budget 10, two mineral routes: this month's cost ≤ 10 together, limit 'gold'; next month they run again
test("last month's sales add to the import budget", ...)
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/trade-day.test.ts`
Expected: FAIL (goods still sell past the want).

- [ ] **Step 3: Implement** in `routeDay`: units from capacity ÷ base price, cost = units × `priceOf(partner)`, limits by the table. The day's spending so far counts against the budget, so keep a running total for each owner.

- [ ] **Step 4: Run the whole suite.** Run: `pnpm test`. Expected: PASS. Existing trade-day tests that sell goods a partner doesn't want change because of the new rule. Give the partner a want instead of dropping the test, and record each in the ledger.

- [ ] **Step 5: Commit** — `feat: routes trade by need, at the partner's price`

### Task 5: The forecast

**Files:**
- Create: `src/sim/forecast.ts`, `src/sim/forecast.test.ts`
- Modify: `src/sim/index.ts`; move `newRoute` and `cargoCut` here from `ai-trade.ts`

**Interfaces:**
- Consumes: `payableBy`, `wantOf`, `spareOf`, `dayFlows`, `priceOf`, `monthlyCapacity`, `routeGrowth`, `tradeBonus`.
- Produces:

```ts
export interface RouteOffer { partner: string; good: TradeGood; direction: 'buy' | 'sell' }
/** One month for the route's owner: gold received (> 0) or paid (< 0), and its tariff. */
export interface MonthFigures { units: Fixed; gold: Fixed; tariff: Fixed }
export interface RouteForecast {
  price: Fixed          // the partner's
  factor: Fixed         // price ÷ base price
  first: MonthFigures   // one merchant, at the starting relationship
  grown: MonthFigures   // at relationship 100
  opening: Fixed
  paybackMonths: number | null   // null for a purchase, or past 240 months
  ownWorth: Fixed       // grown.units at the owner's own price
}
export interface ForecastMemo { paths: Map<string, 'land' | 'sea' | null>; tariffs: Map<string, Fixed> }
export function newForecastMemo(): ForecastMemo
export function routeForecast(state, rules, country: string, offer: RouteOffer,
  memo?: ForecastMemo, merchants?: number /* default 1 */): RouteForecast | null
/** Units a month `country` goes on wanting: what it uses beyond what it makes, plus a twelfth of its gap. */
export function monthNeed(state, rules, country, good: TradeGood): Fixed
/** Units a month it can go on sparing: what it makes beyond what it uses, plus a twelfth of its spare. */
export function monthSurplus(state, rules, country, good: TradeGood): Fixed
```

- **Null** when the partner is unknown, dormant, without land, at war with the owner, or has no path. A partner that refuses for its relationship still has a forecast: the form greys Open and says why.
- **`first`** is limited by today's want, spare and payable gold, times 30 for luxuries. **`grown`** is limited by `monthNeed`, `monthSurplus` and payable gold. Both are 0 when the want or the spare is 0 today, and both are cut by the owner's cargo share by sea.
- **The owner's side** follows Task 4's table: the player's whole stock counts as spare, and an AI buying minerals, goods
  or coal is limited by its own want, `monthNeed` and `importBudget`.
- **`paybackMonths`** adds up gold and tariff month by month from `first`, with the relationship growing by `routeGrowth`, until they reach `opening`.
- `need` and `surplus` never go below 0. For luxuries they are 30 × today's.

- [ ] **Step 1: Write the failing tests,** with `merchantGoldPerMonth` raised to 30 in the test's rules

```ts
test('a route to a partner in need: the first month and once grown', ...)
  // 30 gold a merchant, factor 1.8, wants plenty: first.gold = fixed(10.8), grown.gold = fixed(54); tariffs 10% of each
test("the first month's figures match what the opened route then moves", ...)
  // open it with applyCommand, run a 30-day month: units within 1% of first.units
test('a gap is filled once: a partner that makes what it uses buys a twelfth of its gap a month', ...)
test('a partner that wants none, or a seller with none to spare, forecasts 0', ...)
test('buying costs gold, has no payback, and is worth its units at our own price', ...)
test('payback counts the relationship growing', ...)
  // opening 57, 6 gold the first month and 0.3 more each month, no tariff: 9 months
test('too few cargo ships cut a sea route', ...)
test('no forecast for a partner at war, dormant, landless or out of reach', ...)
test('a forecast before the first day has real numbers', ...)   // newGame, flows and prices null
```

- [ ] **Step 2: Run them and watch them fail.** Run: `pnpm vitest run src/sim/forecast.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `forecast.ts`, checking want and spare before the path, which costs more.
- [ ] **Step 4: Run the whole suite.** Run: `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** — `feat: a route's earnings are known before it opens`

### Task 6: Accept imports

**Files:**
- Modify: `src/sim/trade.ts` (`TradeState.imports`, `isActive`), `src/sim/trade-commands.ts`, `src/data/saves/save-file.ts`
- Modify: `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/sim/trade.test.ts`, `src/sim/trade-commands`' tests in `src/sim/commands.test.ts`, `src/data/saves/save-file.test.ts`

**Interfaces:**
- Produces:
  - `TradeState.imports: Readonly<Record<TradeGood, boolean>>`, the player's switches: food and luxuries true, the rest false, from `startingTrade()`;
  - the command `{ type: 'acceptImports'; good: TradeGood; accept: boolean }`, in `TRADE_COMMANDS`;
  - `importsRefused(state, owner: string, partner: string, good: TradeGood, direction): boolean`: true when another country sells the player a good whose switch is off;
  - the refusal `ui.trade.importsOff`: "{country} accepts no imports of it".

- [ ] **Step 1: Write the failing tests**

```ts
test('an AI may not open a route selling the player a good whose switch is off', ...)
test('a running route selling the player that good stops when the switch goes off, and runs again when it comes on', ...)
test("the player's own routes and routes between AIs ignore the switches", ...)
test('switching to what it already is is refused', ...)          // ui.trade.unchanged
test('a save from before the switches accepts food and luxuries only', ...)
```

- [ ] **Step 2: Run them and watch them fail.** Run: `pnpm vitest run src/sim/trade.test.ts src/sim/commands.test.ts src/data/saves/save-file.test.ts`. Expected: FAIL (unknown command).
- [ ] **Step 3: Implement.** `isActive` is false for a refused import, so its relationship declines like a blocked route's.
- [ ] **Step 4: Run the whole suite.** Run: `pnpm test && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** — `feat: the player chooses which goods others may sell them`

### Task 7: The AI trades by the forecast

**Files:**
- Create: `src/sim/ai-route-value.ts`, `src/sim/ai-route-value.test.ts`
- Modify: `src/sim/ai-trade.ts`, `src/sim/ai.ts`, `src/sim/ai-economy.ts`, `src/sim/ai-rules.ts`, `src/sim/index.ts`
- Modify: `content/base/common/ai.json`, `src/data/content/{ai-schemas,ai-content,test-pack}.ts`, `src/sim/test-rules.ts`
- Test: `src/sim/ai-trade.test.ts`, `src/sim/ai-economy.test.ts`

**Interfaces:**
- Consumes: `routeForecast`, `importsRefused`, `importBudget`.
- `ai-route-value.ts` must not import `ai-economy.ts`, which imports it.
- Produces, in `ai-route-value.ts`:
  - `routeValue(state, rules, country, command: OpenCommand): Fixed`, moved, with `OpenCommand`, `partners` and the memo;
  - `mineralWorth(state, rules, country): Fixed`: gold a unit of bought mineral makes. The workshops' recipe while mines give less than workshops use, else the guilds';
  - `bestRouteValues(state, rules, country, n: number): readonly Fixed[]`: the `n` best routes abroad it could open, best first, whether or not a merchant is free.
- Produces, in `ai-trade.ts`:
  - `routeMove(state, rules, country): Command[]` (was `Command | null`);
  - `importStops(state, rules, country): Command[]`.
- Produces, on `EconomyOutlook`: `routeWorths: readonly Fixed[]`, the best 3, empty while a merchant is free.

**What a route is worth to an AI, a month:**

| Route | Worth |
|---|---|
| Domestic | as today |
| Sell any good | `grown.gold + grown.tariff`; 0 when `paybackMonths` is null or over `routePaybackMonths` |
| Buy minerals | `grown.units` × (`mineralWorth` − price) + tariff; 0 when `mineralWorth` is below the price less the tariff on a unit |
| Buy goods or coal, stock below `importBelowPercent` of the want | `ownWorth` + `grown.gold` + tariff |
| Buy food or equipment in a crisis | today's weight × capacity at base price, less what that capacity costs at the partner's price |

- **Output worth, in `mineralWorth`:** equipment and goods at base price while `wantOf` is above 0, else at the highest `priceOf` among partners (not rivals, `routeBlock` null) that want some, else 0. Luxuries at base price while its people lack some, else at the best buyer's price, else 0.
- **`routeMove`:**
  1. The candidates are every offer of every good to every partner, a domestic route in each province, and one more merchant on each route abroad whose `limit` is null. The last is worth the forecast with one more merchant less the forecast as it is.
  2. With a free merchant, it does the best candidate that isn't refused.
  3. With none, it closes a route that moved nothing last month, as today.
  4. Else it closes its least-earning domestic route for the best route abroad worth at least `swapPercent` of it, both or neither.
- **`importStops`** closes its routes buying minerals once `mineralWorth` is below the price less the tariff on a unit. It runs in `think` just after `equipmentRouteMove`.

- [ ] **Step 1: Write the failing tests** for routes

```ts
// ai-route-value.test.ts
test('selling is worth its grown forecast, so the scarcest partner wins', ...)
  // two partners want equipment at factors 1.2 and 1.9: the second is worth more
test('nobody is offered what they have enough of', ...)           // the developer's Seirone case: 0 for minerals
test('a route that takes over 60 months to pay back is worth nothing', ...)
test('minerals are worth buying for a workshop with a buyer for its equipment, not without', ...)
test('a guild on bought ore is worth it at the base price, by its tariff', ...)
test('goods are worth buying only below a third of the want', ...)
// ai-trade.test.ts
test('the AI sells spare minerals, goods, equipment and coal to a partner that wants them', ...)
test('the AI adds a merchant to a route that carries its all, when that beats a new route', ...)
test('with every merchant busy, a domestic route gives way to a route abroad worth half as much again', ...)
  // at 1.4 times as much it doesn't; a refused opening leaves the domestic route open
test('the AI stops buying ore once nobody wants its equipment', ...)
test('the AI never offers the player a good whose switch is off', ...)
```

- [ ] **Step 2: Run them and watch them fail.** Run: `pnpm vitest run src/sim/ai-route-value.test.ts src/sim/ai-trade.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the worth and the moves. In `ai.ts`, `routeMove` leaves `ONE_EACH` and runs through `tryAll` in the same place in the order.
- [ ] **Step 4: Run them and watch them pass, then commit** — `feat: the AI trades every good where it pays most`

- [ ] **Step 5: Write the failing tests** for buildings and research, in `ai-economy.test.ts`

```ts
test("minerals a route brought last month count for a new workshop", ...)
  // lastMonth.minerals.trade 300 over 30 days → mineralsForWorkshops 10 a day higher
test('a country with no ore counts one merchant\'s load when a partner can spare minerals', ...)
  // a merchant free, or on a domestic route: 10 a day in the base rules; none with a workshop or guild being built;
  // none when no partner has any to spare
test('with no merchant free, a merchant guild is worth the best routes its merchants could open', ...)
  // 2 merchants: the sum of the best 2; never less than a trade-minded country counts today; 0 more while one is free
test('a country short of ore researches commerce', ...)
  // the kush profile adds commerce while flows.minerals.used > made, and not otherwise
```

- [ ] **Step 6: Run them and watch them fail.** Run: `pnpm vitest run src/sim/ai-economy.test.ts`. Expected: FAIL.
- [ ] **Step 7: Implement** in `economyOutlook`, `projectValue` and `researchCategories`. Work out `routeWorths` once an outlook, not once a project.
- [ ] **Step 8: Run the whole suite, speed tests included.** Run: `pnpm test`. Expected: PASS. If a speed test fails, profile and cache first. If it still fails, stop and ask.
- [ ] **Step 9: Commit** — `feat: the AI builds and researches for trade`

### Task 8: The Trade panel

**Files:**
- Create: `src/ui/trade-deals.ts`, `src/ui/trade-deals.test.ts`
- Modify: `src/ui/{trade-view.ts,TradePanel.tsx,ui-state.ts,App.tsx,text-keys.ts}`, the panel's stylesheet, `content/base/localization/en/ui.yaml`
- Test: `src/ui/trade-view.test.ts`, `src/ui/TradePanel.test.tsx`, `src/ui/ui-state.test.ts`, `tests/e2e/trade.spec.ts`

**Interfaces:**
- Consumes: `routeForecast`, `priceOf`, `acceptImports`.
- Produces:

```ts
// ui-state.ts, with the event { type: 'dealFilter'; filter: DealFilter }; it starts with both null
export interface DealFilter { good: TradeGood | null; direction: 'buy' | 'sell' | null }
// trade-deals.ts
export interface DealRow { offer: RouteOffer; partner: string; deal: string; price: string; first: string; grown: string; testId: string }
export function dealRows(game, rules, player: string, text: Text, filter: DealFilter): readonly DealRow[]
export function forecastLines(game, rules, player: string, text: Text, offer: RouteOffer): readonly string[]
/** "0.36 (scarce)": scarce from 1.25 × base, plentiful to 0.75 ×, else fair. */
export function priceText(rules, text: Text, good: TradeGood, price: Fixed): string
// TradeView gains
deals: readonly DealRow[]
imports: readonly { good: TradeGood; name: string; accepted: boolean; action: TradeAction }[]
newRoute.forecast: readonly string[]
// RouteRow gains
price: string | null   // null for a domestic route
```

- **`dealRows`:** every partner that would accept a route now (`routeBlock` null) × good × direction, less those the player already runs and those forecasting 0. Best first: a sale by grown gold and tariff, a purchase by `ownWorth` less its cost, plus tariff. At most 12.
- **The form's lines:** price; first month; once grown; for a purchase, what it's worth at our price; opening cost and months to pay back; "Estimates at this month's prices."
- **A route's relationship line** shows its capacity at the price it trades at.
- Choosing a row sends `tradeDraft` with its offer.
- **English:** heading "Best deals"; columns "Partner", "Deal", "Price", "First month", "Once grown"; filter "All goods"; empty "No deals open to us now"; "Accept imports".

- [ ] **Step 1: Write the failing tests**

```ts
// trade-deals.test.ts
test('deals come best first, sales and purchases together, 12 at most', ...)
test('a partner that wants none of a good, refuses us, or already trades it with us has no row', ...)
test('the filter narrows by good and by direction', ...)
test('the price says scarce, fair or plentiful', ...)              // factors 1.25, 1, 0.75
test('the forecast shows both months, the opening cost and its payback, and for a purchase our own price', ...)
test('a new game has deals with real numbers, and a partner gone or at war shows no forecast', ...)
  // no "NaN" in any row or line; forecastLines → []
// trade-view.test.ts
test("a route shows the price it trades at, and its capacity at that price", ...)
test('a route selling what its partner has enough of says so', ...)   // goods, minerals, equipment, coal
test('the imports list has every good with its switch', ...)
// TradePanel.test.tsx
test('choosing a deal fills in the form', ...)
test('an import switch sends its command', ...)
```

- [ ] **Step 2: Run them and watch them fail.** Run: `pnpm vitest run src/ui`. Expected: FAIL (`./trade-deals` not found).
- [ ] **Step 3: Implement** the views, the panel and the state. Existing `data-testid`s stay.
- [ ] **Step 4: Add the e2e test** `'the best deals fill in a new route, which opens at the price shown'` to `trade.spec.ts`: open the panel, choose the first row, see the form's partner, good and forecast, press Open, and see the new route's price.

Run: `pnpm test && pnpm build:e2e && pnpm test:e2e:hidden tests/e2e/trade.spec.ts tests/e2e/layout.spec.ts`
Expected: PASS.

- [ ] **Step 5: Look at the panel.** Take a screenshot of it from a hidden e2e run at 1920×1080. Check that the table fits its width and nothing overlaps.
- [ ] **Step 6: Commit** — `feat: the Trade panel lists the best deals and what a route would bring`

### Task 9: Wiki and docs

**Files:**
- Create: `content/base/wiki/en/prices.md` (topic `trade`): what sets a price, the four levels, when it changes, buying cheap to sell dear
- Modify: `content/base/wiki/en/{trade,trade-routes,merchants,merchant-fleet,commerce-research,minerals-and-goods,coal,food,luxuries,the-ai}.md`
- Modify: `docs/design/{04-resources-economy,09-trade,12-navy,13-research,16-ai}.md`, `docs/design/roadmap.md` (Phase 20: 20a, 20b, 20c)

- [ ] **Step 1: Write them,** with these facts corrected wherever they appear:
  - a merchant carries 30 gold of goods a month at base price, 6 on a new route; Trade Contracts add 30% a level abroad and 10% at home;
  - a cargo ship covers 10 gold;
  - "75 equipment a merchant" (`16-ai.md:622`) becomes 150;
  - doc 09's "How the AI trades" describes Task 7's rules.
- [ ] **Step 2: Check them.** Run: `pnpm vitest run src/data/content/base-pack.test.ts src/data/localization.test.ts && pnpm format:check`. Expected: PASS (links, placeholders and keys).
- [ ] **Step 3: Commit** — `docs: trade by need, prices and the forecast`

### Task 10: The soak, and tuning

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`; the tuning JSON where the numbers ask for it

- [ ] **Step 1: Measure before.** Run the soak's new print lines (Step 2) on `origin/master`'s rules in a separate worktree where they apply (routes, trade gold, treasuries). Link its
  `node_modules` and call `node_modules/.bin/vitest` directly, because `pnpm` refuses a linked folder. Keep the output in the plan's workspace.
- [ ] **Step 2: Add the prints,** for each seed: every country's prices in years 1, 20 and 40; a month's trade gold beside its tax; treasuries in years 20 and 40; what each good's routes moved in year 20; and the import routes closed within a year of opening, to show routes that open and shut.
- [ ] **Step 3: Add the two checks**

```ts
test.each(SEEDS)('seed %i: by year 20 at least 16 routes cross a border, one of them carrying minerals', ...)
test.each(SEEDS)('seed %i: in year 20 routes bring a third of the minerals that countries mining none use', ...)
  // over the year's months: sum of minerals.trade ÷ sum of flows.minerals.used × days, countries with minerals.mined 0
```

- [ ] **Step 4: Run all three seeds side by side,** one process a seed.

Run: the soak for seeds 1, 2 and 3 (`SOAK=1`), output to the workspace.
Expected: the two new checks and every existing check PASS.
- **A new check fails:** tune only the numbers in Global Constraints, one at a time, and record each change and its result in the ledger.
- **An existing check fails, or tuning can't reach a target:** stop and bring the measurements to the developer.
- **Read the prints too.** A treasury that has more than doubled from before, or prices stuck at 2 × or 0.5 × for nearly every country, goes to the developer with the numbers.

- [ ] **Step 5: The developer's save, ten years on.** With a temporary script outside the repo, load it read-only and print Seirone's best deals now, and each AI's equipment now and after ten years.
- [ ] **Step 6: The full ready check.** Unit tests, static checks and builds first, then `pnpm test:e2e:hidden`. Expected: all PASS.
- [ ] **Step 7: Commit** — `test: the soak checks trade across borders`

---

After Task 10: the whole-branch review by a fresh reviewer on the most capable model, one fix pass with each fix RED→GREEN, then the measurements and the rulings go to the developer. Ask before pushing.
