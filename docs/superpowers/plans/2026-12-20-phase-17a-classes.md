# Phase 17a: Classes and Jobs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A province's people become slaves, serfs, low-wage workers, middle class, elites and nobles. Each class pays its own tax. Buildings hire serfs (and slaves) into their jobs on the 1st, and work in proportion to their staff.

**Architecture:**
- Each province keeps `population` and `slaves` as today, plus a new `staff` array parallel to `buildings`: how many low-wage, middle, elite and slave workers each building holds.
- The classes are **derived**, never stored:
  - nobles are 3% of the free people;
  - low-wage, middle and elite are the staff summed;
  - serfs are the rest.
  - So every class change goes through the few helpers that already change people (`withPopulation`, `addSlaves`, `enslave`, `freeSlaves`, `cedeProvince`), and the sum always holds.
- A new `src/sim/classes.ts` has the class, job, staffing and hiring rules.
- A `staffedEffects` scaling is applied wherever building effects are read.
- Tax per class replaces `taxPeople`.

**Tech Stack:** TypeScript, React, Vitest (+ jsdom), Playwright for e2e, Zod for content.

**Spec:** `docs/superpowers/specs/2026-12-20-phase-17-economy-design.md`, sections "Tuning targets", "Rules: classes and jobs (17a)" and the 17a completion criteria. Source: `docs/design/20-update-1.md#project-17-economy`.

## Global Constraints

- **Classes:** slaves (only in a country whose faction keeps slaves), serfs, low-wage, middle, elites, nobles. Their sum is the population.
- **Nobles** are 3% of the free people, kept as the population changes. They never come from serfs. Every other free person is a serf until hired.
- **Tax per 1,000 people a month.**
  - The spec's starting values: slaves 0.008 (Aidmir 0.006), serfs 0.01, low-wage 0.025, middle 0.1, elites 0.3, nobles 0.3.
  - Tuned here to slaves 0.0095, serfs 0.01, low-wage 0.025, middle 0.1, elites 0.3, nobles 0.34 (Decision 2).
  - Today's modifiers then apply in today's order.
  - Aidmir's slave rate is 25% lower, as a Slave Economy heritage effect.
- **Jobs:**
  - **Low-wage:** farm, irrigation and mine 10,000; fishing port 6,000.
  - **Middle:** workshop 5,000; artisan guild 4,000; patrol office and fortress 2,000; shipyard 3,000; barrack, stable and military port 1,000; merchant guild and trading port 2,000; school 1,000.
  - **Royal palace:** 2,000 middle and 1,000 elites.
  - **Elites:** tax office 2,000; university 2,000.
  - Market, governor's office and infirmary come in 17b.
- **Hiring:**
  - On the 1st, each building in an owned province not in revolt hires up to a share of its jobs a month: 25% low-wage, 10% middle, 5% elites. A school in the province doubles these.
  - In a slave country, low-wage jobs take slaves first. Middle and elite jobs never take slaves.
  - Buildings hire in the order they were built.
  - A building under construction has no staff. Upkeep is paid in full regardless of staff.
- **School:** 80 gold, 40 goods, 180 days, one per province, 1,000 middle jobs, doubles hiring. Upkeep 0.5 gold a month (Decision 8).
- **Staffing scales every effect:** output, bonuses and capacities.
  - Yes/no effects (port, shipyard, military port docking) work at any staffing above zero.
  - Staffing multiplies with research efficiency.
- **No staff needed for base output:** farming base, and infrastructure's minerals and goods. Slave labor's bonus applies to base output only.
- **149 start:** every building is fully staffed (slaves first for low-wage jobs in a slave country).
- **People moving between classes:**
  - Growth and migration split slaves and free people by their shares, and new free people are serfs.
  - Losses come from every class in proportion.
  - A building destroyed or a province lost returns its workers to serfs.
  - Conquest enslaves serfs first, then low-wage workers.
  - Colonists, emigrants and freed slaves become serfs.
- **Target:** every playable country's first-month tax within ±10% of the figure pinned before 17a. Aidmir is measured without its heritage cut (Decision 1).
- **On screen:**
  - The province view shows each class's people, its share of the population and its share of the tax, plus each building's staffing.
  - The Economy panel shows a line per class: people and tax.
  - A new wiki article, **Social classes**.
- `src/sim/` imports nothing from render, ui, input, app or data. No `Math.random`. Zod is imported from `src/data/zod.ts`.
- Visible text goes through localization keys in `content/base/localization/en/`, named in `src/ui/text-keys.ts`.
- TDD: watch each test fail before writing the code that passes it.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Decisions this plan makes (for the developer to check)

1. **Aidmir's tax target is measured without its heritage cut.** Slaves must pay less than serfs, and Aidmir's people are 29% slaves. At those rates Aidmir's tax falls 9-10% before the heritage cut and about 16% after it. The heritage cut is the designed cost of Slave Economy, so the ±10% target is checked on Aidmir's tax with the cut removed. A separate test pins that the cut lowers Aidmir's tax.
2. **Tuned rates:** nobles 0.34 (from 0.3) and slaves 0.0095 (from 0.008, Aidmir 0.007125 after −25%).
   - Estimated against the 149 start, they put every playable country within about ±9%. Mercia is the highest at about +8.6%: its ports and shipyard hire many middle class for a small country.
   - Order kept: slaves < serfs < low-wage < middle < elites ≤ nobles.
   - If Task 6's test shows a country outside the band, the executor moves only these two values, within that order, and records the change.
3. **Classes are derived from `staff`:**
   - `ProvinceState.staff: readonly Staff[]`, the same length and order as `buildings`, with `Staff = { lowWage, middle, elites, slaves }` in whole people. Slaves on staff fill low-wage jobs.
   - `classesOf` computes nobles = round(free × 3%); serfs = free − nobles − free staff.
   - Every state change keeps `serfs ≥ 0`, `staff.slaves` summed ≤ `slaves`, and `staff.length === buildings.length`. `fitStaff` trims from the last-built building when a change would break one of these.
4. **Scaling with population:** when `withPopulation` shrinks a province, each staff count shrinks by the same ratio (rounded down). When it grows, staff stays and the new free people are serfs and nobles. Slaves keep their share both ways, as today.
5. **What staffing scales:**
   - **Scaled by staffing:** every numeric effect (tax, corruption cut, food, minerals, coal, luxuries, local stability, research, the workshop recipe, tariff and growth bonuses, training cuts) and a fortress's defense.
   - **Fortress siege:** the extra siege days over `occupyDays` are scaled too: `occupyDays + (fortressDays × (1 + efficiency) − occupyDays) × staffing`, rounded up.
   - **Merchants:** floor(merchants × staffing).
   - **Military port:** its capacity is `portCapacity × staffing`, rounded down, per port.
   - **Yes/no effects:** port, shipyard and military port docking work when staffing > 0.
   - **No jobs listed:** a building with no jobs has staffing 1.
6. **Hiring amounts:** each building hires min(open jobs, ⌈jobs × share⌉) a month per job class, from the serfs left after earlier buildings. In a slave country, low-wage jobs take slaves first. The palace hires its middle and elite jobs each at its own share.
7. **The AI in 17a** values a building it is thinking of building as fully staffed. 17c replaces this with the spec's valuation.
8. **School upkeep** is 0.5 gold a month, like the tax office (100 gold), the nearest building by cost.
9. **Where hiring runs:** on the 1st in `advanceDay` (`src/sim/game.ts`), right after `closeMonth` and the new year's emigration, so it hires from the month's new people.

## Review Focus

1. **A province that shrinks below its staff** (plague, starvation, siege deaths, enslavement): no class goes negative, serfs ≥ 0, and staff shrinks in proportion. Pinned in Task 4.
2. **Buildings and staff falling out of step** (construction finishing, an event destroying a building, the e2e hook, the AI's what-if): `staff.length === buildings.length` everywhere. Task 3 pins each path, and Task 9's soak checks it on every province each year.
3. **A province changing hands mid-month:** its staff empties at once, its tax that day counts serfs and nobles only, and it rehires under the new owner on the 1st. Pinned in Task 3.
4. **Unowned land and provinces in revolt** hire nobody. Their people are serfs, nobles and slaves (none for unowned land). Pinned in Task 5.
5. **A capital moving** (palace lost to a conquest, a new capital chosen): the palace's `buildingWorks` rule is unchanged, so a palace outside the capital gives nothing whatever its staff. Pinned in Task 7.

---

### Task 1: Pin today's first-month tax

**Files:**
- Modify: `src/data/content/base-pack.test.ts`

- [ ] **Step 1: Record** each playable country's first-month `gold.tax` with the `firstMonth` helper on today's code, as `const TAX_BEFORE_CLASSES: Record<string, number>`. Add the test `"every playable country's first-month tax is pinned before classes"` that asserts the record is exact.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/base-pack.test.ts -t "pinned before classes"`. Expected: PASS. This is a recording, not a RED step. Ledger the values.
- [ ] **Step 3: Commit** `test: pin every playable country's first-month tax before classes`.

### Task 2: Jobs, class rates and the school as data

**Files:**
- Modify: `src/sim/economy-rules.ts`, `src/data/content/economy-content.ts`, `src/data/content/schemas.ts` (or wherever buildings are parsed), `content/base/common/economy.json`, `content/base/common/buildings.json`, `content/base/localization/en/*.yaml` (the school's name and description), `src/sim/test-rules.ts`, `src/data/content/test-pack.ts`
- Test: `src/data/content/economy-content.test.ts` (or the buildings content test), `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces:
  - `type JobClass = 'lowWage' | 'middle' | 'elites'`
  - `type ClassId = 'slaves' | 'serfs' | 'lowWage' | 'middle' | 'elites' | 'nobles'`
  - `CLASS_IDS: readonly ClassId[]` in that order
  - `BuildingRules.jobs: Readonly<Record<JobClass, number>>` (zeros where none)
  - `BuildingEffects.hiringBonus: Fixed` (the school: `ONE`, so hiring × (1 + bonus))
  - `EconomyRules.classes: { noblesShare: Fixed; perPopulation: number; tax: Readonly<Record<ClassId, Fixed>>; hiring: Readonly<Record<JobClass, Fixed>> }`
  - In `economy.json`:
    ```json
    "classes": {
      "noblesPercent": 3,
      "perPopulation": 1000,
      "taxPerMonth": { "slaves": 0.0095, "serfs": 0.01, "lowWage": 0.025, "middle": 0.1, "elites": 0.3, "nobles": 0.34 },
      "hiringPercent": { "lowWage": 25, "middle": 10, "elites": 5 }
    }
    ```
  - In `buildings.json`, each building gets `"jobs": { "lowWage"?: n, "middle"?: n, "elites"?: n }`.
  - A new `school` entry: `effects: { "hiringPercent": 100 }`, cost 80 / 40 / 180 days, `upkeepGoldPerMonth: 0.5`, not stackable.

- [ ] **Step 1: Write the failing tests.**
  - `"the base pack lists every building's jobs"` asserts the jobs table in Global Constraints building by building (e.g. `jobsOf('royal_palace')` is `{ lowWage: 0, middle: 2000, elites: 1000 }`, `mine` is `{ lowWage: 10000, ... }`).
  - `"the base pack's school costs 80 gold, 40 goods and 180 days and doubles hiring"`.
  - `"a building's jobs must be whole and not negative"`: a load error for `-1` and for `1.5`.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content`. Expected: FAIL (no `jobs` field, no school).
- [ ] **Step 3: Implement** the schema, the rules types, the JSON and the school's localization. The old `tax` block in `economy.json` stays until Task 6 replaces its use.
- [ ] **Step 4: Run** `pnpm vitest run src/data/content`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: buildings list their jobs, classes their tax and hiring; the school`.

### Task 3: Staff in the province, classes derived

**Files:**
- Create: `src/sim/classes.ts`, `src/sim/classes.test.ts`
- Modify: `src/sim/economy-state.ts` (`ProvinceState.staff`, `startingProvinces`), `src/sim/construction.ts:75`, `src/sim/event-effects.ts` (`loseBuilding`), `src/sim/ownership.ts` (`cedeProvince`), `src/sim/ai-economy.ts` (`built`), `src/ui/e2e-hook.ts` (`building`), `src/sim/index.ts`

**Interfaces:**
- Produces, in `classes.ts`:
  - `interface Staff { lowWage: number; middle: number; elites: number; slaves: number }`
  - `EMPTY_STAFF: Staff`
  - `type Classes = Readonly<Record<ClassId, number>>`
  - `classesOf(rules: GameRules, here: ProvinceState): Classes`
  - `jobsOf(rules: GameRules, building: string): Readonly<Record<JobClass, number>>`
  - `fullStaff(rules: GameRules, building: string, slavesFree: number): Staff`: full jobs, with low-wage jobs taking up to `slavesFree` slaves first
  - `staffingOf(rules: GameRules, here: ProvinceState, index: number): Fixed`: filled ÷ jobs, 0..ONE; ONE for a building with no jobs
  - `withBuilding(here: ProvinceState, building: string, staff?: Staff): ProvinceState`: appends both
  - `withoutBuilding(here: ProvinceState, index: number): ProvinceState`: removes both; the workers become serfs
  - `fitStaff(rules: GameRules, here: ProvinceState): ProvinceState`: trims from the last-built building until serfs ≥ 0 and staffed slaves ≤ slaves (Decision 3)

- [ ] **Step 1: Write the failing tests** in `classes.test.ts`:
  - `"a province of 100,000 free people with no buildings is 3,000 nobles and 97,000 serfs"`.
  - `"a staffed mine and palace make low-wage, middle and elite people out of serfs"`: a 100,000-person province with a full mine and palace has 10,000 low-wage, 2,000 middle, 1,000 elites, 3,000 nobles and 84,000 serfs, and the classes sum to 100,000.
  - `"in a slave country a mine's low-wage jobs take slaves first"`: with `fullStaff` and 6,000 slaves, staff `{ lowWage: 4000, slaves: 6000 }`.
  - `"the 149 start staffs every building fully"`: in `startingProvinces`, every staffing is ONE.
  - `"a finished construction adds an empty staff"`.
  - `"an event that destroys a building returns its workers to serfs"`: serfs rise by its staff, and `staff.length === buildings.length`.
  - `"a province ceded mid-month keeps its buildings with no staff"`: every staff is `EMPTY_STAFF` after `cedeProvince`.
  - `"fitStaff trims the last-built building first"`.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/classes.test.ts`. Expected: FAIL (`classes.ts` missing).
- [ ] **Step 3: Implement**:
  - `classes.ts`;
  - `staff` on `ProvinceState`, filled by `startingProvinces` with `fullStaff` per building in order, each taking from the slaves the earlier ones left;
  - every place that adds or removes a building goes through `withBuilding` or `withoutBuilding`. The AI's `built` and the e2e hook add full staff and empty staff respectively;
  - `cedeProvince` sets every staff to `EMPTY_STAFF`. Its existing freeing of slaves becomes serfs automatically.
- [ ] **Step 4: Run** `pnpm vitest run src/sim`. Expected: PASS. Then run `pnpm typecheck`; fix the test fixtures that build `ProvinceState` by hand by giving them `staff`.
- [ ] **Step 5: Commit** `feat: provinces hold each building's staff; classes are derived from it`.

### Task 4: People change, classes follow

**Files:**
- Modify: `src/sim/slaves.ts` (`withPopulation`, `addSlaves`, `enslave`, `freeSlaves`)
- Test: `src/sim/classes.test.ts`, `src/sim/slaves.test.ts`

**Interfaces:**
- Consumes: `fitStaff`, `classesOf` (Task 3)
- Produces: the same signatures as today, with staff kept in step (Decisions 3 and 4)

- [ ] **Step 1: Write the failing tests**:
  - `"growth adds serfs and nobles, keeping staff"`: a staffed province grown by 10,000 free people has the same staff, and nobles = round(3% × free).
  - `"a loss takes from every class in proportion"`: a province with 10,000 low-wage of 100,000 free, cut to 50,000, has 5,000 low-wage, and serfs and nobles halve too, within rounding.
  - `"a province shrunk below its staff keeps every class at zero or above"`: cut to 1,000 people, serfs ≥ 0 and every staff count ≥ 0.
  - `"conquest enslaves serfs first, then low-wage workers"`: enslaving more than the serfs moves low-wage staff into `staff.slaves`, so the mine stays fully staffed, and middle staff is untouched.
  - `"freed slaves become serfs and leave their jobs"`: freeing half the slaves halves `staff.slaves` (rounded down).
  - `"recruits drawn from slaves take staffed slaves last"`: `addSlaves(-n)` keeps staffed slaves ≤ slaves.
  - `"slaves keep their share as the province grows"`, kept from today's test.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/classes.test.ts src/sim/slaves.test.ts`. Expected: FAIL on the staff assertions.
- [ ] **Step 3: Implement** each helper. On decline, scale staff by new ÷ old free people (or slaves for `staff.slaves`), rounded down. Run `fitStaff` after every change.
- [ ] **Step 4: Run** `pnpm vitest run src/sim`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: growth, losses, enslavement and freedom move people between classes`.

### Task 5: Hiring on the 1st

**Files:**
- Modify: `src/sim/classes.ts` (`hireMonth`), `src/sim/game.ts` (Decision 9)
- Test: `src/sim/classes.test.ts`, `src/sim/game.test.ts`

**Interfaces:**
- Produces: `hireMonth(state: GameState, rules: GameRules): GameState`

- [ ] **Step 1: Write the failing tests**:
  - `"an empty mine hires a quarter of its jobs a month"`: 2,500 low-wage after one 1st, 10,000 after four.
  - `"an empty workshop hires a tenth, a university a twentieth"`.
  - `"a school doubles its province's hiring"`: a mine with a school hires 5,000 on its first 1st.
  - `"buildings hire in the order they were built"`: with 12,000 serfs and two empty mines, the first hires 2,500 and the second 2,500. With 3,000 serfs, the first takes 2,500 and the second 500.
  - `"low-wage jobs hire slaves first in a slave country, never middle jobs"`.
  - `"unowned land and a province in revolt hire nobody"`.
  - `"hiring runs on the 1st, after the month's growth"`, in `game.test.ts`: an empty mine built on 15 January has 2,500 workers on 1 February.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/classes.test.ts src/sim/game.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `hireMonth` (Decision 6) and call it in `advanceDay`.
- [ ] **Step 4: Run** `pnpm vitest run src/sim`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: buildings hire serfs and slaves on the 1st; a school doubles it`.

### Task 6: Tax per class

**Files:**
- Modify: `src/sim/classes.ts` (`classTax`), `src/sim/province-output.ts` (`monthlyTax`), `src/sim/slaves.ts` (drop `taxPeople`), `src/sim/heritage-rules.ts` (`'tax.slaves': 'percent'`), `content/base/common/heritage.json` (Slave Economy gets `{ "stat": "tax.slaves", "percent": -25 }`), `content/base/common/factions.json` and `src/data/content/faction-content.ts` (drop `mastersTaxPercent`), `content/base/common/economy.json` (drop the old `tax` block), `src/sim/economy-rules.ts`, `src/data/content/economy-content.ts`
- Test: `src/sim/classes.test.ts`, `src/sim/province-output.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces: `classTax(rules: GameRules, here: ProvinceState): Fixed`: the month's gold before modifiers, Σ class × rate ÷ perPopulation, with the owner's `tax.slaves` heritage on the slave part

- [ ] **Step 1: Write the failing tests**:
  - `"a province's tax is its classes' tax"`: 3,000 nobles, 97,000 serfs, no buildings: 3 × 0.34 + 97 × 0.01 = 1.99 gold a month.
  - `"a middle-class worker pays ten times a serf"`.
  - `"Aidmir's slaves pay a quarter less than another slave country's"`: the same province under Aidmir and under a Kush kingdom.
  - In `base-pack.test.ts`:
    - `"every playable country's first-month tax is within a tenth of before classes"`: each against `TAX_BEFORE_CLASSES`, with Aidmir measured on rules without its `tax.slaves` effect (Decision 1).
    - `"Slave Economy's slave tax costs Aidmir gold"`: Aidmir's tax with the effect is below its tax without it.
  - Replace `"every faction's starting gold holds"`, whose before/after-slaves comparison no longer holds, with the two tests above.
  - Update `"Seirone's first-month tax"` to the new pinned value and record it.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/classes.test.ts src/data/content/base-pack.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**: `monthlyTax` becomes `classTax`, and `taxPeople` and `mastersTax` go. If a country is outside the band, adjust the two rates in Decision 2 and ledger it.
- [ ] **Step 4: Run** `pnpm test`. Expected: PASS. Each base-pack pin that moves (first-month gold, AI figures) is updated with a comment naming 17a's classes, and listed in the ledger.
- [ ] **Step 5: Commit** `feat: each class pays its own tax; Aidmir's slaves pay a quarter less`.

### Task 7: Staffing scales every effect

**Files:**
- Modify: `src/sim/classes.ts` (`staffedEffects`, `workingBuildings`), `src/sim/province-output.ts`, `src/sim/stability.ts:135`, `src/sim/research.ts` (`fortressIn`, research per day), `src/sim/sieges.ts` (`siegeDays`), `src/sim/trade.ts` (`merchantsOf`, `buildingsTotal`, the port checks), `src/sim/trade-day.ts:38`, `src/sim/navy.ts` (`hasBuilding`, `portCapacity` takes the province), `src/sim/navy-commands.ts:143`, `src/sim/military.ts:223` (training cut)
- Test: `src/sim/classes.test.ts`, `src/sim/province-output.test.ts`, `src/sim/sieges.test.ts`, `src/sim/navy.test.ts`

**Interfaces:**
- Produces:
  - `staffedEffects(effects: BuildingEffects, staffing: Fixed): BuildingEffects` (Decision 5)
  - `workingBuildings(state: GameState, rules: GameRules, province: string): readonly { building: BuildingRules; index: number; staffing: Fixed }[]`, in build order
  - `portCapacity(state, rules, country, province)`: per port, × staffing, rounded down

- [ ] **Step 1: Write the failing tests**:
  - `"a half-staffed tax office gives +10% tax"`.
  - `"a half-staffed farm gives half its food bonus"`.
  - `"a half-staffed workshop needs and makes half"`.
  - `"a half-staffed fortress gives +10% defense and a siege halfway between none and a full fortress"`: today's base is 10 days and the full fortress 60 days, so half staff is 35 days with no research.
  - `"a half-staffed military port holds 12 warships"` (25 × ½, rounded down).
  - `"an unstaffed shipyard can't build; one with a single worker can"`.
  - `"half a merchant guild's merchants, rounded down"`.
  - `"slave labor raises base output only"`: a 50%-slave province with a full farm makes base × (1 + 25%) plus the farm's share unraised.
  - `"a palace outside the capital gives nothing, staffed or not"`.
- [ ] **Step 2: Run** `pnpm vitest run src/sim`. Expected: FAIL.
- [ ] **Step 3: Implement**: each reader in the file list takes its buildings from `workingBuildings` and its effects through `staffedEffects`. Slave labor's added amount becomes labor × the province's base output (its farming before building bonuses and building food, its infrastructure minerals and goods), shown in the same `farmingParts.slaves` line.
- [ ] **Step 4: Run** `pnpm test`. Expected: PASS. The start is fully staffed, so the base pack's start pins don't move from this task. A moved pin is a bug to find, not a pin to update.
- [ ] **Step 5: Commit** `feat: a building works in proportion to its staff`.

### Task 8: Classes on screen

**Files:**
- Modify: `src/ui/economy-view.ts` (`ProvinceEconomyView.classes`, building staffing, `countryClassesView`), `src/ui/ProvincePanel.tsx`, `src/ui/EconomyPanel.tsx`, `src/ui/App.tsx` (pass the classes to the Economy panel), `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml` (or the file that holds province-panel keys), `src/ui/global.css`
- Test: `src/ui/economy-view.test.ts`, `src/ui/ProvincePanel.test.tsx`, `src/ui/EconomyPanel.test.tsx`, `tests/e2e/classes.spec.ts`

**Interfaces:**
- Produces:
  - `ProvinceEconomyView.classes: readonly { id: ClassId; name: string; people: string; populationShare: string; taxShare: string }[]`. Slaves are left out where there are none.
  - Each building line gains `staffing: string`, e.g. `"7,500 / 10,000 jobs"`.
  - `countryClassesView(state, rules, country, text): readonly { id: ClassId; name: string; people: string; tax: string }[]`

- [ ] **Step 1: Write the failing tests**:
  - `"a province view lists each class with its share of people and of tax"`.
  - `"a building shows its staff and jobs"`.
  - `"the Economy panel shows a line per class across the country"`, a component test reading `data-testid="economy-class-<id>"`.
  - The e2e test `"a new mine hires on the 1st"`: start as Seirone, add a mine in a minerals province with the e2e hook's `building`, play to the 1st, and read the mine's staffing as more than `0 /`.
- [ ] **Step 2: Run** `pnpm vitest run src/ui`. Expected: FAIL.
- [ ] **Step 3: Implement** the views, panels, keys and English text:
  - class names: Slaves, Serfs, Low-wage workers, Middle class, Elites, Nobles;
  - the class line: `{name}: {people} ({share} of people, {taxShare} of tax)`;
  - staffing: `{filled} / {jobs} jobs`;
  - the Economy panel's section heading: "Classes".
- [ ] **Step 4: Run** `pnpm vitest run src/ui`, then `pnpm build:e2e && pnpm exec playwright test tests/e2e/classes.spec.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: a province's classes and each building's staff on screen`.

### Task 9: Wiki, docs and the soak

**Files:**
- Create: `content/base/wiki/en/social-classes.md` (topic economy, after population)
- Modify:
  - wiki: `buildings.md` (jobs, the school), `population.md`, `slaves.md`, `gold-and-tax.md`, `heritage.md` (Slave Economy's slave tax);
  - `src/data/content/base-pack.test.ts` (the article-order list);
  - design docs: `docs/design/04-resources-economy.md`, `05-buildings.md` and `15-faction-mechanics.md` ("As built in Phase 17a"), `docs/design/20-update-1.md` (drop "(Proposed)" in Social classes and Jobs and staffing, with the tuned rates), `docs/design/roadmap.md` (17a built);
  - `src/data/content/ai-soak.test.ts`.

- [ ] **Step 1: Write the failing test** in the soak: `"every province keeps its classes whole"`. Once a year, in every seed, check:
  - `staff.length === buildings.length`;
  - every class ≥ 0;
  - the classes sum to the population.

  Then run `pnpm test:soak --silent=false` once on the code before Task 9's docs. Expected: PASS. A failure here is a bug in Tasks 3-5 to fix test-first.
- [ ] **Step 2: Write** the wiki article and the docs. The article explains:
  - the six classes and who they are;
  - nobles at 3%;
  - each class's tax;
  - jobs and hiring (with the shares);
  - the school;
  - staffing scaling a building.

  It links buildings, population, slaves and gold-and-tax.
- [ ] **Step 3: Run** `pnpm vitest run src/data/content/base-pack.test.ts` (links and placeholders), then the ready check: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`, then `pnpm test:soak --silent=false`. Expected: all pass. Ledger the soak's figures.
- [ ] **Step 4: Commit** `docs: Phase 17a's classes and jobs in the wiki and design docs`.
