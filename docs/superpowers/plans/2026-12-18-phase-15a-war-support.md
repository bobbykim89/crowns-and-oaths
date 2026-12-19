# Phase 15a: War Support Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wars end: each country's war support wears down at war and a leader at 0 capitulates; a province's value follows its people, infrastructure and buildings, and taking it costs twice what holding it earns; the player sees every war's points and support in a box under the date.

**Architecture:**
- **One new rules file, `src/sim/war-support.ts`,** owns war support: the monthly change by cause, the battle counters, capitulation, and `owedPeace` (a war whose enemy capitulated to the player, waiting for the player's terms). It runs on each 1st in `game.ts`, after `endWarsWithoutLand`.
- **Support lives on each country** (`CountryState.support`), so one value covers all of a country's wars. Casualties are read from the campaign tally (`records`) as the change since the last 1st; war battles won and lost are counted as they end.
- **The weight formula changes in one place,** `provinceWeight` in `ownership.ts`, and now returns Fixed. War points keep their rule (everything occupied is 100); the ×2 lives in a new `provinceCost` in `peace.ts`, which `offerCost` and the peace dialog use.
- **Capitulation reuses the peace machinery:** `peacePoints` reads 100 for the winner of a capitulated war, so `offerProblem`, `peaceAnswer` and the AI's demand all work unchanged. AI winners sign at once; a player winner gets the peace dialog locked open.

**Tech Stack:** TypeScript, React, Vitest, Playwright, Zod (via `src/data/zod.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-18-phase-15-war-interface-design.md`. The sections that apply: Delivery (15a), "Rules: war support and peace (15a)" (all of it), Non-goals, Anti-goals ("A war that can't end", "A peace dialog the player can't escape except by capitulation"), Completion criteria (15a).

**Design sources:** `docs/design/20-update-1.md#war-support-and-capitulation`, `#province-value-in-a-peace`, `#the-war-points-box`; `docs/design/11-battle-and-war.md` (as built in Phase 9c).

## Global Constraints

- **Headless rules:** `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`. No `Math.random`.
- **Fixed-point:** every rule value is Fixed (`src/sim/fixed.ts`, `ONE = 1_000_000`). Never multiply two Fixed values that can reach the millions with `*`: a populous capital's weight times `100_000_000` passes 2^53. Use `ratio`, `mul` and `mulWide`.
- **Data is JSON checked by Zod:** every new number is in `content/base/common/military.json` (`war.support`, `war.weights`, `war.peace.provinceCostTimes`), its schema in `src/data/content/military-content.ts` (`z.strictObject`), its rules type in `src/sim/military-rules.ts`, and its test copies in `src/sim/test-rules.ts` and `src/data/content/test-pack.ts`. Import `z` from `src/data/zod.ts`.
- **Visible text:** every string the player reads is a key in `content/base/localization/en/ui.yaml`, named in `src/ui/text-keys.ts`.
- **TDD:** each test is written and seen to fail before the code that passes it.
- **Spec values (tuning values, copied verbatim):** support starts at 100; at war each 1st: time −0.5, casualties −1 per 1% of maximum manpower lost the month before, occupation −0.1 per 1% of own war weight held by enemies and −0.2 per 1% above 50%, every loss halved while on a side holding +25 points or more in every war it fights, +1 per war battle won and −1 per war battle lost; at peace +5 a month up to 100. Weight `population ÷ 100,000 × (1 + 0.25 × infrastructure) + 0.5 × buildings`, ×2 for the owner's capital, at least 0.5. Province cost ×2. Terms open at 50 points, a stalemate, or the enemy leader's support at 50 or lower. Acceptance factor `(100 − enemy leader's support) ÷ 4`.

## Decisions this plan makes (for the developer to check)

1. **War battles only.** Support's ±1 counts land and naval battles fought between enemies in a war, not battles with rebels or pirates. A battle counts once for each country on its sides, however many wars it touches.
2. **Casualties** are the campaign tally's `soldiers.lostInBattle + soldiers.lostOutside` since the last 1st, over `CountryState.manpower` (the maximum, at least 1 person). Losses fighting rebels count: they are soldiers lost.
3. **The order on a 1st:** every country's change is worked out from the same state, then applied, then capitulations are resolved war by war in the order the wars began.
4. **A player who capitulates** (as leader, or as an ally leaving) gets the existing peace notice, marked `capitulated`, titled "You capitulated to {country}" with the button "Accept". A player whose enemy capitulates gets the existing notice the same way after sending their terms, titled "{country} capitulated".
5. **Clicking a box line when the dialog can't open** opens the Military panel (its war section lists that war); it doesn't scroll to it.
6. **Box colors** are the country's `color` from the content's countries list, the one the political map mode draws.

## Review Focus

1. **A capitulated war while the player is the winner and the clock is held:** the dialog must not close by Esc, the × or the game menu, and the clock must not run; sending a white peace must still be accepted. Pinned in Task 5.
2. **A country that leads one war and follows in another reaches 0:** it capitulates in the one it leads and leaves the other by separate peace on the same 1st, without touching a war that already ended earlier in the loop. Pinned in Task 3.
3. **A populous capital's weight** (2,000,000 people, infrastructure 5, 10 buildings) gives exact war points with no overflow, and occupying everything is still exactly `fixed(100)`. Pinned in Task 1.
4. **A country with 0 maximum manpower that lost soldiers** doesn't divide by zero. Pinned in Task 2.
5. **Both leaders at 0 on the same 1st** end in one white peace, not two peaces or a crash on the second. Pinned in Task 3.

---

### Task 1: Province weight and the doubled peace cost

**Files:**
- Modify: `content/base/common/military.json` (`war.weights`, `war.peace`)
- Modify: `src/data/content/military-content.ts` (schema and `toWarRules`), `src/data/content/test-pack.ts`, `src/sim/test-rules.ts`
- Modify: `src/sim/military-rules.ts` (`WarRules.weights`, `WarRules.peace`)
- Modify: `src/sim/ownership.ts` (`provinceWeight`)
- Modify: `src/sim/war-points.ts` (`provinceValue`, `warPoints`, `sideWeight`)
- Modify: `src/sim/peace.ts` (`provinceCost`, `offerCost`)
- Modify: `src/ui/war-view.ts` (the dialog's province cost)
- Test: `src/sim/war-points.test.ts`, `src/sim/peace.test.ts`, `src/data/content/load-content.test.ts`; existing expectations in `src/sim/war.test.ts`, `src/ui/PeaceDialog.test.tsx`, `src/ui/war-view.test.ts`

**Interfaces:**
- Produces: `WarRules.weights: { perPeople: number; infrastructure: Fixed; perBuilding: Fixed; capitalTimes: number; min: Fixed }` (JSON `{ "perPeople": 100000, "infrastructurePercent": 25, "perBuilding": 0.5, "capitalTimes": 2, "min": 0.5 }`); `WarRules.peace.provinceCostTimes: number` (JSON `2`); `provinceWeight(state, rules, province): Fixed`; `provinceCost(state, rules, war, province): Fixed` in `peace.ts`.

- [ ] **Step 0: Record today's soak figures before any change**

Run: `pnpm test:soak > <workspace>/soak-before.txt 2>&1; tail -40 <workspace>/soak-before.txt`
Expected: PASS. Note in the ledger each seed's war count and longest war (add a temporary `console.log` of `longestWarYears(r)` if the output lacks it, and remove it after). Task 7 compares against these.

- [ ] **Step 1: Write the failing tests** in `src/sim/war-points.test.ts`, replacing "a province's value is its weight over its side's total: capital 4, city 2, else 1":

```ts
test("a province's weight is its people, infrastructure and buildings, doubled for a capital, at least 0.5", () => {
  let s = withProvince(atWar(), 'b', { population: 200_000, infrastructure: 2, buildings: ['farm', 'mine'] })
  // 2 × (1 + 0.5) + 2 × 0.5 = 4
  expect(provinceWeight(s, rules, 'b')).toBe(fixed(4))
  s = withProvince(s, 'a', { population: 100_000, infrastructure: 0, buildings: [] })
  // north's capital: 1 × 2
  expect(provinceWeight(s, rules, 'a')).toBe(fixed(2))
  s = withProvince(s, 'e', { population: 1_000, infrastructure: 0, buildings: [] })
  expect(provinceWeight(s, rules, 'e')).toBe(fixed(0.5))
  // Values stay weight over the side's total: 4 / 6.5.
  expect(provinceValue(s, rules, s.war.wars[0]!, 'b')).toBe(ratio(fixed(4), fixed(6.5)) * 100)
})

test("a populous capital's weight gives exact points, and everything occupied is still 100", () => {
  let s = withProvince(atWar(), 'c', { population: 2_000_000, infrastructure: 5, buildings: Array(10).fill('farm') })
  expect(provinceWeight(s, rules, 'c')).toBe(fixed(100)) // (20 × 2.25 + 5) × 2
  s = withProvince(s, 'c', { occupier: 'north' })
  expect(warPoints(s, rules, s.war.wars[0]!).total).toBe(fixed(100))
})
```

In `src/sim/peace.test.ts`: `test('taking a province costs twice its value', ...)` asserting `provinceCost(s, rules, war, 'e') === 2 * provinceValue(s, rules, war, 'e')` and `offerCost(s, rules, { war: war.id, provinces: ['e'], terms: ['humiliation'] }) === 2 * provinceValue(...) + fixed(15)`.

In `load-content.test.ts` (or wherever the base pack's war rules are pinned): the loaded `war.weights` equal `{ perPeople: 100000, infrastructure: percent(25), perBuilding: fixed(0.5), capitalTimes: 2, min: fixed(0.5) }` and `war.peace.provinceCostTimes` is `2`.

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run src/sim/war-points.test.ts src/sim/peace.test.ts src/data/content/load-content.test.ts`
Expected: FAIL (`provinceWeight` returns 1/2/4; `provinceCost` not exported; the schema rejects the new keys).

- [ ] **Step 3: Implement**

- Data, schema, rules type and both test copies as in Interfaces; `cityInfrastructure`, `province`, `city`, `capital` go.
- `provinceWeight`: `max(min, (roundDiv(population × ONE, perPeople) × (ONE + infrastructure × level) / ONE via mul) + perBuilding × buildings.length) × capitalTimes when it is its owner's capital`. A province with no state weighs `min`.
- `war-points.ts`: sum Fixed weights; a share is `ratio(held, total) * 100` (Fixed points), never `HUNDRED * weight`.
- `peace.ts`: `provinceCost = provinceValue × provinceCostTimes`; `offerCost` sums `provinceCost`.
- `war-view.ts`: the dialog's province `costText` uses `provinceCost`.
- `newCapital` and the AI's `demandOf` keep comparing `provinceWeight`; they need no change beyond types.

- [ ] **Step 4: Update the existing expectations that assumed weights 1/2/4** in `war.test.ts`, `peace.test.ts`, `PeaceDialog.test.tsx` and `war-view.test.ts`. Each new number is computed from the formula with the province's test population (set it with `withProvince` where the old test relied on the weight), and the test's comment says how.

- [ ] **Step 5: Run the whole suite**

Run: `pnpm test > <workspace>/t1.txt 2>&1; tail -20 <workspace>/t1.txt`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -A content/base/common/military.json src
git commit -m "feat(sim): a province's war value follows its people, infrastructure and buildings; taking it costs twice"
```

---

### Task 2: War support and its monthly change

**Files:**
- Create: `src/sim/war-support.ts`, `src/sim/war-support.test.ts`
- Modify: `src/sim/economy-state.ts` (`CountryState.support`, its start), `src/sim/game.ts` (the 1st), `src/sim/battle-day.ts`, `src/sim/naval-battles.ts`
- Modify: data as in Task 1 for `war.support`

**Interfaces:**
- Consumes: `provinceWeight` (Task 1), `pointsFor`/`sideIn`/`warsOf`, `CountryRecord.soldiers` from `records.ts`.
- Produces:

```ts
// war-support.ts
export interface SupportChange { time: Fixed; casualties: Fixed; occupation: Fixed; battles: Fixed; peace: Fixed }
export interface WarSupport {
  value: Fixed
  /** The tally's soldiers lost (in battle and outside) on the last 1st. */
  lostMark: Fixed
  /** War battles won and lost since the last 1st. */
  won: number
  lost: number
  /** The last 1st's change by cause; null before the first 1st. */
  last: SupportChange | null
}
export function startingSupport(rules: GameRules): WarSupport
export function recordWarBattle(state: GameState, winners: readonly string[], losers: readonly string[]): GameState
export function supportChangeOf(state: GameState, rules: GameRules, country: string): SupportChange
export function supportMonth(state: GameState, rules: GameRules): GameState
```

`WarRules.support: { start: Fixed; peaceRecovery: Fixed; timeLoss: Fixed; casualtyLossPerPercent: Fixed; occupationLossPerPercent: Fixed; occupationDoubleAbove: Fixed; winningAt: Fixed; winningLoss: Fixed; battle: Fixed; termsAt: Fixed }`, from JSON `"support": { "start": 100, "peaceRecovery": 5, "timeLoss": 0.5, "casualtyLossPerPercent": 1, "occupationLossPerPercent": 0.1, "occupationDoubleAbove": 50, "winningAt": 25, "winningLossPercent": 50, "battle": 1, "termsAt": 50 }` (`winningLoss` = `percent(50)`, the share of each loss kept). `termsAt` is used in Task 4.

- [ ] **Step 1: Write the failing tests** in `src/sim/war-support.test.ts`, using the `atWar` setup from `war-points.test.ts` (north against south):

- `test('every country starts at 100')`: `newGame(...)` gives `support.value === fixed(100)` for each country.
- `test('a month at war costs 0.5')`: `supportChangeOf` for north with nothing else happening is `{ time: fixed(-0.5), casualties: 0, occupation: 0, battles: 0, peace: 0 }`.
- `test('casualties cost 1 per 1% of maximum manpower lost since the last 1st')`: north `manpower: 10_000`, tally `lostInBattle` raised by `fixed(150)` and `lostOutside` by `fixed(50)` over `lostMark` → `casualties === fixed(-2)`.
- `test('a country with no manpower that lost soldiers counts against 1 person, without dividing by zero')`: `manpower: 0`, lost `fixed(1)` → `casualties === fixed(-100)` and no throw.
- `test('occupation costs 0.1 per 1%, and 0.2 per 1% above 50%')`: weights set so 30% of north's weight is held by south → `fixed(-3)`; 70% → `fixed(-9)`.
- `test('every loss is halved while the side holds +25 points or more in every war')`: north at +30 points with 30% held → `time: fixed(-0.25)`, `occupation: fixed(-1.5)`; with a second war where north is at +10 → not halved.
- `test('a war battle won is +1 and lost −1; a battle with rebels or pirates counts nothing')`: `recordWarBattle(s, ['north'], ['south'])` twice → north `won: 2`, `battles === fixed(2)`; south `battles === fixed(-2)`. A land battle against rebels run through `advanceDay` leaves `won`/`lost` at 0.
- `test('at peace a country gains 5 a month, up to 100')`: value 97 at peace → `peace: fixed(5)`, after `supportMonth` value `fixed(100)`.
- `test('supportMonth applies the change, clamps to 0..100, resets the counters and moves the mark')`: value 1 with −3 → 0; `won`/`lost` 0 after; `lostMark` equals the tally's total; `last` equals the change.
- `test('the 1st runs supportMonth')`: `advanceDay` onto a 1st at war lowers north's value by 0.5.

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run src/sim/war-support.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement**

- Data, schema, rules type, test copies.
- `CountryState.support: WarSupport` (type imported from `war-support.ts`), set by `startingSupport` where `CountryState` starts (`economy-state.ts`, beside `coreTimes: {}`).
- `supportChangeOf`: at peace (`warsOf` empty), only `peace = min(peaceRecovery, 100 − value)`. At war: `time = −timeLoss`; `casualties = −ratio(lost, fixed(max(1, manpower))) × 100 × casualtyLossPerPercent` (`lost` = tally's `lostInBattle + lostOutside − lostMark`); occupation from the share (in Fixed percent) of the country's own `provinceWeight` occupied by any enemy in any of its wars: `−(occupationLossPerPercent × min(share, above) + 2 × occupationLossPerPercent × max(0, share − above))`; when `pointsFor ≥ winningAt` in every war it fights, those three are each `mul(…, winningLoss)`; `battles = battle × (won − lost)`.
- `supportMonth`: changes for all of `rules.countries` from the same state, then each applied (`value` clamped to 0..`start`), `won = lost = 0`, `lostMark` = the tally's total, `last` = the change. Capitulation is Task 3.
- `recordWarBattle`: `won + 1` once for each distinct winner, `lost + 1` once for each distinct loser.
- `battle-day.ts`, after `recordBattleEnd`: when the battle touched any war (`wars.length > 0`), `recordWarBattle` with the winners and losers who fight in one of those wars. `naval-battles.ts` `endBattle`: the same with `warsBetween(state, countries[loser], countries[winner])`.
- `game.ts`: `next = supportMonth(endWarsWithoutLand(next, rules), rules)`.

- [ ] **Step 4: Run the tests and the suite**

Run: `pnpm exec vitest run src/sim/war-support.test.ts && pnpm test > <workspace>/t2.txt 2>&1; tail -20 <workspace>/t2.txt`
Expected: PASS. (Saves are snapshots and refuse other versions, so the new field needs no migration; if a save test pins the state's shape, update it.)

- [ ] **Step 5: Commit**

```bash
git add -A content/base/common/military.json src
git commit -m "feat(sim): war support wears down at war and recovers at peace"
```

---

### Task 3: Capitulation

**Files:**
- Modify: `src/sim/war-support.ts`, `src/sim/war.ts` (`War.capitulated`), `src/sim/peace.ts` (`peacePoints`, `offerProblem` via `war-commands.ts`, `peaceAnswer`, the peace notice), `src/sim/war-commands.ts`, `src/sim/ai-war.ts` (export the demand), `src/sim/succession.ts` (`Notice` 'peace' gains `capitulated?: true`)
- Test: `src/sim/war-support.test.ts`, `src/sim/peace.test.ts`

**Interfaces:**
- Consumes: `supportMonth` (Task 2), `makePeace`, `separatePeace`.
- Produces:

```ts
// war.ts, on War
/** Set while the player leads the side opposite: that side capitulated and the player owes their terms. */
capitulated?: WarSide
// peace.ts
/** `side`'s points in `war`: 100 against a side that capitulated, otherwise `pointsFor`. */
export function peacePoints(state: GameState, rules: GameRules, war: War, side: WarSide): Fixed
// ai-war.ts (renamed from demandOf and exported)
export function peaceDemand(state: GameState, rules: GameRules, country: string, war: War): PeaceOffer | null
// war-support.ts
/** The war whose enemy capitulated to the player, who must now send terms; null for none. */
export function owedPeace(state: GameState): War | null
```

- [ ] **Step 1: Write the failing tests** in `war-support.test.ts` (set `support.value` directly, then run `supportMonth`):

- `test('an AI leader at 0 capitulates: the other AI leader takes its demand and the war ends')`: no player in the war; south (leader) at 0.5 support, north holds e; after `supportMonth` the war is gone and the province north's demand chose is north's.
- `test('a player leader whose enemy capitulates owes terms, and the clock-holding war is owedPeace')`: player north; south at 0 → `war.capitulated === 'defenders'`, `owedPeace(s)?.id === war.id`; `peacePoints(s, rules, war, 'attackers') === fixed(100)`; `peaceAnswer` for a white peace accepts; an offer costing 100 or less is accepted with `how === 'capitulation'`.
- `test('a player leader at 0 signs the winner\'s demand and hears it as a capitulation')`: player south at 0 → the war is gone; the player's pending notice is `{ notice: 'peace', capitulated: true, with: 'north', ... }`.
- `test('an ally at 0 leaves by a separate white peace')`: a three-country war; the ally at 0 is no longer on its side, the war goes on.
- `test('both leaders at 0 end the war in one white peace')`: both at 0 → war gone, `recordWarEnd` 'drawn' for both (tally `wars.drawn` +1 each), no error.
- `test('a country leading one war and following in another capitulates in the first and leaves the second')`.
- `test('the existing capitulation at 100 war points still accepts an offer costing 100 or less')` in `peace.test.ts`.

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run src/sim/war-support.test.ts src/sim/peace.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

- `peacePoints` replaces `pointsFor` in `offerProblem` (opens-at check and the cost cap) and in `peaceAnswer` (the warPoints factor and the capitulation check).
- In `supportMonth`, after applying the changes, resolve each war (in `state.war.wars` order, re-reading each by id since earlier peaces remove wars):
  - both leaders at 0 → `makePeace(s, rules, war.attacker, white)`;
  - one leader at 0 → if the winner leader is the player, set `capitulated` to the loser's side (no peace yet); otherwise set `capitulated`, take `peaceDemand(s, rules, winner, war) ?? white` and `makePeace` with it;
  - then each non-leader at 0 still in the war → `separatePeace(s, rules, country, war.id)`, with a `peace` notice marked `capitulated` when it is the player.
- `makePeace` marks its `peace` notice `capitulated: true` when the war had `capitulated` set (for the player on either side).
- `owedPeace`: the first war with `capitulated` set whose winning side's leader is `state.player`.

- [ ] **Step 4: Run the tests and the suite**

Run: `pnpm exec vitest run src/sim/war-support.test.ts src/sim/peace.test.ts && pnpm test > <workspace>/t3.txt 2>&1; tail -20 <workspace>/t3.txt`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A src
git commit -m "feat(sim): a war leader at 0 support capitulates, an ally at 0 leaves"
```

---

### Task 4: Low support replaces weariness, and opens terms

**Files:**
- Modify: `src/sim/peace.ts` (`PeaceFactor`, `peaceAnswer`; remove `wearinessOf`), `src/sim/war-commands.ts` (`offerProblem`), `src/ui/war-view.ts`, `src/ui/MilitaryPanel.tsx`, `src/ui/text-keys.ts`, `src/sim/ai-war.ts` (`peaceMoves`, `wantsWhitePeace`), `src/sim/ai-rules.ts`, `src/data/content/ai-schemas.ts`, `src/data/content/ai-content.ts`, `content/base/common/ai.json`, `content/base/common/military.json` (remove `weariness`), the military schema and test copies, `content/base/localization/en/ui.yaml` (`ui.war.refusal.notOpen`)
- Test: `src/sim/peace.test.ts`, `src/sim/ai-war.test.ts`, `src/sim/war.test.ts`

**Interfaces:**
- Consumes: `CountryState.support` (Task 2), `peacePoints` (Task 3), `WarRules.support.termsAt`.
- Produces: `PeaceFactor = 'warPoints' | 'terms' | 'armiesStand' | 'capitalHeld' | 'lowSupport'`. `WarRules.weariness` and `AiRules.peace.whiteYears` are gone.

- [ ] **Step 1: Write the failing tests**

- `peace.test.ts`: `test('their low war support adds (100 − support) ÷ 4')`: south (asked) at 20 → factor `{ factor: 'lowSupport', value: fixed(20) }`; at 100 → no `lowSupport` factor; no factor is ever `'weariness'` (a war of 10 years at support 100 has none).
- `war.test.ts` (or wherever `offerPeace` refusals are tested): at +10 points, no stalemate, provinces offered → refused `ui.war.refusal.notOpen` while south's support is 51, allowed (cost permitting) at 50.
- `ai-war.test.ts`: `test('the AI no longer offers white peace just because the war is 5 years old')` — a 6-year war at 0 points, stability 50 → no `offerPeace` move. `test('the AI leader demands when the enemy leader\'s support is 50 or lower')` — at +30 points with south at 40 → an `offerPeace` with provinces.

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run src/sim/peace.test.ts src/sim/ai-war.test.ts src/sim/war.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** as Interfaces says. `offerProblem` refuses `notOpen` when `points < opensAt && !stalemate && enemyLeaderSupport > termsAt`. The refusal's English becomes "Needs {points} war points, a stalled war, or their war support at {support} or lower" (pass `support`). `peaceMoves` demands when `points ≥ demandAt || enemyLeaderSupport ≤ termsAt`. Remove every `weariness`/`whiteYears` use and data entry, including the UI's: `war-view.ts` drops `WarRowView.wearinessText` and the dialog's `'weariness'` case, `MilitaryPanel.tsx` drops `military-war-weariness`, and `ui.war.factor.weariness` leaves `text-keys.ts` and `ui.yaml` (update the UI tests that expected them).

- [ ] **Step 4: Run the suite and the typecheck**

Run: `pnpm typecheck && pnpm test > <workspace>/t4.txt 2>&1; tail -20 <workspace>/t4.txt`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A content src
git commit -m "feat(sim): low war support replaces war weariness and opens peace terms"
```

---

### Task 5: Support in the Military panel and the peace dialog, and the locked dialog

**Files:**
- Modify: `src/ui/war-view.ts` (`WarRowView`, `warSectionView`, `PeaceDialogView`, `peaceDialogView`), `src/ui/MilitaryPanel.tsx`, `src/ui/PeaceDialog.tsx`, `src/ui/App.tsx`, `src/ui/event-view.ts` (the `peace` notice when `capitulated`), `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/ui/war-view.test.ts`, `src/ui/MilitaryPanel.test.tsx`, `src/ui/PeaceDialog.test.tsx`, `src/ui/App.test.tsx`, `src/ui/event-view` tests

**Interfaces:**
- Consumes: `owedPeace`, `SupportChange` (Tasks 2-3).
- Produces: `WarRowView.supportText: string` ("War support: Seirone 72 · Muberk 45", both leaders, ours first) and `supportTooltip: string[]` (the player's `last` change by cause, one line each, "Time −0.5", "Casualties −2", "Occupation −3", "Battles +1", "Peace +5", only the non-zero ones). `PeaceDialogView.supportText: string` ("Their war support: 45") and `locked: boolean`. `PeaceDialog` prop `locked?: boolean`.

- [ ] **Step 1: Write the failing tests**

- `war-view.test.ts`: the row's `supportText` and `supportTooltip` for a set `last`; the dialog's verdict tooltip line "Their war support is low +20" for the `lowSupport` factor; `locked` true for the owed war.
- `MilitaryPanel.test.tsx`: `military-war-support` shows the text.
- `PeaceDialog.test.tsx`: with `locked`, there is no close button and Escape doesn't call `onClose`.
- `App.test.tsx`: with a state where `owedPeace` is a war, the peace dialog shows on render without a click, the clock is held (Space does nothing; the speed control shows held as for a pending event), and the game menu doesn't open on Esc.
- event-view test: a `peace` notice with `capitulated: true` where the player lost is titled "You capitulated to Muberk" with the button "Accept"; where the player won, "Muberk capitulated".

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run src/ui/war-view.test.ts src/ui/MilitaryPanel.test.tsx src/ui/PeaceDialog.test.tsx src/ui/App.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement.** In `App.tsx`, `held` also includes `owedPeace(game) !== null`, and the dialog renders for `state.peaceWar ?? owedPeace(game)?.id` with `locked` when it is the owed war. New keys: `ui.war.support`, `ui.war.supportCause.{time,casualties,occupation,battles,peace}`, `ui.war.theirSupport`, `ui.war.factor.lowSupport`, `ui.notice.peace.capitulatedTitle`, `ui.notice.peace.youCapitulatedTitle`, `ui.notice.peace.accept`.

- [ ] **Step 4: Run the suite**

Run: `pnpm typecheck && pnpm test > <workspace>/t5.txt 2>&1; tail -20 <workspace>/t5.txt`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A content src
git commit -m "feat(ui): war support in the Military panel and peace dialog; a capitulation locks the dialog open"
```

---

### Task 6: The war-points box

**Files:**
- Create: `src/ui/WarPointsBox.tsx`, `src/ui/WarPointsBox.test.tsx`
- Modify: `src/ui/war-view.ts` (`warBoxView`), `src/ui/App.tsx`, the stylesheet that places `.top-bar-time`, `src/ui/text-keys.ts`, `ui.yaml`
- Test: `src/ui/war-view.test.ts`, `src/ui/WarPointsBox.test.tsx`, `tests/e2e/war.spec.ts`

**Interfaces:**
- Produces:

```ts
export interface WarBoxLine {
  war: string
  /** The enemy leader's map color. */
  color: number
  name: string
  /** The player's side's points, signed: "+34". */
  pointsText: string
  /** 'up' above 0, 'down' below, 'even' at 0. */
  trend: 'up' | 'down' | 'even'
  /** "Support 72 / 45": the player's side's leader, then the enemy's. */
  supportText: string
  /** True when clicking opens the peace dialog: the player leads their side. */
  opensPeace: boolean
}
export interface WarBoxView { lines: WarBoxLine[]; moreText: string | null }
export function warBoxView(game: GameState, rules: GameRules, colors: ReadonlyMap<string, number>, player: string, text: Text): WarBoxView | null
```

`WarPointsBox({ view, onOpenPeace, onOpenMilitary })`, `data-testid="war-points-box"`, each line `data-testid="war-points-line"`.

- [ ] **Step 1: Write the failing tests**

- `war-view.test.ts`: null at peace; one line for one war with `pointsText` "+34", `trend` 'up', `supportText` "Support 72 / 45"; five wars → the three with the largest points either way (|−60| before +34) and `moreText` "+2 more".
- `WarPointsBox.test.tsx`: a line with `opensPeace` calls `onOpenPeace(war)` on click, otherwise `onOpenMilitary()`; the points carry class `positive`/`negative` by trend.
- `tests/e2e/war.spec.ts`, in "justify a claim, declare war, occupy a province and take it in a peace": after the war is declared, `war-points-box` is visible with the enemy's name; after the peace it is gone.

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run src/ui/war-view.test.ts src/ui/WarPointsBox.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement.** The colors map is the one `src/render/map-modes.ts:52` builds from the content's countries (the UI already has the content). App renders the box under the top bar's right column while `warBoxView` is not null; `onOpenPeace` dispatches `openPeace`, `onOpenMilitary` opens the Military panel. New keys `ui.warBox.support`, `ui.warBox.more`.

- [ ] **Step 4: Run the unit suite, build the e2e app and run the war e2e**

Run: `pnpm test > <workspace>/t6.txt 2>&1; tail -5 <workspace>/t6.txt && pnpm build:e2e && pnpm exec playwright test tests/e2e/war.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A src tests content
git commit -m "feat(ui): the war-points box under the date"
```

---

### Task 7: The soak's war report

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`

- [ ] **Step 1: Add to the soak's console report** each seed's longest war in years and how many wars ended by capitulation out of all ended wars (count a war as capitulated when the world log's `peace` entry for it follows a 1st where a leader's support was 0, or, simpler, when the war had `capitulated` set or a leader at 0 on its last day; note the method chosen in the ledger). Keep the existing pin: longest war at most 15 years.

- [ ] **Step 2: Run the soak**

Run: `pnpm test:soak > <workspace>/soak-after.txt 2>&1; tail -40 <workspace>/soak-after.txt`
Expected: PASS. If the 15-year pin fails, that is a finding: ledger it as a Ruling with both runs' figures and stop for the developer only if no tuning value in `war.support` fixes it.

- [ ] **Step 3: Write the before and after figures into the ledger** for the final report to the developer.

- [ ] **Step 4: Commit**

```bash
git add src/data/content/ai-soak.test.ts
git commit -m "test(soak): report the longest war and the wars ended by capitulation"
```

---

### Task 8: Wiki and design docs

**Files:**
- Create: `content/base/wiki/en/war-support.md` (topic `army`, order between War points and Peace; keywords: war support, capitulate, capitulation, exhaustion, casualties, occupation, 0, separate peace)
- Modify: `content/base/wiki/en/war-points.md`, `peace.md`, `wars-between-nations.md` (and any article the base-pack test finds that mentions weariness or weights 1/2/4)
- Modify: `docs/design/11-battle-and-war.md` ("As built in Phase 15a"), `docs/design/16-ai.md` ("As built in Phase 15a"), `docs/design/20-update-1.md` (drop "(Proposed)" on what was built), `docs/design/roadmap.md` (Phase 15's row: "15a war support (built 2026-12-18)")
- Test: `src/data/content/base-pack.test.ts` (existing link and placeholder checks)

- [ ] **Step 1: Write the articles** from the spec's rules: the War support article explains each cause with its number, capitulation for leaders and allies, and recovery at peace; War points explains the new weight with one worked example (200,000 people, infrastructure 2, 2 buildings = 4); Peace explains the ×2 cost, when terms open, and replaces the weariness factor with "Their war support is low".

- [ ] **Step 2: Run the base-pack test**

Run: `pnpm exec vitest run src/data/content/base-pack.test.ts`
Expected: PASS (every `wiki:` link resolves).

- [ ] **Step 3: Update the design docs** as Files says. The As-built sections list the Decisions this plan made and every Ruling from the ledger.

- [ ] **Step 4: Run the full ready check**

Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add -A content docs
git commit -m "docs: Phase 15a's war support in the wiki and design docs"
```
