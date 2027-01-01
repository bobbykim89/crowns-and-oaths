# Phase 20b, first PR: luxuries and partners — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Some provinces make a luxury of their own, large countries trade on worse terms, goods can go on overland from a friendly port, and the AI keeps cargo ships and trades luxuries, so small kingdoms can live by trade.

**Architecture:**
- **The map** says which province has which luxury. `province-output.ts` makes it, and the day's luxuries remember their kinds.
- **`src/sim/deals.ts`** (new) works out what one country pays another: the partner's price, dearer for rare kinds, worse for large countries. The trade day, the forecast, the AI and the panel all read it.
- **`trade.ts`** finds the landing port, and `sea-paths.ts` sails to it.
- **The AI** changes in `ai-navy.ts` (cargo ships), `ai-route-value.ts` and `ai-trade.ts` (routes) and `ai-economy.ts` (guilds).

**Tech Stack:** TypeScript, Vitest, Playwright, Zod (via `src/data/zod.ts`), React views fed by `src/ui/*-view.ts`, PixiJS map modes, fixed point (`ONE = 1e6`).

**Spec:** [docs/superpowers/specs/2026-12-31-phase-20b-luxuries-and-partners-design.md](../specs/2026-12-31-phase-20b-luxuries-and-partners-design.md)

**Not in this plan:** middleman routes, and the two leftover fixes on `phase-20b/luxury-merchants` and `phase-20b/payback-once`. They are the second PR, with a plan of its own.

## Global Constraints

- **Branch:** `phase-20b/luxuries-and-partners`.
- **Headless sim:** `src/sim` imports nothing from render, ui, input, app or data, and never calls `Math.random`.
- **Zod:** import `z` from `src/data/zod.ts`.
- **Text:** every visible string goes through a key in `content/base/localization/en/` named in `src/ui/text-keys.ts`.
- **TDD:** write each failing test first and watch it fail.
- **Tuning lives in JSON:**
  - `common/luxuries.json` (new): `guildPerDay` 15, and `kinds`, each an `id` and a map `color`;
  - `trade.json`: `luxuries` `{ rareWeight: 1.5, rarePricePercent: 50, variety }` (`foreignWeight` goes), `large` `{ provinces: 25, percent: 25, friendlyFrom: 60 }`;
  - `ai.json` `economy`: `luxuryBudgetPercent` 25, `shipMonths` 24, `shipsPerThink` 2.
- **The 18 kinds:** `wool`, `fine_woods`, `whale_meat`, `spices`, `dyes`, `exotic_animals`, `silk`, `tea`, `ceramics`, `silver`, `coffee`, `chocolate`, `glassware`, `wine`, `date_palm`, `jewelry`, `clockworks`, `furs`.
- **A province's luxury** is one of the spec's 49, copied from its table exactly.
- **Rare** means the buyer doesn't make that kind at home that day. Plain luxuries are never rare.
- **Saves:** an older save loads with every new field filled in, in `withFieldsAdded`.
- **Checks:** never relax an existing soak check or speed limit (a year in under 2.5 s). If one fails, or a new target can't be met by tuning, stop and ask the developer. A pinned number that moves because guilds make more (such as the world's luxuries at the start) is updated, and named in the commit.
- **E2E** always runs on the virtual screen: `pnpm test:e2e:hidden`, after the unit tests, not beside them.
- **Before any push:** the full ready check and the ten-seed soak. Ask the developer before pushing.
- **Commits** end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. **An older save,** loaded mid-month with routes carrying luxuries: the day runs without NaN, its bought luxuries still count toward last month's want, and no country ID is shown as a kind (Task 2).
2. **A new game, paused on its first day:** rare kinds, large countries' terms, prices and forecasts are right before any day has run (Tasks 2 and 3).
3. **A country that crosses 25 provinces, or a relationship that crosses 60, mid-month:** the price holds until the 1st, and the forecast shows what the route will really pay (Task 3).
4. **A landing port lost, blockaded by war, or whose owner's relationship drops below 30** while a convoy guards the route: the route takes another port or stops with "no path", and nothing crashes (Task 4).
5. **An AI too poor, or with no shipyard, for ships:** it doesn't open, close and reopen the same sea route month after month (Task 5).

---

### Task 1: Luxury provinces

**Files:**
- Create: `content/base/common/luxuries.json`, `src/data/content/luxury-content.ts`, `src/data/content/luxury-content.test.ts`, `content/base/localization/en/luxuries.yaml`
- Modify: `content/base/map/provinces.json`, `src/data/content/{schemas,load-map,load-content,game-map,test-pack}.ts`
- Modify: `src/sim/{economy-rules,game,province-output,market,economy-day,economy-state,test-rules}.ts`, `src/data/saves/save-file.ts`
- Test: `src/sim/province-output.test.ts`, `src/sim/economy-day.test.ts`, `src/data/content/base-pack.test.ts`, `src/data/saves/save-file.test.ts`

**Interfaces:**
- Produces:
  - `provinces.json`: an optional `luxury` (a kind's ID) on a land province. `ProvinceRules.luxury: string | null`, and the same on the map's `Province`.
  - `GameRules.luxuries: { guildPerDay: Fixed; kinds: readonly string[] }`, and `GameMap.luxuries: readonly { id: string; name: string; color: string }[]`. The text key is `luxury.<id>.name`.
  - `ProvinceOutput.ownLuxury: { kind: string; made: Fixed } | null`: what its first working guild makes of its kind. It is included in `luxuries`.
  - `CountryState.luxuriesToday` gains `kinds: Readonly<Record<string, Fixed>>`, today's units by kind. `made` less their sum is plain.
  - `Ledger.luxuriesOwn: Fixed`: the units of its own kinds made this month.

**Rule:** in a province with a luxury, the first working building with `luxuriesPerDay` makes `guildPerDay` instead of its own figure, before staffing, stability and the faction's bonus. Its minerals' extra stays as it is, and is plain.

- [ ] **Step 1: Write the failing tests**

```ts
// province-output.test.ts, on test rules with luxury 'spices' on a
test('a guild on a luxury province makes 15 a day of its kind', ...)
  // one guild: luxuries fixed(15), ownLuxury { kind: 'spices', made: fixed(15) }, guild.luxuries still fixed(5)
test('only the first guild there makes the luxury', ...)          // two guilds: luxuries fixed(20), ownLuxury.made fixed(15)
test('a half-staffed guild makes half of it', ...)                // ownLuxury.made fixed(7.5)
test('a luxury province with no guild makes none, and a guild elsewhere is plain', ...) // ownLuxury null
// economy-day.test.ts
test("the day's luxuries keep their kinds, and the month counts its own", ...)
  // guilds on a (spices) and b (plain): luxuriesToday.made fixed(20), kinds { spices: fixed(15) }, month.luxuriesOwn fixed(15)
test('before a day has run, the first day gives the same kinds', ...) // withLuxuries(newGame) vs. the state after one day
// luxury-content.test.ts
test('a province with an unknown luxury, or one at sea, is reported', ...)
  // "map/provinces.json: provinces.0.luxury: unknown luxury "salt"", "only land provinces have a luxury"
test('a duplicate kind is reported', ...)
// base-pack.test.ts
test('the luxury provinces are the spec\'s 49', ...)              // the whole table: province ID → kind, and the owner's count
```

Add to `save-file.test.ts`: `'a save from before luxury provinces loads with no kinds, and its next day runs'`.

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/province-output.test.ts src/sim/economy-day.test.ts src/data/content/luxury-content.test.ts src/data/content/base-pack.test.ts src/data/saves/save-file.test.ts`
Expected: FAIL (`ownLuxury` undefined; `luxury-content` not found).

- [ ] **Step 3: Implement.** Keep `provinces.json` one entry per line. Older saves get `kinds: {}` and `luxuriesOwn: 0`.

- [ ] **Step 4: Run the whole suite**

Run: `pnpm test && pnpm typecheck`
Expected: PASS, after updating pinned luxury figures at the start.

- [ ] **Step 5: Commit** — `feat: some provinces have a luxury of their own`

### Task 2: Rare kinds

**Files:**
- Create: `src/sim/deals.ts`, `src/sim/deals.test.ts`
- Modify: `content/base/common/trade.json`, `src/data/content/{trade-content,test-pack}.ts`, `src/sim/{trade-rules,market,economy-state,economy-day,needs,stability,markets,trade-day,forecast,ai-route-value,ai-trade,ai-economy,index,test-rules}.ts`, `src/data/saves/save-file.ts`
- Modify: `src/ui/{trade-view,economy-view,stability-view}.ts`, only where they read what changes here
- Test: `src/sim/{market,stability,trade-day,forecast}.test.ts`, `src/data/saves/save-file.test.ts`

**Interfaces:**
- Consumes: `luxuriesToday.kinds` (Task 1).
- Produces, in `deals.ts`:
  - `rareKinds(state, rules, seller, buyer): readonly string[]`: the kinds the seller makes today and the buyer doesn't;
  - `rareShare(state, rules, seller, buyer): Fixed`: their units ÷ all the seller made today, 0 when it made none;
  - `luxuryWorth(state, rules, seller, buyer): Fixed`: `ONE + (rareWeight − ONE) × rareShare`, what a unit counts toward the buyer's want;
  - `dealPrice(state, rules, seller, buyer, good: TradeGood, at: string): Fixed`: `priceOf(at)` × the deal's factor, at least 1. `at` is the route's partner. For now the factor is `ONE + rarePrice × rareShare` for luxuries, else `ONE`.
- `TradeRules.luxuries`: `{ rareWeight: Fixed; rarePrice: Fixed; variety }`.
- `luxuriesToday` gains `worth: Fixed`, what today's bought units count for. `Ledger` gains `luxuriesWorth: Fixed`, and `luxuryKinds: readonly string[]` replaces `luxuriesFrom`.
- `wantOf` and `monthNeed` for luxuries take the seller: `wantOf(state, rules, country, good, here?, seller?: string)` gives the unmet want ÷ `luxuryWorth`, or in units worth one each with no seller.
- `needsMet(ledger)`, `luxuriesShare(ledger)` lose their weight: both read `made − sold + luxuriesWorth`. So do `luxuriesFactor`, `guildLuxuriesWorth` and `economyOutlook`.
- Every reader of a route's price moves from `priceOf(partner)` to `dealPrice`: `trade-day.ts:220`, `forecast.ts:244`, `ai-trade.ts:184`, `ai-route-value.ts:70` and `:210`, `trade-view.ts:223` and `:242`. A country's own price (`ownWorth`) stays `priceOf`, times `luxuryWorth` for luxuries.

- [ ] **Step 1: Write the failing tests**

```ts
// deals.test.ts: north makes 15 spices and 5 plain a day
test('what a buyer does not make is rare to it, and plain luxuries never are', ...)
  // rareKinds ['spices'], rareShare fixed(0.75), luxuryWorth fixed(1.375), factor 1.375
test('a kind the buyer makes too is not rare', ...)              // south makes 1 spices: share 0, worth ONE, price unchanged
test('before a day has run, rare kinds come from the first day', ...)
// trade-day.test.ts
test('a rare luxury fills more of the want and costs more', ...)
  // all rare, south wants 15 and makes none: moves at most 10; cost units × price × 1.5; month.luxuriesWorth = 1.5 × bought
test('a plain foreign luxury counts once at the normal price', ...)
test('variety counts the rare kinds bought, once each', ...)     // two sellers of spices and one of dyes → luxuryKinds of 2
test('a route that moves nothing adds no kind', ...)
// forecast.test.ts
test("a luxuries route's forecast is what it then pays and moves", ...)  // first month vs. 30 days of tradeDay, within 1 unit
```

Add to `save-file.test.ts`: `'a save from before rare luxuries keeps last month\'s bought luxuries at 1.5 and starts variety again'` (`luxuriesWorth` = 1.5 × `luxuriesBought`, `luxuryKinds` = `[]`, for both ledgers; `luxuriesToday.worth` likewise).

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/deals.test.ts src/sim/trade-day.test.ts src/sim/forecast.test.ts src/data/saves/save-file.test.ts`
Expected: FAIL (`./deals` not found).

- [ ] **Step 3: Implement.** `deals.ts` imports from `market.ts`, never the other way: `wantOf` takes the worth from a small helper both can import if a cycle appears.

- [ ] **Step 4: Run the whole suite**

Run: `pnpm test && pnpm typecheck && pnpm lint`
Expected: PASS. Tests that bought plain luxuries at 1.5 change to 1.

- [ ] **Step 5: Commit** — `feat: a luxury the buyer can't make is rare: it costs more, counts more and adds variety`

### Task 3: Worse prices for large countries

**Files:**
- Modify: `content/base/common/trade.json`, `src/data/content/{trade-content,test-pack}.ts`, `src/sim/{trade-rules,deals,market,economy-state,test-rules}.ts`, `src/data/saves/save-file.ts`
- Test: `src/sim/{deals,trade-day}.test.ts`, `src/data/content/base-pack.test.ts`, `src/data/saves/save-file.test.ts`

**Interfaces:**
- Produces:
  - `TradeRules.large: { provinces: number; change: Fixed; friendlyFrom: number }`;
  - `CountryState.largeFriends: readonly string[] | null`: null for a country that isn't large, else the partners at `friendlyFrom` whole points or more. `withMonthPrices` sets it with the prices, on the 1st.
  - `largeTerms(state, rules, seller, buyer): { buyer: boolean; seller: boolean }` in `deals.ts`: which side is large and not a friend. While `prices` is null it's worked out from today's land and relations.
- `dealPrice`'s factor is multiplied by `ONE + change` when the buyer is on large terms, and by `ONE − change` when the seller is. For every good.

- [ ] **Step 1: Write the failing tests**

```ts
// deals.test.ts, with large.provinces lowered to 3 in the test rules
test('a large buyer pays 25% more and a large seller gets 25% less', ...)   // factors 1.25 and 0.75, whoever owns the route
test('two large countries feel both changes', ...)                          // 0.9375
test('a relationship of 60 ends it, and 59.9 does not', ...)
test('it stacks with a rare kind', ...)                                     // all rare, buyer large: 1.5 × 1.25
test('in a new game, before a day has run, the terms come from the start', ...)
test('it is set on the 1st and holds for the month', ...)
  // take a province on the 10th, crossing the line: same price until the next 1st, then changed; the same for the relationship
// base-pack.test.ts
test('Aidmir, Muberk and Leon start large, and nobody else', ...)
```

Add to `save-file.test.ts`: `'a save from before large countries loads with no terms, set on the next 1st'`.

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/deals.test.ts src/data/content/base-pack.test.ts src/data/saves/save-file.test.ts`
Expected: FAIL (`large` undefined).

- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** — `feat: large countries trade on worse terms with those who aren't friends`

### Task 4: Overland from a friendly port

**Files:**
- Modify: `src/sim/{trade,sea-paths,index}.ts`
- Test: `src/sim/trade.test.ts`, `src/sim/sea-paths.test.ts`, `src/sim/{pirates,operations}.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces:
  - `landingPorts(state, rules, from, to): readonly string[]` in `trade.ts`: trading ports of third countries on `from`'s waters, with a relationship of 30 or more and no war, from which land `from` may cross reaches `to`. In map order.
  - `routePath` still returns `'land' | 'sea' | null`, tried in the order direct sea, land, then `'sea'` through a landing port. So cargo, pirates, convoys, tariffs and research need no change.
  - `seaRouteZones(…): { from: string; zones: string[]; to: string; overland: boolean } | null`: `to` is the partner's port, or the landing port the fewest zones away (map order on a tie) with `overland` true.
- **The path cache** (`PATHS`) must know who `from` is at war with, as well as whom it trusts. Cache landing ports with the path.

- [ ] **Step 1: Write the failing tests**

```ts
// trade.test.ts, on a small map: north's port, a third country's port on the same water, and the partner inland behind it
test('goods land at a friendly port and go on overland', ...)         // routePath 'sea', landingPorts ['x'], routeBlock null
test('a direct sea path comes first, then land, then a landing port', ...)
test('a landing port needs a relationship of 30 and no war', ...)     // at 29, or at war the same day: null, routeBlock 'noPath'
test('the land beyond must be ours to cross', ...)                    // a hostile country between the port and the partner: null
// sea-paths.test.ts
test('the route sails to the nearest landing port', ...)              // two ports: the one fewer zones away, overland true
// pirates.test.ts, operations.test.ts
test('pirates and a convoy find a route that lands at a friendly port', ...)
test('a convoy ends when its route has no landing port left', ...)
// base-pack.test.ts
test('at the start Mercia can trade with 15 countries', ...)          // the 9 of today and tavrakand, himesh, shvetapur, madhyavar, black_forest, steppe
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/trade.test.ts src/sim/sea-paths.test.ts src/sim/pirates.test.ts src/sim/operations.test.ts src/data/content/base-pack.test.ts`
Expected: FAIL (`landingPorts` not found; Mercia has 9).

- [ ] **Step 3: Implement.** Search from the partner's land outward over what `from` may cross, collecting ports.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck`. Expected: PASS, the yearly speed tests included.
- [ ] **Step 5: Commit** — `feat: goods can land at a friendly port and go on overland`

### Task 5: The AI's cargo ships

**Files:**
- Modify: `content/base/common/ai.json`, `src/data/content/{ai-schemas,ai-content,test-pack}.ts`, `src/sim/{ai-rules,ai-navy,forecast,ai-route-value,ai-trade,ai,test-rules}.ts`
- Test: `src/sim/{ai-navy,ai-route-value,ai-trade,forecast}.test.ts`

**Interfaces:**
- Produces:
  - `cargoOnOrder(state, rules, country): number` in `navy.ts`: the cargo of its merchant ships being built (orders that are neither replacements nor galleys);
  - `canBuildCargo(state, rules, country): boolean` in `navy.ts`: it holds a shipyard it can use;
  - `cargoMoves(state, rules, country): Command[]` in `ai-navy.ts`: up to `shipsPerThink` `buildShip` caravels at its first usable shipyard in map order, while `cargoNeed` is above `cargoOf + cargoOnOrder` and each order leaves a month of `expensesOf` in gold. `think` runs it after `routeMove`, before `AFTER_TRADE`.
  - `routeForecast(…, fleet: 'own' | 'needed' = 'own')`: `'needed'` never cuts a sea route for cargo. The player's panel keeps `'own'`.
  - `shipsMonthly(state, rules, route): Fixed` in `ai-route-value.ts`: the ships `route` adds beyond the country's spare cargo (never more than the route's own need) × a caravel's cost (gold, and goods at their value) ÷ `shipMonths`.
- `offerWorth` forecasts with `'needed'` and takes off `shipsMonthly` when `canBuildCargo`, else as today. `crisisWorth` does the same.
- `routeMove` doesn't close an idle sea route while `cargoOnOrder > 0` and `cargoOf < cargoNeed`.

- [ ] **Step 1: Write the failing tests**

```ts
// ai-navy.test.ts
test('an AI whose routes need more cargo orders caravels for its merchant fleet, two a think', ...)
test('it counts the ships it is building, and never builds more than its routes need', ...)
test('it keeps a month of its expenses', ...)
test('it builds none without a shipyard, or in one occupied or in revolt', ...)
// ai-route-value.test.ts
test('with a shipyard and no ships, a sea route is worth its trade less the ships', ...)
  // needs 3: forecast 'needed' less 3 × (20 + 10 × goods value) ÷ 24
test('ships it already has to spare cost nothing', ...)
test('with no shipyard and no ships, a sea route is worth nothing', ...)
// ai-trade.test.ts
test('an idle sea route stays open while its ships are being built, and closes when none are', ...)
test('a country that can never build a ship does not open the same sea route again and again', ...) // 24 thinks: opened at most once
// forecast.test.ts
test("the player's forecast still counts the player's own ships", ...)
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/ai-navy.test.ts src/sim/ai-route-value.test.ts src/sim/ai-trade.test.ts src/sim/forecast.test.ts`
Expected: FAIL (`cargoMoves` not found).

- [ ] **Step 3: Implement.** A country with a shipyard but too little gold for a ship is as good as one without: it judges with its own ships.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** — `feat: the AI builds the cargo ships its sea routes need`

### Task 6: The AI buys luxuries, and builds guilds to sell them

**Files:**
- Modify: `content/base/common/ai.json`, `src/data/content/{ai-schemas,ai-content,test-pack}.ts`, `src/sim/{ai-rules,trade-day,ai-route-value,ai-economy,test-rules}.ts`
- Test: `src/sim/{trade-day,ai-route-value,ai-economy}.test.ts`

**Interfaces:**
- Consumes: `dealPrice`, `luxuryWorth` (Task 2), `offerWorth`'s ships (Task 5).
- Produces:
  - **Two budgets** in `trade-day.ts`: `importBudget(state, rules, country, good: TradeGood): Fixed`. Minerals, goods and coal share today's. Luxuries have `luxuryBudget` × a month of tax, with nothing from sales. What each has paid this month is counted apart, in `importsPaid` and in `tradeDay`'s running sums.
  - `offerWorth` for buying luxuries: 0 while its people want none from that seller or the seller has none to spare; else `ownWorth` (which counts `luxuryWorth`) less the cost, plus the tariff, less the ships, never below 0.
  - `EconomyOutlook.luxuriesRoom: Fixed | null` replaces `luxuriesUnmet` in `asCounted`: the larger of what its people lack a day, and what its merchants could carry a day beyond what it already makes past its people's want. The second is 0 with no merchants, or while no reachable partner wants luxuries. A day's load is `merchantGoldPerMonth` ÷ the luxury value ÷ 30, a merchant.

- [ ] **Step 1: Write the failing tests**

```ts
// trade-day.test.ts
test('an AI pays for luxuries from a budget of their own', ...)
  // tax 100 a month: luxuries stop at 25 while minerals still have 50 plus last month's sales
// ai-route-value.test.ts
test('buying luxuries is worth what its people lack, at its own price, less what they cost', ...)
test('a rare kind is worth half as much again', ...)
test('it buys none when its people have all they want, or when they are dearer there than here', ...)
// ai-economy.test.ts
test('a guild on a luxury province is worth three plain ones', ...)
test('luxuries past its own want count up to what its merchants can carry', ...)
  // 1 merchant: 10 a day; already 4 over → 6
test('with no merchant, or no partner that wants any, only its own lack counts', ...)
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/trade-day.test.ts src/sim/ai-route-value.test.ts src/sim/ai-economy.test.ts`
Expected: FAIL (`luxuryBudget` undefined).

- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** — `feat: the AI buys the luxuries its people lack and builds guilds to sell them`

### Task 7: The soak

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`, and the numbers marked "mine" in the spec if tuning needs them

- [ ] **Step 1: Record and print** for years 10, 20 and 40, by country: partners it can trade with, routes abroad by good, cargo ships beside the need, luxuries made, wanted, bought and sold a day, trade gold and tariffs beside tax, and the share of countries with each price at its highest and lowest.

- [ ] **Step 2: Write the checks,** for year 20:

```ts
mostSeeds('in year 20 Mercia trades abroad', ...)                 // it owns a route abroad whose lastMonth.moved > 0
mostSeeds('in year 20 at least 5 sea routes run', ...)            // international, by sea, lastMonth.moved > 0
test("over years 11 to 20 small kingdoms' trade is no loss, on average", ...)
  // under 10 provinces at the start, not shvetapur or white_mountain: trade + tariffs summed over countries and months,
  // averaged over the seeds, >= 0
mostSeeds('in year 20 the world makes no more than 1.5 times the luxuries it wants', ...)
```

- [ ] **Step 3: Watch them fail on `master`'s code.** Run the same four against a worktree at `a7987a9`, reading only fields both have.
Expected: the first three FAIL there. If one passes, it proves nothing: say so and tighten it.

- [ ] **Step 4: Run the soak on the branch**

Run: `pnpm test:soak` (background; ten seeds side by side)
Expected: PASS, old checks and new. Tune only the spec's own numbers, one at a time, and compare any balance choice over 20 seeds. Record each change in the ledger.

- [ ] **Step 5: Commit** — `test: the soak checks that small kingdoms trade by sea and don't lose by it`

### Task 8: Luxuries on the map and in the province panel

**Files:**
- Modify: `src/render/{map-modes,map-renderer}.ts`, `src/data/key-bindings.ts`, `src/ui/{BottomBar,MapView,App,ProvincePanel}.tsx`, `src/ui/{economy-view,stability-view,text-keys}.ts`, `content/base/localization/en/{ui,luxuries}.yaml`
- Test: `src/render/map-modes.test.ts`, `src/ui/{ProvincePanel.test.tsx,economy-view.test.ts,stability-view.test.ts}`, `tests/e2e/map.spec.ts`

**Interfaces:**
- Produces: `MapModeId` gains `'luxuries'`, on `mapMode.luxuries` (F8). `MapColors.luxuries: ReadonlyMap<string, number>`. A province with a luxury takes its kind's color. Other land is grey, whoever owns it.

- [ ] **Step 1: Write the failing tests**
  - The map mode colors a spice province by its kind and leaves the rest grey, sea and wasteland as ever. Its legend names each kind beside its color.
  - The province panel says `Luxury: Spices`, then `A guild here would make 15 a day` or `Its guild makes 15.0 a day`.
  - The luxuries tooltip has rows for our own kinds made, plain ones made, rare bought (counts 1.5x), other bought, and sold; and a note naming the kinds counted for variety.
  - Stability's variety note reads `Rare luxuries of 2 kinds: +2`, with a singular.
  - The 18 kind colors are all different, and none is the grey, sea or wasteland color.
- [ ] **Step 2: Run them and watch them fail:** `pnpm vitest run src/render src/ui`. Expected: FAIL.
- [ ] **Step 3: Implement,** and check that the bottom bar still fits at the smallest supported window (`layout.spec.ts`).
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm build:e2e && pnpm test:e2e:hidden map.spec.ts layout.spec.ts`. Expected: PASS.
- [ ] **Step 5: Commit** — `feat: a Luxuries map mode, and each province's luxury in its panel`

### Task 9: The Trade panel

**Files:**
- Modify: `src/ui/{trade-deals,trade-view,text-keys}.ts`, `src/ui/TradePanel.tsx`, `src/ui/MapView.tsx` (trade lines), `content/base/localization/en/ui.yaml`
- Test: `src/ui/{trade-deals,trade-view}.test.ts`, `src/ui/TradePanel.test.tsx`, `tests/e2e/trade.spec.ts`

**Interfaces:**
- Consumes: `dealPrice`, `rareKinds`, `largeTerms` (Tasks 2 and 3), `seaRouteZones`' `overland` (Task 4).
- `TradeLineRoute.sea` gains `overland`; `tradeLinePoints` then runs on to the partner's capital.

- [ ] **Step 1: Write the failing tests**
  - Buying luxuries, the forecast names what the partner makes: `Makes spices and dyes (rare here), plain luxuries`. Selling, it names which of ours are rare there.
  - A large side adds one line, for example `We're a large country: we pay 25% more until our relationship is 60 (now 50)`, or `Aidmir is a large country: it pays us 25% more…`.
  - A route by a landing port says `Lands at Kanthira, then overland`, in the forecast and in its row. The map's line runs on to the capital.
  - The price in Best deals, the forecast and the route's row is the one the next day charges.
- [ ] **Step 2: Run them and watch them fail:** `pnpm vitest run src/ui`. Expected: FAIL.
- [ ] **Step 3: Implement.** "Scarce" and "plentiful" keep describing the partner's own price, before the deal's changes.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm build:e2e && pnpm test:e2e:hidden trade.spec.ts`. Expected: PASS. The e2e opens a route as Mercia to an inland Kush kingdom and reads its landing port.
- [ ] **Step 5: Commit** — `feat: the Trade panel shows rare kinds, large countries' terms and landing ports`

### Task 10: Wiki, docs and the full check

**Files:**
- Modify: `content/base/wiki/en/{luxuries,prices,trade,trade-routes,merchant-fleet,map-modes,hotkeys,buildings,the-ai}.md`
- Modify: `docs/design/{02-factions,03-map-and-provinces,04-resources-economy,09-trade,12-navy,16-ai,17-ui-controls,roadmap}.md`, and `AGENTS.md` (adding a province: its optional `luxury`)

- [ ] **Step 1: Write the texts.** Each doc gets an "As built in Phase 20b" part with the numbers as tuned. Lines saying foreign luxuries count 1.5 times, or that variety counts countries, are corrected where they stand.
- [ ] **Step 2: Run the ready check:** `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e:hidden`. Expected: all pass.
- [ ] **Step 3: Run the soak** if any game code or number changed since Task 7. Expected: PASS.
- [ ] **Step 4: Commit** — `docs: the wiki and design docs for luxuries, large countries and landing ports`
- [ ] **Step 5: Whole-branch review** by a fresh reviewer on the most capable model, then one fix pass, each fix failing first. Ask the developer before pushing.
