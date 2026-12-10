# Phase 10b: Dominance, Missions and Pirates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sea routes that follow real sea zones, the player's naval dominance per zone with its map mode (F4),
fleets run by operations (patrol, convoy, raid), pirates that appear on weakly held routes and sink cargo ships,
and the Pirate invasion event, on the PR branch `phase-10/missions`.

**Architecture:** `NavyState` gains `dominance`, `operations`, `duties` and `pirates`. New sim files:
`dominance.ts` (naval power, the daily dominance step), `pirates.ts` (the pirates' side, spawning, sinking,
leaving), `operations.ts` (operation state, commands and checks) and `operations-day.ts` (fleets on operations
choosing where to sail, raids). `sea-paths.ts` gains `seaRouteZones`. Pirates are a fleet country of their
own, `PIRATES`, as `REBELS` is for armies; naval battles use a new `navalHostile` so pirates fight only the
player. All four new day steps run inside `navyDay`. The UI gains the F4 mode, trade lines along sea zones,
black pirate counters, the fleet panel's Operation menu with a zone picker, and the Navy panel's operations.

**Tech Stack:** TypeScript, React, PixiJS, Zod (from `src/data/zod.ts`), Vitest, Playwright; pnpm.

**Spec:** `docs/superpowers/specs/2026-12-09-phase-10-navy-design.md` (the 10b parts, and 10a's where 10b
builds on them). Read it with this plan; where they differ, the spec wins.

## Global Constraints

- `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`; rules take
  their data as arguments; randomness only from `src/sim/dice.ts`.
- Every number is a tuning value in `content/base/common/` (`navy.json`, the events files), never in code.
  Amounts are `Fixed` (millionths); dominance is `Fixed` points, 0 to `100 * ONE`.
- Every player action is a command in the `Command` union (the `NavyCommand` part), applies at once (even while
  paused), and a refused one returns `{ reason, params }` with a localization key.
- Every string the player reads is a localization key in `content/base/localization/en/` (navy text in
  `navy.yaml`) named in `src/ui/text-keys.ts`.
- Zod: `import { z } from '../zod'` (never from `zod`).
- TDD: each step's test is written and seen to fail before the code.
- Every stock change has a ledger line. New lines: gold `raids`, `pirates`; food `raids`, `pirates`; minerals
  `pirates`; goods `pirates`; equipment `pirates`.
- **Navy values** (`navy.json`, from the spec):
  - dominance: starts 0; with the player's fleets in a zone it moves **5** points a day toward
    100 × player power ÷ (player power + hostile power); with none it falls **2** a day, **5** with hostile
    ships there; never below 0 or above 100. Naval power = Σ over ships of attack × (1 + the zone's terrain
    attack) × hull ÷ full hull.
  - operations: patrol stay **10** days per zone; raid share **20%**.
  - pirates: spawn where dominance < **50** with chance **5% × (50 − dominance) ÷ 50**; at most
    max(1, floor(zones ÷ **10**)) pirate fleets per body of water, one per zone; size by a d6 **[2, 2, 3, 3, 4,
    4]**; galleys in coastal zones, caravels in deep ones; morale **1.5** a ship; they leave after **6**
    months; every **7** days each sinks **one cargo ship per 2** pirate ships, rounded up.
  - Pirate invasion: **30%** to repel per protection (a fortress in the province, an army of the player there,
    the player's dominance **50**+ in a zone the province touches).
- Refusal texts, verbatim: "Not at war", "No sea path", "Galleys can't sail the deep sea", "No enemy shore
  here", "Not a sea route"; new "Pick at least one sea zone", "No such operation". Notices: "Pirates sank
  {count} cargo ships near {zone}", "Pirates have appeared near {zone}". Event outcome: "We repulsed the
  pirates!"

## Decisions this plan makes (for the developer to check)

1. **A sea route's zones**: the fewest-zones chain from any zone touching one of the owner's Trading port
   provinces to any zone touching one of the partner's, sources in map order, neighbours in map order (so ties
   go by map order). `seaRouteZones` also names the two port provinces at its ends, for the map line.
2. **Pirates** are fleets of the country `PIRATES = 'pirates'` (no country state, no ports). `navalHostile(a,
   b)`: pirates against the player only; otherwise at war. Their fleets keep no supplies (`rangeDay` skips
   them), never move, and hold `station` = their zone. `navy.pirates[fleetId] = { leaves }`, a day number.
3. **A leaving pirate fleet** in a battle stays until the battle ends, then leaves the next day.
4. **Pirates' weekly sinking** runs on days where `state.day % 7 === 0`, for every pirate fleet at once, so the
   notice is one a week at most: the total sunk, named by the zone where the most sank (ties map order).
5. **A sunk cargo ship's loss** = the route's monthly capacity × 7 ÷ 30 ÷ the route's need, × the ship's cargo
   (a carrack loses twice a caravel's). On a buy route it is gold (gold line Pirates). On a sell route it is
   the route's good, in units of that value, from the stock it came from (that stock's Pirates line), never
   below 0; luxuries have no stock, so a luxury sell route loses the gold instead. The spec names only goods
   for selling; food, minerals and equipment get the same treatment so every sell route loses what it carried.
6. **Operation state**: `navy.operations[id]` (ID `operation-N` from `navy.nextId`) and `navy.duties[fleetId]`
   (where the fleet is in its job). A patrol's zones go to its fleets in contiguous runs, the first fleets
   taking one more when they don't divide evenly; with more fleets than zones, fleet i takes zone i mod n.
7. **A fleet on an operation back in port after a retreat** waits there until its morale is full, then goes
   back to work. Hull is not waited for (repair takes months).
8. **An operation ends** when it has no fleets, a convoy's route is gone or doesn't run by sea, or a raid's
   zone touches no land of a country at war with the player (a peace ends raids).
9. **Raids** take 20% of each enemy province's day of tax after corruption (gold) and farming (food), for
   provinces touching the zone, owned by a country at war with the player and not outside its economy
   (occupied or in revolt); never more than the owner holds. Several fleets raiding one zone take it once.
10. **The Pirate invasion event** is a province event with two new conditions (`isPlayer`, `shore`) and one
    new effect `repel` (a two-outcome roll whose first outcome's chance is 30% per protection). Weight 2,
    cooldown 24 months (rarer than every existing event but Advisor retires, which ties). Raided: −1 month of
    tax, −3% population, −30 days of the province's food.
11. **The F4 zone tooltip**: in the Naval dominance mode, hovering a sea zone with no counter under the cursor
    shows "Dominance {points}" and the fleets there, in the counter tooltip's box.
12. **The patrol picker** is UI state (`picking`), not game state: picked zones are sent in one `startPatrol`
    command on Done. Esc cancels picking before it opens the game menu.
13. **e2e builds** set the pirates' spawn chance to 0 (`e2eRules`), and the e2e hook gains `pirates(zone,
    ships)` and `routeZones(partner)`, so the pirate test is not left to dice.

## Review Focus

1. **A convoy whose route closes** (war with the partner, an embargo, the partner's port lost): the operation
   ends and its fleets stop where they are, idle; nothing loops on a missing path. Pinned in Task 6: `a convoy
   ends when its route stops going by sea`.
2. **Pirates and someone else's fleets in one zone**: no battle, and pirates sink nothing of anyone's but the
   player's; a Saltmere zone with Dagoria's standing fleet still spawns pirates. Pinned in Task 2: `pirates
   ignore other countries' fleets` and Task 3: `pirates spawn beside another country's standing fleet`.
3. **The merchant fleet runs out while pirates sink**: with 0 cargo ships nothing sinks and no notice says
   otherwise; a carrack sinks only when no caravel is left. Pinned in Task 4: `with no cargo ships left
   pirates sink nothing` and `caravels sink before carracks`.
4. **A galley fleet on a patrol or convoy over a deep zone**: refused with "Galleys can't sail the deep sea",
   and a galley merged into a patrolling fleet takes the fleet off its operation (hand order) rather than leaving
   it stuck. Pinned in Task 5: `a patrol over a deep zone is refused for a galley fleet` and `merging takes both
   fleets off their operations`.
5. **Dominance with a hostile fleet and no player fleet**: falls 5 a day, never below 0, and an entry at 0 is
   removed. Pinned in Task 1: `dominance falls faster with hostile ships and stops at 0`.

---

### Task 1: Sea route zones, naval power and dominance

**Files:**
- Modify: `src/sim/sea-paths.ts` (`seaRouteZones`)
- Create: `src/sim/dominance.ts`
- Modify: `src/sim/navy.ts` (`NavyState.dominance`, `emptyNavy`), `src/sim/navy-rules.ts`
  (`NavyRules.dominance`), `src/sim/navy-day.ts` (run `dominanceDay` after the battles)
- Modify: `content/base/common/navy.json`, `src/data/content/navy-content.ts` (and its schema),
  `src/sim/test-rules.ts` (`TEST_NAVY_RULES.dominance`; new helper `withSeaLane`)
- Test: `src/sim/sea-paths.test.ts`, `src/sim/dominance.test.ts` (new), `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // sea-paths.ts
  /** The zones a sea route between `owner` and `partner` sails, and the Trading port provinces at its ends; null when it doesn't go by sea. */
  export function seaRouteZones(state: GameState, rules: GameRules, owner: string, partner: string):
    { from: string; zones: string[]; to: string } | null
  // navy-rules.ts
  dominance: { gain: Fixed; loss: Fixed; hostileLoss: Fixed }   // points a day
  // navy.ts
  NavyState.dominance: Readonly<Record<string, Fixed>>   // zone → points; missing is 0
  // dominance.ts
  export function navalPower(rules: GameRules, fleets: readonly Fleet[], zone: string): Fixed
  export function dominanceOf(state: GameState, zone: string): Fixed
  export function dominanceDay(state: GameState, rules: GameRules): GameState
  // test-rules.ts: withSouthPort plus e with a trading port, shipyard and military port, so north–south goes
  // by sea over north_sea, north_deep, south_sea.
  export function withSeaLane(edit?: (rules: Mutable<GameRules>) => void): GameRules
  ```
- Consumes: `routePath`, `hasBuilding` (port), `navalHostile` is Task 2's; until then `dominanceDay` counts
  fleets at war with the player as hostile, and Task 2 swaps in `navalHostile`.

- [ ] **Step 1: Write the failing tests**

  `sea-paths.test.ts`:
  ```ts
  test('a sea route sails the fewest zones between the two trading ports', () => {
    const rules = withSeaLane()
    const s = newGame(rules, 'north')
    expect(seaRouteZones(s, rules, 'north', 'south')).toEqual({
      from: 'e', zones: ['north_sea', 'north_deep', 'south_sea'], to: 'c',
    })
  })
  test('a route that goes overland has no sea zones', () => {
    const rules = testRules()
    expect(seaRouteZones(newGame(rules, 'north'), rules, 'north', 'south')).toBeNull()
  })
  test('ports on one zone sail just that zone', () => {
    const rules = withHarbour()
    expect(seaRouteZones(newGame(rules, 'north'), rules, 'north', 'east')?.zones).toEqual(['north_sea'])
  })
  ```
  `dominance.test.ts` (fleets from `addFleet`; at war via `withWar`):
  ```ts
  test('naval power sums attack with terrain and hull', () => {
    // a carrack (8) at half hull in north_deep (+10%) and a caravel (3): 8 × 1.1 × 0.5 + 3 = 7.4
  })
  test("dominance rises 5 a day toward the player's share and stops there", () => {
    // north's fleet alone in north_sea: 5, 10, … 100 after 20 days, never above
  })
  test("with a hostile fleet the target is the player's share of power", () => {
    // equal power at war: target 50; from 48 it goes to 50, not 53; from 60 it falls to 55
  })
  test('dominance falls 2 a day with no player fleet', () => {})
  test('dominance falls faster with hostile ships and stops at 0', () => {
    // from 7 with an enemy fleet there and none of north's: 2, then 0, and the entry is gone
  })
  test('docked and retreating fleets hold no zone', () => {})
  ```
  `base-pack.test.ts`: `test("Seirone's route to Dagoria sails Saltmere zones", …)` asserting the zones are
  non-empty, all in the Saltmere's water, and start next to Seirone's port and end next to Dagoria's.

- [ ] **Step 2: Run them to see them fail**

  Run: `pnpm vitest run src/sim/sea-paths.test.ts src/sim/dominance.test.ts src/data/content/base-pack.test.ts`
  Expected: FAIL (`seaRouteZones`, `withSeaLane` and `dominance.ts` don't exist).

- [ ] **Step 3: Implement**

  `seaRouteZones`: null unless `routePath(...) === 'sea'`; a breadth-first search over all zones (deep ones too:
  cargo ships sail them), seeded with the zones of the owner's port provinces in map order. `dominanceDay`:
  only when `state.player` is set; zones = those with an entry plus those with a player fleet at sea (not
  docked, not retreating); store the result, deleting entries at 0. `navy.json` gains `"dominance":
  { "gainPoints": 5, "lossPoints": 2, "hostileLossPoints": 5 }`.

- [ ] **Step 4: Run them to see them pass**, then `pnpm test`. Expected: PASS, the whole suite green.

- [ ] **Step 5: Commit** `feat(navy): sea routes sail real zones; the player's dominance per zone`

---

### Task 2: Pirates as a side

**Files:**
- Create: `src/sim/pirates.ts`
- Modify: `src/sim/navy.ts` (`PIRATES`, `NavyState.pirates`, `maxFleetMorale` for pirates), `navy-rules.ts`
  (`NavyRules.pirates`), `naval-battles.ts` (`navalHostile` in `meetDay`; pirates sunk when beaten),
  `navy-day.ts` (`rangeDay` skips pirates; `piratesLeaveDay`), `dominance.ts` (hostile = `navalHostile`)
- Modify: `navy.json`, `navy-content.ts`, `test-rules.ts`
- Test: `src/sim/pirates.test.ts` (new), `src/sim/naval-battles.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // navy.ts
  export const PIRATES = 'pirates'
  NavyState.pirates: Readonly<Record<string, { leaves: number }>>   // fleet ID → the day it leaves
  // maxFleetMorale(rules, fleet: Pick<Fleet, 'ships'> & { country?: string }): pirates' ships count
  // rules.navy.pirates.morale each, not their type's. fightDay's side maximum passes the side's country.
  // navy-rules.ts
  pirates: {
    spawnBelow: Fixed          // dominance points
    spawnChance: Fixed         // at 0 dominance, as a ratio
    zonesPerFleet: number
    sizes: readonly number[]   // by a d6
    ships: { coastal: ShipType; deep: ShipType }
    morale: Fixed              // a ship
    months: number
    sinkEveryDays: number
    shipsPerSinking: number
  }
  // pirates.ts
  /** Whether fleets of `a` and `b` fight: pirates against the player only; others when at war. */
  export function navalHostile(state: GameState, a: string, b: string): boolean
  /** A pirate fleet of `count` ships in `zone`, at full hull and morale, leaving after the pirates' months. */
  export function addPirateFleet(state: GameState, rules: GameRules, zone: string, count: number): GameState
  /** Pirate fleets past their day, not in a battle, leave. */
  export function piratesLeaveDay(state: GameState): GameState
  ```

- [ ] **Step 1: Write the failing tests**

  `pirates.test.ts`:
  ```ts
  test('a pirate fleet has galleys in a coastal zone and caravels in a deep one', () => {
    // addPirateFleet(s, rules, 'north_sea', 3): 3 galleys; in north_deep: caravels; country PIRATES, station the zone
  })
  test('pirate morale is 1.5 a ship on the morale scale', () => {
    // maxFleetMorale of a pirate fleet = 15 (1.5 × 10)
  })
  test('pirates fight the player and nobody else', () => {
    expect(navalHostile(s, PIRATES, 'north')).toBe(true)   // north is the player
    expect(navalHostile(s, PIRATES, 'south')).toBe(false)
    expect(navalHostile(s, 'north', 'south')).toBe(false)  // at peace
  })
  test("pirates ignore other countries' fleets", () => {
    // south's fleet and pirates in north_sea, 3 days: no naval battle
  })
  test('a player fleet meeting pirates starts a battle', () => {})
  test('beaten pirates are sunk, never retreat', () => {
    // a strong player fleet against 2 pirate galleys on day 5: the pirate fleet is gone, the notice names pirates
  })
  test('pirates keep no supplies', () => {
    // 100 days at sea: daysAway stays 0
  })
  test('pirates leave after six months, but not in the middle of a battle', () => {})
  ```
  `naval-battles.test.ts`: `a player admiral sunk by pirates is killed, never captured`.

- [ ] **Step 2: Run them to see them fail.** Run: `pnpm vitest run src/sim/pirates.test.ts src/sim/naval-battles.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.** `meetDay` and `hostileToAll` call `navalHostile` instead of `hostile`.
  `endBattle` sinks a losing pirate side entirely. `navy.json` gains `"pirates": { "spawnBelowDominance": 50,
  "spawnPercent": 5, "zonesPerFleet": 10, "sizes": [2, 2, 3, 3, 4, 4], "ships": { "coastal": "galley", "deep":
  "caravel" }, "morale": 1.5, "months": 6, "sinkEveryDays": 7, "shipsPerSinking": 2 }`; the loader checks the
  ship IDs. `leaves` = today + `monthsToDays(rules, months)`. The naval battle notice and its view read
  `PIRATES` as "Pirates" (Task 10 adds the text).

- [ ] **Step 4: Run them to see them pass**, then `pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit** `feat(navy): pirates, a side that fights only the player at sea`

---

### Task 3: Pirates appear on the 1st

**Files:**
- Modify: `src/sim/pirates.ts` (`spawnPiratesDay`), `src/sim/navy-day.ts`, `src/sim/succession.ts` (notice
  `piratesAppeared`)
- Test: `src/sim/pirates.test.ts`

**Interfaces:**
- Consumes: `seaRouteZones` (Task 1), `routeNeed`, `dominanceOf`, `addPirateFleet`.
- Produces:
  ```ts
  /** The player's sea routes' zones that move something, in map order, without repeats. */
  export function pirateWaters(state: GameState, rules: GameRules): string[]
  /** A zone's chance of pirates on the 1st at `dominance`: spawnChance × (spawnBelow − dominance) ÷ spawnBelow, 0 at or above it. */
  export function spawnChance(rules: GameRules, dominance: Fixed): Fixed
  /** On the 1st, each zone of `pirateWaters` below the dominance rolls for pirates, within the caps. */
  export function spawnPiratesDay(state: GameState, rules: GameRules): GameState
  // Notice: { notice: 'piratesAppeared'; country: string; zone: string; ships: number }
  ```

- [ ] **Step 1: Write the failing tests** (rules from `withSeaLane`, a north→south route opened with
  `applyCommand`, cargo enough; the spawn chance set to 100% in a rules edit where a test needs certainty):
  ```ts
  test('pirates roll only on the 1st, only on zones of routes that move something', () => {})
  test('the chance falls with dominance: 5% at 0, 2.5% at 25, none at 50', () => {
    // read the chance through the exported spawnChance(rules, dominance)
  })
  test('one pirate fleet per 10 zones of a body of water, at least one, one per zone', () => {
    // chance 100%: the 3-zone test sea gets exactly 1 fleet, in north_sea (map order)
  })
  test("a pirate fleet's size comes from a die: 1-2 two ships, 3-4 three, 5-6 four", () => {})
  test("pirates spawn beside another country's standing fleet", () => {
    // south's fleet in north_sea; chance 100%: pirates appear there
  })
  test('the player hears where pirates appeared', () => {})
  test('the same seed gives the same pirates', () => {})
  ```

- [ ] **Step 2: Run to fail.** `pnpm vitest run src/sim/pirates.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.** Chance = `mul(spawnChance, ratio(spawnBelow − d, spawnBelow))`, a `nextFloat` per
  eligible zone; size by `rollDie(dice, 6)` into `sizes`. Runs in `navyDay` when the day being worked is the
  1st (`fromDayNumber(rules.calendar, state.day).day === 1`), after the battles.

- [ ] **Step 4: Run to pass**, then `pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit** `feat(navy): pirates appear on weakly held sea routes`

---

### Task 4: Pirates sink cargo ships

**Files:**
- Modify: `src/sim/pirates.ts` (`sinkCargoDay`), `src/sim/navy.ts` (`charge` accepts `minerals`),
  `src/sim/economy-state.ts` (ledger lines), `src/sim/navy-day.ts`, `src/sim/succession.ts` (notice
  `piratesSank`)
- Test: `src/sim/pirates.test.ts`, `src/sim/economy-state.test.ts` (empty ledger has the new lines)

**Interfaces:**
- Produces:
  ```ts
  /** On every 7th day, each pirate fleet not in battle sinks the player's cargo ships on the most valuable route crossing its zone. */
  export function sinkCargoDay(state: GameState, rules: GameRules): GameState
  /** What one sunk cargo ship of `route` loses: its gold, or units of the route's good, by Decision 5. */
  export function cargoLoss(state: GameState, rules: GameRules, route: Route, cargo: number):
    { stock: 'gold' | 'food' | 'minerals' | 'goods' | 'equipment'; amount: Fixed }
  // Ledger lines: gold.raids, gold.pirates, food.raids, food.pirates, minerals.pirates, goods.pirates, equipment.pirates
  // Notice: { notice: 'piratesSank'; country: string; zone: string; ships: number }
  ```

- [ ] **Step 1: Write the failing tests**
  ```ts
  test('three pirate ships sink two cargo ships a week', () => {
    // pirates (3) in north_deep on the north→south route; 4 cargo caravels; run to a day % 7 === 0: 2 left
  })
  test("a sunk ship on a buy route loses its share of a week of the route's value as gold", () => {
    // capacity 30 a month, need 6: one caravel loses 30 × 7 / 30 / 6 = 1.1666… gold, line Pirates
  })
  test('a sunk ship on a sell route loses the goods it carried', () => {})
  test('a luxury sell route loses gold', () => {})
  test('caravels sink before carracks', () => {})
  test('with no cargo ships left pirates sink nothing', () => {
    // and no notice
  })
  test('pirates in a battle sink nothing', () => {})
  test('the most valuable route crossing the zone is hit', () => {})
  test('one notice a week names the zone where most sank', () => {})
  ```

- [ ] **Step 2: Run to fail.** Expected: FAIL.

- [ ] **Step 3: Implement.** Ships sunk per fleet = `ceil(ships ÷ shipsPerSinking)`, capped by what the merchant
  fleet holds; the route is the active international route of the player with `routeNeed > 0` whose
  `seaRouteZones` include the zone, the highest `monthlyCapacity` first, ties in opening order. Add the seven
  ledger lines to `Ledger` and the empty ledger.

- [ ] **Step 4: Run to pass**, then `pnpm test`. Expected: PASS (ledger-sum tests still green).

- [ ] **Step 5: Commit** `feat(navy): pirates sink cargo ships and the cargo they carry`

---

### Task 5: Operations: state and commands

**Files:**
- Create: `src/sim/operations.ts`
- Modify: `src/sim/navy.ts` (`NavyState.operations`, `NavyState.duties`), `src/sim/navy-commands.ts` (union,
  `NAVY_COMMANDS`, problem and apply delegate to `operations.ts`; `moveFleet`, `stopFleet`, `mergeFleets`,
  `splitFleet` take the fleets off their operations)
- Test: `src/sim/operations.test.ts` (new)

**Interfaces:**
- Produces:
  ```ts
  export type OperationKind = 'patrol' | 'convoy' | 'raid'
  export interface Operation {
    id: string
    country: string
    kind: OperationKind
    /** A patrol's zones in the order picked; a raid's one zone; empty for a convoy. */
    zones: readonly string[]
    /** A convoy's route ID; null otherwise. */
    route: string | null
    /** In the order they joined. */
    fleets: readonly string[]
  }
  export interface Duty {
    operation: string
    /** The patrol zone (in its beat) or convoy zone (in the route's zones) it is at or heading for. */
    at: number
    /** A convoy sails out (1) or back (-1). */
    heading: 1 | -1
    /** Days spent in its patrol zone. */
    stay: number
    errand: 'work' | 'restock' | 'help'
  }
  NavyState.operations: Readonly<Record<string, Operation>>
  NavyState.duties: Readonly<Record<string, Duty>>
  // Commands (NavyCommand):
  | { type: 'startPatrol'; fleet: string; zones: readonly string[] }
  | { type: 'startConvoy'; fleet: string; route: string }
  | { type: 'startRaid'; fleet: string; zone: string }
  | { type: 'joinOperation'; fleet: string; operation: string }
  | { type: 'endOperation'; operation: string }
  export function operationProblem(state, rules, country, command): Refusal | null
  export function applyOperationCommand(state, rules, country, command): GameState
  /** `state` with `fleets` off their operations; an operation left with none ends. */
  export function offDuty(state: GameState, fleets: readonly string[]): GameState
  /** The zones fleet number `index` of `count` patrols, by Decision 6. */
  export function beatOf(zones: readonly string[], count: number, index: number): string[]
  /** The fleet's operation, or null. */
  export function operationOf(state: GameState, fleet: string): Operation | null
  ```

- [ ] **Step 1: Write the failing tests**
  ```ts
  test('a patrol starts with the fleet on it, its path cleared', () => {})
  test('assigning a fleet already on an operation moves it to the new one', () => {})
  test('a patrol over a deep zone is refused for a galley fleet', () => {
    // reason 'ui.navy.refusal.deepSea'
  })
  test('a zone on another body of water is refused with No sea path', () => {})
  test('a patrol with no zones is refused', () => {})  // 'ui.navy.refusal.noZones'
  test("a convoy needs one of the player's sea routes", () => {})  // 'ui.navy.refusal.notSeaRoute'
  test('a raid needs a war and an enemy shore on the zone', () => {
    // at peace: 'notAtWar'; at war with south, north_sea (touches only north's e): 'noEnemyShore'
  })
  test('moving, stopping or splitting a fleet takes it off its operation', () => {})
  test('merging takes both fleets off their operations', () => {})
  test('an operation left with no fleets ends', () => {})
  test('ending an operation leaves its fleets idle where they are', () => {})
  test("a fleet in battle or retreating can't be given an operation", () => {})
  test('zones divide among fleets in runs, the first taking more', () => {
    expect(beatOf(['a', 'b', 'c'], 2, 0)).toEqual(['a', 'b'])
    expect(beatOf(['a', 'b', 'c'], 2, 1)).toEqual(['c'])
    expect(beatOf(['a', 'b'], 3, 2)).toEqual(['a'])
  })
  ```

- [ ] **Step 2: Run to fail.** Expected: FAIL.

- [ ] **Step 3: Implement.** Checks reuse `findSeaPath` from the fleet's place to each zone (its `deepSea` and
  `noSeaPath` refusals). A raid's enemy shore: a land province the zone touches whose owner is at war with the
  country. Fleets that `sinkFleet` or `withoutShip` remove leave their operation through `offDuty`.

- [ ] **Step 4: Run to pass**, then `pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit** `feat(navy): operations given to fleets by command`

---

### Task 6: Operations at work

**Files:**
- Create: `src/sim/operations-day.ts`
- Modify: `src/sim/navy-day.ts` (`operationsDay` before `sailDay`), `src/sim/navy-rules.ts`
  (`NavyRules.operations`), `navy.json` (`"operations": { "patrolStayDays": 10, "raidPercent": 20 }`),
  `navy-content.ts`, `test-rules.ts`
- Test: `src/sim/operations-day.test.ts` (new)

**Interfaces:**
- Consumes: `beatOf`, `offDuty`, `seaRouteZones`, `findSeaPath`, `nearestFriendlyPort`, `zoneDays`,
  `inNavalBattle`, `PIRATES`.
- Produces: `NavyRules.operations: { patrolStay: number; raidShare: Fixed }` (Task 7 reads the share), and
  `export function operationsDay(state: GameState, rules: GameRules): GameState` — ends operations by
  Decision 8, then for each fleet on one (not retreating, not fighting), in order: **help** a fellow fleet's
  battle in the same body of water; **restock** when `daysAway ≥ range.days − days to the nearest friendly
  port`, waiting docked until morale is full; **work**: patrol (sail to `beat[at]`, stay 10 days, move on;
  stay put with one zone), convoy (sail the route's zones out and back; to the nearest pirate fleet on them when
  there is one), raid (sail to the zone and hold it).

- [ ] **Step 1: Write the failing tests** (rules from `withSeaLane`; the clock run with `runDays`)
  ```ts
  test('a fleet on a three-zone patrol stays 10 days in each and moves on', () => {})
  test('a fleet with one patrol zone stays put', () => {})
  test('two fleets split three zones and dominance holds in all three', () => {})
  test("a convoy sails the route's zones out and back", () => {})
  test('a convoy sails to pirates on its route and fights them', () => {})
  test('a convoy ends when its route stops going by sea', () => {
    // south's port taken away: the operation is gone, its fleet idle where it was
  })
  test('a raid fleet sails to its zone and holds it', () => {})
  test('fellow fleets in the same water sail to help a fleet in battle, then go back to work', () => {})
  test('a fleet restocks in port before its supplies run out and goes back', () => {
    // daysAway set to 58 two zones from port: it heads home, docks, daysAway 0, returns to its beat
  })
  test('a beaten fleet on an operation waits in port for full morale', () => {})
  ```

- [ ] **Step 2: Run to fail.** Expected: FAIL.

- [ ] **Step 3: Implement** in `operations-day.ts`; set only paths and duties (sailing stays `sailDay`'s).

- [ ] **Step 4: Run to pass**, then `pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit** `feat(navy): fleets carry out patrols, convoys and raids`

---

### Task 7: Raids take gold and food

**Files:**
- Modify: `src/sim/operations-day.ts` (`raidDay`), `navy-day.ts`
- Test: `src/sim/operations-day.test.ts`

**Interfaces:**
- Consumes: `NavyRules.operations.raidShare` (Task 6), `provinceOutput`, `charge`.
- Produces: `export function raidDay(state: GameState, rules: GameRules): GameState` (Decision 9), after
  dominance in `navyDay`.

- [ ] **Step 1: Write the failing tests** (south's c on south_sea via `withSeaLane`, north at war with south)
  ```ts
  test("a raid takes 20% of the day's tax and farming of enemy shores on its zone, on both ledgers", () => {
    // read c's provinceOutput; north gains 20% of tax + corruption on gold.raids and 20% of farming on
    // food.raids; south loses the same on its raids lines
  })
  test('two fleets raiding one zone take it once', () => {})
  test('a fleet still sailing to the zone takes nothing', () => {})
  test('an occupied enemy province gives nothing', () => {})
  test('a raid never takes more than the enemy holds', () => {})
  test('a peace ends the raid', () => {})
  ```

- [ ] **Step 2: Run to fail.** **Step 3: Implement.** **Step 4: Run to pass**, then `pnpm test`.

- [ ] **Step 5: Commit** `feat(navy): raids take an enemy shore's gold and food`

---

### Task 8: The Pirate invasion event

**Files:**
- Modify: `src/sim/event-rules.ts` (conditions `isPlayer`, `shore`; effect `repel`), `src/sim/event-effects.ts`
  (`conditionHolds`, `applyEffects`, and the up-front gold/food reckoning ignores `repel` as it does `gamble`),
  `src/data/content/event-schemas.ts`, `event-content.ts`
- Modify: `content/base/common/events/kingdom.json` (event `pirate_invasion`),
  `content/base/localization/en/events.yaml` (its title, text, option and the two outcomes)
- Test: `src/sim/event-effects.test.ts`, `src/data/content/load-content.test.ts`, `base-pack.test.ts`

**Interfaces:**
- Produces:
  ```ts
  | { kind: 'isPlayer' }
  | { kind: 'shore' }   // the event's province has the shore feature
  | {
      kind: 'repel'
      /** The chance of `repelled` per protection: a fortress here, an army of the country here, its dominance at `dominance` or more in a zone the province touches. */
      perProtection: Fixed
      dominance: Fixed
      repelled: { id: string; effects: readonly PlainEffect[] }
      raided: { id: string; effects: readonly PlainEffect[] }
    }
  export function protections(state: GameState, rules: GameRules, country: string, province: string, dominance: Fixed): number
  ```
  JSON: `{ "kind": "repel", "percentPerProtection": 30, "dominanceAtLeast": 50, "repelled": { "id":
  "repulsed", "effects": [] }, "raided": { "id": "raided", "effects": [ { "kind": "gold", "months": -1 },
  { "kind": "population", "percent": -3 }, { "kind": "food", "days": -30, "of": "province" } ] } }`. The event:
  province scope, weight 2, cooldown 24, conditions `isPlayer` and `shore`, one option `defend`.

- [ ] **Step 1: Write the failing tests**
  ```ts
  test('each protection adds 30% to repel the pirates', () => {
    // protections() counts 0..3: fortress, a player army in the province, dominance 50 on a zone it touches
  })
  test('repelled pirates take nothing; otherwise gold, people and food are lost', () => {
    // two rolls with dice states chosen to land each side of 60%
  })
  test("the pirate invasion fires only for the player's shore provinces", () => {})
  test("the base pack's pirate invasion loads with its texts", () => {})
  ```

- [ ] **Step 2: Run to fail.** **Step 3: Implement.** The outcome's ID is returned as a gamble's is, so the
  event popup shows "We repulsed the pirates!" through the existing outcome text.
- [ ] **Step 4: Run to pass**, then `pnpm test`.

- [ ] **Step 5: Commit** `feat(events): the Pirate invasion`

---

### Task 9: The whole world holds: ledgers, determinism, performance, e2e hooks

**Files:**
- Modify: `src/data/content/base-pack.test.ts` (the two-year ledger test and the year test), `src/ui/e2e-hook.ts`
  (`e2eRules` spawn chance 0; hooks `pirates`, `routeZones`), `src/ui/MapView.tsx` (install them),
  `src/ui/e2e-hook.test.ts`
- Test: those files

**Interfaces:**
- Produces (e2e hook):
  ```ts
  /** A pirate fleet of `ships` in `zone`. */
  pirates(zone: string, ships: number): void
  /** The player's route to `partner`'s sea zones, or [] when it doesn't sail. */
  routeZones(partner: string): string[]
  ```

- [ ] **Step 1: Write the failing tests**
  - Two-year ledgers: the existing every-stock check, with Seirone's route to Dagoria open, a patrol and a
    convoy, a raid in a war with Dagoria, and a pirate fleet placed each 1st on the route: every month's lines
    add up to the change, for every country.
  - Determinism: two runs of that setup from one seed give equal states.
  - Year test: every standing fleet, 10 of the player's fleets on operations and every body of water at its
    pirate cap; still within its time budget.
  - `e2eRules` gives a 0 spawn chance; `pirates` and `routeZones` act on the game.
- [ ] **Step 2: Run to fail.** **Step 3: Implement.** **Step 4: Run to pass**, then `pnpm test`.
- [ ] **Step 5: Commit** `test(navy): ledgers add up and the year holds with pirates and operations`

---

### Task 10: The map: F4, routes along the sea, pirate counters

**Files:**
- Modify: `src/render/map-modes.ts` (`MapModeId` gains `navalDominance`; `provinceColor` shades it),
  `src/render/map-renderer.ts` (`setDominance`; `setTradeRoutes` takes polylines; pirate stripe black),
  `src/ui/ui-state.ts` (`mapMode.navalDominance`), `src/ui/action-info.ts` (no longer "coming later"),
  `src/ui/trade-view.ts` (`tradeLines` with sea zones), `src/ui/App.tsx`, `src/ui/MapView.tsx` (the F4 zone
  tooltip), `src/ui/fleet-view.ts` (pirate titles, `zoneTooltip`), `content/base/localization/en/navy.yaml`,
  `src/ui/text-keys.ts`
- Test: `src/render/map-modes.test.ts`, `src/ui/trade-view.test.ts`, `src/ui/fleet-view.test.ts`,
  `src/ui/ui-state.test.ts`, `src/ui/BottomBar.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  // map-modes.ts
  export interface DominanceShades { values: ReadonlyMap<number, number>; player: string }   // sea province ID → 0-100
  // provinceColor(..., dominance?: DominanceShades): a sea zone mixes pale sea (0) to the player's color (100);
  // land is its political color dimmed.
  // map-renderer.ts
  setDominance(values: ReadonlyMap<number, number>, player: string): void
  setTradeRoutes(lines: readonly { points: readonly Point[]; active: boolean }[], domestic: ReadonlySet<number>): void
  // trade-view.ts: tradeLines' routes gain `sea: { from: string; zones: string[]; to: string } | null`; App maps a
  // sea route to [its port, …its zones' centres, the partner's port] and a land route to capital → capital.
  // fleet-view.ts
  export function zoneTooltip(game: GameState, rules: GameRules, text: Text, zone: string): string[]
  // fleetTitle reads "Pirates" for PIRATES' fleets; the counter's country stripe is black for them.
  ```

- [ ] **Step 1: Write the failing tests**
  ```ts
  test("F4 shades a sea zone from pale to the player's color by dominance and dims land", () => {})
  test('F4 switches to the Naval dominance mode and the bottom bar button is live', () => {})
  test("a sea route's line runs port to port through its zones", () => {})
  test('a pirate fleet is titled Pirates', () => {})
  test('the zone tooltip gives the dominance and the fleets there', () => {
    expect(zoneTooltip(game, rules, text, 'north_sea')).toEqual(['Dominance 35', 'Fleet 1 of North', 'Pirates'])
  })
  ```
- [ ] **Step 2: Run to fail.** **Step 3: Implement.** **Step 4: Run to pass**, then `pnpm test`.
- [ ] **Step 5: Commit** `feat(ui): the Naval dominance map mode, sea route lines and pirate counters`

---

### Task 11: Operations in the panels, the zone picker and the new lines

**Files:**
- Modify: `src/ui/fleet-view.ts` (the operation line, the Operation menu's items with refusals, doing texts),
  `src/ui/FleetPanel.tsx` (Operation ▾), `src/ui/navy-view.ts` and `src/ui/NavyPanel.tsx` (OPERATIONS with End),
  `src/ui/ui-state.ts` (`picking`), `src/ui/App.tsx` (picking clicks, Done, Esc), `src/ui/MapView.tsx` and
  `src/render/map-renderer.ts` (`setPicked` highlights picked zones), `src/ui/economy-view.ts` (labels for the
  new ledger lines), `src/ui/event-view.ts` (the two pirate notices; "Pirates" as a naval battle's enemy),
  `src/ui/NavalBattlePanel.tsx`, `navy.yaml`, `economy.yaml`, `text-keys.ts`
- Test: `src/ui/fleet-view.test.ts`, `src/ui/FleetPanel.test.tsx`, `src/ui/navy-view.test.ts`,
  `src/ui/NavyPanel.test.tsx`, `src/ui/ui-state.test.ts`, `src/ui/economy-view.test.ts`,
  `src/ui/event-view.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // ui-state.ts
  UiState.picking: { kind: 'patrol' | 'raid'; fleet: string; zones: readonly string[] } | null
  | { type: 'pickStart'; kind: 'patrol' | 'raid'; fleet: string }
  | { type: 'pickZone'; zone: string }      // a patrol toggles it; a raid ends picking (App sends startRaid)
  | { type: 'pickEnd' }                     // Done or Esc
  // fleet-view.ts
  FleetView.operation: string | null        // "Patrol: Grey Reach, Whale Road"
  FleetView.operationMenu: readonly { id: string; label: string; refusal: string | null }[]
  // ids: 'patrol', 'convoy:<route>', 'raid', 'join:<operation>'
  // doing texts: "Patrolling {zone}", "Convoying to {partner}", "Raiding {zone}", "Restocking at {port}", "Joining the battle at {zone}"
  // navy-view.ts
  NavyPanelView.operations: readonly { id: string; label: string; fleets: string }[]
  ```
  The picker shows a bar over the map (`data-testid="zone-picker"`): "Patrol: pick sea zones" with the picked
  zones' names and a Done button (greyed with no zone). A left-click on a sea zone while picking picks it and
  selects nothing; a click on land does nothing.

- [ ] **Step 1: Write the failing tests**
  ```ts
  test('the fleet panel names its operation', () => {})
  test('the Operation menu offers patrol, each sea route to convoy, raid and joining, greyed with reasons', () => {
    // at peace, raid's refusal reads "Not at war"
  })
  test('picking toggles zones and Done sends one patrol command', () => {})
  test('Esc while picking cancels it and does not open the menu', () => {})
  test('a raid takes one click on a zone', () => {})
  test('the Navy panel lists operations with their fleets and ends one', () => {})
  test('the gold tooltip shows Raids and Pirates', () => {})
  test("the pirates' notices read as the spec writes them", () => {
    // "Pirates sank 2 cargo ships near Grey Reach", "Pirates have appeared near Grey Reach"
  })
  ```
- [ ] **Step 2: Run to fail.** **Step 3: Implement.** **Step 4: Run to pass**, then `pnpm test`.
- [ ] **Step 5: Commit** `feat(ui): operations from the fleet panel and the Navy panel; the zone picker`

---

### Task 12: Wiki, docs and e2e

**Files:**
- Create: `content/base/wiki/en/naval-dominance.md`, `operations.md`, `pirates.md`
- Modify: `content/base/wiki/en/trade-routes.md`, `map-modes.md`, `merchant-fleet.md`, `events.md`,
  `hotkeys.md` (F4), `navy.md` (links), `content/base/wiki/topics.json` (the three under the navy topic);
  `docs/design/12-navy.md` ("As built in Phase 10b", the Proposed blocks for dominance, missions and pirates
  settled), `09-trade.md` (sea paths, pirates), `14-events-decisions.md` (Pirate invasion built),
  `17-ui-controls.md` (F4, the operation picker), `roadmap.md` (10b built)
- Create: `tests/e2e/missions.spec.ts`
- Every new term in the panels links to its article (fleet panel's operation, Navy panel's OPERATIONS, F4's
  tooltip, the pirate notices).

- [ ] **Step 1: Write the failing e2e tests**
  ```ts
  test('a patrol over a Saltmere zone raises dominance on F4', async () => {
    // select Seirone's fleet, Operation ▾ → Patrol, pick its station zone, Done; Play a few days; F4; hover
    // the zone: the tooltip reads "Dominance" above 0
  })
  test('pirates sink cargo on the Dagoria route and a convoy sinks them', async () => {
    // open the route to Dagoria; place pirates on its first zone (hook); run a week: a "Pirates sank" notice;
    // put Seirone's fleet on a convoy of that route; run until the naval battle result notice says won
  })
  ```
- [ ] **Step 2: Run to fail.** `pnpm build:e2e && pnpm test:e2e tests/e2e/missions.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Write the articles and docs; fix what the e2e finds.**
- [ ] **Step 4: Run everything**: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
  && pnpm build:e2e && pnpm test:e2e`. Expected: all pass (the base-pack test checks every wiki link and
  placeholder).
- [ ] **Step 5: Commit** `docs(navy): naval dominance, operations and pirates in the wiki and design docs`
