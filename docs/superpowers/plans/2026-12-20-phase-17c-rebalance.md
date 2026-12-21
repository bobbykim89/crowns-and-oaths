# Phase 17c: Rebalance and the AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Minerals and equipment get scarcer and dearer, mountains and hills hold more people, Leon's heartland becomes river plains, and the AI values buildings by their workers and needs, builds schools, markets and infirmaries, and works its mines and workshops when short of equipment. The soak's navy check returns to its strict form, and every parked follow-up is re-measured.

**Architecture:**
- **Data:** the mine, workshop and heavy units change in `content/base/common/`; the map's populations and three provinces' terrain in `map/provinces.json` and `scenarios/149/scenario.json`. No code change.
- **The AI's valuation** stays in `src/sim/ai-economy.ts`. `projectValue` keeps its shape: the province's output after the project, less before, at trade values, over 30 days.
  - What changes is what goes in. The what-if staff is fitted to the people free to hire. The output's worth subtracts the people's needs and adds a market's gold. A school adds a month of extra hiring, and an infirmary adds its growth.
  - A new `EconomyOutlook` is worked out once a think and replaces today's `short` flag: food short, equipment short, minerals in surplus, and last month's needs met.
- **The soak** (`src/data/content/ai-soak.test.ts`) gets the strict navy check, counts of what the AI built, unhappy months split by cause, and the strict forms of the relaxed checks, printed first and restored where they pass.

**Tech Stack:** TypeScript, Vitest, Zod for content.

**Spec:** `docs/superpowers/specs/2026-12-20-phase-17-economy-design.md`. The relevant parts are "Tuning targets", "Rules: rebalance and AI (17c)" and the 17c completion criteria. Source: `docs/design/20-update-1.md#project-17-economy`.

## Global Constraints

- **Mine:** a flat bonus of **+3** minerals a day (from +5). **Workshop:** 5 minerals into **3** equipment a day (from 5). Its 0.25 goods stay.
- **Heavy infantry** needs **15** equipment (from 10) and **heavy cavalry** **25** (from 15); refilling uses the same.
- **Mercia's** capital province `mercia` (hills, river) gains the **minerals** feature.
- **Starting population:** every **mountain** province's is doubled and every **hill** province's × **1.3**, rounded to the nearest 1,000; halves round up (Decision 1).
  - A Seirone province keeps its Exiles ×1.15 on top: today's value × the terrain factor, rounded to the nearest 50.
- **Leon, Alcarena and Villalumbre** become plains with the river feature: Leon 450,000, Alcarena and Villalumbre 225,000 each. Alcarena and Villalumbre lose their minerals.
- **The AI** values a building by:
  - its output, plus the tax its new workers add, minus the goods and luxuries they'll need, all at trade values;
  - schools where jobs wait unfilled, and markets and infirmaries in its largest provinces;
  - no value for minerals above **two years** of its workshops' use;
  - equipment × a weight in `ai.json` while its stock is below what its damaged ships' repairs and its regiments' refills need, as `foodShortWeight` does for food.
- **The soak:** a navy counts only while it is out of port or fit to sail, with no exception for a fleet stuck in port. Mercia's stuck months are printed.
  - The parked follow-ups are re-measured and reported: Seirone's bribes, Leon's bond, the Kush throne, Mercia's raids, Leon's first settlement, how often Kush goes to war, Aidmir's conquests, and the AI researching Galleons.
  - A relaxed check returns to its strict form only if it passes. The rest are findings for the developer, not tuned away.
- **Targets:** 17c's population change moves the start's tax, luxury demand and stability on purpose, so they are **re-pinned**, not tuned back. Its other changes are held to the goods target: worldwide needs at the start **40-60%** of the goods made, and every playable country making more than its people need.
- **A slow year** is an anti-goal: the AI's new valuation keeps the existing timing tests' bounds (2.5 s for the fleet year).
- `src/sim/` imports nothing from render, ui, input, app or data. No `Math.random`. Zod is imported from `src/data/zod.ts`.
- Visible text goes through localization keys in `content/base/localization/en/`, named in `src/ui/text-keys.ts`. This plan adds none.
- TDD: watch each test fail before writing the code that passes it.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Decisions this plan makes (for the developer to check)

1. **Populations, computed from the rule:**
   - Halves round up. Only Hallmar is affected: 105,000 × 1.3 = 136,500, which becomes 137,000.
   - 76 provinces change: 56 mountains and 20 hills.
   - The world grows from 45,536,700 to **49,293,600**. The spec estimated 48.7 million; the figure is inside the 35-55 million the test allows.
   - By country: Leon +21.4% (5,210,000), Muberk +15.1% (5,875,000), Mercia +12.0% (840,000), Aidmir +11.0% (9,940,000), Seirone +10.7% (1,499,600), Kanthira +8.8%, Shvetapur +6.4%, Ambaral +2.6%. The rest are unchanged.
   - Seirone's Exiles table:
     - changed: `gate_of_seiranii`, `koskenmaa` and `drewnowo` go to 64,400, and `marienhald` to 96,600;
     - unchanged: the capital stays 362,250, `kaskimaa` 120,750, and `sniegowo`, `torvik`, `rautala` and `vilnoja` 181,700 each.
2. **Re-pinning:**
   - After Task 2 changes the map, four tables are re-measured as the new bases:
     - the first-month tax table, renamed `TAX_AT_START`;
     - the luxury demand, renamed `LUXURY_DEMAND_AT_START`;
     - the stability targets, renamed `STABILITY_TARGET_AT_START`;
     - Seirone's first-month tax pin.
   - Each table's comment says Phase 17c's populations moved it on purpose, with the largest change.
   - The ±10% and ±2-point tests keep their bounds, so they guard Tasks 3-6.
3. **Hills with minerals:** Leon leaves the hills, and Mercia's capital gains minerals, so 8 of 19 hill provinces (42%) have minerals.
   - The base-pack bound moves from below 0.42 to **at most 0.45**.
   - Doc 03's "every third hill province" gains "and Mercia's capital".
4. **The what-if staff is fitted:**
   - `built()` gives the new building its jobs, slaves first (from the province's slaves not yet working), then fits the province's staff with `fitStaff`.
   - So a building is valued at the staff its province can hire. This also closes 17a's deferred minor that `built()` skipped `fitStaff`.
5. **Needs at trade values:**
   - `dayWorth` subtracts the province's `goodsWanted` × the goods trade value and its `luxuriesWanted` × the luxuries trade value. Only the change between before and after reaches the value.
   - At today's values, an elite's luxuries cost more than the tax the elite adds. So offices and universities rank lower than today, but stay positive in a staffed capital.
6. **A market's gold:**
   - `dayWorth` adds `out.market` × `goldShare` × (`goodsWanted` × `goodsValue` × goods met + `luxuriesWanted` × `luxuriesValue` × luxuries met).
   - Goods met and luxuries met are the country's last-month shares for needs without a first claim (`needsMet(...).goodsRest` and `.luxuriesRest`). With no month closed yet, goods count as met and luxuries as none.
   - Its value grows with its province's people, so the largest provinces rank first.
7. **An infirmary's growth:**
   - It is valued as the tax its extra people would pay after `growthYears` (new in `ai.json`, **20**): 30 × (tax + corruption) × growth × `growthYears`, with growth at full staff.
   - Its plague cut isn't valued: plagues are rare and unforeseeable.
   - Like the market, it ranks first in the largest provinces.
8. **A school's value:**
   - It is the output gained from **a month of its extra hiring**: the province after one month's hiring at its factor plus the school's bonus, against one month at its factor alone, valued as above.
   - It is worth nothing where no jobs wait or no serfs are free to fill them.
9. **The governor's office's stability isn't valued**, like the patrol office's. The 17b docs that say the AI values it are corrected (05's "As built in Phase 17b").
10. **Equipment short:**
    - A country is short when its equipment stock is below the equipment its waiting repairs and refills need:
      - for each ship in its fleets, its missing hull ÷ 5;
      - for each of its regiments below strength (not mercenaries), its unit's equipment × the missing share of a regiment.
    - While short, equipment counts `equipmentShortWeight` (new in `ai.json`, **3**, like food) times.
    - A country with nothing waiting is never short, even with no equipment.
11. **Minerals in surplus:**
    - Minerals are in surplus when the stock is above `mineralsYears` (new in `ai.json`, **2**) × 365 × what its workshops use in a day at a full share.
    - In surplus, minerals are worth nothing, whether a mine makes them or a workshop uses them.
    - A country without workshops has a surplus as soon as it holds any minerals. So it builds a workshop before another mine.
12. **The soak's AI building check:**
    - Each seed must see the AI build at least one **school**, one **market** and one **workshop** in 50 years. That is the spec's "see the AI build schools, markets and workshops".
    - Every new building's count is printed.
    - If one is never built, it's found and fixed within these rules. If it can't be, it becomes a printed finding and a ruling.
13. **The relaxed checks re-measured** are those behind the spec's follow-ups. Each has a strict form in git history:
    - **The navy check:**
      - It counts a deep-water fleet out of port or fit to sail, as before 16c (commit 8ba3856).
      - It also covers Mercia for the whole run, not its first 20 years only (13d).
    - **Mercia raids:** every 5-year window of its first 20 years has a raid (before 15a, commit 11fe206).
    - **Leon settles** a colony within 30 years (before 15a).
    - The meters' danger months, the Kush throne, wars, Aidmir's conquests and the Galleons have no strict form; they are printed.
    - The broke-shedding relaxations (15a, 16b) are about army handling, not the spec's list, so they stay.

## Review Focus

- **A country with no fleets or regiments, or no equipment at all:** it is never short of equipment (0 < 0 is false), so its valuation is today's. *(Task 5's tests)*
- **A school where jobs wait but no serfs are free:** a month's extra hiring fills nothing, so the school is worth less than its upkeep. *(Task 4's test)*
- **The what-if staff in a slave province:** low-wage jobs take free slaves first, and slaves already working aren't counted twice. *(Task 3's test)*
- **A market valued before the first month closes:** no ledger means goods count as met and luxuries as none, so the value stays a finite number above 0 in a populated province. *(Task 3's test)*
- **Mercia's new minerals:** a mine and a workshop are allowed in `mercia`, and its first-month goods still beat its needs. *(Task 2's test)*

---

### Task 1: Minerals and equipment in the base pack

**Files:**
- Modify: `content/base/common/buildings.json` (mine, workshop), `content/base/common/units.json` (heavyInfantry, heavyCavalry)
- Test: `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces: the base pack's mine at `mineralsPerDay` 3, its workshop at `equipmentPerDay` 3, and its heavy classes at 15 and 25 equipment.

- [ ] **Step 1: Write the failing test** in `base-pack.test.ts`:

```ts
test("Phase 17c's minerals and equipment: a mine adds 3, a workshop makes 3, heavy units need 15 and 25", () => {
  const { rules } = content()
  const of = (id: string) => rules.buildings.find((b) => b.id === id)!
  expect(of('mine').effects.mineralsPerDay).toBe(fixed(3))
  expect(of('workshop').effects.workshop).toEqual({
    mineralsPerDay: fixed(5),
    goodsPerDay: fixed(0.25),
    equipmentPerDay: fixed(3),
  })
  expect(rules.military.classes.heavyInfantry.equipment).toBe(fixed(15))
  expect(rules.military.classes.heavyCavalry.equipment).toBe(fixed(25))
})
```

Read where the unit classes sit in `GameRules` and fix the path before running.

- [ ] **Step 2: Run it.** `pnpm vitest run src/data/content/base-pack.test.ts -t "Phase 17c's minerals"`. Expected: FAIL on 5 against 3.
- [ ] **Step 3: Change the data:** mine `mineralsPerDay` 3; workshop `equipmentPerDay` 3; heavyInfantry `equipment` 15; heavyCavalry `equipment` 25.
- [ ] **Step 4: Run the whole suite.** `pnpm test`. Expected: the new test passes.
  - Fix any base-pack pin that moves with these values (a number that read the mine's 5 or a heavy unit's 10 or 15) by measuring it, not by tuning.
  - Record each moved pin in the ledger.
- [ ] **Step 5: Commit.** `git commit -m "feat: mines dig 3, workshops make 3 equipment; heavy units need 15 and 25"`

### Task 2: Terrain, population and Mercia's minerals

**Files:**
- Modify: `content/base/map/provinces.json`, `content/base/scenarios/149/scenario.json`
- Test: `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: Task 1's data.
- Produces: the new map. It also produces `TAX_AT_START`, `LUXURY_DEMAND_AT_START` and `STABILITY_TARGET_AT_START`, which replace `TAX_BEFORE_CLASSES`, `LUXURY_DEMAND_BEFORE_NEEDS` and `STABILITY_TARGET_BEFORE_NEEDS` under the same tests.

- [ ] **Step 1: Write the failing tests** in `base-pack.test.ts`:
  - **"Phase 17c: mountains hold twice the people and hills 1.3 times; Leon's heartland is river plains"**
    - It expects `leon` 450,000, and `alcarena` and `villalumbre` 225,000, all three `terrain: 'plains'` with `river` and without `minerals`.
    - It expects `hallmar` 137,000, and the world total exactly **49,293,600**.
  - **"Mercia's capital mines, and a mine and a workshop can be built there"**
    - It expects the `mercia` province's features to contain `minerals`.
    - It expects `commandRefusal` to be null for `{ type: 'build', province: 'mercia', building: 'mine' }` and for the workshop, for `mercia` on day 1 with gold and goods stocked.
  - **Update the Exiles test** to Decision 1's figures (total **1,499,600**).
  - **Change the hill-minerals bound** in "every mountain province and about a third of hill provinces have minerals" to `toBeLessThanOrEqual(0.45)`, with a comment naming Mercia (Decision 3).
- [ ] **Step 2: Run them.** Expected: FAIL on Leon's 300,000, Mercia's features and the Exiles figures.
- [ ] **Step 3: Edit the map.**
  - Use a throwaway script in the scratchpad (not committed) that rewrites only the numbers and fields, keeping one entry per line.
  - In `provinces.json`:
    - `leon`'s terrain becomes `plains` (it keeps `river`);
    - `alcarena` and `villalumbre` become `"terrain":"plains","features":["river"]`;
    - `mercia`'s features become `["river","minerals"]`.
  - In `scenario.json`'s `population`, apply Global Constraints' rule. `git diff --stat` shows 76 changed population lines and 4 changed province lines.
- [ ] **Step 4: Re-pin.** Run `pnpm test`. The base-pack target tests and any population pin fail. For each:
  - **The first-month tax:**
    - Measure every playable country's first-month tax, Aidmir's without the slave-tax cut as the test does.
    - Write the figures into `TAX_AT_START`. Its comment names the change from `TAX_BEFORE_CLASSES` for Leon, Muberk, Mercia, Aidmir and Seirone.
  - **The rest:** measure them the same way into `LUXURY_DEMAND_AT_START` and `STABILITY_TARGET_AT_START`, plus Seirone's first-month tax pin. Re-measure any other population-driven pin.
  - **The goods target isn't re-pinned.** "needs at the start are 40-60%…" must still pass. If it doesn't, stop and rule: it's the spec's hard target for 17c.
  - Record every moved pin, old → new, in the ledger.
- [ ] **Step 5: Run the whole suite.** `pnpm test`. Expected: PASS.
- [ ] **Step 6: Commit.** `git commit -m "feat: more people in mountains and hills; Leon's heartland is river plains; Mercia mines"`

### Task 3: The AI values workers, needs, markets and infirmaries

**Files:**
- Modify: `src/sim/ai-economy.ts`, `src/sim/ai-rules.ts` (`AiEconomyRules`), `src/data/content/ai-schemas.ts`, `src/data/content/ai-content.ts`, `content/base/common/ai.json`, `src/data/content/test-pack.ts`, `src/sim/test-rules.ts`
- Test: `src/sim/ai-economy.test.ts`, `src/data/content/ai-content.test.ts`

**Interfaces:**
- Produces:
  - `AiEconomyRules.growthYears: number` (JSON `economy.growthYears`, an integer ≥ 0; 20 in the base pack and the test pack).
  - `export interface EconomyOutlook { foodShort: boolean; equipmentShort: boolean; mineralsSurplus: boolean; goodsMet: Fixed; luxuriesMet: Fixed }` in `ai-economy.ts`.
  - `export function economyOutlook(state: GameState, rules: GameRules, country: string): EconomyOutlook`. In this task, `equipmentShort` and `mineralsSurplus` are always `false`; Task 5 fills them in.
  - The `projectValue` signature becomes `(state, rules, country, command, before?: ProvinceOutput, outlook: EconomyOutlook = economyOutlook(state, rules, country)): Fixed`. `buildMove` works the outlook out once a think.

- [ ] **Step 1: Write the failing tests** in `ai-economy.test.ts`:

```ts
test("a project's workers' needs count against it at trade values", () => {
  // Elites want 1 goods and 10 luxuries a day per 1,000; the tax office hires 2,000 elites, so 2 and 20.
  // officeWithJobs: a helper in the test file giving the tax office 2,000 elite jobs.
  const needy = officeWithJobs(withNeeds({ elites: 1 }, { elites: 10 }))
  const plain = officeWithJobs(withNeeds({}, {}))
  const s = newGame(needy, 1, 'north', { ai: true })
  const cmd: BuildCommand = { type: 'build', province: 'a', building: 'tax_office' }
  const { goods, luxuries } = needy.trade.values
  expect(projectValue(s, plain, 'north', cmd) - projectValue(s, needy, 'north', cmd)).toBe(
    30 * (mul(fixed(2), goods) + mul(fixed(20), luxuries)),
  )
})

test('a building is valued at the staff its province can hire: slaves first, up to the serfs free', () => {
  // A province with fewer serfs than a farm's 10,000 low-wage jobs, and some slaves.
  // projectValue equals 30 × the output change of the state built with fullStaff(slaves free) and fitStaff.
})

test("a market is worth its share of its province's needs at market values, more in a bigger province", () => {
  // withNeeds({ serfs: 1 }, { nobles: 10 }), no last month: goods met ONE, luxuries none.
  // Value of the market in 'a' − value with marketShare 0 = 30 × goldShare × goodsWanted × goodsValue.
  // Doubling 'a''s population doubles that part.
})

test('an infirmary is worth growthYears of its growth on its province tax, more in a bigger province', () => {
  // withInfirmary(rules): value − (its staff's tax change − upkeep) = 30 × mul(tax + corruption, mul(growth, growthYears)).
})
```

Write the three sketched tests out in full, in the style of the first. Pin `growthYears` in `ai-content.test.ts`'s `rules.ai.economy` expectation as `20`.

- [ ] **Step 2: Run them.** `pnpm vitest run src/sim/ai-economy.test.ts src/data/content/ai-content.test.ts`. Expected: FAIL. The needs test fails on a 0 difference, and `growthYears` fails on unknown keys.
- [ ] **Step 3: Implement.**
  - **`growthYears`:** add it through the schema, content, `ai.json`, the test pack and `test-rules.ts`.
  - **`economyOutlook`:**
    - `foodShort` is today's `shortOfFood`.
    - `goodsMet` and `luxuriesMet` are `needsMet(lastMonth, rules.trade.luxuries.foreignWeight)`'s `goodsRest` and `luxuriesRest`.
  - **`dayWorth(rules, out, outlook)`:** add the needs and market terms (Decisions 5 and 6), the market term from `rules.economy.market`.
  - **`built()`:** use fitted staff (Decision 4).
  - **In `projectValue`:** for `effects.growth > 0`, add the infirmary term (Decision 7).
  - **Existing tests:** "a project is worth its province's output gain…" keeps passing, since the test world wants nothing. Food-short tests pass their outlook through.
- [ ] **Step 4: Run them.** Same command. Expected: PASS. Then `pnpm test`: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: the AI values a building's workers, their needs, a market's gold and an infirmary's growth"`

### Task 4: The AI builds schools where jobs wait

**Files:**
- Modify: `src/sim/classes.ts` (extract the per-province hiring), `src/sim/ai-economy.ts`
- Test: `src/sim/classes.test.ts`, `src/sim/ai-economy.test.ts`

**Interfaces:**
- Produces:
  - `export function hiredIn(state: GameState, rules: GameRules, key: string, factor: Fixed): ProvinceState`: one month's hiring in `key` at `factor`, released staff included.
  - `export function hiringFactor(rules: GameRules, here: ProvinceState): Fixed`, now exported.
  - `hireMonth` calls both and keeps its behavior.

- [ ] **Step 1: Write the failing tests.**
  - **`classes.test.ts`:** "hiredIn at a factor of 2 hires what a full school's province hires".
    - It expects `hiredIn(s, r, 'a', 2 * ONE).staff` to equal the existing school test's `{ lowWage: 5000 }`, without a school in the province.
  - **`ai-economy.test.ts`:**
    - **"a school is worth a month of its extra hiring where jobs wait"**
      - Province `a` has a workshop with empty staff (`testBuilding('school', { hiringBonus: ONE }, { middle: 1000 })` in the rules).
      - The school's value, less its own staff's change and upkeep, equals 30 × (dayWorth after `hiredIn` at factor + 1 − dayWorth after `hiredIn` at factor). It is above 0.
    - **"a school where no jobs wait, or no serfs are free, is worth less than its upkeep"**
      - In one province the workshop is fully staffed. In another, the population leaves no serfs.
      - Each expects `projectValue < 0`, or ≤ its own staff's tax change − upkeep.
- [ ] **Step 2: Run them.** `pnpm vitest run src/sim/classes.test.ts src/sim/ai-economy.test.ts`. Expected: FAIL (`hiredIn` not exported; no hiring term).
- [ ] **Step 3: Implement.**
  - Extract `hiredIn` from `hireMonth`'s loop body, with no change in behavior.
  - In `projectValue`, for `effects.hiringBonus > 0`, add Decision 8's term:
    - it runs on the built state, from that state's `hiringFactor`;
    - its "after" outputs are computed with `provinceOutput` on the state with the hired province swapped in.
- [ ] **Step 4: Run them.** Same command, then `pnpm test`. Expected: PASS, including every existing `hireMonth` test.
- [ ] **Step 5: Commit.** `git commit -m "feat: the AI values a school by a month of its extra hiring"`

### Task 5: Equipment while short, and minerals in surplus

**Files:**
- Modify: `src/sim/navy-day.ts` (export the repair's equipment), `src/sim/ai-economy.ts`, the AI rules chain as in Task 3 (`equipmentShortWeight`, `mineralsYears`)
- Test: `src/sim/ai-economy.test.ts`, `src/data/content/ai-content.test.ts`, `src/sim/navy.test.ts` (unchanged: it already pins repairs)

**Interfaces:**
- Consumes: Task 3's `EconomyOutlook`.
- Produces:
  - In `navy-day.ts`, `export function repairEquipment(hull: Fixed): Fixed`: the equipment to mend `hull`, `roundDiv(hull, 5)`. `repairDay` uses it.
  - `export function equipmentWanted(state: GameState, rules: GameRules, country: string): Fixed`: Decision 10's sum.
  - `AiEconomyRules.equipmentShortWeight: Fixed` (JSON 3, a `ratio`) and `AiEconomyRules.mineralsYears: number` (JSON 2, an integer ≥ 0). The base and test packs get both; `ai-content.test.ts` pins them.

- [ ] **Step 1: Write the failing tests** in `ai-economy.test.ts`:
  - **"equipment wanted is its damaged ships' repairs and its regiments' refills"**
    - A north fleet with a ship 10 hull short wants `repairEquipment(fixed(10))`.
    - An army with a heavy regiment at half strength wants half its unit's equipment.
    - A mercenary regiment at half strength adds nothing.
  - **"equipment counts equipmentShortWeight times while the stock is below what's wanted"**
    - A workshop's value with a damaged ship and stock 0, less its value with stock ≥ wanted, equals 30 × (3 − 1) × `mul(equipmentMade, values.equipment)`.
    - With nothing waiting and stock 0, the two are equal.
  - **"minerals are worth nothing above two years of the workshops' use"**
    - North has one workshop using 5 a day.
    - At stock 730 × 5, a mine's value is the mineral-valued one. At 730 × 5 + 1, it is lower by 30 × Δminerals × `values.minerals`.
    - With no workshop and stock 1, the mine's minerals are worth nothing.
- [ ] **Step 2: Run them.** Expected: FAIL (the exports and the outlook fields are missing).
- [ ] **Step 3: Implement.**
  - `economyOutlook` fills `equipmentShort` (stock < `equipmentWanted`) and `mineralsSurplus` (stock > `mineralsYears` × 365 × Σ `provinceOutput(...).workshop.minerals` over the owned provinces inside the economy).
  - `buildMove` computes the provinces' outputs once for this sum and reuses them as `before`.
  - `dayWorth` weights equipment and zeroes the minerals term per the outlook.
- [ ] **Step 4: Run them.** Same command, then `pnpm test`, including the timing tests. Expected: PASS within today's bounds.
- [ ] **Step 5: Commit.** `git commit -m "feat: the AI values equipment while short and stops valuing surplus minerals"`

### Task 6: The soak: strict navy, what the AI built, and the follow-ups re-measured

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`

**Interfaces:**
- Consumes: Tasks 1-5.

- [ ] **Step 1: Write the failing test.**
  - Rewrite "a fleet docked under repair its owner can pay counts as a navy…" as **"a docked fleet counts as a navy only while fit to sail; a damaged one is stuck when its owner can't pay the repair"**:
    - `countsAsNavy(at(fixed(100)), damaged)` is now `false`;
    - `stuckUnrepairable(at(0), damaged)` is `true`;
    - `stuckUnrepairable(at(fixed(100)), damaged)` is `false`;
    - `countsAsNavy(at(0), fleet)` is `true`.
  - Run it with `pnpm vitest run src/data/content/ai-soak.test.ts -t "docked fleet"`. Expected: FAIL.
- [ ] **Step 2: Implement the strict check.**
  - `countsAsNavy` becomes a deep-water fleet with `!docked || fleetReady`.
  - The repair logic moves to `stuckUnrepairable(state, fleet)`, which feeds only the printed stuck months. Run Step 1's test again. Expected: PASS.
- [ ] **Step 3: Add the soak's measures.**
  - **What the AI built:** count each building id's growth across the world from day 1 to the end. Print every id that grew. Assert at least one new `school`, `market` and `workshop` per seed (Decision 12).
  - **Unhappy months by cause:** split each faction's over-10% months into food-short or goods-short. A month is food-short when the country's food met share (1 − `foodUnmetShare`) is below its `needsMet(...).goodsRest`. Print both counts.
  - **The strict candidates (Decision 13):** print each one's pass or fail:
    - Mercia's navy over the whole run;
    - Mercia's quiet 5-year windows in its first 20 years, which must be none;
    - Leon's first settlement by year 30.
- [ ] **Step 4: Run the soak.** `pnpm test:soak --silent=false > <workspace>/soak-1.txt 2>&1`, then read the tail and every printed line. Expected: every test passes.
  - If the strict navy check fails, find why (systematic-debugging).
  - Only the valuation, within Tasks 3-5's rules and weights, may change. Rule and ledger each change.
  - If it still fails, the spec has no fallback: stop and report to the developer.
- [ ] **Step 5: Restore what passes.** Each strict candidate that passed in all three seeds becomes an assertion again, replacing its relaxed form and comment. The others stay printed, each with a comment naming 17c's figures. Run the soak again into `soak-2.txt`. Expected: PASS.
- [ ] **Step 6: Commit.** `git commit -m "test: the soak's strict navy check, what the AI built, and the follow-ups re-measured"`

### Task 7: Wiki and design docs

**Files:**
- Modify:
  - wiki: `content/base/wiki/en/minerals-and-goods.md`, `units.md`, `recruiting.md`, `the-ai.md`, `buildings.md`, and any article `grep` finds with the old numbers (5 minerals, 5 equipment, 10 or 15 heavy equipment) or Leon's hills;
  - design docs: `docs/design/03-map-and-provinces.md`, `04-resources-economy.md`, `05-buildings.md`, `10-units.md`, `16-ai.md`, `20-update-1.md`, `roadmap.md`.
- Test: `src/data/content/base-pack.test.ts` (its wiki link and placeholder checks)

- [ ] **Step 1: Update the wiki:**
  - the mine, the workshop and the heavy units' new numbers;
  - more people in mountains and hills;
  - how the AI chooses what to build: its workers, their needs, schools, markets, infirmaries, equipment while short, and minerals in surplus.
- [ ] **Step 2: Update the design docs:**
  - **"As built in Phase 17c":** add it to 04, 10 and 16, with Decisions 4-11's values.
  - **03:** Leon's heartland, and Mercia's minerals (Decision 3).
  - **05:** correct its 17b note that the AI values the governor's office's stability (Decision 9).
  - **Update 1:** drop "(Proposed)" from the minerals and equipment, terrain and population, and AI sections, with the final values and Decision 1's world total.
  - **The roadmap:** mark 17c built, and Phase 17 complete.
- [ ] **Step 3: Run the checks.** `pnpm test` and `pnpm format:check`. Expected: PASS.
- [ ] **Step 4: Commit.** `git commit -m "docs: Phase 17c's rebalance and AI in the wiki and design docs"`

## After the last task

Run the final whole-branch review as the executing skill says. Before any push, run the ready check (`pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`) and the soak.

The report to the developer lists:
- Mercia's stuck-in-port months against 17b's 417, 85 and 0 by seed;
- every re-measured follow-up, by seed;
- each strict check restored or left printed;
- what the AI built.
