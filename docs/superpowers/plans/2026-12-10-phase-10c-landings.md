# Phase 10c: Landings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Armies cross the sea: a landing borrows cargo ships from the merchant fleet as transports, sails the
path with the strongest dominance, is attacked where hostile fleets sit, and lands to fight at a penalty that
the new landing support operation cuts. On the PR branch `phase-10/landings`.

**Architecture:** `MilitaryState` gains `landings` (one per army at sea) and `NavyState` gains `returning`
(transports sailing home). New sim files: `landings.ts` (the landing's state, its path, the `landArmy` check
and order, the penalty) and `landings-day.ts` (the voyage, interception, landing, transports coming home). An
army at sea stays in `military.armies` with its `province` set to the sea zone it is in, so its upkeep, food
and mercenary contracts run as on land; the land steps that make no sense at sea skip it. The voyage runs
inside `militaryDay` right after marching, so an army that lands counts as arriving that day and its battle
starts at once. Battles record each landing army's penalty (`Battle.landing`), and `sidePower` applies it per
regiment like terrain. Operations gain `support`. The UI gains the at-sea counter (⛵), the army panel's voyage
line, the battle tooltip's Landing line, Landing support in the Operation menu, and Shift with the right-click.

**Tech Stack:** TypeScript, React, PixiJS, Zod (from `src/data/zod.ts`), Vitest, Playwright; pnpm.

**Spec:** `docs/superpowers/specs/2026-12-09-phase-10-navy-design.md` (the 10c parts: Goals 10c, Rules →
Landings, the UI's 10c lines, Data, Testing). Read it with this plan; where they differ, the spec wins.

## Global Constraints

- `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`; rules take
  their data as arguments; randomness only from `src/sim/dice.ts` (this plan's rules roll no dice).
- Every number is a tuning value in `content/base/common/` (`navy.json`, `units.json`), never in code. Amounts
  are `Fixed` (millionths).
- Every player action is a command in the `Command` union, applies at once (even while paused), and a refused
  one returns `{ reason, params }` with a localization key.
- Every string the player reads is a localization key in `content/base/localization/en/` (army text in
  `military.yaml`, operation text in `navy.yaml`) named in `src/ui/text-keys.ts`.
- Zod: `import { z } from '../zod'` (never from `zod`).
- TDD: each step's test is written and seen to fail before the code.
- No new stock moves, so no new ledger lines: an army at sea pays its upkeep and eats as on land (lines Armies
  and its food), and borrowed cargo ships are a count, not a stock.
- **Landing values** (`navy.json` → `landings`, from the spec):
  - transports: **1 cargo per 1,000 soldiers**, rounded up (a carrack carries 2 cargo);
  - voyage: **7 days a zone**;
  - interception: **1 transport sunk per hostile ship a day**; each sunk ship takes **1,000 soldiers per cargo**
    it carried;
  - penalty: **−50%** attack and defense; **−20%** with landing support at dominance **75** or more;
  - Pirate Mercenaries take no penalty (`units.json`: `"landsFreely": true`).
- Refusal text, verbatim from the spec: "Needs {need} cargo ships, {free} free". New (my wording): "At sea",
  "Not a shore", "Start from your own shore", "No sea path", "No shore here" (support on a deep zone).
- Notices (my wording): "Army {number} landed at {province}", "{ships} transports sunk near {zone}: {soldiers}
  soldiers lost", "Army {number} was lost at sea near {zone}".

## Decisions this plan makes (for the developer to check)

1. **A shore** for landings is a land province that touches a sea zone (`ProvinceRules.seaZones` not empty),
   not the `shore` feature, which feeds the economy. In the base game the two agree on every coast.
2. **The path** runs from any zone the start touches to any zone the target touches, all in one body of water.
   It maximises the lowest of the player's dominance along it, then takes the fewest zones, then map order:
   for each distinct dominance value, highest first, a breadth-first search (sources and neighbours in map
   order) over zones at or above it; the first value with a path wins. Other countries have no dominance
   (Phase 13), so their landings take the fewest zones.
3. **Borrowing**: cargo needed = ⌈soldiers ÷ 1,000⌉; caravels go first, then carracks for the rest (an odd
   remainder borrows a whole carrack). Borrowed ships leave `navy.merchant` at once, so the sea routes' need is
   cut by them without new code, and pirates can't sink them twice.
4. **At sea** the army's `province` is the zone its transports are in. It moves to the next zone after 7 days
   there and lands in the target after the last zone's 7, so a voyage takes zones × 7 days. Every army order
   is refused with "At sea". Marching, attrition, a peace's sending home and sieges skip it; upkeep, food,
   morale and contracts don't.
5. **Interception**, each day before the transports move, in their zone: if a naval battle is being fought
   there, or a hostile fleet sits there (at sea, not retreating) and so does a fleet of the landing's country
   (at sea, not retreating), the transports **wait** that day. Otherwise each hostile ship there (fleets at
   sea, not retreating, not in a battle) sinks one transport, caravels before carracks; each takes 1,000
   soldiers per cargo, spread over the regiments by headcount (no elite cut). Hostile is pirates'
   `navalHostile`, so pirates and enemies at war both count.
6. **Lost**: with no transports left, or no soldiers, the army is lost; its commander is killed (the
   "commander killed" notice), its recruited soldiers don't return to the pool. Transports still afloat sail
   home.
7. **Landing** on a target the army may no longer enter (a peace, an alliance gone) puts it in its country's
   nearest own province instead, as a peace's sending home does on land.
8. **The transports return** to the merchant fleet zones × 7 days after the landing. A landing whose army is
   gone (lost, or emptied by an ending mercenary contract) sends its afloat transports home taking the days
   it has sailed.
9. **The penalty** is recorded when the army **starts or joins** a battle on its landing day
   (`Battle.landing[army] = −50%` or `−20%`) and holds for that whole battle. Joining a battle already
   running counts too, so landing into a fight is no softer than landing into an empty province. It adds to
   each regiment's terrain and matchup ratios, as the fortress does not: `landsFreely` regiments add 0.
10. **Landing support** is the operation kind `support` with one zone; its fleets sail to the zone and hold
    it, like a raid, but it needs no war, takes nothing and never ends on its own. A deep zone is refused with
    "No shore here". The −20% needs a fleet of the landing's country on a support operation at sea in a zone
    the target touches, with the player's dominance there at 75 or more, on the landing day.
11. **The right-click** with an army selected: Shift sends `landArmy`; otherwise `moveArmy`, unless its
    refusal is "No land path", then `landArmy` (so a refused landing's reason shows). A pure helper
    `armyOrder` in `military-view.ts` decides; the input layer passes Shift with every right-click.
12. **Notices** go to the player only: landed, transports sunk (one per landing per day it loses ships), lost
    at sea.
13. **e2e** gains a hook `war(country)` that puts the player at war with `country`.

## Review Focus

1. **A peace while the army is at sea**: it is not sent home from the sea; it finishes the voyage and lands in
   its nearest own province, and nothing stays at sea. Pinned in Task 2: `a landing whose target closed lands
   in the nearest own province`.
2. **A mercenary contract that ends at sea and empties the army**: the landing ends, its transports sail home,
   no counter is left on the zone. Pinned in Task 2: `an army emptied at sea ends its landing and its
   transports come home`.
3. **Transports partly sunk, then the army lands**: only the survivors come back, and the merchant fleet ends
   with exactly what it lent less what sank. Pinned in Task 3: `only the transports afloat come home`.
4. **An army at sea and the land rules**: no attrition from a sea zone's supply, no peace sending it home
   mid-voyage, no march, every order refused with "At sea". Pinned in Tasks 1 and 2: `an army at sea refuses
   every order`, `an army at sea takes no attrition and pays upkeep`.
5. **Landing into a battle already being fought**: the army joins the next day and still takes the landing
   penalty for that battle. Pinned in Task 4: `an army landing into a battle joins it with the penalty`.

---

### Task 1: Landing rules, the path and the Land order

**Files:**
- Create: `src/sim/landings.ts`, `src/sim/landings.test.ts`
- Modify: `src/sim/navy-rules.ts` (`NavyRules.landings`), `src/sim/test-rules.ts` (`TEST_NAVY_RULES.landings`),
  `src/data/content/navy-content.ts`, `content/base/common/navy.json`, `src/sim/military.ts` (`MilitaryState.landings`,
  `emptyMilitary`), `src/sim/navy.ts` (`NavyState.returning`, `emptyNavy`), `src/sim/military-commands.ts`
  (`landArmy` in `ArmyCommand`; "At sea" for every army command), `content/base/localization/en/military.yaml`,
  `src/ui/text-keys.ts`, `src/data/content/load-content.test.ts`

**Interfaces:**
- Produces:
  - `NavyRules.landings: { soldiersPerCargo: Fixed; daysPerZone: number; sinkPerShip: number; penalty: Fixed;
    supportedPenalty: Fixed; supportDominance: Fixed }` (penalties as negative ratios, −500_000 and −200_000;
    dominance as Fixed points). JSON: `"landings": { "soldiersPerCargo": 1000, "daysPerZone": 7,
    "sinkPerShip": 1, "penaltyPercent": 50, "supportedPenaltyPercent": 20, "supportDominance": 75 }`.
  - In `landings.ts`: `interface Landing { id: string; country: string; army: string; from: string; to: string;
    zones: readonly string[]; at: number; days: number; transports: { caravel: number; carrack: number } }`;
    `MilitaryState.landings: Readonly<Record<string, Landing>>` (ID `landing-N` from `military.nextId`);
    `NavyState.returning: readonly { country: string; caravel: number; carrack: number; day: number }[]`.
  - `landingOf(state: GameState, army: string): Landing | null`.
  - `isShore(rules: GameRules, province: string): boolean`.
  - `landingPath(state: GameState, rules: GameRules, from: string, to: string): string[] | null`.
  - `cargoNeeded(rules: GameRules, army: Army): number`.
  - `landingProblem(state: GameState, rules: GameRules, country: string, army: Army, to: string): Refusal | null`.
  - `applyLanding(state: GameState, rules: GameRules, army: Army, to: string): GameState`.
  - Command `{ type: 'landArmy'; army: string; to: string }`.

- [ ] **Step 1: Write the failing tests** in `landings.test.ts`, on `withSeaLane` with north at war with south
  (`withWar(s, ['north'], ['south'])`); north's merchant fleet starts with 4 caravels; `addArmy(s, rules,
  'army-1', 'north', 'e', ['levy', 'levy', 'levy'])` (3,000 soldiers). A local `withWestPassage` rules edit adds
  deep zones `west_a` (neighbours north_sea, west_b) and `west_b` (neighbours west_a, south_sea) and adds them
  to north_sea's and south_sea's neighbours.

```ts
test('the landing path runs from a zone the start touches to one the target touches', () => {
  expect(landingPath(start(), rules, 'e', 'c')).toEqual(['north_sea', 'north_deep', 'south_sea'])
})
test('the landing path keeps the weakest zone as strong as it can, then the fewest zones', () => {
  // west: 4 zones at dominance 60; north_deep: 3 zones but 20 in its middle
  expect(landingPath(dominated({ north_deep: 20, west_a: 60, west_b: 60, north_sea: 100, south_sea: 100 }), west, 'e', 'c'))
    .toEqual(['north_sea', 'west_a', 'west_b', 'south_sea'])
  expect(landingPath(start(), west, 'e', 'c')).toEqual(['north_sea', 'north_deep', 'south_sea'])
})
test('a landing needs one cargo per 1,000 soldiers, rounded up', () => {
  expect(cargoNeeded(rules, withSoldiers(army, fixed(2500)))).toBe(3)
})
test('landing borrows caravels from the merchant fleet and puts the army at sea', () => {
  const s = apply(start(), { type: 'landArmy', army: 'army-1', to: 'c' })
  expect(s.navy.merchant.north).toEqual({ caravel: 1, carrack: 0 })
  expect(s.military.armies['army-1']).toMatchObject({ province: 'north_sea', path: [] })
  expect(landingOf(s, 'army-1')).toMatchObject({ from: 'e', to: 'c', at: 0, days: 0,
    zones: ['north_sea', 'north_deep', 'south_sea'], transports: { caravel: 3, carrack: 0 } })
})
test('a landing short of cargo is refused with what it needs and what is free', () => {
  // 5 levies, 4 caravels
  expect(refusal(fiveLevies, { type: 'landArmy', army: 'army-1', to: 'c' }))
    .toEqual({ reason: 'ui.military.refusal.transports', params: { need: 5, free: 4 } })
})
test('carracks make up what the caravels lack', () => { /* 1 caravel, 2 carracks, 3 levies → borrows 1 caravel, 1 carrack */ })
test('a landing must start from its own shore, to a shore it may enter, across the same water', () => {
  // from b (no sea): ui.military.refusal.notOwnShore; to d (no sea): notShore;
  // to c at peace: ui.military.refusal.closed; to a shore of another body of water (rules edit): noSeaPath
})
test('an army at sea refuses every order', () => {
  // moveArmy, stopArmy, splitArmy, mergeArmies, disbandArmy, landArmy → 'ui.military.refusal.atSea'
})
```

- [ ] **Step 2: Run** `pnpm vitest run src/sim/landings.test.ts`. Expected: FAIL (`landings.ts` missing).
- [ ] **Step 3: Add the rules, data and state**: `NavyRules.landings` (schema in `navy-content.ts` converts
  percents to negative ratios and soldiers to Fixed), the `navy.json` block above, `TEST_NAVY_RULES.landings`
  with the same values, `military.landings: {}` and `navy.returning: []` in the empty states.
- [ ] **Step 4: Implement `landings.ts`** per Decisions 1-4: `landingPath` by the threshold search in Decision
  2 (dominance from `dominanceOf`), `cargoNeeded` with `soldiersPerCargo`, `landingProblem` in this order:
  start not the army's country's own shore → `notOwnShore`; target not a shore → `notShore`; target is the
  start → `alreadyThere`; `!mayEnter` → `closed` with `{ province }`; no path → `noSeaPath`; `cargoOf` below the
  need → `transports` with `{ need, free }`. `applyLanding` borrows per Decision 3, adds the landing, and sets the
  army on `zones[0]` with its path cleared. In `military-commands.ts`, `armyRefusal` refuses every army command
  for an army with a landing (`atSea`) right after the in-battle and retreating checks, and `landArmy` calls
  `landingProblem` and `applyLanding`.
- [ ] **Step 5: Add the English text** (`military.yaml` refusals: atSea "At sea", notShore "Not a shore",
  notOwnShore "Start from your own shore", noSeaPath "No sea path", transports "Needs {need} cargo ships, {free}
  free") and name the keys in `text-keys.ts`. Add `a navy file's landings load as Fixed` to `load-content.test.ts`.
- [ ] **Step 6: Run** `pnpm vitest run src/sim/landings.test.ts src/data/content/load-content.test.ts`.
  Expected: PASS. Then `pnpm test`: PASS.
- [ ] **Step 7: Commit** `feat(navy): an army ordered to land borrows transports and puts to sea`.

### Task 2: The voyage and the landing

**Files:**
- Create: `src/sim/landings-day.ts`, `src/sim/landings-day.test.ts`
- Modify: `src/sim/military-day.ts` (`voyageDay` after `marchDay`; marching, attrition and `sendHome` skip
  armies at sea), `src/sim/sieges.ts` (an army at sea besieges nothing), `src/sim/navy-day.ts`
  (`transportsHomeDay` first), `src/sim/military.ts` (`Army.landed`), `src/sim/succession.ts` (notice `landed`)

**Interfaces:**
- Consumes: Task 1's `Landing`, `landingOf`, `applyLanding`.
- Produces:
  - `Army.landed?: { day: number; penalty: Fixed }`, set on the landing day (penalty from Task 4's
    `landingPenalty`; until Task 4, `rules.navy.landings.penalty`).
  - `voyageDay(state: GameState, rules: GameRules): GameState` (in `landings-day.ts`).
  - `transportsHomeDay(state: GameState): GameState`.
  - Notice `{ notice: 'landed'; country: string; army: string; number: number; province: string }`.

- [ ] **Step 1: Write the failing tests** in `landings-day.test.ts` (Task 1's setup, `advanceDay` or
  `militaryDay` + `navyDay` a day at a time):

```ts
test('the transports spend 7 days in each zone and land the army after the last', () => {
  // day 7: north_deep; day 14: south_sea; day 21: in c, landing gone, army.landed.day === landing day
})
test('a landing notice tells the player where the army landed', () => { /* notice 'landed', province 'c' */ })
test('the transports come home 21 days after landing', () => {
  // navy.returning holds 3 caravels until day landing+21, then merchant.north is back to 4
})
test('an army at sea takes no attrition and pays upkeep', () => {
  // soldiers unchanged after 10 days at sea; month.gold.armies charged as on land
})
test('an army at sea is not sent home by a peace and does not march', () => {})
test('a landing whose target closed lands in the nearest own province', () => {
  // peace on day 10 → on day 21 the army stands in nearestOwnProvince(s, rules, 'north', 'c'), landing gone
})
test('an army emptied at sea ends its landing and its transports come home', () => {
  // a sellsword army whose contract ends on day 5 → landing gone, returning { caravel: n, day: 5 + 5 }
})
test('an army that lands where a hostile army stands attacks it that day', () => {
  // south's army in c → a battle in c the landing day, north's army on the attacker side
})
```

- [ ] **Step 2: Run** `pnpm vitest run src/sim/landings-day.test.ts`. Expected: FAIL (`voyageDay` missing).
- [ ] **Step 3: Implement `voyageDay`** (no interception yet; Task 3 adds it): for each landing by ID, its army
  gone → its transports join `navy.returning` with `day = state.day + at × daysPerZone + days` and the landing
  ends (Decision 8); otherwise `days + 1`, at `daysPerZone` move to the next zone (army `province` follows), past
  the last zone land: target enterable → army in `to`, else in `nearestOwnProvince` (Decision 7); path cleared,
  `landed = { day: state.day, penalty }`; transports to `returning` with `day = state.day + zones × daysPerZone`;
  the landing ends; the player hears `landed`. `transportsHomeDay` adds every due entry back to its country's
  merchant fleet. Wire `voyageDay` as `marchDay` → `voyageDay` → `contractsDay` in `militaryDay`, so `arrivals`
  sees the landed army as arriving; skip armies with a landing in `marchDay`, `attritionDay`, `sendHome` and
  sieges.
- [ ] **Step 4: Run** `pnpm vitest run src/sim/landings-day.test.ts`. Expected: PASS. Then `pnpm test`: PASS.
- [ ] **Step 5: Commit** `feat(navy): landings sail the sea and put their armies ashore`.

### Task 3: Interception at sea

**Files:**
- Modify: `src/sim/landings-day.ts`, `src/sim/landings-day.test.ts`, `src/sim/succession.ts` (notices
  `transportsSunk`, `lostAtSea`)

**Interfaces:**
- Consumes: `navalHostile` (pirates.ts), `inNavalBattle` (navy.ts), Task 2's `voyageDay`.
- Produces: notices `{ notice: 'transportsSunk'; country: string; zone: string; ships: number; soldiers: Fixed }`
  and `{ notice: 'lostAtSea'; country: string; number: number; zone: string }`.

- [ ] **Step 1: Write the failing tests** (pirates by `addPirateFleet`; an enemy fleet by `addFleet` for south):

```ts
test('each hostile ship in the zone sinks a transport a day, each taking 1,000 soldiers', () => {
  // pirates of 2 ships in north_deep; the day the army enters it: transports 3 → 1, soldiers 3,000 → 1,000
})
test('soldiers lost at sea are spread over the regiments by headcount', () => {})
test('caravels sink before carracks, a carrack taking 2,000 soldiers', () => {})
test('an enemy fleet at war intercepts too', () => {})
test('an escort in the zone makes the transports wait for its battle', () => {
  // north's fleet in north_deep with the pirates: no transport sunk, days don't advance while the battle runs,
  // the voyage goes on once the pirates are sunk
})
test('an army whose transports are all sunk is lost with its commander', () => {
  // notice lostAtSea; commanderGone 'killed'; army and landing gone
})
test('only the transports afloat come home', () => {
  // 1 of 3 sunk, the army lands → merchant ends at 4 − 1 = 3
})
test('the player hears how many transports sank and the soldiers lost', () => {})
test('a retreating or docked hostile fleet sinks nothing', () => {})
```

- [ ] **Step 2: Run** `pnpm vitest run src/sim/landings-day.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement interception** in `voyageDay`, before `days + 1`, per Decisions 5-6.
- [ ] **Step 4: Run** `pnpm vitest run src/sim/landings-day.test.ts`. Expected: PASS. Then `pnpm test`: PASS.
- [ ] **Step 5: Commit** `feat(navy): hostile fleets sink transports and the soldiers aboard`.

### Task 4: The landing penalty and landing support

**Files:**
- Modify: `src/sim/military.ts` (`Battle.landing`, `PowerBreakdown.landing`), `src/sim/military-rules.ts`
  (`UnitRules.landsFreely`), `src/data/content/military-content.ts`, `content/base/common/units.json`
  (`pirate_mercenary`: `"landsFreely": true`), `src/sim/test-rules.ts` (the `sellsword` test unit lands freely),
  `src/sim/battle-day.ts` (`meetDay` records landing penalties), `src/sim/battles.ts` (`sidePower`),
  `src/sim/landings.ts` (`landingPenalty`), `src/sim/operations.ts`, `src/sim/operations-day.ts`,
  `src/sim/navy.ts` (`Operation.kind` gains `'support'`), `navy.yaml`, `text-keys.ts`; tests in
  `battles.test.ts`, `landings-day.test.ts`, `operations.test.ts`, `operations-day.test.ts`, `load-content.test.ts`

**Interfaces:**
- Produces:
  - `Battle.landing?: Readonly<Record<string, Fixed>>` (army ID → its penalty ratio, ≤ 0).
  - `PowerBreakdown.landing: Fixed` (the weighted ratio it added, ≤ 0).
  - `UnitRules.landsFreely: boolean` (default false).
  - `landingPenalty(state: GameState, rules: GameRules, country: string, to: string): Fixed`.
  - Operation command `{ type: 'startSupport'; fleet: string; zone: string }`; refusal `ui.navy.refusal.noShore`
    "No shore here".

- [ ] **Step 1: Write the failing tests**:

```ts
// battles.test.ts
test('a landing army fights at -50% attack and defense', () => {
  // the same battle with battle.landing = { 'army-1': -500_000 }: power.landing is -500_000 and units × 0.5 more or less
})
test('regiments that land freely take no landing penalty', () => {})
// landings-day.test.ts
test('a battle started on the landing day carries the landing penalty', () => {})
test('an army landing into a battle joins it with the penalty', () => {})
test('a battle started the day after the landing has no penalty', () => {})
test('landing support at 75 dominance cuts the penalty to -20%', () => {
  // north's fleet on support in south_sea, dominance there 75 → -200_000; at 74 → -500_000
})
// operations.test.ts / operations-day.test.ts
test('landing support holds its zone and needs no war', () => {})
test('landing support on a deep zone is refused', () => { /* 'ui.navy.refusal.noShore' */ })
// load-content.test.ts
test('a unit that lands freely loads with landsFreely', () => {})
```

- [ ] **Step 2: Run** the four test files. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** per Decisions 9-10: `landingPenalty` (−20% when a fleet of `country` on a `support`
  operation stands at sea, not retreating, in one of `to`'s sea zones with `dominanceOf` ≥ the threshold; else
  −50%); `voyageDay` stores it in `Army.landed`; `meetDay` writes `battle.landing[id]` for each army with
  `landed.day === state.day` that starts or joins a battle; `sidePower` adds `battle.landing?.[army.id]` to each
  non-`landsFreely` regiment's ratio inside `Math.max(0, ONE + terrain + matchups + penalty + landing)` and
  reports the strength-weighted sum as `landing`. `support` in `operationProblem` (`noShore` when the zone
  touches no land, then `reachProblem`), `applyOperationCommand`, and `operations-day` (sail to the zone and hold
  it, as a raid; `finished` never ends it on its own).
- [ ] **Step 4: Run** the four test files. Expected: PASS. Then `pnpm test`: PASS (existing `PowerBreakdown`
  literals in tests gain `landing: 0`).
- [ ] **Step 5: Commit** `feat(navy): landing armies fight at a penalty that landing support cuts`.

### Task 5: The whole world holds, and the e2e hook

**Files:**
- Modify: `src/data/content/base-pack.test.ts`, `src/ui/e2e-hook.ts`, `src/ui/App.tsx`

**Interfaces:**
- Produces: `E2EGameHook.war(country: string): void` (the player at war with `country`, attacker; through
  `withWar`).

- [ ] **Step 1: Write the failing tests** in `base-pack.test.ts`:

```ts
test('Seirone lands a split army on Aidmir's Saltmere shore in a war', () => {
  // war with Aidmir; Army 1 split, half moved to Torvik; landArmy to quinara → zones ['whale_road', 'saltmere'];
  // after 14 days the army stands in quinara and Seirone's merchant fleet is back to 4 caravels 14 days later
})
test('a landing on the Saltmere is refused for the whole Army 1 with what it needs', () => {
  // 6 regiments: { need: 6, free: 4 }
})
test('ledgers add up with landings at sea and pirates sinking transports', () => {
  // two years: missionYears' setup plus a landing each quarter; every country's month lines add up
})
test('two runs with landings from one seed end the same', () => {})
```

  And in `e2e-hook.test.ts` (or beside the existing hook tests): `war('aidmir')` puts Seirone at war with Aidmir.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/base-pack.test.ts`. Expected: the new tests FAIL until the
  hook exists (the sim ones may pass at once; record it as a ruling and keep them as pins).
- [ ] **Step 3: Implement** the `war` hook and install it in `App.tsx` beside `pirates` and `routeZones`.
- [ ] **Step 4: Run** `pnpm vitest run src/data/content/base-pack.test.ts`. Expected: PASS; the year test still
  under 2 s.
- [ ] **Step 5: Commit** `test(navy): ledgers add up and the year holds with landings`.

### Task 6: Landings on the map and in the panels

**Files:**
- Modify: `src/input/controller.ts`, `src/input/attach-dom.ts` (Shift with the right-click),
  `src/ui/MapView.tsx` (`onRightClick(provinceId, shift)`), `src/ui/App.tsx`, `src/ui/military-view.ts`
  (`armyOrder`, the at-sea counter and texts), `src/render/map-renderer.ts` (⛵ on an army counter at sea),
  `src/ui/battle-view.ts` (the Landing line), `src/ui/navy-view.ts` + `NavyPanel.tsx` (transports away),
  `src/ui/fleet-view.ts` + `FleetPanel.tsx` (Landing support in the menu), `src/ui/ui-state.ts` (picking kind
  `'support'`), `src/ui/event-view.ts` (the three notices), `military.yaml`, `navy.yaml`, `ui.yaml`, `text-keys.ts`;
  their tests

**Interfaces:**
- Consumes: Tasks 1-4.
- Produces:
  - `InputController.pointerUp(button: number, x: number, y: number, shift?: boolean)`; right-click listeners
    `(x: number, y: number, shift: boolean) => void`.
  - `armyOrder(game: GameState, rules: GameRules, player: string, army: string, to: string, shift: boolean):
    MilitaryCommand`.
  - `CounterView` army gains `atSea: boolean`.
  - `Picking.kind: 'patrol' | 'raid' | 'support'`.

- [ ] **Step 1: Write the failing tests**:

```ts
// controller.test.ts
test('a right click passes whether Shift was held', () => {})
// military-view.test.ts
test('a right-click with no land path orders a landing', () => {})
test('Shift with a right-click orders a landing even with a land path', () => {})
test('a right-click on land the army may not enter keeps the march refusal', () => { /* closed, not a landing */ })
test('an army at sea reads where it sails and when it lands', () => {
  // whereText "At sea near North Deep · landing at C in 9 days"; every action greyed "At sea"; counter atSea
})
test('the Military panel says an army is landing', () => {})
// battle-view.test.ts
test('the power tooltip shows the landing penalty', () => { /* "Landing −50%" */ })
// navy-view.test.ts
test('the merchant fleet line counts the cargo away as transports', () => { /* "3 away as transports" */ })
// fleet-view.test.ts / ui-state.test.ts
test('the Operation menu offers Landing support, which picks one zone', () => {})
// event-view.test.ts
test('the landing notices read where the army landed, what sank and who was lost', () => {})
// App.test.tsx
test('a right-click with Shift on a shore across the sea lands the selected army', () => {})
```

- [ ] **Step 2: Run** the test files. Expected: the new tests FAIL.
- [ ] **Step 3: Implement**. Texts: `ui.military.atSea` "At sea near {zone} · landing at {province} in {days}
  days", `ui.military.doingLanding` "Landing at {province}, {days} days", `ui.battle.cause.landing` "Landing
  {percent}", `ui.navy.transportsAway` "{cargo} away as transports", `ui.navy.operation.support` "Landing
  support: {zone}", `ui.navy.doing.support` "Supporting landings in {zone}", `ui.navy.supportPrompt` "Click the
  sea zone to support landings in", the three notices. The ⛵ is drawn after the soldiers on an army counter
  whose `atSea` is true; its place is the zone's centre, where counters already sit for sea provinces.
- [ ] **Step 4: Run** the test files. Expected: PASS. Then `pnpm test`, `pnpm typecheck`, `pnpm lint`: PASS.
- [ ] **Step 5: Commit** `feat(ui): landings from a right-click, the army at sea, landing support`.

### Task 7: Wiki, docs and e2e

**Files:**
- Create: `content/base/wiki/en/landings.md`, `tests/e2e/landings.spec.ts`
- Modify: wiki `armies.md`, `battles.md`, `merchant-fleet.md`, `operations.md`, `units.md`, `navy.md`
  (links); `src/data/content/base-pack.test.ts` (the navy topic's order gains `landings`); the army panel's
  voyage line, the Landing tooltip line and the support menu item link Landings; design docs `12-navy.md` ("As
  built in Phase 10c", the Landings block's values), `11-battle-and-war.md` (landings and the penalty),
  `10-units.md` (Pirate Mercenaries land freely; the "landing bonus" reads as no penalty),
  `17-ui-controls.md` (Shift with the right-click, the at-sea counter), `roadmap.md` (10c built, Phase 10 done)

- [ ] **Step 1: Write the failing tests**: the base-pack navy order with `landings`; a component test that the
  army panel's voyage line links Landings.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Write the articles and doc changes**, and `landings.spec.ts`: the e2e hook's `war('aidmir')`;
  select Army 1 in Seirone; Shift+right-click Quinara shows "Start from your own shore"; right-click Torvik and
  run the clock until the army stands there; Shift+right-click Quinara shows "Needs 6 cargo ships, 4 free";
  split; Shift+right-click Quinara: the army panel reads "At sea near Whale Road"; run the clock until the
  notice "Army 1 landed at Quinara" (or Army 2, whichever half was selected).
- [ ] **Step 4: Run** `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`,
  `pnpm build:e2e`, `pnpm test:e2e`. Expected: all pass.
- [ ] **Step 5: Commit** `docs(navy): landings in the wiki and design docs`.
