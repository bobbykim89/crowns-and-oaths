# Phase 8b: Trade — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The player builds a Merchant guild and trading ports for merchants, sends them on routes that buy or
sell one good with a partner over land or sea, or to one of its own provinces, and watches each route's trade
relationship grow and its money show line by line in the ledgers of both countries. Foreign luxuries count
1.5x and each foreign country bought from adds variety. The Trade panel (T) and the Trade routes map mode (F3)
show it all.

**Architecture:** New data (`common/trade.json`, two buildings with trade effects, the Chief of Commerce,
trait `trade` in force, each land province's land neighbours and bodies of water from the map, starting
ports and artisan guilds in the scenario) becomes `GameRules.trade` and new fields on `BuildingEffects`,
`AdvisorType`, `Trait` and `ProvinceRules`. The state gains `GameState.trade` (the routes) and new ledger
lines. A daily step, `tradeDay`, runs right after `runEconomyDay` (so it sees the day's stocks and luxuries)
and moves each active route's good and gold; on the 1st, `closeTrade` grows or shrinks each route's trade
relationship and rolls its monthly record. Player actions are commands. No dice are drawn.

**Tech Stack:** TypeScript, React, PixiJS, Vitest (+ jsdom, Testing Library), Zod (import `z` from
`src/data/zod.ts`), Playwright, pnpm.

**Spec:** [docs/superpowers/specs/2026-12-07-phase-8-diplomacy-trade-design.md](../specs/2026-12-07-phase-8-diplomacy-trade-design.md)
(the 8b goals, "Merchants and buildings", "Routes", "Trade relationship", "Domestic routes", "Foreign
luxuries", "Embargoes and treaties in trade", "Scenario", "UI", "Data", "Testing"). Read it before Task 1.
The 8a plan ([2026-12-07-phase-8a-diplomacy.md](2026-12-07-phase-8a-diplomacy.md)) and its code
(`src/sim/diplomacy*.ts`, `src/sim/treaties.ts`, `src/ui/diplomacy-view.ts`, `src/ui/DiplomacyPanel.tsx`)
show the patterns this one follows.

## Global Constraints

- **Branch:** `phase-8/trade`, cut from `master` after 8a merged. Commit per task; never push without asking
  the developer.
- **Whole numbers:** every game quantity is a whole number of millionths (`Fixed`); percents and amounts are
  converted when the data loads (`fixed(0.05)`, `percent(10)`). A trade relationship is `Fixed` points 0..100,
  shown and compared as whole points rounded down (`wholePoints`).
- **No `Math.random`** in `src/sim/`, and `src/sim/` imports nothing from render, ui, input, app or data.
  Trade draws no dice.
- **Adding the Chief of Commerce** adds a candidate roll per country on the start date and each 1 January,
  so base-content tests that pin a dice outcome may land on new numbers. Change the setup (seed or state),
  never the rule it checks, and ledger each such change as a ruling (as 8a did for the exterior chief).
- **Every stock's ledger lines add up to its change**, for the player and for every partner. Trade adds
  lines; it never moves a stock without one.
- **No stock or treasury goes below zero because of trade.** A buyer never pays more than it may spend, to
  the millionth.
- **Visible text goes through localization keys** (`UI_TEXT`, plurals where a number is counted); data keys
  the loader requires (`building.<id>.name|effect|where`, `advisor.<id>.name|bonus`, `trade.good.<id>`).
- **A refused command always says why**, and a refusal never changes the state.
- **A change is ready** when `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`,
  `pnpm build:e2e` and `pnpm test:e2e` all pass.

## Decisions this plan makes (for the developer to check)

- **Trade runs right after the day's economy**, before construction: it sees the day's food, goods and gold
  after production and eating, and the luxuries made that day. Food bought above the store's cap spoils the
  next day, on its own ledger line.
- **Routes are processed in the order they were opened.** Two routes drawing on the same stock or gold in one
  day share it first come, first served.
- **A route is active unless the player stopped it or it is blocked.** Blocked means no land or sea path, the
  partner's relationship under 30, or an embargo either way; it is checked every day. A blocked route moves
  nothing, declines on the 1st, and resumes by itself once the block clears; a route the player stopped
  waits for the player.
- **One domestic route per province**, and one international route per partner, good and direction. A route
  can hold more merchants; a domestic route's +5% tax doesn't grow with them, its construction help does.
- **A domestic route's +5% tax** counts while it is active, whatever its trade relationship; its
  construction help is its daily capacity (which the relationship scales) ÷ the goods value.
- **Merchants count every building the country owns, revolt or not**, so a revolt doesn't close routes. When
  a building is lost (the `loseBuilding` event) and the working merchants exceed the total, merchants come off
  the newest routes first; a route left with none is closed.
- **Luxuries are not a stock** (as in Phase 6): bought luxuries add to the month's `luxuriesBought` and sold
  ones to `luxuriesSold`. The share met is `(made − sold + 1.5 × bought) ÷ wanted`, capped at 1. A partner
  buying luxuries buys only enough to fill its unmet demand that day (in units: the unmet demand ÷ 1.5).
- **Variety is its own cause** in the stability tooltip ("Foreign luxuries from 3 countries +2") and its own
  part of the luxury tax bonus, so the Phase 6 luxury cause still reads as before.
- **The tariff is new gold for each side**, not paid by anyone: the buyer pays the value, and each side earns
  10% of the value × (1 + its own trade bonuses).
- **The Trade panel's new-route row** keeps its choice in `UiState.tradeDraft`, as the Diplomacy panel keeps
  its country, so the view can grey the Open button with the reason for exactly that choice. The partner list
  names every other country, then "Domestic: <province>" for each of the player's provinces.
- **The Trade routes map mode** keeps the political colors, lights the provinces with a domestic route in
  gold, and draws each international route from the player's capital to the partner's capital: solid while
  active, dashed while stopped or blocked. Lines keep the same screen width at every zoom.
- **The wiki gains a Trade topic** (after Diplomacy) with Trade, Trade routes and Merchants.

## Review Focus

1. **A buyer at its last coin:** the player with 0.3 gold buying luxuries, or a partner a few millionths
   above its month-of-tax reserve, pays exactly what it can spare and never goes below zero (or below the
   reserve); the units moved are rounded down, not up. (Task 3 test "a buyer pays no more than it can
   spare, to the millionth".)
2. **Two routes on one stock:** two routes selling food the same day, or buying with the same gold, share it
   in opening order; the second sees what the first left. (Task 3 test "routes share a stock in the order
   they were opened".)
3. **Merchants lost:** a trading port burned by `loseBuilding` while its merchant works: the newest route
   loses it (and closes when it has none left); working merchants never exceed the total, and a lone port
   lost frees nothing below zero. (Task 2 test "losing a building takes merchants off the newest routes".)
4. **Blocked and cleared:** relationship drops to 29.9 → the route moves nothing that day and declines on the
   1st; back to 30 → it moves again by itself; an embargo lifted does the same; a route the player stopped
   stays stopped. (Task 3 test "a blocked route stops and resumes by itself; a stopped one waits".)
5. **Selling your own luxuries:** the player selling luxuries lowers its own share met (sold leaves its
   supply), and a partner with no unmet demand buys none ("Leon has all the luxuries it needs"). (Task 4 test
   "luxuries sold leave the seller's supply; a partner buys only what it lacks".)

---

### Task 1: Trade data

**Files:**
- Create: `src/sim/trade-rules.ts`, `src/data/content/trade-content.ts` (schema and conversion),
  `content/base/common/trade.json`, `content/base/localization/en/trade.yaml`
- Modify: `src/sim/economy-rules.ts` (`BuildingEffects`, `ProvinceRules`), `src/sim/advisor-rules.ts`
  (`tradePerStat`), `src/sim/dynasty-rules.ts` (`Trait.trade`, drop `trade` from `LATER_TRAIT_EFFECTS`),
  `src/sim/game.ts` (`GameRules.trade`), `src/sim/index.ts`, `src/data/content/schemas.ts` (building
  effects, advisor `tradePercentPerStat`), `src/data/content/economy-content.ts`,
  `src/data/content/dynasty-content.ts`, `src/data/content/load-content.ts` (the file, the province
  neighbours and waters, the text keys), `src/data/content/test-pack.ts`, `src/sim/test-rules.ts`,
  `content/base/common/buildings.json`, `content/base/common/advisors.json`,
  `content/base/scenarios/149/scenario.json`, `content/base/localization/en/map.yaml` (the two buildings),
  `content/base/localization/en/ui.yaml` or `advisors.yaml` (the commerce advisor), `src/ui/family-view.ts`
  (drop `trade` from the later-phase table so typecheck passes; Task 5 adds its row)
- Test: `src/data/content/load-content.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces (in `src/sim/trade-rules.ts`, exported from `src/sim/index.ts`):

```ts
export const TRADE_GOODS = ['food', 'goods', 'minerals', 'equipment', 'luxuries'] as const
export type TradeGood = (typeof TRADE_GOODS)[number]
export interface TradeRules {
  /** Gold per unit. */
  values: Readonly<Record<TradeGood, Fixed>>
  /** Gold's worth a merchant moves in a month at trade relationship 100. */
  merchantGoldPerMonth: Fixed
  /** A ratio: 10% is 100_000. */
  tariff: Fixed
  open: { monthsOfTax: number; minGold: Fixed; domesticShare: Fixed } // domesticShare 50% is 500_000
  relationship: {
    start: Fixed
    growth: Fixed            // +1 with one merchant
    growthPerMore: Fixed     // +0.5 for each more
    decline: Fixed           // 1 a month
    customsUnion: Fixed      // a ratio: +50% growth
  }
  /** Whole points: the least relationship to trade with a partner or pass through its land. */
  acceptBelow: number        // 30: refused below it
  food: { spareAboveDays: number; wantedUpToDays: number } // 60 and 90
  /** A partner keeps this many months of its tax and pays only from gold above it. */
  reserveMonthsOfTax: number
  luxuries: { foreignWeight: Fixed; variety: { stability: Fixed; tax: Fixed } } // 1.5; 1 point; 1%
  domestic: { tax: Fixed }   // 5%
}
```

- `BuildingEffects` gains `merchants: number`, `tariffBonus: Fixed` (ratio), `growthBonus: Fixed` (ratio) and
  `port: boolean`; the data keys are `merchants`, `tariffPercent`, `tradeGrowthPercent`, `port`.
- `ProvinceRules` gains `neighbors: readonly string[]` (its land neighbours' keys: land provinces only, so
  sea and wasteland are left out) and `waters: readonly string[]` (the bodies of water it touches; a body is
  a set of connected sea zones, named by its first sea zone's key in map order). Built by the loader from the
  traced map; the test rules' `province` helper defaults both to `[]`.
- `AdvisorType` gains `tradePerStat: Fixed` (a ratio; data key `tradePercentPerStat`). `Trait` gains
  `trade: Fixed`; `LATER_TRAIT_EFFECTS` becomes `['research', 'attack', 'defense']`.
- `GameRules` gains `trade: TradeRules`.
- `src/sim/test-rules.ts`: `TEST_TRADE_RULES` (the base values below); `TEST_BUILDINGS` gains `merchant_guild`
  and `trading_port`; `testRules()` gives the provinces neighbours a–b, b–e, a–d, d–c (both ways) and `e`
  waters `['north_sea']`; new helper `withHarbour(edit?)`: `withEast` plus province `f` owned by `east`
  (plains, shore, capital, waters `['north_sea']`, no land neighbours, 10 000 people), the north–east pair
  at 50 neutral, and starting trading ports in `e` and `f`.
- Data:
  - `common/trade.json`: `values {food 0.05, minerals 0.1, equipment 0.2, luxuries 0.1, goods 1}`,
    `merchantGoldPerMonth 15`, `tariffPercent 10`, `open {monthsOfTax 1, minGold 10, domesticPercent 50}`,
    `relationship {start 20, growth 1, growthPerMore 0.5, decline 1, customsUnionPercent 50}`,
    `acceptBelow 30`, `food {spareAboveDays 60, wantedUpToDays 90}`, `reserveMonthsOfTax 1`,
    `luxuries {foreignWeight 1.5, variety {stability 1, taxPercent 1}}`, `domestic {taxPercent 5}`.
  - `common/buildings.json`: `merchant_guild` (where capital; effects merchants 2, tariffPercent 20,
    tradeGrowthPercent 20; cost 100 gold, 50 goods, 180 days; upkeep 0.5) and `trading_port` (where features
    shore; effects merchants 1, port true; cost 80 gold, 40 goods, 150 days; upkeep 0.5). Neither stackable.
  - `common/advisors.json`: `{ "id": "commerce", "tradePercentPerStat": 4 }`, text "Chief of commerce",
    bonus "Trade income +{value}%".
  - `scenarios/149/scenario.json` `buildings`: a `trading_port` in seirone's `torvik`, aidmir, leon, mercia,
    muberk's `sultansu`, ambaral's `mrigavan`, kanthira, rajavanti's `swarnadi`, devakshi, paschimar,
    gorvana's `lakshmikhet`, dakshavan, taluvar, dagoria's `dagor`, white_mountain's `heiligenfels`, ipiron,
    sarga, eccitia's `durnovac`, archipelago_natives' `tolavu` (the capital when it is on the shore, else the
    first shore province in map order; tavrakand, himesh, shvetapur, madhyavar, the Black Forest and the
    Steppe have no coast); an `artisan_guild` in the capitals of aidmir, leon, mercia, muberk (`bolganiye`)
    and the 12 Kush kingdoms. One entry per line, as the file keeps them.
  - English: `trade.good.<id>` (Food, Consumer goods, Minerals, Equipment, Luxuries), the two buildings'
    name, effect ("2 merchants; +20% trade income and growth", "1 merchant; sea routes from here") and where
    ("The capital", "On the shore").

- [ ] **Step 1: Write the failing loader tests** in `load-content.test.ts` (`testPackWith` one file changed,
  expecting the problem string):

```ts
test('trade values are positive', …)          // values.food 0 → 'common/trade.json: values.food: …'
test('every trade good needs its English name', …) // 'localization/en: trade.good.luxuries: missing'
test('the rules carry trade', () => {
  // rules.trade.values.food → fixed(0.05); tariff percent(10); relationship.start fixed(20)
  // rules.trade.luxuries.foreignWeight → fixed(1.5); acceptBelow 30
})
test('buildings carry merchants, trade bonuses and ports', …)
  // merchant_guild effects { merchants: 2, tariffBonus: percent(20), growthBonus: percent(20), port: false }
test('the commerce advisor and trait trade load', …) // tradePerStat percent(4); mercantilist trade percent(15)
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run src/data/content/load-content.test.ts`
Expected: FAIL (unknown file / no `trade` on the rules).

- [ ] **Step 3: Write the base-pack tests** in `base-pack.test.ts`:

```ts
test('land provinces know their land neighbours and waters', () => {
  const p = (key: string) => content().rules.provinces.find((q) => q.key === key)!
  expect(p('seirone').neighbors.length).toBeGreaterThan(0)
  expect(p('torvik').waters).toEqual(['saltmere'])          // the northern sea, 5 zones
  expect(p('leon').waters).toEqual(['emperors_bay'])        // the ocean, 45 zones
  expect(p('seirone').waters).toEqual([])
})
test('every coastal country starts with one trading port, in the right place', () => {
  // for each country: ports = its provinces with trading_port; coastal = any shore province
  // coastal → exactly one, in the capital if on the shore else the first shore province; else none
  // seirone's is torvik
})
test('the trade partners start with an artisan guild; Seirone does not', …)
  // aidmir, leon, mercia, muberk and the 12 Kush kingdoms have artisan_guild in their capital; seirone none
test('nobody starts with a merchant guild', …)
test('trade has the spec values', …)       // each value in Data above
test('the chief of commerce is the fifth advisor type', …) // ids interior, treasury, justice, exterior, commerce
```

Expected: FAIL.

- [ ] **Step 4: Implement** the types, the schema and conversion (`toTradeRules(file)`), the building
  effects, the province neighbours and waters (from `shapes.traced.provinces[i].neighbors`, walking sea zones
  to number each body), the advisor, trait `trade`, the test pack's `common/trade.json` (the same values) and
  its English, the scenario's buildings and the English names.

- [ ] **Step 5: Run the data tests**

Run: `pnpm exec vitest run src/data`
Expected: PASS.

- [ ] **Step 6: Typecheck, the full suite, commit**

Run: `pnpm typecheck && pnpm test`
Expected: PASS. A base-content test whose dice moved because of the new advisor type gets a new setup, with a
ruling (see Global Constraints).

```bash
git add -A src content
git commit -m "feat(data): trade rules, merchant buildings, ports and the map's neighbours load from the content pack"
```

---

### Task 2: Routes, merchants and paths

**Files:**
- Create: `src/sim/trade.ts`, `src/sim/trade-commands.ts`, `src/sim/trade.test.ts`
- Modify: `src/sim/game.ts` (`GameState.trade`, `newGame`), `src/sim/commands.ts` (the trade commands join
  `Command`, `commandRefusal`, `applyCommand`), `src/sim/economy-state.ts` (`Ledger.gold.routes`),
  `src/sim/index.ts`

**Interfaces:**
- Consumes: Task 1's rules; 8a's `relationOf`, `wholePoints`, `hasTreaty`, `targetProblem`; Phase 7's
  `monthOfTax(state, rules, country)` (in `event-effects.ts`).
- Produces (in `src/sim/trade.ts`):

```ts
/** Why a route moved less than its capacity on its last day: the first limit that bit. */
export type RouteLimit = 'spare' | 'wants' | 'gold'
/** Why a route can't run: no path, the partner refuses (relationship), or an embargo either way. */
export type RouteBlock = 'noPath' | 'refuses' | 'embargo'
export interface RouteMonth {
  /** Units moved (≥ 0), the gold paid or received (signed for the route's owner) and its tariff. */
  moved: Fixed
  gold: Fixed
  tariff: Fixed
}
interface RouteBase {
  id: string
  owner: string
  merchants: number
  /** Trade relationship, Fixed points 0..100. */
  relationship: Fixed
  /** Stopped by the owner's command. */
  stopped: boolean
  since: number
  month: RouteMonth
  lastMonth: RouteMonth | null
  /** The limit that bit on the last day it ran; null when it moved its capacity or hasn't run. */
  limit: RouteLimit | null
}
export type Route =
  | (RouteBase & { kind: 'international'; partner: string; good: TradeGood; direction: 'buy' | 'sell' })
  | (RouteBase & { kind: 'domestic'; province: string })
export interface TradeState {
  /** In opening order: the order they run in. */
  routes: readonly Route[]
  /** The next route's number: route IDs are `route-<n>`. */
  next: number
}
export function merchantsOf(state: GameState, rules: GameRules, country: string): { total: number; working: number }
/** How `from` reaches `to`: by land when it can, else by sea, else null. */
export function routePath(state: GameState, rules: GameRules, from: string, to: string): 'land' | 'sea' | null
/** Why an international route between them can't run now, or null. Checked in the order embargo, refuses, noPath. */
export function routeBlock(state: GameState, rules: GameRules, owner: string, partner: string): RouteBlock | null
export function isActive(state: GameState, rules: GameRules, route: Route): boolean
/** Gold an international route costs to open: max(monthOfTax × monthsOfTax, minGold); domestic: × domesticShare. */
export function openingCost(state: GameState, rules: GameRules, country: string, kind: Route['kind']): Fixed
/** Merchants over the total come off the newest routes first; a route left with none is closed. */
export function fitMerchants(state: GameState, rules: GameRules): GameState
```

- Produces (in `src/sim/trade-commands.ts`):

```ts
export type TradeCommand =
  | { type: 'openRoute'; partner: string; good: TradeGood; direction: 'buy' | 'sell' }
  | { type: 'openDomesticRoute'; province: string }
  | { type: 'routeAction'; route: string; action: 'stop' | 'resume' | 'close' | 'addMerchant' | 'removeMerchant' }
export function isTradeCommand(command: { type: string }): command is TradeCommand
export function tradeRefusal(state: GameState, rules: GameRules, country: string, command: TradeCommand): Refusal | null
export function applyTradeCommand(state: GameState, rules: GameRules, country: string, command: TradeCommand): GameState
```

- `GameState` gains `trade: TradeState` (`{ routes: [], next: 1 }` at the start). `Ledger.gold` gains
  `routes: Fixed` (the opening costs, ≤ 0).
- **Land path:** a search over `ProvinceRules.neighbors` from any province of `from` to any of `to`, entering
  only provinces owned by `from`, `to`, no one, or a country whose relationship with `from` is at least
  `acceptBelow` in whole points. **Sea path:** a province of each with a building whose effects have `port`,
  sharing one of `waters`.
- **Refusals**, each a key with its English (in this order for `openRoute`): unknown or self (8a's
  `targetProblem`), `ui.trade.unknownGood`, `ui.trade.alreadyOpen` "Already trading this", `ui.trade.noMerchant`
  "No free merchant", `ui.trade.embargo` "An embargo stands between us", `ui.trade.refuses` "{country} won't
  trade: relationship must be {value} or more", `ui.trade.noPath` "No land or sea path to {country}",
  `ui.trade.needGold` "Not enough gold". `openDomesticRoute`: `ui.build.notYours`, `alreadyOpen`, `noMerchant`,
  `needGold`. `routeAction`: `ui.trade.noRoute` (unknown, or another country's), `ui.trade.alreadyStopped`,
  `ui.trade.notStopped`, `noMerchant` (add), `ui.trade.lastMerchant` "A route needs a merchant; close it
  instead" (remove).
- Opening a route pays its cost (gold and `month.gold.routes`), starts it with 1 merchant at relationship
  `start`, `stopped: false`, empty month. Closing removes it (merchants free at once); reopening pays again.

- [ ] **Step 1: Write the failing tests** in `src/sim/trade.test.ts` (test rules unless named):

```ts
test('merchants come from the buildings', () => {
  // withBuildings(newGame(…), 'a', ['merchant_guild']) and 'e' ['trading_port'] → { total: 3, working: 0 }
})
test('a land path runs through friendly or unowned land, never past a country under 30', () => {
  // north → south through d (unowned): 'land'
  // d given to east (withRules), north–east 20 → null; at 30 → 'land'
})
test('a sea path needs a trading port on the same water at each end', () => {
  // withHarbour: north → east 'sea'; without f's port → null
})
test('land wins when both are open', …)
test('opening a route pays a month of tax, never under 10 gold, and uses a merchant', () => {
  // north with a guild opens { partner: 'south', good: 'food', direction: 'sell' }:
  // gold falls by openingCost, month.gold.routes equals it, the route has 1 merchant at fixed(20)
})
test('a domestic route costs half', …)
test('every odd trade command is refused with its reason, and the state is unchanged', () => {
  // self, unknown country, unknown good, no merchant, already open, embargo (either way), relationship 29,
  // no path, not enough gold, a domestic route abroad, a route ID that isn't ours, removing the last merchant
})
test('merchants are added and removed, never past the total', …)
test('stop, resume and close', …) // close frees the merchant; reopening pays again
test('losing a building takes merchants off the newest routes', () => {
  // 2 routes, 1 merchant each, from a guild (2); the guild lost → both closed… with a port (1) kept:
  // the newer closes, the older keeps its merchant; working ≤ total
})
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/sim/trade.test.ts`, FAIL.

- [ ] **Step 3: Implement** `trade.ts`, `trade-commands.ts` and the dispatch in `commands.ts` (as
  `isDiplomacyCommand` is dispatched). `fitMerchants` is called by `tradeDay` in Task 3; this task tests it
  directly.

- [ ] **Step 4: Run** `pnpm exec vitest run src/sim && pnpm typecheck` — PASS.

- [ ] **Step 5: Commit** — `feat(sim): trade routes, merchants and paths, opened and closed by command`.

---

### Task 3: The day's trade

**Files:**
- Create: `src/sim/trade-day.ts`, `src/sim/trade-day.test.ts`
- Modify: `src/sim/game.ts` (`advanceDay`), `src/sim/economy-state.ts` (`Ledger` lines,
  `CountryState.luxuriesToday`), `src/sim/economy-day.ts` (sets `luxuriesToday`), `src/sim/advisors.ts`
  (`advisorEffects` gains `trade`), `src/sim/dynasty.ts` (`rulerEffects` gains `trade`), `src/sim/index.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  - `Ledger.gold` gains `trade` (paid or received for goods) and `tariffs` (≥ 0); `food`, `minerals`, `goods`
    and `equipment` each gain `trade`. `Ledger` gains `luxuriesBought: Fixed`, `luxuriesSold: Fixed` and
    `luxuriesFrom: readonly string[]` (the countries luxuries were bought from this month, once each).
  - `CountryState` gains `luxuriesToday: { made: Fixed; wanted: Fixed; sold: Fixed; bought: Fixed }`, set by
    `runEconomyDay` (sold and bought 0) and added to by `tradeDay`.
  - In `src/sim/trade-day.ts`:

```ts
/** The day's trade bonus of a country and its causes, as ratios: guild, Chief of Commerce, ruler. */
export function tradeBonus(state: GameState, rules: GameRules, country: string): { guild: Fixed; advisor: Fixed; ruler: Fixed; total: Fixed }
/** A route's gold's worth a day: merchantGoldPerMonth × merchants × relationship ÷ 100 ÷ the month's days. */
export function dailyCapacity(state: GameState, rules: GameRules, route: Route): Fixed
/** Every route's day, in opening order, after fitMerchants. Domestic routes move nothing. */
export function tradeDay(state: GameState, rules: GameRules): GameState
/** The 1st: each route grows or declines and its month becomes last month. */
export function closeTrade(state: GameState, rules: GameRules): GameState
/** Next month's growth of an active route (Fixed points). */
export function routeGrowth(state: GameState, rules: GameRules, route: Route): Fixed
```

- **What moves** (units) is the least of: the capacity ÷ the good's value; what the seller can spare (food
  above `spareAboveDays` × its daily demand; goods, minerals and equipment its stock; luxuries
  `made − sold` today); what the buyer wants (the owner buying: no limit; a partner buying food: up to
  `wantedUpToDays` × its demand in store; luxuries: its unmet demand today ÷ `foreignWeight`; anything else:
  no limit); and what the buyer can pay ÷ the value (the owner: gold above 0; a partner: gold above
  `reserveMonthsOfTax` × its `monthOfTax`). Units round down so the value never exceeds what the buyer can
  pay. The first limit that bit, in the order spare, wants, gold, becomes the route's `limit`.
- **Money:** value = units × the good's value; the buyer pays it to the seller (`gold.trade` both sides);
  each side earns `value × tariff × (1 + its tradeBonus.total)` (`gold.tariffs`). Goods move between stocks
  on `<stock>.trade`; luxuries add to the buyer's `luxuriesBought` (and `luxuriesToday.bought`, and the
  seller to `luxuriesFrom`) and to the seller's `luxuriesSold` (and `luxuriesToday.sold`). The route's
  `month` records units, the owner's signed gold and the owner's tariff.
- **Growth on the 1st:** an active route grows `(growth + growthPerMore × (merchants − 1)) × (1 + guild's
  growthBonus + customsUnion when the two have one, the Federation included)`, up to 100; a route that is
  not active declines `decline`, down to 0. Domestic routes grow by the guild only.
- **The day:** `advanceDay` becomes `advanceConstruction(tradeDay(runEconomyDay(state)))`, then on the 1st
  `closeTrade` runs right after `closeMonth`. Update `advanceDay`'s doc comment.

- [ ] **Step 1: Write the failing tests** in `src/sim/trade-day.test.ts` (test rules; north buys from or
  sells to south unless named):

```ts
test('a route moves its capacity, spread over the month', () => {
  // 1 merchant at relationship 20, 30-day month: 15 × 0.2 / 30 = 0.1 gold a day → 2 food (value 0.05)
})
test('the seller spares food above 60 days; a partner wants food up to 90 days', …)
  // limits 'spare' and 'wants' recorded on the route
test('a buyer pays no more than it can spare, to the millionth', () => {
  // north buying minerals with 0.000_3 gold: moves floor(…) units, gold ≥ 0
  // south selling to north at its reserve + 1 millionth: south's gold never under its reserve; limit 'gold'
})
test('both sides pay and earn on their ledgers, tariffs raised by the bonuses', () => {
  // value v: north gold.trade −v, south +v; tariffs 10% each; north with a guild and a mercantilist ruler:
  // 10% × (1 + 20% + 15%); a regency gives no ruler bonus
})
test('routes share a stock in the order they were opened', …)
test('an embargo stops every route between them; lifting it lets them resume', …)
test('a blocked route stops and resumes by itself; a stopped one waits', …)
test('the trade relationship grows by merchants, the guild and a customs union, and declines when stopped', () => {
  // 1 merchant: +1; 3 merchants: +2; with a guild: ×1.2; with a customs union: ×1.5 more; caps at 100
  // stopped: −1 a month, floors at 0
})
test('the month rolls over on the 1st', …) // route.lastMonth holds last month's moved, gold and tariff
test('ledgers add up over a year of trade, for the player and every partner', () => {
  // withHarbour, routes of every good both ways, runDays 365: for every country and stock, the sum of each
  // month's lines equals the stock's change over that month (check each 1st), and no stock is ever < 0
})
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/sim/trade-day.test.ts`, FAIL.

- [ ] **Step 3: Implement** the ledger lines (`emptyLedger`, `structuredLedger`), `luxuriesToday`,
  `advisorEffects.trade` (`tradePerStat × stat`), `rulerEffects.trade` (the trait's; 0 in a regency),
  `trade-day.ts` and the calls in `advanceDay`.

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck` — PASS (existing ledger tests too: new lines are 0 without
  routes).

- [ ] **Step 5: Commit** — `feat(sim): routes move goods for gold each day, earn tariffs and grow their trade relationship`.

---

### Task 4: Domestic routes and foreign luxuries

**Files:**
- Modify: `src/sim/province-output.ts` (the domestic route's tax bonus), `src/sim/construction.ts` (its
  construction help), `src/sim/stability.ts` (`luxuriesShare`, the variety cause), `src/sim/economy-state.ts`
  (`StabilityRecord.causes.variety`), callers of `luxuriesShare`, `src/sim/index.ts`
- Test: `src/sim/trade-day.test.ts` (or a new `src/sim/trade-effects.test.ts`), `src/sim/stability.test.ts`,
  `src/sim/construction.test.ts`, `src/sim/province-output.test.ts`

**Interfaces:**
- Consumes: Task 3's ledger lines.
- Produces:

```ts
/** Last month's share of luxury demand met, 0..ONE: (made − sold + foreignWeight × bought) ÷ wanted. */
export function luxuriesShare(ledger: Ledger | null, foreignWeight: Fixed): Fixed
/** The foreign countries luxuries were bought from in `ledger`'s month. */
export function luxuryVariety(ledger: Ledger | null): number
/** An active domestic route's goods a day for construction in `key`: its daily capacity ÷ the goods value; 0 for none. */
export function domesticGoods(state: GameState, rules: GameRules, key: string): Fixed
```

- `ProvinceOutput` gains `domesticTax: Fixed` (the +5% as a ratio while an active domestic route runs there;
  added beside the other tax bonuses) so the province panel can show it. The tax bonus adds
  `variety.tax × variety × share` to the luxury part.
- `constructionSpeed` counts `domesticGoods` with the province's own goods (for speed only; no stock moves).
- `stabilityTarget`'s causes gain `variety: variety.stability × variety × share` (a separate cause, outside
  the luxury cause's cap).

- [ ] **Step 1: Write the failing tests:**

```ts
test('a domestic route gives its province +5% tax while active', …)    // stopped: none
test('a domestic route speeds its province's construction, adding no goods', …)
  // constructionSpeed rises by domesticGoods / goodsPerSpeed; stock.goods unchanged by it
test('foreign luxuries count 1.5x toward demand', () => {
  // ledger made 10, bought 10, wanted 50 → share (10 + 15) / 50 = 50%
})
test('luxuries sold leave the seller\'s supply; a partner buys only what it lacks', () => {
  // north sells luxuries: north's share falls by sold; south with demand met: route moves 0, limit 'wants'
})
test('each foreign country bought from adds +1 to the target and +1% to the tax bonus, scaled by the share', () => {
  // bought from east and south, share 50%: causes.variety fixed(1); tax bonus +1% (2 × 1% × 50%)
  // the luxury cause stays capped at its Phase 6 value; domestic luxuries add no variety
})
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/sim`, FAIL.

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck` — PASS.

- [ ] **Step 5: Commit** — `feat(sim): domestic routes lift tax and construction; foreign luxuries count more and add variety`.

---

### Task 5: Views: the Trade panel, the tooltips, advisors and traits

**Files:**
- Create: `src/ui/trade-view.ts`, `src/ui/trade-view.test.ts`
- Modify: `src/ui/economy-view.ts` (trade lines in the stock tooltips, bought and sold in the luxuries
  tooltip, the province's domestic trade tax line), `src/ui/stability-view.ts` (the variety cause),
  `src/ui/advisors-view.ts` (the commerce bonus), `src/ui/family-view.ts` (the trait's trade row),
  `src/ui/ui-state.ts` (`TradeDraft`, `UiState.tradeDraft`, `UiEvent` `tradeDraft`), `src/ui/text-keys.ts`,
  `content/base/localization/en/ui.yaml`
- Test: `src/ui/trade-view.test.ts`, `src/ui/economy-view.test.ts`, `src/ui/stability-view.test.ts`,
  `src/ui/family-view.test.ts`, `src/ui/advisors-view.test.ts`, `src/ui/ui-state.test.ts`

**Interfaces:**
- Consumes: Tasks 2-4.
- Produces:

```ts
// src/ui/ui-state.ts
export type TradeDraft =
  | { kind: 'international'; partner: string | null; good: TradeGood; direction: 'buy' | 'sell' }
  | { kind: 'domestic'; province: string }
// UiState.tradeDraft: TradeDraft (initially international, partner null, food, buy)
// UiEvent { type: 'tradeDraft'; draft: TradeDraft } — replaces the draft

// src/ui/trade-view.ts
export interface RouteRow {
  id: string
  /** "Leon" or "Kivela". */
  name: string
  /** "Buy luxuries", "Sell food" or "Domestic". */
  what: string
  /** "2 merchants". */
  merchants: string
  /** "Trade relationship 34 → 41 gold a month" (the capacity at today's relationship). */
  relationship: string
  /** Last month's lines: "Luxuries +62, Gold −6, Tariff +1"; domestic: "Tax +5%"; '' before a month ends. */
  lastMonth: string
  /** Why it moved less than its capacity, or why it is blocked, or "Stopped"; null when it runs full. */
  note: string | null
  actions: readonly TradeAction[]   // stop or resume, close, add and remove merchant
}
export interface TradeAction { label: string; command: Command; disabled: string | null; tooltip: string; testId: string }
export interface TradeView {
  /** "Merchants 3 of 3 working". */
  merchants: string
  routes: readonly RouteRow[]
  newRoute: {
    partners: readonly { value: string; label: string }[] // country IDs, then "province:<key>" as "Domestic: Kivela"
    goods: readonly { value: TradeGood; label: string }[]
    draft: TradeDraft                                      // the partner filled in with the first when null
    /** "Open (−26 gold)". */
    open: TradeAction
  }
}
export function tradeView(game: GameState, rules: GameRules, player: string, text: Text, draft: TradeDraft): TradeView
/** The map's trade lines and domestic provinces, for the Trade routes mode. */
export function tradeLines(game: GameState, rules: GameRules, player: string): { routes: readonly { partner: string; active: boolean }[]; domestic: readonly string[] }
```

- Test IDs: `trade-route-<id>`, `trade-stop-<id>`, `trade-resume-<id>`, `trade-close-<id>`,
  `trade-add-merchant-<id>`, `trade-remove-merchant-<id>`, `trade-open`.
- Notes, from the route's `limit` or block (English): spare as seller partner "{country} has none to spare",
  as seller owner "We have none to spare"; wants "{country} has all the {good} it needs"; gold as buyer
  partner "{country} can't pay", as buyer owner "Not enough gold"; blocked "No land or sea path to
  {country}", "{country} won't trade: relationship must be 30 or more", "An embargo stands between us";
  stopped "Stopped".
- Tooltip lines: gold "Trade", "Tariffs", "Routes opened"; food, minerals, goods, equipment "Trade";
  luxuries rows "Bought abroad" (with "counts 1.5x" in the label) and "Sold abroad"; stability "Foreign
  luxuries from {count} countries" (plural); the province tax "Domestic trade +5%"; the commerce advisor
  "Trade income +8%"; the trait row "Trade income +15%" with no muted note. Each tooltip that names a trade
  term links its wiki article (`trade`, `trade-routes`, `merchants`).

- [ ] **Step 1: Write the failing view tests** (base content, as Seirone, its port giving 1 merchant):

```ts
test('the trade view counts merchants and lists routes', …)
  // 'Merchants 0 of 1 working'; after opening a luxury route to Leon: 'Merchants 1 of 1 working', one row
test('a route row says what it moves, its relationship and why it moved less', …)
  // 'Buy luxuries', 'Trade relationship 20 → 3 gold a month'; after a day the note from its limit
test('the Open button names the cost and greys with the reason for the draft', …)
  // draft leon/luxuries/buy → `Open (−${whole openingCost} gold)` enabled (about 26 at the start);
  // draft gorvana → greyed 'No land or sea path to Gorvana'
  // with no free merchant → 'No free merchant'
test('the partner list offers every other country, then each of our provinces as domestic', …)
test('the gold tooltip shows routes opened, trade and tariffs', …)
test('the luxuries tooltip shows bought and sold', …)
test('the stability tooltip shows variety', …)
test('the trade lines follow the routes', …) // active true; stopped false; domestic province listed
// ui-state.test.ts: 'a trade draft replaces the last one'
// family-view.test.ts: the Mercantilist's row 'Trade income +15%' with no muted note
// advisors-view.test.ts: the commerce chief's bonus 'Trade income +8%' at stat 2
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/ui`, FAIL.

- [ ] **Step 3: Implement** the views and the text.

- [ ] **Step 4: Run** `pnpm test` — PASS (the English-keys test included).

- [ ] **Step 5: Commit** — `feat(ui): trade routes, merchants and trade lines in the tooltips, as views`.

---

### Task 6: The Trade panel and the Trade routes map mode

**Files:**
- Create: `src/ui/TradePanel.tsx`, `src/ui/TradePanel.test.tsx`
- Modify: `src/ui/App.tsx`, `src/ui/action-info.ts` (F3 no longer "coming"), `src/ui/BottomBar.tsx` (the
  mode enabled, its legend line in the tooltip), `src/ui/ui-state.ts` (`'mapMode.tradeRoutes' →
  'tradeRoutes'`), `src/ui/MapView.tsx` (a `trade` prop), `src/render/map-modes.ts` (`'tradeRoutes'`, the
  domestic highlight, `dashes`), `src/render/map-renderer.ts` (`setTradeRoutes`), `src/ui/global.css`
- Test: `src/ui/TradePanel.test.tsx`, `src/ui/App.test.tsx`, `src/ui/ui-state.test.ts`,
  `src/ui/action-info.test.ts`, `src/ui/BottomBar.test.tsx`, `src/render/map-modes.test.ts`

**Interfaces:**
- Consumes: Task 5's views.
- Produces:
  - `TradePanel({ view, onDraft(draft), onCommand(command), onClose })` with test IDs `trade-panel`,
    `trade-merchants`, `trade-partner` (a select), `trade-good` (a select, hidden for a domestic draft),
    `trade-direction-buy` and `trade-direction-sell` (pressed buttons), and the action IDs from Task 5.
  - `MapModeId` gains `'tradeRoutes'`. `provinceColor` in that mode: political colors, a domestic route's
    province `DOMESTIC_ROUTE` (a gold, `0xe0b040`).
  - `export function dashes(from: Point, to: Point, dash: number, gap: number): [Point, Point][]` in
    `map-modes.ts`: the segments of a dashed line, the last one cut at `to`.
  - `MapRenderer.setTradeRoutes(lines: readonly { from: Point; to: Point; active: boolean }[], domestic:
    ReadonlySet<number>)`: draws the lines (capital centre to capital centre) only in that mode, solid when
    active, dashed when not, at a fixed screen width (redrawn on zoom, as the selection outline is).

- [ ] **Step 1: Write the failing component tests:**

```ts
// TradePanel.test.tsx
test('choosing a partner, good and direction sends the draft', …)  // onDraft({ kind: 'international', … })
test('a route\'s buttons send their commands; a greyed one says why', …)
// App.test.tsx
test('T opens the Trade panel; opening a route lists it and takes its cost', …)
// ui-state.test.ts: 'F3 switches to the trade routes map mode'
// action-info.test.ts: only F4 (naval dominance) is still coming
// map-modes.test.ts: 'the trade routes mode keeps political colors and lights domestic provinces';
//   'dashes cut a line into segments ending at its end'
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/ui src/render`, FAIL.

- [ ] **Step 3: Implement** the panel (styled as the Diplomacy panel), the wiring (App keeps `tradeDraft` in
  `UiState`, passes `tradeLines` mapped to capital centres and province numbers to the map, memoized on a
  signature of route IDs and their active flags), the renderer method and the styles.

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint` — PASS.

- [ ] **Step 5: Commit** — `feat(ui): the Trade panel and the Trade routes map mode`.

---

### Task 7: Wiki, docs and the end-to-end test

**Files:**
- Create: `content/base/wiki/en/trade.md`, `trade-routes.md`, `merchants.md`, `tests/e2e/trade.spec.ts`
- Modify: `content/base/wiki/topics.json` (topic `trade` after `diplomacy`) and its English name,
  `content/base/wiki/en/buildings.md` (the two buildings), `luxuries.md` (foreign luxuries, variety),
  `gold-and-tax.md` (trade lines, domestic trade), `advisors.md` (the Chief of Commerce),
  `rulers-and-traits.md` (trade in force), `map-modes.md` (F3), `panels-and-menu.md` (T),
  `src/data/content/base-pack.test.ts` (the article order), `docs/design/09-trade.md` ("As built in Phase
  8b" with the values), `04-resources-economy.md` (foreign luxuries, trade lines), `05-buildings.md` (the two
  buildings), `06-government.md` (the commerce chief), `07-leaders-succession.md` (trait trade in force),
  `17-ui-controls.md` (the panel, F3), `open-questions.md` (Seirone's food surplus on the tuning list),
  `roadmap.md` (Phase 8 built: 8b 2026-12-07 or the day it lands)

- [ ] **Step 1: Write the e2e test** `tests/e2e/trade.spec.ts`:

```ts
test('opening a route lists it in the Trade panel and the gold tooltip', async () => {
  await page.keyboard.press('t')
  await expect(page.getByTestId('trade-merchants')).toContainText('0 of 1')
  await page.getByTestId('trade-partner').selectOption('leon')
  await page.getByTestId('trade-good').selectOption('luxuries')
  await page.getByTestId('trade-direction-buy').click()
  await page.getByTestId('trade-open').click()
  await expect(page.getByTestId('trade-merchants')).toContainText('1 of 1')
  // a trade-route-… row names Leon and 'Buy luxuries'
  // hovering stat-gold shows 'Routes opened'
})
test('F3 shows the trade routes', …) // the Trade routes button is pressed
```

- [ ] **Step 2: Build and run it**

Run: `pnpm build:e2e && pnpm exec playwright test tests/e2e/trade.spec.ts`
Expected: PASS (the UI was built in Task 6; if it fails, debug the UI, not the test's intent).

- [ ] **Step 3: Write the wiki articles** (Trade: what routes do, buy and sell, values, tariffs, who buys
  what, foreign luxuries and variety, embargoes and customs unions; Trade routes: land and sea paths, the 30
  rule, opening cost, capacity, the trade relationship and its growth, stopping and closing, domestic
  routes; Merchants: the Merchant guild and trading ports, adding and removing merchants, losing a building)
  and update the others listed. Every link and placeholder is checked by the base-pack test.

- [ ] **Step 4: Update the design docs** listed above.

- [ ] **Step 5: Run every check**

Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`
Expected: all PASS.

- [ ] **Step 6: Commit** — `docs: trade, trade routes and merchants in the wiki and design docs`.
