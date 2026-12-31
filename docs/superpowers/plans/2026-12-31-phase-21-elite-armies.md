# Phase 21: rich countries field better armies — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** While an AI country is rich it trains its best units, keeps a peacetime army as strong as its strongest land neighbor's, and swaps its weakest regiments for better ones.

**Architecture:** Everything happens in the AI's monthly recruiting, `recruitMoves` in `src/sim/ai-armies.ts`. A new `isRich` reads the treasury and switches on three things there: the order units are tried in, the peacetime goal, and the swap. `think` in `src/sim/ai.ts` issues a swap's two commands as one.

**Tech Stack:** TypeScript, Vitest, Zod (via `src/data/zod.ts`), fixed point (`ONE = 1e6`).

**Spec:** [docs/superpowers/specs/2026-12-30-phase-21-elite-armies-design.md](../specs/2026-12-30-phase-21-elite-armies-design.md)

## Global Constraints

- **Branch:** `phase-21/elite-armies`, from master `980841a`.
- **Headless sim:** `src/sim` imports nothing from render, ui, input, app or data, and never calls `Math.random`.
- **TDD:** write each failing test first and watch it fail.
- **Tuning lives in JSON:** the one new value is `swapSharePercent: 10` in `content/base/common/ai.json`. The rich line is the existing `idleGold.months` (24).
- **No new save fields,** no new player text outside the wiki, no unit's stats, cost or roster changed.
- **The player's country** is unchanged: the AI never thinks for it.
- **A country that isn't rich** recruits exactly as today.
- **Checks:** never relax an existing soak check or speed limit (2.5 s a year). If one fails, stop and ask the developer.
- **E2E** always runs on the virtual screen: `pnpm test:e2e:hidden`, after the unit tests, not beside them.
- **Before any push:** the full ready check, and the soak for seeds 1 to 3. Ask the developer before pushing.
- **Commits** end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. **Only one action left this month:** the swap waits. It never disbands a regiment without recruiting its replacement (Task 3).
2. **A new game before its first month closes:** the bills aren't known yet, so nobody counts as rich (Task 1).
3. **A swap that takes an army's last regiment:** the army is gone, and no commander is sent to it (Task 3).
4. **A regiment that can't be sent home** (in battle, retreating, at sea, on foreign land): it is passed over, and the next weakest goes (Task 3).
5. **A country with no manpower to spare:** the old regiment's men make the new one. If too few come back, nothing is disbanded (Task 3).

---

### Task 1: Rich countries pick their best unit

**Files:**
- Modify: `src/sim/ai-armies.ts` (`armyBudget`, `idleDrawdown`, `recruitMoves`)
- Test: `src/sim/ai-armies.test.ts`

**Interfaces:**
- Consumes: `coalShort(state, rules, country)` from `src/sim/coal.ts`, and `rules.factions.coal.weakUnits`, the units a coal shortage weakens (Battle Engines).
- Produces, in `ai-armies.ts`:
  - `isRich(state: GameState, rules: GameRules, country: string): boolean`: its gold is above `idleGold.months` × its monthly bills. False when `idleGold` is null and before its first month closes (`lastMonth` null).
  - `byBest(a: UnitRules, b: UnitRules): number` (not exported): a sort putting the most attack + defense first, then the dearer.

**Bills** are what `idleDrawdown` already counts: `upkeepOf` plus last month's buildings, advisors, warships, admirals, cargo ships and reparations paid. Move that sum out of `armyBudget` into one function that `armyBudget`, `idleDrawdown` and `isRich` share.

- [ ] **Step 1: Write the failing tests,** using the file's `idle` rules, `earning`, `manned`, `menaced` and `setStock`

```ts
test('a country is rich above 24 months of its bills, not at them', ...)
  // two knights and 2 a month of warships: at 24 × (upkeep + 2) false, one unit of gold above it true
test('nobody is rich before the first month closes, nor when the rules draw nothing down', ...)
  // lastMonth null with 100,000 gold → false; `rules` (idleGold null) → false
test('a rich AI recruits its best unit, a poor one its best value', ...)
  // south menaced by north's ten knights, equipment 20,000: 10,000 gold → 'knight' first; not rich → 'spear' first
test('of two equally strong units a rich AI recruits the dearer', ...)
  // withRules: mage 9 / 8 at 80 gold ties the knight's 17 and comes after it in the roster → 'mage'
test('a rich AI takes the next best unit when it cannot keep the best one supplied', ...)
  // workshops made 10 last month, 10 in stock: the knight's 15 is out of reach → 'mage'
test('a rich AI passes over units that need coal while its coal is short', ...)
  // withRules: south's faction burns coal, weakUnits ['knight']; last month wanted 10, burned 0 → 'mage'; burned 10 → 'knight'
```

- [ ] **Step 2: Run them and watch them fail.** Run: `pnpm vitest run src/sim/ai-armies.test.ts`. Expected: FAIL (`isRich` isn't exported).
- [ ] **Step 3: Implement.** In `recruitMoves`, `choices` sorts by `byBest` while rich, and drops `weakUnits` while rich and short of coal. Otherwise the order stays attack + defense per gold.
- [ ] **Step 4: Run them and watch them pass.** Run the same command. Expected: PASS, with every older test in the file unchanged.
- [ ] **Step 5: Commit** — `feat: a rich AI recruits its best unit`

### Task 2: A bigger army in peace

**Files:**
- Modify: `src/sim/ai-armies.ts` (`peaceGoal`)
- Test: `src/sim/ai-armies.test.ts`

**Interfaces:**
- Consumes: `isRich` (Task 1), and `landNeighbours(state, rules, country): Set<string>` from `src/sim/ai-targets.ts`.
- Produces: `peaceGoal`, same signature. While rich it is never less than the strength of its strongest land neighbor, rival or not.

- [ ] **Step 1: Write the failing tests.** North has no rivals in the test rules. Give it `d`, so it borders south's `c`.

```ts
test('in peace a rich AI arms to match its strongest land neighbor, though it is no rival', ...)
  // south has four knights at c, north none. Rich: north recruits. Not rich: none.
test('a rich AI does not arm against a country it shares no border with', ...)
  // d unowned → none
test('a rich AI with a target still arms to the lead it needs when that is more', ...)
  // peaceGoal is the larger of the two
test('two rich neighbors match each other and stop', ...)
  // both rich, a truce between them, one knight against four. Repeat: each country's recruitMoves applied, its
  // training finished at once, its gold reset. Within 20 rounds neither moves; the strengths are equal;
  // neither stands at its supply limit (or supply, not the goal, is what stopped them).
```

- [ ] **Step 2: Run them and watch them fail.** Run: `pnpm vitest run src/sim/ai-armies.test.ts`. Expected: the first FAILS (no recruits), and so does the last (the strengths differ).
- [ ] **Step 3: Implement** in `peaceGoal`.
- [ ] **Step 4: Run them and watch them pass.** Expected: PASS.
- [ ] **Step 5: Commit** — `feat: a rich AI's peacetime army matches its strongest neighbor's`

### Task 3: Swaps

**Files:**
- Modify: `content/base/common/ai.json`, `src/data/content/{ai-schemas,ai-content,test-pack}.ts`, `src/sim/{ai-rules,test-rules}.ts`
- Modify: `src/sim/ai-armies.ts` (`recruitMoves`), `src/sim/ai.ts` (`unitAt`)
- Test: `src/data/content/ai-content.test.ts`, `src/sim/ai-armies.test.ts`, `src/sim/ai.test.ts`

**Interfaces:**
- Consumes: `isRich`, `byBest` (Task 1), and `militaryCommandRefusal` from `src/sim/military-commands.ts`.
- Produces:
  - `AiRules.swapShare: Fixed`, from `swapSharePercent` (above 0, at most 100). `TEST_AI_RULES` and the test pack use 10%.
  - `swapMove(...)` in `ai-armies.ts` (not exported): `[disbandRegiment, recruit]`, or `[]`.
  - `unitAt` in `ai.ts` also pairs a `disbandRegiment` with the `recruit` right after it.

**The swap,** when rich, not in any war, and `recruitMoves` found nothing to recruit:
- **Room:** its regiments in training number fewer than `max(1, ⌊standing regiments × swapShare⌋)`.
- **The old regiment:** the last by `byBest` of its regiments that are no mercenaries, stand in a province it owns and may be disbanded (`militaryCommandRefusal` null).
- **The new unit:** the first of `choices` that is better than the old by `byBest`, has a province to train in once the old one is gone, and passes the three limits every recruit does (army budget, gold reserve, equipment supply), with the old regiment's gold and equipment upkeep taken off.
- **At most one a think.** With no such unit, nothing is disbanded.

`commanderMoves` then reads the state with the swap applied, so it never picks an army that is gone.

- [ ] **Step 1: Write the failing tests**

```ts
// ai-content.test.ts
test('ai.json gives the share of an army that may be in training for a swap', ...)
  // base pack: rules.ai.swapShare === percent(10); 0 is refused, naming swapSharePercent
// ai-armies.test.ts, south rich at peace with spears at c and 20,000 equipment
test('a rich AI at peace swaps its weakest regiment for its best unit, one a month', ...)
  // a spear and two mages → [disband the spear, recruit a knight]
test('it swaps for a dearer unit of the same strength, and never back', ...)
  // the mage of Task 1's tie test: knight → mage; mage → nothing
test('it swaps only while under a tenth of its regiments, at least one, are in training', ...)
  // 3 regiments: 0 in training swaps, 1 doesn't. swapShare 50%, 4 regiments: 1 swaps, 2 doesn't.
test('it does not swap while poor, at war, or with something to recruit', ...)
test('a swap passes over mercenaries, and regiments in battle, retreating or on foreign land', ...)
  // each beside a mage that may go → the mage goes; alone → []
test('with no men to spare, the old regiment makes the new one', ...)
  // manpowerPool 0: 1,000 soldiers → a swap; 400 left in it → []
test('it keeps its old regiment when no better one can be kept', ...)
  // no equipment → []
test('no commander is sent to an army its swap emptied', ...)
  // army-1 one spear, army-2 two mages, neither led, one idle commander → assigned to army-2
// ai.test.ts, through think
test('a swap happens whole or not at all', ...)
  // actionsPerMonth 1: the same regiments, nothing in training. 2: a spear fewer and a knight in training.
```

- [ ] **Step 2: Run them and watch them fail.** Run: `pnpm vitest run src/sim/ai-armies.test.ts src/sim/ai.test.ts src/data/content/ai-content.test.ts`. Expected: FAIL. The `actionsPerMonth` 1 case passes until `swapMove` exists, so write `swapMove` before the change to `unitAt`, and watch that case fail between the two.
- [ ] **Step 3: Implement,** in that order.
- [ ] **Step 4: Run the whole suite,** speed tests included. Run: `pnpm test && pnpm typecheck && pnpm lint`. Expected: PASS. If a speed test fails, profile first. If it still fails, stop and ask.
- [ ] **Step 5: Commit** — `feat: a rich AI swaps its weakest regiments for better ones`

### Task 4: The soak and the measurements

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`

- [ ] **Step 1: Add the prints:** for each seed, in years 20 and 40, every country's provinces, gold, and regiments by unit.
- [ ] **Step 2: Add the check,** skipped when `YEARS < 40`:

```ts
test.each(SEEDS)('seed %i: in year 40 the Steppe fields at least 20 regiments of cataphracts', ...)
```

- [ ] **Step 3: Watch it fail on today's rules.** In a separate worktree of master with this soak file, run seeds 1 to 3 side by side, one process a seed. Expected: the new check FAILS in every seed. Its prints are the "before" figures.
- [ ] **Step 4: Run it on this branch** the same way. Expected: every check PASSES. "Every faction with stages reaches its second stage in some seed" needs only one of the three processes to pass.
- [ ] **Step 5: Measure seeds 1 to 10,** 40 years, on master and on this branch, with a script outside the repo. The spec's figures came from a prototype that lacked the coal rule and could disband without recruiting, so both sides are measured again. Targets, on average over the ten seeds in year 40:
  - the Steppe's gold is under half of master's;
  - Leon and Mercia each hold at least 90% of the provinces they hold on master.
- [ ] **Step 6: Act on the result.** Record each change and its figures in the ledger.
  - **Steppe's gold or cataphracts off target:** tune `swapSharePercent` only.
  - **Leon or Mercia under 90%:** limit Task 2's goal to countries that never declare war, with a test first, and measure again. Still under: stop and ask the developer.
  - **An existing check fails:** stop and ask the developer.
- [ ] **Step 7: The developer's save, ten years on,** on master and on this branch, read-only and from outside the repo: each rich country's regiments by unit, and its gold.
- [ ] **Step 8: Commit** — `test: the soak checks that the Steppe fields cataphracts`

### Task 5: Wiki and docs

**Files:**
- Modify: `content/base/wiki/en/the-ai.md` ("Armies"), `docs/design/{10-units,16-ai,roadmap}.md`, the spec (approved 2026-12-31, and the figures Task 4 measured)

- [ ] **Step 1: Write them:**
  - **Wiki:** a country with over two years of its bills in gold trains its best units instead of its best value, matches its strongest neighbor's army in peace, and replaces its weakest regiments one a month. One without buys the most strength for its gold.
  - **Doc 16:** "As built in Phase 21" with the rules, `swapSharePercent` and the ten-seed figures. The "Recruiting" bullet points to it.
  - **Doc 10:** one paragraph saying which units the AI picks, linking to doc 16.
  - **Roadmap:** a Phase 21 row, "before 20b", and Phase 21 in the flowchart between 20 and 19.
- [ ] **Step 2: Check them.** Run: `pnpm vitest run src/data/content/base-pack.test.ts && pnpm format:check`. Expected: PASS.
- [ ] **Step 3: The full ready check.** Unit tests, static checks and builds first, then `pnpm test:e2e:hidden`. Expected: all PASS.
- [ ] **Step 4: Commit** — `docs: how a rich country arms`

---

After Task 5: the whole-branch review by a fresh reviewer on the most capable model, one fix pass with each fix RED→GREEN, then the measurements and the rulings go to the developer. Ask before pushing.
