# Phase 7b: The Dynasty — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every country with a ruler has a royal family that ages, has children, dies and passes the crown,
and their traits change stability, corruption and production. The player sees the family in the Government
panel, names heirs, and may push a child or the ruler aside, at a cost. Births, deaths, coronations, a bad
heir's nature and marriage offers arrive as pop-ups. Other countries' coronations go to a chronicle.

**Architecture:** New data (`common/traits.json`, `common/dynasty.json`, each country's government and
culture in `common/countries.json`, `scenarios/149/dynasties.json`, two rule-fired events in
`common/events/dynasty.json`) becomes `GameRules.dynasty` and `GameRules.start.dynasties`. Each
`CountryState` gains `dynasty: Dynasty | null` (plain data: people with birth days and traits). A daily step,
`dynastyDay`, rolls births and deaths, crowns heirs, reveals traits at 13 and makes marriage offers. It runs
after the 1st's close and before the event roll. The family's moments reach the player as a new pending kind,
`notice`, with one button. The dark options are **plots**: effect lists in data that reuse the 7a event
effects, plus new person effects. The `plot` and `nameHeir` commands run them, and so do event options (a
bad heir's "nature shows").

**Tech Stack:** TypeScript, React, Vitest (+ jsdom, Testing Library), Zod (import `z` from `src/data/zod.ts`),
Playwright, pnpm.

**Spec:** [docs/superpowers/specs/2026-12-05-phase-7-rulers-events-design.md](../specs/2026-12-05-phase-7-rulers-events-design.md)
(the 7b goals, "The dynasty (7b)", "Starting families and names (7b)", "UI", "Data", "Testing"). Read it
before Task 1. The 7a plan (`2026-12-05-phase-7a-events-decisions.md`) and its code (`src/sim/event-*.ts`,
`src/ui/event-view.ts`) show the patterns this one follows.

## Global Constraints

- **Branch:** `phase-7/dynasty`, cut from `master` after 7a merged. Commit per task; never push without
  asking the developer.
- **Whole numbers:** every game quantity is a whole number of millionths (`Fixed`); percents and points are
  converted when the data loads (`percent(0.5)`, `fixed(-10)`). Ages and years are plain whole numbers; days
  are day numbers.
- **A year is `daysInYear(rules.calendar)` days.** A person's age is
  `Math.floor((day - born) / daysInYear)`. A yearly chance applies daily as `chance / daysInYear`.
- **No `Math.random`** in `src/sim/`. Every roll uses `nextFloat` from `src/sim/dice.ts`: countries in rules
  order, and within a country in the order each task gives. **`src/sim/` imports nothing from render, ui,
  input, app or data.**
- **The daily dynasty step draws dice every day for every living family member**, so later rolls (events,
  revolts, harvests) land on different numbers. A test that pins a particular dice outcome, or an App test
  whose clock a family pop-up now holds, may need a new seed or setup. Change the setup, never the rule it
  checks, and ledger each such change as a ruling (as 7a did).
- **Every stock's ledger lines add up to its change.** Plot and dynasty gold goes to `gold.events` (shown as
  "Events", like decisions). Stability costs go to `month.stabilityEvents`, applied on the 1st.
- **Tuning values live in data**; tests use `src/sim/test-rules.ts` and `src/data/content/test-pack.ts`.
- **Visible text goes through localization keys**: `UI_TEXT` / `allCodeKeys` for the UI, and data keys the
  loader requires (`trait.*`, `name.*`, `plot.*`, `event.*`).
- **A refused command always says why**, and a refusal never changes the state.
- **A change is ready** when `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`,
  `pnpm build:e2e` and `pnpm test:e2e` all pass.

## Decisions this plan makes (for the developer to check)

- **Births and deaths fall on any day,** as the spec says. Starting birthdays are spread over the year with
  the dice, so 21 families don't all have birthdays on 1 January. A starting age is exact on the start date.
- **A ruler's death has no separate "death in the family" pop-up.** The coronation (or succession crisis)
  pop-up names the ruler who died or abdicated. Children's and spouses' deaths have their own pop-up.
- **The dark options are data** (`plots` in `dynasty.json`), built from the 7a effects plus `leaveFamily` and
  `dies`. The "nature shows" event's options run the same plots, so the button and the pop-up cost the same
  and show the same lines. Two in three is stored as a 67/33 gamble. The odds display now prefers the
  simplest fraction with a denominator of 12 or less, within half a percent, so it reads "2 in 3". The 7a
  odds (1 in 2, 3 in 5, 2 in 5) read the same as before.
- **A plot's cooldown starts when it's tried,** so a child or ruler can't be targeted again within 5 years
  whatever the outcome. A plot that succeeds leaves them dead, so this only matters on exposure.
- **"Nature shows" and the marriage offer are events in data with `weight: 0`.** Weight 0 means they are
  never drawn at random; only the dynasty rules fire them. Other countries take their defaults (accept the
  heir; the wealthy match), so widowed rulers elsewhere remarry.
- **A marriage offer belongs to the ruler it was made to:** if the crown passes before the player answers,
  the match does nothing.
- **Naming the primogeniture heir is free** and locks him in. Passing over the default heir costs −10, and
  naming a daughter while a son lives costs −15 and needs the succession law. With no sons, a younger
  daughter over the eldest costs −10.
- **New child names avoid** names borne by the living family when the culture's list allows.
- **A crisis relative's spouse** is the same culture, of the opposite sex, aged within the relative's range
  (25-50). **A Grand Master** is elected male or female, 1 in 2.
- **Regnal numbers show from II on:** "King Harshadev" until a second Harshadev, who is "Harshadev II".
- **Titles are text templates** (`ui.title.<government>.<role>.<sex>`: "Queen {name}"). A chieftain's spouse
  has no title. A queen's or empress's husband is a Prince, and a duchess's husband is a Lord.
- **The chronicle keeps only coronations and elections that didn't pop up for the player,** newest first, at
  most 20, as the spec says.
- **The three wiki articles go under the Government topic** (orders 8-10), after Decisions.
- **E2E builds have no deaths or births** (`e2eRules` zeroes their chances), as they have no event rolls, so a
  test that runs the clock is never held by a family pop-up.

## Review Focus

1. **The ruler and the heir die on the same day:** the heir leaves the family first, so the crown goes to
   the next in line, or to a crisis relative with none. It never goes to a dead heir. (Task 3 test "when
   the ruler and the heir die the same day, the next in line is crowned".)
2. **An answer whose person has gone:** a waiting "nature shows" whose child has died, or a marriage offer
   made to a ruler who is no longer on the throne. The plots are greyed with "No longer in the family", the
   free option still works, and nothing is changed for anyone else. (Task 5 tests "a nature-shows plot is
   greyed once the child is gone" and "a match made to a ruler who has since died weds no one".)
3. **A plot that crowns:** a sudden illness that kills the ruler shows the plot's result first, then the
   coronation. Both wait, and the clock holds until both are read. (Task 4 test "an illness that kills the
   ruler shows its result, then the coronation".)
4. **The chosen heir dies:** the lock lifts, primogeniture names the next heir, and `nameHeir` works again.
   (Task 4 test "when the chosen heir dies the lock lifts".)
5. **A child crowned:** a 10-year-old heir rules through a regency: no trait effects and −5 to the target
   until the 16th birthday, then the trait applies, with no dice and no pop-up. (Task 2 test "a regency gives
   −5 and no trait effects until 16".)

---

### Task 1: Dynasty data

**Files:**
- Create: `src/sim/dynasty-rules.ts`, `src/data/content/dynasty-schemas.ts`,
  `src/data/content/dynasty-content.ts`, `content/base/common/traits.json`, `content/base/common/dynasty.json`,
  `content/base/scenarios/149/dynasties.json`, `content/base/localization/en/names.yaml`,
  `content/base/localization/en/traits.yaml`
- Modify: `src/sim/game.ts` (`GameRules.dynasty`, `GameRules.start.dynasties`), `src/sim/index.ts`,
  `src/sim/test-rules.ts`, `src/data/content/schemas.ts` (`countriesSchema`), `src/data/content/load-content.ts`,
  `src/data/content/test-pack.ts`, `content/base/common/countries.json`
- Test: `src/data/content/load-content.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces (in `src/sim/dynasty-rules.ts`, exported from `src/sim/index.ts`):

```ts
export type GovernmentKind = 'kingdom' | 'empire' | 'duchy' | 'chiefdom' | 'order' | 'none'
export type Sex = 'male' | 'female'
export const LATER_TRAIT_EFFECTS = ['research', 'diplomacy', 'trade', 'attack', 'defense'] as const
export type LaterTraitEffect = (typeof LATER_TRAIT_EFFECTS)[number]
export interface Trait {
  id: string
  /** Its odds at birth, as a ratio: 1 in 11 is 90_909. */
  chance: Fixed
  /** Points to the stability target. */
  stability: Fixed
  /** Points added to the corruption rate before the clamp, as a ratio: +5 points is 50_000. */
  corruption: Fixed
  /** Added to production beside stability's modifier, as a ratio: +10% is 100_000. */
  production: Fixed
  /** Effects whose systems arrive later, as ratios; shown greyed. Absent means none. */
  later: Readonly<Partial<Record<LaterTraitEffect, Fixed>>>
}
export interface Realm { government: GovernmentKind; culture: string | null }
export interface StartPerson { given: string; sex: Sex; age: number }
export interface StartDynasty {
  house: string | null
  successionLaw: boolean
  /** A null trait is rolled each new game. */
  ruler: StartPerson & { regnal: number; trait: string | null }
  /** The spouse is the ruler's opposite sex; null for a widowed ruler or an order. */
  spouse: { given: string; age: number } | null
  /** Eldest first. */
  children: readonly StartPerson[]
}
export interface DynastyRules {
  /** Every country's government and culture; culture is null only for 'none'. */
  realms: Readonly<Record<string, Realm>>
  /** Culture → given-name IDs by sex. */
  cultures: Readonly<Record<string, Readonly<Record<Sex, readonly string[]>>>>
  /** In data order: the order a roll walks them. */
  traits: readonly Trait[]
  /** Yearly death chance from each age on, ascending, the first from 0. */
  death: readonly { from: number; chance: Fixed }[]
  /** Yearly death chance under adulthood, replacing `death`. */
  childDeath: Fixed
  birth: { chance: Fixed; motherFrom: number; motherTo: number }
  revealAge: number
  adultAge: number
  /** Points to the target while the ruler is under adultAge (and no trait effects). */
  regencyStability: Fixed
  crisis: { stabilityTarget: Fixed; months: number; age: readonly [number, number] }
  electionAge: readonly [number, number]
  heirCost: { passOver: Fixed; daughter: Fixed }
  /** Countries whose coronations pop up for every player. */
  announced: readonly string[]
  chronicleLength: number
}
```

- `GameRules` gains `dynasty: DynastyRules`; `GameRules.start` gains
  `dynasties: Readonly<Record<string, StartDynasty>>`. (Tasks 4 and 5 add `plots`, `marriage` and
  `natureShows` to `DynastyRules`.)
- Text keys the loader requires: `trait.<id>.name`, `name.given.<id>` (every name in every culture; a name
  may appear in more than one culture and shares its key), `name.house.<id>` (every house in
  `dynasties.json`).

- [ ] **Step 1: Write the failing loader tests** in `load-content.test.ts`. Each loads `test-pack.ts` with
  one file changed (`testPackWith`) and expects the problem string:

```ts
test('trait odds must add up to 1', …) // one oneIn 11 → 12: 'common/traits.json: traits: odds add up to …, not 1'
test('a country needs a known government, and a culture unless it has none', …)
  // 'common/countries.json: countries.0.culture: unknown culture "x"'; government 'none' with no culture loads
test('every country with a ruler needs a starting dynasty, and no other', …)
  // 'scenarios/149/dynasties.json: dynasties.north: missing'; an entry for a 'none' country → 'has no ruler'
test('a starting family names only names of its culture and sex', …)
  // ruler given 'bert' (male list) as a female ruler → 'dynasties.north.ruler.given: "bert" is not a female name of culture "test"'
test('a child must be at least adultAge years younger than each parent', …)
  // child age 30 under a 40-year-old ruler → 'dynasties.north.children.0.age: older than a parent can allow'
test('an order has no house, spouse or children', …)
test('an unknown trait is reported', …)
test('every trait, name and house needs its English text', …) // 'localization/en: name.house.testhouse: missing'
test('the rules carry the dynasty', () => {
  // dynasty.json overridden with the base game's chances (the test pack's are 0)
  // rules.dynasty.realms.north → { government: 'kingdom', culture: 'test' }; south → { government: 'none', culture: null }
  // death[0] → { from: 0, chance: percent(0.5) }; childDeath percent(2); birth { chance percent(15), motherFrom 18, motherTo 45 }
  // revealAge 13, adultAge 16, regencyStability fixed(-5), crisis { stabilityTarget fixed(-20), months 24, age [25, 50] }
  // heirCost { passOver fixed(-10), daughter fixed(-15) }; traits[0].chance === Math.round(ONE / 2)
  // start.dynasties.north.ruler → { given: 'anna', sex: 'female', age: 40, regnal: 2, trait: 'pious' }
})
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/data/content/load-content.test.ts`
Expected: FAIL (no dynasty files are read yet).

- [ ] **Step 3: Implement the schemas, converters and checks.**
  - `dynasty-schemas.ts`: `traitsSchema`, `dynastySchema`, `dynastiesSchema`, in the JSON shapes below. Ages
    are whole numbers 0-120, and each `age` range has low ≤ high. `deathPercentByAge` is ascending and starts
    at `from: 0`.
  - `schemas.ts`: each country gains `government` (enum) and `culture` (a text ID, optional). The cross-file
    check reports a missing culture for a ruled country and an unknown culture.
  - `dynasty-content.ts`: `toTraits`, `toDynastyRules(dynastyFile, traitsFile, countries)`,
    `toStartDynasties(file)`, `checkDynasties(...)` for the cross-file checks above, and
    `dynastyTextKeys(...)`. The trait-odds check sums `1 / oneIn` and allows a gap of 1e-9.
  - `load-content.ts` reads the three new files (`DYNASTY_FILES`) and adds the rules and the text keys.

JSON shapes:

```json
// common/traits.json (absent effects are 0; stability and corruption in points, the rest in percent)
{ "traits": [
  { "id": "wise_benevolent", "oneIn": 22, "stability": 5, "corruption": -5, "attack": 10, "defense": 10 },
  { "id": "master_bureaucrat", "oneIn": 11, "stability": 5, "corruption": -5 },
  { "id": "conqueror", "oneIn": 11, "attack": 10, "defense": 10 },
  { "id": "negotiator", "oneIn": 11, "diplomacy": 20 },
  { "id": "mercantilist", "oneIn": 11, "trade": 15 },
  { "id": "engineer", "oneIn": 11, "production": 10, "research": 15 },
  { "id": "pious", "oneIn": 11, "stability": 10, "research": -15 },
  { "id": "deliberate", "oneIn": 11, "stability": 10, "attack": -10, "defense": -10 },
  { "id": "reserved", "oneIn": 11, "diplomacy": -20 },
  { "id": "dissolute", "oneIn": 11, "corruption": 5 },
  { "id": "illegitimate", "oneIn": 11, "stability": -10 },
  { "id": "tyrant", "oneIn": 22, "stability": -10, "corruption": 10, "diplomacy": -20, "attack": -10, "defense": -10 }
] }
// common/dynasty.json
{ "cultures": { "northern": { "male": ["tadas", …], "female": ["aldona", …] }, "aidmir": …, "leon": …,
                "mercia": …, "muberk": …, "kush": … },
  "deathPercentByAge": [ { "from": 0, "percent": 0.5 }, { "from": 40, "percent": 2 },
                         { "from": 60, "percent": 6 }, { "from": 70, "percent": 15 } ],
  "childDeathPercent": 2,
  "birth": { "percent": 15, "motherFrom": 18, "motherTo": 45 },
  "revealAge": 13, "adultAge": 16, "regencyStability": -5,
  "crisis": { "stabilityTarget": -20, "months": 24, "age": [25, 50] },
  "electionAge": [45, 60],
  "heirCost": { "passOver": -10, "daughter": -15 },
  "announced": ["seirone", "aidmir", "leon", "mercia", "muberk"],
  "chronicleLength": 20 }
// scenarios/149/dynasties.json (regnal defaults to 1, trait to rolled, successionLaw to false)
{ "dynasties": {
  "seirone": { "house": "varena", "successionLaw": true,
    "ruler": { "given": "aldona", "sex": "female", "age": 44, "regnal": 2, "trait": "wise_benevolent" },
    "spouse": { "given": "tadas", "age": 46 },
    "children": [ { "given": "vilius", "sex": "male", "age": 19 }, { "given": "rasa", "sex": "female", "age": 15 },
                  { "given": "mindas", "sex": "male", "age": 8 } ] },
  "white_mountain": { "ruler": { "given": "ottokar", "sex": "male", "age": 61 } },
  … } }
```

  Content: `countries.json` (keep one entry per line) sets the governments and cultures of the spec's "Who
  has one" table. Seirone, Sarga, Ipiron, Dagoria and the White Mountain are `northern`. The 12 Kush kingdoms
  are `kush`. Aidmir, Leon, Mercia and Muberk each have a culture named after themselves. The Black Forest,
  Eccitia, the Steppe and the Archipelago Natives are `none` with no culture. `dynasties.json` holds the
  spec's "Starting families" table exactly. Regnal numbers: Aldona 2, Esteban 4, Marcellan 3, Rowena 2,
  Bayram 2, Wojciech 3, Arvo 2. Traits only for the five great powers, as in the spec; Mercia also has
  `successionLaw: true`. `dynasty.json`'s culture lists hold at least 20 names per sex each, including every
  starting family member (Baltic, Polish and Finnish for northern; Roman with a Chinese flavor for Aidmir;
  Spanish for Leon; English for Mercia; Ottoman for Muberk; Indian for Kush). `names.yaml` holds their
  English and the houses; `traits.yaml` holds the 12 names ("Wise and Benevolent", "Illegitimate Heir", …).

- [ ] **Step 4: Add the test data.** `test-pack.ts` gains `common/traits.json` with four traits (`pious`
  oneIn 2 stability +10; `dissolute` oneIn 4 corruption +5; `engineer` oneIn 8 production +10; `tyrant`
  oneIn 8 stability −10, corruption +10, diplomacy −20). It also gains `common/dynasty.json` with culture
  `test` (male `bert`, `carl`, `emil`, `finn`, `gus`; female `anna`, `dora`, `eva`, `fay`, `gia`), the base
  values above, `announced: ['north']`, `death` and `birth` chances of **0** (so UI tests that run the clock
  never meet a family pop-up; the loader test overrides one to check conversion), and
  `scenarios/149/dynasties.json` for north. North is a kingdom of culture `test`, house `testhouse`, with
  Queen `anna` (40, regnal 2, `pious`), spouse `bert` (42) and children `carl` (male, 15), `dora` (female,
  12) and `emil` (male, 8). South is `none`. `testRules()` gains the same, with the base game's death and
  birth chances (not 0).

- [ ] **Step 5: Pin the base pack** in `base-pack.test.ts`:

```ts
test('every country has its government and culture', …) // the spec's table; the four 'none' have culture null
test('every ruled country starts with the family of the spec', …)
  // Seirone exactly as above; Aidmir Marcellan regnal 3 'tyrant', children decimus 6, mei 3; Devakshi spouse null;
  // Kanthira no children; White Mountain ottokar 61, house null, no spouse or children
test('only the great powers start with a set trait, and only Seirone and Mercia with the succession law', …)
test('every culture has at least 20 names of each sex', …)
test('the 12 traits load with their odds', …) // ids in order; chances sum within 12 of ONE
```

- [ ] **Step 6: Run the content tests**

Run: `pnpm vitest run src/data/content`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add -A src/sim src/data content/base
git commit -m "feat(data): traits, cultures and the starting families load from the content pack"
```

---

### Task 2: The family in the state, and what the ruler's trait does

**Files:**
- Create: `src/sim/dynasty.ts`, `src/sim/dynasty.test.ts`
- Modify: `src/sim/economy-state.ts` (`CountryState.dynasty`, `StabilityRecord.causes.ruler`),
  `src/sim/game.ts` (`newGame`), `src/sim/stability.ts`, `src/sim/province-output.ts`, `src/sim/index.ts`,
  `src/sim/test-rules.ts` (helpers)
- Test: `src/sim/dynasty.test.ts`, `src/sim/stability.test.ts`, `src/sim/province-output.test.ts`

**Interfaces:**
- Consumes: Task 1's `DynastyRules`, `StartDynasty`, `Trait`, `Sex`.
- Produces (in `src/sim/dynasty.ts`):

```ts
export interface Person { id: string; given: string; sex: Sex; born: number; trait: string }
export interface Ruler extends Person { regnal: number }
export interface Dynasty {
  house: string | null
  ruler: Ruler
  spouse: Person | null
  /** Eldest first. */
  children: readonly Person[]
  /** The named heir's ID, locked while they are in the family; null for primogeniture. */
  chosenHeir: string | null
  /** The highest regnal number used for each given name. */
  regnal: Readonly<Record<string, number>>
  successionLaw: boolean
  /** Person ID → the first day a plot may target them again. */
  plotCooldowns: Readonly<Record<string, number>>
  /** The day the marriage offer comes; null while married or when none is due. */
  marriageDay: number | null
  /** The number in the next person ID, `${country}-${nextId}`. */
  nextId: number
}
export function ageOf(rules: GameRules, person: Pick<Person, 'born'>, day: number): number
export function rollTrait(rules: GameRules, dice: DiceState): [string, DiceState]
/** Every ruled country's starting family; birthdays spread with the dice. */
export function withDynasties(state: GameState, rules: GameRules): GameState
/** Who inherits: the chosen heir, else the eldest son, else the eldest daughter; null with no children. */
export function heirOf(dynasty: Dynasty): { person: Person; why: 'chosen' | 'eldestSon' | 'eldestDaughter' } | null
export function isRegency(rules: GameRules, dynasty: Dynasty, day: number): boolean
/** What the ruler adds today: the trait's effects, or in a regency only its stability penalty; 0s without a ruler. */
export function rulerEffects(state: GameState, rules: GameRules, country: string): { stability: Fixed; corruption: Fixed; production: Fixed }
```

- `CountryState` gains `dynasty: Dynasty | null` (null for government `none`); `startingCountries` sets null and
  `newGame` calls `withDynasties` right after `rollCandidates`, before setting each country at its target.
- `StabilityRecord.causes` gains `ruler: Fixed`; `ProvinceOutput.farmingParts` gains `ruler: Fixed`.

- [ ] **Step 1: Write the failing tests**

```ts
// dynasty.test.ts
test('a new game starts each ruled country with its family', …)
  // north: ruler anna regnal 2 trait 'pious', regnal { anna: 2 }, spouse bert (male), children carl, dora, emil
  // in that order; ids 'north-0'… ; successionLaw false; nextId 5; south.dynasty null
test('starting ages are exact on the start date, birthdays spread over the year', …)
  // ageOf(anna) === 40, ageOf(emil) === 8 on the start date; north's five birthdays don't all fall on one day of the year
test('a starting trait left out is rolled, the same for the same seed', …)
test('traits are rolled by their odds', …) // 4000 rolls: pious within 46-54%, tyrant within 10-15%
test('the heir is the chosen heir, else the eldest son, else the eldest daughter', …)
  // carl (eldestSon); chosenHeir 'north-3' → dora (chosen); no sons → eldest daughter; no children → null
test('a regency gives −5 and no trait effects until 16', …)
  // ruler born 10 years ago, trait 'engineer': rulerEffects → { stability: fixed(-5), corruption: 0, production: 0 };
  // a day after the 16th birthday → { stability: 0, corruption: 0, production: percent(10) }
test('a country without a ruler has no ruler effects', …)
// stability.test.ts
test("the ruler's trait is a cause of the target", …) // pious: causes.ruler === fixed(10), target base + 10
// province-output.test.ts
test("the ruler's corruption points join the rate before the clamp", …) // dissolute: rate + percent(5)
test("the ruler's production bonus is its own farming step, and the parts still add up", …)
  // engineer: farmingParts.ruler === mul(afterEvents + flat, percent(10)); minerals and goods rise by the same 10%
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/sim`
Expected: FAIL (no `dynasty.ts`; the new fields don't exist).

- [ ] **Step 3: Implement.**
  - `withDynasties` draws dice countries in rules order. For each country it rolls the ruler (a birthday
    offset, then the trait if null), then the spouse (offset, trait), then each child (offset, trait). Each
    birthday is `born = start − age × year − floor(roll × year)`. The spouse's sex is the ruler's opposite.
  - `stabilityTarget` adds `causes.ruler` from `rulerEffects`.
  - In `provinceOutput`, `worked` becomes `mul(amount, ONE + mod + ruler.production)`, and the ruler's
    corruption joins the rate beside `modifier('corruption')`. `farmingParts.ruler` is
    `mul(afterEvents + foodPerDay, ruler.production)`, and the stability part stays the remainder.
  - Every test literal of `causes` gains `ruler: 0`.

- [ ] **Step 4: Run the sim tests**

Run: `pnpm vitest run src/sim`
Expected: PASS. Earlier tests that pinned dice outcomes may need a new seed (Global Constraints); `newGame`
now draws more dice.

- [ ] **Step 5: Commit**

```bash
git add src/sim
git commit -m "feat(sim): every ruled country starts with its family, and the ruler's trait counts"
```

---

### Task 3: Births, deaths and the crown passing

**Files:**
- Create: `src/sim/succession.ts`, `src/sim/succession.test.ts`, `src/sim/dynasty-day.ts`,
  `src/sim/dynasty-day.test.ts`
- Modify: `src/sim/economy-state.ts` (`PendingEvent`, `Modifier.from`), `src/sim/game.ts` (`GameState.chronicle`,
  `advanceDay`), `src/sim/commands.ts` (`dismissEvent` takes notices), `src/sim/index.ts`
- Test: the two new test files, `src/sim/commands.test.ts`, `src/sim/game.test.ts`

**Interfaces:**
- Consumes: Task 2's `Dynasty`, `Person`, `ageOf`, `rollTrait`, `heirOf`.
- Produces:

```ts
// succession.ts
export interface PersonSnapshot {
  given: string; sex: Sex; regnal: number; trait: string; age: number; role: 'ruler' | 'spouse' | 'child'
}
export type Notice =
  | { notice: 'coronation' | 'crisis'; country: string; ruler: PersonSnapshot; before: PersonSnapshot; how: 'died' | 'abdicated' }
  | { notice: 'birth' | 'death'; country: string; person: PersonSnapshot }
  | { notice: 'plot'; country: string; plot: string; outcome: string; person: PersonSnapshot }
export interface ChronicleEntry { day: number; country: string; kind: 'crowned' | 'elected'; ruler: PersonSnapshot }
export function snapshot(rules: GameRules, dynasty: Dynasty, person: Person, day: number): PersonSnapshot
/** `notice` queued for the player, oldest first; unchanged without a player. */
export function notify(state: GameState, notice: Notice): GameState
/** A child or the spouse leaves (dies or goes); the ruler leaving crowns the heir. */
export function leaveFamily(state: GameState, rules: GameRules, country: string, person: string, how: 'died' | 'left', announce: boolean): GameState
/** The heir crowned, a crisis relative with no heir, or a new Grand Master for an order. */
export function crown(state: GameState, rules: GameRules, country: string, how: 'died' | 'abdicated'): GameState
// dynasty-day.ts
/** Each ruled country in rules order: the birth roll, each death roll, then the deaths, the ruler's last. */
export function dynastyDay(state: GameState, rules: GameRules): GameState
```

- `PendingEvent` gains `| ({ kind: 'notice'; instance: string; day: number } & Notice)`. Instances are
  `notice-${day}-${pending.length}`.
- `Modifier.from` gains `'dynasty'`. The crisis modifier is `{ from: 'dynasty', source: 'crisis', kind:
  'stabilityTarget', amount: crisis.stabilityTarget, province: null, until: day + monthsToDays(crisis.months) }`.
- `GameState` gains `chronicle: readonly ChronicleEntry[]`, newest first, at most `chronicleLength`
  entries; `newGame` starts it empty.
- `dismissEvent` accepts a pending `result` or `notice`.

- [ ] **Step 1: Write the failing tests**

```ts
// dynasty-day.test.ts
test('people die by the yearly chance for their age', …)
  // over 4000 seeded days × many people: a 45-year-old dies at ~2%/year, a child at ~2%/year, a 75-year-old at ~15%/year (±25%)
test('a ruler with a spouse, the mother 18-45, has children at about 15% a year', …) // and none when she's 46
test('a newborn joins the family youngest, with a name of its sex not borne by the living family', …)
test("the player hears of a birth and of a child's or spouse's death", …) // notices 'birth', 'death'; with player null, none
test('dynastyDay draws no dice for a country without a ruler', …)
// succession.test.ts
test('the heir is crowned with the next regnal number for the name', …)
  // anna II's daughter named anna is crowned anna III; regnal { anna: 3 }; chosenHeir null
test("the new ruler's siblings and the old ruler's spouse leave the family", …)
test('when the ruler and the heir die the same day, the next in line is crowned', …)
test('with no heir a relative of the house takes the throne, married, and the crisis begins', …)
  // relative aged 25-50, of the house, with a spouse of the opposite sex; crisis modifier −20 until day + monthsToDays(24);
  // the player's notice is 'crisis'
test('an order elects a new Grand Master aged 45-60, into the chronicle', …) // south as 'order' via withRules
test("the player's own coronation and a great power's pop up; others go to the chronicle", …)
  // announced country → player notice 'coronation'; another → chronicle entry 'crowned', newest first, capped at chronicleLength
test('a crowned child rules through a regency', …) // heir aged 10: isRegency true; causes.ruler fixed(-5)
// game.test.ts
test('advanceDay runs the family after the 1st\'s close and before the event roll', …)
// commands.test.ts
test('a notice is dismissed, not answered', …) // answerEvent → 'ui.event.gone'; dismissEvent removes it
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/sim`
Expected: FAIL (modules missing).

- [ ] **Step 3: Implement.**
  - Dice order in `dynastyDay`, per country: the birth roll (only when it can happen), then on a birth the
    sex, the name and the trait. Then one death roll each for the ruler, the spouse and each child, eldest
    first. Children who died leave first, then the spouse, then the ruler.
  - `crown`, with an heir: the heir becomes the ruler with `regnal = (regnal[given] ?? 0) + 1`; the spouse,
    the other children and `chosenHeir` are cleared.
  - `crown`, with no heir (not an order), rolls the relative: sex, name, age in `crisis.age`, birthday
    offset, trait. Then the spouse: name, age in `crisis.age`, offset, trait. Then it adds the crisis
    modifier.
  - `crown`, for an order, rolls the Grand Master: sex, name, age in `electionAge`, offset, trait.
  - Every `crown` makes a notice (`coronation`, or `crisis` with no heir) when the country is the player's
    or in `announced`, and otherwise a chronicle entry (`elected` for an order). `how` is `'died'` from
    `dynastyDay`.
  - `advanceDay` calls `dynastyDay` after manpower on a 1st (on other days straight after the date moves),
    then `rollEvents`, as the spec's order of the day says.

- [ ] **Step 4: Run the sim tests**

Run: `pnpm vitest run src/sim`
Expected: PASS (re-seed pinned-dice tests as the Global Constraints say).

- [ ] **Step 5: Commit**

```bash
git add src/sim
git commit -m "feat(sim): families are born, die and pass the crown, with notices and a chronicle"
```

---

### Task 4: Heirs and plots

**Files:**
- Create: `src/sim/plots.ts`, `src/sim/plots.test.ts`, `content/base/localization/en/plots.yaml`
- Modify: `src/sim/dynasty-rules.ts` (`plots`), `src/sim/dynasty.ts` (`heirCost`), `src/sim/event-rules.ts`
  (new effects), `src/sim/event-effects.ts`, `src/sim/event-firing.ts`, `src/sim/decisions.ts`,
  `src/sim/commands.ts`, `src/data/content/event-schemas.ts`, `src/data/content/event-content.ts`,
  `src/data/content/dynasty-schemas.ts`, `src/data/content/dynasty-content.ts`, `content/base/common/dynasty.json`,
  `src/ui/event-view.ts`,
  `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`, `src/sim/test-rules.ts`,
  `src/data/content/test-pack.ts`
- Test: `src/sim/plots.test.ts`, `src/sim/commands.test.ts`, `src/data/content/load-content.test.ts`,
  `src/ui/event-view.test.ts`

**Interfaces:**
- Consumes: Task 3's `leaveFamily`, `crown`, `notify`, `snapshot`; 7a's `applyEffects`, `paymentProblem`.
- Produces:

```ts
// event-rules.ts
PlainEffect |= { kind: 'leaveFamily' } | { kind: 'dies' }   // act on targets.person
Effect |= { kind: 'plot'; plot: string }                      // runs a plot on targets.person; not inside gambles or plots
// dynasty-rules.ts
export interface Plot { id: string; target: 'child' | 'ruler'; cooldownYears: number; effects: readonly Effect[] }
DynastyRules.plots: readonly Plot[]
// economy-state.ts
EventTargets.person: string | null       // NO_TARGETS and every literal gain `person: null`
// dynasty.ts
export function heirCost(rules: GameRules, dynasty: Dynasty, person: string): { stability: Fixed; needsLaw: boolean }
// plots.ts
/** Why `plot` can't target `person` now, payment aside; or null. */
export function plotProblem(state: GameState, rules: GameRules, country: string, plot: Plot, person: string): Refusal | null
/** Payment first, then each plot effect's plotProblem: what greys an event option or a decision. */
export function optionProblem(state: GameState, rules: GameRules, country: string, targets: EventTargets, effects: readonly Effect[]): Refusal | null
/** Starts the cooldown, applies the effects on the person, and for the player queues a gamble's result before anything it caused. */
export function runPlot(state: GameState, rules: GameRules, country: string, plot: Plot, person: string): GameState
// commands.ts
Command |= { type: 'nameHeir'; person: string } | { type: 'plot'; plot: string; person: string }
```

Refusal keys: `ui.family.noDynasty`, `ui.family.notFound` (not a child, or not the ruler, as the plot
needs), `ui.family.locked` (params `name`: a chosen heir is alive), `ui.family.needLaw`,
`ui.family.unknownPlot`, `ui.family.noHeir`, `ui.family.plotCooldown` (params `years`, rounded up), and 7a's
`ui.event.needGold`. `defaultChoice`, `commandRefusal`'s `answerEvent`, `decisionProblems` and
`eventPopupView` call `optionProblem` instead of `paymentProblem`.

`dynasty.json` gains the spec's plots table (`plots.yaml` holds `plot.<id>.name`, `plot.<id>.button` and
`plot.<id>.outcome.<outcome>`, all required by the loader):

```json
"plots": [
  { "id": "monastery", "target": "child", "effects": [
    { "kind": "gold", "months": -3 }, { "kind": "stability", "points": -5 }, { "kind": "leaveFamily" } ] },
  { "id": "accident", "target": "child", "cooldownYears": 5, "effects": [
    { "kind": "gold", "months": -1 },
    { "kind": "gamble", "outcomes": [
      { "id": "dies", "chance": 67, "effects": [{ "kind": "dies" }] },
      { "id": "exposed", "chance": 33, "effects": [{ "kind": "stability", "points": -20 }, { "kind": "gold", "months": -3 }] } ] } ] },
  { "id": "abdication", "target": "ruler", "effects": [
    { "kind": "gold", "months": -6 }, { "kind": "stability", "points": -10 }, { "kind": "leaveFamily" } ] },
  { "id": "illness", "target": "ruler", "cooldownYears": 5, "effects": [
    { "kind": "gold", "months": -2 },
    { "kind": "gamble", "outcomes": [
      { "id": "dies", "chance": 67, "effects": [{ "kind": "dies" }] },
      { "id": "exposed", "chance": 33, "effects": [{ "kind": "stability", "points": -25 }, { "kind": "gold", "months": -6 }] } ] } ] }
]
```

- [ ] **Step 1: Write the failing tests**

```ts
// plots.test.ts
test('a monastery takes 3 months of tax and 5 stability, and the child leaves for good', …)
  // gold − 3 × monthOfTax, month.gold.events too; month.stabilityEvents fixed(-5); no death notice
test('an accident kills the child 2 times in 3, and otherwise is exposed', …)
  // 3000 seeds: dies within 63-71%; exposed: stabilityEvents fixed(-20), gold −1T −3T even below 0, child stays
test('a plot can\'t target the same person again within 5 years', …)
  // plotProblem → { reason: 'ui.family.plotCooldown', params: { years: '5' } }; a day after 5 years → null
test('an abdication crowns the heir; a ruler plot needs an heir', …) // coronation notice how 'abdicated'; no children → 'ui.family.noHeir'
test('an illness that kills the ruler shows its result, then the coronation', …) // pending: plot notice, then coronation
test('a plot greys an event option it can\'t run, and the free option still works', …) // optionProblem
test('over a year with plots, every month\'s ledger lines add up to each stock\'s change', …)
// commands.test.ts
test('naming the eldest son is free and locks him in', …)
test('passing over the eldest son costs 10 stability', …) // naming emil: month.stabilityEvents fixed(-10)
test('naming a daughter while a son lives costs 15 and needs the succession law', …)
  // without the law → 'ui.family.needLaw'; with it → fixed(-15), chosenHeir dora
test('a chosen heir locks the choice', …) // second nameHeir → { reason: 'ui.family.locked', params: { name: … } }
test('when the chosen heir dies the lock lifts', …) // primogeniture again; nameHeir accepted
test('plot and nameHeir refusals say why and change nothing', …) // unknownPlot, notFound, needGold, noDynasty
// load-content.test.ts
test('a plot names a known effect kind and has its English text', …) // 'localization/en: plot.monastery.button: missing'
test('a plot effect may not sit inside a gamble or another plot', …)
// event-view.test.ts
test('a 67/33 gamble reads as 2 in 3 and 1 in 3', …) // and 60/40 still reads 3 in 5, 2 in 5
test('person effects read with the person named', …) // "Prince Emil leaves the family for good", "Prince Emil dies"
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/sim src/data/content src/ui/event-view.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement.**
  - **Effects.** `applyEffects` handles `leaveFamily` and `dies` through `leaveFamily(…, announce: false)`;
    the ruler leaving crowns with `how` `'abdicated'` for `leaveFamily` and `'died'` for `dies`. It handles
    `plot` by calling `runPlot` when `plotProblem` is null. `upfrontCost` counts a plot effect's own top-level
    effects. `source.from` widens to `'event' | 'decision' | 'dynasty'`, and plots use `'dynasty'`.
  - **Rule-checked commands.** `nameHeir` adds `heirCost.stability` to `month.stabilityEvents` and sets
    `chosenHeir`. `heirOf` treats a `chosenHeir` no longer among the children as null.
  - **Event view.** It gains `EXPLAINED` entries (`leaveFamily`, `dies` → article `plots`; `plot` expands to
    its plot's lines). It also gains effect keys `ui.event.effect.leaveFamily` "{person} leaves the family for
    good" and `.dies` "{person} dies", their explanations, and the new odds rule (Decisions this plan makes).
    The person's name is the titled name Task 6 builds; for now `effectLines` names them with a
    `personName(game, rules, country, id, text)` helper in `event-view.ts`, which Task 6 moves to
    `family-view.ts`.

- [ ] **Step 4: Run the tests**

Run: `pnpm vitest run`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A src content/base
git commit -m "feat(sim): name an heir, and plots against a child or the ruler, by command"
```

---

### Task 5: Marriage offers and "the prince's nature shows"

**Files:**
- Create: `content/base/common/events/dynasty.json`, `src/sim/marriage.test.ts`
- Modify: `src/sim/dynasty-rules.ts` (`marriage`, `natureShows`), `src/sim/event-rules.ts` (`marry`),
  `src/sim/economy-state.ts` (`EventTargets.matches`), `src/sim/event-firing.ts`, `src/sim/event-effects.ts`,
  `src/sim/dynasty-day.ts`, `src/sim/succession.ts`, `src/sim/dynasty.ts`, `src/data/content/*` (schemas,
  checks), `content/base/common/dynasty.json`, `content/base/localization/en/events.yaml`,
  `src/ui/event-view.ts`, `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`, `src/sim/test-rules.ts`,
  `src/data/content/test-pack.ts`
- Test: `src/sim/marriage.test.ts`, `src/sim/dynasty-day.test.ts`, `src/sim/event-firing.test.ts`,
  `src/data/content/load-content.test.ts`

**Interfaces:**
- Consumes: Tasks 2-4.
- Produces:

```ts
PlainEffect |= { kind: 'marry'; match: number }   // weds the ruler named in targets.person to targets.matches[match]
EventTargets.matches: readonly Person[]            // NO_TARGETS and every literal gain `matches: []`
DynastyRules.marriage: { event: string; delayMonths: number; retryMonths: number; age: readonly [number, number]; matches: number }
DynastyRules.natureShows: { event: string; traits: readonly string[] }
export function fireEvent(state, rules, country, eventId, province: string | null, person: string | null = null): GameState
```

- An event with `weight: 0` is never drawn by `rollEvents`; the loader requires `marriage.event` and
  `natureShows.event` to be country events with weight 0, and every `marry.match` below `marriage.matches`.
- `targetsFor` sets `person` from `fireEvent`'s argument. For an event with a `marry` effect, it rolls
  `marriage.matches` people of the opposite sex to the ruler. Each takes a name, an age in `marriage.age`, a
  birthday offset and a trait, with IDs from `nextId`, which advances.

`dynasty.json` gains `"marriage": { "event": "marriage_offer", "delayMonths": 6, "retryMonths": 12, "age":
[16, 30], "matches": 2 }` and `"natureShows": { "event": "nature_shows", "traits": ["reserved", "dissolute",
"illegitimate", "tyrant"] }`. `events/dynasty.json`:

```json
{ "events": [
  { "id": "marriage_offer", "scope": "country", "weight": 0, "cooldownMonths": 0, "conditions": [], "default": "wealthy",
    "options": [
      { "id": "wealthy", "effects": [{ "kind": "marry", "match": 0 }, { "kind": "gold", "months": 2 }] },
      { "id": "loved", "effects": [{ "kind": "marry", "match": 1 }, { "kind": "stability", "points": 5 }] },
      { "id": "not_yet", "effects": [] } ] },
  { "id": "nature_shows", "scope": "country", "weight": 0, "cooldownMonths": 0, "conditions": [], "default": "accept",
    "options": [
      { "id": "accept", "effects": [] },
      { "id": "monastery", "effects": [{ "kind": "plot", "plot": "monastery" }] },
      { "id": "accident", "effects": [{ "kind": "plot", "plot": "accident" }] } ] } ] }
```

  Their English may name `{person}`, `{trait}` and `{ruler}` (Task 6 fills them).

- [ ] **Step 1: Write the failing tests**

```ts
// marriage.test.ts
test('a widowed ruler gets the marriage offer 6 months later', …) // spouse dies on day d → marriageDay d + monthsToDays(6)
test('a single ruler crowned at 16 or over gets it at once; a younger one on the 16th birthday', …)
test('the offer names two matches of the opposite sex aged 16-30', …)
test('the wealthy match weds and pays 2 months of tax; the loved match weds and gives 5 stability', …)
test('declining brings the offer back a year later', …)
test('another country takes the wealthy match at once', …)
test('a match made to a ruler who has since died weds no one', …)
test('an order and a starting widower: no offer for the order, the widower in 6 months', …)
// dynasty-day.test.ts
test('a trait shows on the 13th birthday, and a bad trait in the heir fires nature shows for the player', …)
  // targets.person is the child's ID; a good trait, or a child not first in line, fires nothing
test('a nature-shows plot is greyed once the child is gone', …) // optionProblem → 'ui.family.notFound'; accept still works
// event-firing.test.ts
test('an event of weight 0 is never drawn at random', …) // oneInDays 1 for a year: no marriage_offer or nature_shows
// load-content.test.ts
test('the marriage and nature-shows events must exist with weight 0', …)
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/sim src/data/content`
Expected: FAIL.

- [ ] **Step 3: Implement.**
  - **Scheduling.** A spouse's death sets `marriageDay` to the later of `day + monthsToDays(delayMonths)`
    and the ruler's 16th birthday. Crowning a single ruler sets the later of `day` and that birthday.
    `withDynasties` sets `start + monthsToDays(delayMonths)` for a widowed starting ruler. An order never
    gets an offer. `marry` sets `marriageDay` to null.
  - **In `dynastyDay`**, after the deaths, each child whose `revealAge` birthday is today is revealed. If
    that child is the heir and has a trait in `natureShows.traits`, `nature_shows` fires with
    `person = child.id`.
  - **Then**, if the ruler is single and `marriageDay ≤ day`, `marriageDay` is set to
    `day + monthsToDays(retryMonths)` first, and then `marriage_offer` fires with `person = ruler.id`.
  - **Event view.** The `marry` line is `ui.event.effect.marry` "Marry {person}, {age}", with its
    explanation and `EXPLAINED` entry (article `rulers-and-traits`).

- [ ] **Step 4: Run the tests**

Run: `pnpm vitest run`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A src content/base
git commit -m "feat(sim): marriage offers, and a bad heir's nature shows at 13"
```

---

### Task 6: Views: the family, traits, notices, the chronicle, the ruler in the tooltips

**Files:**
- Create: `src/ui/family-view.ts`, `src/ui/family-view.test.ts`
- Modify: `src/ui/event-view.ts`, `src/ui/decisions-view.ts`, `src/ui/stability-view.ts`,
  `src/ui/economy-view.ts` (and `Breakdown.mutedNotes`), `src/ui/text-keys.ts`,
  `content/base/localization/en/ui.yaml`, and their tests
- Test: `src/ui/family-view.test.ts`, `src/ui/event-view.test.ts`, `src/ui/decisions-view.test.ts`,
  `src/ui/stability-view.test.ts`, `src/ui/economy-view.test.ts`, `src/ui/text-keys.test.ts`

**Interfaces:**
- Consumes: Tasks 2-5.
- Produces:

```ts
// family-view.ts
/** "Queen Aldona II", "Prince Mindas", "Ilona": the title template for the government, role and sex. */
export function personName(text: Text, rules: GameRules, country: string, who: Pick<PersonSnapshot, 'given' | 'sex' | 'regnal' | 'role'>): string
export function romanNumeral(n: number): string
/** The trait's effects: those in force as rows, the later ones as muted notes "Research +15% (from Phase 11)". */
export function traitBreakdown(rules: GameRules, trait: string, text: Text): Breakdown
export interface FamilyActionView { id: string; label: string; tooltip: string; disabled: string | null; command: Command; testId: string }
export interface PersonView { id: string; name: string; age: string; trait: string; traitTooltip: Breakdown | null }
export interface FamilyView {
  house: string | null
  ruler: PersonView & { regency: string | null; actions: readonly FamilyActionView[] }
  spouse: PersonView | null
  heir: (PersonView & { why: string; actions: readonly FamilyActionView[] }) | null
  /** The other children, eldest first. */
  children: readonly (PersonView & { actions: readonly FamilyActionView[] })[]
}
export function familyView(game: GameState, rules: GameRules, country: string, text: Text): FamilyView | null
export function chronicleView(game: GameState, rules: GameRules, text: Text): string[]
// event-view.ts
EventPopupView.kind: 'event' | 'result' | 'notice'   // a notice has one option, id 'ok', which dismisses it
// economy-view.ts
Breakdown gains mutedNotes?: string[]
```

New `UI_TEXT` keys, with English in `ui.yaml`:

- **Titles:** `titleKey(government, role, sex)` → `ui.title.<government>.<role>.<sex>`, e.g. "Queen {name}"
  (the spec's table and "Decisions this plan makes"; the order has only `ruler`). Listed in `allCodeKeys`.
- **The family section:** `family.title` "Family", `family.ruler` "Ruler", `family.heir` "Heir",
  `family.children` "Children", `family.spouse` "Spouse: {name} · {age}", `family.house` "House {house}",
  `family.person` "{name} · {age} · {trait}", `family.traitHidden` "?", `family.regency` "Regency until 16 ({years} years)",
  `family.why.chosen` "(chosen)", `family.why.eldestSon` "(eldest son)",
  `family.why.eldestDaughter` "(eldest daughter)", `family.nameHeir` "Name heir", and `family.nameHeirCost`
  "Name heir {amount}".
- **Notices:** each has a title and a body: `notice.coronation.title`, `notice.coronation.died` "{before} is
  dead. {ruler}, {age}, is crowned. Trait: {trait}.", `.abdicated`, `notice.regency`, `notice.crisis.*`,
  `notice.birth.*`, `notice.death.*`. Buttons: `notice.longLive` "Long live {ruler}!" and `notice.ok`.
- **The chronicle:** `chronicle.title` "Chronicle", `chronicle.crowned` "{date} · {ruler} of {country} is
  crowned", `chronicle.elected`, `chronicle.empty`.
- **The ruler in the tooltips:** `stability.ruler` "Ruler: {trait} {change}", `stability.regency` "Regency
  {change}", `province.farmRuler` "Ruler", `province.rulerCorruption` "Ruler: {trait} {points} corruption
  points".
- **Trait effects:** `trait.effect.<effect>` for stability, corruption, production and the five later
  effects, plus `trait.later` "{effect} (from Phase {phase})".
- **The crisis modifier's name:** `dynasty.crisis` "Succession crisis".

The phases for later effects are a constant in `family-view.ts`: diplomacy 8, trade 8, attack 9, defense
9, research 11.

- [ ] **Step 1: Write the failing tests**

```ts
// family-view.test.ts (base content, Seirone)
test('the family shows the ruler, spouse, heir and children with titles, ages and traits', …)
  // ruler.name 'Queen Aldona II', house 'House Varena', spouse 'Spouse: Prince Tadas · 46',
  // heir 'Prince Vilius' why '(eldest son)', children ['Princess Rasa', 'Prince Mindas']; Mindas's trait '?'
test('a ruler numbered 1 shows no numeral', …) // Tavrakand: 'King Harshadev'
test('each child has Name heir with its cost, Monastery and Accident; the ruler Abdicate and Illness', …)
  // Rasa: label 'Name heir -15' (Seirone has the law); Mindas 'Name heir -10'; tooltip lists the plot's lines and odds
test('a button that can\'t be used is greyed with the reason', …) // gold 0 → 'Not enough gold'; locked heir → locked text
test('a regency shows its years left', …)
test('the trait tooltip mutes effects whose systems come later', …)
  // Engineer: row 'Production +10%'; mutedNotes ['Research +15% (from Phase 11)']; article 'rulers-and-traits'
test('the chronicle lists coronations newest first', …) // '12 Mar 152 · King Harshadev of Tavrakand is crowned' (date per date.format)
// event-view.test.ts
test('a coronation notice names both rulers and one button', …) // option label 'Long live King Vilius!'
test('a crisis, a birth, a death and a plot result read as notices', …)
test('nature shows and the marriage offer name the person, the trait and the matches', …)
// stability-view.test.ts
test("the stability tooltip names the ruler's trait as a cause, or the regency", …) // 'Ruler: Wise and Benevolent +5'
test('the crisis modifier is named in the stability tooltip', …) // 'Succession crisis -20 · 24 months left'
// economy-view.test.ts
test("the farming tooltip has a Ruler line for an engineer, and the gold tooltip notes the ruler's corruption", …)
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/ui`
Expected: FAIL.

- [ ] **Step 3: Implement.** Move Task 4's `personName` into `family-view.ts`. `eventParams` fills
  `{person}` and `{trait}` from `targets.person` (the trait as the player can see it) and `{ruler}` from the
  ruler. `modifierNotes` names a `from: 'dynasty'` modifier by `ui.dynasty.<source>`. A family button's
  tooltip is the plot's or the heir cost's effect lines joined by newlines, then the reason when greyed.
  `decisionsView`'s module gains `chronicleView`.

- [ ] **Step 4: Run the UI tests**

Run: `pnpm vitest run src/ui`
Expected: PASS, including `text-keys.test.ts` (English has every key).

- [ ] **Step 5: Commit**

```bash
git add src/ui content/base/localization
git commit -m "feat(ui): the family, traits, notices and the chronicle, as views"
```

---

### Task 7: The family section, notices in the pop-up, the chronicle panel

**Files:**
- Modify: `src/ui/GovernmentPanel.tsx`, `src/ui/GovernmentPanel.test.tsx`, `src/ui/EventPopup.tsx`,
  `src/ui/EventPopup.test.tsx`, `src/ui/DecisionsPanel.tsx`, `src/ui/DecisionsPanel.test.tsx`,
  `src/ui/Breakdown.tsx`, `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/e2e-hook.ts`,
  `src/ui/e2e-hook.test.ts`, `src/ui/global.css`

**Interfaces:**
- Consumes: Task 6's views.
- Produces:
  - `GovernmentPanel` gains `family: FamilyView | null` and shows the family section at the top. Test IDs:
    `family-section`, `family-ruler`, `family-spouse`, `family-heir`, `family-child-<person id>`, and on each
    action its `testId`: `name-heir-<id>` or `plot-<plot>-<id>`. The trait opens `traitTooltip` in a
    `Tooltip` with `BreakdownView`.
  - `BreakdownView` renders `mutedNotes` as `<p className="muted">`.
  - `EventPopup` sends `dismissEvent` for a `notice`, as for a `result`.
  - `DecisionsPanel` gains `chronicle: readonly string[]` under its decisions. Test IDs `chronicle`,
    `chronicle-entry`.
  - `e2eRules` also sets every death chance, `childDeath` and `birth.chance` to 0.

- [ ] **Step 1: Write the failing tests**

```ts
// GovernmentPanel.test.tsx
test('the family section shows the ruler, heir and children', …)
test('clicking Monastery sends the plot command for that child', …) // { type: 'plot', plot: 'monastery', person }
test('a greyed family button can\'t be clicked and says why', …)
// EventPopup.test.tsx
test("a notice's button sends dismissEvent", …)
// DecisionsPanel.test.tsx
test('the chronicle lists its entries, or says nothing has happened yet', …)
// e2e-hook.test.ts
test('e2e rules have no deaths or births', …)
// App.test.tsx
test('a child sent to a monastery leaves the family section', …) // press g; click plot-monastery-<mindas>; the row is gone
test('a waiting notice holds the clock until it is dismissed', …)
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm vitest run src/ui`
Expected: FAIL.

- [ ] **Step 3: Implement.** `App` passes `familyView(game, content.rules, player, content.text)` to the
  Government panel and `chronicleView(...)` to the Decisions panel. `held` already counts every pending item,
  notices included.

- [ ] **Step 4: Run the UI tests**

Run: `pnpm vitest run src/ui`
Expected: PASS (re-seed App tests whose clock a family pop-up now holds, per the Global Constraints).

- [ ] **Step 5: Commit**

```bash
git add src/ui
git commit -m "feat(ui): the family in the Government panel, notices in the pop-up, and the chronicle"
```

---

### Task 8: Wiki, docs and the end-to-end test

**Files:**
- Create: `content/base/wiki/en/rulers-and-traits.md`, `content/base/wiki/en/succession.md`,
  `content/base/wiki/en/plots.md`, `tests/e2e/dynasty.spec.ts`
- Modify: `content/base/wiki/en/stability.md`, `events.md`, `src/data/content/base-pack.test.ts` (article
  order), `docs/design/07-leaders-succession.md`, `14-events-decisions.md`, `06-government.md`,
  `17-ui-controls.md`, `02-factions.md`, `open-questions.md`, `roadmap.md`

- [ ] **Step 1: Write the failing end-to-end test** `tests/e2e/dynasty.spec.ts`:

```ts
test('the family shows in the Government panel', async () => {
  // press g; family-ruler contains 'Queen Aldona II'; family-heir contains 'Prince Vilius'
})
test('a child sent to a monastery leaves the family', async () => {
  // press g; within the family-child row containing 'Prince Mindas', click its Monastery button;
  // no row contains 'Prince Mindas'; stat-gold dropped
})
```

- [ ] **Step 2: Build and run it**

Run: `pnpm build:e2e && pnpm playwright test tests/e2e/dynasty.spec.ts`
Expected: PASS if Tasks 1-7 are right (this is the one step that may pass on its first run, as in 6b and 7a;
ledger it if so).

- [ ] **Step 3: Write the wiki and docs.**
  - **`rulers-and-traits.md`** (topic `government`, order 8): the ruler, the 12 traits and their odds, what
    applies now and what comes later, ageing and death, births, reveals at 13, regency, marriage offers.
  - **`succession.md`** (order 9): primogeniture, naming an heir and its costs, the succession law, the lock,
    a coronation, a succession crisis, the White Mountain's elections, the chronicle.
  - **`plots.md`** (order 10): the monastery, accident, abdication and illness, with their costs, odds and
    the 5-year cooldown; nature shows.
  - **Existing articles.** Stability gains the ruler cause and the crisis; Events gains the dynasty's events.
  - **Article order.** The government order in `base-pack.test.ts` becomes `['stability', 'tax-level',
    'revolts', 'advisors', 'manpower', 'events', 'decisions', 'rulers-and-traits', 'succession', 'plots']`.
  - **Design docs.** 07 (traits, death, heirs, regency, crisis, marriage and plots as built; the starting
    families; no longer Proposed where built). 14 (the dynasty events). 06 (the ruler's stability cause). 17
    (the family section, notices, the chronicle). 02 and open questions (the starting rulers, proposed and
    renamable). Roadmap (Phase 7: 7b built 2026-12-06; Phase 7 done).

- [ ] **Step 4: Run every check**

Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add -A content/base docs tests src/data/content/base-pack.test.ts
git commit -m "docs: rulers, succession and plots in the wiki and design docs"
```
