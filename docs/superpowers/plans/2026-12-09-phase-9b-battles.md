# Phase 9b: Battles and Rebels — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a player's province revolts, a rebel army rises in it. The player marches on it, and the
battle runs a day at a time with dice, power, losses and morale until one side breaks: it retreats or is
annihilated. Beating the rebels ends the revolt. The battle shows on the map as a crossed-swords marker
between the two sides, and in the left panel with each side's dice and power and the causes behind them. A
notice reports each result. Ruler traits' attack and defense take hold.

**Architecture:** New data in `common/military.json` (`battle`, `rebels`), a `rebels` unit and roster, and
trait attack and defense become `GameRules.military.battle`, `GameRules.military.rebels` and two new `Trait`
fields. The state gains `MilitaryState.battles` and `Army.retreating`. Rebel armies are ordinary armies
whose country is the constant `REBELS` (`'rebels'`), which owns nothing and has no `CountryState`. Three new
sim modules:
- `src/sim/battles.ts`: hostility, side power with its breakdown, losses and morale drain, all pure.
- `src/sim/rebels.ts`: rebels rising and disbanding, and a revolt ended by beating them.
- `src/sim/battle-day.ts`: starting, joining, fighting and ending battles.

`militaryDay` calls the rebel and battle steps after the march. The UI gains `src/ui/battle-view.ts`,
`BattlePanel`, a battle selection in `ui-state`, and battle markers in the counter layout.

**Tech Stack:** TypeScript, React, PixiJS, Vitest (+ jsdom, Testing Library), Zod (import `z` from
`src/data/zod.ts`), Playwright, pnpm.

**Spec:** [docs/superpowers/specs/2026-12-08-phase-9-armies-war-design.md](../specs/2026-12-08-phase-9-armies-war-design.md).
The parts that apply: the 9b goals, "Battles (9b)", "Rebels (9b)", "Units (9a)" (matchups, elite and base,
auxiliaries, terrain), and the 9b lines of "UI", "Data" and "Testing". Read them before Task 1, along with
[Battle and War](../../design/11-battle-and-war.md#battle). The 9a plan
([2026-12-08-phase-9a-armies.md](2026-12-08-phase-9a-armies.md)) and its code show the patterns this plan
follows:
- the sim: `src/sim/military*.ts` and `src/sim/army-paths.ts`
- the views: `src/ui/military-view.ts`
- the left panel: `src/ui/ArmyPanel.tsx`
- the counters: `src/render/army-counters.ts`

## Global Constraints

- **Branch:** `phase-9/battles`. Commit per task; never push without asking the developer.
- **Whole numbers:** every game quantity is a whole number of millionths (`Fixed`); data loads through
  `fixed()` and `percent()`. **Multiply per regiment, never a side's total soldiers by a ratio**: `mul` throws
  past 2^53 (the 9a merge bug). Sums of products that can pass 2^53 use BigInt, as `mergeArmies` now does.
- **No `Math.random`** in `src/sim/`. The battle dice are `rollDie(state.dice, 6)` from `src/sim/dice.ts`,
  drawn in a fixed order: battles by ID, then the attacker's die before the defender's. `src/sim/` imports
  nothing from render, ui, input, app or data.
- **Numbers live in data** (`common/military.json`), never in code. That includes the dice table, the
  morale damage by tag, and the rebels' size.
- **Visible text goes through localization keys** (`UI_TEXT`, with plurals where a number is counted). The
  rebels have no `country.rebels.name`, so views name them through `UI_TEXT.militaryRebels`.
- **A refused command always says why** (`ui.military.refusal.*`), and a refusal never changes the state.
- **Battles move no gold, food, equipment or manpower.** Soldiers lost in battle are gone; nothing returns
  to the pool. Every stock's ledger lines still add up to its change.
- **Only the player acts.** Other countries' armies still never move. Rebels never move, rise only in the
  player's provinces, and none rise when `state.player` is null.
- **A change is ready** when `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`,
  `pnpm build:e2e` and `pnpm test:e2e` all pass.

## Decisions this plan makes (for the developer to check)

- **Matchups apply to whichever stat a regiment fights with.** Each regiment adds +25% × the share of the
  enemy's regiments that are any of its strong-against tags, and −25% × the share that are any of its
  weak-against tags. A regiment counts once even when it has two listed tags.
  - **Why:** the Units doc names it "+25% attack, −25% defense". Taken literally, an attacker's weakness and
    a defender's strength would never count, and pikemen defending against cavalry would gain nothing.
- **Auxiliary archers add only to attack** (their "+5% attack"), per army, up to +25%.
- **A ruler's trait** adds its attack to the side when attacking and its defense when defending. In a
  regency it adds nothing, as with the other trait effects.
- **A regiment's factor** (1 + terrain + matchups + morale penalty) never goes below 0.
- **The side with no power or no soldiers loses the day's morale outright.** If its own power is 0, it
  loses all its morale. The loss ratio is held to 1/3..3 even when one side's power is 0.
- **Both sides at 0 morale on the same day:** the attacker is beaten, and the defender holds the field.
- **Who attacks:** the side whose armies all arrived today. If both sides arrived today, the rebels attack
  (rebels rising count as arriving).
- **Reinforcements:** an army that enters a battle's province, or forms there, goes on the battle's
  `joining` list that day. It joins its side the next day, before the dice. An army on the list counts as
  in battle.
- **The side's morale is shared by maximum, not by headcount.** After each day, the side's total morale
  (the sum of its armies') is set back into its armies in proportion to each army's maximum, so every army
  stands at the side's share of its maximum.
  - **Why:** the spec says "by headcount", but sharing by headcount can push an army with a low maximum
    past it. The two agree whenever the armies' units match.
- **Battle tie-ins with 9a's day:**
  - Armies in battle neither recover morale nor refill.
  - A trained regiment never joins an army in battle or retreating. It forms a new army, which joins the
    battle as a reinforcement.
  - Merge ignores armies in battle or retreating.
  - Assigning, unassigning or dismissing the commander of an army in battle is refused "In battle".
- **Retreat:**
  - **Target:** the nearest province by land steps, over provinces the army may enter, that is friendly
    land (`isFriendlyLand`), not the battle's province, and holds no hostile army. The path there is
    `findPath`.
  - **On the way:** a retreating army starts no battle and joins none until it arrives. It can't be ordered
    ("Retreating"). Its morale starts at 0 and recovers as usual.
- **Marching and the 25% rule:**
  - A move is refused "Morale too low to attack" when the army is below 25% of its maximum and any province
    on its path holds a hostile army.
  - An army on the march below 25% whose next province holds a hostile army stops instead of entering.
  - An army that enters a province with a hostile army stops there and fights.
- **Rebels:**
  - The roster `rebels` has one unit, `rebels`: base class, 2/2, morale 1, tags `infantry` and `base`.
  - Rebels rise at the start of the military day for every province of the player in revolt with no rebel
    army in it. This covers both of 6a's revolt sources (the monthly roll and an event's `revolt` effect).
    A revolt that started yesterday raises its rebels today.
  - Rebels take no attrition, pay no upkeep and eat nothing (they live off the land). They do recover
    morale.
- **Beating the rebels:**
  - It ends the revolt and adds a timed modifier: `from: 'military'`, `source: 'rebelsBeaten'`,
    `localStability` +5 for 12 months. It also removes `holdsRevolt` from that province's event modifiers;
    their stability amount stays until they end. Otherwise the next 1st would restart the revolt at once.
  - The 1st may still roll a new revolt if local stability stays below the threshold. Rebels would then
    rise again.
- **An army that vanishes mid-battle leaves it.** A battle with an empty side ends with no result and no
  notice. Ways an army vanishes: a contract ends, or the rebels disband because the revolt ended by itself.
- **The commander of an annihilated army is killed in 9b** (captives are 9c's). The player hears it through
  the existing `commanderGone` notice, with a new `how: 'killed'`.
- **Battle markers:**
  - The counter layout takes items of their own width. A battle's province lays out its attackers' counters,
    then a 22-pixel ⚔ marker, then its defenders'.
  - Clicking the marker selects the battle. Hovering it shows a short tooltip.
  - Rebel counters have a near-black stripe (`REBEL_STRIPE = 0x202020`).
- **e2e start of a revolt:** the e2e game hook gains `revolt(province)`, which runs an event's `revolt`
  effect on that province. The base pack's only revolt is a 40% gamble.

## Review Focus

1. **Armies that vanish mid-battle:** a mercenary contract ends in battle, or the rebels disband because the
   revolt ended by itself. The battle carries on without them or ends with no result. Nothing throws, and no
   false notice fires. (Task 4 test "an army gone mid-battle leaves it; an empty side ends it with no
   result".)
2. **Powerless sides:** a side whose soldiers are all 0, or whose modifiers sum below −100%, causes no
   division by zero; it loses. (Task 3 test "a side with no power loses all its morale and the ratio stays
   within 1/3..3".)
3. **Both break at once:** both sides reach 0 morale on the same day. Exactly one side is beaten (the
   attacker), with one result and one notice. (Task 4 test "both sides breaking the same day beat the
   attacker".)
4. **Huge battles:** 150 regiments a side, with commanders and archers, run 30 days without a `RangeError`.
   (Task 4 test "two 150-regiment sides fight to the end without overflow".)
5. **Marching through rebels:** an army whose path passes through a rebel province stops there and fights.
   An army below 25% whose next province gains rebels stops short. An order whose path crosses rebels at low
   morale is refused. (Task 5 tests "an army passing through rebels stops and fights them" and "a weak army
   stops short of rebels, and its order through them is refused".)

---

### Task 1: Battle and rebel data

**Files:**
- Modify: `content/base/common/military.json`, `content/base/common/units.json` (unit `rebels`; tag
  `battlemage` on `battlemages`), `content/base/common/rosters.json` (roster `rebels`),
  `content/base/localization/en/military.yaml` (`unit.rebels.name` "Rebels", `roster.rebels.name`
  "Rebels"), `src/data/content/military-content.ts`, `src/sim/military-rules.ts`,
  `src/sim/test-rules.ts`, `src/data/content/test-pack.ts`, `src/data/content/load-content.test.ts`,
  `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces, in `military-rules.ts`:

```ts
export interface BattleRules {
  /** Multipliers for a die of 1..6, in order. */
  dice: readonly Fixed[]
  /** A side's daily loss at an even ratio, as a share of its soldiers (1.5% is 15_000). */
  loss: Fixed
  /** The power ratio for losses is held within 1/ratioLimit..ratioLimit. */
  ratioLimit: Fixed
  /** Elite regiments lose this share fewer soldiers. */
  eliteLossCut: Fixed
  /** Commander bonus per point of offense (attacking) or defense (defending). */
  commanderPerPoint: Fixed
  /** Morale penalty = −moralePenalty × (1 − morale ÷ max). */
  moralePenalty: Fixed
  matchup: { strong: Fixed; weak: Fixed }
  /** Morale points a side loses a day × enemy power ÷ own power. */
  moraleDrain: Fixed
  /** Extra morale points per enemy regiment with the tag; `days` null for every day, else only the first days. */
  moraleDamage: Readonly<Record<string, { points: Fixed; days: number | null }>>
  /** Elite and base regiments' multipliers on the extra morale damage, by their share of the side. */
  extraDamage: { elite: Fixed; base: Fixed }
  annihilate: { withinDays: number; below: Fixed }
  /** Below this share of its maximum morale an army can't attack. */
  attackMorale: Fixed
}

export interface RebelRules {
  roster: string
  peoplePerRegiment: number
  beaten: { localStability: Fixed; months: number }
}

// MilitaryRules gains:
battle: BattleRules
rebels: RebelRules
```

- `military.json` gains (JSON uses the file's `…Percent` naming):

```json
"battle": {
  "dice": [0.75, 0.85, 1, 1, 1.15, 1.25],
  "lossPercent": 1.5,
  "ratioLimit": 3,
  "eliteLossCutPercent": 20,
  "commanderPercentPerPoint": 10,
  "moralePenalty": 0.5,
  "matchupPercent": { "strong": 25, "weak": 25 },
  "moraleDrain": 1,
  "moraleDamage": {
    "artillery": { "points": 0.5 },
    "battlemage": { "points": 0.3 },
    "shock": { "points": 1, "days": 3 }
  },
  "extraDamage": { "elite": 0.5, "base": 2 },
  "annihilate": { "withinDays": 2, "belowPercent": 10 },
  "attackMoralePercent": 25
},
"rebels": { "roster": "rebels", "peoplePerRegiment": 10000, "beaten": { "localStability": 5, "months": 12 } }
```

- The test rules get the same values, a `rebels` test unit (base, 2/2/4/1, tags `infantry`, `base`) in a
  `rebels` roster, and a `mage` test unit (heavy infantry, tags `infantry`, `heavy_infantry`, `battlemage`)
  in roster `test`. Adding to roster `test` must not change 9a's tests. Append the unit last, and fix any
  test that counts the roster.

- [ ] **Step 1: Write the failing tests:**

```ts
// load-content.test.ts
test('battle and rebel rules load from military.json', …)
//   dice = [750_000, 850_000, ONE, ONE, 1_150_000, 1_250_000]; loss 15_000; ratioLimit fixed(3);
//   moraleDamage.shock = { points: ONE, days: 3 }, moraleDamage.artillery.days === null; rebels.peoplePerRegiment 10000
test('the loader reports a dice table not of six, an unknown rebel roster, and a morale-damage tag no unit has', …)
// base-pack.test.ts
test('the rebels roster has the rebels unit: base, 2/2, morale 1, not elite', …)
test('battlemages carry the battlemage tag; every morale-damage tag is on some unit', …)
```

- [ ] **Step 2: Run to verify they fail:** `pnpm exec vitest run src/data`. Expected: FAIL.

- [ ] **Step 3: Implement** the schemas (`dice` exactly 6 positive numbers), the conversion to
  `BattleRules` and `RebelRules`, and the checks in `checkMilitary`. The checks report, each by its path: an
  unknown `rebels.roster`; a `moraleDamage` tag on no unit; a rebels roster that isn't exactly one non-mercenary
  unit.

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint`. Expected: PASS.

- [ ] **Step 5: Commit:** `feat(data): battle and rebel rules, the rebels' roster, and the battlemage tag`.

---

### Task 2: Ruler traits' attack and defense take hold

**Files:**
- Modify: `src/sim/dynasty-rules.ts` (`LATER_TRAIT_EFFECTS = ['research']`; `Trait` gains `attack: Fixed`,
  `defense: Fixed`), `src/data/content/dynasty-content.ts` (`toTraits`), `src/sim/dynasty.ts`
  (`rulerEffects` returns `attack` and `defense`), `src/ui/family-view.ts` (`LATER_PHASE` loses attack and
  defense; `traitBreakdown` shows them as rows, signed percent), the tests beside each

**Interfaces:**
- Produces: `rulerEffects(state, rules, country)` →
  `{ stability, corruption, production, diplomacy, trade, attack, defense }`. In a regency, or with no
  ruler, attack and defense are 0.

- [ ] **Step 1: Write the failing tests:**

```ts
// dynasty.test.ts
test('a conqueror adds 10% attack and defense; a regency adds none', …)   // attack === percent(10)
// family-view.test.ts
test('a trait\'s attack and defense show as rows in force, not as later notes', …)
//   conqueror → rows "Attack +10%", "Defense +10%"; mutedNotes has no "(from Phase 9)"
```

- [ ] **Step 2: Run to verify they fail:** `pnpm exec vitest run src/sim/dynasty.test.ts src/ui/family-view.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint`. Expected: PASS.

- [ ] **Step 5: Commit:** `feat(sim): ruler traits' attack and defense take hold`.

---

### Task 3: Battle state and power

**Files:**
- Create: `src/sim/battles.ts`, `src/sim/battles.test.ts`
- Modify: `src/sim/military.ts` (state types, `emptyMilitary`), `src/sim/index.ts` (exports), every place
  that builds an `Army` (`retreating: false`): `placeRegiment`, `splitArmy` in `military-commands.ts`, the
  standing armies in `game.ts`, and the test helpers

**Interfaces:**
- Produces, in `military.ts`:

```ts
export const REBELS = 'rebels'

// Army gains:
/** Beaten and marching to safety: can't be ordered, starts and joins no battle, until it arrives. */
retreating: boolean

export type BattleSideId = 'attacker' | 'defender'
export interface BattleSide {
  /** Army IDs, in the order they joined. */
  armies: readonly string[]
  /** Soldiers when it started, each reinforcement's added as it joined. */
  start: Fixed
  /** Soldiers lost so far. */
  lost: Fixed
}
export interface PowerBreakdown {
  /** Σ stat × soldiers ÷ regiment size, before any modifier. */
  units: Fixed
  /** Each a ratio, weighted by stat × soldiers: what it added to the regiments' factor. */
  terrain: Fixed
  matchups: Fixed
  morale: Fixed
  /** Ratios weighted by each army's share: archers (attack only), the ruler's trait, food shortage (≤ 0). */
  archers: Fixed
  trait: Fixed
  food: Fixed
  /** Multipliers. */
  commander: Fixed
  dice: Fixed
  total: Fixed
}
export interface BattleDay {
  roll: number
  power: PowerBreakdown
  lost: Fixed
  moraleLost: Fixed
}
export interface Battle {
  id: string
  province: string
  /** Days fought so far. */
  day: number
  attacker: BattleSide
  defender: BattleSide
  /** Armies that arrived today, and join their side tomorrow before the dice. */
  joining: readonly { army: string; side: BattleSideId }[]
  /** The last day fought; null before the first. */
  last: { attacker: BattleDay; defender: BattleDay } | null
}
// MilitaryState gains: battles: Readonly<Record<string, Battle>>   (IDs "battle-N" from nextId)
```

- Produces, in `battles.ts`:

```ts
/** Whether two armies' countries fight on sight: in 9b, exactly one of them is the rebels (9c adds war). */
export function hostile(a: string, b: string): boolean
/** The battle `army` fights in or is joining, or null. */
export function battleOf(state: GameState, army: string): Battle | null
/** A side's armies that still exist. */
export function sideArmies(state: GameState, battle: Battle, side: BattleSideId): Army[]
/** A side's morale and maximum: the sums of its armies'. */
export function sideMorale(state: GameState, rules: GameRules, battle: Battle, side: BattleSideId): { morale: Fixed; max: Fixed }
/** A side's power today with `roll`, and why. */
export function sidePower(state: GameState, rules: GameRules, battle: Battle, side: BattleSideId, roll: number): PowerBreakdown
/** The power ratio attacker ÷ defender held within 1/limit..limit (limit when the defender has none, 1/limit when the attacker has none, 1 when neither). */
export function lossRatio(rules: GameRules, attacker: Fixed, defender: Fixed): Fixed
/** The side's armies after a day's losses at `rate` (a share of each regiment's soldiers, elite × (1 − cut)), and the soldiers lost. */
export function takeLosses(rules: GameRules, armies: readonly Army[], rate: Fixed): { armies: Army[]; lost: Fixed }
/** Morale points the side loses today: drain × enemy ÷ own power (all its morale when own power is 0), plus the enemy's tagged extras × the side's elite/base factor. */
export function moraleLoss(state: GameState, rules: GameRules, battle: Battle, side: BattleSideId, own: Fixed, enemy: Fixed): Fixed
```

  Power, per the spec, for a side using `attack` (attacker) or `defense` (defender):
  - **Regiment:** stat × soldiers ÷ regiment size × max(0, 1 + terrain + matchups + morale penalty).
  - **Army:** the sum of its regiments × (1 + archers + trait) × (1 − food shortage).
  - **Side:** the sum of its armies × the commander bonus × the die's multiplier.

  The parts:
  - **Terrain:** the unit's effects for the province's terrain and each of its features, summed.
  - **Morale penalty:** from the side's share.
  - **Food shortage:** `min(ONE, steps × shortage.perTenPercent)`, the steps from `foodShort`.
  - **Commander bonus:** 1 + the side's best commander's offense or defense × `commanderPerPoint`.

  Rebels have no trait and no shortage. `total` is the power the battle uses. Sums that can pass 2^53 (stat
  × soldiers over 150 regiments) go through BigInt.

- [ ] **Step 1: Write the failing tests** (test rules; the test helpers build a battle by hand):

```ts
test('only the rebels are hostile in 9b', …)                     // hostile('north', REBELS) true; ('north','south') false
test('power is stat × soldiers ÷ 1,000 at full morale on plains', …) // 2 levy attacking: units 4.0, total 4.0 × die 3 (×1.0)
test('the die multiplies a side\'s power by the table', …)        // rolls 1 and 6 → ×0.75 and ×1.25
test('terrain, matchups and the morale penalty add up inside each regiment', …)
//   spear (strong vs cavalry) attacking knights: matchups +25%; at half morale: −25%; mountains rule −15%
test('a weak-against matchup lowers the stat it fights with, scaled by the enemy\'s share', …)
test('the best commander, archers on attack, the ruler\'s trait and food shortage multiply', …)
//   commander offense 3 → ×1.3; 2 archers → +10% attacking, +0 defending; conqueror +10%; 20% food short → −10%
test('a regiment\'s factor never goes below 0', …)
test('a side with no power loses all its morale and the ratio stays within 1/3..3', …)
test('losses follow the ratio, elite lose 20% fewer', …)
//   ratio 2: defender 3% of each regiment, attacker 0.75%; a knight regiment 0.8 × that
test('morale drain is the power ratio plus the enemy\'s artillery, battlemages and early shock', …)
//   shock counts days 1..3 only; a side all base takes double extras; all elite half
test('the breakdown multiplies back to the total', …)
```

- [ ] **Step 2: Run to verify they fail:** `pnpm exec vitest run src/sim/battles.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** the types and `battles.ts`.

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint`. Expected: PASS.

- [ ] **Step 5: Commit:** `feat(sim): battle state, and a side's power, losses and morale drain`.

---

### Task 4: Rebels and the battle day

**Files:**
- Create: `src/sim/rebels.ts`, `src/sim/rebels.test.ts`, `src/sim/battle-day.ts`, `src/sim/battle-day.test.ts`
- Modify: `src/sim/military-day.ts`, `src/sim/military.ts` (`placeRegiment` skips armies in battle or
  retreating), `src/sim/army-paths.ts` (`retreatTarget`), `src/sim/economy-state.ts` (`Modifier.from` gains
  `'military'`), `src/sim/succession.ts` (notices), `src/sim/index.ts`

**Interfaces:**
- Produces:

```ts
// rebels.ts
/** Rebels rise in each of the player's provinces in revolt that has none (max(1, ⌊people ÷ peoplePerRegiment⌋) full regiments of the rebels roster's unit, full morale), with a notice; rebels where no revolt is left disband. */
export function rebelsDay(state: GameState, rules: GameRules): GameState
/** Beaten rebels end the revolt: revolt off, its event holds dropped, +5 local stability for 12 months (from 'military', source 'rebelsBeaten'), local stability recomputed. */
export function endRevolt(state: GameState, rules: GameRules, province: string): GameState

// army-paths.ts
/** Where a beaten army retreats from `from`: the nearest by land steps of the friendly provinces it may enter, other than `from`, with no hostile army (ties in map order); null when none. */
export function retreatTarget(state: GameState, rules: GameRules, army: Army, from: string): string | null

// battle-day.ts
/** A day of battles: yesterday's arrivals join; armies meeting a hostile army start a battle or join one; each battle fights a day; beaten sides retreat or are annihilated. `arrived` holds the armies that entered their province or formed today. */
export function battleDay(state: GameState, rules: GameRules, arrived: ReadonlySet<string>): GameState

// succession.ts, Notice gains:
| { notice: 'rebelsRose'; country: string; province: string; regiments: number }
| { notice: 'battle'; country: string; province: string; won: boolean; enemy: string; lost: Fixed; enemyLost: Fixed; loserFate: 'retreated' | 'annihilated' }
// and commanderGone's how gains 'killed'
```

  **The military day** becomes: march → contracts → `rebelsDay` → `battleDay` (with `arrived`) → attrition →
  refill → morale → upkeep → salaries and aging → training. `arrived` is every army whose province changed
  in the march or that did not exist before it (rebels just risen; a regiment trained today forms its army
  later and joins as a reinforcement the next day).

  **`battleDay`, in order:**
  1. For each battle by ID:
     - Drop armies that no longer exist from its sides and `joining`.
     - Move `joining` into the sides, adding each joiner's soldiers to its side's `start`.
     - If a side is now empty, the battle ends with no result.
  2. Each army not in a battle and not retreating, in a province with a battle:
     - If it is hostile to one side and not the other, it goes on `joining` for the side it is not hostile
       to, and its path is cleared.
  3. Each province with mutually hostile armies (not in battle, not retreating) and no battle starts one:
     - **Sides:** the first army by ID and those not hostile to it, against those hostile to it.
     - **Attacker:** the side whose armies all arrived today. If both arrived today, the side with the rebels.
     - Every participant's path is cleared. `start` is each side's soldiers.
  4. Each battle by ID fights a day:
     - `day + 1`. Roll the attacker's die, then the defender's.
     - Compute both powers on the armies as they stand.
     - Losses: the defender at `loss × ratio`, the attacker at `loss ÷ ratio`.
     - Morale: each side loses its `moraleLoss`. Each side's remaining total (never below 0) is shared back
       by maximum.
     - Record `last`, and add the losses to `lost`.
  5. **The end:** a side is beaten when its morale or its soldiers reach 0. If both, the attacker.
     - **Annihilated** if `day ≤ withinDays`, if its soldiers fall under `below × start`, if it is the
       rebels, or (each army alone) if `retreatTarget` is null.
     - **An annihilated army** is removed. Its commander is killed (`withoutCommander`, and a
       `commanderGone` notice with `how: 'killed'` when the army is the player's).
     - **The others retreat:** morale 0, `retreating: true`, path `findPath` to the target, progress 0.
     - **Beaten rebels** end their province's revolt (`endRevolt`).
     - **The player's side** in a battle hears a `battle` notice. `enemy` is the other side's first army's
       country (or `REBELS`). The losses are the battle's totals.
     - The battle is removed.

  **9a's steps change:**
  - `marchDay` skips rebels.
  - An arriving retreating army (its path now empty) sets `retreating: false`.
  - An army not retreating, below `attackMorale`, whose next province holds a hostile army not retreating,
    stops (path cleared) instead of entering.
  - `attritionDay` and `upkeepDay` skip rebels.
  - `moraleDay` and `refillDay` skip armies in battle.

- [ ] **Step 1: Write the failing tests:**

```ts
// rebels.test.ts
test('a player\'s province in revolt raises rebels: 1 regiment per 10,000 people, at least 1', …)
//   population 34,000 → 3 rebels regiments at full morale, country REBELS; 4,000 → 1; a notice rebelsRose
test('no rebels rise in other countries\' provinces, or with no player', …)
test('rebels where the revolt ended by itself disband', …)
test('an event\'s revolt raises rebels the next day', …)        // applyEffects revolt, then a day
test('ending a revolt drops the event\'s hold and adds +5 local stability for 12 months', …)
// battle-day.test.ts
test('marching onto rebels starts a battle: the arriving army attacks', …)
test('rebels rising where the player\'s army stands attack it', …)
test('a battle fights a day each day with the game\'s dice, the same seed giving the same battle', …)
test('a reinforcement arriving during a battle joins the next day', …)
//   day N arrives → on joining; day N+1 in attacker.armies, start grew by its soldiers
test('a side beaten in the first 2 days is annihilated and its commander killed', …)
test('a side beaten later retreats to the nearest friendly province at 0 morale, unorderable until it arrives', …)
test('a side under 10% of its starting soldiers is annihilated', …)
test('an army with nowhere friendly to go is annihilated', …)
test('beaten rebels are annihilated and the revolt ends', …)
test('the player hears each battle\'s result', …)               // won, enemy REBELS, lost, enemyLost, loserFate
test('both sides breaking the same day beat the attacker', …)
test('an army gone mid-battle leaves it; an empty side ends it with no result', …)
//   a mercenary-only army's contract ends day 2; rebels disbanded by the revolt ending: battle gone, no notice
test('two 150-regiment sides fight to the end without overflow', …)
//   150 knights with commander and archers vs 150 rebels (by hand); 30 days; no throw; one side beaten
test('armies in battle neither recover morale nor refill; rebels take no attrition or upkeep', …)
test('a trained regiment never joins an army in battle: it forms a new army that joins next day', …)
```

- [ ] **Step 2: Run to verify they fail:** `pnpm exec vitest run src/sim/rebels.test.ts src/sim/battle-day.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** `rebels.ts`, `retreatTarget`, `battle-day.ts`, and the changes to 9a's steps.
  Rebels' regiment and army IDs come from `nextId` like any other. Their army number is
  `freeArmyNumber(state, REBELS)`.

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint`. Expected: PASS. If a base-content test
  that pins a dice outcome moves because rebels now rise in the player's revolts, change the setup, never
  the rule, and ledger it as a ruling.

- [ ] **Step 5: Commit:** `feat(sim): rebels rise with revolts, and battles fight a day at a time until one side breaks`.

---

### Task 5: Orders in battle, in retreat, and the 25% rule

**Files:**
- Modify: `src/sim/military-commands.ts`, `src/sim/military.test.ts`, `content/base/localization/en/ui.yaml`

**Interfaces:**
- Consumes: `battleOf` and `hostile` (Task 3).
- Produces: refusals `ui.military.refusal.inBattle` "In battle", `.retreating` "Retreating", and
  `.moraleTooLow` "Morale too low to attack".
  - **In battle:** every army command for an army in battle (including `joining`) is refused `.inBattle`,
    as are `assignCommander` to it and `unassignCommander` or `dismissCommander` of its commander.
  - **Retreating:** an army that is retreating is refused `.retreating`.
  - **25% rule:** `moveArmy` below `attackMorale` whose found path enters a province with a hostile army
    (not retreating) is refused `.moraleTooLow`.
  - **Merge:** `mergeable` leaves out armies in battle or retreating.

- [ ] **Step 1: Write the failing tests:**

```ts
test('an army in battle refuses every order, and its commander can\'t be moved', …)
test('a retreating army refuses orders until it arrives', …)
test('an army passing through rebels stops and fights them', …)   // path a → b (rebels) → c: stops in b, battle
test('a weak army stops short of rebels, and its order through them is refused', …)
//   morale 20%: moveArmy to a province past rebels → moraleTooLow; already marching, rebels rise ahead → stops
test('merge leaves out armies in battle or retreating', …)
```

- [ ] **Step 2: Run to verify they fail:** `pnpm exec vitest run src/sim/military.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint`. Expected: PASS.

- [ ] **Step 5: Commit:** `feat(sim): armies in battle or retreat can't be ordered, and below 25% morale can't attack`.

---

### Task 6: Views

**Files:**
- Create: `src/ui/battle-view.ts`, `src/ui/battle-view.test.ts`
- Modify: `src/ui/military-view.ts` (+ test), `src/ui/event-view.ts` (+ test: notices and the military
  modifier's name), `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`

**Interfaces:**
- Produces, in `battle-view.ts`:

```ts
export interface BattleSideView {
  /** "Seirone", or "Rebels" */
  name: string
  /** "Attacking" or "Defending" */
  roleText: string
  armies: { id: string; title: string }[]
  /** "11,400" */
  soldiersText: string
  /** "Lost 600 today, 1,200 in all" */
  lostText: string
  morale: { text: string; share: number }
  /** "Rolled 5: ×1.15"; null before the first day. */
  diceText: string | null
  /** "Power 84.2"; null before the first day. */
  powerText: string | null
  /** The power's causes, one per line: units, then each modifier that isn't 0, then the total. */
  powerTooltip: string[]
  /** The side's best commander for the stat it uses, or "No commander". */
  commanderText: string
}
export interface BattleView {
  id: string
  /** "Battle of Koskenmaa" */
  title: string
  province: string
  /** "Day 3" */
  dayText: string
  attacker: BattleSideView
  defender: BattleSideView
}
export function battleView(game: GameState, rules: GameRules, id: string, text: Text): BattleView | null
/** The marker's tooltip: the title, the day, and each side's name, soldiers and morale. Null for a battle that is over. */
export function battleTooltip(game: GameState, rules: GameRules, id: string, text: Text): string[] | null
```

- `military-view.ts` changes:
  - **`ArmyView`** gains `battle: string | null`.
  - **`whereText`:** "In battle at Koskenmaa, day 3" for an army in battle, or "In Valdren · retreating to
    Hessmoor, 4 days" for one retreating (plural `MILITARY_RETREATING`).
  - **Rebels' title:** `UI_TEXT.militaryRebelsTitle` "Rebels in {province}". The army panel shows no
    upkeep or supply lines for them (null `upkeepText` and `supplyText`).
  - **`MilitaryPanelView.armies[].doingText`:** "In battle at {province}", or "Retreating to {province},
    {days} days" (plural `MILITARY_DOING_RETREATING`).
  - **`counterViews`** returns `MapCounter`-ready items, a union:
    `{ kind: 'army'; id; province; country; soldiersText; morale; selected }` and
    `{ kind: 'battle'; id; province; selected }`. A battle's province lists its attackers' counters, then
    the marker, then its defenders'. `selected` takes `{ army: string | null; battle: string | null }`.
- **Notices** (in `event-view.ts`'s `noticePopup`, with `province` set to the notice's province):
  - `rebelsRose`: title "Rebels rise in {province}". Body, plural on the regiments: "{count} regiments of
    rebels rise in {province}. Beat them to end the revolt."
  - `battle`: title "Victory at {province}" or "Defeat at {province}". Body: "We lost {lost} soldiers and
    {enemy} lost {enemyLost}." followed by "{loser} retreated." or "{loser} were annihilated." Here
    `{enemy}` and `{loser}` are the country's name or "the rebels".
  - `commanderGone` with `killed`: "{commander} fell in battle, aged {age}."
- **Modifier names:** `from: 'military'` reads `ui.military.modifier.<source>`, so
  `ui.military.modifier.rebelsBeaten` is "Rebels beaten in {province}".

- [ ] **Step 1: Write the failing tests:**

```ts
// battle-view.test.ts
test('a battle shows both sides\' soldiers, morale, dice and power', …)
//   title "Battle of …", "Day 1", attacker "Attacking", "Rolled 4: ×1", "Power 4"
test('the power tooltip lists each cause that isn\'t zero, ending in the total', …)
//   commander ×1.3, terrain −15%, dice ×1.15, "= 84.2"; no "Food shortage" line when there is none
test('the rebels are named "Rebels"', …)
test('the marker\'s tooltip names the battle, its day and both sides', …)
// military-view.test.ts
test('an army in battle says where and which day; a retreating one where it goes', …)
test('counters lay out a battle as attackers, the marker, then defenders', …)
test('rebels are titled by their province and show no costs', …)
// event-view.test.ts
test('a battle notice says who won, the losses and the loser\'s fate', …)
test('a rebels notice names the province and its regiments', …)
test('a commander killed in battle says so', …)
test('the rebels-beaten modifier is named for its province', …)
```

- [ ] **Step 2: Run to verify they fail:** `pnpm exec vitest run src/ui`. Expected: FAIL.

- [ ] **Step 3: Implement.** Every new key goes in `UI_TEXT` (or a plural constant) and in English.

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint`. Expected: PASS.

- [ ] **Step 5: Commit:** `feat(ui): the battle view, battle and rebel notices, and armies in battle or retreat`.

---

### Task 7: The battle on the map and in the left panel

**Files:**
- Create: `src/ui/BattlePanel.tsx`, `src/ui/BattlePanel.test.tsx`
- Modify: `src/render/army-counters.ts` (+ test), `src/render/map-renderer.ts`, `src/ui/MapView.tsx`,
  `src/ui/App.tsx` (+ test), `src/ui/ArmyPanel.tsx` (+ test), `src/ui/ui-state.ts` (+ test), `src/ui/global.css`

**Interfaces:**
- Consumes: Task 6's views.
- Produces:
  - **`army-counters.ts`:**
    - `counterLayout(items: readonly { id: string; at: Point; width: number }[], camera)` returns
      `CounterBox { id, x, y, width, height }`. Each row is centred, from the sum of its widths and the
      gaps between them.
    - `counterAt` returns the item's `id`.
    - `BATTLE_MARK_WIDTH = 22`.
  - **`MapCounter`** becomes the union of Task 6 plus `at`.
  - **The renderer draws a marker:** the counter plate's height and fill, "⚔" centred, and a white outline
    when selected. Rebels get `REBEL_STRIPE`.
  - **`MapView`:**
    - Gains `onBattleClick(battle: string)`. A click on a counter dispatches by the item's kind.
    - `onArmyHover` becomes `onCounterHover(id: string | null, at: Point | null)`.
    - The e2e hook's `counterAt(id)` takes either kind.
  - **`ui-state`:**
    - Gains `selectedBattle: string | null` and the event `{ type: 'selectBattle'; battle: string | null }`.
    - A battle, an army and a province are never selected together.
    - Esc closes a battle like an army.
  - **`BattlePanel`:**
    - **Props:** `{ view: BattleView; onSelectArmy(id); onSelectProvince(key); onClose() }`. Shown on the
      left in place of the army panel.
    - **Content:** the title with a WikiLink to `battles`, the day, and the two sides side by side (role,
      name, soldiers, lost, morale bar with a WikiLink to `morale`, commander, dice, power with its tooltip,
      and the armies as links).
    - **Test IDs:** `battle-panel`, `battle-attacker`, `battle-defender`.
  - **App:**
    - Shows the BattlePanel for `selectedBattle`, and closes it when the battle is over.
    - The counter tooltip shows `battleTooltip` for a marker.
  - **`ArmyPanel`:** the where-link selects the army's battle when `view.battle` isn't null (new prop
    `onSelectBattle`). The cost lines are hidden when null.

- [ ] **Step 1: Write the failing tests:**

```ts
// army-counters.test.ts
test('a row of counters and a marker is centred by their widths', …)   // 60 + 4 + 22 + 4 + 60
test('counterAt finds the marker', …)
// ui-state.test.ts
test('selecting a battle clears the army and province, and Esc closes it', …)
// BattlePanel.test.tsx
test('the battle panel shows both sides and links each army', …)
test('the power shows its causes in a tooltip', …)
// ArmyPanel.test.tsx
test('an army in battle links to its battle', …)
// App.test.tsx
test('clicking a battle marker shows the battle; it closes when the battle ends', …)
```

- [ ] **Step 2: Run to verify they fail:** `pnpm exec vitest run src/render src/ui`. Expected: FAIL.

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint && pnpm build`. Expected: PASS.

- [ ] **Step 5: Commit:** `feat(ui): battles on the map and in the left panel`.

---

### Task 8: Wiki, docs and the end-to-end test

**Files:**
- Create: `content/base/wiki/en/battles.md`, `content/base/wiki/en/morale.md`, `tests/e2e/battles.spec.ts`
- Modify:
  - **The game:** `content/base/wiki/topics.json` (Battles and Morale in topic `army`, after Armies),
    `content/base/localization/en/wiki.yaml`, and `src/data/content/base-pack.test.ts` (article order).
  - **Wiki articles:** `revolts.md` (rebels rise; beat them to end it), `units.md` (matchups, elite and base,
    terrain and morale damage now in battle), `armies.md` (in battle, retreating, the 25% rule),
    `rulers-and-traits.md` (attack and defense in force).
  - **e2e:** `src/ui/e2e-hook.ts` (+ test: `E2EGameHook.revolt(province)`), `src/ui/App.tsx` (install it),
    `tests/e2e/launch-app.ts` (`raiseRevolt`).
  - **Design docs:** `docs/design/11-battle-and-war.md` ("As built in Phase 9b" with the values and the
    calls above), `docs/design/10-units.md` (its "Not yet" line), `docs/design/06-government.md` (rebels),
    `docs/design/07-leaders-succession.md` (trait attack and defense in force), `docs/design/17-ui-controls.md` (the
    battle marker and panel), `docs/design/roadmap.md` (9b built).

- [ ] **Step 1: Write the failing e2e test:**

```ts
test('a revolt raises rebels; marching on them wins the battle and ends the revolt', …)
//   raiseRevolt(page, 'koskenmaa'); run the clock a day → the notice "Rebels rise in Koskenmaa" → its button;
//   click Seirone's army-1 counter, right-click Koskenmaa (off its counters if they take the click);
//   run the clock → the notice "Victory at Koskenmaa"; the province panel of Koskenmaa shows no revolt
```

- [ ] **Step 2: Run to verify it fails:** `pnpm build:e2e && pnpm exec playwright test tests/e2e/battles.spec.ts`. Expected: FAIL.

- [ ] **Step 3: Write** the articles (every term the UI links: battles, morale) and the doc updates, and
  make the e2e test pass.

- [ ] **Step 4: Run** the whole ready check: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test &&
  pnpm build && pnpm build:e2e && pnpm test:e2e`. Expected: PASS.

- [ ] **Step 5: Commit:** `docs: battles and morale in the wiki and design docs, and the rebels end-to-end test`.
