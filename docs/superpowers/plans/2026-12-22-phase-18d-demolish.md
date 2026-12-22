# Phase 18d: Demolishing Buildings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The player can demolish a finished building in their own province, free and at once. Its workers move to
open jobs of the same kind in that province, and the rest become serfs.

**Architecture:**
- **Sim:** a pure helper in `src/sim/classes.ts` works out the province after a building goes. It moves workers and
  reports how many moved and how many were left. A new command module, `src/sim/demolish.ts`, checks and applies
  `demolish`.
- **Pop-up:** the economy view uses the same helper to word the confirm pop-up's numbers.
- **App:** its single-purpose cancel-integration confirm becomes a general confirm that holds any one command, so
  demolishing and cancelling share it.

**Tech Stack:** TypeScript, React, Vitest, Playwright, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-22-phase-18d-demolish-design.md`

## Global Constraints

- Free and instant: no gold or goods taken or refunded; applied at once, even while paused.
- Workers move only to open jobs of the same kind (low-wage, middle, elite) in the same province's other buildings,
  oldest first, and only buildings that work where they stand (`buildingWorks`). Slaves take open low-wage jobs
  first and stay slaves. The rest become serfs; leftover slaves stay slaves, without work.
- Refused when the province isn't the player's, is in revolt, or is occupied (the build refusals
  `ui.build.notYours`, `ui.build.inRevolt`, `ui.build.occupied`), or the building isn't there.
- The AI never demolishes. Cancelling construction is out of scope.
- Rules in `src/sim/` stay headless: no imports from render, ui, input or app; no `Math.random`.
- Every visible string goes through a key in `content/base/localization/en/ui.yaml`, named in `src/ui/text-keys.ts`.
- TDD: each test is seen failing before its code.
- Ready: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e &&
  pnpm test:e2e`, and `pnpm test:soak`.

## Review Focus

1. **A stale order:** the confirm pop-up is answered after the province's list changed (a load, an event). The
   command names the building as well as its place, and is refused `ui.demolish.gone` when they no longer match.
   It never demolishes the wrong building (Task 1 test).
2. **Twin buildings:** two farms stand in one province; demolishing the second leaves the first and its own staff
   untouched (Task 1 test).
3. **People add up:** population, slaves, and staff plus serfs are the same before and after (Task 1 test).
4. **A building that doesn't work where it stands** (a royal palace outside the capital) takes nobody in, even with
   open jobs (Task 1 test).
5. **Backing out:** Esc or "Keep it" closes the pop-up with the building still standing. The clock stays held while
   the pop-up is open (Task 3 test).

---

### Task 1: The demolish rule and command

**Files:**
- Modify: `src/sim/classes.ts` (add `demolition`)
- Create: `src/sim/demolish.ts`, `src/sim/demolish.test.ts`
- Modify: `src/sim/commands.ts` (union, refusal and apply dispatch), `src/sim/index.ts` (export `./demolish`)
- Modify: `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts` (`ui.demolish.gone`: "That building is no
  longer there.")

**Interfaces:**
- Produces:
  - `demolition(state: GameState, rules: GameRules, province: string, index: number): { here: ProvinceState; moved:
    Staff; idle: Staff }` in `classes.ts`. `here` is the province without the building, with its workers moved;
    `moved` counts who moved, by kind (slaves under `slaves`); `idle` counts who didn't (free workers now serfs,
    slaves without work). Throws if there is no building at `index`.
  - `type DemolishCommand = { type: 'demolish'; province: string; index: number; building: string }`.
  - `isDemolishCommand(command: { type: string }): command is DemolishCommand`.
  - `demolishRefusal(state, rules, country, command): Refusal | null`.
  - `applyDemolish(state, rules, country, command): GameState`.

- [ ] **Step 1: Write the failing tests** in `src/sim/demolish.test.ts`, on the test map (`newGame(rules, 1,
  'north')`, north's capital is `a`) with `withJobs` and `withStaffed` from `test-rules.ts`:
  - `'its workers fill open jobs of their kind in the province, oldest first, and the rest become serfs'`:
    - Rules: `withJobs({ workshop: { middle: 1000 }, artisan_guild: { middle: 1000 }, tax_office: { middle: 500 }
      })`.
    - Province `a`: `['royal_palace', 'tax_office', 'artisan_guild', 'workshop']`, staffed `[{}, { middle: 200 },
      { middle: 900 }, { middle: 1000 }]`.
    - Demolishing index 3 gives buildings `['royal_palace', 'tax_office', 'artisan_guild']`.
    - Staff becomes middle 500 at the tax office (300 moved in, oldest first) and 1,000 at the artisan guild (100
      moved in).
    - `moved.middle` is 400 and `idle.middle` is 600.
  - `'slaves take open low-wage jobs first and stay slaves'`:
    - Rules: `withJobs({ farm: { lowWage: 1000 }, mine: { lowWage: 1000 } })`. Use a province whose terrain allows
      both, or skip placement: `demolition` doesn't check where buildings may stand.
    - Province: `['farm', 'mine']`, staffed `[{ lowWage: 600 }, { slaves: 300, lowWage: 400 }]`, with `slaves` ≥ 300
      in the province.
    - Demolishing index 1 moves the 300 slaves first, then 100 free workers, into the farm's 400 open jobs.
    - `moved` is `{ slaves: 300, lowWage: 100 }` and `idle` is `{ lowWage: 300, slaves: 0 }`.
  - `'a building that does not work where it stands takes nobody in'`: a `royal_palace` (with `withJobs` elites
    1,000, staffed 0) in a province that isn't the capital receives no elites when a building with 500 elite
    workers is demolished there. `idle.elites` is 500.
  - `'twin buildings: demolishing the second leaves the first and its staff'`: `['farm', 'farm']` staffed
    `[{ lowWage: 100 }, { lowWage: 700 }]`, given farm jobs of 1,000. Demolishing index 1 leaves `['farm']` with
    lowWage 800, the first farm's 100 plus the 700 moved in, and `idle.lowWage` 0. The test pins that the survivor's
    staff is index 0's, topped up.
  - `'people add up'`: across the first test, the province's `population` and `slaves` are unchanged, and the
    serfs from `classesOf` rise by exactly `idle.lowWage + idle.middle + idle.elites`.
  - `'demolish is free, instant, and works while paused'`: `applyCommand(s, rules, 'north', { type: 'demolish',
    province: 'a', index: 1, building: 'tax_office' })` is `ok`. Gold and goods stock are unchanged, the building
    is gone in the returned state, and `s.day` is unchanged.
  - `'demolish is refused'`, each with its reason:
    - south's province `c`: `ui.build.notYours`;
    - `a` in revolt: `ui.build.inRevolt`;
    - `a` occupied: `ui.build.occupied` (use the helpers the build-refusal tests in `commands.test.ts` use);
    - index 9: `ui.demolish.gone`;
    - index 1 naming `'farm'` while a tax office stands there: `ui.demolish.gone`.
  - `'a construction under way is untouched'`: with a farm under construction in `a`, demolishing the tax office
    leaves `construction` as it was.

- [ ] **Step 2: Run them to watch them fail**

Run: `pnpm vitest run src/sim/demolish.test.ts`
Expected: FAIL (cannot find `./demolish` / `demolition` is not exported).

- [ ] **Step 3: Implement `demolition` in `src/sim/classes.ts`**

The order, per spec:
1. Take the building's staff `s = staffAt(here, index)`.
2. Walk the other buildings by index, ascending, keeping only those whose rules are known and
   `buildingWorks(state, building, province)`:
   - Into each building's open low-wage jobs (`jobs.lowWage − lowWage − slaves`), move slaves first, then free
     low-wage workers.
   - Then move middle workers into its open middle jobs (`jobs.middle − middle`), and elites into its open elite
     jobs.
3. Remove the building with `removeBuilding`, which keeps the other staff aligned, and return `{ here, moved,
   idle }`.

No `fitStaff` is needed: no one is added.

- [ ] **Step 4: Implement `src/sim/demolish.ts`** after `integration.ts`'s pattern.
  - `demolishRefusal` checks, in order:
    - the province exists and is the country's: `ui.build.notYours`;
    - `revolt`: `ui.build.inRevolt`;
    - `outsideEconomy`: `ui.build.occupied`;
    - `buildings[index] !== command.building`: `ui.demolish.gone`.
  - `applyDemolish` sets the province to `demolition(...).here`.
  - Wire the command into `commands.ts`:
    - add `DemolishCommand` to the `Command` union;
    - `isDemolishCommand` dispatches in `commandRefusal` and `applyChecked`, beside the integration lines.

  `applyCommand`'s existing `fitMerchants` after every command already handles a merchant building going. Add the
  key to `ui.yaml` and `text-keys.ts` as `demolishGone`.

- [ ] **Step 5: Run the tests**

Run: `pnpm vitest run src/sim/demolish.test.ts src/sim/commands.test.ts src/ui/text-keys.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/sim content/base/localization/en/ui.yaml src/ui/text-keys.ts
git commit -m "feat: demolish a building, its workers moving to open jobs of their kind"
```

### Task 2: The Demolish button and its pop-up text

**Files:**
- Modify: `src/ui/economy-view.ts` (the `buildings` view), `src/ui/economy-view.test.ts`
- Modify: `src/ui/ProvincePanel.tsx`, `src/ui/ProvincePanel.test.tsx`
- Modify: `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts`

**Interfaces:**
- Consumes: `demolition`, `demolishRefusal`, `DemolishCommand` (Task 1).
- Produces:
  - `ProvinceEconomyView.buildings.demolish: (DemolishView | null)[]`, one per building, null outside the
    player's provinces.
  - `interface DemolishView { command: DemolishCommand; confirm: string; unavailable: string | null }`.
  - `ProvincePanel` prop `onConfirm?: (question: string, command: Command) => void`, called by the button.

- [ ] **Step 1: Write the failing tests**
  - In `economy-view.test.ts`:
    - `'each building in the player's province offers Demolish, its pop-up saying where its people go'`, using Task
      1's first setup with north the player. `buildings.demolish[3].command` is `{ type: 'demolish', province: 'a',
      index: 3, building: 'workshop' }`.
    - Its `confirm` is exactly `'Demolish the Workshop in <a's name>? It is free, and nothing is refunded. 400
      workers move to other jobs here; 600 become serfs.'`
    - A building with no workers says only the first sentence: a clause whose count is 0 is left out.
    - Left-over slaves add `'; 300 slaves are left without work'` before the full stop.
    - In south's province `demolish` is all null.
    - In north's province in revolt each entry's `unavailable` is the `ui.build.inRevolt` text.
  - In `ProvincePanel.test.tsx`:
    - `'a building's Demolish button asks before demolishing'`: clicking `getByTestId('demolish-3')` calls
      `onConfirm` with the view's `confirm` and `command`.
    - A building whose `unavailable` is set renders the button disabled, with the reason as its tooltip.
    - No `demolish-*` buttons appear when `demolish` entries are null.

- [ ] **Step 2: Run them to watch them fail**

Run: `pnpm vitest run src/ui/economy-view.test.ts src/ui/ProvincePanel.test.tsx`
Expected: FAIL (`demolish` undefined; no `demolish-3`).

- [ ] **Step 3: Implement**
  - **Keys** (English):
    - `ui.demolish.button`: `Demolish`
    - `ui.demolish.confirm`: `Demolish the {building} in {province}? It is free, and nothing is refunded.`
    - `ui.demolish.moved`: `{count} workers move to other jobs here`
    - `ui.demolish.serfs`: `{count} become serfs`
    - `ui.demolish.slavesIdle`: `{count} slaves are left without work`
    - `ui.demolish.yes`: `Demolish`
    - `ui.demolish.no`: `Keep it`
  - **The `confirm` sentence:** the first sentence, then the non-zero clauses joined by `; ` and ending in `.`,
    numbers through `text.number(n, { decimals: 0 })`.
  - **`unavailable`:** the localized `demolishRefusal` text for a command naming the building at that index. The
    refusal is null for a valid building, so it is non-null only in revolt or occupation.
  - **The panel:** each `<li>` of `.building-list` gets a small `<button data-testid="demolish-{i}">` beside the
    staffing, using the build buttons' styles. It is disabled with `title={unavailable}` when unavailable.

- [ ] **Step 4: Run the tests**

Run: `pnpm vitest run src/ui/economy-view.test.ts src/ui/ProvincePanel.test.tsx src/ui/text-keys.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui content/base/localization/en/ui.yaml
git commit -m "feat: a Demolish button beside each building, its pop-up saying where the workers go"
```

### Task 3: One confirm pop-up for any command, and the e2e test

**Files:**
- Modify: `src/ui/App.tsx`, `src/ui/App.test.tsx`
- Modify: `src/ui/ProvincePanel.tsx` (cancel integration calls `onConfirm` too; drop `onCancelIntegration`)
- Create: `tests/e2e/demolish.spec.ts`

**Interfaces:**
- Consumes: `ProvincePanel`'s `onConfirm(question, command)` (Task 2).
- Produces: App state `confirming: { question: string; command: Command; yes: string; no: string } | null`. It
  replaces `cancelling`, and keeps every place `cancelling` held the clock, blocked input and caught Esc.

- [ ] **Step 1: Write the failing tests** in `App.test.tsx`:
  - `'demolishing asks first, holds the clock while it asks, and Keep it changes nothing'`:
    - Select a province of the player's with a building, as the nearest existing App test of the Buildings tab
      does. Open the Buildings tab and click that building's `demolish-{i}`.
    - The dialog shows the view's question. While open, advancing frames leaves the date unchanged.
    - "Keep it" closes it with the building still listed; Esc does the same.
  - `'confirming Demolish removes the building at once'`: after "Demolish", the `.building-list` no longer names it
    and the slots line counts one fewer used.
  - The existing cancel-integration test stays green unchanged. It is the regression check for the merge.

- [ ] **Step 2: Run them to watch them fail**

Run: `pnpm vitest run src/ui/App.test.tsx -t "demolish"`
Expected: FAIL (no `demolish-0` wired to a dialog).

- [ ] **Step 3: Implement**
  - Replace `cancelling` and `cancellingRef` with `confirming` and `confirmingRef` throughout `App.tsx`: the clock's
    `running`, `handleAction`'s Esc, `inert` and `inputBlocked`.
  - The dialog renders `confirming.question`, `yes` and `no`, and on Yes calls `apply(player, confirming.command)`.
  - `ProvincePanel` passes `onConfirm`. The cancel-integration button calls `onConfirm(confirm, { type:
    'cancelIntegration', province })`, and App supplies the integration's yes and no texts for that command.
  - Simplest: `onConfirm` takes the yes and no labels too, or App picks them by `command.type`; the builder picks
    one. Demolish uses `ui.demolish.yes` and `ui.demolish.no`.

- [ ] **Step 4: Write the e2e test** `tests/e2e/demolish.spec.ts`, after `buildings.spec.ts`:
  - `'demolishing the capital's tax office frees its slot at once'`:
    1. `startNewGame`, `selectCapital`, open the Buildings tab.
    2. Read the slots line, click the `demolish-{i}` of a non-palace building (find its index by the list's text).
    3. Confirm with the dialog's "Demolish".
    4. Expect the building gone from `.building-list` and the slots line's used count one lower, all while paused.

- [ ] **Step 5: Run the tests**

Run: `pnpm vitest run src/ui && pnpm build:e2e && pnpm exec playwright test tests/e2e/demolish.spec.ts tests/e2e/integration.spec.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/ui tests/e2e/demolish.spec.ts
git commit -m "feat: one confirm pop-up for demolishing and cancelling an integration"
```

### Task 4: Wiki and docs

**Files:**
- Modify: `content/base/wiki/en/buildings.md` (a `## Demolishing` section linking `wiki:social-classes`)
- Modify: `docs/design/05-buildings.md` (drop "demolishing" from "wait for later phases"; add "As built in Phase
  18d")
- Modify: `docs/design/roadmap.md` (the Phase 18 row: "Four PRs … 18d demolishing buildings (built <day>)")
- Modify: `src/data/content/base-pack.test.ts` only if it pins article text that changed

- [ ] **Step 1:** Write the wiki section, covering:
  - free and instant, nothing refunded;
  - the slot frees at once;
  - workers move to open jobs of their kind in the province, oldest building first, slaves first into low-wage
    work;
  - the rest become serfs;
  - you can't demolish in revolt or occupation;
  - the AI never demolishes.

  Write doc 05's section with the same facts and the spec link.
- [ ] **Step 2: Run the content tests**

Run: `pnpm vitest run src/data/content`
Expected: PASS (links and placeholders check).

- [ ] **Step 3: Commit**

```bash
git add content/base/wiki docs/design
git commit -m "docs: demolishing in the wiki and design docs"
```

### Task 5: Ready

- [ ] **Step 1:** Run the full ready check and the soak (Global Constraints). Expected: all pass. The soak changes
  nothing (the AI never demolishes).
- [ ] **Step 2:** Fix any failure test-first; commit.
