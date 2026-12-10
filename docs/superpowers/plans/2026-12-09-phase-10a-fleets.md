# Phase 10a: Fleets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ships, the merchant fleet that carries sea trade, warships gathered into fleets under admirals, every
coastal country's standing fleet, and naval battles in a war, on the PR branch `phase-10/fleets`.

**Architecture:** The rules gain sea zones (traced from the map, as shore is today). A new `navy` part of
`GameState` holds fleets, ship orders, refits, merchant fleets, admirals and naval battles, apart from
`military`. New sim files (`navy-rules.ts`, `navy.ts`, `sea-paths.ts`, `navy-commands.ts`, `navy-day.ts`,
`admirals.ts`, `naval-battles.ts`) follow Phase 9's shapes: commands checked then applied, a day function run
from `advanceDay`, the battle maths reused from `battles.ts`. Trade's `routePath` tries the sea first, and
`routeDay` cuts the player's sea routes by the merchant fleet's cargo share. The UI gains fleet counters, a
fleet left panel, the Navy panel (N), shipyard and military port sections in the province panel, and cargo
lines in the Trade panel.

**Tech Stack:** TypeScript, React, PixiJS, Zod (from `src/data/zod.ts`), Vitest, Playwright; pnpm.

**Spec:** `docs/superpowers/specs/2026-12-09-phase-10-navy-design.md` (10a parts only). Read it with this
plan; where they differ, the spec wins.

## Global Constraints

- `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`; rules take
  their data as arguments; randomness only from `src/sim/dice.ts`.
- Every number is a tuning value in `content/base/common/` (`ships.json`, `navy.json`, `buildings.json`) or the
  scenario, never in code. Amounts are `Fixed` (millionths); use `mulWide` for products that can pass 2^53.
- Every player action is a command in the `Command` union, applies at once (even while paused), and a refused
  one returns `{ reason, params }` with a localization key.
- Every string the player reads is a localization key in `content/base/localization/en/` named in
  `src/ui/text-keys.ts`. New navy text goes in a new `navy.yaml`.
- Zod: `import { z } from '../zod'` (never from `zod`).
- TDD: each step's test is written and seen to fail before the code.
- Every stock change has a ledger line. New lines: gold `navy`, `admirals`, `merchantFleet`, `shipbuilding`,
  `refits`, `repairs`; food `navy`; goods `shipbuilding`; equipment `shipbuilding`, `refits`; manpower `crews`.
- **Ships** (from the spec, all in `ships.json`):

  | Ship | Atk | Def | Hull | Speed | Morale | Gold | Goods | Days | Crew | Equip | Warship upkeep/mo | Cargo upkeep/mo | Cargo |
  |---|---|---|---|---|---|---|---|---|---|---|---|---|---|
  | caravel | 3 | 3 | 20 | 8 | 2 | 20 | 10 | 90 | 100 | 5 | 0.5 gold, 0.2 food | 0.1 gold | 1 |
  | carrack | 8 | 6 | 50 | 5 | 3 | 60 | 30 | 180 | 250 | 15 | 1.5 gold, 0.5 food | 0.3 gold | 2 |
  | galley | 5 | 3 | 25 | 7 | 2 | 15 | 8 | 60 | 200 | 5 | 0.4 gold, 0.3 food | — | — |

  Galley +50% attack in coastal zones, never enters deep zones; carrack +10% attack and defense in deep zones;
  carracks take +50% damage × the enemy's galley share unless their side has caravels ≥ carracks.
- **Navy values** (`navy.json`): movement 50 (days per zone = ceil(50 ÷ slowest speed)); range 60 days, attack
  and defense × 0.5 past it; repair 10% of full hull a month (a 30th a day) for that share of the ship's gold;
  morale recovery 10% of max a day docked in a friendly port, 5% at sea; refit 30 days; cargo per 5 gold a month
  of capacity; starting cargo 4 caravels; port capacity 25; admirals 3 candidates, age 20-35, salary 0.5 ×
  (off + def), +10% per point; battle damage 3% × ratio, sunk-entirely within 2 days or under 10% of starting
  hull, morale drain 1, admiral captured 50%.
- **Buildings**: shipyard (shore, one per province, 100 gold, 50 goods, 180 days, no upkeep); military port
  (shore, one per province, 120 gold, 60 goods, 240 days, 1 gold a month).
- Refusal texts, verbatim: "Not enough gold", "Not enough goods", "Not enough manpower", "Not enough
  equipment", "Province in revolt", "Occupied", "Needs a military port here", "No cargo caravel left", "No cargo
  carrack left", "The port is full ({count} of {capacity})", "Not in a friendly port", "Galleys can't sail the
  deep sea", "No sea path"; waiting reasons "Replacements need a shipyard here", "Waiting for gold"; Trade
  panel "Not enough cargo ships", "Needs {count} cargo ships", "Cargo {cargo} of {need} needed: {share}% of sea
  trade moves"; fleet panel "Supplies {days} of {range} days".

## Decisions this plan makes (for the developer to check)

1. **State**: `GameState.navy: NavyState`, with its own `nextId` for `ship-N`, `fleet-N`, `order-N`,
   `refit-N`, `admiral-N` and `naval-battle-N`. A fleet's place is `place` (a sea zone key, or a port province
   key when `docked`).
2. **Test map**: the test rules gain three sea zones in one body of water `north_sea`: `north_sea` (coastal,
   touches e), `north_deep` (deep) and `south_sea` (coastal, touches c). Province c gains `seaZones:
   ['south_sea']` but **not** the shore feature or a `waters` entry, so no economy test moves; tests that need
   a southern port use a new `withSouthPort()` helper.
3. **Equipment for galleys and replacements** goes on a new equipment line "Shipbuilding" (the spec's
   tooltip list names only "Refits" for equipment; a galley's equipment isn't a refit).
4. **Cancelling** refunds everything the order paid (gold, goods, crew, equipment) in the same share: the
   order in work by its share of days left, the rest in full, each back on the line it came from.
5. **A lost shipyard**: while its province is occupied or in revolt the queue pauses; when its owner changes,
   every order in it is cancelled with a full refund. Refits at a lost military port do the same.
6. **Docking** is allowed in a military port whose province `isFriendlyLand` (own, federation, alliance) or
   whose controller has a defensive pact with the fleet's country.
7. **A fleet sailing into a zone with a hostile fleet stops there and fights** (its path is cleared), as an
   army entering an enemy-held province does. Naval battles start in the sail step, the day the attacker
   arrives.
8. **Captured admirals** go to `war.captives` with `admiral: true`; a peace's ransom returns them to the
   navy's admirals, not the commanders.
9. **Admiral rolls on the start date** come after the commanders' and draw from the same dice, so any test
   that pinned a dice-driven result after `newGame` with a player set may move. Re-pin it, citing this.
10. **Replacements** are checked daily; a port with a shortfall orders one ship at a time per type, inserted
    after the player's own orders at that shipyard.

## Review Focus

1. **The player's cargo is 0 while sea routes need ships** (every caravel refitted): every sea route moves
   nothing with the limit "Not enough cargo ships", no division by zero; and with no sea route (need 0) no route
   is cut. Pinned in Task 4: `zero cargo stops every sea route and need 0 cuts nothing`.
2. **A port province changes hands** (peace cedes Torvik, or it's occupied): docked fleets there go home or,
   with no home left, to sea; orders and refits there are refunded. Pinned in Task 6: `a fleet docked in a lost
   port sails out to its station zone when no home port is left` and Task 3: `a shipyard's queue is refunded when
   its province changes owner`.
3. **A fleet sails through a zone where an enemy fleet sits**: it stops there and the battle starts (it never
   slips past), and a retreating fleet passes untouched. Pinned in Task 10: `a fleet entering an enemy's zone
   stops and attacks` and `a retreating fleet starts no battle`.
4. **Merging and splitting with admirals and galleys**: merging two fleets keeps the target's admiral and
   unassigns the other's; a fleet that gains a galley by merging can't keep a deep path (merge needs idle fleets).
   Pinned in Task 6: `merging keeps one admiral and unassigns the other` and `split refuses a one-ship fleet`.
5. **The 25 counts pending warships**: a port with 24 warships and one refit running refuses another refit
   and a galley order there. Pinned in Task 5: `the port's 25 counts refits and galleys on order`.

---

### Task 1: Sea zones in the rules (its own commit)

**Files:**
- Modify: `src/sim/economy-rules.ts` (`ProvinceRules.seaZones`)
- Create: `src/sim/navy-rules.ts` (`SeaZoneRules` only, for now)
- Modify: `src/sim/game.ts` (`GameRules.seas`)
- Modify: `src/data/content/load-content.ts` (build `seas` and `seaZones` beside `waters`)
- Modify: `src/sim/test-rules.ts` (three test zones; `province()` default `seaZones: []`)
- Test: `src/data/content/load-content.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface SeaZoneRules {
    key: string
    kind: 'coastal' | 'deep'
    /** Sea neighbours' keys, in map order. */
    neighbors: readonly string[]
    /** Land provinces it touches, in map order. */
    touches: readonly string[]
    /** Its body of water, named by its first zone's key (as ProvinceRules.waters). */
    water: string
  }
  // GameRules.seas: readonly SeaZoneRules[]  (map order)
  // ProvinceRules.seaZones: readonly string[]  (map order)
  ```

- [ ] **Step 1: Write the failing tests**

  In `base-pack.test.ts`:
  ```ts
  test('the rules know every sea zone, its kind and its body of water', () => {
    const seas = rules.seas
    const bay = seas.filter((s) => s.water === bayKey)       // Emperor's Bay: the body leon's port touches
    const saltmere = seas.filter((s) => s.water === saltKey)  // the body torvik touches
    expect([bay.length, bay.filter((s) => s.kind === 'coastal').length]).toEqual([45, 32])
    expect([saltmere.length, saltmere.filter((s) => s.kind === 'coastal').length]).toEqual([5, 3])
    expect(rules.provinces.find((p) => p.key === 'torvik')!.seaZones.sort()).toEqual(['grey_reach', 'whale_road'])
    expect(seas.find((s) => s.key === 'grey_reach')!.touches).toContain('torvik')
  })
  ```
  In `load-content.test.ts`, for the test pack: each sea zone's `neighbors` holds only sea keys and is
  symmetric; `kind === 'coastal'` exactly when `touches.length > 0`; every land province's `seaZones` matches the
  zones that list it in `touches`.

- [ ] **Step 2: Run them to see them fail**

  Run: `pnpm vitest run src/data/content/base-pack.test.ts src/data/content/load-content.test.ts`
  Expected: FAIL (`rules.seas` undefined).

- [ ] **Step 3: Implement**

  In `load-content.ts`, in the `landRules` builder's neighbourhood, build `seaRules: SeaZoneRules[]` from the
  traced neighbours (the same `bodiesOfWater` map names `water`), and give each land province `seaZones` (the
  touched sea zones' keys). Pass `seas` into the assembled `GameRules`. In `test-rules.ts` add:
  `north_sea` {coastal, neighbors [north_deep], touches [e]}, `north_deep` {deep, neighbors [north_sea,
  south_sea], touches []}, `south_sea` {coastal, neighbors [north_deep], touches [c]}, all `water: 'north_sea'`;
  e gets `seaZones: ['north_sea']`, c gets `seaZones: ['south_sea']` (Decision 2). `withHarbour`'s f gets
  `seaZones: ['north_sea']` and `north_sea.touches` gains f there.

- [ ] **Step 4: Run the whole suite**

  Run: `pnpm test`
  Expected: PASS, with no existing test changed (the spec: "changes no number in play").

- [ ] **Step 5: Commit**

  ```bash
  git add -A src/sim src/data
  git commit -m "feat(sim): sea zones in the rules, with their kind, neighbours and shores"
  ```

---

### Task 2: Navy data

**Files:**
- Create: `content/base/common/ships.json`, `content/base/common/navy.json`
- Modify: `content/base/common/buildings.json` (`shipyard`, `military_port`)
- Create: `src/data/content/navy-content.ts` (Zod schemas and the `NavyRules` builder)
- Modify: `src/data/content/load-content.ts`, `src/data/content/pack-files.ts` if files are listed there
- Modify: `src/sim/navy-rules.ts`, `src/sim/economy-rules.ts` (`BuildingEffects.shipyard`, `.militaryPort`),
  `src/sim/game.ts` (`GameRules.navy`), `src/sim/test-rules.ts` (navy rules and the two buildings)
- Modify: `src/data/content/test-pack.ts` (the two new files)
- Test: `src/data/content/base-pack.test.ts`, `src/data/content/load-content.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const SHIP_TYPES = ['caravel', 'carrack', 'galley'] as const
  export type ShipType = (typeof SHIP_TYPES)[number]
  export interface ShipRules {
    id: ShipType
    attack: Fixed; defense: Fixed; hull: Fixed; speed: number; morale: Fixed
    cost: { gold: Fixed; goods: Fixed; days: number }
    crew: Fixed            // manpower
    equipment: Fixed       // at refit, or at a galley's order
    upkeep: { gold: Fixed; food: Fixed }   // a month, as a warship
    cargoUpkeep: Fixed | null              // a month, as cargo; null: never cargo
    cargo: number                          // 0 for a galley
    terrain: { coastal: { attack: Fixed; defense: Fixed }; deep: { attack: Fixed; defense: Fixed } }
    deepWater: boolean                     // false: can't enter deep zones
  }
  export interface NavyRules {
    ships: readonly ShipRules[]
    carrackRule: { extraDamage: Fixed }    // 0.5
    movement: number                       // 50
    range: { days: number; penalty: Fixed }          // 60, 0.5
    repair: { perMonth: Fixed }                      // 0.1
    moraleRecovery: { port: Fixed; sea: Fixed }      // 0.1, 0.05
    refitDays: number                                // 30
    cargoPerGold: Fixed                              // 5 gold a month per cargo
    startingCargo: Readonly<Record<'caravel' | 'carrack', number>>   // { caravel: 4, carrack: 0 }
    portCapacity: number                             // 25
    admirals: { candidates: number; ageMin: number; ageMax: number; salaryPerPoint: Fixed; bonusPerPoint: Fixed }
    battle: {
      damage: Fixed            // 0.03
      sunkWithinDays: number   // 2
      sunkBelowShare: Fixed    // 0.1
      moraleDrain: Fixed       // 1
      admiralCaptured: Fixed   // 0.5
    }
  }
  // BuildingEffects gains: shipyard: boolean; militaryPort: boolean (both default false in the schema)
  // export function shipOf(rules: GameRules, type: ShipType): ShipRules   (in navy-rules.ts; throws on unknown)
  ```
  Admirals reuse `rules.military.commanders.statChances`, `.death` and `.retire`.

- [ ] **Step 1: Write the failing tests**

  `base-pack.test.ts`:
  ```ts
  test('the three ships carry the spec's values', () => {
    const caravel = shipOf(rules, 'caravel')
    expect([caravel.attack, caravel.defense, caravel.hull, caravel.speed]).toEqual([fixed(3), fixed(3), fixed(20), 8])
    expect([caravel.cost.gold, caravel.cost.goods, caravel.cost.days, caravel.crew, caravel.equipment])
      .toEqual([fixed(20), fixed(10), 90, fixed(100), fixed(5)])
    expect(shipOf(rules, 'galley').deepWater).toBe(false)
    expect(shipOf(rules, 'galley').terrain.coastal.attack).toBe(percent(50))
    expect(shipOf(rules, 'carrack').terrain.deep).toEqual({ attack: percent(10), defense: percent(10) })
    expect(shipOf(rules, 'carrack').cargo).toBe(2)
    expect(rules.navy.portCapacity).toBe(25)
  })
  test('the shipyard and military port stand on shores', () => { /* features ['shore'], costs 100/50/180 and 120/60/240, upkeep 0 and 1, effects.shipyard / effects.militaryPort */ })
  ```
  `load-content.test.ts`: a `ships.json` naming an unknown ship type, or missing the galley, is reported by
  file and field.

- [ ] **Step 2: Run to see them fail**

  Run: `pnpm vitest run src/data/content`
  Expected: FAIL (`shipOf` not exported / files missing).

- [ ] **Step 3: Implement** the JSON (the Global Constraints' values; the building entries copy
  `trading_port`'s shape), the schemas and builder in `navy-content.ts`, `shipOf` in `navy-rules.ts`, and the
  same values in `testRules()` (`navy` and the two buildings).

- [ ] **Step 4: Run** `pnpm vitest run src/data/content && pnpm typecheck`. Expected: PASS.

- [ ] **Step 5: Commit** `git commit -m "feat(data): ships, navy values, the shipyard and the military port"`

---

### Task 3: Navy state and building ships

**Files:**
- Create: `src/sim/navy.ts` (state types, `emptyNavy`, queries), `src/sim/navy-commands.ts`, `src/sim/navy-day.ts`
- Modify: `src/sim/game.ts` (`GameState.navy`, `newGame`, `advanceDay` runs `navyDay` after `militaryDay`)
- Modify: `src/sim/commands.ts` (dispatch `isNavyCommand`), `src/sim/economy-state.ts` (new ledger lines),
  `src/sim/succession.ts` (`Notice` gains `shipFinished`)
- Modify: `src/sim/test-rules.ts` (`withShipyard(state, key)`, `withSouthPort()`)
- Test: `src/sim/navy.test.ts`

**Interfaces:**
- Produces (in `navy.ts`):
  ```ts
  export interface Ship { id: string; type: ShipType; hull: Fixed; home: string /* port province */ }
  export interface Fleet {
    id: string; country: string; number: number
    place: string; docked: boolean
    ships: readonly Ship[]
    admiral: string | null
    morale: Fixed
    path: readonly string[]; progress: number
    retreating: boolean
    daysAway: number
    /** Other countries' fleets: the zone they hold; null for the player's. */
    station: string | null
  }
  export interface ShipOrder {
    id: string; country: string; province: string; type: ShipType
    daysLeft: number
    /** A replacement caravel or carrack: refitted at once when built. */
    replacement: boolean
    paid: { gold: Fixed; goods: Fixed; manpower: Fixed; equipment: Fixed }
  }
  export interface Refit { id: string; country: string; province: string; type: ShipType; daysLeft: number; paid: { manpower: Fixed; equipment: Fixed } }
  export interface NavyState {
    fleets: Readonly<Record<string, Fleet>>
    /** Every shipyard's queue, in order; the first of a province's is the one in work. */
    orders: readonly ShipOrder[]
    refits: readonly Refit[]
    merchant: Readonly<Record<string, { caravel: number; carrack: number }>>
    admirals: Readonly<Record<string, readonly Commander[]>>
    admiralCandidates: readonly Commander[]
    battles: Readonly<Record<string, NavalBattle>>     // type from Task 10; `{}` until then
    targets: Readonly<Record<string, Readonly<Record<ShipType, number>>>>
    waiting: Readonly<Record<string, string | null>>   // port → waiting reason key
    /** The day each shipyard last sent a "ship finished" notice. */
    noticed: Readonly<Record<string, number>>
    nextId: number
  }
  export function emptyNavy(): NavyState
  export function fleetsOf(state: GameState, country: string): Fleet[]           // by number
  export function freeFleetNumber(state: GameState, country: string): number
  export function hasBuilding(state: GameState, rules: GameRules, province: string, effect: 'shipyard' | 'militaryPort' | 'port'): boolean
  /** Docks a new warship in `port`: into the country's idle docked fleet there (lowest number) or a new fleet. */
  export function dockWarship(state: GameState, rules: GameRules, country: string, port: string, type: ShipType): GameState
  ```
  In `navy-commands.ts`:
  ```ts
  export type NavyCommand =
    | { type: 'buildShip'; province: string; ship: ShipType }
    | { type: 'cancelShip'; order: string }
  // grown by later tasks
  export function isNavyCommand(c: { type: string }): c is NavyCommand
  export function navyCommandRefusal(state: GameState, rules: GameRules, country: string, c: NavyCommand): Refusal | null
  export function applyNavyCommand(state: GameState, rules: GameRules, country: string, c: NavyCommand): GameState
  ```
  In `navy-day.ts`: `export function navyDay(state: GameState, rules: GameRules): GameState` (grown by later
  tasks), starting with `shipyardDay`.
  In `test-rules.ts`: `withShipyard(state, key)` and `withMilitaryPort(state, key)` add the building to a
  province's state; `withSouthPort(edit?)` is `withRules` where c gains the shore feature, `waters:
  ['north_sea']`, and starting buildings `trading_port`, `shipyard`, `military_port`.

- [ ] **Step 1: Write the failing tests** in `navy.test.ts` (state from `newGame(testRules(), 1, 'north')`
  with `withShipyard(state, 'e')`, which adds `shipyard` to e's buildings):
  - `building a caravel pays its gold and goods and queues it`: gold −20, goods −10, ledger
    `gold.shipbuilding −20`, `goods.shipbuilding −10`, one order with `daysLeft 90`.
  - `a shipyard works one ship at a time`: two caravels; after 90 days one is in the merchant fleet
    (`navy.merchant.north.caravel` = 1) and the second has `daysLeft 90`; after 180 both.
  - `a galley needs a military port here`: refusal `ui.navy.refusal.needsMilitaryPort`; with `military_port`
    added, the order pays crew 200 (`manpower.crews −200`) and equipment 5 (`equipment.shipbuilding −5`), and
    60 days later a fleet of one galley is docked at e with `home 'e'`.
  - `refusals: gold, goods, manpower, equipment, revolt, occupied, no shipyard` (one assertion each).
  - `cancelling the ship in work refunds the share of its days left`: caravel, 45 days, cancel → gold back 10,
    goods 5; `cancelling a queued ship refunds it in full`.
  - `a shipyard's queue pauses while its province is in revolt` (`setRevolt`).
  - `a shipyard's queue is refunded when its province changes owner` (Decision 5).
  - `a finished ship's notice comes once per shipyard per month`: two galleys finishing 1 day apart → one
    `shipFinished` notice.

- [ ] **Step 2: Run** `pnpm vitest run src/sim/navy.test.ts`. Expected: FAIL (module missing).

- [ ] **Step 3: Implement** the types and functions above. `buildShip` refusal order: no shipyard here
  (`ui.navy.refusal.noShipyard`), not owner (`ui.navy.refusal.notYours`), revolt, occupied, galley without a
  military port, the port full (Task 5 makes this real; skip until then), gold, goods, manpower, equipment.
  Cancelled and finished orders leave `orders`; a finished caravel or carrack adds 1 to `navy.merchant[country]`
  (a replacement one goes to `dockWarship` instead, see Task 8).

- [ ] **Step 4: Run** `pnpm vitest run src/sim && pnpm typecheck`. Expected: PASS.

- [ ] **Step 5: Commit** `git commit -m "feat(sim): build ships at shipyards, one at a time per shipyard"`

---

### Task 4: Port to port by sea and the merchant fleet

**Files:**
- Modify: `src/sim/trade.ts` (`routePath` sea first; `RouteLimit` gains `'cargo'`)
- Modify: `src/sim/trade-day.ts` (cargo share in `routeDay`)
- Modify: `src/sim/navy.ts` (cargo queries), `src/sim/navy-day.ts` (merchant fleet upkeep), `src/sim/game.ts`
  (starting cargo in `newGame`)
- Test: `src/sim/trade.test.ts`, `src/sim/trade-day.test.ts`, `src/sim/navy.test.ts`

**Interfaces:**
- Produces (in `navy.ts`):
  ```ts
  export function cargoOf(state: GameState, country: string): number          // caravels + 2 × carracks
  /** Cargo ships one route needs: 0 unless the player's, international, active and by sea; else ceil(monthly capacity ÷ cargoPerGold), at least 1. */
  export function routeNeed(state: GameState, rules: GameRules, route: Route): number
  export function cargoNeed(state: GameState, rules: GameRules, country: string): number
  /** min(ONE, cargo ÷ need); ONE when need is 0. */
  export function cargoShare(state: GameState, rules: GameRules, country: string): Fixed
  ```
  Monthly capacity is `merchantGoldPerMonth × merchants × relationship ÷ 100` (export it from `trade-day.ts`
  as `monthlyCapacity(rules, route)` and have `dailyCapacity` use it).

- [ ] **Step 1: Write the failing tests**
  - `trade.test.ts` `two ports on one body of water go by sea even with a land path`: `withHarbour` plus a
    land link e–f → `routePath(..., 'north', 'east')` is `'sea'`; without ports it is `'land'`.
  - `a domestic route needs no cargo`; `an overland route needs none`.
  - `navy.test.ts` `a sea route needs a cargo ship per 5 gold a month, rounded up`: one merchant at
    relationship 20 → 1; at 100 → 3 (15 gold a month per merchant).
  - `a stopped or blocked sea route needs none`; `other countries' routes need none`.
  - `trade-day.test.ts` `below need every sea route moves cargo ÷ need of its units`: need 3, cargo 2 → the
    day's units are ⌊capacity × 2/3 ÷ value⌋ and `limit` is `'cargo'`; at cargo 3 nothing is cut.
  - Review Focus 1: `zero cargo stops every sea route and need 0 cuts nothing`.
  - `every country with a trading port starts with 4 cargo caravels` (`withHarbour`: north and east 4, south 0).
  - `cargo ships cost upkeep on the Merchant fleet line`: 4 caravels, 30 days → `gold.merchantFleet` ≈ −0.4
    (a 30th a day, rounded as `roundDiv`).

- [ ] **Step 2: Run** `pnpm vitest run src/sim/trade.test.ts src/sim/trade-day.test.ts src/sim/navy.test.ts`.
  Expected: FAIL.

- [ ] **Step 3: Implement.** `routePath`: check the sea (both have a port on a shared body) before the land BFS;
  domestic routes don't call it. In `routeDay`, before the `spare` limit:
  `units = unitsFor(mulWide(dailyCapacity(...), share), value)` with `limit = 'cargo'` when the route is a sea
  route of the player and `share < ONE`; compute the share once per `tradeDay`, not per route.

- [ ] **Step 4: Run** `pnpm test`. Expected: PASS. Existing trade tests that used `withHarbour` and expected
  a land path re-pin to `'sea'` only if they relied on the order (note each in the commit body).

- [ ] **Step 5: Commit** `git commit -m "feat(sim): port to port goes by sea; the merchant fleet carries sea trade"`

---

### Task 5: Refit, decommission, scrap and home ports

**Files:**
- Modify: `src/sim/navy-commands.ts`, `src/sim/navy-day.ts` (`refitDay`), `src/sim/navy.ts`
- Test: `src/sim/navy.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // NavyCommand gains:
  | { type: 'refitShip'; province: string; ship: 'caravel' | 'carrack' }
  | { type: 'decommissionShip'; fleet: string; ship: string }
  | { type: 'scrapShip'; fleet: string; ship: string }
  | { type: 'setHomePort'; fleet: string }
  // navy.ts:
  /** Warships calling `port` home: in fleets, refitting there, and galleys or replacements on order there. */
  export function portWarships(state: GameState, port: string): number
  export function mayDock(state: GameState, rules: GameRules, country: string, port: string): boolean  // Decision 6
  ```

- [ ] **Step 1: Write the failing tests** (state: `withMilitaryPort(withShipyard(state, 'e'), 'e')`):
  - `a refit takes a cargo caravel, pays crew and equipment, and docks a warship in 30 days`: merchant
    caravel 4 → 3; `manpower.crews −100`, `equipment.refits −5`; day 30 a fleet at e holds one caravel at full
    hull with `home 'e'`.
  - `refusals: no cargo caravel, no cargo carrack, manpower, equipment, revolt, occupied, no military port`.
  - Review Focus 5: `the port's 25 counts refits and galleys on order` → refusal
    `ui.navy.refusal.portFull` with `{ count: '25', capacity: '25' }`.
  - `decommissioning returns the ship to the merchant fleet and its crew to manpower, not its equipment`.
  - `decommission needs a friendly port` (fleet at sea → `ui.navy.refusal.notInPort`); `a galley can't be
    decommissioned` (`ui.navy.refusal.galleyNoCargo`); `scrapping a galley returns its crew`.
  - `the last ship decommissioned removes its fleet`.
  - `set home port moves the fleet's ships' home to the port it's docked in` and is refused when that port
    is full or not the player's.

- [ ] **Step 2: Run** `pnpm vitest run src/sim/navy.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the commands, `refitDay` (counts down, then `dockWarship`), and the port-full check
  in `buildShip` for galleys.
- [ ] **Step 4: Run** `pnpm vitest run src/sim && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(sim): refit cargo ships as warships; decommission, scrap, home ports"`

---

### Task 6: Fleets at sea: paths, moving, range, repair, morale, upkeep

**Files:**
- Create: `src/sim/sea-paths.ts`
- Modify: `src/sim/navy-commands.ts`, `src/sim/navy-day.ts`, `src/sim/navy.ts`
- Test: `src/sim/sea-paths.test.ts`, `src/sim/navy.test.ts`

**Interfaces:**
- Produces (in `sea-paths.ts`):
  ```ts
  export function fleetSpeed(rules: GameRules, fleet: Fleet): number                // slowest ship
  export function zoneDays(rules: GameRules, fleet: Fleet): number                  // ceil(movement ÷ speed)
  export function canSailDeep(rules: GameRules, fleet: Fleet): boolean
  /** Places to enter, next first, from the fleet's place to `to` (a sea zone, or a port it may dock in); or the refusal key. */
  export function findSeaPath(state: GameState, rules: GameRules, fleet: Fleet, to: string):
    { path: string[] } | { refusal: 'noSeaPath' | 'deepSea' | 'cantDock' }
  export function daysToSail(rules: GameRules, fleet: Fleet): number                // whole path, less progress
  /** The friendly port with the fewest zones away (ties in map order), and its path; null for none. */
  export function nearestFriendlyPort(state: GameState, rules: GameRules, fleet: Fleet): { port: string; path: string[] } | null
  ```
  Search: breadth-first over sea zones (every step costs the fleet's `zoneDays`, so fewest steps is
  fastest), ties in map order; a port is a node joined to the zones its province touches; deep zones skipped
  without `canSailDeep`. `deepSea` when a path exists only through a deep zone; `noSeaPath` when none at all.
- `NavyCommand` gains `moveFleet {fleet, to}`, `stopFleet {fleet}`, `splitFleet {fleet}`,
  `mergeFleets {fleet}`. Every fleet command is refused in battle (`ui.navy.refusal.inBattle`) or retreating
  (`ui.navy.refusal.retreating`) or for another country's fleet.
- `navy.ts`: `export function maxFleetMorale(rules: GameRules, fleet: Fleet): Fixed` (current-hull-weighted ship
  morale × `rules.military.moraleScale`); `export function inNavalBattle(state: GameState, fleet: string): boolean`
  (false until Task 10); `export function rangeFactor(rules: GameRules, fleet: Fleet): Fixed` (ONE, or
  `range.penalty` past `range.days`).

- [ ] **Step 1: Write the failing tests**
  - `sea-paths.test.ts`: `days per zone follow the slowest ship` (caravel 7, galley 8, with a carrack 10);
    `a galley fleet can't cross the deep sea` (e's port → `south_sea` → `deepSea`); `another body of water has
    no sea path` (a `lake` zone with `water: 'lake'` added by `withRules` → `noSeaPath`); `a fleet docks only in a
    friendly military port` (`withSouthPort`, at peace with no treaty → `cantDock`; allied → path ends in `c`).
  - `navy.test.ts`:
    - `a fleet sails a zone every 7 days and docks`: caravel fleet at e → `south_sea`: at sea in `north_sea`
      on day 7, `north_deep` day 14, `south_sea` day 21, `docked false`.
    - `stop clears the path`; `split refuses a one-ship fleet` (Review Focus 4) and halves a four-ship fleet by
      alternate ships at the same morale share; `merging keeps one admiral and unassigns the other`
      (Review Focus 4; set `admiral` directly until Task 7).
    - `days away count at sea and restock to 0 when docked`; `a zone touching a friendly port counts no days`;
      `past 60 days attack and defense halve` (assert via a `rangeFactor(rules, fleet)` export: ONE, then 0.5).
    - `a docked ship repairs a 30th of 10% of its hull a day for that share of its gold, and its crew`: a
      caravel at 10/20 hull, 30 days docked in its own port → hull 12, `gold.repairs −2`, `manpower.crews −10`.
    - `morale recovers 10% a day in port and 5% at sea`.
    - `warships pay upkeep on the Navy lines`: one carrack, 30 days → `gold.navy` −1.5, `food.navy` −0.5.
    - Review Focus 2: `a fleet docked where it may no longer dock sails home` (allied port, alliance ends →
      the fleet's path leads to its home port) and `a fleet docked in a lost port sails out to its station zone
      when no home port is left` (the fleet moves to the first zone its port touches, undocked).

- [ ] **Step 2: Run** `pnpm vitest run src/sim/sea-paths.test.ts src/sim/navy.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the path search, the commands (split and merge mirror `splitArmy`/`mergeArmies`),
  and in `navy-day.ts` the steps `sailDay`, `rangeDay`, `repairDay`, `fleetMoraleDay`, `navyUpkeepDay`,
  `evictDay`, in that order after `shipyardDay` and `refitDay`. Ships building or refitting pay no upkeep.
- [ ] **Step 4: Run** `pnpm vitest run src/sim && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(sim): fleets sail, dock, run out of supplies and repair"`

---

### Task 7: Admirals

**Files:**
- Create: `src/sim/admirals.ts`
- Modify: `src/sim/commanders.ts` (export `rollStat`, `rollPick`), `src/sim/navy-commands.ts`, `src/sim/navy-day.ts`,
  `src/sim/game.ts` (roll on the start date after the commanders, and each 1 January), `src/sim/succession.ts`
  (`Notice` gains `admiralGone`)
- Test: `src/sim/admirals.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function rollAdmirals(state: GameState, rules: GameRules): GameState   // player's candidates; IDs `admiral-N`
  export function admiralSalary(rules: GameRules, a: Commander): Fixed          // salaryPerPoint × (off + def)
  export function payAdmirals(state: GameState, rules: GameRules): GameState    // gold line `admirals`
  export function admiralsAge(state: GameState, rules: GameRules): GameState    // as commandersAge, notice admiralGone
  export function withoutAdmiral(state: GameState, country: string, id: string): GameState
  /** 1 + bonusPerPoint × offense (attack) or × defense (defense); ONE with none. */
  export function admiralFactor(state: GameState, rules: GameRules, fleet: Fleet, stat: 'attack' | 'defense'): Fixed
  // NavyCommand gains: hireAdmiral {candidate}, assignAdmiral {admiral, fleet}, unassignAdmiral {admiral}, dismissAdmiral {admiral}
  ```

- [ ] **Step 1: Write the failing tests**: `three candidates roll on the start date` (ages 20-35, stats 1-6);
  `they roll again each 1 January`; `hiring moves a candidate to the list`; `assigning to a fleet that has one
  swaps them`; `unassign and dismiss`; `the salary is 0.5 gold a month a point` (off 3 + def 2 → 2.5 a month,
  line `admirals`); `an admiral's death leaves the fleet without one, with a notice`; `admiralFactor is +10% a
  point`. Re-pin, per Decision 9, any existing test whose dice-driven result moves.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/admirals.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, mirroring `commanders.ts`; `payAdmirals` and `admiralsAge` run in `navyDay`.
- [ ] **Step 4: Run** `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(sim): admirals, hired and assigned as commanders"`

---

### Task 8: Home port targets and replacements

**Files:**
- Modify: `src/sim/navy-commands.ts`, `src/sim/navy-day.ts` (`replacementsDay`), `src/sim/navy.ts`
- Test: `src/sim/navy.test.ts`

**Interfaces:**
- Produces: `NavyCommand` gains `{ type: 'setShipTarget'; port: string; ship: ShipType; count: number }`
  (count 0..portCapacity; refused for a port not the player's). `navy.waiting[port]` holds
  `'ui.navy.waiting.noShipyard' | 'ui.navy.waiting.gold' | …goods | …manpower | …equipment | null`.
- [ ] **Step 1: Write the failing tests**: `a port below its target orders a replacement at its shipyard`
  (target 1 galley, none → an order with `replacement: true`, paid as a galley order); `a replacement caravel
  is paid in full at the order and docks as a warship` (gold, goods, crew, equipment at once; on finishing it
  docks, not the merchant fleet); `no shipyard here: the port waits with its reason`; `not enough gold: it
  waits for gold`; `replacements queue behind the player's own orders` (a replacement queued, then a player
  order → the player's is first after the one in work); `one replacement at a time per type`.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/navy.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `replacementsDay` (daily, after `evictDay`, for `state.player`'s ports only:
  other countries never build), counting with `portWarships`.
- [ ] **Step 4: Run** `pnpm vitest run src/sim`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(sim): home ports order replacements up to their targets"`

---

### Task 9: Standing fleets and the starting ports

**Files:**
- Create: `content/base/scenarios/149/fleets.json`
- Modify: `content/base/scenarios/149/scenario.json` (`military_port`, `shipyard` in each Trading port's province)
- Modify: `src/data/content/navy-content.ts`, `load-content.ts` (load and check `fleets.json`), `src/sim/game.ts`
  (`GameRules.start.fleets`; `withStandingFleets` in `newGame`), `src/sim/navy-day.ts` (`stationDay`)
- Test: `src/data/content/base-pack.test.ts`, `src/sim/navy.test.ts`

**Interfaces:**
- Produces: `GameRules.start.fleets: readonly { country: string; port: string; ships: Readonly<Record<ShipType, number>> }[]`.
  `withStandingFleets` makes each a fleet at its **station** (the first sea zone in `rules.seas` order that the
  port touches), undocked, full hull and morale, home its port; `station` set for non-player countries, null
  for the player's.
- **Sizes** (ships → caravel/carrack/galley, a quarter each of carracks and galleys rounded down, the rest
  caravels): leon 12 (6/3/3), aidmir 10 (6/2/2), muberk 8 (4/2/2), mercia 8 (4/2/2), seirone 4 (2/1/1); the Kush
  kingdoms with a port, 3 each (3/0/0): kanthira, devakshi, paschimar, dakshavan, taluvar, ambaral, rajavanti,
  gorvana; the others with a port, 2 each (2/0/0): dagoria, ipiron, sarga, archipelago_natives, white_mountain,
  eccitia. The port is the country's Trading port province.

- [ ] **Step 1: Write the failing tests**
  - `base-pack.test.ts` `every country with a trading port has a standing fleet, a military port and a
    shipyard there` and pins the sizes above; `fleet upkeep stays under a tenth of each country's tax`: for each
    entry, the fleet's warship gold upkeep a month < `monthOfTax(state, rules, country) ÷ 10` on the start date
    (if one fails, shrink that fleet toward caravels and record it in the commit body).
  - `base-pack.test.ts`: the loader reports an unknown country, port or ship in `fleets.json` by name.
  - `navy.test.ts` `a standing fleet holds its station and never moves`; `a beaten standing fleet sails back
    to its station once repaired and at full morale` (place it docked at its port at half hull: after repair it
    gets a path to its station).
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/base-pack.test.ts src/sim/navy.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the data, loader and `stationDay`.
- [ ] **Step 4: Run** `pnpm test`. Expected: PASS (re-pin any base-pack economy number the new ports' upkeep
  moves, noting each).
- [ ] **Step 5: Commit** `git commit -m "feat(data): standing fleets and starting ports for every coastal country"`

---

### Task 10: Naval battles

**Files:**
- Create: `src/sim/naval-battles.ts`
- Modify: `src/sim/navy.ts` (`NavalBattle`, `inNavalBattle`), `src/sim/navy-day.ts` (start in `sailDay`,
  `navalBattleDay` after it), `src/sim/peace.ts` (end naval battles; return admiral captives),
  `src/sim/war.ts` (`captives` entries may carry `admiral?: true`), `src/sim/succession.ts` (`navalBattle` notice)
- Test: `src/sim/naval-battles.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface NavalBattleSide { fleets: readonly string[]; startHull: Fixed; lostHull: Fixed; sunk: number }
  export interface NavalBattleDay { roll: number; power: NavalPower; damage: Fixed; moraleLost: Fixed }
  export interface NavalPower { ships: Fixed; terrain: Fixed; morale: Fixed; admiral: Fixed; range: Fixed; dice: Fixed; total: Fixed }
  export interface NavalBattle {
    id: string; zone: string; day: number
    attacker: NavalBattleSide; defender: NavalBattleSide
    joining: readonly { fleet: string; side: BattleSideId }[]
    last: { attacker: NavalBattleDay; defender: NavalBattleDay } | null
  }
  export function navalSidePower(state: GameState, rules: GameRules, battle: NavalBattle, side: BattleSideId, roll: number): NavalPower
  /** Ships after `damage` hull, most damaged first (lowest hull ÷ full, ties by ship order), carracks × their extra; sunk ships removed. */
  export function takeHullDamage(rules: GameRules, ships: readonly Ship[], damage: Fixed, carrackExtra: Fixed): { ships: Ship[]; sunk: number }
  export function carrackExtra(rules: GameRules, own: readonly Ship[], enemy: readonly Ship[]): Fixed
  export function navalBattleDay(state: GameState, rules: GameRules, arrived: ReadonlySet<string>): GameState
  ```
  Power per side = Σ ships (stat × hull ÷ full × (1 + terrain + morale penalty)) × `admiralFactor` × `rangeFactor`
  × the land table's dice (`rules.military.battle.dice`). The attacker uses attack, the defender defense; the
  morale penalty is the land battle's. Ratio = `lossRatio(rules, attacker, defender)`. Hostility is
  `hostile(state, a, b)`.

- [ ] **Step 1: Write the failing tests** (`withSouthPort` and a war between north and south):
  - `a fleet entering an enemy's zone stops and attacks` (Review Focus 3): north's fleet sailing through
    `south_sea` toward south's port, south's fleet in `south_sea` → its path is cleared and a battle with north
    as attacker exists.
  - `a retreating fleet starts no battle` and `docked fleets never fight`; `fleets at peace never fight`.
  - `power counts hull share, terrain, admiral and range`: a galley attacking in a coastal zone gets ×1.5; a
    carrack in a deep zone ×1.1; an admiral with offense 3 ×1.3; past 60 days ×0.5 (one assertion each on
    `navalSidePower`).
  - `carracks take +50% damage scaled by the enemy's galley share unless matched by caravels`: enemy all
    galleys → `carrackExtra` 0.5; half galleys 0.25; own caravels ≥ carracks → 0.
  - `damage goes to one ship at a time, most damaged first, and sinks it at 0`.
  - `the defender takes 3% of its hull × the ratio and the attacker 3% ÷ it`.
  - `morale drains 1 × the enemy's power ratio, within 1/3..3`.
  - `a side beaten in the first 2 days is sunk entirely`; `under 10% of its starting hull is sunk entirely`;
    `otherwise it retreats to its nearest friendly port at 0 morale`; `with no friendly port it is sunk`.
  - `a sunk fleet's admiral is captured or killed by the dice` (captured → `war.captives` with `admiral: true`).
  - `a won naval battle adds 1 war point, 3 when the loser was sunk entirely`.
  - `peace ends the sides' naval battles` and `ransom returns a captured admiral to the admirals`.
  - `the player gets a result notice with ships sunk on both sides`.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/naval-battles.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, reusing `lossRatio`, the land dice table, the morale penalty and the war points
  values (`rules.military` / war rules) rather than copying them.
- [ ] **Step 4: Run** `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(sim): naval battles, ship by ship, with war points and captured admirals"`

---

### Task 11: Views

**Files:**
- Create: `src/ui/fleet-view.ts`, `src/ui/navy-view.ts`
- Modify: `src/ui/trade-view.ts` (cargo lines), `src/ui/economy-view.ts` (tooltip lines), `src/ui/battle-view.ts`
  (a naval battle view, if it fits beside the land one; else in `fleet-view.ts`)
- Modify: `src/ui/text-keys.ts`, `content/base/localization/en/navy.yaml` (new), `economy.yaml`, `trade.yaml`
- Test: `src/ui/fleet-view.test.ts`, `src/ui/navy-view.test.ts`, `src/ui/trade-view.test.ts`, `src/ui/economy-view.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface FleetView {
    id: string; title: string            // "Fleet 1 of Seirone"
    where: string                        // "In Grey Reach · sailing to Whale Road, 7 days" / "Docked at Torvik"
    hull: { text: string; share: number } // "Hull 140 / 160"
    morale: { text: string; share: number }
    supplies: string                     // "Supplies 41 of 60 days"
    admiral: string | null
    ships: readonly { type: ShipType; text: string; id: string }[]   // "Caravel ×3 60/60"
    costs: string                        // "Upkeep −3.0 gold, −1.1 food a month"
    actions: readonly { id: 'split' | 'merge' | 'stop' | 'setHome'; label: string; refusal: string | null }[]
    own: boolean
  }
  export function fleetView(game: GameState, rules: GameRules, id: string, text: Text, player: string | null): FleetView | null
  export interface FleetCounterView { kind: 'fleet'; id: string; country: string; shipsText: string /* "⚓ 6" */; hull: number; selected: boolean; place: string }
  export function fleetCounterViews(game: GameState, rules: GameRules, text: Text, selected: { fleet: string | null; navalBattle: string | null }): (FleetCounterView | { kind: 'navalBattle'; id: string; selected: boolean; place: string })[]
  export function navyRefusalText(text: Text, refusal: Refusal): string
  /** Ships, hull, morale, admiral, what it's doing, supplies: one line each. */
  export function fleetTooltip(game: GameState, rules: GameRules, text: Text, id: string): string[]
  /** As BattleView, with hull for soldiers and ships sunk per side, and the power breakdown's lines. */
  export function navalBattleView(game: GameState, rules: GameRules, id: string, text: Text): NavalBattleView | null
  export interface NavyPanelView {
    merchant: { cargo: string /* "Cargo 14 of 16 needed · trade 88%" */; ships: string /* "Caravels 10 · Carracks 2" */ }
    fleets: readonly { id: string; name: string; summary: string; doing: string }[]
    building: readonly string[]          // "Torvik: Caravel, 42 days" / "Galley (queued)"
    admirals: { hired: readonly { id: string; text: string; fleet: string | null }[]; candidates: readonly { id: string; text: string; refusal: string | null }[] }
    costs: string
  }
  export function navyPanelView(game: GameState, rules: GameRules, text: Text, player: string): NavyPanelView
  export interface ShipyardView { build: readonly { ship: ShipType; label: string; refusal: string | null }[]; queue: readonly { order: string; text: string }[] }
  export interface MilitaryPortView { refit: readonly { ship: 'caravel' | 'carrack'; label: string; refusal: string | null }[]; warships: string /* "Warships 4 of 25" */; targets: readonly { ship: ShipType; count: number }[]; waiting: string | null }
  export function shipyardView(game: GameState, rules: GameRules, text: Text, player: string, province: string): ShipyardView | null
  export function militaryPortView(game: GameState, rules: GameRules, text: Text, player: string, province: string): MilitaryPortView | null
  ```
  `TradeView` gains `cargo: string | null` ("Cargo 14 of 16 needed: 88% of sea trade moves"; null with no sea
  route); `RouteRow` gains `cargo: string | null` ("Needs 3 cargo ships"); the `'cargo'` limit reads "Not
  enough cargo ships".
- [ ] **Step 1: Write the failing tests** with the spec's texts: the fleet view of a 4-ship fleet (title,
  hull, morale, supplies, ships, costs, the split refusal for a 1-ship fleet); another country's fleet has no
  actions; counters "⚓ 6" and a naval battle marker; the Navy panel's merchant line at cargo 2 of 3 ("67%");
  the shipyard view's galley refusal "Needs a military port here"; the port view "Warships 25 of 25" and refit
  refusal "The port is full (25 of 25)"; the Trade panel's route "Needs 3 cargo ships" and limit text; the gold
  tooltip lines Navy, Admirals, Merchant fleet, Shipbuilding, Refits, Repairs, food Navy, goods Shipbuilding,
  equipment Shipbuilding and Refits, manpower Crews; a naval battle view with hull lost and ships sunk per
  side; the notices `navalBattle` ("Naval battle at Grey Reach: won, 1 ship lost, 3 sunk"), `admiralGone` and
  `shipFinished` render as text in the notice pop-up's view (`event-view.ts`).
- [ ] **Step 2: Run** `pnpm vitest run src/ui`. Expected: FAIL.
- [ ] **Step 3: Implement** the views and the English text. `text-keys.test.ts` checks every key exists.
- [ ] **Step 4: Run** `pnpm vitest run src/ui && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(ui): fleet, navy, shipyard and port views; cargo lines in trade"`

---

### Task 12: Map counters and panels

**Files:**
- Modify: `src/render/map-renderer.ts` (`MapCounter` gains `fleet` and `navalBattle`; `counterWidth`)
- Create: `src/ui/FleetPanel.tsx`, `src/ui/NavyPanel.tsx` (+ tests)
- Modify: `src/ui/App.tsx`, `src/ui/ui-state.ts` (`selectedFleet`, `selectedNavalBattle`, `selectFleet`,
  `selectNavalBattle` events), `src/ui/ProvincePanel.tsx` (shipyard and port sections), `src/ui/TradePanel.tsx`
  (cargo lines), `src/ui/BattlePanel.tsx` or a `NavalBattlePanel.tsx`, `src/ui/action-info.ts` (N no longer
  "coming later"), `src/ui/e2e-hook.ts`
- Test: `src/ui/FleetPanel.test.tsx`, `src/ui/NavyPanel.test.tsx`, `src/ui/ProvincePanel.test.tsx`,
  `src/ui/TradePanel.test.tsx`, `src/ui/ui-state.test.ts`, `src/ui/App.test.tsx`, `src/render/army-counters.test.ts`

**Interfaces:**
- Consumes: Task 11's views.
- Produces: `MapCounter` `{ kind: 'fleet'; id; country; shipsText; hull: number; selected; at }` and
  `{ kind: 'navalBattle'; id; selected; at }`. A fleet at sea sits on its zone's centre; a docked fleet on its
  port province's centre beside armies (one `counterLayout` row per place). The selected own fleet's path is
  drawn with `setPath` and its `daysToSail`. Selecting a fleet clears the selected army and battle, and the
  other way round. `E2EGameHook.finishShips()`: sets every player order's and refit's `daysLeft` to 1.
- [ ] **Step 1: Write the failing tests**: `selectFleet clears the selected army`; FleetPanel renders the
  fleet view and sends `splitFleet`/`mergeFleets`/`stopFleet`/`setHomePort`, with refused buttons greyed and
  their reason as a tooltip; NavyPanel lists fleets (clicking selects one), building, admirals (hire, assign
  select, dismiss) and the merchant line; ProvincePanel shows the Shipyard section (buttons send `buildShip`,
  Cancel sends `cancelShip`) and the Military port section (Refit sends `refitShip`, −/+ send
  `setShipTarget`); TradePanel shows the cargo lines; App: a right-click on a sea zone with the player's fleet
  selected sends `moveFleet`, and a refused one shows its reason by the cursor; pressing N opens the Navy panel.
  Every new heading carries a `WikiLink` to its article.
- [ ] **Step 2: Run** `pnpm vitest run src/ui src/render`. Expected: FAIL.
- [ ] **Step 3: Implement.** Counters draw "⚓ N" with the country stripe and a hull bar in place of morale;
  the naval battle marker reuses the battle glyph.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(ui): fleet counters, the fleet panel, the Navy panel and ship sections"`

---

### Task 13: Wiki, docs, e2e and the year test

**Files:**
- Create: `content/base/wiki/en/navy.md`, `ships.md`, `merchant-fleet.md`, `fleets.md`, `admirals.md`, `naval-battles.md`
- Modify: `content/base/wiki/topics.json` (a `navy` topic after `army`, with its title key), the articles Trade
  routes, Buildings, Battles, War points, Panels and menu, Hotkeys
- Modify: `docs/design/12-navy.md`, `05-buildings.md`, `09-trade.md`, `03-map-and-provinces.md`,
  `11-battle-and-war.md`, `17-ui-controls.md`, `roadmap.md` ("As built in Phase 10a", the values)
- Create: `e2e/navy.spec.ts`
- Modify: `src/data/content/base-pack.test.ts` (the year test, the ledgers test)
- [ ] **Step 1: Write the failing tests**
  - `base-pack.test.ts`: the wiki link check covers the new articles (it fails on any missing link target);
    `ledgers add up with ships building and fleets sailing`: two years from the start with Seirone building a
    caravel, refitting one and sailing a fleet, every stock's month lines add up to its change for every
    country; the year test with every standing fleet and 10 player fleets (`withRules`/state set-up) still
    passes in its time limit.
  - `e2e/navy.spec.ts`: open a route to Dagoria and see "Needs … cargo ships" on it; build a caravel at
    Torvik, `finishShips()`, advance a day, and see the Navy panel's caravels grow by 1; refit one,
    `finishShips()`, advance, select the new fleet's counter and right-click Whale Road, and see its path.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/base-pack.test.ts` and
  `pnpm build:e2e && pnpm test:e2e e2e/navy.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Write** the articles (frontmatter title, topic `navy`, order, keywords; every term linked) and
  the doc updates.
- [ ] **Step 4: Run the ready check**: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test &&
  pnpm build && pnpm build:e2e && pnpm test:e2e`. Expected: all PASS.
- [ ] **Step 5: Commit** `git commit -m "docs: the navy in the wiki and design docs; e2e for ships and fleets"`
