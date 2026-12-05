# Phase 6b: Advisors and Manpower — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The player hires and fires a chief of interior, treasury and justice from three yearly candidates
each, pays their salaries from gold and gets their bonuses to stability's target, tax and corruption; the top
bar's Manpower shows what the country could draft, set by population and stability.

**Architecture:** A new data file (`common/advisors.json`) becomes `GameRules.advisors`; `government.json`
gains manpower. Each country's state gains its hired advisors, its candidates and its manpower. A new
`src/sim/advisors.ts` rolls candidates (start date and 1 January) and sums hired advisors' effects, which
`stabilityTarget`, `provinceOutput` and `runEconomyDay` read; hire and fire are commands. A new
`src/sim/manpower.ts` sets manpower after each 1st's revolts. The UI reads it through a new advisors view,
the Government panel's Advisors section and the top bar.

**Tech Stack:** TypeScript, React, Vitest (+ jsdom, Testing Library), Zod (import `z` from `src/data/zod.ts`),
Playwright, pnpm.

**Spec:** [docs/superpowers/specs/2026-12-04-phase-6-government-design.md](../specs/2026-12-04-phase-6-government-design.md)
(the 6b goals, "Advisors (6b)", "Manpower (6b)", "UI", "Data", "Testing"). Read it before Task 1. 6a
(stability, revolts) is merged; its plan, `2026-12-04-phase-6a-stability.md`, shows the patterns this one
follows.

## Global Constraints

- **Branch:** `phase-6/advisors`, from `master`. Commit per task; never push without asking the developer.
- **Whole numbers:** every game quantity is a whole number of millionths (`Fixed`); stats are plain whole
  numbers 1-5; manpower is whole people. Ratios use the same scale (2% is `percent(2)`).
- **Every stock's ledger lines add up to its change**: salaries are a new gold line, `gold.advisors` (≤ 0).
- **No `Math.random`** in `src/sim/`; candidates roll with `nextFloat` from `src/sim/dice.ts`, countries in
  rules order, types in data order. **`src/sim/` imports nothing from render, ui, input, app or data.**
- **Rolling candidates draws dice** at the start and every 1 January, so later rolls (revolts) land on
  different numbers. A test that pins a particular dice outcome may need a new seed or setup: change the
  setup, never the rule it checks, and ledger each such change as a ruling.
- **Tuning values live in data**; tests use `src/sim/test-rules.ts` and `src/data/content/test-pack.ts`.
- **Visible text goes through localization keys** (`UI_TEXT` / `allCodeKeys`, or data keys the loader
  checks).
- **A refused command always says why**, and a refusal never changes the state.
- **The state stays plain data.** Other countries roll candidates but never hire (Phase 13).
- **A change is ready** when `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`,
  `pnpm build:e2e` and `pnpm test:e2e` all pass.

## Decisions this plan makes (for the developer to check)

- **Every country gets candidates**, not only the player's: the simulation doesn't know who the player is.
  Only the UI's commands hire.
- **A hired candidate leaves the candidate list**; a **fired advisor is gone** (not back among the
  candidates). Hiring and firing the same day is allowed.
- **Candidates have IDs** made from the roll's day, type and place (`"interior-53655-2"`), so a Hire click
  from before 1 January's refresh is refused as "No longer available" instead of hiring someone else.
- **Advisor effects are data per stat**, every type having all three kinds (0 where unused): interior
  `stabilityPerStat: 2`, treasury `taxPercentPerStat: 2`, justice `corruptionCutPercentPerStat: 4`.
- **The chief of interior counts as hired at the month's close**, like the treasury cause (not averaged by
  days like the tax level). "Heading to" shows the bonus as soon as one is hired.
- **Salary** per advisor per day = `roundDiv(salaryPerStat × stat, 30)`, paid even with gold below 0.
- **Manpower's share is a straight line**: 5% + 0.1% per point of national stability above 50 (the spec's
  "1% per 10"), clamped to 1-10%, x the population of owned provinces not in revolt, rounded down to whole
  people. It's set on the start date and on each 1st **after revolts roll**, so a province that has just
  risen doesn't count.
- **Names:** 20 given names and 20 family names (IDs in `advisors.json`, text in a new
  `localization/en/advisors.yaml`), one list for every country. A name is "{given} {family}".
- **Stars:** the stat as filled stars, one `★` per point (`ui.advisor.star`), with an accessible label
  "Skill {stat} of {max}".

## Review Focus

1. **A stale Hire:** a candidate hired by ID after 1 January has replaced the list is refused "No longer
   available" and nothing changes. (Task 2 test "a candidate replaced on 1 January can't be hired".)
2. **Salaries with no money:** with gold below 0 salaries are still paid, the line adds up, and the negative
   treasury cause applies. (Task 3 test "salaries are paid from a negative treasury".)
3. **Manpower at the edges:** stability 0 and 100 hit the 1% and 10% bounds; a country whose provinces are
   all in revolt has 0. (Task 4 tests.)
4. **Fire, then hire the same post the same day**, and the fired advisor isn't a candidate again. (Task 2
   test "firing empties the post, and the fired advisor is gone".)
5. **Readable at once:** hiring a chief of interior moves "Heading to" before the next 1st; hiring a chief of
   treasury raises the province's tax shown. (Task 5 test "hiring a chief of interior moves Heading to at
   once"; Task 3 test "a chief of treasury adds 2% per stat to the tax bonus".)

---

## File structure

| File | Responsibility |
|---|---|
| `src/sim/advisor-rules.ts` (new) | `AdvisorRules`, `AdvisorType` |
| `src/sim/advisors.ts` (new) | `Advisor`, candidate rolls, effect sums, daily salary, hire and fire checks |
| `src/sim/manpower.ts` (new) | Draftable share, a country's manpower, `withManpower` |
| `src/sim/economy-state.ts` | `CountryState` gains `advisors`, `candidates`, `manpower`; `Ledger.gold.advisors`; `StabilityRecord.causes.advisor` |
| `src/sim/game.ts` | `GameRules.advisors`; candidates and manpower in `newGame` and `advanceDay` |
| `src/sim/stability.ts`, `province-output.ts`, `economy-day.ts`, `commands.ts` | The three effects, salaries, the two commands |
| `content/base/common/advisors.json` (new), `government.json` | Advisor data; manpower |
| `src/data/content/schemas.ts`, `economy-content.ts`, `load-content.ts`, `test-pack.ts` | Loading and checking them |
| `src/ui/advisors-view.ts` (new) | The Advisors section's view |
| `src/ui/GovernmentPanel.tsx`, `economy-view.ts`, `stability-view.ts`, `App.tsx`, `text-keys.ts` | The section, Manpower, the Advisors gold line, the interior note |
| `content/base/localization/en/advisors.yaml` (new), `ui.yaml` | Advisor types and names; UI text |
| `content/base/wiki/en/advisors.md`, `manpower.md` (new), `stability.md`, `gold-and-tax.md`, `topics.json` | Wiki |
| `tests/e2e/advisors.spec.ts` (new) | Hire, see the salary, fire; manpower in the top bar |

---

### Task 1: Advisor and manpower data

**Files:**
- Create: `src/sim/advisor-rules.ts`, `content/base/common/advisors.json`,
  `content/base/localization/en/advisors.yaml`
- Modify: `src/sim/government-rules.ts`, `src/sim/game.ts` (`GameRules`), `src/sim/test-rules.ts`,
  `src/data/content/schemas.ts`, `economy-content.ts`, `load-content.ts`, `test-pack.ts`,
  `content/base/common/government.json`
- Test: `src/data/content/load-content.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // src/sim/advisor-rules.ts
  export interface AdvisorType {
    id: string
    /** Per point of stat: points to stability's target, tax bonus and corruption cut as ratios. */
    stabilityPerStat: Fixed
    taxPerStat: Fixed
    corruptionCutPerStat: Fixed
  }
  export interface AdvisorRules {
    types: readonly AdvisorType[]          // data order
    candidatesPerType: number
    /** Chance of stat 1, 2, … in percent, adding up to 100: stat = index + 1. */
    statChances: readonly number[]
    salaryPerStat: Fixed                   // gold a month per point of stat
    names: { given: readonly string[]; family: readonly string[] }  // name IDs
  }
  // GameRules.advisors: AdvisorRules
  // GovernmentRules.manpower: { base: Fixed; perPoint: Fixed; min: Fixed; max: Fixed }  (shares as ratios)
  ```
- Data:
  ```json
  // common/advisors.json
  { "types": [
      { "id": "interior", "stabilityPerStat": 2 },
      { "id": "treasury", "taxPercentPerStat": 2 },
      { "id": "justice", "corruptionCutPercentPerStat": 4 } ],
    "candidatesPerType": 3,
    "statChances": [30, 30, 20, 15, 5],
    "salaryPerStat": 1,
    "names": { "given": ["aldo", …], "family": ["venn", …] } }
  // common/government.json gains
  "manpower": { "basePercent": 5, "percentPerPoint": 0.1, "minPercent": 1, "maxPercent": 10 }
  ```
  Given names (IDs are the names in lower case): Aldo, Mira, Teodor, Isolde, Brann, Celia, Oswin, Livia,
  Matthias, Rosamund, Edric, Yara, Corvin, Helka, Anselm, Brisa, Dorian, Elsbeth, Fenrick, Ilse. Family
  names: Venn, Harrow, Castellan, Morrow, Thorne, Aldane, Brightwater, Corlis, Esterhold, Falk, Greaves,
  Holloway, Ivers, Kestrel, Lindqvist, Marrow, Norwood, Ostrand, Pell, Varga.
- Text the loader requires: `advisor.<type>.name` (Chief of interior / treasury / justice),
  `advisor.<type>.bonus` (`'Stability target +{stability}'`, `'Tax +{tax}%'`, `'Corruption -{corruption}%'`),
  `advisorName.given.<id>`, `advisorName.family.<id>`.

- [ ] **Step 1: Write the failing loader tests** in `load-content.test.ts` (the test pack gains
  `TEST_ADVISORS`, the same shape with 3 given and 3 family names, and the government's manpower):
  - `test('advisors load into the rules as millionths')`: `rules.advisors.types[1]` equals
    `{ id: 'treasury', stabilityPerStat: 0, taxPerStat: 20_000, corruptionCutPerStat: 0 }`;
    `salaryPerStat` is `1_000_000`; `statChances` is `[30, 30, 20, 15, 5]`;
    `rules.government.manpower` equals `{ base: 50_000, perPoint: 1_000, min: 10_000, max: 100_000 }`.
  - `test("advisor stat chances must add up to 100")`: `[30, 30, 20, 15, 4]` is a problem naming
    `common/advisors.json` and `statChances`.
  - `test('advisor types and names need unique IDs and English text')`: a duplicate type ID is a problem;
    a name ID without `advisorName.given.<id>` is reported missing in English; so is a type without
    `advisor.<id>.bonus`.
  - `test("manpower's bounds must hold the base")`: `minPercent: 6` (above `basePercent: 5`) is a problem
    naming `common/government.json` and `manpower`.
- [ ] **Step 2:** Run `pnpm vitest run src/data/content/load-content.test.ts`. Expected: the four fail
  (`advisors` undefined, no file).
- [ ] **Step 3: Implement.** `advisorsSchema` in `schemas.ts` (`types` ≥ 1 with unique IDs, each per-stat
  field optional and defaulting to 0, `candidatesPerType` positive whole, `statChances` whole 0-100
  adding up to 100, `salaryPerStat` amount, both name lists ≥ 1 with unique IDs); government's `manpower`
  with `min ≤ base ≤ max` and all within 0-100. `toAdvisorRules(file)` in `economy-content.ts`
  (percent fields through `percent()`, the rest through `fixed()`); `advisors.yaml` read with the other
  English files; the text checks join `needed` in `load-content.ts`. `testRules()` gains the same advisors
  (three names each) and manpower. Data and English as above.
- [ ] **Step 4: Write the base-pack test** `test('the three advisors and manpower load with the spec values')`:
  type IDs `['interior', 'treasury', 'justice']`; interior `stabilityPerStat` `fixed(2)`, treasury
  `taxPerStat` `percent(2)`, justice `corruptionCutPerStat` `percent(4)`; `candidatesPerType` 3;
  20 given and 20 family names; manpower `{ base: percent(5), perPoint: percent(0.1), min: percent(1),
  max: percent(10) }`.
- [ ] **Step 5:** Run `pnpm vitest run src/data/content`. Expected: all pass.
- [ ] **Step 6: Commit** `feat(data): advisors and manpower load from the content pack`.

### Task 2: Candidates, hiring and firing

**Files:**
- Create: `src/sim/advisors.ts`, `src/sim/advisors.test.ts`
- Modify: `src/sim/economy-state.ts`, `src/sim/game.ts`, `src/sim/commands.ts`, `src/sim/index.ts`,
  `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts`
- Test: `src/sim/advisors.test.ts`, `src/sim/commands.test.ts`

**Interfaces:**
- Consumes: `AdvisorRules` (Task 1).
- Produces:
  ```ts
  export interface Advisor { id: string; type: string; given: string; family: string; stat: number }
  // CountryState gains:
  advisors: Readonly<Record<string, Advisor>>             // hired, by type ID; absent = empty post
  candidates: Readonly<Record<string, readonly Advisor[]>> // by type ID, every type present
  // src/sim/advisors.ts
  export function rollCandidates(state: GameState, rules: GameRules): GameState
  // Command gains:
  | { type: 'hireAdvisor'; advisor: string }   // a candidate's ID
  | { type: 'fireAdvisor'; advisorType: string }
  ```
- Refusal keys (with English): `ui.advisor.unknownType` "No such advisor", `ui.advisor.postFilled`
  "Post already filled", `ui.advisor.gone` "No longer available", `ui.advisor.postEmpty` "No one to fire".
- `rollCandidates`: countries in rules order, types in data order, `candidatesPerType` each; per candidate
  three `nextFloat` draws in this order: stat (walk `statChances` as `rollHarvests` walks chances), given
  name, family name (index `Math.floor(roll × length)`). ID `${type}-${state.day}-${i}` (i from 1). It
  replaces every type's list; hired advisors stay.
- Order: `newGame` rolls candidates after the harvests; `advanceDay` on 1 January after `rollHarvests`,
  before `closeStability`.

- [ ] **Step 1: Write the failing tests** in `advisors.test.ts`:
  - `test('a new game offers 3 candidates per type to every country, with no one hired')`.
  - `test('candidates are the same for the same seed and differ for another')`.
  - `test('stats follow the chances over many seeds')`: over 2,000 seeds of `newGame(testRules(), seed)`,
    every stat is 1-5 and the share of 5s is between 3% and 7%, of 1s between 26% and 34%.
  - `test('1 January replaces the candidates but keeps the hired advisor')`: hire one, run to 1 January;
    every list is new (no old ID), and the hired one is still hired.
- In `commands.test.ts`:
  - `test('hiring takes a candidate into the empty post and off the list')`.
  - `test('hiring is refused for an unknown candidate, a filled post and a stranger')` →
    `ui.advisor.gone`, `ui.advisor.postFilled`, `ui.build.notYours`; the state is unchanged each time.
  - `test('a candidate replaced on 1 January can't be hired')` → `ui.advisor.gone`.
  - `test('firing empties the post, and the fired advisor is gone')`: fire, then hire another candidate of
    the same type the same day; the fired one is in neither `advisors` nor `candidates`. Firing an empty
    post → `ui.advisor.postEmpty`; an unknown type → `ui.advisor.unknownType`.
  - `test('hiring and firing work while paused and cost nothing')`: gold is unchanged by both.
- [ ] **Step 2:** Run `pnpm vitest run src/sim/advisors.test.ts src/sim/commands.test.ts`. Expected: FAIL
  (no module, unknown command).
- [ ] **Step 3: Implement** the state fields (`startingCountries`: `advisors: {}`, `candidates` with every
  type empty until `newGame` rolls), `rollCandidates`, the two commands in `commandRefusal` /
  `applyCommand` (a candidate is found by ID among the country's candidates; its type comes from the
  candidate), the order in `newGame` and `advanceDay`, the refusal text and `UI_TEXT` keys.
- [ ] **Step 4:** Run `pnpm test`. Expected: all pass. Tests pinning a dice outcome that moved get a new
  seed or setup per Global Constraints, each ledgered.
- [ ] **Step 5: Commit** `feat(sim): advisor candidates each year, hired and fired by command`.

### Task 3: Advisors' effects and salaries

**Files:**
- Modify: `src/sim/advisors.ts`, `src/sim/economy-state.ts` (`Ledger.gold.advisors`,
  `StabilityRecord.causes.advisor`), `src/sim/stability.ts`, `src/sim/province-output.ts`,
  `src/sim/economy-day.ts`
- Test: `src/sim/advisors.test.ts`, `src/sim/stability.test.ts`, `src/sim/province-output.test.ts`,
  `src/sim/economy-day.test.ts`, `src/sim/month.test.ts`

**Interfaces:**
- Produces:
  ```ts
  /** The sum over a country's hired advisors of each effect per stat x stat. */
  export function advisorEffects(rules: GameRules, country: CountryState):
    { stability: Fixed; tax: Fixed; corruptionCut: Fixed }
  /** Gold a day for all hired advisors: each roundDiv(salaryPerStat x stat, 30). */
  export function dailySalaries(rules: GameRules, country: CountryState): Fixed
  ```
- Where each applies: `stabilityTarget` adds `causes.advisor = advisorEffects(...).stability` to the target
  (so `projectedTarget` has it too); `provinceOutput` adds `.tax` to `taxBonus + luxuriesBonus`, and
  multiplies the corruption rate by `ONE - corruptionCut` after the buildings' cuts, before the clamp;
  `runEconomyDay` takes `dailySalaries` from gold into `month.gold.advisors` once per country per day,
  whether or not it has provinces in revolt.

- [ ] **Step 1: Write the failing tests:**
  - `test('a chief of interior adds 2 per stat to the target')` (stability.test): a stat-3 chief of interior
    gives target 56 and `causes.advisor` `fixed(6)`.
  - `test('a chief of treasury adds 2% per stat to the tax bonus')` (province-output.test): a stat-5 chief
    of treasury makes a province's tax what a +10% tax bonus building would make.
  - `test('a chief of justice cuts corruption 4% per stat')` (province-output.test): a stat-5 chief of
    justice makes the corruption rate `mul(rate, percent(80))` of what it was.
  - `test('salaries come out of gold daily as their own line')` (economy-day.test): stats 3 and 2 hired;
    after 30 days `month.gold.advisors` is `-5_000_010` (30 days of `roundDiv(3_000_000, 30) +
    roundDiv(2_000_000, 30)`), and the gold lines add up to the change.
  - `test('salaries are paid from a negative treasury')`: gold at -100 stays paying; the line adds up.
  - `test('over a year with a revolt and advisors, every month's lines add up')` (month.test): all three
    hired, one province forced into revolt mid-year; every closed month's `ledgerChange` equals each
    stock's change.
- [ ] **Step 2:** Run `pnpm vitest run src/sim`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** as in Interfaces; `emptyLedger` and `structuredLedger` gain `advisors`.
- [ ] **Step 4:** Run `pnpm test`. Expected: all pass (UI tests that list the gold lines or the stability
  causes may need the new field; fix them in this task).
- [ ] **Step 5: Commit** `feat(sim): advisors raise stability, tax and honesty, and draw salaries`.

### Task 4: Manpower

**Files:**
- Create: `src/sim/manpower.ts`, `src/sim/manpower.test.ts`
- Modify: `src/sim/economy-state.ts` (`CountryState.manpower: number`), `src/sim/game.ts`, `src/sim/index.ts`

**Interfaces:**
- Produces:
  ```ts
  /** base + (stability − stability base) x perPoint, clamped to min..max, as a ratio. */
  export function draftableShare(rules: GameRules, stability: Fixed): Fixed
  /** Whole people: the share x the population of owned provinces not in revolt, rounded down. */
  export function manpowerOf(state: GameState, rules: GameRules, country: string): number
  /** Every country's manpower set from today's stability and provinces. */
  export function withManpower(state: GameState, rules: GameRules): GameState
  ```
- Order: last in `newGame`; on every 1st after `rollRevolts`.

- [ ] **Step 1: Write the failing tests** in `manpower.test.ts`:
  - `test('the draftable share is 5% at 50 and moves 1% per 10 points')`: 50 → `percent(5)`, 60 →
    `percent(6)`, 35 → `percent(3.5)`.
  - `test('the share stays within 1% and 10%')`: 0 → `percent(1)`, 100 → `percent(10)`.
  - `test('manpower is the share of the people in provinces not in revolt')`: north at 50 owns a, b and e
    (355,000 people): 17,750; with b in revolt (255,000): 12,750.
  - `test('a country with every province in revolt has no manpower')` → 0.
  - `test('manpower follows stability on the 1st, after revolts')`: set stability so the 1st's close moves
    it, run to the 1st; manpower matches `manpowerOf` of the new state.
- [ ] **Step 2:** Run `pnpm vitest run src/sim/manpower.test.ts`. Expected: FAIL (no module).
- [ ] **Step 3: Implement** as in Interfaces.
- [ ] **Step 4:** Run `pnpm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(sim): manpower from population and stability`.

### Task 5: Views: Advisors, Manpower, the gold line, the interior note

**Files:**
- Create: `src/ui/advisors-view.ts`, `src/ui/advisors-view.test.ts`
- Modify: `src/ui/economy-view.ts`, `src/ui/stability-view.ts`, `src/ui/text-keys.ts`,
  `content/base/localization/en/ui.yaml`
- Test: `src/ui/advisors-view.test.ts`, `src/ui/economy-view.test.ts`, `src/ui/stability-view.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface AdvisorRowView {
    id: string; name: string; stars: string; starsLabel: string; bonus: string; salary: string
  }
  export interface AdvisorPostView {
    type: string; title: string
    hired: AdvisorRowView | null       // with Fire
    candidates: readonly AdvisorRowView[]  // with Hire; shown only while the post is empty
  }
  export function advisorsView(game: GameState, rules: GameRules, country: string, text: Text):
    AdvisorPostView[]
  ```
- New `UI_TEXT` keys and English: `ui.government.advisors` "Advisors", `ui.advisor.name` "{given} {family}",
  `ui.advisor.star` "★", `ui.advisor.starsLabel` "Skill {stat} of {max}", `ui.advisor.salary`
  "{value} gold a month", `ui.advisor.empty` "— empty —", `ui.advisor.hire` "Hire", `ui.advisor.fire`
  "Fire", `ui.econ.advisors` "Advisors ({count})", `ui.stability.advisor` "Chief of interior {change}",
  `ui.manpower.title` "Manpower", `ui.manpower.share` "{share}% of {people} people can be drafted",
  `ui.manpower.base` "Base {share}%", `ui.manpower.stability` "Stability {change}%",
  `ui.manpower.revolt` "Provinces in revolt don't count.", `ui.manpower.later` "Recruiting arrives in
  Phase 9.", `ui.topBar.manpower` "{name} {value}".
- Manpower's top-bar stat: not greyed, value from `CountryState.manpower`, breakdown with no rows, notes
  (share, base, stability, revolt, later) and article `manpower`.

- [ ] **Step 1: Write the failing tests:**
  - `test('each post lists its candidates until one is hired')` (advisors-view.test): three posts in data
    order with titles "Chief of interior/treasury/justice"; empty posts have 3 candidate rows; a stat-3
    candidate reads stars "★★★", label "Skill 3 of 5", salary "3 gold a month"; treasury's bonus
    "Tax +6%"; justice's "Corruption -12%"; interior's "Stability target +6".
  - `test('a hired advisor shows instead of the candidates')`: `hired` set, `candidates` empty.
  - `test('the gold tooltip has an Advisors line that adds up')` (economy-view.test): after a month with
    two advisors, the row "Advisors (2)" is present and the rows add up to the title's change.
  - `test('manpower shows in the top bar with why')` (economy-view.test): text "Manpower 17,750" (test
    rules), not greyed, notes include "5% of 355,000 people can be drafted".
  - `test('hiring a chief of interior moves Heading to at once')` (stability-view.test): from a new game,
    hire a stat-3 chief of interior; notes contain "Heading to 56" and "Chief of interior +6".
- [ ] **Step 2:** Run `pnpm vitest run src/ui`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** `advisorsView`; the manpower stat and gold line in `topBarView`; the interior
  note in `stabilityView` (only when `causes.advisor` isn't 0, after the luxuries note). English in
  `ui.yaml`.
- [ ] **Step 4:** Run `pnpm test`. Expected: all pass, including the test that English has every code key.
- [ ] **Step 5: Commit** `feat(ui): advisor posts, manpower and the salary line, as views`.

### Task 6: The Government panel's Advisors section

**Files:**
- Modify: `src/ui/GovernmentPanel.tsx`, `src/ui/App.tsx`, `src/ui/global.css`
- Test: `src/ui/GovernmentPanel.test.tsx`

**Interfaces:**
- Consumes: `advisorsView` (Task 5). `GovernmentPanel` gains the prop `advisors: readonly AdvisorPostView[]`;
  Hire sends `{ type: 'hireAdvisor', advisor: row.id }`, Fire `{ type: 'fireAdvisor', advisorType: post.type }`
  through the existing `onCommand`.
- Test IDs: `advisor-post-<type>`, `hire-<candidate id>`, `fire-<type>`.

- [ ] **Step 1: Write the failing tests** in `GovernmentPanel.test.tsx`:
  - `test('Hire sends the hire command for that candidate')`.
  - `test('Fire sends the fire command for that post')`.
  - `test('an empty post says so and lists its candidates')`: "— empty —" and three Hire buttons.
- [ ] **Step 2:** Run `pnpm vitest run src/ui/GovernmentPanel.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** the section between the tax level and the revolts, as the spec's UI sketch
  lays it out: each post's title; the advisor's name, stars (with `aria-label`), bonus, salary and Fire, or
  "— empty —" and each candidate's row with Hire. Wire `advisorsView` in `App.tsx`.
- [ ] **Step 4:** Run `pnpm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(ui): hire and fire advisors from the Government panel`.

### Task 7: Wiki, docs and the end-to-end test

**Files:**
- Create: `content/base/wiki/en/advisors.md`, `content/base/wiki/en/manpower.md`,
  `tests/e2e/advisors.spec.ts`
- Modify: `content/base/wiki/topics.json` (both under `government`), `content/base/wiki/en/stability.md`
  (the chief of interior as a cause), `gold-and-tax.md` (salaries, the chief of treasury, the chief of
  justice), `content/base/localization/en/wiki.yaml` if articles need titles there,
  `src/data/content/base-pack.test.ts` (article order), `docs/design/06-government.md` (advisors and
  manpower as built, not Proposed), `docs/design/04-resources-economy.md` (manpower),
  `docs/design/17-ui-controls.md` (Manpower in the top bar, the Advisors section), `docs/design/roadmap.md`
  (Phase 6 built)

- [ ] **Step 1: Write the failing e2e test** `tests/e2e/advisors.spec.ts`:
  - `test('hiring a chief of treasury pays a salary, and firing empties the post')`: press G; click the
    first `hire-…` button under `advisor-post-treasury`; the post shows a Fire button; close the panel;
    run x5 until the date leaves 1 January, pause; hover `stat-gold`; the tooltip contains "Advisors (1)".
    Open G, click `fire-treasury`; the post shows "— empty —".
  - `test('manpower shows in the top bar')`: `stat-manpower` matches `/^Manpower [\d,]+$/` and isn't
    greyed.
- [ ] **Step 2:** Run `pnpm build:e2e && pnpm exec playwright test tests/e2e/advisors.spec.ts`. Expected:
  PASS if Tasks 5-6 are right; if it fails, the failure names what the UI lacks (fix it, then rerun).
  It's an end-to-end check of the finished tasks, not a new feature.
- [ ] **Step 3: Write the articles** (Advisors: the three posts, candidates each 1 January, stars, salary,
  hire and fire, links to Stability and Gold and tax; Manpower: the share, stability, revolts, Phase 9) and
  the docs changes. Update the base-pack article-order test.
- [ ] **Step 4:** Run the full set: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test &&
  pnpm build && pnpm build:e2e && pnpm test:e2e`. Expected: all pass.
- [ ] **Step 5: Commit** `docs: advisors and manpower in the wiki and design docs` (and the e2e test).
