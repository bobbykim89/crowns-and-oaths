# Phase 18g: Insults and Claim Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A country can insult another to break the improve-against-damage stalemate. The AI insults its war
target while souring. The player gets a lower-right card for every claim that concerns them, and for insults.

**Architecture:**

- **The insult** is a new diplomacy command, `insult`. The diplomacy state keeps each insult (insulter,
  insulted, day). Two helpers work out the 6-month block and the 12-month wait from it, and the command checks
  that both the player and the AI pass read them.
- **The cards** are new kinds of the player's headlines (`CountryState.headlines`). The sim writes one where
  each claim or insult happens; the lower-right stack already shows headlines.

**Tech Stack:** TypeScript, Vitest, React, Playwright, Zod (imported from `src/data/zod.ts`).

**Spec:** `docs/superpowers/specs/2026-12-23-phase-18g-relations-design.md`

## Global Constraints

- `src/sim` imports nothing from render, ui, input, app or data, and never calls `Math.random`.
- Tuning is JSON checked by Zod: `"insult": { "cost": 20, "points": 20, "blockMonths": 6, "againMonths": 12 }`
  in `content/base/common/diplomacy.json`.
- Visible text goes through localization keys in `content/base/localization/en/ui.yaml`, each named in
  `src/ui/text-keys.ts`.
- TDD: watch each test fail before writing the code.
- Saves from before this phase load with no insults.
- The daily step stays within noise of master. The timing tests in `base-pack.test.ts` must pass (three are
  known to be flaky under load: rerun them alone).
- Never relax an existing check. If seed 1 still fails the restored late-game check for another reason, stop
  and ask the developer.
- Ready check before any push:
  `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`,
  plus `SOAK=1 pnpm vitest run src/data/content/ai-soak.test.ts --silent=false`.

## Review Focus

1. **An insult on a country already improving toward the insulter.** The improve stops at once, and the AI
   doesn't restart it each think. Pinned in Task 2 and Task 3.
2. **Insulting again between month 6 and month 12.** It is refused even though the block has ended. Pinned in
   Task 2.
3. **An event that only extends a claim already held.** No card. Pinned in Task 4.
4. **A save from 18f** (no `diplomacy.insults`). It loads, and a day runs. Pinned in Task 2.
5. **A faction claim effect naming several countries, the player among them.** One card for the player only.
   Pinned in Task 4.

---

### Task 1: Headlines that name a country, as cards

**Files:**
- Modify: `src/sim/economy-state.ts` (`Headline`), `src/sim/succession.ts` (`headline`), `src/sim/index.ts`
  if it re-exports the type.
- Modify: `src/ui/news-cards.ts` (`headlineLine`), `src/ui/NewsCards.tsx` (click), `src/ui/App.tsx` (wiring).
- Modify: `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml` (under `ui.news`).
- Test: `src/sim/succession.test.ts`, `src/ui/news-cards.test.ts`, `src/ui/NewsCards.test.tsx`.

**Interfaces:**
- Produces:
  ```ts
  export type Headline =
    | { day: number; kind: 'took' | 'retook' | 'lost'; province: string; by: string }
    | { day: number; kind: 'claimJustified' | 'claimGained' | 'justifyingOnUs' | 'claimOnUs'; country: string }
    | { day: number; kind: 'insulted'; country: string; until: number }
  /** A headline without its day: what `headline` takes (an Omit spread over each member of the union). */
  export type HeadlineBody = ...
  export function headline(state: GameState, h: HeadlineBody): GameState // unchanged behaviour
  ```
- Produces, in `src/ui/news-cards.ts`: `headlineLine(game: GameState, rules: GameRules, text: Text, h: Headline): string`
  (gains `rules`, for the insult's date).
- Produces, in `NewsCards` and `NewsStack`: the prop `onShowCountry`. A country headline's card calls it
  instead of `onShowProvince`. `App` passes `openDiplomacyOn`.
- Text keys (English):

  | Key | Text |
  |---|---|
  | `newsClaimJustified` `ui.news.claimJustified` | `Our claim on {country} is justified` |
  | `newsClaimGained` `ui.news.claimGained` | `We gained a claim on {country}` |
  | `newsJustifyingOnUs` `ui.news.justifyingOnUs` | `{country} is justifying a claim on us` |
  | `newsClaimOnUs` `ui.news.claimOnUs` | `{country} now has a claim on us` |
  | `newsInsulted` `ui.news.insulted` | `{country} insulted us: we can't improve relations until {date}` |

- [ ] **Step 1: Write the failing tests.**
  - `news-cards.test.ts`, "a country headline's line names the country": for each of the five kinds, with
    `country: 'aidmir'` (and `until` for `insulted`), `headlineLine` returns the English line above, with
    Aidmir's name. The insult's date is formatted like other dates.
  - `NewsCards.test.tsx`, "clicking a country headline's card shows that country": a `claimOnUs` card's click
    calls `onShowCountry(id, 'aidmir')` and not `onShowProvince`.
  - `succession.test.ts`, "headline keeps a country headline": `headline(state, { kind: 'claimOnUs', country: 'aidmir' })`
    adds `{ day: state.day, kind: 'claimOnUs', country: 'aidmir' }` to the player's headlines.
- [ ] **Step 2: Run them.** `pnpm vitest run src/ui/news-cards.test.ts src/ui/NewsCards.test.tsx src/sim/succession.test.ts`.
  Expected: FAIL, on types or missing keys.
- [ ] **Step 3: Implement.**
  - Widen `Headline`.
  - Narrow on `kind` wherever the code reads `province` (`NewsCards`, any world-log or test helpers that
    `pnpm typecheck` flags).
  - Add the keys.
  - Wire `onShowCountry` through `NewsStack` to `openDiplomacyOn` in `App.tsx`.
- [ ] **Step 4: Run** the same tests and `pnpm typecheck`. Expected: PASS, no type errors.
- [ ] **Step 5: Commit.** `feat: a headline can name a country, and its card opens Diplomacy on it`

### Task 2: The insult

**Files:**
- Modify: `content/base/common/diplomacy.json`, `src/data/content/diplomacy-schemas.ts`,
  `src/data/content/diplomacy-content.ts`, `src/sim/diplomacy-rules.ts` (`DiplomacyRules.insult`).
- Modify: `src/sim/diplomacy.ts` (state and helpers), `src/sim/diplomacy-commands.ts` (command),
  `src/sim/diplomacy-day.ts` (pruning), `src/data/saves/save-file.ts` (`withFieldsAdded`).
- Modify: `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts` (refusals).
- Test: `src/sim/diplomacy.test.ts`, `src/data/saves/save-file.test.ts`, `src/data/content/base-pack.test.ts`.

**Interfaces:**
- Consumes: `headline` with `{ kind: 'insulted', country, until }` (Task 1).
- Produces:
  ```ts
  // diplomacy-rules.ts
  insult: { cost: Fixed; points: Fixed; blockMonths: number; againMonths: number }
  // diplomacy.ts
  export interface Insult { from: string; to: string; day: number }
  DiplomacyState.insults: readonly Insult[]            // startingDiplomacy: []
  /** The day `country` may improve with `other` again, while `other`'s insult blocks it; else null. */
  export function improveBlockedUntil(state: GameState, rules: GameRules, country: string, other: string): number | null
  /** The day `country` may insult `target` again, within the wait since its last insult; else null. */
  export function insultAgainOn(state: GameState, rules: GameRules, country: string, target: string): number | null
  // diplomacy-commands.ts
  | { type: 'insult'; target: string }                  // added to DiplomacyCommand and DIPLOMACY_COMMANDS
  ```
- **Refusals, in this order:**
  1. `targetProblem` (the usual checks).
  2. `ui.diplomacy.atWar`.
  3. `ui.diplomacy.atLimit` (the relationship is 0).
  4. `ui.diplomacy.insultedRecently` with `{ date: String(day) }`. English: `We insulted them recently: again from {date}`.
  5. `ui.diplomacy.notEnoughPower`.
- **Improve refused while blocked:** `ui.diplomacy.insultedUs` with `{ date: String(day) }`. English:
  `They insulted us: we can't make up until {date}`. This comes after the existing checks.
- **Apply:**
  - The insulter pays `cost`.
  - `withRelationChange(-points)`.
  - Drop any running improve from the target to the insulter.
  - Replace any earlier insult entry with the same `from` and `to` by `{ from, to, day: state.day }`.
  - When the target is the player, write the headline `insulted`, with `until` = day + `monthsToDays(blockMonths)`.
- **Pruning:** on the 1st, `diplomacyDay` drops insults whose wait has passed.
- **Schema:** `blockMonths` and `againMonths` are positive integers, and `againMonths >= blockMonths` (the
  anti-goal).

- [ ] **Step 1: Write the failing tests** in `diplomacy.test.ts`:
  - "an insult costs 20 power and drops the relationship by 20, never below 0" (from 50 to 30; from 12 to 0).
  - "an insult stops the target's improve toward the insulter, and the target can't improve for 6 months":
    - Seirone improves toward Aidmir, then Aidmir insults Seirone.
    - Seirone's action is gone.
    - Seirone's improve on Aidmir is refused with `ui.diplomacy.insultedUs` until day + 6 months, and allowed
      the day after.
    - Aidmir may still improve, and Seirone may improve with Leon.
  - "insulting the same country again waits 12 months": refused with `ui.diplomacy.insultedRecently` at 7
    months, allowed at 12.
  - "an insult is refused at war, at 0, and without the power", each with its reason.
  - "insulting the player gives them the insulted headline", with `until`.
  - "insults whose wait has passed are dropped on the 1st".
- [ ] **Step 2: Write the failing tests** in the other two files:
  - `save-file.test.ts`, "a save without insults loads with none": an encoded game with
    `diplomacy.insults` deleted decodes with `insults: []`.
  - `base-pack.test.ts`: the base pack's `rules.diplomacy.insult` is
    `{ cost: fixed(20), points: fixed(20), blockMonths: 6, againMonths: 12 }`.
- [ ] **Step 3: Run them.** `pnpm vitest run src/sim/diplomacy.test.ts src/data/saves/save-file.test.ts src/data/content/base-pack.test.ts`.
  Expected: FAIL.
- [ ] **Step 4: Implement** the rules, state, helpers, command, pruning, save fill-in and keys as above.
  - `withFieldsAdded` keeps its early return for a save that already has everything. It now fills in either
    missing field.
- [ ] **Step 5: Run** the same files, then `pnpm test`. Expected: PASS. Any snapshot or hand-built
  `DiplomacyState` in other tests gains `insults: []`.
- [ ] **Step 6: Commit.** `feat: insulting a country drops the relationship and blocks its improve for 6 months`

### Task 3: The AI insults, and skips a country whose insult blocks it

**Files:**
- Modify: `src/sim/ai-war.ts` (`warMoves`, `shortWants`, `improveTarget`).
- Test: `src/sim/ai-war.test.ts`.

**Interfaces:**
- Consumes: `diplomacyRefusal` with `{ type: 'insult', target }`, and `improveBlockedUntil` (Task 2).

- [ ] **Step 1: Write the failing tests:**
  - "a souring AI insults its war target, then damages it": `warMoves` returns `insult` before the `damage`
    `relationAction`, both on the target.
  - "a souring AI doesn't insult within 12 months of its last insult": with an insult 7 months old, the moves
    have `damage` but no `insult`.
  - "a souring AI without the power for an insult still damages".
  - "an AI blocked by an insult improves someone else":
    - The want partner, or the friend below 70, has insulted it.
    - `improveTarget` picks the next candidate, or nothing.
    - It never issues the blocked improve.
- [ ] **Step 2: Run them.** `pnpm vitest run src/sim/ai-war.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - In the `souring` branch, push `{ type: 'insult', target }` when `diplomacyRefusal` passes it, then the
    damage as today.
  - Filter blocked partners in `shortWants`, and skip blocked friends in `improveTarget`.
  - Update `warMoves`' doc comment.
- [ ] **Step 4: Run** `pnpm vitest run src/sim/ai-war.test.ts src/sim/ai-targets.test.ts src/sim/ai-diplomacy.test.ts`.
  Expected: PASS.
- [ ] **Step 5: Commit.** `feat: the AI insults its war target while souring, and improves elsewhere when insulted`

### Task 4: Cards for claims

**Files:**
- Modify: `src/sim/succession.ts` (a `noteClaim` beside `headline`), `src/sim/war.ts` (`warDay`),
  `src/sim/war-commands.ts` (justifyClaim apply), `src/sim/event-effects.ts` (`claim`),
  `src/sim/great-revolts.ts` (`wake`), `src/sim/ai-stages.ts` (stage change).
- Test: `src/sim/war.test.ts`, `src/sim/war-commands.test.ts`, `src/sim/event-effects.test.ts`,
  `src/sim/great-revolts.test.ts`, `src/sim/ai-stages.test.ts`.

**Interfaces:**
- Produces:
  ```ts
  /**
   * The player's headline for `country`'s new claim on `on`: `claimJustified` or `claimGained` (by `how`)
   * when `country` is the player, `claimOnUs` when `on` is; else `state` unchanged.
   */
  export function noteClaim(state: GameState, country: string, on: string, how: 'justified' | 'gained'): GameState
  ```
- **Where each card comes from:**
  - `warDay`: a justification that finishes → `noteClaim(.., 'justified')`.
  - `justifyClaim` apply: when the target is the player and the country isn't →
    `headline({ kind: 'justifyingOnUs', country })`.
  - Event `claim`: for each target that had no standing claim from that country before →
    `noteClaim(.., 'gained')`.
  - `wake`: `noteClaim(s, from, country, 'gained')`.
  - Stage change: when the country isn't the player, didn't hold an `oldClaim` on the player before the
    change, and holds one after → `headline({ kind: 'claimOnUs', country })`.

- [ ] **Step 1: Write the failing tests**, each asserting the player's new headlines:
  - `war.test.ts`:
    - "the player's finished justification makes the justified card".
    - "an AI's finished justification on the player makes the claim-on-us card".
    - "one between two AI countries makes none".
  - `war-commands.test.ts`:
    - "an AI starting to justify on the player makes the justifying card".
    - "the player's own justifying makes none".
  - `event-effects.test.ts`:
    - "a claim effect makes one gained card per new claim, none for one already held": Seirone's claim on
      Leon twice. The first makes the card; the second, which extends the claim, makes none.
    - "an AI's faction claim covering the player makes one claim-on-us card": the Aidmir event
      `{ kind: 'claim', on: <the player's faction>, every: true }`.
  - `great-revolts.test.ts`: "the player waking a revolt's country gains a claim card on it".
  - `ai-stages.test.ts`:
    - "an AI entering a stage whose claims cover the player's land makes the claim-on-us card".
    - "an AI already holding an old claim on the player makes none".
- [ ] **Step 2: Run them.** `pnpm vitest run src/sim/war.test.ts src/sim/war-commands.test.ts src/sim/event-effects.test.ts src/sim/great-revolts.test.ts src/sim/ai-stages.test.ts`.
  Expected: FAIL.
- [ ] **Step 3: Implement** `noteClaim` and the five calls.
- [ ] **Step 4: Run** the same files, then `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat: the player hears of every claim on them, and of their own, by card`

### Task 5: The Diplomacy panel

**Files:**
- Modify: `src/ui/diplomacy-view.ts`, `src/ui/DiplomacyPanel.tsx`, `src/ui/event-view.ts` (`refusalText`),
  `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`.
- Test: `src/ui/diplomacy-view.test.ts`, `src/ui/DiplomacyPanel.test.tsx`, `src/ui/event-view.test.ts`,
  `tests/e2e/diplomacy.spec.ts`.

**Interfaces:**
- Consumes: the `insult` command, `improveBlockedUntil` and `insultAgainOn` (Task 2).
- Produces:
  - `DiplomacyDetail.insulted: string`: "Insulted: they can't make up until {date}" while the player's insult
    blocks them, else `''`.
  - `theirClaim` reads, in order:
    1. "Claim on us until {date}" (their standing claim);
    2. "Justifying a claim on us";
    3. the old-claim text;
    4. `''`.
  - The action with test id `diplomacy-insult`, shown whether or not an improve or damage runs. Its tooltip
    lines are `Costs {cost} diplomatic power` (the existing `diplomacyCost`) and "Relationship -{points}; they
    can't improve with us for {months} months".
- `refusalText` formats `params.date` as a game date for any reason when the calendar is given, not only war
  refusals.

- [ ] **Step 1: Write the failing tests:**
  - `event-view.test.ts`, "a diplomacy refusal's date reads as a game date".
  - `diplomacy-view.test.ts`:
    - "the insult action costs 20 and says what it does".
    - "it is greyed with the wait's date after an insult".
    - "improve is greyed with the block's date when they insulted us".
    - "the insulted line shows while our insult blocks them".
    - "theirClaim shows their standing claim's date, then justifying, then an old claim".
  - `DiplomacyPanel.test.tsx`, "Insult sits beside Improve and Damage, and beside Stop while one runs".
  - `tests/e2e/diplomacy.spec.ts`, "insulting a country drops the relationship by 20": open Diplomacy on a
    neighbour, read "Relationship N", click `diplomacy-insult`, and expect "Relationship N-20".
- [ ] **Step 2: Run the unit tests.** `pnpm vitest run src/ui/event-view.test.ts src/ui/diplomacy-view.test.ts src/ui/DiplomacyPanel.test.tsx`.
  Expected: FAIL.
- [ ] **Step 3: Implement** the view, panel, keys and `refusalText` change.
- [ ] **Step 4: Run** the same unit tests. Expected: PASS. Then
  `pnpm build:e2e && pnpm exec playwright test tests/e2e/diplomacy.spec.ts`. Expected: PASS. Before the
  implementation, the new e2e test fails on the missing `diplomacy-insult` (see it fail first).
- [ ] **Step 5: Commit.** `feat: the Diplomacy panel insults, and shows blocks and claims on us`

### Task 6: Soak, the developer's save, docs

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`.
- Modify: `docs/design/08-diplomacy.md`, `docs/design/16-ai.md`, `docs/design/roadmap.md`.
- Modify: `content/base/wiki/en/relationships.md`, `content/base/wiki/en/claims.md`.

- [ ] **Step 1: Restore the late-game check.**
  - Rename it "AI wars go on into the late game, and take land, in every seed".
  - Expect `lively.length` to be `SEEDS.length`.
  - Remove the relaxation comment.
- [ ] **Step 2: Add the stalemate check.**
  - In `run`, on each 1st, for every running AI `damage` action, track its pair's relationship.
  - Record, per pair, the longest run of months that it stayed within 2 points of where the run began.
  - **The test,** `seed %i: a relationship an AI damages never sits still for 12 months`: expect every
    pair's longest run to be under 12.
  - **The log:** each seed's insults per insulter, counted by new entries in `state.diplomacy.insults`.
- [ ] **Step 3: Run the soak.** `SOAK=1 pnpm vitest run src/data/content/ai-soak.test.ts --silent=false`.
  - Expected: all pass, including the restored check in every seed.
  - If seed 1 fails for a reason other than the stalemate, stop and ask the developer. Relax nothing.
- [ ] **Step 4: Measure the developer's save.** Use the 18f plan's method (Task 6, Step 3: a scratch test,
  deleted after, decoding `~/.config/crowns-and-oaths/saves/save-aefe915d50c9af6f.crowns`). Run 10 years, and
  list wars, peaces with provinces, stage changes and insults against 18f's run.
- [ ] **Step 5: Docs.**
  - `08-diplomacy.md`: "As built in Phase 18g" (the insult, block and wait, the cards, the panel).
  - `16-ai.md`: the AI's insult, its skipping, and the soak and save numbers.
  - `roadmap.md`: Phase 18's row gains "18g insults and claim cards (built <date>)" and becomes seven PRs.
  - Wiki `relationships.md`: an "Insults" section.
  - Wiki `claims.md`: the cards, and the panel's claims on us.
  - The base-pack test checks every wiki link.
- [ ] **Step 6: Run the ready check** (Global Constraints). Expected: all green.
- [ ] **Step 7: Commit.** `test: the late-game check holds in every seed again, and stalemates are caught; docs for 18g`
