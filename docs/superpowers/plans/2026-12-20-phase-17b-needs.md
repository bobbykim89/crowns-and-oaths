# Phase 17b: Needs and New Buildings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each class wants goods and luxuries. A class whose needs are met is happy, one short of food or goods is unhappy, and their moods move stability and tax. Three new buildings arrive: the governor's office, the market and the infirmary.

**Architecture:**
- A new `src/sim/needs.ts` holds the needs and moods.
  - Each day, each province's classes want goods and luxuries.
  - Goods come out of the national stock after the day's production and workshops. Luxuries stay a daily flow, as today.
  - The month's ledger records what was wanted and met, split into the needs a market serves first and the rest.
- Moods are **derived** from last month's ledger, never stored, as the luxury share is today.
  - A province's mood: food met (national), goods and luxuries met (its market's first claim, then the rest).
  - Its happy and unhappy shares follow from those.
  - Stability, tax and the screen read the same helper.
- A market's gold is paid on the 1st, from the month's record, before the month closes.

**Tech Stack:** TypeScript, React, Vitest (+ jsdom), Playwright for e2e, Zod for content.

**Spec:** `docs/superpowers/specs/2026-12-20-phase-17-economy-design.md`, sections "Tuning targets", "Rules: needs and new buildings (17b)" and the 17b completion criteria. Source: `docs/design/20-update-1.md#project-17-economy`.

## Global Constraints

- **Needs per 1,000 people a day.**
  - The spec's goods row, before scaling: slaves 0.0001, serfs 0.0002, low-wage 0.0005, middle 0.002, elites 0.004, nobles 0.005.
  - The spec's luxuries row, before scaling: middle 0.01, elites 0.03, nobles 0.05; no luxuries for slaves, serfs or low-wage.
  - Tuned here to goods ×0.7 and luxuries ×6.3 (Decision 1). Each row keeps its ratios and the order slaves < serfs < low-wage < middle < elites ≤ nobles.
  - Food stays as today for everyone.
- **Goods needs** come from the national goods stock, after the day's production and workshops. Construction still pays its goods when ordered.
- **Luxuries** stay a daily flow, as today: made − sold + foreign weight × bought, against the day's wants. Luxury trade keeps working, against the classes' demand.
- **Rationing:** when the stock or the flow can't meet all the demand, every class gets the same share, except that a market's province takes the first claim.
- **Moods:**
  - **Happy:** food, goods and luxuries met. Serfs, low-wage workers and slaves want no luxuries, so they are never happy, only content.
  - **Content:** food and goods met but not all luxuries. No bonus and no penalty.
  - **Unhappy:** in proportion to the shortfall of food or goods (70% of goods met leaves 30% unhappy). Food met is the national food stock's met share, the same for every class in the country.
  - Partial luxuries make that share of the class happy.
- **Stability:**
  - Up to **+10** in proportion to the happy share of the people who can be happy (the classes that want luxuries).
  - Up to **−20** in proportion to the unhappy share of all people.
  - Each class is weighted by the tax it pays.
  - Nationally this replaces the luxury cause (+10 × share met) and the monthly food push (−20 × share unmet). The province's local food shortfall (−20 when its own farming falls short) stays. The variety bonus stays, × the luxury share met.
- **Tax:** a happy class pays **+10%** tax, replacing today's luxury tax bonus (+10% × share met). The variety tax bonus stays.
- **New buildings:**

  | Building | Cost | Effect | Jobs | Upkeep a month | Limit |
  |---|---|---|---|---|---|
  | Governor's office | 120 gold, 60 goods, 240 days | +10% tax, +5 local stability | 2,000 elites | 1 gold | One per province |
  | Market | 100 gold, 50 goods, 180 days | Its province's needs take the first claim; earns 20% of the value of what it consumes | 2,000 middle | 0.5 gold | One per province |
  | Infirmary | 100 gold, 50 goods, 240 days | Plague deaths in its province halved; +0.25% population growth a year | 1,000 elites | 0.5 gold | One per province |

  Each new building's effect scales with its staffing.
- **Market:**
  - It covers goods and luxuries, not food.
  - It doesn't replace domestic trade routes.
  - Its gold is a new income line, Markets.
  - A luxury's market value × 20% stays below 0.1 gold, the price of a luxury bought abroad.
- **Plague deaths** are population losses from an event that records as plague.
- **Targets:**
  - Worldwide goods needs at the start are **40-60%** of the goods made, and every playable country makes more goods than its people need.
  - Worldwide luxury demand at the start is within **±10%** of today's.
  - Every playable country's first-month stability target is within **±2 points** of today's.
  - A market in each playable country's capital at the start earns **15-25%** of that province's tax.
- **On screen:**
  - The province view shows each class's mood (happy, content, unhappy, with shares) and its needs met.
  - The Economy panel's goods and luxuries show the people's needs as a line, and gold shows the markets' income.
  - The stability breakdown names happy and unhappy people in place of luxuries and food.
- `src/sim/` imports nothing from render, ui, input, app or data. No `Math.random`. Zod is imported from `src/data/zod.ts`.
- Visible text goes through localization keys in `content/base/localization/en/`, named in `src/ui/text-keys.ts`.
- TDD: watch each test fail before writing the code that passes it.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Decisions this plan makes (for the developer to check)

1. **Tuned values**, measured on the 149 start with 17a's staffed classes:
   - **Goods ×0.7:** slaves 0.00007, serfs 0.00014, low-wage 0.00035, middle 0.0014, elites 0.0028, nobles 0.0035.
     - Worldwide needs are 10.0 a day against 20.3 made (49%).
     - The tightest playable country is Paschimar or Madhyavar, at about 57% of what it makes.
   - **Luxuries ×6.3:** middle 0.063, elites 0.189, nobles 0.315.
     - Worldwide demand is 386.3 a day against today's 387.8 (−0.4%).
   - **Market values:** goods 2.7 gold, luxuries 0.025 gold. Estimated for six capitals (Seirone, Leon, Aidmir, Mercia, Kanthira, Tavrakand), a market earns 16-24% of its tax; Task 5's test checks every capital.
     - Seirone makes no luxuries, so its market earns from goods alone. That is why goods carry most of the value.
     - 0.025 × 20% = 0.005, below a bought luxury's 0.1 gold.
   - If a target test shows a country outside its band, the executor moves only these values, keeping each row's ratios, and records the change.
2. **A province's local stability counts its mood against the country's, not on top of it.**
   - Local stability is national stability plus local causes, and the national target already counts the whole country's mood.
   - So the province's local cause is its own contentment points minus the country's. A province as content as its country gets 0. One with a market whose needs are met first gets the difference.
   - Adding the province's full contentment to the national figure would count every province's mood twice, up to +20 and −40.
3. **Mood from met shares:**
   - A province's food share is the country's (1 − last month's food unmet share). Its goods share and luxury share are each its market's first claim and the rest, weighted by the market's staffing:
     `share = market × first + (1 − market) × rest`.
   - Every class there: unhappy = 1 − min(food, goods).
   - The classes that want luxuries: happy = min(food, goods, luxuries).
   - Within a province, all classes that want luxuries share one happy share. So the province's stability cause is +10 × happy − 20 × unhappy, and the national cause weights provinces by their classes' tax.
   - With no last month (the first month): food and goods count as met and luxuries as none. So nobody is happy or unhappy, as today's first month has no luxury bonus.
4. **The market's first claim and gold:**
   - A market's effect is `marketShare` 100%, scaled by staffing: that share of its province's needs is served first.
   - Its gold is 20% × (goods its first claim consumed × 2.7 + luxuries × 0.025). It is paid on the 1st from the closing month's record (`payMarkets`, before `closeMonth`), because a day's luxuries aren't settled until trade runs.
   - At full staffing this is 20% of all its province consumes. Half-staffed, it serves half first and is paid on that half.
5. **Upkeep** follows today's buildings of like cost: the governor's office 1 gold, like the military port (120 gold); the market and the infirmary 0.5, like the tax office and merchant guild (100 gold).
6. **Famine's stability bite now moves at the monthly step.**
   - Today's food push takes up to −20 at once. As the spec replaces it with the unhappy cause in the target, stability moves toward it by at most 2 points a month.
   - Revolts from a province's own farming shortfall (−20 local) are unchanged.
7. **The infirmary's growth is added after the heritage's multiplier:** rate = (growth + surplus bonus) × (1 + heritage) + infirmary. It applies only in a month the province grows.
8. **The test world wants no goods and few luxuries.**
   - Its goods needs are 0, so existing tests keep their goods stocks.
   - Its luxury needs are middle 0.1, elites 0.2 and nobles 0.33. Its classes are 3% nobles, so its demand stays close to today's 0.01 per 1,000 free people.
   - Needs tests set their own values with a `withNeeds` helper.
9. **The AI in 17b** values the new buildings only by the effects it already reads: the governor's office by its tax and stability, the market and infirmary at nothing. 17c's valuation replaces this.
10. **17a's deferred minors that belong here** (Task 7):
    - A building that doesn't work where it stands (a palace outside the capital) lets its staff go on the 1st and hires nobody.
    - A port's capacity rounds up with its staffing, as merchants do.
    - A ceded province's tax that day and its rehiring on the 1st are pinned by a test through `advanceDay`.
11. **The market e2e** builds a staffed market through the hook (`building(province, building, staffed)`), so it pays its first month's gold on 1 February without waiting a month to hire.

## Review Focus

1. **Needs with nothing to meet them:** a goods stock at or below 0 (an event took goods, construction emptied it), a country making no luxuries (Seirone), a province with no luxury-wanting people, or no demand at all. Shares stay in 0..ONE, nothing divides by zero, the stock never goes below 0 from needs, and a demand of 0 counts as met. Pinned in Task 3.
2. **A market's first claim larger than the stock:** first claims share what there is, the rest get nothing, and the market is paid only on what was consumed. Pinned in Task 3 (shares) and Task 5 (gold).
3. **A province changing hands mid-month:** its mood reads its new owner's last month, and its market's staff is empty until the 1st, so it has no first claim. Pinned in Task 4.
4. **Large provinces:** a million people's needs, and the tax weighting of a large province's classes, don't overflow fixed point (as 17a's slave tax did). Pinned in Task 3 and Task 4.
5. **Famine:** a country short of food sees its target fall by 20 × the unmet share and its local stabilities follow. The monthly food push is gone, and no record row shows it. Pinned in Task 4.

---

### Task 1: Pin today's luxury demand and stability targets

**Files:**
- Modify: `src/data/content/base-pack.test.ts`

- [ ] **Step 1: Record** today's figures with the existing `firstMonth` helper:
  - `LUXURY_DEMAND_BEFORE_NEEDS`: the worldwide luxury demand on day 1, summed over every country's `provinceOutput(...).luxuriesWanted` for owned provinces inside the economy. Measured: 387.8125 a day.
  - `STABILITY_TARGET_BEFORE_NEEDS: Record<string, number>`: each playable country's `lastStability.target` after its first month.

  Add the test `"today's luxury demand and first-month stability targets are pinned before needs"`, asserting both exactly.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/base-pack.test.ts -t "pinned before needs"`. Expected: PASS. This is a recording, not a RED step. Ledger the values.
- [ ] **Step 3: Commit** `test: pin today's luxury demand and stability targets before needs`.

### Task 2: Needs, contentment and the three buildings as data

**Files:**
- Modify:
  - `content/base/common/economy.json`, `content/base/common/government.json`, `content/base/common/buildings.json`
  - `src/data/content/schemas.ts`, `src/data/content/economy-content.ts` (and wherever buildings are parsed)
  - `src/sim/economy-rules.ts`, `src/sim/government-rules.ts`
  - `src/sim/test-rules.ts`, `src/data/content/test-pack.ts`
  - `content/base/localization/en/map.yaml`
- Test: `src/data/content/load-content.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces:
  - `EconomyRules.classes.needs: { goods: Readonly<Record<ClassId, Fixed>>; luxuries: Readonly<Record<ClassId, Fixed>> }`, per `classes.perPopulation` people a day. Classes absent from the data are 0.
  - `EconomyRules.market: { goldShare: Fixed; goodsValue: Fixed; luxuriesValue: Fixed }`.
  - `GovernmentRules.contentment: { happy: Fixed; unhappy: Fixed; happyTax: Fixed }`, in points and as a ratio: 10, −20, 10%.
  - `BuildingEffects.marketShare: Fixed`: the share of its province's needs served first, ONE for a full market.
  - `BuildingEffects.plagueCut: Fixed`: 50% for the infirmary.
  - `BuildingEffects.growth: Fixed`: a yearly rate added to its province's growth, 0.25% for the infirmary.
  - The ids `governors_office`, `market`, `infirmary`.

- [ ] **Step 1: Write the failing tests.**
  - `load-content.test.ts`:
    - Needs, market values and contentment parse to fixed values.
    - The new building effects parse: `marketSharePercent`, `plagueCutPercent`, `growthPercentPerYear`.
    - A negative need is a load error naming it.
  - `base-pack.test.ts`:
    - `"the base pack's needs are the spec's rows scaled ×0.7 and ×6.3"`, with the values of Decision 1.
    - `"the base pack's governor's office, market and infirmary"`: costs, jobs, upkeep and effects as in the Global Constraints table, none stackable.
    - Extend `"the base pack lists every building's jobs"` with `governors_office: elites(2000)`, `market: middle(2000)`, `infirmary: elites(1000)`.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content`. Expected: FAIL (no needs, no new buildings).
- [ ] **Step 3: Implement** the schema, the rules types, the JSON and the three buildings' localization in `map.yaml`:
  - Governor's office: "+10% tax, +5 local stability", anywhere.
  - Market: "Its people's goods and luxuries are served first; earns gold from what they buy", anywhere.
  - Infirmary: "Plague deaths halved; +0.25% population growth a year", anywhere.

  Also:
  - Market values go in `economy.json` `"market": { "goldPercent": 20, "goodsValue": 2.7, "luxuriesValue": 0.025 }`.
  - `"contentment": { "happy": 10, "unhappy": -20, "happyTaxPercent": 10 }` goes in `government.json`.
  - The old `economy.luxuries`, `stability.luxuries`, `stability.foodShortage` and `luxuries.taxPercent` stay until Task 3 and Task 4 replace their uses.
  - The test world's needs follow Decision 8.
- [ ] **Step 4: Run** `pnpm vitest run src/data/content`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: classes' needs, contentment and three new buildings as data`.

### Task 3: Needs take goods and luxuries; a market's province claims first

**Files:**
- Create: `src/sim/needs.ts`, `src/sim/needs.test.ts`
- Modify:
  - `src/sim/province-output.ts`, `src/sim/economy-day.ts`
  - `src/sim/economy-state.ts` (the ledger), `src/sim/economy-rules.ts` (drop `economy.luxuries`)
  - `src/sim/index.ts` (exports), the content files that parsed `economy.luxuries`
- Test: `src/sim/needs.test.ts`, `src/sim/economy-day.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: `classesOf` (17a), `workingBuildings`, `staffedEffects`, and Task 2's rules.
- Produces:
  - `classNeeds(rules: GameRules, here: ProvinceState): { goods: Fixed; luxuries: Fixed }`: a day's wants, each class's people × its need ÷ `perPopulation`, summed and rounded once.
  - `provinceEffectTotal(state: GameState, rules: GameRules, key: string, pick: (e: BuildingEffects) => Fixed): Fixed` in `classes.ts`: a staffed effect summed over the province's working buildings.
  - `marketShare(state: GameState, rules: GameRules, key: string): Fixed`: `provinceEffectTotal` of `marketShare`, at most ONE.
  - `ProvinceOutput.goodsWanted`, `ProvinceOutput.luxuriesWanted` (now from `classNeeds`), and `ProvinceOutput.market` (= `marketShare`).
  - `Ledger.needs: { goodsWanted: Fixed; goodsMet: Fixed; goodsFirstWanted: Fixed; goodsFirstMet: Fixed; luxuriesFirstWanted: Fixed }`, plus the goods line `Ledger.goods.needs` (≤ 0). `Ledger.luxuriesWanted` stays the whole demand.
  - `needsMet(ledger: Ledger | null, foreignWeight: Fixed): { goodsFirst: Fixed; goodsRest: Fixed; luxuriesFirst: Fixed; luxuriesRest: Fixed; luxuriesFirstMet: Fixed }`. Shares are 0..ONE, and a demand of 0 counts as ONE. With no ledger, goods are ONE and luxuries 0.
    - Luxuries met in the month: M = max(0, made − sold + foreignWeight × bought).
    - The first claim takes min(first wanted, M); the rest take what is left.

- [ ] **Step 1: Write the failing tests** in `needs.test.ts` (with `withNeeds` in `test-rules.ts`) and `economy-day.test.ts`:
  - `"a province's needs are its classes' needs summed"`: 100,000 free people with no buildings are 3,000 nobles and 97,000 serfs. With goods serfs 0.0002 and nobles 0.005: 0.0344 goods a day. With luxuries nobles 0.05: 0.15 a day.
  - `"needs take goods from the stock after the day's goods are made"`: the stock goes down by the needs, and `goods.needs` is the negative of what was taken.
  - `"a stock short of the needs shares what it has; it never goes below 0"`: a stock of 1 against a demand of 4 meets 25%. A stock of −5 (an event) meets 0 and stays −5.
  - `"a market's province takes the first claim on goods"`: two provinces each want 2, the stock holds 3, and one has a full market. The market's province gets 2 and the other 1. `goodsFirstMet` is 2 and `goodsMet` is 3.
  - `"a half-staffed market claims half its province's needs first"`: `marketShare` is ONE/2.
  - `"luxuries met are shared the same way, the market's claim first"`: `needsMet` with made 3, sold 0 and wanted 4, of which 2 are first. `luxuriesFirst` is ONE and `luxuriesRest` is ONE/2.
  - `"no demand counts as met; no record means goods met and no luxuries"`.
  - `"a million people's needs don't overflow"`: `classNeeds` of a 1,000,000-person province with the base pack's needs.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/needs.test.ts src/sim/economy-day.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `needs.ts`, the ledger fields (in `emptyLedger` and `structuredLedger`) and the day's needs in `runEconomyDay`, after workshops and before coal and food:
  - Each owned province in the economy adds its wants, and its first wants: `mul(wanted, market)`.
  - First claims are met from max(0, stock), then the rest from what is left.
  - `luxuriesToday.wanted` is the classes' luxury demand. Delete `economy.luxuries` and its parsing.
- [ ] **Step 4: Run** the same tests. Expected: PASS.
- [ ] **Step 5: Write the target tests** in `base-pack.test.ts`:
  - `"needs at the start are 40-60% of the goods made, and every playable country makes more than its people need"`: day 1's goods made (infrastructure plus workshops at a full share) against `classNeeds`.
  - `"the start's luxury demand is within a tenth of before needs"`: against Task 1's pin.

  Run them. Expected: PASS, or tune per Decision 1 and record the values.
- [ ] **Step 6: Run** `pnpm test > .superpowers/sdd/2026-12-20-phase-17b-needs/task3.log 2>&1; tail -5` that log. Expected: every test passes. A luxury trade or stability test whose numbers move with the new demand is updated to the new figure, with its reason in the ledger.
- [ ] **Step 7: Commit** `feat: classes want goods and luxuries; a market's province is served first`.

### Task 4: Moods move stability and tax

**Files:**
- Modify:
  - `src/sim/needs.ts`, `src/sim/stability.ts`, `src/sim/province-output.ts`, `src/sim/classes.ts`
  - `src/sim/economy-state.ts` (`StabilityRecord`), `src/sim/government-rules.ts`
  - The content files that parsed the removed stability values
- Test: `src/sim/needs.test.ts`, `src/sim/stability.test.ts`, `src/sim/province-output.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: Task 3's `needsMet`, `marketShare`; `foodUnmetShare`; `classTaxParts` (17a).
- Produces:
  - `provinceMood(state: GameState, rules: GameRules, key: string): Mood`, with `Mood = { food: Fixed; goods: Fixed; luxuries: Fixed; happy: Fixed; unhappy: Fixed }` read from the owner's `lastMonth` (Decision 3). Unowned land is all met and nobody happy.
  - `contentmentPoints(rules, mood): Fixed` = happy × 10 + unhappy × −20.
  - `countryContentment(state, rules, country): { happy: Fixed; unhappy: Fixed }`, tax-weighted over its provinces in the economy:
    - happy weighted by the luxury-wanting classes' tax;
    - unhappy by all classes' tax.
  - `luxuryClassTax(rules, here): Fixed`: the middle, elites' and nobles' parts of `classTax`, before ÷ `perPopulation`, computed inline as `classTax` is.
  - `StabilityRecord.causes`: `luxuries` is replaced by `happy` and `unhappy`, and `StabilityRecord.food` is removed.
  - `localCauses(...)` gains `contentment` = the province's contentment points − the country's (Decision 2).

- [ ] **Step 1: Write the failing tests:**
  - `needs.test.ts`:
    - `"a class short of goods is unhappy in that share"`: goods met 70% → unhappy 30%, happy 0.
    - `"partial luxuries make that share happy; serfs are never happy"`: food and goods met, luxuries 60% → happy 60% for nobles. The province's happy share among those who can be happy is 60%.
    - `"short of food, every class is unhappy by the country's unmet share"`.
    - `"a province ceded mid-month reads its new owner's last month and has no first claim"`.
  - `stability.test.ts`:
    - `"a country meeting its needs and 60% of luxuries gains +6"`: replaces the luxury cause test.
    - `"a country 30% short of goods loses 6 points of target"`.
    - `"famine lowers the target, not a push"`: food 50% unmet → unhappy cause −10. Its `lastStability` has no food field, and stability moves 2 points toward the target.
    - `"a province with a market whose needs are met is more stable than its country"`: local contentment equals its points − the country's.
    - `"variety still counts, × the luxury share"`.
  - `province-output.test.ts`:
    - `"a happy class pays 10% more tax"`: a province whose luxury classes are all happy gets its tax + 10% × their share of the class tax.
    - `"a country with no record pays no happy bonus"`.
  - `"a million-person province's mood weighting doesn't overflow"` (use `mulWide` where a tax part × a share can pass 2^53).
- [ ] **Step 2: Run** `pnpm vitest run src/sim/needs.test.ts src/sim/stability.test.ts src/sim/province-output.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement:**
  - The moods.
  - The stability causes:
    - `stabilityTarget` uses `countryContentment` for `happy` and `unhappy`.
    - `closeStability` loses the food push.
    - `localCauses` adds `contentment`, and `localStability` sums it.
  - The tax: `luxuryTaxBonus` becomes the variety part only. `provinceOutput` adds `mul(happyTax, ratio(mul(luxuryClassTax, happy), classTax))` beside the buildings' bonus, with 0 when the class tax is 0.
  - Delete `stability.luxuries`, `stability.foodShortage` and `luxuries.taxPercent` from the data, schemas and rules. Fix every reader the type checker names.
- [ ] **Step 4: Run** the same tests. Expected: PASS.
- [ ] **Step 5: Write the target test** `"every playable country's first-month stability target is within 2 points of before needs"` against Task 1's pin. Run it. Expected: PASS, or tune per Decision 1 and record.
- [ ] **Step 6: Run** `pnpm test` into the workspace log and read its tail. Expected: every test passes. UI tests that read `causes.luxuries` or `record.food` fail to type-check until Task 8. In this task, keep them compiling by showing `happy` where `luxuries` was and dropping the food row, and leave the new text to Task 8.
- [ ] **Step 7: Commit** `feat: happy and unhappy classes move stability and tax`.

### Task 5: A market earns gold

**Files:**
- Create: `src/sim/markets.ts`, `src/sim/markets.test.ts`
- Modify: `src/sim/game.ts` (`advanceDay`), `src/sim/economy-state.ts` (`gold.markets`, `INCOME_LINES`)
- Test: `src/sim/markets.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: Task 3's ledger needs and `needsMet`.
- Produces:
  - `marketGold(rules: GameRules, ledger: Ledger): Fixed` = goldShare × (goodsFirstMet × goodsValue + luxuriesFirstMet × luxuriesValue).
  - `payMarkets(state: GameState, rules: GameRules): GameState`: each country's market gold added to its gold, `month.gold.markets` and `goldIn`. It runs on the 1st before `closeMonth`.

- [ ] **Step 1: Write the failing tests:**
  - `"a market earns 20% of the value of what its province consumed"`: goods first met 10 and luxuries first met 40, at 2.7 and 0.025 → 0.2 × (27 + 1) = 5.6 gold.
  - `"a market whose claim went unmet earns only on what was consumed"`.
  - `"markets are paid on the 1st into last month's Markets line, as income"`: the gold arrives with the closing month's ledger, and `goldIn` counts it.
  - `"a country with no market earns nothing"`.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/markets.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `markets.ts`, the gold line, and `payMarkets` in `advanceDay` beside `payReparations`.
- [ ] **Step 4: Run** the same tests. Expected: PASS.
- [ ] **Step 5: Write the target test** `"a market in each playable capital at the start earns 15-25% of its tax"`. Each playable capital gets a fully staffed market on day 1 (with `fullyStaffed`). After the first month, compare `lastMonth.gold.markets` with the capital's own tax that month (`provinceOutput(...).tax` × the month's days). Run it. Expected: PASS, or tune the two values per Decision 1 and record.
- [ ] **Step 6: Commit** `feat: a market earns gold from what its province consumes`.

### Task 6: The infirmary and the governor's office

**Files:**
- Modify: `src/sim/event-effects.ts` (the `population` effect), `src/sim/month.ts` (`closeMonth` growth)
- Test: `src/sim/event-effects.test.ts`, `src/sim/month.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: Task 3's `provinceEffectTotal`, Task 2's `plagueCut` and `growth`.

- [ ] **Step 1: Write the failing tests:**
  - `"an infirmary halves a plague's deaths"`: a plague's −5% on 100,000 people takes 2,500 with an infirmary and 5,000 without.
  - `"a half-staffed infirmary cuts a quarter"`.
  - `"an infirmary doesn't change a loss that isn't plague"`.
  - `"an infirmary adds 0.25% a year to its province's growth"`: in a month it grows.
  - `"a growing province with an infirmary but a famine doesn't grow"`.
  - `base-pack.test.ts`: `"a staffed governor's office adds 10% tax and 5 local stability"`.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/event-effects.test.ts src/sim/month.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement:**
  - In the `population` effect, when the event records as plague and the share is negative, the share is × (1 − min(ONE, plague cut)).
  - In `closeMonth`, the province's `growth` total is added per Decision 7.
- [ ] **Step 4: Run** the same tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat: the infirmary halves plague deaths and speeds growth`.

### Task 7: 17a's deferred minors

**Files:**
- Modify: `src/sim/classes.ts` (`hireMonth`), `src/sim/navy.ts` (`portCapacity`)
- Test: `src/sim/classes.test.ts`, `src/sim/navy.test.ts`, `src/sim/game.test.ts`

- [ ] **Step 1: Write the failing tests:**
  - `"a palace outside the capital lets its staff go on the 1st and hires nobody"`: its middle and elites become serfs, and its province's class tax falls.
  - `"a port with 98% of its staff holds its full 25 warships"`: capacity rounds up with staffing.
  - `game.test.ts`, `"a province ceded mid-month pays serfs' and nobles' tax that day and rehires on the 1st"`. Cede a staffed province, then:
    - check its next day's tax is `classTax` of an unstaffed province;
    - check that on the 1st its buildings hire under the new owner.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/classes.test.ts src/sim/navy.test.ts src/sim/game.test.ts`. Expected: the first two FAIL. The third may pass on today's code: it pins behavior, so ledger the result.
- [ ] **Step 3: Implement** both fixes. In `hireMonth`, a building that fails `buildingWorks` empties its staff and is skipped. In `portCapacity`, round up with staffing.
- [ ] **Step 4: Run** the same tests. Expected: PASS.
- [ ] **Step 5: Commit** `fix: a palace outside the capital lets its staff go; port capacity rounds up`.

### Task 8: Moods, needs and markets on screen

**Files:**
- Modify:
  - `src/ui/economy-view.ts`, `src/ui/stability-view.ts`
  - `src/ui/ProvincePanel.tsx`, `src/ui/EconomyPanel.tsx`
  - `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
  - `src/ui/e2e-hook.ts`
- Create: `tests/e2e/markets.spec.ts`
- Test: `src/ui/economy-view.test.ts`, `src/ui/stability-view.test.ts`, `src/ui/ProvincePanel.test.tsx`, `src/ui/e2e-hook.test.ts`

**Interfaces:**
- Consumes: `provinceMood`, `countryContentment`, `localCauses().contentment`, `Ledger.goods.needs`, `Ledger.gold.markets`.
- Produces:
  - `ClassLine` gains `mood: { happy: number; content: number; unhappy: number } | null`, in percent; null for unowned land.
  - `ProvinceEconomyView.needs: { goods: number; luxuries: number }`, in percent met.
  - The hook's `building(province, building, staffed?: boolean)` adds the building fully staffed when `staffed` is true.

- [ ] **Step 1: Write the failing tests:**
  - `economy-view.test.ts`:
    - `"a province's classes show their mood"`: nobles 60% happy and 40% content.
    - `"a province shows its needs met"`.
    - `"the goods breakdown has a People's needs line"`.
    - `"the gold breakdown has a Markets line"`.
    - `"the luxuries breakdown calls demand the people's needs"`.
  - `stability-view.test.ts`:
    - `"the stability breakdown names happy and unhappy people"`.
    - `"no food row is left"`.
    - `"a province's breakdown shows its contentment against the country's"`.
  - `ProvincePanel.test.tsx`: `"a class's mood is shown"` (`data-testid="province-class-nobles"` contains "60% happy").
  - `e2e-hook.test.ts`: `"building(..., true) adds it fully staffed"`.
- [ ] **Step 2: Run** `pnpm vitest run src/ui`. Expected: FAIL.
- [ ] **Step 3: Implement.** English text:
  - The class line gains `' — {happy}% happy, {content}% content, {unhappy}% unhappy'`, with parts at 0% left out.
  - Needs: `'Needs met: goods {goods}%, luxuries {luxuries}%'`.
  - Goods line: `"People's needs"`. The luxury wanted row: `"People's needs"`. Gold line: `'Markets'`.
  - Stability notes:
    - `'Happy people ({share}% of those who can be): {change}'`
    - `'Unhappy people ({share}%): {change}'`
    - Local: `'Contentment here against the country: {change}'`.

  Remove the luxuries note and the food row keys. A test checks English has every key asked for.
- [ ] **Step 4: Run** `pnpm vitest run src/ui`. Expected: PASS.
- [ ] **Step 5: Write** `tests/e2e/markets.spec.ts`, `"a market pays its gold on the 1st"`:
  - Build a staffed market in the player's capital through the hook.
  - Run to February at speed 5.
  - Open the Economy panel's gold breakdown and expect a `Markets` row with a positive value.
- [ ] **Step 6: Run** `pnpm build:e2e && pnpm exec playwright test tests/e2e/markets.spec.ts`. Expected: PASS. Then run all of `pnpm test:e2e`. Expected: every test passes, with any test whose stability or luxury text changed updated and ledgered.
- [ ] **Step 7: Commit** `feat: classes' moods, needs and markets on screen`.

### Task 9: Wiki, design docs, soak and the ready check

**Files:**
- Modify:
  - The wiki in `content/base/wiki/en/`: `social-classes.md`, `buildings.md`, `stability.md`, `luxuries.md`, `food.md`, `gold-and-tax.md`
  - The design docs: `docs/design/04-resources-economy.md`, `05-buildings.md`, `06-government.md`, `20-update-1.md`, `roadmap.md`
  - `src/data/content/ai-soak.test.ts`

- [ ] **Step 1: Wiki:**
  - Social classes gains "Needs" and "Contentment".
  - Buildings gains Governor's office, Market and Infirmary sections.
  - Stability: happy and unhappy people replace luxuries and the food push. Food shortage now lowers the target.
  - Luxuries: the classes' demand and the market's first claim.
  - Food: the national push is gone; the local shortfall stays.
  - Gold and tax: the happy tax and the Markets line.

  Every link and placeholder must pass the base-pack test.
- [ ] **Step 2: Design docs:**
  - "As built in Phase 17b" in 04, 05 and 06, with the tuned values and Decisions 2-7.
  - In Update 1, drop "(Proposed)" from Needs and contentment and New buildings, with the final values.
  - Record 17b on the roadmap.
- [ ] **Step 3: Soak:** print each great faction's months with more than 10% of its people unhappy. Print only; it is not checked. Run `pnpm test:soak --silent=false` into the workspace log. Expected: every check passes. Report the unhappy months, Mercia's navy and the integrations against 17a's run.
- [ ] **Step 4: Ready check:** `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`. Expected: all pass. The fleet-year speed test stays under 2.5 s, and the all-AI year under its bound.
- [ ] **Step 5: Commit** `docs: Phase 17b's needs, contentment and buildings in the wiki and design docs`.
