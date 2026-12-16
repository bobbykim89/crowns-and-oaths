# Phase 13b: The AI's Economy, Trade and Diplomacy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let every AI country run its own economy and diplomacy, as the spec's 13b rules lay out. It builds, sets its tax level, hires and fires advisors, researches and opens trade routes. It proposes, signs and breaks treaties and embargoes. It offers treaties to the player through a dialog. Research and cargo now run for every country, and the world log records treaties.

**Architecture:** 13b adds four AI steps to the monthly think that 13a built (`src/sim/ai.ts`), each in its own file:
- `ai-economy.ts`: settings (tax level, research picks), building and advisors.
- `ai-trade.ts`: trade routes.
- `ai-diplomacy.ts`: treaties and embargoes.

Like 13a's steps, each one lists ordinary commands, which go through `applyCommand`. Two systems that today run only for the player open to every country: research (`research-day.ts`) and cargo (`trade-day.ts`). A treaty proposed to the player becomes a new `ask` kind, answered through 13a's `answerAsk` and shown by the existing popup.

**Tech Stack:** TypeScript, React, Vitest, Playwright, Zod (via `src/data/zod.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-14-phase-13-ai-design.md`. The sections that apply: Intent; Goals 13b; "Rules: economy, trade and diplomacy (13b)"; The AI's turn (crisis first: the food shortfall lands here); Notices and the world log (treaties signed and broken); UI (the treaty proposal dialog, and the Diplomacy panel showing a country's treaties with others); Testing (the 13b soak, speed and e2e); Docs to update.

**Design sources:**
- `docs/design/16-ai.md`: Goal profiles, and "As built in Phase 13a", which 13b extends.
- `08-diplomacy.md`, `09-trade.md`, `06-government.md`, `05-buildings.md`, `13-research.md`.

## Global Constraints

- **Headless rules:** `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`. Rules take their data as arguments, and randomness comes only from `src/sim/dice.ts`.
- **Data, not code:** every number is a tuning value in `content/base/common/ai.json`, never in code. Amounts are `Fixed` (millionths).
- **Visible text:** every string the player reads is a localization key in `content/base/localization/en/`, named in `src/ui/text-keys.ts`.
- **Zod and TDD:** `import { z } from '../zod'`. Each step's test is written and seen to fail before the code.
- **Same rules (spec):** the AI acts only through `applyCommand`, so it is refused exactly as the player is. It never gets resources, discounts or knowledge the player doesn't.
- **Building (spec):** at its think, the AI starts a project if its gold covers 6 months of expenses plus the cost. It picks the project (a building or an infrastructure level) its profile scores best by payback: its output gain against its cost, weighted. Farms count more when food is short, trade buildings for trade-minded profiles, fortresses on a rival's border. At most one new project a month.
- **Tax level (spec):** High while stability is 60 or more and no province revolts; Low below 30; otherwise Moderate.
- **Advisors (spec):** the AI hires the best candidate its profile wants when the upkeep leaves its gold rising, and fires one when gold is negative.
- **Research (spec):** whenever a slot is free, the AI picks the research its profile weights most (military when a rival is stronger, commerce for trade-minded profiles). Research runs for every country.
- **Trade routes (spec):** the AI opens foreign and domestic routes when it has free merchants, choosing the best expected income, and only with partners that aren't its rivals. Cargo needs and route upkeep run for every country.
- **Treaties (spec):**
  - The AI proposes the treaties its profile wants, when the acceptance total says yes: non-aggression pacts with strong neighbours it doesn't plan to fight, defensive pacts and alliances with friends against a common rival, customs unions with trade partners, and embassies first.
  - It breaks a treaty only to declare war on its partner.
  - It embargoes rivals when its profile says so.
  - Improving relations also serves the treaties it wants.
- **Proposals to the player (spec):** an AI proposes treaties to the player too, at most once per treaty kind per 12 months. The player sees a dialog with Accept or Decline, and declining costs nothing.
- **Crisis first (spec):** negative gold and a food shortfall are handled before goals. Rebels and the army's gold were done in 13a; 13b adds firing an advisor and buying food.
- **The world log (spec):** it records treaties signed and broken. Its notices follow 13a's rule: a notice only for what touches the player.
- **Anti-goals (spec):**
  - No rubber band.
  - No frozen or bankrupt AI: a country that sits at negative gold for years, or never acts, is a bug.
  - No slow game: a year of the base game with every AI acting stays under the 2-second test limit, aiming for under 1 second.

## Decisions this plan makes (for the developer to check)

1. **How many moves a think makes.**
   - 13a's steps (peace, war, recruiting) keep the profile's `actionsPerMonth` cap.
   - 13b's four steps each issue **at most one command a think**, outside that cap: diplomacy, trade, building, advisors. At war, recruiting fills the cap, and a war of years must not stop a country's building and trade. One project a month is also what the spec allows.
   - The **tax level and research picks are settings**, not moves. They are issued whenever they change, outside any cap.
   - The crisis stays uncapped, as in 13a.
2. **New profile fields.**

   | Field | What it means |
   |---|---|
   | `tradeMinded: boolean` | Values merchants: trade buildings and routes |
   | `research: ResearchCategory[]` | The categories it keeps busy; military is added while a reachable rival is stronger |
   | `advisors: string[]` | The advisor types it hires, in order |
   | `embargoRivals: boolean` | Whether it embargoes its rivals |

   The values per profile are in Task 1, from `16-ai.md`'s profile table.
3. **New numbers** in `ai.json` under `economy`:
   - `highTaxFrom` 60 and `lowTaxBelow` 30 (spec), with the three tax level ids named in data.
   - `foodShortDays` 30: food is short when the stock is below 30 days of demand.
   - `foodShortWeight` 3: food counts 3× when short.
   - `fortressGoldPerMonth` 2: what a fortress on a rival's border is worth, since it makes no output.
   - `proposeToPlayerMonths` 12 (spec).

   The building reserve reuses 13a's `reserveMonths` (6, the spec's number).
4. **What things are worth.** A project's or route's worth is a month's gold equivalent at the trade values in `common/trade.json` (`values`: food 0.05, goods 1, minerals 0.1, and so on; gold 1). It uses the game's own prices, not new numbers.
   - A merchant is worth a new route's first month: `merchantGoldPerMonth` × `relationship.start` ÷ 100, which is 3 gold. Only trade-minded profiles count it.
   - In 13b the AI builds only buildings with a worth: output, merchants or a border fortress. Universities, barracks, stables, shipyards, military ports and patrol offices wait for later tuning or 13c.
5. **Treaty logging.** Embassies and embargoes are not logged (frequent and minor). Every other treaty signed or broken is. A treaty the player signs or breaks is logged without a notice, as 13a does for the player's own peace.
6. **Breaking a treaty.** The AI breaks only a **non-aggression pact**, and only **with a rival**, in the same think as declaring war on it (both under the war step's cap). Alliances and defensive pacts are its friends', and it never breaks them.
7. **The soak's debt rule.** It is scoped like 13a's. No AI country stays below 0 gold for 12 months running while it earns tax and pays for regiments, commanders or advisors. Debt from warship upkeep belongs to 13c, and debt from land that has fallen into revolt belongs to 13d. A run of `master` on 2026-12-15 showed exactly those two: Dagoria, Sarga and Mercia were in debt for years with no tax at all, paying only warship upkeep.

## Review Focus

1. **A country with no land, a dormant one, or one with no last month yet.** Every 13b step and setting issues nothing for it and never throws. With no gold rise on record, nothing is hired. (Task 3 pins the landless and dormant cases; Task 5, the first month.)
2. **AI research and notices.** `notify` always posts to the player, whichever country the notice names. Research running for every country must not post an AI's "research finished" or "boost off" notice to the player. (Task 2.)
3. **A proposal answered after it went stale.** The proposer may have lost its power, gone to war with the player, or already have the treaty. Accept is disabled with the reason, and declining still clears the ask. A second proposal of the same kind within 12 months is refused even if the first is still unanswered. (Task 7.)
4. **Breaking treaties.** The AI never breaks an alliance or defensive pact, never breaks a non-aggression pact with a non-rival, and never breaks one without declaring in the same think. (Task 8.)
5. **A sea route with no cargo ships.** Once cargo runs for every owner, such a route moves nothing. The AI must value it at its cargo share, so it doesn't open routes that earn nothing. (Task 6.)

---

## File structure

| File | Responsibility |
|---|---|
| `content/base/common/ai.json`, `src/data/content/ai-schemas.ts`, `ai-content.ts`, `src/sim/ai-rules.ts` | The 13b profile fields and `economy` numbers |
| `src/sim/research-day.ts` | Research for every country with land |
| `src/sim/trade-day.ts` | Cargo share per route owner |
| `src/sim/ai-economy.ts` (new) | `settingMoves` (tax level, research picks), `buildMove` and `projectValue`, `advisorMove`, `expensesOf`, `foodShort` |
| `src/sim/ai-trade.ts` (new) | `routeValue`, `routeMove`, `foodRouteMove` |
| `src/sim/ai-diplomacy.ts` (new) | `treatyWants`, `diplomacyMove`, `embargoMove` |
| `src/sim/ai.ts` | The think: crisis, then settings, then 13a's capped steps, then 13b's one-each steps; the crisis fires an advisor and buys food |
| `src/sim/ai-war.ts` | Improving toward wanted treaties; a rival under a non-aggression pact can be a war target; break then declare |
| `src/sim/economy-state.ts`, `diplomacy.ts`, `diplomacy-commands.ts`, `treaties.ts`, `war-commands.ts` | The `treaty` ask, `proposedToPlayer`, `signingProblem`, the answer |
| `src/sim/world-log.ts`, `src/ui/world-log-view.ts` | `treatySigned` and `treatyBroken` entries |
| `src/ui/event-view.ts`, `src/ui/diplomacy-view.ts`, `DiplomacyPanel.tsx`, `src/ui/e2e-hook.ts` | The proposal dialog, a country's treaties with others, the `propose` hook |
| `src/data/content/ai-soak.test.ts` | The 13b soak assertions |

---

### Task 1: Profile fields and numbers for 13b

**Files:**
- Modify: `content/base/common/ai.json`, `src/data/content/ai-schemas.ts`, `src/data/content/ai-content.ts`, `src/sim/ai-rules.ts`, `src/sim/test-rules.ts` (the test AI rules), `src/data/content/test-pack.ts` (TEST_AI)
- Test: `src/data/content/ai-content.test.ts`

**Interfaces:**
- Produces:
  - `AiProfile` gains `tradeMinded: boolean`, `research: readonly ResearchCategory[]`, `advisors: readonly string[]` and `embargoRivals: boolean`.
  - `AiRules` gains `economy: { tax: { high: string; moderate: string; low: string; highFrom: Fixed; lowBelow: Fixed }; foodShortDays: number; foodShortWeight: Fixed; fortressGoldPerMonth: Fixed; proposeToPlayerMonths: number }`.

- [ ] **Step 1: Write the failing tests** in `ai-content.test.ts`:
  - `'ai.json gives each profile its trade-mindedness, research, advisors and embargoes'`. For base content, expect `profileOf(rules, 'muberk')` to match `{ tradeMinded: true, research: ['commerce', 'government', 'production'], advisors: ['commerce', 'exterior', 'treasury'], embargoRivals: false }`. Expect `rules.ai.economy` to equal `{ tax: { high: 'high', moderate: 'moderate', low: 'low', highFrom: fixed(60), lowBelow: fixed(30) }, foodShortDays: 30, foodShortWeight: fixed(3), fortressGoldPerMonth: fixed(2), proposeToPlayerMonths: 12 }`.
  - `'ai.json names only known advisor types and tax levels'`. A copy of the pack with `advisors: ['spymaster']` on one profile and `economy.tax.high: 'crushing'` reports `profiles.<i>.advisors: unknown advisor type "spymaster"` and `economy.tax.high: unknown tax level "crushing"`.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/ai-content.test.ts`. Expected: FAIL (the fields don't exist).
- [ ] **Step 3: Implement.**
  - Add the schema fields. `research` is `z.array(z.enum(['commerce','government','military','production']))`; `advisors` is `z.array(id)`.
  - Map the fields, `percent`/`fixed` as the types say, and add the content checks.
  - Profile values in `ai.json` (tradeMinded / research / advisors / embargoRivals):

    | Profile | tradeMinded | research | advisors | embargoRivals |
    |---|---|---|---|---|
    | aidmir | false | military, government, production | interior, treasury, justice | true |
    | seirone | false | production, government, commerce | interior, treasury, exterior | false |
    | federation | false | production, commerce, government | treasury, commerce | false |
    | leon | true | commerce, production, government | commerce, treasury, exterior | false |
    | mercia | true | commerce, military | commerce, treasury | true |
    | muberk | true | commerce, government, production | commerce, exterior, treasury | false |
    | kush | false | production, government | treasury, interior | false |
    | defensive | false | production | treasury | false |
    | rebel_state | false | military, government | interior | false |

  - The test rules' profiles: `southern` is tradeMinded false, research `['production']`, advisors `['treasury']`, embargoRivals true. `defensive` is false, `['production']`, `['treasury']`, false. Copy the base `economy` block.
- [ ] **Step 4: Run** the same test, then `pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ai): profile fields and numbers for the AI's economy and diplomacy`.

### Task 2: Research and cargo for every country

**Files:**
- Modify: `src/sim/research-day.ts`, `src/sim/trade-day.ts`
- Test: `src/sim/research-day.test.ts`, `src/sim/trade-day.test.ts`
- Docs: `docs/design/13-research.md` (as built: research runs for every country; only the player hears of it); `docs/design/09-trade.md` (cargo for every owner)

**Interfaces:**
- Produces: `researchDay(state, rules)` now runs for every country that holds land and isn't dormant. `tradeDay` cuts each sea route by its owner's `cargoShare`.

- [ ] **Step 1: Write the failing tests.**
  - `'every country with land researches; only the player hears of it'`. South gets an active project 1 point short of its cost and research points ≥ 1. After `researchDay`, south's project is in `finished`, and the player's pending list holds no `researchFinished` notice naming south.
  - `'a country with no land or a dormant one does not research'`. Give it an active project; its progress is unchanged.
  - In `trade-day.test.ts`, mirror the existing player cargo test with **south** as the owner of a sea route and no cargo ships: `'an AI owner short of cargo ships moves its sea route's share'`. The route's `limit` is `'cargo'`, and its units are what the player's case gives for the same share.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/research-day.test.ts src/sim/trade-day.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Turn `researchDay`'s body into `countryResearchDay(state, rules, country)`. Loop it over `rules.countries` with a `CountryState`, a research state, land (`ownedBy` non-empty) and `!isDormant`.
  - Call `notify` only when `country === state.player`, because `notify` always posts to the player.
  - In `tradeDay`, compute `cargoShare` once per route owner a day (a `Map`), in place of the player-only share.
- [ ] **Step 4: Run** both test files and `pnpm vitest run src/sim`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sim): research and cargo for every country`.

### Task 3: The think's new shape; tax level and research picks

**Files:**
- Create: `src/sim/ai-economy.ts`, `src/sim/ai-economy.test.ts`
- Modify: `src/sim/ai.ts`, `src/sim/ai-armies.ts` (export `rivalThreat` and `incomeOf`), `src/sim/index.ts` (exports the soak needs)
- Docs: `docs/design/06-government.md` (the AI's tax level)

**Interfaces:**
- Consumes: `AiRules.economy.tax` and `AiProfile.research` (Task 1); `projectState` (`research-commands.ts`); `rivalThreat` and `strengthOf`.
- Produces:
  - `wantedTaxLevel(state, rules, country): string`
  - `settingMoves(state, rules, country): Command[]`
  - In `ai.ts`, `type OneStep = (state, rules, country) => Command | null` and `ONE_EACH: readonly OneStep[]`. This task leaves it empty. Tasks 4, 5, 6 and 8 each put their step in its place, so the list ends as `[diplomacyMove, routeMove, buildMove, advisorMove]`.
  - `think` runs: crisis → settings → 13a's capped `STEPS` → each `ONE_EACH` step once, issuing its command through `tryCommand`.

- [ ] **Step 1: Write the failing tests** in `ai-economy.test.ts`:
  - `'the tax level follows stability: high from 60 with no revolt, low below 30, else moderate'`. Stability 60 → `'high'`. Stability 60 with one own province in revolt → `'moderate'`. Stability 29 → `'low'`. Stability 45 → `'moderate'`.
  - `'settings set the tax level only when it differs'`. At moderate with stability 45 → no `setTaxLevel`. At moderate with stability 70 → `{ type: 'setTaxLevel', level: 'high' }`.
  - `'an AI picks the cheapest open project in each category its profile works in'`. South (research `['production']`, nothing active) → exactly one `pickResearch`: the open production project of lowest cost (ties in data order).
  - `'military joins the categories while a reachable rival is stronger'`. North with 10 knights, south with none → south's settings also pick the cheapest open military project.
  - `'a country with no land or a dormant one gets no settings'` → `[]`.
  - In `ai.test.ts`: `'the think sets tax and research beyond actionsPerMonth'`. With south's profile at `actionsPerMonth: 0` (via `withRules`) and stability 70, after its think south's tax level is `high` and it has an active production project.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/ai-economy.test.ts src/sim/ai.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the signatures above. The research categories are `profile.research`, plus `'military'` when `rivalThreat > strengthOf(state, rules, [country])`, in `RESEARCH_CATEGORIES` order. Each category gets a pick only when it has no active project.
- [ ] **Step 4: Run** the tests and `pnpm vitest run src/sim`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ai): the AI sets its tax level and picks research`.

### Task 4: Building

**Files:**
- Modify: `src/sim/ai-economy.ts`, `src/sim/ai.ts` (add `buildMove` to `ONE_EACH`)
- Test: `src/sim/ai-economy.test.ts`
- Docs: `docs/design/05-buildings.md` (how the AI builds)

**Interfaces:**
- Consumes: `commandRefusal`, `commandCost` (`commands.ts`), `provinceOutput`, `rules.trade.values`, `foodShort` (defined here, and reused by Task 6 from this file), `rivalOf`.
- Produces:
  - `foodShort(state, rules, country): boolean`: food stock below `foodDemand × foodShortDays`.
  - `expensesOf(state, country): Fixed`: last month's running bills, ≥ 0. That is −(upkeep + advisors + navy + admirals + merchantFleet + armies + commanders + min(0, reparations)).
  - `projectValue(state, rules, country, command: BuildCommand): Fixed`: a month's gold equivalent.
  - `buildMove(state, rules, country): Command | null`

- [ ] **Step 1: Write the failing tests:**
  - `'a project is worth its province's output gain a month at trade values, less its upkeep'`. A tax office in north's `a`: `projectValue` equals 30 × (the day's tax + corruption with the office − without) − 0.5. Compute the "with" side through `provinceOutput` on a state whose province lists the office.
  - `'food counts foodShortWeight times while food is short'`. A farm's value with north's food stock at 0 is 3 × its value with a full stock.
  - `'merchants count for a trade-minded profile only'`. A merchant guild in a capital: the trade-minded value exceeds the other by 2 × 3 gold (two merchants at a new route's 3 gold).
  - `'a fortress is worth fortressGoldPerMonth on a rival's border, nothing elsewhere'`. On the test map `c` borders only the unowned `d`, so south's fortress in `c` is worth ≤ 0 (its upkeep). With `withProvince(s, 'd', { owner: 'north' })`, `c` borders its rival's land and the fortress is worth `fixed(2)` less its upkeep.
  - `'the AI builds nothing while its gold doesn't cover 6 months of expenses plus the cost'`. Gold = 6 × expenses + cost − 1 → `null`; + 1 → a command.
  - `'the think starts the best-paying project, one a month'`. South with ample gold and goods: after its think, exactly one province of south's has `construction`, and it is the candidate with the highest value ÷ (gold cost + goods cost × goods value).
- [ ] **Step 2: Run** `pnpm vitest run src/sim/ai-economy.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `projectValue` takes the day's change across these lines, each valued by `rules.trade.values` (gold 1; food × `foodShortWeight` when short): tax + corruption, farming, minerals, coal, goods, luxuries, and `workshop.goods + workshop.equipment − workshop.minerals`. It multiplies by 30 and subtracts the change in upkeep. It adds merchants (trade-minded only) and the fortress worth. Merchants come from the building's `effects.merchants` (the province's terrain overlay first).
  - `buildMove` scores every own province × every building, then `raiseInfrastructure`. It keeps those `commandRefusal` passes. It skips everything when gold < `reserveMonths × expensesOf + cost.gold`. Best payback > 0 wins; ties go by province order, then building data order, infrastructure last.
- [ ] **Step 4: Run** the tests, then `pnpm vitest run src/data/content/base-pack.test.ts -t "every AI acting"` (the speed limit). Expected: PASS.
- [ ] **Step 5: Commit** `feat(ai): the AI builds by payback`.

### Task 5: Advisors

**Files:**
- Modify: `src/sim/ai-economy.ts`, `src/sim/ai.ts` (add `advisorMove` to `ONE_EACH`, after `buildMove`; the crisis fires one)
- Test: `src/sim/ai-economy.test.ts`, `src/sim/ai.test.ts`
- Docs: `docs/design/06-government.md` (the AI's advisors)

**Interfaces:**
- Consumes: `ledgerChange`, `findCandidate`, `rules.advisors.salaryPerStat`.
- Produces: `advisorMove(state, rules, country): Command | null`. `crisisMoves` gains a first rule: with gold below 0 and an advisor hired, fire the one with the highest salary (ties go by advisor type data order), one a think.

- [ ] **Step 1: Write the failing tests:**
  - `'the AI hires the best wanted candidate when last month's gold rose by more than the salary'`. South's last month gold +5, an empty treasury post, and candidates of stat 2 and 4 → hire the stat-4 one (salary 4 < 5).
  - `'it hires none when the salary would leave its gold falling'`. Gold rose by 3, and the best candidate costs 4 while a stat-2 one costs 2 → hire the stat-2. A rise of 0 (the first month included) → `null`.
  - `'a filled post or an unwanted type is never hired'`.
  - In `ai.test.ts`: `'in debt the think fires its costliest advisor, one a think'`. Two advisors, gold −10 → after the think, the higher-salaried one is gone and the other stays.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/ai-economy.test.ts src/sim/ai.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the interfaces. A type's salary is `salaryPerStat × stat` a month. Types are tried in `profile.advisors` order, and each must have an empty post. Within a type, the candidate is the highest stat whose salary is below last month's gold change.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ai): the AI hires advisors it can afford and fires one in debt`.

### Task 6: Trade routes and the food crisis

**Files:**
- Create: `src/sim/ai-trade.ts`, `src/sim/ai-trade.test.ts`
- Modify: `src/sim/ai.ts` (add `routeMove` to `ONE_EACH`, before `buildMove`; the crisis issues `foodRouteMove` when food is short)
- Docs: `docs/design/09-trade.md` (how the AI trades)

**Interfaces:**
- Consumes: `tradeRefusal`, `monthlyCapacity`, `routePath`, `cargoShare`, `foodDemand`, `rivalOf`, `foodShort` (Task 4), `provinceOutput`.
- Produces:
  - `routeValue(state, rules, country, command: Extract<TradeCommand, { type: 'openRoute' | 'openDomesticRoute' }>): Fixed`: gold a month.
  - `routeMove(state, rules, country): Command | null`
  - `foodRouteMove(state, rules, country): Command | null`: the best `buy` route for food, only while `foodShort`.

- [ ] **Step 1: Write the failing tests** in `ai-trade.test.ts`:
  - `'a domestic route is worth 5% of its province's tax a month'`. Expect 30 × the province's daily tax × `domestic.taxPercent`.
  - `'selling a spare good is worth the new route's capacity or the spare, whichever is less, plus the tariff'`. A new route has one merchant at `relationship.start`. With 100 goods spare → 3 × 1.1. With 1 good spare → 1 × 1.1.
  - `'food and luxuries sell only to a partner that wants them'` → 0 when the partner's wants are ≤ 0.
  - `'a sea route's value is cut to the owner's cargo share'`. South with no cargo ships, sea path → 0.
  - `'an AI with a free merchant opens the route worth most, never with a rival'`. South's rival north is the only other country, so international is out, and south opens its best domestic route. With `withEast()` (east owning land and friendly), it opens a sell route to east when that is worth more.
  - `'short of food, the think opens a route buying food at its crisis, beyond the month's limits'`. South's food is 0, east has spare food, and actionsPerMonth is 0 → after the think, south owns a `buy` food route with east.
  - `'no free merchant, no route'` → `null`.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/ai-trade.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - A new route's capacity: `monthlyCapacity` on a route of one merchant at `relationship.start`.
  - Sell value: min(capacity, spare × value) × (1 + tariff) × (sea ? owner's `cargoShare` : 1). Spare is food above `spareAboveDays` of demand, luxuries made minus sold, else the stock. Food and luxuries also need the partner's wants > 0.
  - Buy food value, only while short: `foodShortWeight` × capacity × the cargo cut, when the partner has spare food. A buy route for anything else is worth 0.
  - Domestic value: as in the test.
  - `routeMove` tries every own province (domestic), every good × every partner that isn't a rival (sell), and food (buy, while short). It keeps those `tradeRefusal` passes. Best value > 0 wins; ties go to international first, then partner order, then good order.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ai): the AI opens trade routes and buys food when short`.

### Task 7: Treaties proposed to the player

**Files:**
- Modify:
  - `src/sim/economy-state.ts` (the `Ask` union) and `src/sim/diplomacy.ts` (`DiplomacyState.proposedToPlayer`, `startingDiplomacy`)
  - `src/sim/treaties.ts` (`signingProblem`), `src/sim/diplomacy-commands.ts` (propose to the player), `src/sim/war-commands.ts` (`askProblem`, `answerAsk`)
  - `src/ui/event-view.ts` (the `treaty` popup), `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`, `src/ui/e2e-hook.ts` (`propose`)
- Test: `src/sim/diplomacy.test.ts`, `src/sim/war-sides.test.ts` (beside 13a's ask tests), `src/ui/event-view.test.ts`, `tests/e2e/wars.spec.ts` (or a new `tests/e2e/proposals.spec.ts`)
- Docs: `docs/design/08-diplomacy.md` (proposals to the player), `docs/design/17-ui-controls.md` (the dialog), wiki `content/base/wiki/en/diplomacy.md` (a section: other countries propose to you)

**Interfaces:**
- Produces:
  - `Ask` gains `| { kind: 'treaty'; from: string; treaty: ProposedTreaty }`.
  - `DiplomacyState` gains `proposedToPlayer: Readonly<Record<string, number>>` (`${from}:${treaty}` → the day proposed).
  - `signingProblem(state, rules, from, to, treaty): Refusal | null`: `proposalProblem` without the acceptance step. `proposalProblem` keeps its order of checks.
  - A `propose` command whose target is `state.player`: refused with `ui.diplomacy.askedRecently` within `proposeToPlayerMonths` of the same proposer's same kind, after the usual checks (acceptance included). Applied, it records the day and puts the ask; nothing is paid until the player accepts.
  - The e2e hook gains `propose(from: string, treaty: string): void`. It applies the `propose` command for `from` toward the player, first signing `from` an embassy with the player (via `withTreaty`'s pattern) when the treaty needs one.

- [ ] **Step 1: Write the failing tests:**
  - `'an AI proposing to the player asks, and pays nothing until the player signs'`. North is the player; south proposes `nonAggression` (embassy and relationship set). No treaty yet; north's pending holds `{ kind: 'ask', ask: { kind: 'treaty', from: 'south', treaty: 'nonAggression' } }`; south's power is unchanged.
  - `'a second proposal of the same kind within 12 months is refused, even unanswered; another kind is not'`. Same kind → refusal `ui.diplomacy.askedRecently`. After `monthsToDays(12)` days → allowed. `customsUnion` at once → not refused for that reason.
  - `'signing the asked treaty signs it and the proposer pays; declining costs nothing'`. Accepting → `hasTreaty(nonAggression)`, and south pays the treaty's cost. Declining → no treaty; north's relations, power and stability are unchanged.
  - `'a stale proposal can't be signed: accept is refused with the reason, and declining still clears it'`. South's power is set to 0 → `answerAsk` accept is refused with `ui.diplomacy.notEnoughPower`, and refusing clears the ask. The same holds at war with south (`ui.diplomacy.atWar`).
  - `event-view.test.ts`: `'a treaty proposal shows who proposes what, with Sign and Decline'`. The title names the country and the treaty's name; accept is enabled; the refuse line says declining costs nothing.
  - e2e: `"an AI's treaty proposal opens a dialog, and signing lists the treaty in the Diplomacy panel"`. With the AI off (the e2e default): `relation('leon', 100)`, `propose('leon', 'nonAggression')`. The popup names Leon; click `event-option-accept`; open Diplomacy (`f`); `diplomacy-row-leon` contains the non-aggression pact's name.
- [ ] **Step 2: Run** the unit tests. Expected: FAIL.
- [ ] **Step 3: Implement** the interfaces.
  - In `answerAsk`, handle `treaty` before the war lookup. On accept, sign only when `signingProblem(from, player)` is null, then sign the treaty (Task 9 adds its log line here). `askProblem` refuses accept with `signingProblem`'s refusal.
  - New keys (`ui.yaml`, under `event.ask.treaty`): title `'{country} proposes a {treaty}'`, body `'{country} offers to sign a {treaty} with us.'`, accept `Sign`, refuse `Decline`, refuseLine `Declining costs nothing.` Under `ui.diplomacy`: `askedRecently: 'Proposed to them recently'`.
- [ ] **Step 4: Run** the unit tests, then `pnpm build:e2e && pnpm exec playwright test tests/e2e/<file>`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(diplomacy): AI treaty proposals reach the player as a dialog`.

### Task 8: The AI's diplomacy

**Files:**
- Create: `src/sim/ai-diplomacy.ts`, `src/sim/ai-diplomacy.test.ts`
- Modify: `src/sim/ai-war.ts` (improving toward wants; a non-aggression rival as a war target; break then declare), `src/sim/ai.ts` (prepend `diplomacyMove` to `ONE_EACH`)
- Test: `src/sim/ai-diplomacy.test.ts`, `src/sim/ai-war.test.ts`
- Docs: `docs/design/08-diplomacy.md` (the AI's diplomacy), wiki `content/base/wiki/en/the-ai.md` (how other countries treat each other, in player terms)

**Interfaces:**
- Consumes: `acceptance`, `commandRefusal`, `warTarget`, `strengthOf`, `isFriend`, `rivalOf`, `landNeighbours` (export it from `ai-war.ts`), `hasTreaty`, the routes in `state.trade.routes`, and Task 7's propose-to-the-player path (the player is an ordinary partner here).
- Produces:
  - `treatyWants(state, rules, country): readonly { partner: string; treaty: ProposedTreaty }[]`, in order:
    1. For each friend that shares a rival with it (a country both count as a rival), not at war with it: `alliance`, then `defensivePact` as the fallback.
    2. `nonAggression` with each land neighbour that isn't its `warTarget` and isn't a rival, when its own strength < `profile.ratio` × the neighbour's.
    3. `customsUnion` with each non-rival partner of an international route it owns or that targets it.

    Pairs already holding that treaty are left out (for the fallback, holding the alliance counts).
  - `diplomacyMove(state, rules, country): Command | null`. The first want whose `propose` passes `commandRefusal` wins. If a want fails only for want of an embassy, its `embassy` proposal is tried in its place. With nothing passing, it falls back to `embargoMove`.
  - `embargoMove(state, rules, country): Command | null`. With `embargoRivals`, the first rival in rules order whose `{ type: 'embargo', target, on: true }` passes.
  - `ai-war.ts`:
    - `lowestFriend` becomes `improveTarget`. It returns first the want whose acceptance total is short of 0 and closest to it, with a relationship below 100; then, as before, the friend below 70.
    - `warTarget` no longer skips a **rival** bound only by a `nonAggression` pact.
    - `warMoves`, when ready against a target holding that pact, issues `{ type: 'breakTreaty', target, treaty: 'nonAggression' }` and then `declareWar`.

- [ ] **Step 1: Write the failing tests:**
  - `'an AI proposes a non-aggression pact to a land neighbour too strong to fight, and the neighbour signs by the acceptance rule'`. North has 10 knights and south none, relationship 50 → `diplomacyMove(south)` is `propose nonAggression north` (with an embassy; without one, `propose embassy north` first). After the think, the pact stands and south's power is down by its cost.
  - `'a neighbour it can beat, or one it means to fight, gets no pact'`.
  - `'friends sharing a rival are offered an alliance, a defensive pact when the alliance wouldn't be accepted'`. With `withEast()`, east is south's friend and north is both their rival (set the profiles via `withRules`). At relationship 85 → alliance; at 65 → defensivePact.
  - `'a trade partner not a rival is offered a customs union'`.
  - `'it never proposes to a rival or a country it is at war with'`.
  - `'an AI that embargoes rivals embargoes one below 30, once'`. South, at 20 with north → `embargo north on`; with the embargo standing → nothing.
  - `ai-war.test.ts`:
    - `'an AI improves its relationship with a partner it wants a treaty with when the acceptance falls short'`.
    - `'it breaks a non-aggression pact only to declare war on a rival, in the same think'`. South is ready against rival north under the pact → moves are `[breakTreaty nonAggression north, declareWar north]`, and after the think the pact is gone and the war stands.
    - `'it never breaks an alliance or a defensive pact, nor a pact with a non-rival'`. North stays no war target.
  - `'to the player it proposes through the dialog, once per kind a year'`. North is the player and the want → the ask, then nothing of that kind at the next think.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/ai-diplomacy.test.ts src/sim/ai-war.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the interfaces.
- [ ] **Step 4: Run** the tests and `pnpm vitest run src/sim`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ai): the AI signs, breaks and embargoes by its profile`.

### Task 9: Treaties in the world log; a country's treaties in the Diplomacy panel

**Files:**
- Modify: `src/sim/world-log.ts`, `src/sim/diplomacy-commands.ts`, `src/sim/war-commands.ts` (the accepted proposal), `src/ui/world-log-view.ts`, `src/ui/diplomacy-view.ts`, `src/ui/DiplomacyPanel.tsx`, `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/sim/world-log.test.ts`, `src/ui/world-log-view.test.ts`, `src/ui/diplomacy-view.test.ts`
- Docs: wiki `content/base/wiki/en/world-log.md` (treaties are logged)

**Interfaces:**
- Produces:
  - `LogEntry` gains `| { day; kind: 'treatySigned'; treaty: TreatyKind; a: string; b: string }` and `| { day; kind: 'treatyBroken'; treaty: TreatyKind; breaker: string; partner: string }`.
  - These are logged by `propose` (when it signs), by `breakTreaty`, and by the accepted proposal; embassies are never logged.
  - When the player is a party, the entry goes through `withLog`. Otherwise it goes through `withNews(..., [a, b])`.
  - `DiplomacyDetail` gains `treaties: readonly string[]`, one line per treaty the selected country holds with a country other than the player (embassies left out), for example "Alliance with Leon". It is rendered with `data-testid="diplomacy-treaty"`.

- [ ] **Step 1: Write the failing tests:**
  - `'a treaty signed between AIs is logged; a notice only when it touches the player and the player is no party'`. Embassies and embargoes are not logged.
  - `'a broken treaty is logged with its breaker'`.
  - `'the player's own treaty is logged without a notice'`.
  - World log lines: `'{a} and {b} signed a {treaty}'`, and `'{breaker} broke its {treaty} with {partner}'`. The touches-you toggle counts both countries.
  - `'the selected country lists its treaties with others'`. Leon allied with Muberk, seen as Seirone → `['Alliance with Muberk']`, with no embassy lines.
- [ ] **Step 2: Run** the three test files. Expected: FAIL.
- [ ] **Step 3: Implement** the interfaces and their keys (`ui.log.treatySigned`, `ui.log.treatyBroken`, `ui.diplomacy.treatyWith: '{treaty} with {country}'`).
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(world-log): treaties signed and broken, and each country's treaties`.

### Task 10: The soak, the speed and the docs

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`, `docs/design/16-ai.md` (As built in Phase 13b), `docs/design/roadmap.md`, wiki `content/base/wiki/en/the-ai.md` (economy and research)

- [ ] **Step 1: Write the failing soak assertions** (they fail until Tasks 1-9 have landed; run them now to confirm):
  - `'seed %i: AIs keep out of lasting debt, trade and sign treaties'`.
    - **Debt:** no country's longest run below 0 gold exceeds 365 days. Count only days on which it earns tax (`ownedBy` has a province not `outsideEconomy`) and pays for regiments, commanders or advisors (`upkeepOf > 0` or any advisor hired).
    - **Routes:** each of `aidmir`, `seirone`, `leon`, `mercia`, `muberk` and `kush` has a country owning a route within 5 years. Track the first day during the run.
    - **Treaties:** at least 5 treaties signed among AIs (kind not `embassy`, counted as they appear in `diplomacy.treaties`) within 20 years in the soak (`YEARS ≥ 20`). The default 10-year run asserts at least 1.
  - Keep 13a's assertions. Replace 13a's two-year debt check with the 12-month one above, which includes it.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/ai-soak.test.ts`, then `pnpm test:soak`. Expected: PASS.
- [ ] **Step 3: Check the speed limit:** `pnpm vitest run src/data/content/base-pack.test.ts -t "every AI acting"` passes. Note the logged seconds in the ledger (aim: under 1 s on an idle machine).
- [ ] **Step 4: Measure war frequency** (the developer's 2026-12-15 note: 13b's pacts should make wars rarer). Use a temporary probe, deleted after, on seeds 1 and 2 over 20 years. Record wars declared and the Kush-on-Kush share against the `master` baseline: seed 1 had 26 wars (15 Kush on Kush), seed 2 had 28 (10). Report this in the final message; it is not asserted.
- [ ] **Step 5: Write the docs.** In `16-ai.md`, add "As built in Phase 13b" (the settings, one move per 13b step, building, advisors, research, trade, treaties, the crisis additions, the profile fields). Mark 13b built in `roadmap.md`. In the wiki article `the-ai.md`, explain how other countries build, trade and make treaties.
- [ ] **Step 6: Run the ready check:** `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`, then `pnpm test:soak`. Expected: all pass.
- [ ] **Step 7: Commit** `test(ai): the 13b soak; docs for the AI's economy and diplomacy`.
