# Phase 8a: Diplomacy — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every country has diplomatic power, and every pair of countries a relationship that starts from the
faction table and drifts back to it. The player improves or damages relationships, opens embassies, proposes
pacts, customs unions, alliances and royal marriages that the other country accepts or refuses by a visible
rule, breaks them at a price, and embargoes rivals. The Diplomacy panel (F), the top bar and the Relationship
map mode (F5) show it all.

**Architecture:** New data (`common/diplomacy.json`, `scenarios/149/relations.json`, the Chief of Exterior in
`common/advisors.json`, trait `diplomacy` in force) becomes `GameRules.diplomacy` and
`GameRules.start.relations` (every pair's starting value and attitude, worked out at load). The state gains
`GameState.diplomacy` (relationships by pair, treaties, running actions) and `CountryState.diplomaticPower`.
A daily step, `diplomacyDay`, refills power, runs improve and damage, and on the 1st drifts relationships and
ends expired or broken treaties; it runs after `dynastyDay` so a crown passing ends a royal marriage the same
day. Player actions are commands. No dice are drawn.

**Tech Stack:** TypeScript, React, PixiJS, Vitest (+ jsdom, Testing Library), Zod (import `z` from
`src/data/zod.ts`), Playwright, pnpm.

**Spec:** [docs/superpowers/specs/2026-12-07-phase-8-diplomacy-trade-design.md](../specs/2026-12-07-phase-8-diplomacy-trade-design.md)
(the 8a goals, "Diplomatic power", "Relationships", "Starting relations", "Treaties", "The acceptance rule",
"The Northern Federation", "UI", "Data", "Testing"). Read it before Task 1. The 7b plan and its code
(`src/sim/dynasty*.ts`, `src/sim/plots.ts`, `src/ui/family-view.ts`) show the patterns this one follows.

## Global Constraints

- **Branch:** `phase-8/diplomacy` (the spec is already committed on it). Commit per task; never push without
  asking the developer.
- **Whole numbers:** every game quantity is a whole number of millionths (`Fixed`); points and percents are
  converted when the data loads (`fixed(30)`, `percent(5)`). Relationships and diplomatic power are `Fixed`
  points.
- **No `Math.random`** in `src/sim/`, and `src/sim/` imports nothing from render, ui, input, app or data.
  Diplomacy draws no dice.
- **Adding the Chief of Exterior** adds a candidate roll per country on the start date and each 1 January, so
  base-content tests that pin a dice outcome may land on new numbers. Change the setup (seed or state), never
  the rule it checks, and ledger each such change as a ruling.
- **A relationship is shown, compared and accepted on as whole points, rounded down** (`wholePoints`): 79.75
  reads 79 and is under an alliance's 80. Stored values keep their millionths.
- **Relationships are clamped to 0..100** by every change: actions, breaking penalties, drift.
- **Visible text goes through localization keys** (`UI_TEXT`, plurals where a number is counted); data keys
  the loader requires (`treaty.<kind>.name`, `country.<id>.name` already exist).
- **A refused command always says why**, and a refusal never changes the state.
- **Every stock's ledger lines add up to its change.** Diplomacy touches no stock in 8a.
- **A change is ready** when `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`,
  `pnpm build:e2e` and `pnpm test:e2e` all pass.

## Decisions this plan makes (for the developer to check)

- **A pair is keyed by its two IDs sorted alphabetically**, joined by `|` (`"leon|seirone"`), so it's found
  from either side.
- **Treaties are one list.** An embassy and an embargo point one way (`from` → `to`); the others are stored
  once, `from` the proposer, and count both ways.
- **Diplomatic power refills before the day's actions run**, so a country with no modifiers can keep exactly
  one improve running forever at 0.5 a day. An action that can't pay its day stops; the panel shows its
  button again (no pop-up).
- **The relationship thresholds count in the acceptance total** (the spec's approved example), so the
  proposal buttons are greyed only by hard reasons: no embassy, no dynasty, already signed, not enough power,
  or "Won't accept".
- **The command checks acceptance before power:** "Won't accept" is the lasting reason; power refills.
- **Three new notices**, one pop-up each: a non-aggression pact ending, a customs union breaking, a royal
  marriage ending. The spec says a royal marriage's end is told "in the coronation notice", but a foreign
  coronation often doesn't pop up (it goes to the chronicle), so the ending gets its own notice.
- **A royal marriage ends the day either ruler who made it leaves the throne** (checked daily against the
  rulers' IDs saved in the treaty).
- **Countries without a ruler** (the Black Forest, Eccitia, the Steppe, the Archipelago Natives) can sign
  everything except a royal marriage. **Empires** are countries whose government is `empire`.
- **Federation members** can't propose or break a defensive pact or customs union with each other ("Fellow
  members of the Federation"); embassies among them are open at the start and work like any embassy.
- **The Diplomacy panel remembers the selected country** in `UiState.diplomacyTarget`, so the province
  panel's "Diplomacy" link opens it on the owner.
- **The Relationship map mode's legend** is a line in its bottom-bar button tooltip ("Red: hostile · yellow:
  neutral · green: friendly"); there is no on-map legend yet.
- **The wiki gains a Diplomacy topic** (after Government) with Diplomacy, Relationships and Treaties.

## Review Focus

1. **Power runs out mid-action:** a country with 0.3 power and an improve running pays nothing, the
   relationship doesn't move, the action stops, and power never goes below 0. (Task 3 test "an action that
   can't pay its day stops, and power never goes below zero".)
2. **Penalties at the edges:** breaking an alliance at relationship 10 leaves 0, not −20; the −5 to everyone
   else clamps the same, and a pair at 100 improving stops at 100. (Task 4 test "breaking a treaty costs 30
   with the partner and 5 with everyone, clamped at 0".)
3. **A fraction short of a threshold:** a relationship of 79.75 shows 79, counts −1 toward an alliance, and
   a customs union at exactly 50 holds while 49.99 breaks on the 1st. (Task 4 tests "acceptance counts whole
   points" and "a customs union breaks below 50 on the 1st, with a notice".)
4. **Odd targets:** proposing to yourself, to an unknown ID, the same treaty twice, a royal marriage with the
   Black Forest or the White Mountain, a defensive pact inside the Federation, breaking what isn't signed:
   each is refused with its reason and the state is unchanged. (Task 4 test "every odd proposal is refused
   with its reason".)
5. **A crown passing:** a royal marriage ends the day either crown passes (death, abdication, election) with
   a notice, and the baseline drops back, so the drift pulls the relationship down from then on. (Task 4
   test "a royal marriage ends when either crown passes".)

---

### Task 1: Diplomacy data

**Files:**
- Create: `src/sim/diplomacy-rules.ts`, `src/data/content/diplomacy-schemas.ts`,
  `src/data/content/diplomacy-content.ts`, `content/base/common/diplomacy.json`,
  `content/base/scenarios/149/relations.json`, `content/base/localization/en/diplomacy.yaml`
- Modify: `src/sim/game.ts` (`GameRules.diplomacy`, `GameRules.start.relations`), `src/sim/index.ts`,
  `src/sim/advisor-rules.ts` (`powerPerStat`), `src/sim/dynasty-rules.ts` (`Trait.diplomacy`, drop it from
  `LATER_TRAIT_EFFECTS`), `src/data/content/schemas.ts` (advisor `powerPercentPerStat`),
  `src/data/content/dynasty-content.ts` (traits), `src/data/content/load-content.ts`,
  `src/data/content/test-pack.ts`, `src/sim/test-rules.ts`, `content/base/common/advisors.json`,
  `content/base/localization/en/ui.yaml` (the exterior advisor's name)
- Test: `src/data/content/load-content.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces (in `src/sim/diplomacy-rules.ts`, exported from `src/sim/index.ts`):

```ts
export const TREATY_KINDS = ['embassy', 'nonAggression', 'defensivePact', 'customsUnion', 'alliance', 'royalMarriage'] as const
export type TreatyKind = (typeof TREATY_KINDS)[number]
export type Attitude = 'friendly' | 'neutral' | 'hostile'
export interface TreatyRules {
  /** Diplomatic power, paid when accepted. */
  cost: Fixed
  /** Whole points the relationship is measured against in the acceptance total. */
  threshold: number
  needsEmbassy: boolean
  /** How long it lasts; null for until broken. */
  years: number | null
}
export interface DiplomacyRules {
  power: { cap: Fixed; start: Fixed; perDay: Fixed; perEmbassy: Fixed }   // perEmbassy a ratio: 5% is 50_000
  driftPerMonth: Fixed
  action: { powerPerDay: Fixed; pointsPerDay: Fixed }
  embassyDiscount: Fixed                                                   // a ratio: 25% is 250_000
  treaties: Readonly<Record<TreatyKind, TreatyRules>>
  customsUnionBreaksBelow: number
  royalMarriageBaseline: Fixed
  embargo: { cost: Fixed; below: number }
  breaking: { partner: Fixed; others: Fixed }                              // −30 and −5 as negative points
  acceptance: {
    attitude: Readonly<Record<Attitude, number>>
    proposerEmbassy: number; targetEmbassy: number; federation: number
    empireAlliance: number; perAlliance: number; embargoed: number
  }
}
/** Two country IDs sorted, joined by "|". */
export type PairKey = string
export function pairKey(a: string, b: string): PairKey
export interface StartRelations {
  /** Every pair of different countries. */
  value: Readonly<Record<PairKey, Fixed>>
  attitude: Readonly<Record<PairKey, Attitude>>
  /** The Northern Federation's members, in rules order. */
  federation: readonly string[]
}
```

- `GameRules` gains `diplomacy: DiplomacyRules`; `GameRules.start` gains `relations: StartRelations`.
- `AdvisorType` gains `powerPerStat: Fixed` (a ratio; data key `powerPercentPerStat`). `Trait` gains
  `diplomacy: Fixed` (a ratio); `LATER_TRAIT_EFFECTS` becomes `['research', 'trade', 'attack', 'defense']`.
- `src/sim/test-rules.ts` gains `TEST_DIPLOMACY_RULES` (the base game's values) and `withEast(edit?)`:
  test rules plus a third country `east` (an empire of culture `test`, no provinces, no starting dynasty),
  with relations north–south 50 neutral, north–east 20 hostile, south–east 70 friendly, and no federation.
  The plain test rules keep two countries (north–south 50, neutral, no federation).
- Data files:
  - `common/diplomacy.json`: `power {cap 100, start 50, perDay 0.5, embassyPercent 5}`, `driftPerMonth 1`,
    `relationAction {powerPerDay 0.5, pointsPerDay 0.25}`, `embassyDiscountPercent 25`, `treaties` (embassy
    30/50; nonAggression 20/50, embassy, 4 years; defensivePact 30/60, embassy; customsUnion 30/60, embassy;
    alliance 50/80, embassy; royalMarriage 20/60, embassy), `customsUnionBreaksBelow 50`,
    `royalMarriageBaseline 15`, `embargo {cost 10, below 30}`, `breaking {partner -30, others -5}`,
    `acceptance {attitude {friendly 10, neutral 0, hostile -20}, proposerEmbassy 5, targetEmbassy 5,
    federation 20, empireAlliance -50, perAlliance -10, embargoed -100}`.
  - `scenarios/149/relations.json`: `factions` (federation: seirone, dagoria, white_mountain, ipiron, sarga;
    kush: the 12 kingdoms; one faction each for aidmir, leon, mercia, muberk, black_forest, eccitia, steppe,
    archipelago_natives), `values {friendly 70, neutral 50, hostile 20}`, `attitudes` (friendly:
    federation–federation, federation–kush, federation–leon, federation–black_forest, leon–black_forest,
    muberk–kush, kush–black_forest; hostile: federation–aidmir, federation–mercia, federation–eccitia,
    aidmir–mercia, aidmir–muberk, aidmir–black_forest, leon–muberk, leon–mercia, mercia–muberk,
    mercia–eccitia, muberk–eccitia; every other pair neutral), `pairs` (seirone–dagoria 75,
    seirone–ipiron 70, seirone–sarga 70, ipiron–white_mountain 55, sarga–white_mountain 55,
    seirone–white_mountain 60), `federation: "federation"`.
- Text keys the loader requires: `treaty.<kind>.name` for each kind and `treaty.embargo.name`.

- [ ] **Step 1: Write the failing loader tests** in `load-content.test.ts`, each loading the test pack with
  one file changed (`testPackWith`) and expecting the problem string:

```ts
test('every country belongs to exactly one faction', …)
  // north in two factions → 'scenarios/149/relations.json: factions: "north" is in more than one faction'
  // south in none → 'scenarios/149/relations.json: factions: "south" is in no faction'
test('relations name known factions and countries', …)
  // attitudes [["north_f", "nowhere"]] → 'scenarios/149/relations.json: attitudes.0.between.1: unknown faction "nowhere"'
  // pairs [{between ["north","x"]}] → 'scenarios/149/relations.json: pairs.0.between.1: unknown country "x"'
test('a pair value is 0 to 100', …) // value 101 → 'pairs.0.value: …'
test('the federation names a faction', …)
test('every treaty needs its English name', …) // 'localization/en: treaty.alliance.name: missing'
test('the rules carry diplomacy and every pair\'s start', () => {
  // rules.diplomacy.treaties.alliance → { cost: fixed(50), threshold: 80, needsEmbassy: true, years: null }
  // rules.start.relations.value[pairKey('north','south')] → fixed(50); attitude 'neutral'
})
test('the exterior advisor and trait diplomacy load', …) // powerPerStat percent(4); negotiator diplomacy percent(20)
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run src/data/content/load-content.test.ts`
Expected: FAIL (unknown file / missing `diplomacy` on the rules).

- [ ] **Step 3: Write the base-pack tests** in `base-pack.test.ts`:

```ts
test('starting relations follow the faction table', () => {
  const { value, attitude, federation } = content().rules.start.relations
  const v = (a: string, b: string) => toNumber(value[pairKey(a, b)]!)
  expect(v('seirone', 'leon')).toBe(70)       // friendly
  expect(v('seirone', 'aidmir')).toBe(20)     // hostile
  expect(v('seirone', 'muberk')).toBe(50)     // neutral
  expect(v('seirone', 'dagoria')).toBe(75)
  expect(v('ipiron', 'white_mountain')).toBe(55)
  expect(v('seirone', 'white_mountain')).toBe(60)
  expect(v('dagoria', 'sarga')).toBe(70)      // other federation pairs
  expect(v('tavrakand', 'himesh')).toBe(50)   // Kush among themselves
  expect(v('steppe', 'aidmir')).toBe(50)
  expect(v('mercia', 'eccitia')).toBe(20)
  expect(attitude[pairKey('seirone', 'dagoria')]).toBe('friendly')
  expect(federation).toEqual(['seirone', 'dagoria', 'white_mountain', 'ipiron', 'sarga'])
  expect(Object.keys(value)).toHaveLength((25 * 24) / 2)
})
test('diplomacy has the spec values', …) // cap 100, start 50, perDay 0.5, embassy 5%, each treaty's cost/threshold, NAP 4 years
test('the chief of exterior is the fourth advisor type', …) // ids interior, treasury, justice, exterior
```

Expected: FAIL (no `relations` on the rules).

- [ ] **Step 4: Implement** the types, `pairKey`, the Zod schemas (`diplomacySchema`, `relationsSchema`), the
  conversion `toDiplomacyRules(file)` and `toStartRelations(file, countries): StartRelations` in
  `diplomacy-content.ts` (pair value = the pair override, else the attitude's value; attitude from the
  factions table, neutral when absent; the table is symmetric, so `between` may be given in either order),
  the checks named in Step 1, the exterior advisor (`{ "id": "exterior", "powerPercentPerStat": 4 }`) with
  its `advisor.exterior.name` text "Chief of exterior", trait `diplomacy` read from `traits.json` (it's
  already there), the test pack's `common/diplomacy.json` and `scenarios/149/relations.json` (factions
  `north_f: [north]`, `south_f: [south]`, no attitudes, `"federation": null`; the schema allows null for a
  scenario without a federation), and the
  English names: Embassy, Non-aggression pact, Defensive pact, Customs union, Alliance, Royal marriage,
  Embargo.

- [ ] **Step 5: Run the data tests**

Run: `pnpm exec vitest run src/data`
Expected: PASS.

- [ ] **Step 6: Typecheck, the full suite, commit**

Run: `pnpm typecheck && pnpm test`
Expected: PASS. A base-content test whose dice moved because of the new advisor type gets a new setup, with a
ruling (see Global Constraints).

```bash
git add -A src content
git commit -m "feat(data): diplomacy rules and every pair's starting relationship load from the content pack"
```

---

### Task 2: Relationships and diplomatic power in the state

**Files:**
- Create: `src/sim/diplomacy.ts`, `src/sim/diplomacy-day.ts`, `src/sim/diplomacy.test.ts`
- Modify: `src/sim/game.ts` (`GameState.diplomacy`, `newGame`, `advanceDay`), `src/sim/economy-state.ts`
  (`CountryState.diplomaticPower`), `src/sim/advisors.ts` (`advisorEffects` gains `power`),
  `src/sim/dynasty.ts` (`rulerEffects` gains `diplomacy`), `src/sim/index.ts`

**Interfaces:**
- Consumes: Task 1's `DiplomacyRules`, `StartRelations`, `pairKey`.
- Produces (in `src/sim/diplomacy.ts`):

```ts
export interface Treaty {
  kind: TreatyKind | 'embargo'
  /** The proposer; for an embassy or embargo, its owner. */
  from: string
  to: string
  since: number
  /** The day it ends by itself; null for never. */
  until: number | null
  /** A royal marriage's two rulers' person IDs, [from's, to's]; null otherwise. */
  rulers: readonly [string, string] | null
}
export interface RelationAction { from: string; to: string; kind: 'improve' | 'damage' }
export interface DiplomacyState {
  relations: Readonly<Record<PairKey, Fixed>>
  treaties: readonly Treaty[]
  actions: readonly RelationAction[]
}
export function relationOf(state: GameState, a: string, b: string): Fixed
/** A relationship as the player reads it and acceptance counts it: whole points, rounded down. */
export function wholePoints(value: Fixed): number
/** The starting value, plus the royal marriage bonus while one stands between them. */
export function baselineOf(state: GameState, rules: GameRules, a: string, b: string): Fixed
/** Two-sided treaties either way; an embassy or embargo only from `a` to `b`; Federation members always have a defensive pact and customs union. */
export function hasTreaty(state: GameState, rules: GameRules, kind: Treaty['kind'], a: string, b: string): boolean
export function isFederation(rules: GameRules, a: string, b: string): boolean
/** The day's refill and its causes, each a Fixed of power a day. */
export function powerGain(state: GameState, rules: GameRules, country: string): {
  base: Fixed; ruler: Fixed; advisor: Fixed; embassies: Fixed; total: Fixed
}
/** `relations` with a's pair to b moved by `change`, clamped to 0..100. */
export function withRelationChange(state: GameState, a: string, b: string, change: Fixed): GameState
```

- `GameState` gains `diplomacy: DiplomacyState`; `CountryState` gains `diplomaticPower: Fixed`.
- `newGame` starts every pair at `rules.start.relations.value`, every country at `rules.diplomacy.power.start`,
  and opens an embassy each way between every two Federation members (`since` the start day).
- `src/sim/diplomacy-day.ts`: `export function diplomacyDay(state: GameState, rules: GameRules): GameState`.
  In this task: refill (every country, capped) and, on the 1st, drift. Task 3 adds the actions, Task 4 the
  treaty endings. `advanceDay` calls it after `dynastyDay`, before `rollEvents`, every day.
- `advisorEffects(...)` gains `power: Fixed` (`powerPerStat x stat`); `rulerEffects(...)` gains
  `diplomacy: Fixed` (the trait's; 0 during a regency or with no dynasty).

- [ ] **Step 1: Write the failing tests** in `src/sim/diplomacy.test.ts` (test rules unless named):

```ts
test('every pair starts at its value, the same from both sides', () => {
  const g = newGame(withEast(), 1, 'north')
  expect(relationOf(g, 'north', 'east')).toBe(fixed(20))
  expect(relationOf(g, 'east', 'north')).toBe(fixed(20))
  expect(g.countries.north!.diplomaticPower).toBe(fixed(50))
})
test('power refills 0.5 a day up to 100', …)
  // runDays 10 → fixed(55); from fixed(99.8), one day → fixed(100)
test('the ruler, the chief of exterior and embassies raise the refill', () => {
  // withRulerTrait(g, 'north', 'negotiator'): +20% → powerGain total fixed(0.6)
  // withAdvisor exterior stat 2: +8% → ruler 0.1 + advisor 0.04 + base 0.5 = fixed(0.64)
  // an embassy north→south: + 5% of 0.5 = 0.025 more
  // a regency: no ruler part
})
test('on the 1st each relationship moves 1 toward its baseline', () => {
  // north–south set to 55 (withRelationChange +5): after the 1st → 54; set to 47.5 → 48.5, never past 50
})
test('Federation members start with embassies both ways and count as pact and union', …)
  // rules with federation [north, south] (withRules): hasTreaty embassy north→south and south→north,
  // defensivePact and customsUnion both ways; isFederation true
```

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm exec vitest run src/sim/diplomacy.test.ts`
Expected: FAIL (`relationOf` not defined).

- [ ] **Step 3: Implement** the state, `newGame`'s start, `powerGain` (base `perDay`; the others are
  `perDay x ratio`; embassies count the country's own open embassies), the refill and the drift in
  `diplomacyDay` (drift skips a pair with an action running either way), and the two effect fields.

- [ ] **Step 4: Run the sim tests, then the full suite**

Run: `pnpm exec vitest run src/sim && pnpm test`
Expected: PASS. Tests that compare whole states (`toEqual(s)`) still pass, since the new fields come from
`newGame`.

- [ ] **Step 5: Commit**

```bash
git add -A src
git commit -m "feat(sim): relationships drift back to their start and diplomatic power refills"
```

---

### Task 3: Improve and damage relationship

**Files:**
- Modify: `src/sim/diplomacy-day.ts`, `src/sim/commands.ts`, `src/sim/diplomacy.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces: `Command` gains
  `{ type: 'relationAction'; target: string; action: 'improve' | 'damage' | 'stop' }`. Refusals
  (`ui.diplomacy.*`): `unknownCountry`, `self`, `alreadyRunning` (the same action already runs), `notRunning`
  (stop with none), `atLimit` (improve at 100, damage at 0). Starting one replaces the other kind on that
  target.

- [ ] **Step 1: Write the failing tests**

```ts
test('improving costs 0.5 power a day and adds 0.25 until 100', () => {
  // command improve on south; runDays 4 → relation fixed(51), power unchanged at fixed(50) (refill 0.5, cost 0.5)
  // relation set to 99.9: next day → 100 and the action is gone
})
test('damaging lowers it until 0; starting one replaces the other', …)
test('an action that can\'t pay its day stops, and power never goes below zero', () => {
  // power set to fixed(0) and the refill zeroed (withRules power.perDay 0): one day → action gone,
  // relation unchanged, power fixed(0)
})
test('the drift waits while an action runs either way', …)
test('relation actions are refused with their reasons', () => {
  // target 'north' → ui.diplomacy.self; 'nowhere' → unknownCountry; improve twice → alreadyRunning;
  // stop with none → notRunning; improve at 100 → atLimit; each refusal leaves the state unchanged
})
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/sim/diplomacy.test.ts`, FAIL
  (unknown command type).

- [ ] **Step 3: Implement** the command and the daily actions (after the refill, in the order of the list;
  pay, then move, then drop the action when it hit its limit or couldn't pay).

- [ ] **Step 4: Run** `pnpm exec vitest run src/sim` — PASS.

- [ ] **Step 5: Commit** — `feat(sim): improve and damage relationships by command`.

---

### Task 4: Treaties, embargoes and the acceptance rule

**Files:**
- Create: `src/sim/treaties.ts`, `src/sim/treaties.test.ts`
- Modify: `src/sim/commands.ts`, `src/sim/diplomacy-day.ts`, `src/sim/succession.ts` (`Notice`),
  `src/sim/index.ts`

**Interfaces:**
- Consumes: Tasks 2-3; `notify` from `succession.ts`; `rules.dynasty.realms` (government).
- Produces (in `src/sim/treaties.ts`):

```ts
export type ProposedTreaty = TreatyKind
export type AcceptanceFactor =
  | 'relationship' | 'attitude' | 'proposerEmbassy' | 'targetEmbassy'
  | 'federation' | 'empireAlliance' | 'alliances' | 'embargoed'
export interface Acceptance {
  /** Non-zero factors in the order above, whole points; `relationship` always listed. */
  factors: readonly { factor: AcceptanceFactor; value: number }[]
  total: number
  accepts: boolean
}
export function acceptance(state: GameState, rules: GameRules, from: string, to: string, treaty: ProposedTreaty): Acceptance
/** The power `from` pays for a one-time action with `to`: 25% off with an embassy there. */
export function oneTimeCost(state: GameState, rules: GameRules, from: string, to: string, base: Fixed): Fixed
/** Why `from` can't propose `treaty` to `to`, payment included; null when they'd sign. */
export function proposalProblem(state: GameState, rules: GameRules, from: string, to: string, treaty: ProposedTreaty): Refusal | null
```

- `Command` gains `{ type: 'propose'; target: string; treaty: ProposedTreaty }`,
  `{ type: 'breakTreaty'; target: string; treaty: ProposedTreaty }` (breaking an `embassy` closes it, free,
  no penalty) and `{ type: 'embargo'; target: string; on: boolean }`.
- Refusals, in this order for `propose`: `unknownCountry`, `self`, `federation` (defensive pact or customs
  union inside the Federation), `already`, `noEmbassy`, `noDynasty` (royal marriage: either has no dynasty,
  or is an order), `wontAccept` (params `{ total: "<signed whole>" }`), `notEnoughPower`. `breakTreaty`:
  `unknownCountry`, `self`, `federation`, `noTreaty`. `embargo` on: `unknownCountry`, `self`, `already`,
  `embargoNeedsLow` (params `{ below: "30" }`), `notEnoughPower`; off: `noTreaty`.
- `Notice` gains `{ notice: 'treatyEnded'; country: string; treaty: 'nonAggression' | 'customsUnion' | 'royalMarriage'; with: string }`,
  queued for the player when the player is either side.
- An accepted proposal pays `oneTimeCost` and adds the treaty (`until` = now + years for a non-aggression
  pact; `rulers` for a royal marriage). Proposing a non-aggression pact while one stands is `already`; it can
  be renewed once it ends.
- `diplomacyDay` gains: daily, royal marriages whose saved rulers no longer both reign end; on the 1st, after
  the drift, non-aggression pacts with `until <= day` end, then customs unions whose relationship's whole
  points are below `customsUnionBreaksBelow` break. Each sends its notice.

- [ ] **Step 1: Write the failing tests** in `src/sim/treaties.test.ts`:

```ts
test('the acceptance total adds up its factors', () => {
  // withEast: south proposes an alliance to east (friendly 70, no embassies):
  // relationship 70 − 80 = −10, attitude +10, empireAlliance −50 → total −50, accepts false,
  // factors [{relationship −10}, {attitude 10}, {empireAlliance −50}]
  // with an embassy each way: +5 +5; east already allied with north: −10
})
test('acceptance counts whole points', () => {
  // relation 79.75 (north–south, friendly attitude set): alliance relationship factor −1, displayed relation 79
})
test('an accepted proposal pays its cost, 25% less with an embassy', () => {
  // north has an embassy with south (accepted at 50 + 0 + 0 = 0 → accepts; pays 30)
  // then a non-aggression pact: pays 15, until = day + 4 years
})
test('every odd proposal is refused with its reason', () => {
  // self → self; 'nowhere' → unknownCountry; embassy twice → already; NAP without embassy → noEmbassy;
  // royal marriage with south (no ruler) → noDynasty; with an order → noDynasty;
  // federation pact → federation; break an alliance not signed → noTreaty; power 10 for an embassy → notEnoughPower;
  // hostile alliance → wontAccept with params { total: '-…' }; each leaves the state unchanged
})
test('breaking a treaty costs 30 with the partner and 5 with everyone, clamped at 0', () => {
  // withEast: a north–south alliance set up directly at relation 10 → break → north–south 0,
  // north–east 20 − 5 = 15
  // closing an embassy changes no relationship
})
test('a non-aggression pact ends after 4 years, with a notice', …)
test('a customs union breaks below 50 on the 1st, with a notice', () => {
  // at exactly 50 it holds; at 49.99 it breaks on the next 1st; notice { treaty: 'customsUnion', with: 'south' }
})
test('a royal marriage raises the baseline while it lasts', () => {
  // withEast (east given a starting dynasty via withRules): north–east marriage → baselineOf 20 + 15 = 35
})
test('a royal marriage ends when either crown passes', () => {
  // crown(s, rules, 'north', 'died') → marriage gone the next diplomacyDay, notice royalMarriage,
  // baseline back to 20, and the next 1st drifts toward 20
})
test('an embargo needs a relationship below 30 and can be lifted for free', …)
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/sim/treaties.test.ts`, FAIL.

- [ ] **Step 3: Implement** `treaties.ts`, the commands and the day's endings. The `attitude` factor reads
  `rules.start.relations.attitude` toward the proposer; `alliances` counts the target's alliances with
  anyone; `empireAlliance` applies to an alliance when either side's government is `empire`.

- [ ] **Step 4: Run** `pnpm exec vitest run src/sim && pnpm test` — PASS.

- [ ] **Step 5: Commit** — `feat(sim): treaties, embargoes and the acceptance rule`.

---

### Task 5: Views: the Diplomacy panel, the top bar, notices, advisors and traits

**Files:**
- Create: `src/ui/diplomacy-view.ts`, `src/ui/diplomacy-view.test.ts`
- Modify: `src/ui/event-view.ts` (`noticePopup` for `treatyEnded`), `src/ui/family-view.ts`
  (`traitBreakdown`: diplomacy is a row now), `src/ui/advisors-view.ts` or wherever the advisor bonus text is
  made (the exterior's "Diplomatic power +8%"), `src/ui/economy-view.ts` (`StatView.id` widens to
  `ResourceId | 'diplomacy'`), `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/ui/diplomacy-view.test.ts`, `src/ui/event-view.test.ts`, `src/ui/family-view.test.ts`

**Interfaces:**
- Consumes: Tasks 2-4.
- Produces (in `src/ui/diplomacy-view.ts`):

```ts
export interface DiplomacyRow {
  country: string
  name: string
  /** Whole points. */
  relation: number
  arrow: 'up' | 'down' | null
  /** Treaty names joined by " · " ("Embassy · Customs union", "Federation", "Embargo"); '' for none. */
  treaties: string
}
export interface DiplomacyAction {
  label: string
  command: Command
  /** The reason it can't be used, or null. */
  disabled: string | null
  /** Lines joined by "\n": the cost, then for a proposal each factor and the verdict, then the reason. */
  tooltip: string
  testId: string
}
export interface DiplomacyDetail {
  country: string
  name: string
  /** "Relationship 72 (baseline 70)". */
  relation: string
  /** "Drifting back to 70: −1 a month", or "Improving: +0.25 a day". */
  drift: string
  actions: readonly DiplomacyAction[]
}
export interface DiplomacyView {
  /** "64/100 (+0.6 a day)". */
  power: string
  rows: readonly DiplomacyRow[]
  selected: DiplomacyDetail | null
}
export function diplomacyView(game: GameState, rules: GameRules, player: string, text: Text, selected: string | null): DiplomacyView
export function diplomacyStat(game: GameState, rules: GameRules, player: string, text: Text): StatView
/** Every other country's relationship with the player in whole points, for the map. */
export function relationShades(game: GameState, rules: GameRules, player: string): ReadonlyMap<string, number>
```

- Rows: every country but the player, by relationship (highest first), ties in rules order.
- Actions on the selected country, in this order and with these test IDs: Improve / Damage / Stop
  (`diplomacy-improve`, `diplomacy-damage`, `diplomacy-stop`; only the ones that apply), then for each
  treaty kind either Propose (`diplomacy-propose-<kind>`) or Break / Close embassy
  (`diplomacy-break-<kind>`), Federation ones omitted, then Embargo or Lift embargo (`diplomacy-embargo`,
  `diplomacy-lift-embargo`).
- The proposal tooltip, for example:

```
Costs 50 diplomatic power
Relationship 72, 80 needed: −8
Friendly at the start: +10
Embassy open: +5
Already allied with 2: −20
Won't accept (−13)
```

- `diplomacyStat`: text "Diplomacy 64/100", change the day's net ("+0.6"), breakdown rows Base, Ruler,
  Chief of exterior, Embassies, Improving and damaging (each running action's −0.5), article `diplomacy`.
- The notice reads, for example: title "Customs union broken", body "Our customs union with Leon has broken:
  relations fell below 50.", button "Very well". Non-aggression pact: "Our non-aggression pact with Leon has
  ended after 4 years. It can be renewed." Royal marriage: "The royal marriage with Leon has ended with the
  passing of the crown."

- [ ] **Step 1: Write the failing view tests** in `diplomacy-view.test.ts` (base content, as Seirone):

```ts
test('the rows list every other country by relationship', () => {
  // rows[0] is dagoria 75 'Federation' … first hostile rows at the end; 24 rows
})
test('the selected country shows its relationship, drift and actions', () => {
  // leon: relation 'Relationship 70 (baseline 70)', drift '' (at baseline) → after improving 4 days,
  // 'Relationship 71 (baseline 70)' and 'Improving: +0.25 a day', arrow 'up' on its row
  // actions' testIds start ['diplomacy-improve', 'diplomacy-damage', 'diplomacy-propose-embassy', …]
})
test('a proposal\'s tooltip lists its factors and verdict', …) // the alliance tooltip above, for leon after an embassy
test('a greyed action says why', …) // embargo on leon → 'Relationship must be below 30'
test('the top bar shows power and its causes', …) // 'Diplomacy 50/100', rows Base +0.5
test('the map shades every other country by relationship', …) // leon 70, aidmir 20, no seirone
```

  and in `event-view.test.ts` "a broken customs union reads as a notice"; in `family-view.test.ts` the
  Negotiator's tooltip row "Diplomatic power +20%" with no muted note.

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/ui/diplomacy-view.test.ts src/ui/event-view.test.ts src/ui/family-view.test.ts`, FAIL.

- [ ] **Step 3: Implement** the views and the text (`ui.diplomacy.*`, `ui.notice.treatyEnded.*`,
  `ui.trait.effect.diplomacy`, the refusals from Tasks 3-4).

- [ ] **Step 4: Run** `pnpm test` — PASS (the English-keys test included).

- [ ] **Step 5: Commit** — `feat(ui): diplomacy, power and treaty notices, as views`.

---

### Task 6: The Diplomacy panel, the top bar, the province link and the Relationship map mode

**Files:**
- Create: `src/ui/DiplomacyPanel.tsx`, `src/ui/DiplomacyPanel.test.tsx`
- Modify: `src/ui/App.tsx`, `src/ui/TopBar.tsx` (a `diplomacy: StatView` prop after stability,
  `stat-diplomacy`), `src/ui/ProvincePanel.tsx` (owner's relationship and a `province-diplomacy` link for a
  foreign owner), `src/ui/ui-state.ts` (`diplomacyTarget: string | null`, `openDiplomacy(state, country)`,
  `'mapMode.relationship' → 'relationship'`), `src/ui/BottomBar.tsx` (the mode enabled, its legend line in
  the tooltip), `src/ui/MapView.tsx` (`relations` prop), `src/render/map-modes.ts` (`'relationship'`,
  `relationshipColor(points)`, `provinceColor`'s relationship branch), `src/render/map-renderer.ts`
  (`setRelations(values, player)`), `src/app/renderer/e2e-hook.ts` if it lists panels, styles
- Test: `src/ui/DiplomacyPanel.test.tsx`, `src/ui/App.test.tsx`, `src/ui/TopBar.test.tsx`,
  `src/ui/ProvincePanel.test.tsx`, `src/ui/ui-state.test.ts`, `src/render/map-modes.test.ts`

**Interfaces:**
- Consumes: Task 5's views.
- Produces: `DiplomacyPanel({ view, onSelect(country), onCommand(command), onClose })` with test IDs
  `diplomacy-panel`, `diplomacy-power`, `diplomacy-row-<id>` (each row a button selecting it),
  `diplomacy-detail`, `diplomacy-relation`, and the action IDs from Task 5. `relationshipColor(points)` uses
  the stability scale (red 0, yellow 50, green 100); the player's own land keeps its country color, unowned
  land grey, sea and wasteland as in other modes.

- [ ] **Step 1: Write the failing component tests**:

```ts
// DiplomacyPanel.test.tsx
test('clicking a row selects the country', …)          // onSelect('leon')
test('an action button sends its command; a greyed one is disabled with its reason', …)
// App.test.tsx
test('F opens the Diplomacy panel; improving Leon moves its arrow', …)
test('the province panel\'s Diplomacy link opens the panel on the owner', …)
// TopBar.test.tsx: 'the top bar shows diplomatic power after stability'
// ui-state.test.ts: 'F5 switches to the relationship map mode'; 'openDiplomacy opens the panel on a country'
// map-modes.test.ts: 'the relationship mode colors by relationship, the player in its own color'
```

- [ ] **Step 2: Run to verify they fail** — `pnpm exec vitest run src/ui src/render`, FAIL.

- [ ] **Step 3: Implement** the components, the wiring (App keeps `diplomacyTarget` in `UiState` and the
  shades memoized on a signature of the relationships' whole points), the renderer method (recolors only
  while the mode shows, as `setStability` does) and the styles.

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint` — PASS.

- [ ] **Step 5: Commit** — `feat(ui): the Diplomacy panel, power in the top bar and the Relationship map mode`.

---

### Task 7: Wiki, docs and the end-to-end test

**Files:**
- Create: `content/base/wiki/en/diplomacy.md`, `relationships.md`, `treaties.md`, `tests/e2e/diplomacy.spec.ts`
- Modify: `content/base/wiki/topics.json` (topic `diplomacy` after `government`) and its English name,
  `content/base/wiki/en/advisors.md` (the Chief of Exterior), `rulers-and-traits.md` (diplomacy in force),
  `src/data/content/base-pack.test.ts` (the article order), `docs/design/08-diplomacy.md` ("As built in
  Phase 8a"), `02-factions.md` (starting relations as built), `06-government.md` (the exterior chief),
  `07-leaders-succession.md` (trait diplomacy in force), `17-ui-controls.md` (the panel, the stat, F5),
  `roadmap.md` (Phase 8: 8a built 2026-12-07)

- [ ] **Step 1: Write the e2e test** `tests/e2e/diplomacy.spec.ts`:

```ts
test('the Diplomacy panel lists the neighbours and opens an embassy', async () => {
  await page.keyboard.press('f')
  await page.getByTestId('diplomacy-row-leon').click()
  await expect(page.getByTestId('diplomacy-relation')).toContainText('70')
  await page.getByTestId('diplomacy-propose-embassy').click()
  await expect(page.getByTestId('diplomacy-row-leon')).toContainText('Embassy')
  await expect(page.getByTestId('stat-diplomacy')).toContainText('20/100')
})
test('improving a relationship raises it as the days pass', async () => {
  // select leon, click diplomacy-improve, x5 and Space; expect diplomacy-relation to contain 71 within 20s
})
```

- [ ] **Step 2: Build and run it**

Run: `pnpm build:e2e && pnpm exec playwright test tests/e2e/diplomacy.spec.ts`
Expected: PASS (the UI was built in Task 6; if it fails, debug the UI, not the test's intent).

- [ ] **Step 3: Write the wiki articles** (Diplomacy: power, its refill and causes, improve and damage;
  Relationships: 0-100, the starting table, drift, the map mode; Treaties: each treaty's cost, threshold and
  effect now and from Phase 9, the acceptance factors, breaking, embargoes, the Federation, royal marriages)
  and update the base-pack article order. Every link and placeholder is checked by the base-pack test.

- [ ] **Step 4: Update the design docs** listed above.

- [ ] **Step 5: Run every check**

Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`
Expected: all PASS.

- [ ] **Step 6: Commit** — `docs: diplomacy, relationships and treaties in the wiki and design docs`.
