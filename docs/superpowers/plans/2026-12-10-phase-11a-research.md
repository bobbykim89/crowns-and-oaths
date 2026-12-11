# Phase 11a: Research Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The player earns research each day from the Royal palace and universities and spends it on projects in
four categories; finished Production and Government projects make buildings more efficient, speed shipyards and
unlock naming a daughter as heir. On the PR branch `phase-11/research`.

**Architecture:** A top-level `GameState.research` slice holds each country's finished projects, active project
per category, progress, pool, boost switch and the cached stat totals. `src/sim/research-rules.ts` holds the
types and the **stat registry** (approach A); `research.ts` the points, `researchBonus`, `hasUnlock`, building
efficiency and the picks; `research-day.ts` the daily step (points, boost gold, the split, finishing, the next
level). Every formula that research changes asks `researchBonus` once: province output and local stability
through one helper, `effectsIn`, that applies a building's efficiency; the shipyard through `shipDays`. The UI
gains the Research panel (R), research per day in the top bar, research lines in tooltips and two notices.

**Tech Stack:** TypeScript, React, Zod (from `src/data/zod.ts`), Vitest, Playwright; pnpm.

**Spec:** `docs/superpowers/specs/2026-12-10-phase-11-research-design.md` (11a: Goals 11a, Rules → Research
points, Projects and the tree, The gold boost, Stats and effects, the Production and Government tables, The
university, UI, Data, Testing). Read it with this plan; where they differ, the spec wins unless a decision below
says otherwise.

## Global Constraints

- `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`; rules take
  their data as arguments; no `Math.random` (this plan rolls no dice).
- Every number is a tuning value in `content/base/` (`common/research.json`, `common/buildings.json`,
  `scenarios/149/research.json`), never in code. Amounts are `Fixed` (millionths).
- Every player action is a command in the `Command` union, applies at once (even while paused), and a refused
  one returns `{ reason, params }` with a localization key and string params.
- Every string the player reads is a localization key in `content/base/localization/en/` (research text in a new
  `research.yaml`, UI text in `ui.yaml`) named in `src/ui/text-keys.ts`.
- Zod: `import { z } from '../zod'` (never from `zod`).
- TDD: each step's test is written and seen to fail before the code.
- **Values, from the spec:**
  - Royal palace **2** research a day; university **5**, each further one **80%** of the one before;
  - Engineer **+15%**, Pious **−15%** (already in `traits.json`); none in a regency;
  - level I **6,000**, each next level **+50%** (6,000 / 9,000 / 13,500 / 20,250 / 30,375);
  - boost **+50%**, **0.1 gold** per extra research point, off when gold is at or below zero;
  - university: any province, one per province, **150 gold, 75 goods, 365 days, 0.5 gold a month**;
  - caps: workshop efficiency **+50%**, artisan guild efficiency **+100%**.
- **The 11a tree** (spec tables): Production: Crop Rotation I-III (farm +10% each), Irrigation Works (single,
  13,500, irrigation +25%, needs Crop Rotation III), Deep Mining I-III (mine +10%), Workshop Methods I-V
  (workshop +10%), Master Artisans I-V (artisan guild +20%, each level needs Workshop Methods of its level),
  Fishing Fleets I-III (fishing port +10%), Shipwright Guilds I-III (shipyard speed +10%). Government:
  Bureaucracy I-III (tax office +10%), Royal Administration (single, 13,500, royal palace +20%, needs
  Bureaucracy III), Academies I-III (university +10%), Policing I-III (patrol office +10%), Revision of
  Succession Law (single, 9,000, unlock `heir.daughter`). Totals: Production **285,750**, Government **108,000**.
- Copy (my wording unless the spec gives it): notice "{project} finished" / "{effects}. Next: {next}." or
  "{effects}. {category} has no project now."; boost-off notice "Research boost stopped" / "The treasury is
  empty, so the gold boost has switched off."; the greyed tabs "Arrives in Phase 11b"; the refusal "Needs the
  Revision of Succession Law" stays as it is.

## Decisions this plan makes (for the developer to check)

1. **Which buildings take efficiency** is derived, not listed by id: `building.<id>.efficiency` is a known stat
   when that building has at least one number and every number it has is a hooked kind (`EFFICIENCY_EFFECTS`:
   tax, corruption cut, food %, food a day, minerals %, minerals a day, luxuries, local stability, the workshop's
   goods and equipment, research a day). In the base game that is exactly the spec's ten (farm, irrigation,
   mine, workshop, artisan guild, fishing port, tax office, royal palace, patrol office, university); the
   fortress joins when 11b hooks its defense. A mod's new building gets it for free.
2. **The palace is any capital-only building** with research a day: it counts in full; every other building
   with research a day takes the 80% falloff. No building id in code.
3. **University order** for the falloff and the tooltip is map order (province order in `rules.provinces`, then
   the building list), not "when each was finished": buildings carry no finish date, and the total doesn't
   depend on the order.
4. **Shipwright Guilds** apply when a ship is ordered: the order's days are `ceil(days ÷ (1 + speed))`, kept on
   the order as `ShipOrder.days` (its refund share uses them). Orders already in the queue don't speed up when a
   level finishes. Refits are unchanged.
5. **research.json** keeps `lines` (levels expanded to `<line>_<n>`) and `projects` (singles) apart, and has no
   `categories` list: the four categories are the code's `RESEARCH_CATEGORIES` (they are the panel's tabs).
6. **The split** gives each active project `floor(total ÷ n)` millionths; the remainder and every share beyond a
   project's need go to the pool. A pick puts the pool into the project at once, up to its remaining cost; a
   project at its cost finishes in that day's step.
7. **Only the player researches** (`state.player`); other countries keep their starting finished projects.
8. **The research notice has no panel link** (pop-ups have a province link only); the family refusal stays text.

## Review Focus

1. **A university in a province in revolt or occupied** gives no research, like every building there.
2. **A province that changes owner** uses its new owner's research for its buildings' efficiency, and its
   university moves to the new owner's research.
3. **The boost with an empty treasury** never takes gold at or below zero: it switches off with a notice.
4. **A pick whose pool covers the whole cost** finishes the project in the day's step, once, with the day's
   share going to the pool, and the next level then active.
5. **A faction-only project** is refused to other countries as unknown and isn't in their panel.

---

### Task 1: Research rules, the stat registry and the content

**Files:**
- Create: `src/sim/research-rules.ts`, `src/data/content/research-content.ts`,
  `content/base/common/research.json`, `content/base/scenarios/149/research.json`,
  `content/base/localization/en/research.yaml`
- Modify: `src/sim/game.ts` (`GameRules.research`, `GameRules.start.research`), `src/data/content/load-content.ts`,
  `src/data/content/test-pack.ts`, `src/sim/test-rules.ts` (`TEST_RESEARCH_RULES`), `src/sim/index.ts`
- Test: `src/data/content/research-content.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces (`research-rules.ts`):
  - `RESEARCH_CATEGORIES = ['production', 'military', 'government', 'commerce'] as const`;
    `type ResearchCategory`.
  - `type StatKind = 'percent' | 'add'`; `RESEARCH_STATS: Readonly<Record<string, StatKind>>` (11a:
    `'shipyard.speed': 'percent'`); `RESEARCH_UNLOCKS = ['heir.daughter'] as const`; `type ResearchUnlock`.
  - `EFFICIENCY_EFFECTS` (the hooked `BuildingEffects` kinds of Decision 1); `efficiencyStat(building: string):
    string` → `building.<id>.efficiency`; `takesEfficiency(building: BuildingRules): boolean`;
    `statKind(stat: string, buildings: readonly BuildingRules[]): StatKind | null`.
  - `type ResearchEffect = { kind: 'stat'; stat: string; amount: Fixed } | { kind: 'unlock'; unlock: ResearchUnlock }`
    (a percent amount as a ratio, +10% is 100_000).
  - `interface ResearchProject { id; category: ResearchCategory; line: string | null; level: number; cost: Fixed;
    effects: readonly ResearchEffect[]; requires: readonly string[]; countries: readonly string[] | null }`
    (a single has `line: null, level: 1`).
  - `interface ResearchRules { projects: readonly ResearchProject[]; caps: Readonly<Record<string, Fixed>>;
    boost: Fixed; goldPerBoostedPoint: Fixed; furtherUniversity: Fixed }`.
- Produces (`research-content.ts`): `RESEARCH_FILES = { research: 'common/research.json', start:
  'scenarios/149/research.json' }`; `researchSchema`, `researchStartSchema`; `toResearchRules(file):
  ResearchRules`; `checkResearch(file, start, known: { countries: Set<string>; buildings: readonly
  BuildingRules[] }, report)`; `researchTextKeys(file): string[]`.
- `GameRules.research: ResearchRules`; `GameRules.start.research: Readonly<Record<string, readonly string[]>>`.

- [ ] **Step 1: Write the failing content tests** in `research-content.test.ts`, each loading the test pack with
  one edit to `common/research.json` or `scenarios/149/research.json` and expecting the problem text:
  - `a line's levels cost 6,000 and 50% more each`: a 5-level line expands to ids `x_1`…`x_5` with costs
    `fixed(6000), fixed(9000), fixed(13500), fixed(20250), fixed(30375)`; `x_2.requires` contains `x_1`.
  - `a line paired with another needs its same level`: `master_artisans_3.requires` contains
    `workshop_methods_3` and `master_artisans_2`.
  - `an unknown stat is reported`: `building.farmm.efficiency` → `common/research.json` …
    `unknown stat "building.farmm.efficiency"`.
  - `a building whose numbers aren't all hooked takes no efficiency`: `building.merchant_guild.efficiency` and
    `building.shipyard.efficiency` are unknown stats.
  - `a stat given the other kind is reported`: `{ "stat": "shipyard.speed", "add": 5 }` →
    `shipyard.speed takes percent`.
  - `a missing requirement, a cycle and an unknown country are reported`: `requires: ["nope"]` → `unknown project
    "nope"`; two singles requiring each other → `requirements loop: a → b → a`; `countries: ["atlantis"]` →
    `unknown country "atlantis"`.
  - `a cap on an unknown stat is reported`.
  - `a start project is known and has its requirements`: start `{ "north": ["crop_rotation_2"] }` → `north starts
    with crop_rotation_2 but not crop_rotation_1`.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/research-content.test.ts` — Expected: FAIL (no module).
- [ ] **Step 3: Implement** the types and registry in `research-rules.ts`, the schemas, conversion, checks and
  text keys in `research-content.ts`, the loader wiring (read both files; check after buildings and countries;
  `research: toResearchRules(...)`, `start.research`), and `TEST_RESEARCH_RULES` in `test-rules.ts` with a small
  tree: line `crop_rotation` (production, 3, farm +10%), line `deep_mining` (production, 1, mine +10%), line
  `bureaucracy` (government, 3, tax office +10%), single `revision_of_succession_law` (government, 9,000, unlock),
  single `irrigation_works` (production, 13,500, irrigation +25%, needs `crop_rotation_3`), single `secret_rig`
  (production, 6,000, `countries: ['south']`, shipyard speed +10%); boost 50%, 0.1 gold, further 80%; caps none.
  - `research.json` shape: `{ "points": { "boostPercent", "goldPerBoostedPoint", "furtherUniversityPercent" },
    "levels": { "firstCost", "costGrowthPercent" }, "caps": { stat: percent }, "lines": [{ "id", "category",
    "levels", "effects", "requires"?, "sameLevelOf"? }], "projects": [{ "id", "category", "cost", "effects",
    "requires"?, "countries"? }] }`; an effect is `{ "stat", "percent" }`, `{ "stat", "add" }` or `{ "unlock" }`.
  - Text keys required: `research.<line or single>.name`, `research.category.<category>`.
- [ ] **Step 4: Write the base content**: `common/research.json` with the 11a tree of the Global Constraints and
  caps `{ "building.workshop.efficiency": 50, "building.artisan_guild.efficiency": 100 }`;
  `scenarios/149/research.json` `{ "finished": { "seirone": ["revision_of_succession_law"], "mercia":
  ["revision_of_succession_law"] } }`; `research.yaml` with every name (Crop Rotation, Irrigation Works, Deep
  Mining, Workshop Methods, Master Artisans, Fishing Fleets, Shipwright Guilds, Bureaucracy, Royal Administration,
  Academies, Policing, Revision of Succession Law) and the four category names.
- [ ] **Step 5: Add base-pack tests**: `the research tree costs 285,750 in Production and 108,000 in Government`
  (sums of `cost` by category, `toNumber`); `Seirone and Mercia start with the Revision of Succession Law and
  Aidmir doesn't` (`rules.start.research`).
- [ ] **Step 6: Run** `pnpm vitest run src/data/content` — Expected: PASS.
- [ ] **Step 7: Commit** `feat(research): the research tree, its stats and its content`.

### Task 2: Research state, daily points and the university

**Files:**
- Create: `src/sim/research.ts`
- Modify: `src/sim/game.ts` (`GameState.research`, `newGame`), `src/sim/dynasty-rules.ts`, `src/sim/dynasty.ts`,
  `src/data/content/dynasty-content.ts`, `src/sim/economy-rules.ts` (`BuildingEffects.researchPerDay`),
  `src/data/content/schemas.ts`, `src/data/content/economy-content.ts`, `content/base/common/buildings.json`,
  `content/base/localization/en/map.yaml`, `src/sim/test-rules.ts`, `src/data/content/test-pack.ts`
- Test: `src/sim/research.test.ts`, `src/sim/dynasty.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: Task 1's `ResearchRules`, `RESEARCH_CATEGORIES`.
- Produces (`research.ts`):
  - `interface CountryResearch { finished: readonly string[]; active: Readonly<Partial<Record<ResearchCategory,
    string>>>; progress: Readonly<Record<string, Fixed>>; pool: Fixed; boost: boolean; bonuses:
    Readonly<Record<string, Fixed>>; unlocks: readonly string[] }`; `type ResearchState =
    Readonly<Record<string, CountryResearch>>`; `startingResearch(rules: GameRules): ResearchState` (every
    country; finished from `rules.start.research`; bonuses and unlocks from them).
  - `bonusesOf(rules, finished): { bonuses; unlocks }` (sums per stat, uncapped).
  - `fallingTotal(amounts: readonly Fixed[], further: Fixed): Fixed` (amount n × further^n).
  - `researchPoints(state, rules, country): { palace: Fixed; universities: readonly { province: string; amount:
    Fixed }[]; trait: Fixed; boost: Fixed; total: Fixed }` (`total` includes the boost when on; `boost` is the
    extra points it adds).
  - `rulerEffects(...).research: Fixed`; `Trait.research: Fixed`; `LATER_TRAIT_EFFECTS`, `LaterTraitEffect`
    and `Trait.later` removed.
  - `BuildingEffects.researchPerDay: Fixed` (JSON `researchPerDay`).

- [ ] **Step 1: Write the failing tests** in `research.test.ts` (test rules; north's capital `a` has the palace):
  - `the palace gives 2 research a day`: `researchPoints(newGame(rules, 1, 'north'), rules, 'north').total` is
    `fixed(2)`.
  - `each further university gives 80% of the one before`: universities in `b` and `e` → universities `[5, 4]`,
    total `fixed(11)`; `fallingTotal` of five `fixed(5)` is `fixed(16.808)`, of ten is within 10 millionths of
    `fixed(22.315_645)`.
  - `a university in revolt or occupied gives nothing` (Review Focus 1): `setRevolt(b)` → universities `[e: 5]`.
  - `a conquered province's university counts for its new owner` (Review Focus 2): `b` owned by `south` → north
    gets `[e: 5]`, south's universities `[b: 5]`.
  - `the ruler's research trait applies to the total, and none in a regency`: ruler trait `pious` (−15%) →
    total `fixed(1.7)`; a ruler under adult age → `fixed(2)`.
  - `the boost adds 50%`: boost on → total `fixed(3)`, boost `fixed(1)`.
  - `every country starts with its finished projects`: `startingResearch` gives north `finished: []`, `pool: 0`,
    `boost: false`; with `start.research = { north: ['crop_rotation_1'] }`, north's `bonuses` are
    `{ 'building.farm.efficiency': percent(10) }`.
- [ ] **Step 2: Write the failing trait test** in `dynasty.test.ts`: `rulerEffects gives the trait's research`
  (pious → `percent(-15)`); and a base-pack test `the university costs 150 gold, 75 goods, 365 days and 0.5 gold a
  month and gives 5 research a day; the palace gives 2`.
- [ ] **Step 3: Run** `pnpm vitest run src/sim/research.test.ts src/sim/dynasty.test.ts` — Expected: FAIL.
- [ ] **Step 4: Implement** `researchPerDay` through the building schema, conversion, `NO_EFFECTS` and the test
  `NONE`; the university in `buildings.json` (`effects: { researchPerDay: 5 }`, cost 150/75/365, upkeep 0.5) and
  `researchPerDay: 2` on the palace, with `building.university.{name, effect, where}` in `map.yaml` and the
  palace's effect text naming its research; `university` in `TEST_BUILDINGS`; `Trait.research` and
  `rulerEffects().research` (the later-effect machinery removed); `GameState.research` with `startingResearch`
  in `newGame`; `researchPoints` per Decisions 2 and 3, counting only the country's own provinces that aren't
  `outsideEconomy` and buildings that `buildingWorks`. Efficiency is not applied yet (Task 4).
- [ ] **Step 5: Run** `pnpm test` — Expected: PASS (fix every fixture that builds a `GameState` or `Trait` literal).
- [ ] **Step 6: Commit** `feat(research): research points from the palace, universities and the ruler`.

### Task 3: Picking projects, the daily split, the pool and the boost

**Files:**
- Create: `src/sim/research-day.ts`, `src/sim/research-commands.ts`
- Modify: `src/sim/game.ts` (`advanceDay`), `src/sim/commands.ts`, `src/sim/economy-state.ts`
  (`Ledger.gold.research`), `src/sim/succession.ts` (`Notice`), `src/sim/index.ts`
- Test: `src/sim/research-day.test.ts`, `src/sim/research-commands.test.ts`

**Interfaces:**
- Consumes: Task 2's `CountryResearch`, `researchPoints`, `bonusesOf`.
- Produces:
  - `projectState(state, rules, country, id): 'done' | 'active' | 'open' | 'locked' | 'hidden'` (hidden: another
    faction's project or unknown).
  - `type ResearchCommand = { type: 'pickResearch'; project: string } | { type: 'stopResearch'; category:
    ResearchCategory } | { type: 'setResearchBoost'; on: boolean }`; `isResearchCommand`,
    `researchCommandRefusal`, `applyResearchCommand`.
  - Refusals: `ui.research.unknown` (unknown or hidden), `ui.research.done`, `ui.research.locked` (`{ needs: id }`,
    the first unfinished requirement), `ui.research.alreadyActive`, `ui.research.noneActive`, `ui.research.noGold`
    (turning the boost on at gold ≤ 0).
  - `researchDay(state, rules): GameState`, run last among the day's steps in `advanceDay` (after `navyDay`).
  - Notices: `{ notice: 'researchFinished'; country; project; next: string | null }`, `{ notice:
    'researchBoostOff'; country }`.
  - `Ledger.gold.research: Fixed` (≤ 0).

- [ ] **Step 1: Write the failing command tests** in `research-commands.test.ts` (player north):
  - `picking an open project makes it its category's active one`; `picking another in the same category sets the
    first aside with its progress kept` (progress `fixed(500)` on `crop_rotation_1`, pick `deep_mining_1`, pick
    back: progress still `fixed(500)`).
  - `a pick takes the pool, up to the project's remaining cost`: pool `fixed(1000)` → progress `fixed(1000)`, pool
    0; pool `fixed(7000)` → progress `fixed(6000)`, pool `fixed(1000)`.
  - `a locked project is refused with what it needs`: `crop_rotation_2` → `ui.research.locked`, `{ needs:
    'crop_rotation_1' }`; `irrigation_works` → `{ needs: 'crop_rotation_3' }` (its first unfinished requirement).
  - `another faction's project is refused as unknown` (Review Focus 5): north picks `secret_rig` →
    `ui.research.unknown`; south may.
  - `a finished project, an active one, stopping nothing and boosting at no gold are refused` with their keys.
- [ ] **Step 2: Write the failing day tests** in `research-day.test.ts`:
  - `the day's research goes to the active project`: palace only, `crop_rotation_1` active → after 1 day
    progress `fixed(2)`.
  - `research is split evenly across the active projects`: two active → `fixed(1)` each; three active → each
    `666_666`, pool `2`.
  - `with no active project the research goes to the pool`: pool `fixed(2)` a day.
  - `a project at its cost finishes, gives its effects, and the next level becomes active` (Review Focus 4): pool
    `fixed(7000)`, pick `crop_rotation_1`, run 1 day → `finished` contains it, `bonuses['building.farm.efficiency']`
    `percent(10)`, `active.production` is `crop_rotation_2` with progress 0, pool `fixed(1002)`, one
    `researchFinished` notice with `next: 'crop_rotation_2'`.
  - `with no open next level the category goes idle`: finishing `crop_rotation_3` → `active.production`
    undefined, notice `next: null`.
  - `the boost costs 0.1 gold per extra point`: boost on → gold falls `fixed(0.1)` a day; `month.gold.research`
    is `fixed(-0.1)` after a day; the month's lines still add up to the stock change.
  - `the boost switches off when the treasury is empty` (Review Focus 3): gold `0` → no gold taken, `boost`
    false, one `researchBoostOff` notice; gold `fixed(-5)` the same.
  - `only the player researches`: south's progress unchanged after 30 days with a project set for it by hand.
- [ ] **Step 3: Run** `pnpm vitest run src/sim/research-day.test.ts src/sim/research-commands.test.ts` —
  Expected: FAIL.
- [ ] **Step 4: Implement** per the spec's Projects and The gold boost and Decision 6: points first (paying the
  boost only when gold > 0, else switching it off with the notice and earning without it), then the split over
  active projects in `RESEARCH_CATEGORIES` order, then finishing (recompute `bonuses`/`unlocks` with
  `bonusesOf`, notify, set the next level of the same line if `projectState` is `open`). Commands dispatch
  through `commands.ts` like the navy's.
- [ ] **Step 5: Run** `pnpm test` — Expected: PASS.
- [ ] **Step 6: Commit** `feat(research): pick projects, split the day's research, pool it and boost it with gold`.

### Task 4: Stats in the formulas: efficiency, the shipyard and the daughter

**Files:**
- Modify: `src/sim/research.ts`, `src/sim/province-output.ts`, `src/sim/stability.ts` (`localCauses`),
  `src/sim/navy.ts` / `src/sim/navy-commands.ts` (`ShipOrder.days`, `placeOrder`, `cancelOrder`),
  `src/sim/commands.ts` (`nameHeir`), `src/sim/dynasty.ts`, `src/sim/dynasty-rules.ts`,
  `src/data/content/dynasty-schemas.ts`, `src/data/content/dynasty-content.ts`,
  `content/base/scenarios/149/dynasties.json`, `src/sim/test-rules.ts`
- Test: `src/sim/research.test.ts`, `src/sim/province-output.test.ts`, `src/sim/stability.test.ts`,
  `src/sim/navy-commands.test.ts`, `src/sim/commands.test.ts`

**Interfaces:**
- Consumes: Task 2's `CountryResearch.bonuses`, `unlocks`.
- Produces (`research.ts`):
  - `researchBonus(state, rules, country: string | null, stat: string): Fixed` (0 for null; the sum clamped to
    `rules.research.caps[stat]` when given).
  - `hasUnlock(state, country: string, unlock: ResearchUnlock): boolean`.
  - `withEfficiency(effects: BuildingEffects, efficiency: Fixed): BuildingEffects` (scales every
    `EFFICIENCY_EFFECTS` number, the workshop's goods and equipment but not its minerals; a corruption cut at most
    `ONE`).
  - `effectsIn(state, rules, building: BuildingRules, province: ProvinceRules): BuildingEffects` (the terrain
    overlay, then the owner's efficiency for that building).
  - `shipDays(state, rules, country: string, type: ShipType): number` (`ceil(days ÷ (1 + shipyard.speed))`).
- `Dynasty.successionLaw`, `StartDynasty.successionLaw` and the `dynasties.json` field are removed.

- [ ] **Step 1: Write the failing tests**:
  - `research.test.ts`: `efficiency multiplies a building's numbers`: farm food `percent(50)` at `percent(30)` →
    `percent(65)`; fishing port food a day `fixed(5)` → `fixed(6.5)`; workshop goods `fixed(5)` → `fixed(6.5)`,
    minerals stay `fixed(5)`; patrol office `fixed(20)` → `fixed(26)`; palace corruption cut `percent(50)` at
    `percent(20)` → `percent(60)`, at `percent(150)` → `ONE`. `a cap clamps a stat's total`: bonuses workshop
    `percent(70)` with cap `percent(50)` → `researchBonus` `percent(50)`. `shipDays` of a 90-day caravel at +10% is
    82.
  - `province-output.test.ts`: `a finished Crop Rotation raises a farm's food`: a farm in `b` and north's bonuses
    `{ building.farm.efficiency: percent(10) }` → `farmingParts.buildings` is 110% of the same province's without
    research; `a province takes its owner's research` (Review Focus 2): `b` owned by south → no change.
  - `stability.test.ts`: `Policing raises a patrol office's local stability`: +10% → `causes.buildings`
    `fixed(22)`.
  - `research.test.ts` (Task 2's points): `Academies raise each university before the falloff` (+10% →
    universities `[5.5, 4.4]`); `Royal Administration raises the palace` (+20% → palace `fixed(2.4)`).
  - `navy-commands.test.ts`: `Shipwright Guilds shorten a new order`: +10% → the order's `daysLeft` and `days`
    82; `a cancelled order refunds by its own days`.
  - `commands.test.ts`: `naming a daughter over a son needs the unlock`: north without it → `ui.family.needLaw`;
    with `unlocks: ['heir.daughter']` → allowed.
- [ ] **Step 2: Run** those files — Expected: FAIL.
- [ ] **Step 3: Implement**: `effectsIn` replaces the `{ ...building.effects, ...building.inTerrain[...] }` overlay
  in `provinceOutput`, `localCauses` and `researchPoints`; `shipDays` in `placeOrder` and the build menu's days;
  `heir.daughter` replaces `successionLaw` (Seirone and Mercia get it from `scenarios/149/research.json`).
- [ ] **Step 4: Run** `pnpm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(research): finished projects make buildings more efficient, shipyards faster and daughters heirs`.

### Task 5: The base game holds: ledgers, seeds, the pace and the ceiling

**Files:**
- Modify: `src/data/content/base-pack.test.ts`
- Test: the same

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: Write the tests**:
  - `ledgers add up with research and the boost`: Seirone as player, universities in three of its provinces, the
    boost on, a project picked in Production and Government whenever one is idle, two years: every country's
    month lines add up to its stock changes (as the existing ledger tests do).
  - `two runs with research from one seed end the same`.
  - `a year with every 11a project finished stays under the time limit` (the existing per-year limit).
  - `the first decade finishes a handful of level-I projects`: Seirone's `researchPoints` with no university,
    one and two (the spec's pace: a university from day 365, a second from day 730), summed over ten years,
    is between `fixed(18_000)` and `fixed(42_000)` (3 to 7 level-I projects).
  - `a big kingdom's research stays under 40 a day`: Aidmir with a university in every province, Academies III
    and Royal Administration finished → `researchPoints` total between `fixed(25)` and `fixed(40)`.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/base-pack.test.ts` — Expected: PASS; a failure is a
  finding to fix in the rules or the data, not in the test's bounds.
- [ ] **Step 3: Commit** `test(research): ledgers add up, seeds repeat and the pace holds`.

### Task 6: The Research panel, the top bar, tooltips and notices

**Files:**
- Create: `src/ui/research-view.ts`, `src/ui/ResearchPanel.tsx`, `src/ui/ResearchPanel.test.tsx`,
  `src/ui/research-view.test.ts`
- Modify: `src/ui/App.tsx`, `src/ui/TopBar.tsx`, `src/ui/economy-view.ts` (`StatView.id`, `warning?`, the
  Research ledger row, province tooltips), `src/ui/stability-view.ts`, `src/ui/navy-view.ts`,
  `src/ui/event-view.ts`, `src/ui/family-view.ts`, `src/ui/text-keys.ts`, `src/ui/e2e-hook.ts`,
  `content/base/localization/en/ui.yaml`, `content/base/localization/en/research.yaml`, the CSS that styles
  the top bar
- Test: the new test files, `src/ui/economy-view.test.ts`, `src/ui/stability-view.test.ts`,
  `src/ui/event-view.test.ts`, `src/ui/family-view.test.ts`, `src/ui/TopBar.test.tsx`, `src/ui/App.test.tsx`

**Interfaces:**
- Consumes: Tasks 2-4.
- Produces (`research-view.ts`):
  - `researchProjectName(text, rules, id): string` ("Crop Rotation II" from `ui.research.level` `{name}
    {level}` and `ui.research.numeral.<1-5>`).
  - `researchNotes(game, rules, country, stats: readonly string[], text): string[]`: one line per line of
    projects (a single is its own), named for its highest finished level, with that line's total ("Crop Rotation
    II +20% farm efficiency", `research.stat.efficiency` `{amount} {building} efficiency`,
    `research.stat.shipyardSpeed` `{amount} shipyard speed`); a last line `ui.research.capped` "capped at
    {cap}" when the cap cut the total.
  - `researchStat(game, rules, player, text): StatView` (`id: 'research'`, "Research 27.7 a day", breakdown:
    palace, each university, the trait, the boost; `warning: true` when no project is active).
  - `researchPanelView(game, rules, player, text): ResearchPanelView` with `perDay` (text and breakdown), `pool`,
    `boost: { on; text: '+13.9 a day for 1.4 gold a day'; command; refusal }`, and `tabs`, one per category:
    `{ category; title; greyed: string | null; active: { name; progress; percent; days; stop: Command } | null;
    lines: { name; cells: { project; label; state; percent: number | null; tooltip: string[]; command: Command |
    null }[] }[] }`; days = remaining ÷ the project's share at today's split, "—" with no share; Military and
    Commerce greyed "Arrives in Phase 11b".
  - E2E hook: `researchPool(amount: number)` sets the player's pool; `building(province, building)` adds a
    finished building.

- [ ] **Step 1: Write the failing view tests** (`research-view.test.ts`, base game, Seirone):
  - the panel's Production tab lists its seven lines in data order; Crop Rotation's cells read `I`, `II`, `III`,
    open, locked, locked; picking `I` sends `{ type: 'pickResearch', project: 'crop_rotation_1' }`; a locked
    cell's tooltip names what it needs; Revision of Succession Law shows done for Seirone.
  - an active project's line reads its progress, percent and days left (`fixed(2)` a day, one active, 6,000 →
    3,000 days).
  - the boost line with Seirone's start: `+1 a day for 0.1 gold a day`.
  - `researchStat` reads `Research 2 a day` with the Royal palace row, and `warning` while no project is active.
  - `researchNotes` for `building.farm.efficiency` with Crop Rotation I and II finished: `['Crop Rotation II
    +20% farm efficiency']`; with workshop at +70% capped: the line and `capped at +50%`.
- [ ] **Step 2: Write the failing wiring tests**: the province food tooltip lists the Crop Rotation line in
  `notes`; minerals, goods, equipment and luxuries get a breakdown of research notes only when research changes
  them; the local stability tooltip lists Policing; the ship build label's days are `shipDays`; the gold
  breakdown has a Research row; `noticePopup` for both notices reads the copy of the Global Constraints; the
  family trait tooltip shows Engineer's `Research +15%` as a row (no muted note); TopBar renders
  `stat-research`; App opens `ResearchPanel` on R and a cell click applies the pick.
- [ ] **Step 3: Run** `pnpm vitest run src/ui` — Expected: FAIL.
- [ ] **Step 4: Implement** the views, `ResearchPanel` (tabs, rows of cells, the active line with Stop, the boost
  switch, the pool; wiki links: Research beside the title, each category's article beside its tab, University in
  the per-day tooltip), App and TopBar wiring, the tooltips, the notices and the text keys.
- [ ] **Step 5: Run** `pnpm test && pnpm typecheck && pnpm lint && pnpm format:check` — Expected: all pass.
- [ ] **Step 6: Commit** `feat(ui): the Research panel, research in the top bar, tooltips and notices`.

### Task 7: Wiki, design docs and the e2e

**Files:**
- Create: `content/base/wiki/en/research.md`, `university.md`, `production-research.md`,
  `government-research.md`, `tests/e2e/research.spec.ts`
- Modify: `content/base/wiki/topics.json` (topic `research` after `navy`), `content/base/localization/en/ui.yaml`
  (`wiki.topic.research`), `content/base/wiki/en/buildings.md`, `rulers-and-traits.md`, `succession.md`,
  `src/data/content/base-pack.test.ts` (the topic order test), the WikiLinks in `ResearchPanel`,
  `docs/design/13-research.md`, `05-buildings.md`, `07-leaders-succession.md`, `17-ui-controls.md`,
  `roadmap.md`

- [ ] **Step 1: Write the failing tests**: the base-pack topic test gains `['research', 'university',
  'production-research', 'government-research']`; `ResearchPanel.test.tsx` checks the Research and category wiki
  links.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/base-pack.test.ts src/ui/ResearchPanel.test.tsx` —
  Expected: FAIL.
- [ ] **Step 3: Write the articles** (points, the falloff, the split, the pool, the boost, each project's effect
  and needs, the university; Engineer and Pious lose "(Phase 11)"; succession's law is research) and update the
  design docs: "As built in Phase 11a" in `13-research.md` (rules, tree, pacing, Decisions 1-8) with Proposed
  marks removed where decided; the university as built in `05-buildings.md`; the trait and law in
  `07-leaders-succession.md`; the R panel in `17-ui-controls.md`; "11a research (built 2026-12-…)" in the roadmap.
- [ ] **Step 4: Write the e2e** `research.spec.ts`: give the player a farm in one of its provinces and a pool of
  6,000 through the hook; press R; click Crop Rotation I; run the clock until the "Crop Rotation I finished"
  notice (OK any other pop-up, as `landings.spec.ts`'s `runUntil` does); the panel shows I done and II active;
  the province's food tooltip shows "Crop Rotation I +10% farm efficiency".
- [ ] **Step 5: Run the ready check**: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm
  build && pnpm build:e2e && pnpm test:e2e` — Expected: all pass.
- [ ] **Step 6: Commit** `docs(research): research in the wiki and design docs`.
