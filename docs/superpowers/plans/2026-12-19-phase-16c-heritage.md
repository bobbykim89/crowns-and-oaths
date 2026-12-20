# Phase 16c: Heritage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nine heritages give the countries listed in the spec a small permanent passive. Each heritage is data: a name, a description and stat effects read through a new `heritageBonus` lookup beside research's and the faction's. Every heritage shows in the Faction panel and the Diplomacy view.

**Architecture:**
- A new data file `common/heritage.json` lists each heritage, its countries and its effects. It is checked by Zod in `src/data/content/heritage-content.ts`.
- `src/sim/heritage-rules.ts` has the stat registry and `heritageBonus(rules, country, stat, region?)`.
- Each formula the spec names reads that bonus: ship orders and refits, peace enslavement, integration, monthly growth, battle power, movement, recruit cost and upkeep.
- Exiles is a one-off change to the 149 scenario's populations.
- A `heritageView` feeds the Faction panel and the Diplomacy view.
- The soak gains Aidmir's conquest and slave-rebellion figures, recorded before and after.

**Tech Stack:** TypeScript, React, Vitest (+ jsdom), Playwright for e2e, Zod for content.

**Spec:** `docs/superpowers/specs/2026-12-19-phase-16-armies-navies-heritage-design.md`, section "Rules: heritage (16c)" and the 16c completion criteria. Source: `docs/design/20-update-1.md#heritage`.

## Global Constraints

- A heritage belongs to a country. It has a name, a line of description and a list of effects. Countries not listed have none. Heritages are passive and permanent.
- Effects name stats the engine knows: an unknown stat is a load error.
- The heritages:
  - **Island Nation** (Mercia): ships cost 10% less gold and goods; build and refit days −10%.
  - **Exiles** (Seirone): its starting provinces have **15% more people** in the 149 scenario, rounded to whole people. After the start it is a description only.
  - **Slave Economy** (Aidmir): a conquest ceded at peace enslaves **50%** of its people (up from 30%) and pays **1 gold per 1,000** new slaves at once. The 50% replaces Aidmir's `slaves.conquest` share of 30 in the data; the gold is the heritage's effect.
  - **Imperial Pluralism** (Muberk): integration's wait, months and gold are each 10% less.
  - **Land of Abundance** (every Kush kingdom): population growth ×1.05 in its provinces in `north_kush`, `white_kush`, `central_kush`, `west_kush` and `southern_kush`. It scales the province's growth rate; it doesn't add 5 points.
  - **Explorers** (Leon): combat terrain penalties are 10% smaller. Every terrain's movement cost but plains' is 10% lower, never below plains' (hills 1.5 becomes 1.35, mountains 2 becomes 1.8).
  - **Knightly State** (Order of the White Mountain, `white_mountain`): heavy cavalry +10% attack and defense, +10% gold.
  - **Forest Folk** (Black Forest tribes, `black_forest`): every unit +10% attack and defense in forest.
  - **Nomadic Tribes** (Dagoria `dagoria`, Steppe `steppe`): light cavalry +10% attack and defense.
- Percentages that reduce a cost round as today's costs do.
- The Faction panel shows the player's heritage under the faction's name: its name, description and one line per effect. The Diplomacy view of any other country with a heritage shows it the same way.
- A new wiki article, **Heritage**, lists every heritage, who has it and its effects. The unit, ship, integration and slave articles link to it where a heritage changes them.
- The soak reports, for each seed, how many provinces AI Aidmir conquered and how many it lost to slave rebellions, before and after 16c. A seed where Aidmir loses every conquest is a finding for the developer, not a test failure to tune away.
- Anti-goal: a heritage that's invisible. Every heritage's effects are visible in the game.
- Non-goals: Project 17 (Aidmir's slave tax, classes); new or changing heritages; heritage decisions.
- `src/sim/` imports nothing from render, ui, input, app or data; no `Math.random`. Zod is imported from `src/data/zod.ts`.
- Visible text goes through localization keys in `content/base/localization/en/`, named in `src/ui/text-keys.ts` (a data-named key, like a research name, follows the research pattern).
- TDD: watch each test fail before writing the code that passes it.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Decisions this plan makes (for the developer to check)

1. **The data:** `content/base/common/heritage.json` holds `{ "heritages": [{ "id", "countries": [...], "effects": [{ "stat", "percent" | "amount", "regions"? }] }] }`. Ids: `island_nation`, `exiles`, `slave_economy`, `imperial_pluralism`, `land_of_abundance`, `explorers`, `knightly_state`, `forest_folk`, `nomadic_tribes`. Land of Abundance lists the twelve Kush kingdoms by id. Names and descriptions are `heritage.<id>.name` and `heritage.<id>.description` in a new `localization/en/heritage.yaml`.
2. **The stats** (`HERITAGE_STATS` and two families in `heritage-rules.ts`):
   - `ship.cost` (percent): a ship order's gold and goods.
   - `ship.days` (percent): a ship order's days and a refit's days.
   - `slaves.conquestGold` (add): gold per 1,000 people enslaved at a peace.
   - `integration.wait`, `integration.months`, `integration.gold` (percent).
   - `population.growth` (percent; the only stat that may name `regions`).
   - `army.terrainPenalty` (percent): a unit's negative combat terrain modifiers.
   - `army.terrainCost` (percent): movement terrain cost.
   - The tag family `units.<tag>.attack|defense|gold` (percent), where the tag is one some unit carries.
   - The terrain family `army.attack.<terrain>` and `army.defense.<terrain>` (percent), where the terrain is in `terrain.json`'s terrains.
3. **Cavalry by unit tag, not class:** Knightly State uses `units.heavy_cavalry.*` and Nomadic Tribes `units.light_cavalry.*`. Tags already have names to show ("heavy cavalry"), and every cavalry unit carries its tag.
4. **Knightly State's "+10% gold"** raises both a heavy cavalry regiment's recruit gold and its gold upkeep. The spec says "+10% gold"; Update 1 says "10% more expensive".
5. **Battle:** the tag and terrain bonuses are a per-regiment **Heritage** term in battle power, beside terrain and matchups, shown as "Heritage +10%" in the power tooltip. Explorers shrinks the Terrain term itself.
6. **Rounding:**
   - Ship gold and goods: `mul` (fixed point, as today).
   - Ship and refit days: rounded up.
   - Integration gold: rounded down to whole gold, as `integrationCost` does today.
   - Integration months: rounded up.
   - The integration wait in days: rounded up. It applies to a region wait an effect set too.
7. **Slave Economy's gold:** paid to the peace's receiving leader for the slaves `enslave` actually took (slaves after minus before, summed over the ceded provinces), on a new gold line `newSlaves`, shown as "New slaves".
8. **Exiles** is the scenario data (each Seirone province's `population` × 1.15, rounded half up) plus a heritage with no effects.
9. **The Aidmir soak line:**
   - **Conquered:** provinces that became Aidmir's from another owner during the run.
   - **Lost to slave rebellions:** provinces that left Aidmir on a day a great revolt held them whose cause is one of Aidmir's `slaveRebellion` trigger causes.
   - Both are counted over 50 years and reported per seed. Task 1 records them before any heritage.

## Review Focus

1. **Slave Economy where few free people are left:** `enslave` caps what it takes, so the gold follows the slaves actually taken. A province already all slaves pays 0, and nothing goes negative. Pinned in Task 4.
2. **Explorers on plains or unlisted terrain:** plains stay 1, a terrain missing from `terrainCost` stays 1, and no cost drops below plains'. Pinned in Task 6.
3. **Land of Abundance outside its regions or under another owner:**
   - A Kush kingdom's province outside the five regions grows as before.
   - A Kush-region province owned by Aidmir grows as before (the owner's heritage counts).
   - Pinned in Task 5.
4. **Island Nation on every ship path:**
   - Replacements and the AI's orders pay the reduced cost.
   - A cancelled order refunds what was paid (`order.paid`), never the full price.
   - Pinned in Task 3.
5. **Imperial Pluralism on a region wait set by an effect** (`coreTimes`): it is cut by 10% too. Pinned in Task 5.

---

### Task 1: The soak's Aidmir line, before any heritage

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`

- [ ] **Step 1: Add the measure** (Decision 9) to the run.
  - Conquered: track `aidmirConquered` (a province whose owner changes to `aidmir` from anyone else).
  - Lost: track `aidmirLostToSlaves` (a province whose owner changes from `aidmir` while, in the day's `before` state, a great revolt with `country: 'aidmir'` and a cause among Aidmir's `slaveRebellion` trigger causes listed it).
  - Log `seed ${seed}: Aidmir conquered ${n} provinces, lost ${m} to slave rebellions` in `run`. Return both on `Run`.
- [ ] **Step 2: Run** `pnpm test:soak --silent=false`. Expected: 17/17 pass. Record each seed's Aidmir line in the ledger as the **before** figures.
- [ ] **Step 3: Commit** `test: the soak reports Aidmir's conquests and slave-rebellion losses`.

### Task 2: Heritage data, rules and load checks

**Files:**
- Create: `src/sim/heritage-rules.ts`, `src/data/content/heritage-content.ts`, `content/base/common/heritage.json`, `content/base/localization/en/heritage.yaml`
- Modify: `src/sim/game.ts` (`GameRules.heritage`), `src/sim/index.ts`, `src/data/content/load-content.ts`, `src/sim/test-rules.ts`, `src/data/content/test-pack.ts`
- Test: `src/sim/heritage-rules.test.ts`, `src/data/content/load-content.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces:
  - `HeritageEffect = { stat: string; amount: Fixed; regions: readonly string[] | null }`
  - `HeritageRules = { id: string; effects: readonly HeritageEffect[] }`
  - `GameRules.heritage: { of: Readonly<Record<string, HeritageRules>> }`
  - `heritageOf(rules: GameRules, country: string | null): HeritageRules | null`
  - `heritageBonus(rules: GameRules, country: string | null, stat: string, region?: string): Fixed`: the sum of the country's effects on `stat`. A region-scoped effect counts only when `region` is one of its regions.
  - `heritageStatKind(stat: string, known: { tags: readonly string[]; terrains: readonly string[] }): StatKind | null`
  - `unitTagStat(tag: string, stat: 'attack' | 'defense' | 'gold'): string` gives `units.<tag>.<stat>`
  - `terrainStat(stat: 'attack' | 'defense', terrain: string): string` gives `army.<stat>.<terrain>`
  - `HERITAGE_STATS` (Decision 2)
  - `REGION_STATS = new Set(['population.growth'])`
  - `emptyHeritageRules()`

- [ ] **Step 1: Write the failing tests.**
  - heritage-rules: `test('a heritage bonus sums its country's effects; a region-scoped one counts only in its regions')`.
    - With test rules giving `north` `[{ship.cost −10%}, {population.growth +5%, regions ['r1']}]`:
      - `heritageBonus(rules,'north','ship.cost')` is `percent(-10)`.
      - `heritageBonus(rules,'north','population.growth','r1')` is `percent(5)`.
      - `heritageBonus(rules,'north','population.growth','r2')` is 0.
      - `heritageBonus(rules,'south','ship.cost')` is 0.
      - `heritageBonus(rules,null,'ship.cost')` is 0.
  - heritage-rules: `heritageStatKind` knows `ship.days`, `units.heavy_cavalry.gold`, `army.attack.forest`. It returns null for `units.dragons.attack`, `army.attack.ocean` and `ship.speed`.
  - load-content: `test('a heritage's unknown stat, country or region, a region on a country-wide stat, or a country in two heritages is a load error')`. One broken copy each. The reports name the value: `unknown stat "ship.speed"`, `unknown country "atlantis"`, `unknown region "nowhere"`, `"ship.cost" can't name regions`, `"mercia" has two heritages`.
  - base-pack: `test('the heritages: who has each')`.
    - `heritageOf(rules,'mercia')?.id` is `island_nation`; likewise for seirone, aidmir, muberk, leon, white_mountain, black_forest, dagoria and steppe.
    - Every Kush-faction country has `land_of_abundance`.
    - `heritageOf(rules,'ipiron')` and `heritageOf(rules,'eccitia')` are null.
    - Each heritage has `heritage.<id>.name` and `.description` in English.
  - base-pack: `test('each heritage's effects are the spec's')`. Pin every effect's stat and amount:
    - Island Nation: `ship.cost` −10%, `ship.days` −10%.
    - Exiles: none.
    - Slave Economy: `slaves.conquestGold` 1.
    - Imperial Pluralism: the three integration stats −10%.
    - Land of Abundance: `population.growth` +5% with the five Kush regions.
    - Explorers: `army.terrainPenalty` −10%, `army.terrainCost` −10%.
    - Knightly State: `units.heavy_cavalry.attack`, `.defense` and `.gold` +10%.
    - Forest Folk: `army.attack.forest` and `army.defense.forest` +10%.
    - Nomadic Tribes: `units.light_cavalry.attack` and `.defense` +10%.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/heritage-rules.test.ts src/data/content/load-content.test.ts src/data/content/base-pack.test.ts -t "heritage"`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.**
  - The schema reads `percent` as a ratio and `amount` as an amount, as research does. Write the data and English names and descriptions in the developer's voice of the spec. Seirone's description says its people came as exiles, 15% more of them at the start.
  - Load checks:
    - The countries must be in `countries.json`.
    - The regions must be in `regions.json`, and only on `REGION_STATS`.
    - A country may appear once.
  - Test rules get an empty heritage by default, plus a helper `withHeritage(rules, country, effects)`.
- [ ] **Step 4: Run** the same command, then `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: heritages as data, checked at load`.

### Task 3: Island Nation: ships cost less and build faster

**Files:**
- Modify: `src/sim/navy-commands.ts` (`orderCost` gains `country`: `orderCost(rules, country, type, warship)`; the refit's `daysLeft`), `src/sim/research.ts` (`shipDays`), `src/sim/navy-day.ts` (replacement orders), `src/sim/ai-navy.ts`, `src/ui/navy-view.ts`
- Test: `src/sim/navy.test.ts`, `src/ui/navy-view.test.ts`

**Interfaces:**
- Consumes: `heritageBonus` (Task 2).
- Produces:
  - `orderCost(rules: GameRules, country: string, type: ShipType, warship: boolean): Paid`: gold and goods × (1 + `ship.cost`).
  - `shipDays(...)`: ⌈days × (1 + `ship.days`) ÷ (1 + shipyard speed)⌉.
  - `refitDays(rules: GameRules, country: string): number`: ⌈refitDays × (1 + `ship.days`)⌉.

- [ ] **Step 1: Write the failing tests** (navy.test, test rules with `withHeritage(rules,'north',[ship.cost −10%, ship.days −10%])`):
  - `test('Island Nation: a ship costs 10% less gold and goods and takes 10% fewer days')`:
    - A caravel order pays 18 gold and 9 goods. Its days are ⌈90 × 0.9⌉ = 81.
    - A refit's `daysLeft` is 27.
    - A country without the heritage pays 20 and 10, for 90 and 30 days.
  - `test('Island Nation: replacements pay the cut price and a cancelled order refunds what was paid')`: a replacement order's `paid.gold` is 18, and cancelling an unstarted order gives back exactly 18.
  - navy-view: the shipyard's caravel button reads "Caravel: 18 gold, 9 goods, 81 days" for Mercia-like test rules.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/navy.test.ts src/ui/navy-view.test.ts -t "Island Nation"`. Expected: FAIL.
- [ ] **Step 3: Implement.** Update every `orderCost` caller (`buildProblem`, `buildShip`, `replacementsDay`, `shipMove`). The navy view reads the same cost and days.
- [ ] **Step 4: Run** the same command, then `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Island Nation's ships cost less and build faster`.

### Task 4: Slave Economy: half enslaved, and gold for the new slaves

**Files:**
- Modify: `content/base/common/factions.json` (Aidmir's conquest percent 30 → 50), `src/sim/peace.ts` (`makePeace`), `src/sim/economy-state.ts` (`gold.newSlaves` in the ledger and `emptyLedger`), `src/ui/economy-view.ts` (the gold tooltip line), `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts`
- Test: `src/sim/peace.test.ts`, `src/ui/economy-view.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: `heritageBonus(rules, country, 'slaves.conquestGold')`.

- [ ] **Step 1: Write the failing tests.**
  - peace.test, test rules where north's faction enslaves 50% and north has `slaves.conquestGold` 1: `test('Slave Economy: a conquest pays 1 gold per 1,000 people enslaved')`.
    - A ceded province of 40,000 free people gives north 20,000 slaves and 20 gold.
    - `month.gold.newSlaves` is `fixed(20)`.
    - A province already all slaves gives 0 gold.
    - A country without the effect gets no gold.
  - base-pack: Aidmir's `conquestShare` is `percent(50)`. Kush's meter rule is unchanged.
  - economy-view: the gold tooltip lists "New slaves" when the line is non-zero.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/peace.test.ts src/ui/economy-view.test.ts src/data/content/base-pack.test.ts -t "Slave Economy|New slaves|conquest"`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - In `makePeace`, sum each ceded province's slaves after `enslave` minus before.
  - Pay `mul(heritageBonus(...), ratio(fixed(taken), fixed(1000)))` once to `player`, on `newSlaves` (counted as gold received).
- [ ] **Step 4: Run** the same command, then `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Slave Economy enslaves half a conquest and pays for the new slaves`.

### Task 5: Imperial Pluralism, Land of Abundance and Exiles

**Files:**
- Modify: `src/sim/integration.ts` (`integrationCost`), `src/sim/ownership.ts` (`cedeProvince`'s `integrateOn`), `src/sim/month.ts` (growth), `content/base/scenarios/149/scenario.json` (Seirone's populations)
- Test: `src/sim/integration.test.ts`, `src/sim/month.test.ts` (or wherever monthly growth is tested today), `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: `heritageBonus(rules, owner, stat, region)`.

- [ ] **Step 1: Write the failing tests.**
  - integration: `test('Imperial Pluralism: integration waits, takes and costs 10% less')`.
    - With the three stats at −10% for north, take a province that would cost G gold and M months with an A-year wait.
    - It costs ⌊G × 0.9⌋ gold, takes ⌈M × 0.9⌉ months, and may start on `day + ⌈monthsToDays(A × 12) × 0.9⌉`.
    - A region wait set in `coreTimes` is cut the same way.
    - Without the heritage, all three are unchanged.
  - growth: `test('Land of Abundance: growth ×1.05 in its regions, for its owner only')`.
    - A province in a listed region owned by the heritage's country grows `roundDiv(pop × mul(rate, 1.05), 12)`.
    - The same country's province outside the regions grows as before.
    - The listed-region province under another owner grows as before.
  - base-pack: `test('Exiles: Seirone starts with 15% more people')`. Each of Seirone's ten starting provinces has `round(old × 1.15)`, and the total is 1,354,700 (from 1,178,000). Pin the per-province numbers.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/integration.test.ts src/sim/month.test.ts src/data/content/base-pack.test.ts -t "Imperial Pluralism|Land of Abundance|Exiles"`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Growth: `mul(rates.growth + bonus, ONE + heritageBonus(rules, owner, 'population.growth', region))`.
  - Update the scenario's Seirone `population` entries. Keep one entry per line.
- [ ] **Step 4: Run** the same command, then `pnpm test`. Expected: PASS. Other population pins in base-pack move with Seirone's numbers; update only those.
- [ ] **Step 5: Commit** `feat: Imperial Pluralism, Land of Abundance and the Exiles' people`.

### Task 6: Armies: Explorers, Knightly State, Forest Folk, Nomadic Tribes

**Files:**
- Modify:
  - `src/sim/battles.ts` (the per-regiment heritage term and `PowerBreakdown.heritage`; Explorers on the terrain term)
  - `src/sim/army-paths.ts` (`stepDays`)
  - `src/sim/military.ts` (`recruitCost(rules, country, unit)`, `armyUpkeep`)
  - every `recruitCost` caller
  - `src/ui/battle-view.ts` (the "Heritage" line), `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts`
- Test: `src/sim/battles.test.ts`, `src/sim/army-paths.test.ts`, `src/sim/military.test.ts`, `src/ui/battle-view.test.ts`

**Interfaces:**
- Consumes: `heritageBonus`, `unitTagStat`, `terrainStat` (Task 2).
- Produces:
  - `recruitCost(rules: GameRules, country: string, unit: string)`: gold × (1 + the sum of `units.<tag>.gold` over the unit's tags).
  - `armyUpkeep(rules, army)`: each regiment's upkeep × the same factor for `army.country`.
  - `PowerBreakdown.heritage: Fixed`: the weighted heritage term.

- [ ] **Step 1: Write the failing tests.**
  - battles: `test('Knightly State and Nomadic Tribes: their cavalry fights 10% harder')`.
    - A side with one heavy-cavalry regiment and `units.heavy_cavalry.attack` +10% attacks at 1.1× the same side without it.
    - `power.heritage` is `percent(10)`.
    - An infantry regiment gets nothing.
    - Defense likewise. Light cavalry with `units.light_cavalry.*` likewise.
  - battles: `test('Forest Folk: every unit +10% in forest, nowhere else')`. The heritage term is +10% in a forest province and 0 on plains.
  - battles: `test('Explorers: terrain penalties are 10% smaller, bonuses unchanged')`. A unit with −20% attack in hills fights at −18%. A unit with +25% in forest keeps +25%.
  - army-paths: `test('Explorers: terrain movement costs 10% less, never below plains')`.
    - With `daysBase` 50 and mobility 1: hills (1.5) takes ⌈50 × 1.35⌉ = 68 days instead of 75, and mountains 90 instead of 100.
    - Plains stay 50.
    - A terrain missing from `terrainCost` stays 50.
  - military: `test('Knightly State: heavy cavalry costs 10% more gold to recruit and keep')`. `recruitCost` gold ×1.1 and `armyUpkeep` ×1.1 for a heavy-cavalry regiment of the heritage's country, unchanged for another country.
  - battle-view: a side with a heritage term shows "Heritage +10%".
- [ ] **Step 2: Run** `pnpm vitest run src/sim/battles.test.ts src/sim/army-paths.test.ts src/sim/military.test.ts src/ui/battle-view.test.ts -t "Knightly|Forest Folk|Explorers|Heritage"`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The heritage term is the regiment's tag bonuses for `stat` plus `terrainStat(stat, province terrain)`. It joins `ONE + terrain + matchups + penalty + landing + heritage`.
  - Explorers multiplies each negative `unit.terrain[place][stat]` by `ONE + army.terrainPenalty`.
  - Rebels get no heritage.
  - Movement cost: `Math.max(plainsCost, mul(cost, ONE + army.terrainCost))`, where `plainsCost` is `terrainCost.plains ?? ONE`.
- [ ] **Step 4: Run** the same command, then `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: the army heritages: Explorers, Knightly State, Forest Folk and Nomadic Tribes`.

### Task 7: Heritage on screen

**Files:**
- Create: `src/ui/heritage-view.ts`
- Modify:
  - `src/ui/faction-view.ts` (`FactionView.heritage`) and `src/ui/FactionPanel.tsx`
  - `src/ui/diplomacy-view.ts` (`DiplomacyDetail.heritage`) and `src/ui/DiplomacyPanel.tsx`
  - `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts`
  - `tests/e2e/` (a new `heritage.spec.ts`)
- Test: `src/ui/heritage-view.test.ts`, `src/ui/FactionPanel.test.tsx`, `src/ui/DiplomacyPanel.test.tsx`

**Interfaces:**
- Consumes: `heritageOf` (Task 2).
- Produces: `heritageView(rules: GameRules, country: string, text: Text): { name: string; description: string; effects: string[] } | null`.
  - Each effect line comes from a per-stat key (`ui.heritage.stat.*`) with `{amount}` as a signed percent, or a whole number for `slaves.conquestGold`.
  - Tag lines name the tag (`unitTag.<tag>.name`). Terrain lines name the terrain. The growth line names its regions joined by the list separator.

- [ ] **Step 1: Write the failing tests.**
  - heritage-view, base rules: `test('every heritage has a name, a description and a line per effect')`.
    - Mercia: name "Island Nation", lines "Ships' gold and goods −10%" and "Ship build and refit days −10%".
    - Leon: "Combat terrain penalties −10%" and "Movement terrain cost −10%".
    - The Order: "heavy cavalry attack +10%", "heavy cavalry defense +10%", "heavy cavalry gold +10%".
    - Black Forest: "Attack +10% in forest" and "Defense +10% in forest".
    - A Kush kingdom: "Population growth +5% in North Kush, White Kush, …" with the five region names.
    - Aidmir: "1 gold for each 1,000 people enslaved in a conquest".
    - Seirone: no effect lines and a non-empty description.
    - Ipiron: null.
    - For every heritage in the base pack, every effect gives a line with no `{` left in it.
  - FactionPanel: with a view whose `heritage` is set, `faction-heritage` shows the name, the description and each effect line.
  - DiplomacyPanel: a selected country with a heritage shows `diplomacy-heritage` the same way; one without shows none.
  - e2e `tests/e2e/heritage.spec.ts`: `test('Mercia's Faction panel shows Island Nation')`. Use `startNewGame(page, { province: 'mercia' })`, press `b`, and `faction-heritage` contains "Island Nation" and "Ships' gold and goods −10%".
- [ ] **Step 2: Run** `pnpm vitest run src/ui/heritage-view.test.ts src/ui/FactionPanel.test.tsx src/ui/DiplomacyPanel.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The Faction panel's heritage section sits under the header, above the meters.
  - The Diplomacy detail's heritage section sits after the relation lines.
- [ ] **Step 4: Run** the same command, then `pnpm test`, then `pnpm build:e2e && pnpm exec playwright test tests/e2e/heritage.spec.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: heritages in the Faction panel and the Diplomacy view`.

### Task 8: The soak after, the wiki and the design docs

**Files:**
- Create: `content/base/wiki/en/heritage.md`
- Modify:
  - wiki `units.md`, `ships.md`, `cores.md`, `slaves.md` (links where a heritage changes them); `population.md` and `armies.md` if they state a rule a heritage changes
  - `docs/design/02-factions.md` and `docs/design/15-faction-mechanics.md` ("As built in Phase 16c", Decisions 1-9, the Aidmir figures before and after)
  - `docs/design/20-update-1.md` (drop "(Proposed)" from the Heritage items, link the as-built sections)
  - `docs/design/roadmap.md` ("16c heritage (built <date>)"; Project 16 done)
- Test: `src/data/content/base-pack.test.ts` (wiki links and placeholders, already there)

- [ ] **Step 1: Run** `pnpm test:soak --silent=false`. Expected: 17/17 pass. Ledger each seed's Aidmir line as the **after** figures, beside Task 1's.
  - A seed where Aidmir loses every conquest is reported to the developer, not tuned away.
  - A failing check is diagnosed before anything is relaxed, and any relaxation is a ruling flagged to the developer.
- [ ] **Step 2: Write the docs.**
  - Every number comes from the data and the tests of Tasks 2-6.
  - The Heritage article has one section per heritage: who has it and its effects.
- [ ] **Step 3: Run** the ready check: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`. Expected: all pass.
- [ ] **Step 4: Commit** `docs: Phase 16c's heritages in the wiki and design docs`.
