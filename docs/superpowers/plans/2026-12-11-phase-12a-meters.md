# Phase 12a: Meters, Muberk and Mercia Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the shared faction machinery (factions, meters, bands, the new event tools, dormant countries,
great revolts, the Faction panel) and on it Muberk's Balance of Power and Mercia's Merchant Council.

**Architecture:** Factions and meters are data (`content/base/common/factions.json`) checked by Zod. A country's
meters live in its state; a monthly step on the 1st moves the player's by drift and registered inputs, and
fires registered triggers. Band effects name stats from one registry shared with research; each formula that
reads a research bonus gains a faction term beside it (`factionBonus`), and its breakdown a faction line. Events
and decisions gain the conditions and effects Muberk and Mercia use. A great revolt raises several provinces
together and, unbeaten, gives them to a dormant country that wakes.

**Tech Stack:** TypeScript, React, Vitest, Playwright, Zod (via `src/data/zod.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-11-phase-12-faction-mechanics-design.md` (Intent; Decided; the shared
machinery; Muberk; Mercia; UI; Data; Non-goals; Anti-goals; Testing; Names still open). Builds on Phases 1-11
(11b merged as PR #33).

## Global Constraints

- `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`; rules take
  their data as arguments; randomness only through `src/sim/dice.ts`.
- Every number is a tuning value in `content/base/` (`common/factions.json` unless named), never in code.
  Amounts are `Fixed` (millionths); meter values are Fixed points (50 is 50_000_000).
- Every string the player reads is a localization key in `content/base/localization/en/` named in
  `src/ui/text-keys.ts`; faction, meter, band, dormant-country and event texts included.
- Zod: `import { z } from '../zod'`. TDD: each step's test is written and seen to fail before the code.
- **Player only (spec):** only the player's country runs its meters, inputs and triggers; other countries keep
  their start values, frozen, and their bands give nothing. Every Muberk and Mercia event and decision carries
  the `isPlayer` condition.
- **Anti-goals (spec):** no meter that only shows a number; no number a meter changes without its line in the
  tooltip; no change to the base game's starting gold; no great revolt in a reasonable player's first five
  years; no text in code.
- **Balance of Power** (0 Patriarch – 100 Emperor, start 50), bands by their lower edge, each running to the
  next band's edge; a sliding effect goes from its first amount at its edge to its second at the next edge:
  - from 0: none (civil war zone);
  - from 15: stability +15 → +5, attack and defense −10% → +5%;
  - from 40: stability +5, attack and defense +5%;
  - from 60: stability +5 → −10, attack and defense +5% → +15%;
  - from 85: stability −10, attack and defense +15%.
  - Civil war when the value is above 85 (the Patriarch's faction rises) or below 15 (the Emperor's).
  - `eventLean` 0.5 a month for 24 months toward the side an event favors; `warLean` +0.5 a month while at war
    after Restore the Empire.
- **Merchant Council power** (1-100, start 55), drift +0.2 a month, `perActiveTradeRoute` +0.05, `raids` +1 per
  raid operation that took something that month. Bands: from 1: trade income −20%; from 30: none; from 70: trade
  income +20%, and −10% more while at war.
- **Great revolt:** rebels 1 regiment per 10,000 people as today; a civil war adds a third of each player army's
  regiments (rounded down, at least one from any army of three or more), joining the risen province nearest the
  army; a province whose rebels are beaten returns as today (+5 local stability for 12 months); the revolt is
  beaten when none is left; after 6 months the provinces still risen go together to the dormant country.

## Decisions this plan makes (for the developer to check)

1. **`factionBonus(state, rules, country, stat)` sits beside `researchBonus`** at each formula, not merged into
   it, so each breakdown shows "Research" and the meter's own line ("Balance of Power +8%") separately. 12a
   hooks `army.attack`, `army.defense` (the battle bracket), `stability.target` (a stability cause) and
   `trade.income` (a term in `tradeBonus`, so it scales tariffs: trade gold from selling goods is a price, not
   income).
2. **Regional meters wait for 12b**, their first user (Aidmir's legitimacy). 12a builds `scope: 'country'` only,
   and only the conditions and effects Muberk and Mercia use: the rest (`ownsRegion`, `treaty` sign, `task`,
   `slaves`, the `greatRevolt` effect) land with their first user.
3. **Event options may carry conditions** with a blocked-reason key: a blocked option shows greyed with its
   reason. This makes "the Council can't be refused" one event with a greyed Refuse, not two events.
4. **Absolute gold:** the `gold` effect gains `amount` (negative takes), counted in the upfront cost, for the
   decisions' 100, 200 and 300 gold.
5. **Held bonuses:** a `bonus` effect adds a permanent stat bonus to the country (`faction.bonuses`), summed by
   `factionBonus`. Restore the Empire's +10% attack uses it.
6. **Leans are meter state:** `meter` effects may start a lean (`perMonth`, `months`); a newer lean replaces
   the older. The Crown's Ambition doubles the Council's drift as a lean of +0.2 for 60 months.
7. **Triggers are a code registry** named in data: `civilWar` (above or below, with the rising cause) and
   `event` (fire a named event with a monthly chance while conditions hold: Mercia's "end the war" order at
   1-in-6 while at war with Council 70+).
8. **Dormant countries are ordinary countries with no provinces at the start** (`dormant: true` in
   `countries.json`, in `rules.countries`). Waking gives one provinces, armies and, if it has none yet, a
   founded dynasty. A woken country that is conquered is simply dormant again.
9. **Peacetime raids** go through one `mayRaid(state, rules, raider, owner)`: at war, or the raider's faction
   has `raidsAtPeace` and no treaty but an embassy joins them. Each raid operation records the countries it
   took from this month; on the 1st each victim at peace loses 2 relation per operation and the Council's
   `raids` input counts the operations that took anything; then the records clear.
10. **Playing Muberk or Mercia** before Phase 14's faction select: set `defaultCountry` in
    `scenarios/149/scenario.json`. No code; the e2e test does the same in a copied content folder.
11. **Names:** the Patriarch, the two civil-war factions ("The Patriarch's Faction", "The Emperor's Faction")
    ship as placeholders in `localization/en/`.
12. **Faction panel hotkey: B.** No letter it could take is free of meaning; B is unused.
13. **The e2e checks the Faction panel, not a battle tooltip:** no e2e test opens a battle's power tooltip today;
    the battle line ("Balance of Power +5%") is pinned by `battle-view.test.ts` in Task 2, and the e2e checks the
    same effect in the panel ("Attack +5%"). The spec's Testing names the battle tooltip.

## Review Focus

1. **A civil war while already at war:** the defectors leave armies that are in battle or besieging. Expected:
   a regiment in a battle defects after the battle ends that day, not mid-battle; the war goes on. Test in Task 4.
2. **A meter at its clamp with a lean still running:** Balance at 100 with an Emperor lean. Expected: it stays
   at 100 and the civil war fires once, not every month. Test in Task 2 (clamp) and Task 5 (one rising).
3. **A woken country with no capital or ruler on the next day's steps** (stability, manpower, events, the
   diplomacy panel). Expected: the day runs and its provinces' capital is the first of them by path. Test in
   Task 4.
4. **Council orders when they can't be carried out:** "declare war on Leon" while Mercia holds an alliance with
   Leon, or "end the war" whose war ended that day. Expected: the alliance breaks at Mercia's cheap cost and war
   is declared; an order whose war is gone does nothing and says so. Test in Task 3.
5. **A peacetime raid on a country Mercia then allies with:** expected: the raid stops taking from it the day
   the treaty is signed, and the operation ends when no raidable shore is left. Test in Task 6.

---

### Task 1: Factions, meters and dormant countries in data

**Files:**
- Create: `src/sim/faction-rules.ts`, `src/data/content/faction-content.ts`, `content/base/common/factions.json`
- Modify: `src/data/content/schemas.ts` (countries: `faction`, `dormant`), `src/data/content/load-content.ts`,
  `src/sim/game.ts` (`GameRules.factions`, `newGame`), `src/sim/economy-state.ts` (`CountryState.faction`),
  `src/sim/event-firing.ts` and `src/sim/decisions.ts` (`who` by faction), `src/data/content/test-pack.ts`,
  `src/sim/test-rules.ts`
- Test: `src/data/content/faction-content.test.ts`, `src/sim/faction-rules.test.ts`, `src/sim/event-firing.test.ts`

**Interfaces:**
- Produces:
  - `type MeterId = string`; `interface BandEffect { stat: string; amount: Fixed; to?: Fixed; atWar?: true }`
    (a `to` makes it slide to `to` at the next band's edge).
  - `interface MeterRules { id: string; min: Fixed; max: Fixed; start: Fixed; drift: Fixed; inputs: readonly
    MeterInput[]; bands: readonly { from: Fixed; effects: readonly BandEffect[] }[]; triggers: readonly
    MeterTrigger[] }`.
  - `type MeterInput = { kind: 'eventLean' } | { kind: 'warLean'; decision: string; perMonth: Fixed } | { kind:
    'perActiveTradeRoute'; amount: Fixed } | { kind: 'raids'; amount: Fixed }`.
  - `type MeterTrigger = { kind: 'civilWar'; above?: Fixed; below?: Fixed; cause: string } | { kind: 'event';
    event: string; chance: Fixed; conditions: readonly Condition[] }`.
  - `interface GreatRevoltRules { id: string; to: string | null; waitMonths: number; defectShare: Fixed; reset:
    { meter: string; value: Fixed } | null }`.
  - `interface FactionRules { of: Readonly<Record<string, string>>; meters: Readonly<Record<string, readonly
    MeterRules[]>>; raidsAtPeace: readonly string[]; causes: readonly GreatRevoltRules[]; dormant: readonly
    string[]; peaceRaidRelation: Fixed }` as `GameRules.factions`.
  - `CountryState.faction: { meters: Record<string, { value: Fixed; lean: { perMonth: Fixed; until: number } |
    null }>; bonuses: Record<string, Fixed> }`.
  - `factionOf(rules, country): string | null`; `metersOf(rules, country): readonly MeterRules[]`;
    `whoMatches(rules, who: readonly string[] | null, country): boolean` (a country id or its faction).
  - Test helper `withFaction(rules, country, faction, meters)` in `test-rules.ts`.

- [ ] **Step 1: Write the failing tests**
  - `faction-content.test.ts`: "the base pack's factions load": `rules.factions.of.muberk === 'muberk'`, every
    Kush kingdom maps to `kush`, the federation minors to `federation`; Muberk has meter `balanceOfPower`
    (start 50, bands from 0/15/40/60/85 with the Global Constraints' amounts); Mercia `councilPower` (start 55,
    drift 0.2); `raidsAtPeace` is `['mercia']`; dormant `muberk_patriarchs`, `muberk_loyalists`.
  - "factions.json's mistakes are reported", one load error each, using the test pack: an unknown faction in
    `countries.json`; an unknown input kind; a band effect whose stat isn't registered (`"army.flying"`); bands
    not rising; a civil-war cause naming an unknown or non-dormant country; a start outside min–max.
  - `faction-rules.test.ts`: "a dormant country starts with no provinces and its meters at their start";
    "a country's meters start from data, a scenario override wins".
  - `event-firing.test.ts`: "an event's who may name a faction" (north given faction `muberk`; an event with
    `who: ['muberk']` can fire for north, not for south).
- [ ] **Step 2: Run them; expected: FAIL** (`factions` undefined; load errors missing).
  Run: `pnpm vitest run src/data/content/faction-content.test.ts src/sim/faction-rules.test.ts src/sim/event-firing.test.ts`
- [ ] **Step 3: Implement** the types in `faction-rules.ts`; the schema and loader in `faction-content.ts` (percents
  as ratios, points as Fixed; stats checked against the shared registry of Task 2's `FACTION_STATS` plus
  `RESEARCH_STATS`, so Task 2's registry is created here with the four 12a stats); `countries.json` gains
  `faction` and `dormant`; `newGame` fills `CountryState.faction` for every country; `whoMatches` replaces the
  `who.includes(country)` tests in `canFire` and `decisionProblems`. Data: `factions.json` with Muberk's and
  Mercia's meters as in Global Constraints, the two dormant Muberk countries in `countries.json` (`faction`
  none, `roster` Muberk's, a culture, colors of the developer's palette's style) and their name keys.
- [ ] **Step 4: Run; expected: PASS.** Then `pnpm test`.
- [ ] **Step 5: Commit** `feat(factions): factions, meters and dormant countries in data`

### Task 2: The monthly step, bands and faction bonuses

**Files:**
- Create: `src/sim/meters.ts`, `src/sim/meters.test.ts`
- Modify: `src/sim/faction-rules.ts` (`FACTION_STATS`), `src/sim/game.ts` (`advanceDay`), `src/sim/battles.ts`
  (`sidePower`), `src/sim/military.ts` (`PowerBreakdown.faction`), `src/sim/stability.ts` (cause `faction`),
  `src/sim/trade-day.ts` (`tradeBonus`), `src/ui/battle-view.ts`, `src/ui/stability-view.ts` (or the file that
  renders stability causes), `src/ui/trade-view.ts`
- Test: `meters.test.ts`, `battles.test.ts`, `stability.test.ts`, `trade-day.test.ts`, `battle-view.test.ts`,
  `trade-view.test.ts`

**Interfaces:**
- Consumes: Task 1's types and `CountryState.faction`.
- Produces:
  - `FACTION_STATS: Readonly<Record<string, StatKind>>` = `{ 'stability.target': 'add', 'trade.income':
    'percent' }` (`army.attack`, `army.defense` come from `RESEARCH_STATS`).
  - `meterValue(state, rules, country, meter): Fixed | null`;
    `bandOf(rules, country, meter, value): { from: Fixed; index: number }`.
  - `factionBonus(state, rules, country: string | null, stat): Fixed`: the player's band effects (slides
    interpolated, `atWar` ones only at war) plus `faction.bonuses[stat]`; 0 for anyone else and for null.
  - `factionLines(state, rules, country, stat): { meter: string; amount: Fixed }[]` for tooltips.
  - `metersMonth(state, rules): GameState`, run on the 1st after `coresDay` and before `closeStability`.
  - `meterCauses(state, rules, country, meter): { cause: string; amount: Fixed }[]` (drift, each input, lean).
  - Input registry `METER_INPUTS: Record<MeterInput['kind'], (state, rules, country, input) => Fixed>`; trigger
    registry `METER_TRIGGERS` (Task 5 and 6 fill `civilWar` and `event`).

- [ ] **Step 1: Write the failing tests** (`meters.test.ts`, north given Muberk's meter with `withFaction`):
  - "a meter moves by its drift and inputs on the 1st and stays in its range": Council 55 with 2 active routes
    → 55.3 after one month; 99.9 with drift 0.2 → 100, not 100.1.
  - "only the player's meters move": south (not the player) with the same meter stays at its start.
  - "a lean adds its amount each month until it ends": a lean of +0.5 until day D moves the Balance 0.5 a month
    and stops after D; at 100 it stays at 100.
  - "a band's sliding effect is interpolated": Balance 72.5 → attack +10%, stability −2.5; 60 → +5%, +5; 85 →
    +15%, −10; 27.5 → stability +10, attack −2.5%.
  - "only the player gets band effects": `factionBonus` for south with Balance 90 is 0.
  - "an at-war effect counts only at war": Council 75 gives trade income +20% at peace, +10% at war.
  - `battles.test.ts`: "the faction's attack joins research in the battle bracket": with north as Muberk, the
    attacking side's breakdown has `faction` 50_000 at Balance 50 and 100_000 at 72.5, `research` unchanged, and
    the power grows by the same bracket share as research's does.
  - `stability.test.ts`: "the faction's stability joins the target as its own cause".
  - `trade-day.test.ts`: "trade income scales tariffs": Council 25 → `tradeBonus(...).faction` −20%.
  - `battle-view.test.ts`, `trade-view.test.ts`: the lines "Balance of Power +10%" and "Merchant Council −20%".
- [ ] **Step 2: Run; expected: FAIL.**
- [ ] **Step 3: Implement** `meters.ts`; add the faction term beside each research term (`factionSum` beside
  `researchSum` in `sidePower`, `PowerBreakdown.faction`); the stability cause; `tradeBonus` gains `faction`
  and its total includes it. Copy: the meter's name key followed by the signed amount, as research's lines.
- [ ] **Step 4: Run; expected: PASS.** Then `pnpm test` (PowerBreakdown literals in tests gain `faction: 0`).
- [ ] **Step 5: Commit** `feat(factions): meters move monthly and their bands feed battles, stability and trade`

### Task 3: The new event and decision tools

**Files:**
- Modify: `src/sim/event-rules.ts`, `src/sim/event-effects.ts`, `src/sim/decisions.ts`,
  `src/data/content/event-schemas.ts`, `src/data/content/event-content.ts` (checks), `src/ui/event-view.ts`,
  `src/ui/EventDialog.tsx` (blocked option), `src/ui/decisions-view.ts`, `content/base/localization/en/ui.yaml`,
  `src/ui/text-keys.ts`
- Test: `src/sim/event-effects.test.ts`, `src/sim/decisions.test.ts`, `src/data/content/event-content.test.ts`,
  `src/ui/event-view.test.ts`

**Interfaces:**
- Consumes: `meterValue`, the lean state (Task 2); `declareWar` (`war-sides.ts`), `makePeace` (`peace.ts`),
  `breakTreaty`/`withoutTreaty`/`setEmbargo` (`treaties.ts`), `withRelationChange` (`diplomacy.ts`).
- Produces:
  - Conditions: `{ kind: 'meter'; meter: string; atLeast?: Fixed; below?: Fixed }` (half-open, both optional),
    `{ kind: 'atWar'; is: boolean }`, `{ kind: 'hasDecision'; decision: string }` (taken at least once),
    `{ kind: 'hasRoute'; partner: string | null }` (a country or faction id; null any).
  - Effects: `{ kind: 'meter'; meter: string; amount: Fixed; lean?: { perMonth: Fixed; months: number } }`,
    `{ kind: 'relation'; with: string; amount: Fixed }` (a country or every country of a faction),
    `{ kind: 'claim'; on: string }` (lasts as a justified claim does), `{ kind: 'bonus'; stat: string; amount:
    Fixed }`, `{ kind: 'routeRelationship'; partner: string | null; amount: Fixed }` (the player's routes with
    that partner, clamped 0–100), `{ kind: 'declareWar'; on: string }`, `{ kind: 'forcedPeace' }`, `{ kind:
    'embargo'; on: string }`, `{ kind: 'gold'; amount: Fixed }`.
  - `EventOption.conditions?: readonly Condition[]` and `EventOption.blocked?: string` (a text key);
    `Decision.once?: true`.

- [ ] **Step 1: Write the failing tests**, one per tool, in `event-effects.test.ts` unless named:
  - "a meter condition reads the country's meter, half-open": with `atLeast 40, below 60`, Balance 40 and 59.9
    pass, 39.9 and 60 fail.
  - "a meter effect moves the meter and may start a lean", clamped; "a newer lean replaces the older".
  - "hasDecision holds once the decision was taken"; "hasRoute holds with a route to that partner or faction".
  - "relation with a faction changes every country of it" (all 12 Kush kingdoms in the base pack, or two test
    countries given a faction).
  - "a claim effect gives a claim that lasts as a justified one"; "a bonus effect is permanent and read by
    factionBonus".
  - "routeRelationship moves only the player's routes with that partner, within 0–100".
  - "declareWar declares at once with a claim, breaking a treaty in the way at the breaker's cost": north allied
    with south and at relation 80; after the effect a war north–south is current, claimed, the alliance is gone,
    and the relation fell by the breaking cost (Review Focus 4).
  - "declareWar does nothing while a war is on, and says so" (outcome `'atWar'`).
  - "forcedPeace ends the current war with no provinces or terms"; "without a war it does nothing" (outcome
    `'noWar'`).
  - "embargo starts an embargo on the named country".
  - "gold amount takes or gives that much and counts in the upfront cost" (`paymentProblem` refuses 300 with 200).
  - `decisions.test.ts`: "a once-only decision can't be taken twice" (reason `ui.decision.taken`).
  - `event-content.test.ts`: unknown meter, stat, faction or country in these effects are load errors.
  - `event-view.test.ts`: "a blocked option shows greyed with its reason"; each new effect has a line ("Balance of
    Power +10", "Relations with Leon −15", "A claim on Aidmir", "Declares war on Leon", "Ends the war", "Embargo
    on Muberk", "−300 gold", "Attack +10% for good").
- [ ] **Step 2: Run; expected: FAIL.**
- [ ] **Step 3: Implement** each in `conditionHolds` and `applyEffects`; outcomes for the two that can't act;
  `decisionProblems` checks `once`; `paymentProblem` and `upfrontCost` count `gold.amount`; the dialog greys a
  blocked option and `defaultChoice` never picks one.
- [ ] **Step 4: Run; expected: PASS.** Then `pnpm test`.
- [ ] **Step 5: Commit** `feat(events): meter, relation, claim, war, peace, embargo and route tools for events`

### Task 4: Great revolts and waking dormant countries

**Files:**
- Create: `src/sim/great-revolts.ts`, `src/sim/great-revolts.test.ts`
- Modify: `src/sim/game.ts` (`GameState.greatRevolts`), `src/sim/rebels.ts` (`breakawayDay` skips a great
  revolt's provinces), `src/sim/military-day.ts` (run `greatRevoltDay` after battles), `src/sim/dynasty.ts`
  (`foundDynasty`), `src/ui/government-view.ts` and `src/ui/GovernmentPanel.tsx`, `src/ui/event-view.ts`
  (notices), localization, text keys
- Test: `great-revolts.test.ts`, `rebels.test.ts`, `government-view.test.ts`

**Interfaces:**
- Consumes: `GreatRevoltRules` (Task 1), `cedeProvince`, `endRevolt`, `notify`, `withRelationChange`,
  the claims in `war.ts`.
- Produces:
  - `interface GreatRevolt { id: string; cause: string; country: string; provinces: readonly string[]; since:
    number }` in `GameState.greatRevolts`.
  - `startGreatRevolt(state, rules, country, cause: string, provinces: readonly string[]): GameState`: each
    province into revolt, its rebels raised at once, a civil war's defectors moved (Global Constraints), a
    notice.
  - `greatRevoltDay(state, rules): GameState`: drops provinces no longer in revolt; none left → beaten (the
    cause's `reset`, a notice); `since + waitMonths` reached → breakaway.
  - `wake(state, rules, country: string, provinces: readonly string[], from: string): GameState`: cedes them,
    its rebels in them become its armies, `foundDynasty` if it has none, relation 20 with `from`, a claim for
    `from` on it, a notice.
  - `foundDynasty(state, rules, country): GameState` (a ruler of its culture, rolled with the dice).
  - `inGreatRevolt(state, province): boolean`.

- [ ] **Step 1: Write the failing tests** (test rules gain a dormant `rebelland` with a roster and culture):
  - "a great revolt raises its provinces together": north's a and b in revolt, rebels in each, one record.
  - "a civil war's defectors leave each army by a third": an army of 6 at a gives 2 to the rebels nearest it;
    an army of 2 gives none; an army of 3 gives 1.
  - "a regiment in battle defects when its battle ends" (Review Focus 1).
  - "beating one province's rebels returns it; beating all ends the revolt and resets its meter".
  - "unbeaten for its wait, its provinces break away together and the dormant country wakes": owner, armies,
    a ruler, relation 20, north's claim on it, the notices.
  - "the ordinary breakaway leaves a great revolt's provinces alone".
  - "a woken country runs a year of days" (Review Focus 3): `runDays(woken, 365)` throws nothing; its capital
    is set; stability and manpower are numbers.
  - "a woken country conquered back is dormant again and can wake again".
  - `government-view.test.ts`: the great revolt's line with its provinces, armies and months left.
- [ ] **Step 2: Run; expected: FAIL.**
- [ ] **Step 3: Implement.** The nearest risen province is by path length over province neighbors, ties by
  province id; a capital without provinces is set by `newCapital`.
- [ ] **Step 4: Run; expected: PASS.** Then `pnpm test`.
- [ ] **Step 5: Commit** `feat(revolts): great revolts and dormant countries that wake`

### Task 5: Muberk

**Files:**
- Create: `content/base/common/events/muberk.json`, `src/sim/civil-war.ts`, `src/sim/civil-war.test.ts`
- Modify: `content/base/common/factions.json` (triggers, causes), `content/base/common/decisions.json`,
  `src/sim/meters.ts` (`civilWar` trigger, `eventLean`, `warLean` inputs), localization (`events.yaml`,
  `countries.yaml` or where country names are, `ui.yaml`), `src/ui/text-keys.ts`
- Test: `civil-war.test.ts`, `meters.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: Tasks 2-4.
- Produces: `civilWarProvinces(state, rules, country): readonly string[]` (furthest from the capital by path
  over the country's provinces, never the capital, ⌊provinces ÷ 3⌋ of them, ties by province id).

- [ ] **Step 1: Write the failing tests:**
  - `civil-war.test.ts`: "a civil war takes the third of provinces furthest from the capital"; "never the
    capital".
  - `meters.test.ts`: "Balance above 85 raises the Patriarch's faction, below 15 the Emperor's, once" (Review
    Focus 2: a second 1st at 100 starts no second revolt while one stands); "after the civil war the Balance
    is 50" (beaten and broken away both: the spec's builder's call).
  - "warLean leans toward the Emperor only at war, only after Restore the Empire".
  - `base-pack.test.ts`: "Muberk's events and Restore the Empire load and are the player's": 11 events in
    `events/muberk.json`, each `who: ['muberk']` with `isPlayer`; Restore the Empire `once`, its conditions
    (Balance atLeast 40 below 60, stability 50+, 300 gold, `atWar: false`) and effects (claims on Aidmir and Leon,
    `bonus army.attack +10%`, relation −15 with Aidmir, Leon, Mercia).
- [ ] **Step 2: Run; expected: FAIL.**
- [ ] **Step 3: Implement and write the data.** The events (country scope, about one a year between them):
  1. `muberk_court_quarrel`: back the Emperor (Balance +10, lean Emperor) / the Patriarch (−10, lean Patriarch).
  2. `muberk_patriarch_sermon`: support (Balance −5, stability +3) / silence (+5, stability −5).
  3. `muberk_generals_pay`: pay (1 month of tax, Balance +5) / refuse (Balance −5, stability −3).
  4. `muberk_temple_tithes`: grant (1 month, Balance −5, stability +3) / refuse (+5, stability −3).
  5. `muberk_famine_relief`: the church feeds them (Balance −5) / the army does (Balance +5, food −10 days).
  6. `muberk_border_garrisons` (Aidmir): reinforce (1 month, relation Aidmir −5) / withdraw (stability −5,
     Aidmir +5).
  7. `muberk_kush_embassy`: grant (1 month, relation Kush +10) / refuse (Kush −5).
  8. `muberk_leonese_ships`: protest (Leon −10, Balance +3) / ignore (stability −3).
  9. `muberk_caravans` (`hasRoute` Kush or Seirone): favor the Kush caravans (routes with Kush +20, Seirone −20)
     / the northern merchants (the reverse).
  10. `muberk_trade_tolls` (`hasRoute` any): pay (1 month, every route +10) / refuse (every route −10).
  11. `muberk_war_sermon` (`hasDecision` restore_the_empire, at war): appease (Balance −5, stability +2) / defy
      (+5, stability −5).
  The Patriarch and the civil-war factions are placeholders (Decision 11).
- [ ] **Step 4: Run; expected: PASS.** Then `pnpm test`.
- [ ] **Step 5: Commit** `feat(muberk): the Balance of Power, its events, Restore the Empire and the civil war`

### Task 6: Mercia

**Files:**
- Create: `content/base/common/events/mercia.json`
- Modify: `src/sim/operations.ts` (`mayRaid`, `enemyShore`), `src/sim/operations-day.ts` (`raidDay`),
  `src/sim/navy.ts` (`Operation.took`), `src/sim/meters.ts` (`perActiveTradeRoute`, `raids` inputs, `event`
  trigger, `closeRaids`), `src/sim/treaties.ts` (`breakTreaty` by-country cost), `src/sim/diplomacy-rules.ts`,
  `content/base/common/diplomacy.json`, `src/sim/event-effects.ts` (`raiders`), `factions.json`,
  `decisions.json`, `src/ui/navy-view.ts` (the at-peace note), localization, text keys
- Test: `operations-day.test.ts`, `meters.test.ts`, `treaties.test.ts`, `event-effects.test.ts`,
  `navy-view.test.ts`, `base-pack.test.ts`

**Interfaces:**
- Consumes: Tasks 1-3.
- Produces:
  - `mayRaid(state, rules, raider, owner): boolean`; `Operation.took: readonly string[]`.
  - `closeRaids(state, rules): GameState` on the 1st, after `metersMonth`.
  - Effect `{ kind: 'raiders'; targets: readonly string[]; chance: Fixed; taxMonths: number; success:
    RepelOutcome; failure: RepelOutcome; claimBelow: Fixed }`.
  - `DiplomacyRules.breaking.byCountry: Readonly<Record<string, { partner: Fixed }>>`.

- [ ] **Step 1: Write the failing tests:**
  - `operations-day.test.ts`: "Mercia raids at peace a country it has no treaty with"; "not one it has a
    defensive pact with; an embassy doesn't stop it"; "others still raid only at war"; "a raid stops taking
    from a country the day a treaty is signed, and ends with no raidable shore left" (Review Focus 5).
  - `meters.test.ts`: "on the 1st each peace victim loses 2 relation per raid that took from it, and the
    Council gains 1 per raid that took anything; the records clear"; "the Council's order to end the war fires
    on its monthly chance only at war at 70+" (seeded dice).
  - `treaties.test.ts`: "Mercia's broken treaty costs its partner 15, everyone else 5".
  - `event-effects.test.ts`: "raiders succeed at 70% with no protection, a third less for each, never with
    all three" (fortress, an army of the target's, a fleet of the target's in a touching zone); success: 3
    months of that province's tax and the success effects; failure: relation −20 and, below 30, the target's
    claim on Mercia.
  - `navy-view.test.ts`: a raid zone with a shore at peace shows "Raiding at peace: −2 relations a month with
    {country}".
  - `base-pack.test.ts`: "Mercia's events and decisions load and are the player's": `mercia_raiders`, the three
    war orders (Leon, Muberk, Aidmir: `declareWar`, refuse blocked at 70+, only at peace), `mercia_order_peace`
    (only at war), the two embargo orders (Leon, Muberk), `mercia_letters_of_marque`; the Royal Prerogative
    (100 gold, stability −10, Council −15, 36 months), the Crown's Ambition (`once`, Council below 50, 200 gold,
    claims on Leon and Eccitia, a lean of +0.2 for 60 months).
- [ ] **Step 2: Run; expected: FAIL.**
- [ ] **Step 3: Implement and write the data.** The orders: Council 50+, obeying pays 2 months of tax, refusing
  costs stability −10 and Council −5, the Refuse option `conditions: [meter councilPower below 70]` and `blocked:
  "event.mercia.councilCantBeRefused"`. `mercia_letters_of_marque`: grant (Council +5, 1 month of tax) / refuse
  (Council −5, stability −3). `mercia_raiders` targets Aidmir, Leon and Muberk, its success effects Council +3.
- [ ] **Step 4: Run; expected: PASS.** Then `pnpm test`.
- [ ] **Step 5: Commit** `feat(mercia): the Merchant Council, peacetime raids, Raiders, orders and the crown's decisions`

### Task 7: The top-bar meter and the Faction panel

**Files:**
- Create: `src/ui/faction-view.ts`, `src/ui/FactionPanel.tsx` and their tests
- Modify: `src/ui/TopBar.tsx`, `src/ui/economy-view.ts` (or where `topBarView` lives), `src/ui/ui-state.ts`
  (`PanelId` `faction`, `PANELS` entry phase 12), `src/data/key-bindings.ts` (`panel.faction`: `b`), `src/ui/App.tsx`,
  `content/base/wiki/en/` (controls), localization, text keys
- Test: `faction-view.test.ts`, `FactionPanel.test.tsx`, `TopBar.test.tsx`, `key-bindings.test.ts`

**Interfaces:**
- Consumes: `meterValue`, `bandOf`, `meterCauses`, `factionLines`, `decisionProblems`.
- Produces: `factionView(game, rules, player, text): FactionView | null` with `{ meters: { id; name; value; change;
  causes: string[]; band: string; effects: string[]; scale: { from: number; name: string }[] }[]; decisions:
  DecisionView[] }`; `topBarMeter(game, rules, player, text): StatView | null` (the first meter).

- [ ] **Step 1: Write the failing tests:**
  - `faction-view.test.ts`: Muberk at 72.5: value "72.5", band "Emperor strong", effects "Attack +10%", "Defense
    +10%", "Stability −2.5", causes "Drift", "Court quarrel lean +0.5"; Mercia's decisions listed with their
    problems; a faction with no meters gives null.
  - `TopBar.test.tsx`: the placeholder is gone for Muberk ("Balance of Power 50 (+0.5)", its tooltip lists the
    causes and effects); it stays greyed for a country with no meters.
  - `FactionPanel.test.tsx`: B opens it; it shows the scale, the band, the effects, the decisions.
- [ ] **Step 2: Run; expected: FAIL.**
- [ ] **Step 3: Implement**, in the existing panel style; the scale is a row of band segments with the
  current value marked.
- [ ] **Step 4: Run; expected: PASS.** Then `pnpm test`.
- [ ] **Step 5: Commit** `feat(ui): the faction meter in the top bar and the Faction panel`

### Task 8: The base game holds, docs and e2e

**Files:**
- Modify: `src/data/content/base-pack.test.ts`, `src/ui/e2e-hook.ts` (`setMeter`), `src/ui/App.tsx`,
  `content/base/wiki/en/` (new: `faction-meters.md`, `balance-of-power.md`, `merchant-council.md`,
  `great-revolts.md`; edits: `muberk`, `mercia`, `navy` raids, `rebels`, `decisions`), docs:
  `docs/design/15-faction-mechanics.md` (As built in 12a), `14-events-decisions.md`, `06-government.md`,
  `02-factions.md` (Aidmir's goal reworded; dormant countries), `08-diplomacy.md`, `12-navy.md`,
  `17-ui-controls.md`, `roadmap.md`
- Create: `tests/e2e/faction-meters.spec.ts`
- Test: those

- [ ] **Step 1: Write the failing tests:**
  - `base-pack.test.ts`: "every faction's starting gold is unchanged" (each playable country's first month's
    gold equals today's: 12a adds no slave split); "a two-year run as Muberk and as Mercia adds up and is the
    same twice from one seed"; "five years as Muberk with a reasonable player starts no great revolt"
    (answer each event with the option that moves the Balance toward 50, else the default; the Balance stays
    between 15 and 85); "the speed test holds with Muberk as the player".
  - `tests/e2e/faction-meters.spec.ts`: a copied content folder with `defaultCountry` `muberk`; the hook fires
    `muberk_court_quarrel`, the test picks "Back the Emperor"; the top bar reads "Balance of Power 60"; B opens
    the panel, which shows "Emperor strong" and "Attack +5%".
- [ ] **Step 2: Run; expected: FAIL.**
- [ ] **Step 3: Implement** `setMeter` and the hook wiring; write the wiki articles (each new term linked) and the
  docs.
- [ ] **Step 4: Run the full ready check:** `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test &&
  pnpm build && pnpm build:e2e && pnpm test:e2e`; expected: all pass.
- [ ] **Step 5: Commit** `test(factions): the base game holds with Muberk and Mercia; docs and e2e`
