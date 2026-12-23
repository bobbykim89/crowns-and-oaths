# Phase 18e: an AI that never stalls — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** AI countries keep fighting winnable wars for the whole campaign, and every country (the player
included) holds a lasting claim on land it held at the start.

**Architecture:** Old claims are derived from `rules.start.owners` and the scenario claims inside
`hasClaim` (`src/sim/war.ts`), so every war rule and the diplomacy view see them. The AI's target choice
moves to a new `src/sim/ai-targets.ts` that ranks targets and keeps only those *within reach*, with a
discount for a busy target; peacetime recruiting aims at the lead the target needs, and the army budget draws
down gold that has piled up. No new game state.

**Tech Stack:** TypeScript, Vitest, Zod (via `src/data/zod.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-22-phase-18e-living-ai-design.md` (Part 1 only; Part 2 is 18f).

## Global Constraints

- `src/sim/` imports nothing from render, ui, input, app or data, and never calls `Math.random`; a choice
  between equals reads the dice without rolling (`nextFloat(state.dice)`), as `warTarget` does now.
- New numbers are data in `content/base/common/ai.json`, checked in `src/data/content/ai-schemas.ts` and
  read in `ai-content.ts`; import `z` from `src/data/zod.ts`.
- Visible text goes through keys in `content/base/localization/en/ui.yaml`, named in `src/ui/text-keys.ts`.
- Proposed numbers (spec): `reachShare` 0.75, `busyRatio` 0.75, `idleGoldMonths` 24.
- Anti-goals (spec): no constant war, no suicide (never declare below `ratio`, lowered only by the busy
  discount), the player treated by the same rules as anyone; every existing soak check keeps passing.
- TDD: each test fails first for the reason stated, then passes.
- Branch `phase-18/living-ai` (the spec is committed there).

## Rulings taken while planning (from reading the code)

- **Idle gold goes to the army budget, not to buildings or mercenaries.** In the developer's save every
  Kush province already holds 8 buildings (`buildMove` returns null), only three units in the game are
  mercenaries (Dagorian Nomads, Eccitian Legionary, Pirate Mercenary), and the gold piles up because
  `armyBudget` caps army upkeep at a share of income while ignoring the stock (Shvetapur: budget 28, upkeep
  37, 11,090 gold). So the excess gold is drawn down into the budget. The spec left the split to the builder;
  its test (the gold is spent) stands.
- **Old claims show where claims show now:** the diplomacy view's claim line for the player's own claim,
  plus one new line when the selected country holds an old claim on the player. There is no province
  claims display to extend.
- **`neighboursOf` moves to `ai-rules.ts`** (re-exported from `ai-armies.ts`) so `ai-targets.ts` and
  `ai-armies.ts` can import each other's needs without an import cycle.

## Review Focus

1. **The player's own old claim.** Seirone's starting province held by Aidmir: the player may declare with no
   no-claim penalty, justifying a claim is refused as "already claimed", and the panel says "Old claim".
   Pinned in Task 1.
2. **Old claims never pit Federation members or allies against each other.** An old claim on a Federation
   fellow or a country on the same side doesn't make it a target. Pinned in Task 2.
3. **A target nobody can reach stays off the list.** With no armies (`ours` 0) nothing is *within reach*, so
   no relation damage and no claim starts. Pinned in Task 2.
4. **Debt and empty stocks draw nothing down.** Gold below `idleGoldMonths` of upkeep, or negative, adds 0
   to the army budget. Pinned in Task 4.
5. **Speed.** Ranking now weighs each candidate's sides monthly for every country; the base-pack timing
   tests ("… stays fast") must stay within their bounds. Checked in Task 5's full run.

---

### Task 1: Old claims for every country

**Files:**
- Modify: `src/sim/war.ts` (`hasClaim`, new `oldClaim`)
- Modify: `src/ui/diplomacy-view.ts` (`claimText`; new `theirClaim` field)
- Modify: `src/ui/DiplomacyPanel.tsx` (render `theirClaim` beside `claim`)
- Modify: `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts`
- Modify: `content/base/wiki/en/claims.md` (an "Old claims" section)
- Test: `src/sim/war.test.ts`, `src/sim/war-commands.test.ts`, `src/ui/diplomacy-view.test.ts`

**Interfaces:**
- Produces: `oldClaim(state: GameState, rules: GameRules, country: string, on: string): boolean` in
  `src/sim/war.ts` — true while `country` exists and `on` holds a province `rules.start.owners` gave
  `country`, or a province in a region of one of `country`'s `rules.start.claims` (whoever holds it now; the
  `on` of the scenario claim no longer matters). `hasClaim` = justified claim || `oldClaim`.
- Produces: `DiplomacyCountryView.theirClaim: string` ('' or the "old claim on us" line).

- [ ] **Step 1: Write the failing tests** (test map: north starts with a, b, e; south with c)

```ts
// war.test.ts
test('a country holds an old claim on whoever holds land it held at the start, and loses it when it is back', () => {
  let s = newGame(rules, 1, null)
  expect(oldClaim(s, rules, 'south', 'north')).toBe(false)
  s = withProvince(s, 'c', { owner: 'north' })
  expect(oldClaim(s, rules, 'south', 'north')).toBe(true)
  expect(hasClaim(s, rules, 'south', 'north')).toBe(true)
  s = withProvince(s, 'c', { owner: 'south' })
  expect(oldClaim(s, rules, 'south', 'north')).toBe(false)
})

test("a scenario claim's region is claimed from whoever holds it, not only the country first named", () => {
  // rules with start.claims [{ country: 'south', on: 'north', region: <a's region> }], a given to 'east' (withEast)
  expect(hasClaim(s, eastRules, 'south', 'east')).toBe(true)
  expect(hasClaim(s, eastRules, 'south', 'north')).toBe(false) // north holds none of that region now
})

test('land a country took during the game gives it no old claim once lost', () => {
  // a (north's at the start) taken by south, then by east: south has no old claim on east; north does
})

test('a peace wipes justified claims but not old claims', () => { /* hasClaim still true after peace */ })

// war-commands.test.ts
test('justifying a claim on a country the player holds an old claim on is refused as already claimed', () => {
  expect(commandRefusal(s, rules, 'south', { type: 'justifyClaim', target: 'north' })).toBe('ui.war.refusal.claimed')
})
test('declaring on the holder of an old claim costs no no-claim stability', () => {
  // after declareWar: the war is `claimed: true` and south has no `warNoClaim` modifier
})

// diplomacy-view.test.ts
test("the player's old claim reads 'Old claim', and a country's old claim on the player has its own line", () => {
  expect(view.claim).toBe(text.t('ui.diplomacy.claim.old'))
  expect(otherView.theirClaim).toBe(text.t('ui.diplomacy.claim.oldOnUs'))
})
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/sim/war.test.ts src/sim/war-commands.test.ts src/ui/diplomacy-view.test.ts`
Expected: FAIL — `oldClaim` is not exported; the view has no `theirClaim`.

- [ ] **Step 3: Implement `oldClaim`, fold it into `hasClaim`, and the view lines**

Keys (English): `ui.diplomacy.claim.old: Old claim: land we held`, `ui.diplomacy.claim.oldOnUs: They hold an
old claim on us`. `claimText` order: standing claim, justifying, old claim ("Old claim"), scenario claim
("Historical claim" — keep it for a scenario region claim the country holds while the region's holder is the
one first named), else ''. The panel shows `theirClaim` under the claim line with the same wiki link. Wiki
`claims.md`: "Old claims" — what gives one, that they never lapse or end at peace, that they work for every
country including you, and that land conquered during the game gives none. Run `pnpm vitest run
src/data/content/base-pack.test.ts` for links.

- [ ] **Step 4: Run the tests to see them pass**

Run: `pnpm vitest run src/sim/war.test.ts src/sim/war-commands.test.ts src/ui/diplomacy-view.test.ts src/ui/DiplomacyPanel.test.tsx src/data/content/base-pack.test.ts`
Expected: PASS

- [ ] **Step 5: Commit** — `feat: every country holds an old claim on whoever holds land it held at the start`

---

### Task 2: Targets within reach, and the busy discount

**Files:**
- Create: `src/sim/ai-targets.ts` (moved from `ai-war.ts`: `landNeighbours`, `landPath`, `borderWeight`,
  `warTarget`; new reach helpers)
- Modify: `src/sim/ai-war.ts` (re-export `warTarget`, `landNeighbours`; `readyForWar` uses `requiredRatio`
  and `sideStrengths`), `src/sim/ai-rules.ts` (`neighboursOf` moved here), `src/sim/ai-armies.ts`
  (re-export `neighboursOf`)
- Modify: `content/base/common/ai.json` (`"reachShare": 0.75`, `"busyRatio": 0.75`),
  `src/data/content/ai-schemas.ts`, `src/data/content/ai-content.ts`, `AiRules` in `src/sim/ai-rules.ts`,
  `TEST_AI_RULES` in `src/sim/test-rules.ts`
- Test: `src/sim/ai-war.test.ts` (or a new `src/sim/ai-targets.test.ts`)

**Interfaces:**
- Consumes: `hasClaim`, `oldClaim` (Task 1).
- Produces, in `src/sim/ai-targets.ts`:
  - `sideStrengths(state, rules, country, target): { ours: Fixed; theirs: Fixed }` — exactly the sides
    `readyForWar` counts today (warSides plus the asked who would join).
  - `busy(state: GameState, target: string): boolean` — `target` is in any war (the caller has already
    excluded a war with `country`).
  - `requiredRatio(state, rules, country, target): Fixed` — profile `ratio`, times `rules.ai.busyRatio` when
    `busy`.
  - `withinReach(state, rules, country, target): boolean` — `ours > 0 && ours >= reachShare × requiredRatio ×
    theirs`.
  - `warTarget(state, rules, country): string | null` — same eligibility as today, plus: a country `country`
    holds an old claim on counts as a rival (eligible and its score doubled) unless excluded by the existing
    checks (truce, war, same side, Federation, binding treaty, no land path). Among eligible targets, those
    **within reach** only; first those `country` holds any claim on or is justifying one on, best score
    first; else the best score. Ties as today. None within reach → null.
- `AiRules` gains `reachShare: Fixed`, `busyRatio: Fixed`.

- [ ] **Step 1: Write the failing tests** (use `ready()`, `withEast`, `addArmy` as the existing tests do)

```ts
test('a rival too strong to reach is passed over for a weaker one within reach', () => {
  // south rivals north and east; north far stronger (out of reach), east within reach
  expect(warTarget(s, r, 'south')).toBe('east')
})
test('no target within reach: no target, and no relation damage or claim starts', () => {
  expect(warTarget(s, rules, 'south')).toBeNull()
  expect(warMoves(s, rules, 'south').some((m) => m.type === 'relationAction' && m.action === 'damage')).toBe(false)
})
test('a target with a claim being justified stays the target while within reach, over a better-scored one', () => {})
test('within reach is 0.75 of the lead needed: at 0.74 out, at 0.76 in', () => {})
test('a target at war with someone else needs 0.75 of the usual lead to declare on', () => {
  expect(readyForWar(calm, rules, 'south', 'north')).toBe(false)
  expect(readyForWar(busyNorth, rules, 'south', 'north')).toBe(true)
})
test('the holder of land south held at the start is a target even for a profile that attacks only rivals', () => {})
test('an old claim on a Federation fellow or a country on its side makes no target', () => {})
test('with no armies nothing is within reach', () => {})
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/sim/ai-war.test.ts`
Expected: FAIL — the strong rival is still chosen; `readyForWar` ignores the busy target.

- [ ] **Step 3: Move and implement** per the Interfaces block; data and schema for the two numbers; the
  existing `ai-war` tests must keep passing (some may need armies so their target is within reach — adjust
  setups, never the asserted behaviour, and note each in the ledger).

- [ ] **Step 4: Run to see them pass**

Run: `pnpm vitest run src/sim/ai-war.test.ts src/sim/ai.test.ts src/data/content/ai-content.test.ts src/data/content/base-pack.test.ts`
Expected: PASS

- [ ] **Step 5: Commit** — `feat: the AI aims at a target it can beat, and strikes a rival busy elsewhere`

---

### Task 3: Recruiting toward the lead

**Files:**
- Modify: `src/sim/ai-armies.ts` (`recruitMoves`; new `peaceGoal`)
- Test: `src/sim/ai-armies.test.ts`

**Interfaces:**
- Consumes: `warTarget`, `sideStrengths`, `requiredRatio` (Task 2, from `ai-targets.ts`).
- Produces: `peaceGoal(state, rules, country): Fixed` — the strength of its own `country` recruits up to in
  peace: with a target, the larger of `peaceThreat` and `requiredRatio × theirs − (ours − own)` (own =
  `strengthOf([country])`, so allies count as `readyForWar` counts them); without a target, `peaceThreat`.
  `recruitMoves` uses it in place of `peaceThreat` (war still `Infinity`).

- [ ] **Step 1: Write the failing test**

```ts
test('in peace, with a target, the AI recruits past parity toward the lead it needs to declare', () => {
  // south matched with north's strength, north its target within reach: recruitMoves gives a recruit
  expect(recruitMoves(s, rules, 'south').some((m) => m.type === 'recruit')).toBe(true)
  // the same without a target (defensive profile): none
})
```

- [ ] **Step 2: Run to see it fail** — `pnpm vitest run src/sim/ai-armies.test.ts`; Expected: FAIL (no recruit
  at parity).
- [ ] **Step 3: Implement `peaceGoal` and use it.**
- [ ] **Step 4: Run to see it pass** — `pnpm vitest run src/sim/ai-armies.test.ts src/sim/ai.test.ts`; PASS.
- [ ] **Step 5: Commit** — `feat: in peace the AI recruits toward the lead its target needs`

---

### Task 4: Gold that piles up is drawn into the army budget

**Files:**
- Modify: `src/sim/ai-armies.ts` (`armyBudget`)
- Modify: `content/base/common/ai.json` (`"idleGold": { "months": 24, "drawdownMonths": 60 }`), schema,
  `ai-content.ts`, `AiRules` (`idleGold: { months: number; drawdownMonths: number }`), `TEST_AI_RULES`
- Test: `src/sim/ai-armies.test.ts`

**Interfaces:**
- `armyBudget` = today's value + `max(0, gold − idleGold.months × upkeepOf(country)) / idleGold.drawdownMonths`
  (the drawdown is added after the income caps, since it is paid from the stock).

- [ ] **Step 1: Write the failing tests**

```ts
test('gold above 24 months of army upkeep raises the army budget by a 60th of the excess', () => {
  // budget(rich) − budget(same with gold = 24 × upkeep) === (gold − 24 × upkeep) / 60
})
test('no excess, or debt, adds nothing to the army budget', () => {})
test('a rich AI capped by its income recruits once its stockpile is drawn down', () => {
  // upkeep at the income cap, 5,000 gold: recruitMoves gives a recruit
})
```

- [ ] **Step 2: Run to see them fail** — `pnpm vitest run src/sim/ai-armies.test.ts`; FAIL.
- [ ] **Step 3: Implement** the data, schema and drawdown.
- [ ] **Step 4: Run to see them pass** — `pnpm vitest run src/sim/ai-armies.test.ts src/data/content/ai-content.test.ts`; PASS.
- [ ] **Step 5: Commit** — `feat: an AI's piled-up gold is drawn into its army budget`

---

### Task 5: The late game measured, and the docs

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`
- Modify: `docs/design/16-ai.md` ("As built in Phase 18e"), `docs/design/roadmap.md` (Phase 18 row lists
  18e), `content/base/wiki/en/the-ai.md` (targets within reach, busy rivals, old claims; link `claims`)

**Interfaces:**
- `WarSeen` gains `tookLand: boolean`, set when a `peace` log entry for its attacker and defender lists
  provinces.

- [ ] **Step 1: Write the failing soak check**

```ts
test.each(SEEDS)('seed %i: AI wars go on into the late game and take land', (seed) => {
  const r = runOf(seed)
  if (YEARS < 50) return
  const late = [...r.wars.values()].filter((w) => w.since >= r.start + 30 * 365 && w.attacker !== r.state.player)
  expect(late.length).toBeGreaterThanOrEqual(3)
  expect(late.some((w) => w.tookLand)).toBe(true)
})
```

- [ ] **Step 2: Run it on the code before Tasks 2–4 to see it fail**

Run it in a scratch worktree at Task 1's commit:
`git worktree add /tmp/claude-1000/s/169882874739/scratchpad/wt <task-1 sha>`, copy the new test in, run
`SOAK=1 pnpm vitest run src/data/content/ai-soak.test.ts -t "late game"` there, then
`git worktree remove --force` it.
Expected: FAIL on at least one seed (fewer than 3 AI wars from year 30, or none taking land).

- [ ] **Step 3: Run the soak on the branch**

Run: `pnpm test:soak`
Expected: PASS, every existing check included. If an anti-goal check fails (debt, broke armies, wars over
15 years), tune the proposed numbers (`reachShare`, `busyRatio`, `idleGold`) and ledger each change as a
ruling; never relax an existing check without the developer.

- [ ] **Step 4: Measure the developer's save**

A one-off scratch test (deleted after) loading
`~/.config/crowns-and-oaths/saves/save-aefe915d50c9af6f.crowns` through `decodeSave` and running ten years:
list each `warDeclared` and `peace` with provinces. Before (master): two Mercia raids, nothing taken. Record
the after in the ledger and the PR. Expected: wars from Muberk or Kush kingdoms that take land.

- [ ] **Step 5: Docs** — 16-ai "As built in Phase 18e" (the three causes, within reach and its 0.75, the busy
  discount, the drawdown, old claims and the rulings above); roadmap row; wiki `the-ai.md`. Run
  `pnpm vitest run src/data/content/base-pack.test.ts`.

- [ ] **Step 6: Full ready check, then commit**

Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e && pnpm test:soak`
Expected: all pass (the base-pack "… stays fast" timing tests are known to be flaky under load: rerun alone
and note it).
Commit — `test: the soak checks that AI wars go on into the late game; docs for 18e`
