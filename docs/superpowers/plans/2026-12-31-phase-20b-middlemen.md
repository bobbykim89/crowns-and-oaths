# Phase 20b, second PR: middlemen — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A country can carry a good between two others for the difference in price, the AI does it when it pays well enough, and the two trade fixes left from Phase 20a go in if the soak allows.

**Architecture:**
- **A third kind of route,** `middleman`, sits beside `international` and `domestic`. Code that asks for `international` keeps its meaning, and each place that should also see a middleman route is changed by name.
- **`src/sim/route-ends.ts`** (new) gives the one or two countries a route reaches abroad, and the sea zones it sails. Blocks, cargo ships, pirates, convoys, treaties and events read it instead of `route.partner`.
- **`src/sim/middleman.ts`** (new) works out its two prices and its forecast, for the day, the AI and the panel alike.
- **`src/sim/ai-middleman.ts`** (new) chooses the AI's. `routeMove` asks it first.

**Tech Stack:** TypeScript, Vitest, Playwright, Zod (via `src/data/zod.ts`), React views fed by `src/ui/*-view.ts`, fixed point (`ONE = 1e6`).

**Spec:** [docs/superpowers/specs/2026-12-31-phase-20b-luxuries-and-partners-design.md](../specs/2026-12-31-phase-20b-luxuries-and-partners-design.md), its parts on middlemen, the two fixes and the proof. Its rule for which routes an AI may close changed after measuring: see the note there.

## Global Constraints

- **Branch:** `phase-20b/middlemen`, from `master` at `c847dca`.
- **Headless sim:** `src/sim` imports nothing from render, ui, input, app or data, and never calls `Math.random`.
- **Zod:** import `z` from `src/data/zod.ts`.
- **Text:** every visible string goes through a key in `content/base/localization/en/` named in `src/ui/text-keys.ts`.
- **TDD:** write each failing test first and watch it fail.
- **The route:** 2 merchants to open, added and removed 2 at a time. A pair carries 30 gold of goods a month at a full relationship and grows like one merchant. It costs what any route abroad costs to open. It can't be edited.
- **Tuning lives in JSON:** `ai.json` `economy` gains `middlemanPercent` 125 and `middlemanChoices` 3. `swapPercent` (150) and `routePaybackMonths` (60) are reused.
- **Checks:** never relax an existing soak check or speed limit (a year in under 2.5 s). If one fails, or the new target can't be met by tuning the spec's own numbers, stop and bring the developer the measurements.
- **Comparing balance:** the same 40 worlds before and after, not one soak. When a check fails, list every country or world that fails it, not only the first.
- **E2E** always runs on the virtual screen: `pnpm test:e2e:hidden`, after the unit tests, not beside them.
- **Before any push:** the full ready check and the ten-world soak. Ask the developer before pushing.
- **Commits** end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. **The seller and the buyer go to war with each other,** or hate each other: the route keeps running. When its *owner* goes to war with either one, it closes and both merchants come back (Task 1).
2. **Losing one merchant of a pair** (a guild burns, a province falls): the route loses the pair, the other merchant is free, and none is counted twice or left below zero (Task 1).
3. **The player as an end it didn't choose:** an AI's middleman route sells the player only goods it accepts, pays from the player's gold above its three months of tax, and the player can see where the gold went (Tasks 2 and 6).
4. **Prices that cross mid-route:** when the buyer's price falls to the seller's or below on the 1st, the route moves nothing and says so, and the owner never pays out of its own gold (Tasks 2 and 6).
5. **One end by sea and one by land, with too few cargo ships, pirates or a convoy:** the ships needed, the zones and the losses count only the sea ends, and a convoy on a route with two sea ends covers both (Task 3).

---

### Task 1: The route and its commands

**Files:**
- Create: `src/sim/route-ends.ts`, `src/sim/route-ends.test.ts`
- Modify: `src/sim/{trade,trade-commands,war-sides,military,event-effects,ai-diplomacy,index}.ts`
- Test: `src/sim/trade.test.ts`, `src/sim/war-commands.test.ts`, `src/sim/event-effects.test.ts`, `src/data/saves/save-file.test.ts`

**Interfaces:**
- Produces:
  - `Route` gains `{ kind: 'middleman'; seller: string; buyer: string; good: TradeGood }`. `RouteLimit` gains `'price'`.
  - `type MiddlemanRoute = Extract<Route, { kind: 'middleman' }>`, in `trade.ts`.
  - `routeEnds(route: Route): readonly string[]` in `route-ends.ts`: `[]` for a domestic route, `[partner]`, or `[seller, buyer]`.
  - `merchantsPerLoad(route: Route): 1 | 2` in `trade.ts`. `baseCapacity` and growth use `merchants / merchantsPerLoad`.
  - `TradeCommand` gains `{ type: 'openMiddleman'; seller: string; buyer: string; good: TradeGood }`. `addMerchant` and `removeMerchant` move `merchantsPerLoad` merchants.
  - `openingCost(state, rules, country, kind)`: `'middleman'` costs the same as `'international'`.

**Rules:**
- `isActive`: not stopped, `routeBlock` is null for the owner with each end, and, when the buyer is the player and the owner isn't, the player accepts the good.
- `tradeRefusal` for `openMiddleman`, in order: `targetProblem` for each end, the two ends the same (`ui.trade.sameEnds`), unknown good, already open, imports refused, fewer than 2 free merchants (`ui.trade.needTwoMerchants`), a block at either end, gold.
- `editRoute` on one is refused (`ui.trade.editMiddleman`). Removing from the last pair is refused (`ui.trade.lastPair`).
- `fitMerchants` takes whole pairs from it, newest route first, and closes it at 0.
- A war closes a route whose owner is across from either end. It doesn't close one because its ends are across from each other.
- Either end counts for: a shared route with a military roster (`hasRouteWithRoster`), the `hasRoute` condition, the `routeRelationship` effect, and the AI's wish for a customs union.
- **My calls:** the customs union's faster growth counts when the owner has one with either end, and so does Harbor Expansion's when either end goes by sea.

- [ ] **Step 1: Write the failing tests**

```ts
// route-ends.test.ts
test('a route reaches its partner, a middleman route its seller and its buyer, a domestic one nobody', ...)
// trade.test.ts: south (4 merchants) between north and east
test('a middleman route opens with two merchants and a month of tax', ...)
test('it is refused with one merchant free, the same country twice, or itself as an end', ...)
  // reasons: ui.trade.needTwoMerchants, ui.trade.sameEnds, and targetProblem's
test('it is refused, and a running one blocked, while either end is', ...)   // war, embargo, refuses, noPath, at each end
test('its ends may be at war with each other', ...)                          // isActive true
test('merchants join and leave it in pairs', ...)                            // 2 → 4 → 2, then ui.trade.lastPair
test('a pair carries what one merchant does', ...)                           // baseCapacity: 30 gold at relationship 100
test('losing one merchant takes the pair and frees the other', ...)
  // total 4 → 3 with one route of 4: 2 left on it, working 2 of 3
test('it cannot be edited', ...)
// war-commands.test.ts
test('war with its seller or its buyer closes a middleman route; war between them does not', ...)
// event-effects.test.ts
test('a middleman route counts as a route with each of its ends', ...)
// save-file.test.ts
test('a save with a middleman route loads as it was', ...)
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/route-ends.test.ts src/sim/trade.test.ts src/sim/war-commands.test.ts src/sim/event-effects.test.ts src/data/saves/save-file.test.ts`
Expected: FAIL (`route-ends` not found; `openMiddleman` unknown).

- [ ] **Step 3: Implement.** Until Task 2, `tradeDay` skips the new kind. Then go through every `kind === 'international'` and `.partner` in `src/` and note in the ledger, for each, whether a middleman route belongs there and which task changes it.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** — `feat: a middleman route, with a seller, a buyer and its merchants in pairs`

### Task 2: Its day, its prices and its forecast

**Files:**
- Create: `src/sim/middleman.ts`, `src/sim/middleman.test.ts`
- Modify: `src/sim/{deals,trade-day,forecast,index}.ts`
- Test: `src/sim/trade-day.test.ts`, `src/sim/forecast.test.ts`

**Interfaces:**
- Consumes: `MiddlemanRoute`, `merchantsPerLoad` (Task 1).
- Produces, in `middleman.ts`:
  - `interface MiddlemanOffer { seller: string; buyer: string; good: TradeGood }`
  - `middlemanPrices(state, rules, owner: string, offer): { buys: Fixed; sells: Fixed }`. Each is that end's `priceOf`, × `ONE + rarePrice × rareShare(seller, buyer)` for luxuries, × `largeTerms` between the owner and that end. Each is at least 1.
  - `middlemanForecast(state, rules, owner, offer, memo?, pairs = 1, fleet: 'own' | 'needed' = 'own'): MiddlemanForecast | null`, with `{ buys, sells, first, grown, opening, paybackMonths }`. `first` and `grown` are `MonthFigures` whose `gold` is the profit.
- `forecast.ts`: `traded` counts a middleman route as out of its seller and into its buyer.

**The day,** in the routes' order like any other:
- Units are the least of: the capacity ÷ the good's value (cut by the cargo share when either end goes by sea), the seller's `spareOf`, the buyer's `wantOf` from that seller, and what the buyer can pay at `sells` above the months of tax it keeps.
- With `sells <= buys` it moves nothing, with limit `'price'`.
- The seller gets `units × buys`, the buyer pays `units × sells`, and the owner gains the difference on its trade line. `month.gold` is that profit. Only the seller's and buyer's stocks change.
- Tariffs: the seller's on what it is paid, the buyer's on what it pays, and the owner's on both, each with its own trade bonus. The sea bonus counts for an end that goes by sea.
- Luxuries: the seller's `sold`, and the buyer's `bought`, `worth` and rare kinds, by `luxuryWorth(seller, buyer)`.
- **My call:** its profit adds to the AI's import budget, as what selling routes earn does.

- [ ] **Step 1: Write the failing tests**

```ts
// trade-day.test.ts: north's minerals at 0.5 x value, east's at 2 x, south between them, relationship 100
test('a middleman route earns the difference in price, and a tariff at both ends', ...)
  // over a month, within a unit a day's rounding: 300 units; north +15 and its tariff 1.5; east −60 and +6;
  // south's trade +45, tariffs +7.5; south's minerals unchanged
test('it moves no more than the seller spares, the buyer wants and the buyer can pay', ...)  // limits spare, wants, gold
test('it moves nothing while the buyer pays no more than the seller asks', ...)
  // equal prices, then lower: limit 'price', owner's gold unchanged
test('it moves with an empty treasury', ...)                       // owner's gold 0: same units
test('what is rare is what the buyer does not make', ...)
  // north's spices, which south doesn't make and east does: normal price at both ends; the other way round: both x1.5
test('a large owner pays more and gets less', ...)                 // buys x1.25, sells x0.75
test('luxuries count as sold by the seller and bought by the buyer, never the owner', ...)
test('its profit adds to an AI owner\'s import budget', ...)
// middleman.test.ts
test('the forecast is what the route then earns', ...)             // first month vs. 30 days of tradeDay, within 1 gold
test('once grown, a stock is spread over a year and other routes are counted', ...)
test('the payback counts the relationship growing', ...)
test('no forecast when either end cannot be reached', ...)
// forecast.test.ts
test('a middleman route counts toward what its ends already trade', ...)
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/trade-day.test.ts src/sim/middleman.test.ts src/sim/forecast.test.ts`
Expected: FAIL (`middleman` not found).

- [ ] **Step 3: Implement.** `settle` takes the good and the kinds instead of a route, so both kinds of route share it. `payableBy`'s rule for a partner's reserve moves to a function both can call.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** — `feat: middleman routes carry goods between two countries for the difference in price`

### Task 3: At sea

**Files:**
- Modify: `src/sim/{route-ends,navy,pirates,operations,operations-day,ai-fleets}.ts`, `src/ui/fleet-view.ts`
- Test: `src/sim/{route-ends,navy,pirates,operations,ai-fleets}.test.ts`, `src/ui/fleet-view.test.ts`

**Interfaces:**
- Produces, in `route-ends.ts`: `routeZones(state, rules, route): readonly string[]`, each sea end's `seaRouteZones`. With two sea ends: the seller's from the far port home, then the buyer's outward, each zone once.
- `routeNeed`: the ships for its capacity, once for each end that goes by sea.
- `movingSeaRoutes` and the convoy rules accept a middleman route with a sea end.

- [ ] **Step 1: Write the failing tests**

```ts
// navy.test.ts
test('a middleman route needs cargo ships for each end that goes by sea', ...)
  // full relationship, one pair: 3 with one sea end, 6 with two, 0 with none
// route-ends.test.ts
test('its zones run from the seller home and on to the buyer, each once', ...)
// pirates.test.ts
test('pirates find a middleman route at either end', ...)          // pirateWaters names its owner for both ends' zones
test('a ship sunk on one loses its share of a week in gold', ...)  // stock 'gold', and no stock of the owner's
// operations.test.ts
test('a convoy guards both ends, and ends when neither goes by sea', ...)
// ai-fleets.test.ts
test("an AI patrols a middleman route's zones", ...)
// fleet-view.test.ts
test('a convoy of a middleman route names both its ends', ...)     // "Convoying North → East"
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/navy.test.ts src/sim/route-ends.test.ts src/sim/pirates.test.ts src/sim/operations.test.ts src/sim/ai-fleets.test.ts src/ui/fleet-view.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** — `feat: middleman routes need cargo ships, draw pirates and can be convoyed`

### Task 4: The AI's middlemen

**Files:**
- Create: `src/sim/ai-middleman.ts`, `src/sim/ai-middleman.test.ts`
- Modify: `src/sim/{ai-trade,ai-route-value,ai-rules,test-rules}.ts`, `src/data/content/{ai-schemas,ai-content,test-pack}.ts`, `content/base/common/ai.json`
- Test: `src/sim/ai-trade.test.ts`, `src/data/content/ai-content.test.ts`

**Interfaces:**
- Consumes: `middlemanForecast` (Task 2), `routeNeed` (Task 3).
- Produces:
  - `middlemanOffers(state, rules, country, memo): readonly MiddlemanOffer[]`: for each good, the `middlemanChoices` cheapest sellers that can spare some, against the `middlemanChoices` dearest buyers that want some and can pay. Only partners that aren't rivals and aren't blocked. Ties go by the country list. The Trade panel uses it too.
  - `middlemanWorth(state, rules, country, offer, memo, pairs = 1, isNew = true): Fixed`: what it brings a month once grown, tariffs included, less its ships (as `shipsMonthly`). It is 0 when a new one pays back in over `routePaybackMonths`, or sails through pirates' waters.
  - `middlemanMove(state, rules, country, memo, bestOther: Fixed): Command[]`.
- `ai.economy` gains `middleman: Fixed` (from `middlemanPercent`) and `middlemanChoices: number`.

**Rules,** in `routeMove`, after the crises and before its other choices:
- The best offer must bring, for each merchant, at least `middleman` × the best other new route, abroad or at home.
- Short of two free merchants, it closes one or two routes, the least worth for each merchant first, from its domestic and its selling routes. Never a buying or a middleman route. The new route must bring each merchant at least `swap` × what each of those merchants brought, and bring more in all than the routes it closes.
- It keeps `workshopGold`, like any other route.
- Every refusal is checked after the closes are applied. If it can't open, nothing closes.
- A route that carries its all may get another pair when two merchants are free, by the same 1.25 rule.
- It closes one whose last month and this one earned 0, unless it waits for ships as `routeMove` already allows.
- `luxuryMarket` counts its merchants as busy. A food or equipment crisis may close it like any other route.

- [ ] **Step 1: Write the failing tests**

```ts
// ai-middleman.test.ts
test('it weighs the three cheapest sellers against the three best buyers', ...)
test('no offer involves a rival, a blocked country, a seller with none to spare or a buyer that wants none', ...)
test('its worth is the forecast less its ships', ...)
test('one that pays back too slowly, or sails past pirates, is worth nothing when new', ...)
// ai-trade.test.ts
test('with two merchants free, it opens a middleman route worth 1.25 times its best other', ...)   // and not at 1.24
test('short of merchants, it closes its poorest domestic or selling routes', ...)                  // at 1.5 times, not 1.49
test('it never closes a route that buys', ...)
test('if the new route would be refused, it closes nothing', ...)
test('it adds a pair to a full one, and closes one that earned nothing for a month', ...)
test('an idle one waiting for its ships stays open', ...)
test('a food crisis may close it', ...)
test('over two years it does not open, close and reopen the same one', ...)
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/ai-middleman.test.ts src/sim/ai-trade.test.ts src/data/content/ai-content.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck`, the yearly speed tests included. Expected: PASS.
- [ ] **Step 5: Commit** — `feat: the AI acts as a middleman when it pays well enough`

### Task 5: The soak

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`, and the spec's own numbers if tuning needs them

- [ ] **Step 1: Print,** for years 10, 20 and 40: the middleman routes running, by owner, ends, good, profit last month and merchants. Over the run: how many opened, and how many closed within a year.
- [ ] **Step 2: Write the check:**

```ts
mostSeeds('in year 20 at least one middleman route runs', ...)     // lastMonth.moved > 0
```

On `master` there is none, so it fails there by definition.

- [ ] **Step 3: Measure the same 40 worlds** on `master` and on the branch, about 20 years each, split between both and run side by side: small kingdoms' trade a month, minerals bought as a share of need, luxuries made ÷ wanted, Mercia's trade and raids, middleman routes running in year 20, and how many closed within a year. Record them in the ledger.
- [ ] **Step 4: Run** `pnpm test:soak`. Expected: PASS, old checks and new. Tune only `middlemanPercent` and `middlemanChoices`, one at a time, over the 40 worlds. If the target can't be met, stop and bring the developer the measurements.
- [ ] **Step 5: Commit** — `test: the soak checks that middleman routes run`

### Task 6: The Trade panel and the map

**Files:**
- Modify: `src/ui/{trade-deals,trade-view,ui-state,text-keys}.ts`, `src/ui/{TradePanel,App}.tsx`, `content/base/localization/en/ui.yaml`
- Test: `src/ui/{trade-deals,trade-view,ui-state}.test.ts`, `src/ui/TradePanel.test.tsx`, `tests/e2e/trade.spec.ts`

**Interfaces:**
- Consumes: `middlemanForecast`, `middlemanPrices` (Task 2), `middlemanOffers` (Task 4), `routeNeed` (Task 3).
- `TradeDraft` gains `{ kind: 'middleman'; seller: string | null; buyer: string | null; good: TradeGood }`. `DealFilter.direction` gains `'middleman'`.
- `DealRow.offer` becomes `RouteOffer | MiddlemanOffer`. Choosing a row fills in the form for either.
- `tradeLines` gives a middleman route one line for each end.

- [ ] **Step 1: Write the failing tests**
  - Best deals lists middleman routes with the rest, ranked by gold for each merchant: `Taluvar → Seirone`, `Middleman: luxuries`, `0.07 → 0.27`. The filter's third button shows only them.
  - The form has a third choice, **Middleman**, beside Buy and Sell. It swaps the partner list for a seller and a buyer. Going back to Buy or Sell keeps the good.
  - The forecast shows both prices, rare kinds, large countries' terms at either end, each landing port, the first month and once grown, and the opening with its payback.
  - The button is greyed with the reason: one merchant free, the same country twice, or a block that names which end.
  - A route's row names both ends, both prices, last month's units, profit and tariff, its cargo ships, and why it moved less. That includes `Leon pays no more than Aidmir asks`.
  - Add and remove say they move two merchants. There is no Edit.
  - The map draws a line to each end.
  - E2E: as Mercia in a game with two free merchants, pick a middleman deal from Best deals, open it, and read both ends and both prices in its row. Set the game up through the `__e2e` hook if Mercia has only one merchant at the start.
- [ ] **Step 2: Run them and watch them fail:** `pnpm vitest run src/ui`. Expected: FAIL.
- [ ] **Step 3: Implement,** and check the panel still fits at the smallest supported window (`layout.spec.ts`).
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm build:e2e && pnpm test:e2e:hidden trade.spec.ts layout.spec.ts`. Expected: PASS.
- [ ] **Step 5: Commit** — `feat: the Trade panel opens middleman routes and lists the best of them`

### Task 7: The two leftover fixes

Each is measured alone, and kept only if every soak check passes with it. If one fails, it is left out and the developer gets the figures.

**Files:**
- Modify: `src/sim/forecast.ts`, `docs/design/09-trade.md`
- Test: `src/sim/forecast.test.ts`, `src/sim/ai-trade.test.ts`

- [ ] **Step 1: `phase-20b/payback-once` (`0cb9ea5`).** Bring over its test first and watch it fail. Then the fix, applied to `middlemanForecast`'s payback too. Run `pnpm test`, the 40 worlds and the soak.
- [ ] **Step 2:** Commit if it passes — `fix: a route's payback counts a stock only once`. Otherwise drop it and write the figures in the ledger.
- [ ] **Step 3: `phase-20b/luxury-merchants` (`68ba660`).** The same way, on whatever Step 2 left. Its test was written when every foreign luxury counted 1.5 times, so its numbers change: plain ones now count once.
- [ ] **Step 4:** Commit if it passes — `fix: a luxuries route is weighed without its own day's trade`. Otherwise drop it and write the figures in the ledger.

Each lowered the ore bought when tried alone before (47% to 41% of need, and 44% to 36%), against the soak's limits of a third on average and a quarter in each world.

### Task 8: Wiki, docs and the full check

**Files:**
- Create: `content/base/wiki/en/middlemen.md`
- Modify: `content/base/wiki/en/{trade,trade-routes,merchants,merchant-fleet,prices,the-ai}.md`
- Modify: `docs/design/{09-trade,12-navy,16-ai,roadmap}.md`

- [ ] **Step 1: Write the texts.** Each doc gets an "As built in Phase 20b, second part" section with the numbers as tuned. The lines saying middlemen come later are corrected.
- [ ] **Step 2: Run the ready check:** `pnpm format:check`, `pnpm lint`, `pnpm typecheck` and `pnpm build` side by side, then `pnpm test`, then `pnpm build:e2e && pnpm test:e2e:hidden`. Expected: all pass.
- [ ] **Step 3: Run the soak** if any game code or number changed since Task 7. Expected: PASS.
- [ ] **Step 4: Commit** — `docs: the wiki and design docs for middlemen`
- [ ] **Step 5: Whole-branch review** by a fresh reviewer on the most capable model, then one fix pass, each fix failing first. Ask the developer before pushing.
