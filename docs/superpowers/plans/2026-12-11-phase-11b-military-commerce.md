# Phase 11b: Military and Commerce Research Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open the Military and Commerce research tabs: their projects, the stats they change, each stat hooked
into its formula and shown in its tooltip.

**Architecture:** 11a's stat registry (`src/sim/research-rules.ts`) grows by the spec's 11b stats and three stat
families (`siege.cut.<unit>`, `ship.<type>.attack`, `building.<id>.merchants`); the fortress joins building
efficiency. Each formula gains one `researchBonus` term; each breakdown that shows the number gains a research
line or notes via 11a's `researchNotes`. The data is `content/base/common/research.json`; the tabs open on their
own once they have projects.

**Tech Stack:** TypeScript, React, Vitest, Playwright, Zod (via `src/data/zod.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-10-phase-11-research-design.md` (11b: Goals, Stats and effects, the
Military and Commerce tables, Elsewhere, Testing, Docs). Builds on 11a, merged as PR #32; 11a's plan is
`docs/superpowers/plans/2026-12-10-phase-11a-research.md`.

## Global Constraints

- `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`; rules take
  their data as arguments; no `Math.random` (this plan rolls no dice).
- Every number is a tuning value in `content/base/` (`common/research.json`), never in code. Amounts are `Fixed`
  (millionths).
- Every string the player reads is a localization key in `content/base/localization/en/` named in
  `src/ui/text-keys.ts`.
- Zod: `import { z } from '../zod'`. TDD: each step's test is written and seen to fail before the code.
- **Anti-goals (spec):** no new project field per effect (a stat is a registry entry and a hook); no silent stat
  (a stat no formula reads is a load error); no number research changes without its research line in a tooltip;
  each formula gains one research term and nothing else of the working systems changes.
- **The Military tree** (each level, levels at 6,000 / 9,000 / 13,500 / 20,250 / 30,375 unless a cost is given):
  - Drill I-V: `army.attack` +5% (cap +25%).
  - Formations I-V: `army.defense` +5% (cap +25%), each level needs Drill of its level.
  - Training Grounds I-III: `army.trainingTime` −10%.
  - Logistics (single, 13,500): `army.supplyLimit` +25%, needs Training Grounds III.
  - Fortification I-III: `building.fortress.efficiency` +15% (defense 23%, 26%, 29%; siege 69, 78, 87 days).
  - Naval Docks I-V: `militaryPort.capacity` +5 (25 to 50).
  - Gunpowder Weapons (single, 20,000): `ship.caravel.attack` +150%, `ship.carrack.attack` +100%,
    `ship.galley.attack` +20%, `warship.upkeep` +25%, `refit.equipment` +50%.
  - Naval Gunnery I-III: each ship type's attack +10%, needs Gunpowder Weapons.
  - Battle Engine Siege Rig (single, 13,500, Seirone only): `siege.cut.battle_engines` +25%.
  - Total **369,875**.
- **The Commerce tree:**
  - Merchant Charters I-III: `building.merchant_guild.merchants` +1 (2 to 5).
  - Trade Contracts I-III: `trade.capacity` +10%, each level needs Merchant Charters of its level.
  - Harbor Expansion I-III: `seaTrade.tariffs` and `seaTrade.growth` +5%, +5%, +10% (+20% at III).
  - Customs Houses (single, 13,500): `trade.tariffs` +10%, needs Merchant Charters III.
  - Total **99,000**.
- Copy, my wording: stat phrases follow 11a's "{subject} {amount}" ("Army attack +5%", "Caravel attack +150%",
  "Battle Engines siege cut +25%", "Merchant guild merchants +1", "Military port capacity +5"); a battle's power
  tooltip line "Research +10%".

## Decisions this plan makes (for the developer to check)

1. **Three stat families**, like `building.<id>.efficiency`, keep ids out of code:
   - `siege.cut.<unitId>` is known for every unit.
   - `ship.<shipType>.attack` is known for every ship type.
   - `building.<id>.merchants` is known for every building that gives merchants. The spec's
     `merchantGuild.merchants` is written `building.merchant_guild.merchants`.
2. **`siege.cut.<unit>` is a percent stat** whose amount is added to the unit's cut. The data says
   `{ "percent": 25 }`, so its amount is 0.25 like the cuts in `military.json`. The spec's "add, percent points"
   is the same number.
3. **Add stats are whole numbers** in their formulas: a port's capacity and a guild's merchants take
   `floor(bonus ÷ ONE)`. Caps load by their stat's kind: a percent cap as a ratio, an add cap as an amount
   (11a's deferred minor).
4. **A fortress takes its controller's efficiency** (the occupier's when occupied, else the owner's), for both
   its defense and its siege days. The controller is the side the fortress works for. Every other building
   keeps its owner's (11a).
5. **A line may give different effects per level** with `effectsPerLevel` (one list per level), in place of
   `effects`. Harbor Expansion needs it (+5, +5, +10).
6. **Sea bonuses go by today's path:** a route gets `seaTrade.*` while `routePath` says `'sea'`, for the
   country whose tariff or growth it is.
7. **A tab with no projects** reads "No projects in this category" once Commerce opens. The greyed state stays
   for a mod's empty category.
8. **The e2e hook gains `finishResearch(project)`**: the project is finished at once, bonuses and all.

## Review Focus

1. **Rebels and pirates get no research:** a rebel army's attack and defense and a pirate fleet's attack stay
   as they were, whatever any country has researched.
2. **Allied armies of two countries in one battle:** each army takes its own country's attack or defense
   research, weighted like the ruler's trait; an ally's Drill doesn't raise the player's army.
3. **An occupied fortress** defends with its occupier's Fortification and makes the owner's siege to retake it
   last the occupier's days (Decision 4).
4. **A route that sails today** gets Harbor Expansion's tariff and growth; the same pair by land, and every
   domestic route, get neither.
5. **The player's port capacity** above 25 lets the warship targets and refits go past 25; every other country
   keeps 25.

---

### Task 1: The registry grows: families, caps by kind, per-level effects, and 11a's minors

**Files:**
- Modify: `src/sim/research-rules.ts`, `src/data/content/research-content.ts`, `src/data/content/load-content.ts`
  (pass unit ids to the research check), `src/sim/research-day.ts` (boost), `src/ui/research-view.ts` (needs),
  `src/ui/economy-view.ts` (the stray comment), `src/ui/text-keys.ts` and `content/base/localization/en/ui.yaml`
  (drop `ui.research.pickTip`)
- Test: `src/data/content/research-content.test.ts`, `src/sim/research-day.test.ts`, `src/ui/research-view.test.ts`

**Interfaces:**
- Produces (`research-rules.ts`):
  - `interface StatContext { buildings: readonly BuildingRules[]; units: readonly string[] }`
  - `statKind(stat: string, known: StatContext): StatKind | null`. It replaces the `buildings`-only form.
    `siege.cut.<unit>` is `'percent'` when `<unit>` is in `known.units`. `ship.<type>.attack` is `'percent'` when
    `<type>` is in `SHIP_TYPES`. `building.<id>.merchants` is `'add'` when that building gives merchants in its
    effects or a terrain override.
  - `siegeCutStat(unit)`, `shipAttackStat(type)`, `merchantsStat(building)`, each returning its stat name.
- Produces (content): a line takes `effects` or `effectsPerLevel` (an array of `levels` effect lists), never
  both. Caps convert by `statKind`.

- [ ] **Step 1: Write the failing tests:**
  - `research-content.test.ts`:
    - `the stat families are known for real units, ships and merchant buildings`: `siege.cut.knights` and
      `ship.galley.attack` are percent; `building.trading_port.merchants` is add; `siege.cut.nobody` and
      `building.farm.merchants` are unknown stats.
    - `a line's levels may give different effects`: an `effectsPerLevel` of three lists gives `x_1`, `x_2` and
      `x_3` their own effects. Lengths that don't match `levels`, or both fields given, are each reported.
    - `an add stat's cap loads as an amount`: a cap 50 on `building.trading_port.merchants` → `fixed(50)`, and on a
      percent stat → `percent(50)`.
    - `a start project hidden from its country, and a requirement its countries can't see, are reported`.
  - `research-day.test.ts`: `the boost never takes the treasury below zero`. Gold `fixed(0.05)`, boost on, a
    day costing 0.1: the boost switches off with its notice, no gold is taken, no boost points that day.
  - `research-view.test.ts`: `a line doesn't name its own earlier level as a need`. Crop Rotation's `needs` is
    null at the start; Master Artisans' `needs` is "needs Workshop Methods I".
- [ ] **Step 2: Run** those files. Expected: FAIL.
- [ ] **Step 3: Implement** as the Interfaces say.
  - The boost pays only when `gold ≥ the day's cost`; otherwise it switches off.
  - A line's `needs` skips requirements in the same line.
  - Delete the `/** The ruler's corruption points… */` comment above `research` in `economy-view.ts`; it belongs
    to `rulerCorruption`.
  - Remove `researchPickTip` and its English.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(research): stat families, caps by kind, per-level effects and a boost that stops at zero`.

### Task 2: Armies: Drill, Formations, Training Grounds and Logistics

**Files:**
- Modify: `src/sim/research-rules.ts` (`army.attack`, `army.defense`, `army.trainingTime`, `army.supplyLimit`),
  `src/sim/battles.ts` (`sidePower`), `src/sim/military.ts` (`PowerBreakdown.research`, `trainingDays`,
  `supplyLimit`), `src/ui/battle-view.ts`, `src/ui/military-view.ts` (`recruitOptions`, `armyView`),
  `src/ui/ArmyPanel.tsx`, `src/ui/research-view.ts` (stat phrases), `src/ui/text-keys.ts`,
  `content/base/common/research.json`, `content/base/localization/en/{research,ui}.yaml`, `src/sim/test-rules.ts`
  (the test tree's `drill` line takes `army.attack`)
- Test: `src/sim/battles.test.ts`, `src/sim/military.test.ts`, `src/ui/battle-view.test.ts`,
  `src/ui/military-view.test.ts`, `src/ui/research-view.test.ts`, `src/ui/ResearchPanel.test.tsx`

**Interfaces:**
- Consumes: Task 1's `statKind`; 11a's `researchBonus`, `researchNotes`, `withFinishedResearch` (test-rules).
- Produces:
  - `PowerBreakdown.research: Fixed`, weighted by each army's share like `trait`.
  - `ArmyView.supplyNotes: readonly string[]`.
  - Each `recruitOptions` entry's tooltip lines end with the `army.trainingTime` notes.

- [ ] **Step 1: Write the failing tests:**
  - `battles.test.ts`:
    - `Drill raises an army's attack in the bracket with the trait`: north with `army.attack` +10% →
      `research` 10% and the total × 1.1 against the same battle without.
    - `defense research counts when defending`.
    - `a cap holds attack at +25%`: bonuses +40% → +25%.
    - Review Focus 1: `rebels take no research`.
    - Review Focus 2: `each allied army takes its own country's research`: north +10% and an ally with none,
      equal armies → `research` 5%.
  - `military.test.ts`:
    - `Training Grounds cut training days with the barrack`: a 30-day unit with a barrack (−20%) and −10% →
      21 days.
    - `Logistics raises the supply limit`: a limit of 10 at +25% → 12.
  - `battle-view.test.ts`: `the power tooltip has a Research line`, reading "Research +10%".
  - `military-view.test.ts`:
    - `a recruit option's tooltip names Training Grounds`: "Training Grounds I: Training time −10%".
    - `the army's supply notes name Logistics`.
  - `research-view.test.ts` and `ResearchPanel.test.tsx`: the Military tab is open, its lines in data order
    (Drill, Formations, Training Grounds, Logistics so far), Formations I locked with "needs Drill I"; Commerce
    is still greyed.
- [ ] **Step 2: Run** those files. Expected: FAIL.
- [ ] **Step 3: Implement**, as the spec places each term:
  - Research joins the trait inside `sidePower`'s `(1 + archers + trait + research + fortress)`.
  - `trainingDays` adds `−army.trainingTime` of the province's owner to the barrack and stable cut.
  - `supplyLimit` multiplies by `1 + army.supplyLimit`, before the floor.
  - Data: the four lines, with caps `army.attack` 25 and `army.defense` 25.
  - English: names and stat phrases ("Army attack {amount}", "Army defense {amount}", "Training time {amount}",
    "Supply limit {amount}", `ui.battle.cause.research` "Research {percent}").
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(research): Drill, Formations, Training Grounds and Logistics`.

### Task 3: Fortresses and sieges: Fortification and the Battle Engine Siege Rig

**Files:**
- Modify: `src/sim/research-rules.ts` (`'fortress'` joins `EFFICIENCY_EFFECTS`), `src/sim/research.ts`
  (`withEfficiency` scales `fortress.defense`), `src/sim/battles.ts` (`fortressDefense`), `src/sim/sieges.ts`
  (`siegeDays`), `src/ui/military-view.ts` (the army's siege line), `src/ui/research-view.ts`,
  `content/base/common/research.json`, `content/base/localization/en/research.yaml`
- Test: `src/sim/research.test.ts`, `src/sim/battles.test.ts`, `src/sim/sieges.test.ts`,
  `src/ui/military-view.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces:
  - `fortressIn(state, rules, province): { defense: Fixed; efficiency: Fixed } | null`, in `research.ts`. It
    covers the province's working fortress building with its controller's efficiency (Decision 4).
  - `ArmyView.siegeNotes: readonly string[]`: the fortress's Fortification line and the besiegers' siege-cut lines.

- [ ] **Step 1: Write the failing tests:**
  - `research.test.ts`: `fortress efficiency scales its defense`: 20% at +15% → 23%.
  - `battles.test.ts`: `a defended fortress gives its controller's Fortification`.
  - `sieges.test.ts`:
    - `Fortification lengthens a fortress siege`: 60 days at +15% → 69, and +45% → 87.
    - `the Siege Rig makes Battle Engines cut sieges`: a besieging army with one regiment of Battle Engines and
      `siege.cut.battle_engines` +25% → 45 days.
    - Review Focus 3: `an occupied fortress defends and holds out with its occupier's research`.
  - `military-view.test.ts`: `the siege line's notes name Fortification and the Siege Rig`.
  - `base-pack.test.ts`:
    - `Fortification gives 23%, 26%, 29% and 69, 78, 87 days`.
    - `only Seirone sees the Battle Engine Siege Rig`: Aidmir's Military tab has no such line, and its pick is
      refused `ui.research.unknown`.
- [ ] **Step 2: Run** those files. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `siegeDays` = `fortressDays × (1 + efficiency)`, then the cuts, then the minimum.
  - Each regiment's cut adds its army's country's `siege.cut.<unit>`.
  - Data: Fortification and the Siege Rig (`"countries": ["seirone"]`).
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(research): Fortification and the Battle Engine Siege Rig`.

### Task 4: The navy: Naval Docks, Gunpowder Weapons and Naval Gunnery

**Files:**
- Modify: `src/sim/research-rules.ts` (`militaryPort.capacity` add, `warship.upkeep`, `refit.equipment`),
  `src/sim/navy.ts` (`NavalPower.research`, `portCapacity`, `warshipGold`), `src/sim/naval-battles.ts`
  (`navalSidePower`), `src/sim/navy-commands.ts` (the capacity at lines ~127 and ~415, `refitCost`),
  `src/sim/navy-day.ts` (warship upkeep), `src/ui/navy-view.ts` (`navyPanelView`, `militaryPortView`),
  `src/ui/fleet-view.ts` (`upkeepText`), `src/ui/battle-view.ts` (the naval power tooltip),
  `src/ui/research-view.ts`, `content/base/common/research.json`, `content/base/localization/en/{research,ui}.yaml`
- Test: `src/sim/naval-battles.test.ts`, `src/sim/navy.test.ts`, `src/ui/navy-view.test.ts`,
  `src/ui/fleet-view.test.ts`, `src/ui/battle-view.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces (`navy.ts`):
  - `portCapacity(state, rules, country): number` = `rules.navy.portCapacity + floor(militaryPort.capacity)`.
  - `warshipGold(state, rules, country, type: ShipType): Fixed`: the type's monthly gold × (1 + `warship.upkeep`).
  - `refitCost(state, rules, country, type)`: equipment × (1 + `refit.equipment`).
  - `NavalPower.research: Fixed`: the attack research weighted like terrain. Attack only.
  - `upkeepText(text, game, rules, country, ships)`.
  - `MilitaryPortView.research` and `NavyPanelView.research`: notes.

- [ ] **Step 1: Write the failing tests:**
  - `naval-battles.test.ts`:
    - `Gunpowder raises a caravel's attack`: +150% → a caravel's 3 attacks as 7.5.
    - `pirates take no research` (Review Focus 1).
    - `defense is unchanged`.
  - `navy.test.ts`:
    - `Naval Docks raise the port's capacity`: +5 → 30, so the warship target may go to 30 (Review Focus 5).
      South keeps 25.
    - `Gunpowder makes warships and refits dearer`: a caravel's 0.5 gold a month → 0.625; a refit's 5 equipment
      → 7.5.
  - `navy-view.test.ts`:
    - `the military port reads its capacity and names Naval Docks`: "Warships 4 of 30".
    - `the Navy panel's costs count Gunpowder`.
  - `fleet-view.test.ts`: `a fleet's upkeep counts Gunpowder`.
  - `battle-view.test.ts`: `the naval power tooltip has a Research line`.
  - `base-pack.test.ts`: `after Gunpowder Weapons a caravel out-attacks a galley at open sea`: 7.5 > 6.
- [ ] **Step 2: Run** those files. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Every reader of `rules.navy.portCapacity` asks `portCapacity` for the country.
  - Naval Gunnery is three effects a level, one per ship type.
  - Data: the three projects.
  - English: "Military port capacity {amount}", "{ship} attack {amount}", "Warship upkeep {amount}",
    "Refit equipment {amount}".
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(research): Naval Docks, Gunpowder Weapons and Naval Gunnery`.

### Task 5: Commerce: Merchant Charters, Trade Contracts, Harbor Expansion and Customs Houses

**Files:**
- Modify: `src/sim/research-rules.ts` (`trade.capacity`, `trade.tariffs`, `seaTrade.tariffs`, `seaTrade.growth`),
  `src/sim/trade.ts` (`merchantsOf`, `monthlyCapacity`), `src/sim/trade-day.ts` (`tradeBonus`, `routeGrowth`, the
  tariff step), `src/sim/pirates.ts` and `src/sim/navy.ts` (the new `monthlyCapacity` signature),
  `src/ui/trade-view.ts` (drop its own `goldPerMonth` for `monthlyCapacity`, `TradeView.research`),
  `src/ui/TradePanel.tsx`, `src/ui/research-view.ts`, `content/base/common/research.json`,
  `content/base/localization/en/{research,ui}.yaml`
- Test: `src/sim/trade.test.ts`, `src/sim/trade-day.test.ts`, `src/ui/trade-view.test.ts`,
  `src/ui/research-view.test.ts`, `src/ui/ResearchPanel.test.tsx`

**Interfaces:**
- Produces:
  - `monthlyCapacity(state, rules, route): Fixed`, × (1 + the owner's `trade.capacity`).
  - `tradeBonus(state, rules, country, sea = false)` returns `{ guild, advisor, ruler, research, total }`, where
    `research` = `trade.tariffs` + (`sea` ? `seaTrade.tariffs` : 0).
  - `TradeView.research: readonly string[]`.

- [ ] **Step 1: Write the failing tests:**
  - `trade.test.ts`:
    - `Merchant Charters add merchants to a guild`: a guild's 2 at +1 → 3, and nothing for a guild that doesn't
      work.
    - `Trade Contracts raise a route's capacity`: +10%.
  - `trade-day.test.ts`:
    - `Customs Houses raise both countries' tariffs`: each by its own research.
    - Review Focus 4: `Harbor Expansion's tariff and growth reach only sea routes`: the same pair by sea gets them,
      by land doesn't, and a domestic route gets neither.
  - `trade-view.test.ts`: `the Trade panel names its research`: "Merchant Charters I: Merchant guild merchants +1"
    and the capacity, tariff and growth lines.
  - `research-view.test.ts` and `ResearchPanel.test.tsx`: every tab is open; Harbor Expansion's cells read +5%,
    +5%, +10%.
- [ ] **Step 2: Run** those files. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The tariff step passes `sea = routePath(…) === 'sea'`.
  - `routeGrowth` adds the owner's `seaTrade.growth` on a sea route.
  - Data: the four projects, Harbor Expansion with `effectsPerLevel`.
  - The greyed-tab text becomes "No projects in this category" (Decision 7).
  - English: "{building} merchants {amount}", "Trade capacity {amount}", "Tariffs {amount}", "Sea route tariffs
    {amount}", "Sea route growth {amount}".
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(research): Merchant Charters, Trade Contracts, Harbor Expansion and Customs Houses`.

### Task 6: The base game holds with every category

**Files:**
- Modify: `src/data/content/base-pack.test.ts`, `src/ui/e2e-hook.ts`, `src/ui/App.tsx`
- Test: `src/data/content/base-pack.test.ts`, `src/ui/e2e-hook.test.ts`

**Interfaces:**
- Produces: `withProjectFinished(state, rules, player, project): GameState` in `e2e-hook.ts`, and the hook's
  `finishResearch(project: string): void`.

- [ ] **Step 1: Write the tests:**
  - `the research tree costs 369,875 in Military and 99,000 in Commerce`.
  - 11a's `ledgers add up with research and the boost` picks in all four categories.
  - The seed-repeat and all-research speed tests run with all four.
  - `withProjectFinished adds the project and its bonuses`; an unknown project leaves the state as it was.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/base-pack.test.ts src/ui/e2e-hook.test.ts`. Expected: the
  hook test FAILS; a base-pack failure is a finding to fix in the rules or the data, not in the bounds.
- [ ] **Step 3: Implement** the hook and wire it in `App.tsx` beside `researchPool`.
- [ ] **Step 4: Run** `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `test(research): the base game holds with military and commerce research`.

### Task 7: Wiki, design docs and the e2e

**Files:**
- Create: `content/base/wiki/en/military-research.md`, `commerce-research.md`
- Modify:
  - wiki: `research.md` (no "later phase"), `battles.md`, `sieges.md`, `navy.md`, `trade-routes.md`;
  - `src/data/content/base-pack.test.ts` (the topic order);
  - design docs: `docs/design/13-research.md` (as built in 11b, Military and Commerce unmarked),
    `11-battle-and-war.md`, `12-navy.md`, `09-trade.md`, `roadmap.md` (11b built, Phase 11 done).
- Create: `tests/e2e/research-military.spec.ts`

- [ ] **Step 1: Write the failing test:** the topic test's research topic is `['research', 'university',
  'production-research', 'military-research', 'government-research', 'commerce-research']`.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Write the articles and docs.** Each project gets its effect and needs, the caps, the Siege Rig for
  Seirone, and Decisions 1-8.
- [ ] **Step 4: Write the e2e:** finish Naval Docks I through `finishResearch`, select Torvik, and see the military
  port read "Warships … of 30" with "Naval Docks I: Military port capacity +5" in its research notes.
- [ ] **Step 5: Run the ready check:** `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm
  build && pnpm build:e2e && pnpm test:e2e`. Expected: all pass.
- [ ] **Step 6: Commit** `docs(research): military and commerce research in the wiki and design docs`.
