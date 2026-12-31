# Phase 18h: the economy — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Armies use equipment every month, a shortage weakens them, artisan guilds turn spare minerals into luxuries, a mine digs 2 coal a day, and the AI keeps its armies supplied without flooding workshops or guilds.

**Architecture:**
- **Equipment upkeep** copies coal's pattern. A new `src/sim/equipment.ts` holds the want, the share met and the strength factor. `runEconomyDay` takes the upkeep from the stock after the workshops, and `armySums` scales equipped regiments.
- **Guilds** get a recipe beside the workshop's in `ProvinceOutput`, and share the minerals the workshops leave.
- **The AI** reads new fields on `EconomyOutlook`, plus an equipment cap in `recruitMoves`.

**Tech Stack:** TypeScript, Vitest, Zod (via `src/data/zod.ts`), React views fed by `src/ui/*-view.ts`, and fixed point (`ONE = 1e6`).

**Spec:** [docs/superpowers/specs/2026-12-23-phase-18h-economy-design.md](../specs/2026-12-23-phase-18h-economy-design.md)

## Global Constraints

- **Branch:** `phase-18/economy` (the spec is committed there as `52bda14`).
- **Headless sim:** `src/sim` imports nothing from render, ui, input, app or data, and never calls `Math.random`.
- **Zod:** import `z` from `src/data/zod.ts`.
- **Text:** every visible string goes through a key in `content/base/localization/en/` named in `src/ui/text-keys.ts`.
- **TDD:** write each failing test first and watch it fail.
- **Tuning lives in JSON:**
  - `units.json`: the class stat `equipmentUpkeep` (base 0, lightInfantry 0, lightCavalry 0, auxiliary 5, heavyInfantry 15, heavyCavalry 25);
  - `military.json`: `equipmentShortage.strengthAtNonePercent` 50;
  - `economy.json`: `start.equipmentUpkeepMonths` 24;
  - `buildings.json`:
    - the mine's `coalPerDay` is 2;
    - the artisan guild is stackable, with `"guild": { "mineralsPerDay": 5, "luxuriesPerDay": 5 }` beside its `luxuriesPerDay` 5;
  - `ai.json` `economy`: `equipmentUpkeepMonths` 12, `equipmentSurplusYears` 3, `equipmentFloor` (starts at 500, tuned from the soak), `equipmentDrawdownMonths` (starts at 24, tuned from the soak).
- **The special-unit markup** (`special.costPercent`) applies to `equipmentUpkeep` as it does to the recruit equipment.
- **Who pays upkeep:**
  - every non-mercenary regiment in an army, at full upkeep whatever its soldiers;
  - not regiments in training;
  - not rebels.
- **The day's want** is the monthly upkeep ÷ 30.
- **The share met** is last month's take ÷ last month's want, capped at ONE. It is ONE before the first month ends and with no want.
- **Strength in a shortage:** a paying regiment's attack and defense × (1 − 50% × (1 − met)). Mercenaries are never weakened. It multiplies with coal's halving.
- **Saves:** older saves get the new fields filled in `withFieldsAdded` (`src/data/saves/save-file.ts`): ledger lines at 0, `guildShare` at ONE.
- **Speed:** the want is worked out once a day for every country in one pass over the armies, not per country.
- **Checks:** never relax an existing soak check. If one fails, stop and ask the developer.
- **Before any push:** the full ready check `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`, and the soak `SOAK=1 pnpm vitest run src/data/content/ai-soak.test.ts --silent=false`.
- **Commits** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Battle records saved before this phase** lack the new `equipment` field on a side's power. The battle view must show no equipment line for them, rather than "NaN%" (Task 2).
2. **A save from before this phase, loaded mid-month,** must run its next day without NaN in the equipment or minerals ledgers (Tasks 1 and 4).
3. **Minerals that cover the workshops but not the guilds:** workshops run at full share, guilds at the remainder's share, and neither stock goes negative (Task 4).
4. **A country with no equipped regiments and no stock** still sees workshop equipment as worth something up to the floor, so it can save up to recruit heavy units. It is never stuck at zero forever (Task 6).
5. **A Battle Engine in both a coal shortage and an equipment shortage** attacks at the product of the two (25% at nothing met), never at the lower of them (Task 2).

---

### Task 1: Equipment upkeep, its daily take and its share

**Files:**
- Modify: `content/base/common/units.json` (class stat `equipmentUpkeep`)
- Modify: `src/data/content/military-content.ts` (`statsSchema`, the unit assembly)
- Modify: `src/data/content/test-pack.ts` (`TEST_UNITS.classes`: `equipmentUpkeep` equal to each class's `equipment`)
- Modify: `src/sim/military-rules.ts` (`UnitRules.equipmentUpkeepPerMonth`)
- Create: `src/sim/equipment.ts`
- Modify: `src/sim/economy-state.ts` (ledger `equipment.upkeep`, `equipmentWanted`; `emptyLedger`)
- Modify: `src/sim/economy-day.ts` (the take, after the workshops; `structuredLedger`)
- Modify: `src/sim/index.ts` (export the new module, as `coal` is)
- Modify: `src/data/saves/save-file.ts` (`withFieldsAdded`)
- Test: `src/sim/equipment.test.ts`, `src/data/saves/save-file.test.ts`

**Interfaces:**
- Produces:
  - `UnitRules.equipmentUpkeepPerMonth: Fixed`;
  - `regimentEquipmentUpkeep(rules: GameRules, regiment: Regiment): Fixed`, monthly, 0 for a mercenary;
  - `equipmentUpkeepOf(state: GameState, rules: GameRules, country: string): Fixed`, monthly, the sum over its armies (rebels have none);
  - `equipmentWantedToday(state: GameState, rules: GameRules): ReadonlyMap<string, Fixed>`, each country's monthly upkeep ÷ 30, from one pass;
  - `equipmentMetShare(state: GameState, country: string): Fixed`;
  - `Ledger.equipment.upkeep: Fixed` (≤ 0);
  - `Ledger.equipmentWanted: Fixed` (≥ 0).

- [ ] **Step 1: Write the failing tests** in `src/sim/equipment.test.ts`. Use `newGame(testRules(), 1, 'north')` with its armies cleared, and `addArmy` from `./test-rules`, as `coal.test.ts` does. Test-pack upkeep: engine (heavyCavalry) 15, spear 0, levy 0.

```ts
test('a regiment uses its class equipment upkeep a month, a special unit with the markup, a mercenary none', ...)
  // engine: fixed(15); spear: 0; a regiment with mercenary set: 0;
  // a special heavy unit in the base rules (battle_engines): fixed(30)
test('a country wants its regiments\' upkeep ÷ 30 a day, training regiments and rebels not counted', ...)
  // north with army ['engine','engine','spear'] and a training engine: wanted.get('north') === roundDiv(fixed(30), 30)
test('the day takes the want from the stock, as much as there is, and books the want', ...)
  // stock 0.5 against a want of 1 a day: stock 0, month.equipment.upkeep === -fixed(0.5), month.equipmentWanted === fixed(1)
test('the share met is last month\'s take ÷ want, ONE before a month ends or with no want', ...)
  // take 0.6 of 1 → percent(60); lastMonth null → ONE; equipmentWanted 0 → ONE
test('workshops make the day\'s equipment before the armies take it', ...)
  // stock 0, workshop output covers the want: the want is fully met that day
```

Add to `save-file.test.ts`: `'a save from before equipment upkeep loads with the new ledger lines at 0'`. Delete `equipment.upkeep` and `equipmentWanted` from a country's `month` and `lastMonth` in the encoded state. Decode it, then `advanceDay`, and expect no `NaN` in `month.equipment.upkeep`.

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/equipment.test.ts src/data/saves/save-file.test.ts`
Expected: FAIL (module `./equipment` not found; the save test fails on NaN).

- [ ] **Step 3: Implement**

- Add `equipmentUpkeep` to `statsSchema` and to each class in `units.json` and the test pack.
- Assemble `equipmentUpkeepPerMonth: stat('equipmentUpkeep', (v) => raise(v, file.special.costPercent))`.
- Write `equipment.ts` with the signatures above.
- In `runEconomyDay`, work out `equipmentWantedToday` once before the country loop. After the workshop block, take `min(max(0, stock.equipment), want)` and book it on `month.equipment.upkeep` and `month.equipmentWanted`.
- In `withFieldsAdded`, fill the two ledger fields on `month` and `lastMonth` (when not null) for every country.

- [ ] **Step 4: Run them and watch them pass, then the whole suite**

Run: `pnpm vitest run src/sim/equipment.test.ts src/data/saves/save-file.test.ts && pnpm test`
Expected: PASS.
- Tests that pinned equipment stocks with equipped regiments may now see upkeep taken.
- Update each one's expectation only where upkeep is the reason, and record each in the ledger.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: armies use their recruit equipment every month as upkeep"
```

### Task 2: The shortage in battle

**Files:**
- Modify: `content/base/common/military.json`, `src/data/content/military-content.ts`, `src/sim/military-rules.ts`, `src/data/content/test-pack.ts` (`equipmentShortage.strengthAtNonePercent`: 50)
- Modify: `src/sim/equipment.ts` (`equipmentStrength`)
- Modify: `src/sim/battles.ts` (`armySums`, `sidePower`, `armyPower`), `src/sim/military.ts` (the side's power type)
- Modify: `src/ui/battle-view.ts`, `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/sim/equipment.test.ts`, `src/sim/battles.test.ts`, `src/ui/battle-view.test.ts`

**Interfaces:**
- Consumes: `equipmentMetShare` (Task 1).
- Produces:
  - `equipmentStrength(state: GameState, rules: GameRules, country: string): Fixed`, which is ONE − strengthAtNone × (ONE − met): ONE at full, `percent(80)` at 60% met, `percent(50)` at none;
  - a side's power and `ArmyPower` gain `equipment: Fixed` (≤ 0): the share of the units' strength the shortage took;
  - the key `battleCauseEquipment: 'ui.battle.cause.equipment'` ("Equipment shortage {percent}").

- [ ] **Step 1: Write the failing tests**

```ts
// equipment.test.ts
test('equipped regiments fight at 80% with 60% met, 50% with none', ...)
// battles.test.ts
test('an equipment shortage weakens equipped regiments\' attack and defense, not levies or mercenaries', ...)
  // north army ['engine','levy'], lastMonth take 0 of want 1: engine's units term halved, levy's unchanged;
  // a mercenary engine unchanged; power.equipment < 0
test('a Battle Engine short of coal and of equipment attacks at a quarter', ...)
  // seironeRules(), coal short and equipment met 0: engine's units term = full / 4
// battle-view.test.ts
test('the breakdown names an equipment shortage', ...)        // equipment: -percent(25) → a line with "-25%"
test('a battle saved before equipment upkeep shows no equipment line', ...) // equipment field undefined → no line, no "NaN"
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/equipment.test.ts src/sim/battles.test.ts src/ui/battle-view.test.ts`
Expected: FAIL (`equipmentStrength` missing; power has no `equipment`).

- [ ] **Step 3: Implement**

- In `armySums`, work out `equipmentStrength` once per army (ONE for rebels).
- After coal's halving, multiply `strength` by it for regiments where `regimentEquipmentUpkeep > 0`.
- Sum what was lost so that `equipment` = −lost ÷ units before the loss (0 when nothing was lost).
- Carry it through `sidePower`, weighted like `food`, and through `armyPower`.
- In `battle-view.ts`, add it to the percents list as `p.equipment ?? 0`.

- [ ] **Step 4: Run them and watch them pass, then the whole suite**

Run: `pnpm vitest run src/sim/equipment.test.ts src/sim/battles.test.ts src/ui/battle-view.test.ts && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: equipped regiments fight weaker in an equipment shortage"
```

### Task 3: Starting stock, and a woken country's

**Files:**
- Modify: `content/base/common/economy.json`, `src/data/content/schemas.ts`, `src/data/content/economy-content.ts`, `src/sim/economy-rules.ts` (`start.equipmentUpkeepMonths`)
- Modify: `src/data/content/test-pack.ts`. The test pack sets it to 0, so other tests' stocks don't move; the tests here override it.
- Modify: `src/sim/game.ts` (after `withStandingArmies`), `src/sim/great-revolts.ts` (`wake`)
- Test: `src/sim/game.test.ts`, `src/sim/great-revolts.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: `equipmentUpkeepOf` (Task 1).
- Produces: `EconomyRules.start.equipmentUpkeepMonths: number`.

- [ ] **Step 1: Write the failing tests**

```ts
// game.test.ts
test('each country starts with equipmentUpkeepMonths of its standing armies\' upkeep', ...)
  // rules with equipmentUpkeepMonths 24 and a standing engine for north: stock.equipment === start.equipment + fixed(15) * 24
// great-revolts.test.ts
test('a woken country gets equipmentUpkeepMonths of the upkeep of the armies it wakes with', ...)
  // a rebel army of 2 engines handed over by wake(): the woken country's stock.equipment rises by fixed(30) * 24
// base-pack.test.ts
test('Aidmir, Muberk and Leon start with two years of their armies\' equipment upkeep', ...)
  // each equals 24 × equipmentUpkeepOf at the start, and is > 0; Seirone's is 0
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/game.test.ts src/sim/great-revolts.test.ts src/data/content/base-pack.test.ts`
Expected: FAIL (the field is missing from the schema; stocks are 0).

- [ ] **Step 3: Implement**

- `newGame` adds `equipmentUpkeepOf × months` to each country's stock once the standing armies stand.
- `wake` adds the same for the armies it hands over, after the loop that hands them over.

- [ ] **Step 4: Run them and watch them pass, then the whole suite**

Run: `pnpm vitest run src/sim/game.test.ts src/sim/great-revolts.test.ts src/data/content/base-pack.test.ts && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: countries start, and wake, with two years of equipment upkeep"
```

### Task 4: Artisan guilds turn spare minerals into luxuries

**Files:**
- Modify: `src/data/content/schemas.ts` (effect `guild: { mineralsPerDay, luxuriesPerDay }`), `src/data/content/economy-content.ts`, `src/sim/economy-rules.ts` (`BuildingEffects.guild`)
- Modify: `content/base/common/buildings.json`. The artisan guild gets `"stackable": true` and the guild recipe.
- Modify: `src/sim/province-output.ts` (`ProvinceOutput.guild`, `guilds`)
- Modify: `src/sim/economy-state.ts` (`CountryState.guildShare`, ledger `minerals.guilds`), `src/sim/economy-day.ts`
- Modify: `src/data/saves/save-file.ts` (`guildShare` ONE, `minerals.guilds` 0)
- Modify: `src/data/content/test-pack.ts` (a guild with the recipe, if the pack has none)
- Test: `src/sim/province-output.test.ts`, `src/sim/economy-day.test.ts`, `src/data/saves/save-file.test.ts`

**Interfaces:**
- Produces:
  - `BuildingEffects.guild: { mineralsPerDay: Fixed; luxuriesPerDay: Fixed } | null`;
  - `ProvinceOutput.guilds: number`;
  - `ProvinceOutput.guild: { minerals: Fixed; luxuries: Fixed }`, at full share. Minerals go through `throughput`, and luxuries through `worked` × (ONE + faction luxuries), as the base luxuries do;
  - `CountryState.guildShare: Fixed` (the last day's share, ONE at the start);
  - `Ledger.minerals.guilds: Fixed` (≤ 0).

- [ ] **Step 1: Write the failing tests**

```ts
// province-output.test.ts
test('a guild makes its 5 luxuries, and its recipe asks 5 minerals for 5 more', ...)
  // o.luxuries as before; o.guild.minerals and o.guild.luxuries at the province's throughput and worked rates
test('two guilds may stand in one province', ...)  // stackable: o.guilds === 2, recipe doubled
// economy-day.test.ts
test('guilds share the minerals the workshops leave, workshops first', ...)
  // need: workshops 5, guilds 5, mined 7: workshops full, guildShare percent(40), luxuriesMade +2 extra, stock.minerals 0
test('a guild with no minerals makes its 5 luxuries and nothing more', ...)
  // stock 0, mined 0: luxuriesMade rises by the base 5 only; month.minerals.guilds === 0; guildShare 0
test('a guild with full minerals makes 10 luxuries a day', ...)
// save-file.test.ts
test('a save from before guilds used minerals loads with guildShare ONE and a guilds line at 0', ...)
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/province-output.test.ts src/sim/economy-day.test.ts src/data/saves/save-file.test.ts`
Expected: FAIL (`guild` is not an effect; output has no `guild`).

- [ ] **Step 3: Implement**

- In `runEconomyDay`, after the workshops, the guilds' share is worked out from the stock left, with the workshop share's overflow-safe division.
- Take the minerals and book them on `minerals.guilds`.
- Add the extra luxuries to `luxuriesMade` (both the local and `month`), so trade sees them.
- Store `guildShare` on the country.

- [ ] **Step 4: Run them and watch them pass, then the whole suite**

Run: `pnpm vitest run src/sim/province-output.test.ts src/sim/economy-day.test.ts src/data/saves/save-file.test.ts && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: artisan guilds stack and turn spare minerals into luxuries"
```

### Task 5: Two coal a mine, and the buildings' text

**Files:**
- Modify: `content/base/common/buildings.json` (the mine's `coalPerDay` 2)
- Modify: `content/base/localization/en/map.yaml`:
  - mine: "…then 3 minerals a day, and 2 coal a day where there is coal…" (the minerals figure is stale at 5);
  - workshop: "…0.25 goods and 3 equipment…" (stale at 5);
  - artisan guild: "5 luxuries a day, and 5 more from 5 minerals; more than one may stand".
- Test: `src/data/content/base-pack.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
test('a mine in a coal province digs 2 coal a day', ...)
  // base rules, a mine in Kaskimaa (coal, no minerals) at stability's zero modifier: provinceOutput(...).coal === fixed(2)
```

- [ ] **Step 2: Run it and watch it fail**

Run: `pnpm vitest run src/data/content/base-pack.test.ts -t "2 coal"`
Expected: FAIL (`fixed(1)`).

- [ ] **Step 3: Change the data and the text.**

- [ ] **Step 4: Run it and watch it pass, then the whole suite**

Run: `pnpm vitest run src/data/content/base-pack.test.ts && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: a mine digs 2 coal a day"
```

### Task 6: The AI keeps its armies supplied

**Files:**
- Modify: `content/base/common/ai.json`, `src/data/content/ai-schemas.ts`, `src/data/content/ai-content.ts`, `src/sim/ai-rules.ts`, `src/data/content/test-pack.ts` (the four `economy` values in Global Constraints)
- Modify: `src/sim/ai-economy.ts` (`equipmentWanted`, `EconomyOutlook`, `economyOutlook`, `dayWorth`, `projectValue`)
- Modify: `src/sim/ai-armies.ts` (`recruitMoves`)
- Test: `src/sim/ai-economy.test.ts`, `src/sim/ai-armies.test.ts`

**Interfaces:**
- Consumes: `equipmentUpkeepOf`, `regimentEquipmentUpkeep`, `UnitRules.equipmentUpkeepPerMonth` (Task 1); `ProvinceOutput.guild`, `CountryState.guildShare` (Task 4).
- Produces:
  - `equipmentWanted` adds `equipmentUpkeepMonths × equipmentUpkeepOf`;
  - `EconomyOutlook.equipmentSurplus: boolean`: stock > `equipmentSurplusYears × 12 × upkeep + equipmentFloor`;
  - `EconomyOutlook.mineralsSpare: Fixed`: a day's minerals mined plus the stock ÷ (`mineralsYears` × 365), less the workshops' and guilds' need at full share;
  - `EconomyOutlook.luxuriesUnmet: Fixed`: a day's want less what was made and bought (bought × the foreign weight), from last month; 0 when met.

- [ ] **Step 1: Write the failing tests**

```ts
// ai-economy.test.ts
test('a month of upkeep counts toward the equipment the AI wants', ...)
  // army of 2 engines, full strength: equipmentWanted === 12 * fixed(30)
test('a workshop\'s equipment is worth nothing while the stock is in surplus', ...)
  // stock above 3 years of upkeep + floor: a workshop's projectValue < the same with stock 0 and upkeep met
test('a country with no equipped regiments still values equipment below the floor', ...)
  // no armies, stock 0: equipmentSurplus false
test('a workshop with no minerals to work is worth nothing', ...)
  // no minerals mined or stocked: projectValue(workshop) <= 0
test('a guild\'s extra luxuries count only up to the people\'s unmet want', ...)
  // last month fully met: a second guild's projectValue <= 0 apart from its base; unmet 3 a day: counts 3
// ai-armies.test.ts
test('the AI recruits an equipped unit only while its workshops and stock cover the upkeep', ...)
  // no workshops, stock at 12 months of upkeep: recruitMoves picks no engine; with workshops making 30 a month: it does
test('a unit with no equipment upkeep is not held back by equipment', ...)
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/ai-economy.test.ts src/sim/ai-armies.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

- **`dayWorth`:** equipment counts 0 while `equipmentSurplus`; guild minerals count like workshop minerals.
- **`projectValue`, for a build that adds workshop or guild mineral need:** count the added recipe's outputs at `clamp(mineralsSpare ÷ added need, 0, ONE)`, and cap a guild's added luxuries at `luxuriesUnmet`.
- **`recruitMoves`:** keep a running equipment upkeep, counting training regiments as gold upkeep does. Filter out units whose `equipmentUpkeepPerMonth > 0` would push it past the cap.
  - The cap is the workshops' equipment a month at `workshopShare`, plus the stock above `equipmentUpkeepMonths` of upkeep ÷ `equipmentDrawdownMonths`.

- [ ] **Step 4: Run them and watch them pass, then the whole suite**

Run: `pnpm vitest run src/sim/ai-economy.test.ts src/sim/ai-armies.test.ts && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: the AI supplies its armies and builds no idle or surplus workshops and guilds"
```

### Task 7: The interface

**Files:**
- Modify: `src/ui/economy-view.ts`:
  - the equipment ledger rows gain "Upkeep" (`l.equipment.upkeep`);
  - the minerals rows gain "Artisan guilds" (`l.minerals.guilds`);
  - `notes('equipment')` gives the tooltip lines;
  - the province panel's luxuries add `guild.luxuries × guildShare`.
- Modify: `src/ui/military-view.ts`:
  - `RecruitOption.tooltip` gains "Upkeep {equipment} equipment a month" when above 0;
  - `costs` gains `equipmentText`.
- Modify: `src/ui/MilitaryPanel.tsx` (render `equipmentText`)
- Modify: `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/ui/economy-view.test.ts`, `src/ui/military-view.test.ts`

**Interfaces:**
- Consumes: `equipmentUpkeepOf`, `equipmentMetShare`, `equipmentStrength` (Tasks 1 and 2); `ProvinceOutput.guild`, `guildShare` (Task 4).
- Produces these keys:
  - `econUpkeepEquipment` "Upkeep";
  - `econGuilds` "Artisan guilds";
  - `econEquipmentUpkeep` "Upkeep {amount} a month";
  - `econEquipmentMet` "Met {percent}% last month";
  - `econEquipmentShort` "Equipment shortage: equipped regiments at {percent}%";
  - `militaryRecruitUpkeepEquipment` "Upkeep {equipment} equipment a month";
  - `militaryCostsEquipment` "Equipment upkeep {equipment} a month".

- [ ] **Step 1: Write the failing tests**

```ts
// economy-view.test.ts
test('the equipment tooltip shows upkeep a month and the share met', ...)   // 2 engines: "Upkeep 30 a month", "Met 100% last month"
test('the equipment tooltip names a shortage\'s strength', ...)             // met 60%: "…at 80%"
test('the ledger shows equipment upkeep and guilds\' minerals', ...)
test('a province\'s luxuries include its guilds\' extra at the country\'s share', ...)
// military-view.test.ts
test('a recruit option\'s tooltip shows its equipment upkeep', ...)          // engine: "Upkeep 15 equipment a month"; spear: no such line
test('the costs section shows the armies\' equipment upkeep', ...)
```

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/ui/economy-view.test.ts src/ui/military-view.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement the view lines, the keys and the English text.**

- [ ] **Step 4: Run them and watch them pass, then the whole suite**

Run: `pnpm vitest run src/ui/economy-view.test.ts src/ui/military-view.test.ts && pnpm test`
Expected: PASS (the localization test confirms every key has English).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: equipment upkeep and guilds' minerals in the interface"
```

### Task 8: Soak, the developer's save, and docs

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`
- Modify:
  - `docs/design/04-resources-economy.md`, `10-units.md`, `05-buildings.md`, `16-ai.md` ("As built in Phase 18h");
  - `docs/design/roadmap.md` (the 18h item in Phase 18's row, with "Eight PRs").
- Modify wiki: `content/base/wiki/en/minerals-and-goods.md`, `luxuries.md`, `coal.md`, `units.md`, `battles.md`, `buildings.md`, `the-ai.md`
- Scratch (not committed): a probe test of the developer's save, as in 18g (`zz-save-probe.test.ts` in the scratchpad, copied into `src/data/content/` for the run and removed after).

- [ ] **Step 1: Add the soak check and watch it** (it fails on master's rules: run it on the Task 5 commit with Task 6's AI changes stashed, to see the AI starve its equipped armies).

```ts
test.each(SEEDS)('seed %i: AI armies meet their equipment upkeep', ...)
  // on each 1st from year 2: for each country with lastMonth.equipmentWanted > 0, count it, and count it met when
  // equipmentMetShare >= percent(90); expect every country's met ÷ counted >= 0.9 (woken countries included)
```

Also print, per seed at years 20 and 40, each AI country's equipment and minerals stock, workshops and guilds.

- [ ] **Step 2: Run the soak**

Run: `SOAK=1 pnpm vitest run src/data/content/ai-soak.test.ts --silent=false > <workspace>/soak.log 2>&1`
Expected: every test passes.
- Tune `equipmentFloor` and `equipmentDrawdownMonths` in `ai.json` from the printout, and record the values chosen as rulings.
- If an existing check fails, stop and ask the developer.

- [ ] **Step 3: Run the developer's save 10 years from July 190.** Report Seirone's and the big AI countries' minerals, equipment and coal met against the spec's figures. If minerals still pile up, write the numbers and a proposal for the developer (nothing is cut).

- [ ] **Step 4: Write the docs and wiki.** The wiki states the numbers: 2 coal, 5+5 luxuries, upkeep per class, and the 50% floor. The base-pack test checks every link and placeholder.

Run: `pnpm vitest run src/data/content/base-pack.test.ts`
Expected: PASS.

- [ ] **Step 5: The ready check, then commit**

Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`
Expected: all pass. The known flaky timing tests are rerun alone if they fail under load.

```bash
git add -A && git commit -m "test: the soak checks AI armies stay supplied; docs for 18h"
```
