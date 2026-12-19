# Phase 15b: Cores and Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A conquered province no longer becomes a core by itself after 10 years: 5 years after it changed hands its owner may pay gold and wait months to integrate it, and the AI does the same.

**Architecture:** The province's `conquest` record gains the day integration may start and the integration running, if any. A new `src/sim/integration.ts` holds the cost, the two commands with their refusals, and the daily progress (paused while occupied or in revolt, a notice on completion). `coresDay` keeps only the whole-Kush-region rule. The AI gets one more once-a-think step. The province panel shows the Integrate/Cancel controls and the Economy panel, an empty frame today, gets its first section: the player's non-cores.

**Tech Stack:** TypeScript, React, Vitest (+ jsdom for components), Playwright for e2e, Zod for content.

**Spec:** `docs/superpowers/specs/2026-12-18-phase-15-war-interface-design.md`, sections "Rules: integration (15b)" and "On screen (15b)", and the 15b completion criteria.

## Global Constraints

- Data in `content/base/common/military.json` under `war.cores`, replacing `years`; tuning values: `afterYears` 5, `peoplePerGold` 2000, `minGold` 25, `baseMonths` 12, `peoplePerMonth` 25000. Checked by Zod (`src/data/content/military-content.ts`), imported from `src/data/zod.ts`.
- Cost: `max(minGold, floor(people ÷ peoplePerGold))` gold, paid at start. Time: `baseMonths + floor(people ÷ peoplePerMonth)` months, fixed at start. A province of 150,000: 75 gold, 18 months.
- Core shortcuts stay as built: a province returned to the country it was taken from, the provinces of a whole Kush region, Aravell after Reclaim Aravell (the `cores` effect), a settled colony, every starting province.
- `src/sim/` imports nothing from render, ui, input, app or data; no `Math.random`.
- Visible text through localization keys in `content/base/localization/en/` named in `src/ui/text-keys.ts`.
- TDD: each test is watched failing before the code that passes it.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Decisions this plan makes (for the developer to check)

1. **"People" is the province's `population`** (its free people; slaves, kept apart, don't count toward the cost or the months).
2. **A country's region wait** keeps the state field `coreTimes` and the effect kind `coreTime` (content and saves unchanged); they now mean "years before integration may start there". The effect's text changes to say so, with "at once" for 0.
3. **The Economy panel**, an empty "coming in Phase 5" frame today, gets its first content: a "Not cores" section. Nothing else moves into it in 15b.
4. **The completion notice** is a new notice kind `integrated` (the player's own news, so it stops the clock like other notices). Nothing goes to the World log.
5. **Months shown** ("7 of 18 months") count whole months of progress: `floor(days × 12 ÷ days in the year)`, at most the total.
6. **The AI** starts at most one integration a think (each AI country thinks once a month), its most populous non-core that it may start (ties to map order), and only when its gold covers `reserveMonths` of last month's expenses plus the cost, the reserve its colonization and building already keep.

## Review Focus

1. **A province that changes hands while integrating** (taken by an enemy, returned to its old owner, or broken away to rebels) ends the integration with no refund; with a new owner its 5-year wait starts again from that day. Pinned in Task 1.
2. **An integration due to finish on a day its province is occupied** doesn't finish that day; it finishes on the first free day after. Pinned in Task 2.
3. **A province made a core another way while integrating** (Reclaim Aravell's `cores` effect, a whole Kush region) ends the integration without a completion notice and without a refund. Pinned in Task 2.
4. **Extreme populations:** 10,000 people costs 25 gold and 12 months; 2,000,000 costs 1,000 gold and 92 months, with no overflow. Pinned in Task 1.
5. **An AI with several non-cores and gold for one** starts one a month, the most populous it may start, and never one occupied, in revolt, or too soon. Pinned in Task 4.

---

### Task 1: Rules and state: the wait and the cost

**Files:**
- Modify: `content/base/common/military.json` (`war.cores`), `src/data/content/military-content.ts`, `src/sim/military-rules.ts`, `src/sim/test-rules.ts`, `src/data/content/test-pack.ts`, `src/data/content/load-content.test.ts`
- Modify: `src/sim/economy-state.ts` (`ProvinceState.conquest`), `src/sim/ownership.ts` (`cedeProvince`, `coresDay`), `src/ui/economy-view.ts:811` (it reads `coresOn`; show "Not a core" with no time until Task 5)
- Create: `src/sim/integration.ts`, `src/sim/integration.test.ts`
- Modify tests that pin the 10-year core: `src/sim/ownership.test.ts`, and whichever of `stability.test.ts`, `province-output.test.ts`, `manpower.test.ts`, `military.test.ts`, `rebels.test.ts`, `event-effects.test.ts`, `economy-view.test.ts`, `ProvincePanel.test.tsx` build a `conquest` by hand (they take the new shape; their assertions don't change)

**Interfaces:**
- Produces:
  - `WarRules.cores.integration: { afterYears: number; peoplePerGold: number; minGold: number; baseMonths: number; peoplePerMonth: number }`; `cores.years` is removed.
  - `ProvinceState.conquest: { from: string | null; integrateOn: number; integration: Integration | null } | null`
  - `interface Integration { gold: number; months: number; days: number }` in `economy-state.ts` (gold paid, months it takes, days of progress so far).
  - `integrationCost(state: GameState, rules: GameRules, province: string): { gold: number; months: number }` in `integration.ts`.

- [ ] **Step 1: Write the failing tests** in `src/sim/integration.test.ts` and `ownership.test.ts`:
  - `test('a province costs 1 gold per 2,000 people, at least 25, and 12 months plus 1 per 25,000')`: populations 150,000 → `{ gold: 75, months: 18 }`; 10,000 → `{ gold: 25, months: 12 }`; 2,000,000 → `{ gold: 1000, months: 92 }`; 49,999 → `{ gold: 25, months: 13 }`.
  - `test('a ceded province may start integrating 5 years after it changed hands')`: `cedeProvince` to a new owner → `conquest` is `{ from: <old owner>, integrateOn: day + monthsToDays(rules, 60), integration: null }`.
  - `test("a country's region wait replaces the 5 years, 0 meaning at once")`: with `coreTimes: { east: 2 }` → `integrateOn: day + monthsToDays(rules, 24)`; with `{ east: 0 }` → `integrateOn: day`.
  - `test('a province changing hands ends its integration, with no refund')`: a non-core with `integration: { gold: 75, months: 18, days: 100 }` ceded to a third country → `integration: null`, `integrateOn` 5 years from today, and the old owner's gold unchanged; ceded back to the country it was taken from → `conquest: null`.
  - `test('a non-core no longer becomes a core by itself')` (replacing the 10-year test in `ownership.test.ts`): 11 years of 1sts through `coresDay` leave `conquest` non-null. The whole-Kush-region test stays as it is.

- [ ] **Step 2: Run them**

Run: `pnpm exec vitest run src/sim/integration.test.ts src/sim/ownership.test.ts`
Expected: FAIL (`integrationCost` missing; `conquest` has `coresOn`).

- [ ] **Step 3: Implement.** Data `"integration": { "afterYears": 5, "peoplePerGold": 2000, "minGold": 25, "baseMonths": 12, "peoplePerMonth": 25000 }` under `war.cores` (whole numbers ≥ 1, `minGold` ≥ 0, `afterYears` ≥ 0). `cedeProvince` sets `integrateOn = day + monthsToDays(rules, 12 × (coreTimes[region] ?? afterYears))` and `integration: null`; `coresDay` drops the `coresOn` loop and keeps `coreWholeRegions`. Update every hand-built `conquest` in tests to the new shape.

- [ ] **Step 4: Run the suite**

Run: `pnpm test > <workspace>/t1.txt 2>&1; tail -5 <workspace>/t1.txt`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(sim): a conquest waits 5 years to integrate instead of becoming a core after 10"
```

---

### Task 2: The commands and the daily progress

**Files:**
- Modify: `src/sim/integration.ts`, `src/sim/integration.test.ts`, `src/sim/commands.ts`, `src/sim/game.ts` (`dayOf`), `src/sim/succession.ts` (`Notice`), `src/sim/index.ts`

**Interfaces:**
- Consumes: Task 1's `conquest`, `Integration`, `integrationCost`.
- Produces:
  - `type IntegrationCommand = { type: 'integrateProvince'; province: string } | { type: 'cancelIntegration'; province: string }`, with `isIntegrationCommand`, `integrationRefusal(state, rules, country, command): Refusal | null`, `applyIntegrationCommand(state, rules, country, command): GameState`, wired into `commandRefusal`/`applyCommand` as colony commands are.
  - Refusal reasons (keys under `ui.integration.refusal`): `notYours`, `core`, `tooSoon` (params `{ days }`: days until `integrateOn`), `needGold` (reuse `ui.event.needGold`), `occupied`, `inRevolt`, `running`; cancel: `notRunning`.
  - `integrationPaused(state, province): 'occupied' | 'revolt' | null`.
  - `integrationDay(state: GameState, rules: GameRules): GameState`, run each day in `dayOf` after `colonizationDay`.
  - `integrationMonthsDone(rules: GameRules, integration: Integration): number` (Decision 5).
  - Notice `{ notice: 'integrated'; country: string; province: string }`.

- [ ] **Step 1: Write the failing tests** in `integration.test.ts`:
  - `test('integrating pays the gold at once and fixes the months')`: a 150,000 non-core past its wait, 100 gold → after `integrateProvince`, gold 25 and `integration: { gold: 75, months: 18, days: 0 }`.
  - `test('integrating is refused with a reason')`, one assertion per reason: another country's province → `notYours`; a core → `core`; before `integrateOn` → `tooSoon` with `days`; 74 gold → `ui.event.needGold`; occupied → `occupied`; in revolt → `inRevolt`; already running → `running`.
  - `test('each free day counts; it completes on its last day, a core with a notice')`: after `monthsToDays(rules, 18)` days of `integrationDay`, `conquest` is null and the player's last pending notice is `{ notice: 'integrated', country, province }`; one day before, still running.
  - `test('it pauses while the province is occupied or in revolt')`: 10 days occupied add no days; 10 in revolt add none; freed, it counts again.
  - `test('due on a day it is occupied, it waits for the first free day')` (Review Focus 2).
  - `test('the player cancels it with no refund; cancelling nothing is refused')`.
  - `test('made a core another way, it ends with no notice and no refund')` (Review Focus 3): the `cores` effect on its region → `conquest: null`, and a further `integrationDay` adds no notice.
  - `test('months done count whole months of progress')`: `days: 0` → 0, `days: monthsToDays(rules, 7)` → 7, days past the end → the total.

- [ ] **Step 2: Run them**

Run: `pnpm exec vitest run src/sim/integration.test.ts`
Expected: FAIL (commands missing).

- [ ] **Step 3: Implement** as the Interfaces say. Gold is spent with the stock's own ledger line, as colony commands spend it (check `applyColonyCommand`).

- [ ] **Step 4: Run them, then the suite**

Run: `pnpm exec vitest run src/sim/integration.test.ts && pnpm test > <workspace>/t2.txt 2>&1; tail -5 <workspace>/t2.txt`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(sim): integrate a province for gold and months, paused while occupied or in revolt"
```

---

### Task 3: The Exiles event and the region wait's text

**Files:**
- Modify: `content/base/common/events/federation.json` (Exiles' `coreTime` for `aravell`: `years` 5 → 0), `content/base/localization/en/ui.yaml` (`ui.event.effect.coreTime`, new `ui.event.effect.coreTimeNow`, `ui.event.explain.coreTime`), `src/ui/text-keys.ts`, `src/ui/event-view.ts` (the `coreTime` case), `src/sim/event-rules.ts` and `src/sim/economy-state.ts` (doc comments: the wait before integration may start)
- Test: `src/ui/event-view.test.ts`, `src/sim/integration.test.ts`, `src/data/content/base-pack.test.ts` if it pins the event

**Interfaces:**
- Consumes: Task 1's `integrateOn` from `coreTimes`.

- [ ] **Step 1: Write the failing tests**
  - `event-view.test.ts`, `test("the region wait reads as when integration can start, at once for 0")`: effect `{ kind: 'coreTime', region: 'aravell', years: 3 }` → "Our conquests in Aravell can start integrating in 3 years"; `years: 0` → "Our conquests in Aravell can start integrating at once".
  - `integration.test.ts`, `test('with the Exiles wait at 0, a conquest there can start integrating the day it is taken')`: `coreTimes: { east: 0 }`, cede an east province → `integrationRefusal` for `integrateProvince` is null (gold enough).
  - `base-pack.test.ts`: the Exiles event's `coreTime` effect has `years: 0`.

- [ ] **Step 2: Run them**

Run: `pnpm exec vitest run src/ui/event-view.test.ts src/sim/integration.test.ts src/data/content/base-pack.test.ts`
Expected: FAIL on the text and the event's years.

- [ ] **Step 3: Implement.** Text: `coreTime: 'Our conquests in {region} can start integrating in {years} years'`, `coreTimeNow: 'Our conquests in {region} can start integrating at once'`, explain: `'For good: a province we take there can start integrating sooner.'`

- [ ] **Step 4: Run them**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(content): Seirone's Exiles let its Aravell conquests start integrating at once"
```

---

### Task 4: The AI integrates

**Files:**
- Create: `src/sim/ai-integration.ts`, `src/sim/ai-integration.test.ts`
- Modify: `src/sim/ai.ts` (`ONE_EACH`: after `colonyMove`)

**Interfaces:**
- Consumes: Task 2's `integrationRefusal`, Task 1's `integrationCost`; `expensesOf` from `ai-economy.ts`; `rules.ai.reserveMonths`.
- Produces: `integrationMove(state: GameState, rules: GameRules, country: string): Command | null` (Decision 6).

- [ ] **Step 1: Write the failing tests**
  - `test('the AI integrates its most populous non-core it may start')`: two non-cores past their wait (100,000 and 200,000 people) and gold for both → the 200,000 one.
  - `test('the AI skips a non-core it may not start')`: the most populous is occupied, in revolt, or too soon (three cases) → the next one.
  - `test('the AI keeps its reserve')`: gold below `reserveMonths × expenses + cost` → null; at it → the command.
  - `test('one think starts one integration')`: `think` once with two startable non-cores and gold for both → exactly one `integration` running (Review Focus 5).

- [ ] **Step 2: Run them**

Run: `pnpm exec vitest run src/sim/ai-integration.test.ts`
Expected: FAIL (module missing).

- [ ] **Step 3: Implement** as the Interfaces say; add `integrationMove` to `ONE_EACH`.

- [ ] **Step 4: Run them, then the suite**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(sim): the AI integrates its most populous non-core, keeping its reserve"
```

---

### Task 5: The province panel and the completion notice

**Files:**
- Modify: `src/ui/economy-view.ts` (`ProvinceEconomyView.core`), `src/ui/ProvincePanel.tsx` (`province-core`), `src/ui/App.tsx` (the confirm), `src/ui/event-view.ts` (the `integrated` notice), `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/ui/economy-view.test.ts`, `src/ui/ProvincePanel.test.tsx`, `src/ui/event-view.test.ts`

**Interfaces:**
- Consumes: Task 2's commands, refusals, `integrationPaused`, `integrationMonthsDone`, the `integrated` notice.
- Produces: `ProvinceEconomyView.core: CoreView | null` with
  `{ text: string; penalties: string[]; integrate: { label: string; refusal: string | null } | null; progress: string | null; cancel: { confirm: string } | null }`;
  `ProvincePanel` prop `onCancelIntegration(province: string, confirm: string)`, which App answers with the existing `ConfirmDialog` before sending `cancelIntegration`.
- Text (keys under `ui.integration`):
  - `notCore: Not a core`; penalties lines: `'Tax {percent}%'`, `'Half its people count toward manpower'`, `'Local stability {change}'`, `'No recruiting'` (numbers from the rules).
  - `integrate: 'Integrate: {gold} gold, {months} months'`; `progress: 'Integrating: {done} of {months} months'`; `paused: 'Paused: {reason}'` with `pausedOccupied: occupied`, `pausedRevolt: in revolt`.
  - `cancel: Cancel`; `cancelConfirm: 'Cancel integrating {province}? The {gold} gold is not refunded.'`
  - refusals: `notYours: Not your province`, `core: Already a core`, `tooSoon: 'Can start in {left}'` (left from the existing `ui.province.coreYears`/`coreMonths` plurals, the view building it from `days`), `occupied: Occupied`, `inRevolt: In revolt`, `running: Already integrating`, `notRunning: Not integrating`.
  - notice: `ui.notice.integrated.title: Integration complete`, `body: 'Integration of {province} is complete: it is a core now.'`
  - `ui.province.notCore` ("Not a core: {left} left") is removed.

- [ ] **Step 1: Write the failing tests**
  - `economy-view.test.ts`: `test("a non-core's view: penalties, the Integrate cost, or why not")` (150,000 people: "Integrate: 75 gold, 18 months"; 3 years before its day: refusal "Can start in 3 years"); `test('a running integration shows its progress and pause, and asks before cancelling')` ("Integrating: 7 of 18 months", "Paused: occupied", confirm "Cancel integrating Villeas? The 75 gold is not refunded."); a foreign province's core is null for the controls (`integrate` and `cancel` null).
  - `ProvincePanel.test.tsx`: `test('Integrate sends integrateProvince; a refused one is greyed with its reason')`; `test('Cancel asks through onCancelIntegration')`.
  - `event-view.test.ts`: `test('the integration notice names the province')`.

- [ ] **Step 2: Run them**

Run: `pnpm exec vitest run src/ui/economy-view.test.ts src/ui/ProvincePanel.test.tsx src/ui/event-view.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** as the Interfaces say. The penalties are the tooltip of "Not a core"; the buttons use `GameButton` with the refusal as their disabled title, as the Build buttons do.

- [ ] **Step 4: Run them, then the UI suite**

Run: `pnpm exec vitest run src/ui`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(ui): Integrate and Cancel in the province panel, and the completion notice"
```

---

### Task 6: The Economy panel's non-cores, and the e2e

**Files:**
- Create: `src/ui/EconomyPanel.tsx`, `src/ui/EconomyPanel.test.tsx`
- Modify: `src/ui/economy-view.ts` (`nonCoresView`), `src/ui/App.tsx` (render `EconomyPanel` for `openPanel === 'economy'`), `src/ui/e2e-hook.ts` (+ its test), `tests/e2e/launch-app.ts`, `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts`
- Create: `tests/e2e/integration.spec.ts`

**Interfaces:**
- Consumes: Task 5's `CoreView` text pieces (reuse its progress and refusal wording).
- Produces:
  - `nonCoresView(game: GameState, rules: GameRules, player: string, text: Text): NonCoreRow[]` with `NonCoreRow { key: string; name: string; people: string; status: string }`, most populous first. `status` is the progress ("Integrating: 7 of 18 months"), "Can integrate now", or "Can start in 3 years".
  - `EconomyPanel` props `{ nonCores: NonCoreRow[]; onSelectProvince(key: string): void; onClose(): void }`, testids `economy-panel`, `economy-non-core` (one per row, a button). With none: the line `ui.economy.noNonCores` "Every province is a core."
  - E2E hooks: `cede(province: string)` hands a province to the player as a fresh conquest; `integrableNow(province: string)` sets its `integrateOn` to today; `finishIntegration(province: string)` sets its days so it completes tomorrow.

- [ ] **Step 1: Write the failing tests**
  - `economy-view.test.ts`: `test('the non-cores list, most populous first, with each one's status')`.
  - `EconomyPanel.test.tsx`: `test('a row selects its province')`; `test('with no non-cores it says every province is a core')`.
  - `tests/e2e/integration.spec.ts`: `test('integrate a conquered province')`: start a game; `cede` and `integrableNow` a province bordering Seirone (Villeas); open the Economy panel (its key), see the row, click it; the province panel shows "Not a core" and an enabled Integrate; click it; see "Integrating: 0 of"; `finishIntegration`; play until the notice "Integration of Villeas is complete"; after OK, `province-core` is gone.

- [ ] **Step 2: Run them**

Run: `pnpm exec vitest run src/ui/economy-view.test.ts src/ui/EconomyPanel.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement** as the Interfaces say.

- [ ] **Step 4: Run the suite, build the e2e app and run the new e2e**

Run: `pnpm test > <workspace>/t6.txt 2>&1; tail -5 <workspace>/t6.txt && pnpm build:e2e && pnpm exec playwright test tests/e2e/integration.spec.ts tests/e2e/war.spec.ts`
Expected: PASS (`war.spec.ts`' "Not a core" check still holds).

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(ui): the Economy panel lists the non-cores; e2e integrates a province"
```

---

### Task 7: Wiki, design docs and the soak

**Files:**
- Modify: `content/base/wiki/en/cores.md` (rewritten: what a non-core costs, the 5-year wait and region waits, cost and months with the 150,000 example, pausing, cancelling and losing it, the shortcuts, the Economy panel's list; keywords add integrate, integration), `docs/design/11-battle-and-war.md` ("As built in Phase 15b": the rules, Decisions 1–6, every ledger Ruling), `docs/design/16-ai.md` ("As built in Phase 15b": Decision 6), `docs/design/20-update-1.md` (drop "(Proposed)" on Cores and integration), `docs/design/roadmap.md` (Phase 15 row: "15b integration (built <date>)")
- Test: `src/data/content/base-pack.test.ts` (links), `src/data/content/ai-soak.test.ts` (report)

- [ ] **Step 1: Add to the soak's report** each seed's integrations started and completed by the AI over the run (count `integrateProvince` starts as `integration` going from null to non-null, completions as a non-null `integration` whose `conquest` became null with no change of owner).

- [ ] **Step 2: Run the soak**

Run: `pnpm test:soak > <workspace>/soak.txt 2>&1; grep -E "^seed|Tests " <workspace>/soak.txt`
Expected: PASS (17/17). A failure is a finding: rule on it in the ledger with both figures.

- [ ] **Step 3: Write the wiki article and the docs.**

- [ ] **Step 4: Run the full ready check**

Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add -A content docs src/data/content/ai-soak.test.ts
git commit -m "docs: Phase 15b's integration in the wiki and design docs; the soak counts integrations"
```
