import { expect, test } from 'vitest'
import { fixed, ONE, percent } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import type { GreatRevoltRules, MeterRules } from './faction-rules'
import { greatRevoltDay } from './great-revolts'
import {
  bandOf,
  closeRaids,
  factionBonus,
  factionLines,
  meterCauses,
  meterRegions,
  meterValue,
  metersMonth,
  moveMeter,
  provinceFactionBonus,
} from './meters'
import type { RaidRecord } from './navy'
import { relationOf } from './diplomacy'
import type { GameEvent } from './event-rules'
import { monthsToDays } from './modifiers'
import { endRevolt } from './rebels'
import { EMPTY_MONTH, type Route } from './trade'
import {
  BALANCE_METER,
  COUNCIL_METER,
  FEDERATION_METER,
  federationRules,
  onNextFirst,
  casteRules,
  REGIONAL_METER,
  regionalRules,
  testRules,
  withFaction,
  withMeter,
  withProvince,
  withRegionValue,
  withWar,
} from './test-rules'
import { cedeProvince } from './ownership'

const balance = (): GameRules => withFaction(testRules(), 'north', 'muberk', [BALANCE_METER])
const council = (): GameRules => withFaction(testRules(), 'north', 'mercia', [COUNCIL_METER])
const start = (rules: GameRules): GameState => newGame(rules, 1, 'north')

/** A running domestic route of north's in province a. */
const domestic = (id: string): Route => ({
  id,
  kind: 'domestic',
  province: 'a',
  owner: 'north',
  merchants: 1,
  relationship: fixed(50),
  stopped: false,
  since: 0,
  month: EMPTY_MONTH,
  lastMonth: null,
  limit: null,
})

const withRoutes = (state: GameState, n: number): GameState => ({
  ...state,
  trade: {
    ...state.trade,
    routes: Array.from({ length: n }, (_, i) => domestic(`route-${i + 1}`)),
  },
})

test('a meter moves by its drift and inputs on the 1st and stays in its range', () => {
  const rules = council()
  const s = withRoutes(start(rules), 2)
  expect(meterValue(metersMonth(s, rules), rules, 'north', 'councilPower')).toBe(fixed(55.3))
  expect(meterCauses(s, rules, 'north', 'councilPower')).toEqual([
    { cause: 'drift', amount: fixed(0.2) },
    { cause: 'perActiveTradeRoute', amount: fixed(0.1) },
  ])
  const high = withMeter(start(rules), 'north', 'councilPower', fixed(99.9))
  expect(meterValue(metersMonth(high, rules), rules, 'north', 'councilPower')).toBe(fixed(100))
})

test("every country's meters move, the player's and the computer's", () => {
  const rules = withFaction(council(), 'south', 'mercia', [COUNCIL_METER])
  const s = metersMonth(start(rules), rules)
  expect(meterValue(s, rules, 'south', 'councilPower')).toBe(fixed(55.2))
  expect(meterValue(s, rules, 'north', 'councilPower')).toBe(fixed(55.2))
})

test('a lean adds its amount each month until it ends', () => {
  const rules = balance()
  const s = start(rules)
  const until = s.day + 60
  let leaning = withMeter(s, 'north', 'balanceOfPower', fixed(50), { perMonth: fixed(0.5), until })
  expect(meterCauses(leaning, rules, 'north', 'balanceOfPower')).toEqual([
    { cause: 'lean', amount: fixed(0.5) },
  ])
  leaning = metersMonth(leaning, rules)
  expect(meterValue(leaning, rules, 'north', 'balanceOfPower')).toBe(fixed(50.5))
  // Past its day it adds nothing and is gone.
  const ended = metersMonth({ ...leaning, day: until }, rules)
  expect(meterValue(ended, rules, 'north', 'balanceOfPower')).toBe(fixed(50.5))
  expect(ended.factions.north!.meters.balanceOfPower!.lean).toBeNull()
  // At its top it stays there.
  const top = withMeter(s, 'north', 'balanceOfPower', fixed(100), { perMonth: fixed(0.5), until })
  expect(meterValue(metersMonth(top, rules), rules, 'north', 'balanceOfPower')).toBe(fixed(100))
})

test("a band's sliding effect is interpolated", () => {
  const rules = balance()
  const at = (value: number) => withMeter(start(rules), 'north', 'balanceOfPower', fixed(value))
  const bonus = (value: number, stat: string) => factionBonus(at(value), rules, 'north', stat)
  expect(bonus(72.5, 'army.attack')).toBe(percent(10))
  expect(bonus(72.5, 'stability.target')).toBe(fixed(-2.5))
  expect(bonus(60, 'army.attack')).toBe(percent(5))
  expect(bonus(60, 'stability.target')).toBe(fixed(5))
  expect(bonus(85, 'army.defense')).toBe(percent(15))
  expect(bonus(85, 'stability.target')).toBe(fixed(-10))
  expect(bonus(27.5, 'stability.target')).toBe(fixed(10))
  expect(bonus(27.5, 'army.attack')).toBe(percent(-2.5))
  expect(bonus(10, 'army.attack')).toBe(0)
  expect(bandOf(rules, 'north', 'balanceOfPower', fixed(72.5))).toEqual({
    from: fixed(60),
    index: 3,
  })
  expect(factionLines(at(72.5), rules, 'north', 'army.attack')).toEqual([
    { meter: 'balanceOfPower', amount: percent(10) },
  ])
})

test('every country gets its band effects', () => {
  const rules = withFaction(balance(), 'south', 'muberk', [BALANCE_METER])
  const s = withMeter(start(rules), 'south', 'balanceOfPower', fixed(90))
  expect(factionBonus(s, rules, 'south', 'army.attack')).toBe(percent(15))
  expect(factionBonus(s, rules, null, 'army.attack')).toBe(0)
  expect(factionLines(s, rules, 'south', 'army.attack')).toEqual([
    { meter: 'balanceOfPower', amount: percent(15) },
  ])
})

test('an at-war effect counts only at war', () => {
  const rules = council()
  const s = withMeter(start(rules), 'north', 'councilPower', fixed(75))
  expect(factionBonus(s, rules, 'north', 'trade.income')).toBe(percent(20))
  const war = withWar(s, ['north'], ['south'])
  expect(factionBonus(war, rules, 'north', 'trade.income')).toBe(percent(10))
  // Below 30 the Council's grip costs a fifth of the income.
  const weak = withMeter(start(rules), 'north', 'councilPower', fixed(25))
  expect(factionBonus(weak, rules, 'north', 'trade.income')).toBe(percent(-20))
})

test('a held bonus adds to the bands', () => {
  const rules = balance()
  const s = start(rules)
  const held = {
    ...s,
    factions: {
      ...s.factions,
      north: { ...s.factions.north!, bonuses: { 'army.attack': percent(10) } },
    },
  }
  expect(factionBonus(held, rules, 'north', 'army.attack')).toBe(percent(15))
})

test('the meters move on the 1st as the day turns, before stability closes', () => {
  const rules = council()
  const s = start(rules)
  const eve = { ...onNextFirst(s, rules), day: onNextFirst(s, rules).day - 1 }
  const first = advanceDay(eve, rules)
  expect(meterValue(first, rules, 'north', 'councilPower')).toBe(fixed(55.2))
  expect(meterValue(advanceDay(first, rules), rules, 'north', 'councilPower')).toBe(fixed(55.2))
})

test("stability's close reads the meter just moved", () => {
  const rules = balance()
  const s = start(rules)
  const first = onNextFirst(s, rules)
  const lean = { perMonth: fixed(0.5), until: first.day + 400 }
  const eve = withMeter(
    { ...first, day: first.day - 1 },
    'north',
    'balanceOfPower',
    fixed(39.9),
    lean,
  )
  const closed = advanceDay(eve, rules)
  expect(meterValue(closed, rules, 'north', 'balanceOfPower')).toBe(fixed(40.4))
  // At 40.4 the band from 40 gives +5; at 39.9 the sliding band would have given a little more.
  expect(closed.countries.north!.lastStability!.causes.faction).toBe(fixed(5))
})

/** Muberk's civil war on the test map: the Balance's triggers and its two causes. */
function civilWar(): GameRules {
  const meter: MeterRules = {
    ...BALANCE_METER,
    inputs: [{ kind: 'warLean', decision: 'restore_the_empire', perMonth: fixed(0.5) }],
    triggers: [
      { kind: 'civilWar', above: fixed(85), cause: 'patriarch_rising' },
      { kind: 'civilWar', below: fixed(15), cause: 'emperor_rising' },
    ],
  }
  const cause = (id: string, to: string): GreatRevoltRules => ({
    id,
    to,
    waitMonths: 6,
    garrisonWaitMonths: null,
    defectOneIn: 3,
    reset: { meter: 'balanceOfPower', value: fixed(50) },
  })
  const rules = withFaction(testRules(), 'north', 'muberk', [meter], {}, [
    'patriarchs',
    'loyalists',
  ])
  return {
    ...rules,
    factions: {
      ...rules.factions,
      causes: [cause('patriarch_rising', 'patriarchs'), cause('emperor_rising', 'loyalists')],
    },
  }
}

/** The 1st after `s`, with north's Balance at `value` the day before. */
function firstAt(s: GameState, rules: GameRules, value: number): GameState {
  const first = onNextFirst(s, rules)
  const eve = withMeter({ ...first, day: first.day - 1 }, 'north', 'balanceOfPower', fixed(value))
  return advanceDay(eve, rules)
}

test("Balance above 85 raises the Patriarch's faction, below 15 the Emperor's, once", () => {
  const rules = civilWar()
  const s = start(rules)
  expect(firstAt(s, rules, 85).greatRevolts).toEqual([])
  const patriarch = firstAt(s, rules, 90)
  expect(patriarch.greatRevolts.map((r) => [r.cause, r.provinces])).toEqual([
    ['patriarch_rising', ['e']],
  ])
  // A second 1st at the clamp starts no second revolt while one stands.
  const again = firstAt(patriarch, rules, 100)
  expect(again.greatRevolts).toHaveLength(1)
  expect(firstAt(s, rules, 10).greatRevolts.map((r) => r.cause)).toEqual(['emperor_rising'])
  expect(firstAt(s, rules, 15).greatRevolts).toEqual([])
})

test('after the civil war the Balance is 50, beaten or broken away', () => {
  const rules = civilWar()
  const risen = firstAt(start(rules), rules, 90)
  const beaten = greatRevoltDay(endRevolt(risen, rules, 'e'), rules)
  expect(meterValue(beaten, rules, 'north', 'balanceOfPower')).toBe(fixed(50))
  const late = { ...risen, day: risen.greatRevolts[0]!.since + monthsToDays(rules, 6) }
  const broken = greatRevoltDay(late, rules)
  expect(broken.provinces.e!.owner).toBe('patriarchs')
  expect(meterValue(broken, rules, 'north', 'balanceOfPower')).toBe(fixed(50))
})

test('warLean leans toward the Emperor only at war, only after Restore the Empire', () => {
  const rules = civilWar()
  const s = start(rules)
  const restored = {
    ...s,
    countries: {
      ...s.countries,
      north: { ...s.countries.north!, decisions: { restore_the_empire: s.day } },
    },
  }
  const causes = (g: GameState) => meterCauses(g, rules, 'north', 'balanceOfPower')
  expect(causes(s)).toEqual([])
  expect(causes(restored)).toEqual([])
  expect(causes(withWar(s, ['north'], ['south']))).toEqual([])
  expect(causes(withWar(restored, ['north'], ['south']))).toEqual([
    { cause: 'warLean', amount: fixed(0.5) },
  ])
})

/** Mercia's Council with only the raids input, and its peace raids costing 2 relation each. */
function raiders(): GameRules {
  const meter: MeterRules = {
    ...COUNCIL_METER,
    drift: 0,
    inputs: [{ kind: 'raids', amount: fixed(1) }],
  }
  const rules = withFaction(testRules(), 'north', 'mercia', [meter])
  return {
    ...rules,
    factions: { ...rules.factions, raidsAtPeace: ['mercia'], peaceRaidRelation: fixed(-2) },
  }
}

/** `s` with north's raids this month, each having taken from `took`. */
function withRaids(s: GameState, took: readonly (readonly string[])[]): GameState {
  const raided: Record<string, RaidRecord> = {}
  took.forEach((t, i) => {
    raided[`operation-${i + 1}`] = { country: 'north', took: t }
  })
  return { ...s, navy: { ...s.navy, raided } }
}

test('on the 1st each peace victim loses 2 relation per raid that took from it, and the Council gains 1 per raid that took anything; the records clear', () => {
  const rules = raiders()
  const s = withRaids(start(rules), [['south'], ['south'], []])
  expect(meterCauses(s, rules, 'north', 'councilPower')).toEqual([
    { cause: 'raids', amount: fixed(2) },
  ])
  const closed = closeRaids(s, rules)
  expect(relationOf(closed, 'north', 'south')).toBe(relationOf(s, 'north', 'south') - fixed(4))
  expect(closed.navy.raided).toEqual({})
  // At war, a raid costs no relation.
  const war = withWar(s, ['north'], ['south'])
  expect(relationOf(closeRaids(war, rules), 'north', 'south')).toBe(relationOf(s, 'north', 'south'))
  // The 1st moves the Council by the month's raids, then clears them.
  const first = onNextFirst(s, rules)
  const after = advanceDay({ ...first, day: first.day - 1 }, rules)
  expect(meterValue(after, rules, 'north', 'councilPower')).toBe(fixed(57))
  expect(after.navy.raided).toEqual({})
})

const ORDER_PEACE: GameEvent = {
  id: 'order_peace',
  scope: 'country',
  who: null,
  conditions: [],
  weight: 0,
  cooldownMonths: 0,
  options: [{ id: 'obey', effects: [] }],
  defaultOption: 'obey',
}

/** Mercia's Council ordering an end to the war at `chance` a month, at war and 70+. */
function ordering(chance: number): GameRules {
  const meter: MeterRules = {
    ...COUNCIL_METER,
    drift: 0,
    inputs: [],
    triggers: [
      {
        kind: 'event',
        event: 'order_peace',
        chance: percent(chance),
        conditions: [
          { kind: 'meter', meter: 'councilPower', atLeast: fixed(70) },
          { kind: 'atWar', is: true },
        ],
      },
    ],
  }
  const rules = withFaction(testRules(), 'north', 'mercia', [meter])
  return { ...rules, events: { ...rules.events, events: [...rules.events.events, ORDER_PEACE] } }
}

test("the Council's order to end the war fires on its monthly chance only at war at 70+", () => {
  const ordered = (rules: GameRules, value: number, war: boolean) => {
    let s = start(rules)
    if (war) s = withWar(s, ['north'], ['south'])
    const first = onNextFirst(s, rules)
    const eve = withMeter({ ...first, day: first.day - 1 }, 'north', 'councilPower', fixed(value))
    return advanceDay(eve, rules).countries.north!.pending.some(
      (p) => p.kind === 'event' && p.event === 'order_peace',
    )
  }
  expect(ordered(ordering(100), 70, true)).toBe(true)
  expect(ordered(ordering(100), 69, true)).toBe(false)
  expect(ordered(ordering(100), 80, false)).toBe(false)
  expect(ordered(ordering(0), 80, true)).toBe(false)
  // 1 in 6: over 120 firsts at war at 80, about 20 orders (seeded dice).
  const rules = ordering(100 / 6)
  let s = withWar(start(rules), ['north'], ['south'])
  let orders = 0
  for (let i = 0; i < 120; i++) {
    const first = onNextFirst(s, rules)
    s = advanceDay(
      withMeter({ ...first, day: first.day - 1 }, 'north', 'councilPower', fixed(80)),
      rules,
    )
    orders += s.countries.north!.pending.filter(
      (p) => p.kind === 'event' && p.event === 'order_peace',
    ).length
    s = { ...s, countries: { ...s.countries, north: { ...s.countries.north!, pending: [] } } }
  }
  expect(orders).toBeGreaterThan(10)
  expect(orders).toBeLessThan(32)
})

// Regional meters: north holds b in r1 and e in r2 (a, in home, is not covered).

const regional = (): GameRules => regionalRules()
/** North's b with `share` of its people slaves. */
const enslavedB = (state: GameState, share: number): GameState =>
  withProvince(state, 'b', { slaves: Math.round(state.provinces.b!.population * share) })

test('a regional meter holds one value per covered region, its value the lowest', () => {
  const rules = regional()
  const s = start(rules)
  expect(s.factions.north!.meters.grip).toEqual({
    value: fixed(55),
    lean: null,
    regions: { r1: fixed(60), r2: fixed(55) },
  })
  expect(meterValue(s, rules, 'north', 'grip')).toBe(fixed(55))
  expect(meterValue(s, rules, 'north', 'grip', 'r1')).toBe(fixed(60))
  expect(meterValue(s, rules, 'north', 'grip', 'home')).toBe(null)
  expect(meterRegions(s, rules, 'north', 'grip')).toEqual(['r1', 'r2'])
})

test('each region moves by its own causes on the 1st', () => {
  const rules = regional()
  const s = enslavedB(start(rules), 0.5)
  expect(meterCauses(s, rules, 'north', 'grip', 'r1')).toEqual([
    { cause: 'drift', amount: fixed(-0.5) },
    { cause: 'slaveShare', amount: fixed(-0.5) },
  ])
  expect(meterCauses(s, rules, 'north', 'grip', 'r2')).toEqual([
    { cause: 'drift', amount: fixed(-0.5) },
  ])
  const after = metersMonth(onNextFirst(s, rules), rules).factions.north!.meters.grip!
  expect(after.regions).toEqual({ r1: fixed(59), r2: fixed(54.5) })
  expect(after.value).toBe(fixed(54.5))
})

test('slaveShare drains a region above its share only', () => {
  const rules = regional()
  const causes = (share: number) =>
    meterCauses(enslavedB(start(rules), share), rules, 'north', 'grip', 'r1').map((c) => c.cause)
  expect(causes(0.4)).toEqual(['drift'])
  expect(causes(0.41)).toEqual(['drift', 'slaveShare'])
})

test('a region no longer held is dropped at once and a new one starts at 30 on the 1st', () => {
  const rules = regional()
  // Mid-month north loses e (r2) and takes d (east).
  const s = cedeProvince(cedeProvince(start(rules), rules, 'e', 'south'), rules, 'd', 'north')
  expect(meterValue(s, rules, 'north', 'grip', 'east')).toBe(null)
  expect(meterRegions(s, rules, 'north', 'grip')).toEqual(['r1'])
  const first = metersMonth(onNextFirst(s, rules), rules)
  expect(first.factions.north!.meters.grip!.regions).toEqual({ r1: fixed(59.5), east: fixed(30) })
  expect(meterValue(first, rules, 'north', 'grip')).toBe(fixed(30))
  expect(meterRegions(first, rules, 'north', 'grip')).toEqual(['r1', 'east'])
  const second = metersMonth(onNextFirst(first, rules), rules)
  expect(meterValue(second, rules, 'north', 'grip', 'east')).toBe(fixed(29.5))
})

test('a region lost and retaken before the 1st starts again at 30', () => {
  const rules = regional()
  const lost = cedeProvince(start(rules), rules, 'e', 'south')
  expect(meterRegions(lost, rules, 'north', 'grip')).toEqual(['r1'])
  const retaken = cedeProvince(lost, rules, 'e', 'north')
  const first = metersMonth(onNextFirst(retaken, rules), rules)
  expect(first.factions.north!.meters.grip!.regions).toEqual({ r1: fixed(59.5), r2: fixed(30) })
})

test("every country's regions move", () => {
  const rules = withFaction(regional(), 'south', 'masters', [REGIONAL_METER])
  const s = metersMonth(onNextFirst(start(rules), rules), rules)
  expect(s.factions.south!.meters.grip!.regions).toEqual({ east: fixed(59.5) })
  expect(meterValue(s, rules, 'north', 'grip', 'r1')).toBe(fixed(59.5))
})

test('moveMeter moves one region, held to the range, and the value follows the lowest', () => {
  const rules = regional()
  const s = start(rules)
  const down = moveMeter(s, rules, 'north', 'grip', fixed(-10), 'r1')
  expect(meterValue(down, rules, 'north', 'grip', 'r1')).toBe(fixed(50))
  expect(meterValue(down, rules, 'north', 'grip')).toBe(fixed(50))
  expect(
    meterValue(moveMeter(s, rules, 'north', 'grip', fixed(80), 'r2'), rules, 'north', 'grip', 'r2'),
  ).toBe(fixed(100))
  // A region not held does nothing; a country not the player's moves as the player's does.
  expect(moveMeter(s, rules, 'north', 'grip', fixed(-10), 'east')).toBe(s)
  const south = withFaction(rules, 'south', 'masters', [REGIONAL_METER])
  const s2 = start(south)
  const moved = moveMeter(s2, south, 'south', 'grip', fixed(-10), 'east')
  expect(meterValue(moved, south, 'south', 'grip', 'east')).toBe(fixed(50))
})

test("a regional band reaches only its region's provinces", () => {
  const rules = regional()
  const at = (value: number) => withRegionValue(start(rules), 'north', 'grip', 'r1', fixed(value))
  expect(provinceFactionBonus(at(12), rules, 'b', 'revolt.risk')).toBe(percent(4))
  expect(provinceFactionBonus(at(20), rules, 'b', 'revolt.risk')).toBe(0)
  expect(provinceFactionBonus(at(12), rules, 'e', 'revolt.risk')).toBe(0)
  expect(provinceFactionBonus(at(12), rules, 'a', 'revolt.risk')).toBe(0)
  // Not a country stat: the country-wide lines leave regional meters out.
  expect(factionBonus(at(12), rules, 'north', 'revolt.risk')).toBe(0)
  // A country the computer plays has its bands reach its provinces too.
  const other = withRegionValue(newGame(rules, 1, 'south'), 'north', 'grip', 'r1', fixed(12))
  expect(provinceFactionBonus(other, rules, 'b', 'revolt.risk')).toBe(percent(4))
})

// Caste rigidity: one band over the whole range, and a slave cap of 0.2% a point.

test("rigidity's band slides across the whole range", () => {
  const rules = casteRules()
  const at = (value: number) => withMeter(start(rules), 'north', 'casteRigidity', fixed(value))
  const stats = (value: number) =>
    ['production', 'tax', 'stability.target'].map((stat) =>
      factionBonus(at(value), rules, 'north', stat),
    )
  expect(stats(0)).toEqual([0, percent(20), fixed(10)])
  expect(stats(50)).toEqual([percent(10), percent(10), 0])
  expect(stats(100)).toEqual([percent(20), 0, fixed(-10)])
})

test('loosening frees slaves down to the cap', () => {
  const rules = casteRules()
  // b at 12%: rigidity 60's cap.
  const s = withProvince(start(rules), 'b', { population: 100_000, slaves: 12_000 })
  const looser = moveMeter(s, rules, 'north', 'casteRigidity', fixed(-10), null)
  expect(looser.provinces.b).toMatchObject({ population: 100_000, slaves: 10_000 })
  // The same on the 1st, for a value set some other way.
  const set = withMeter(s, 'north', 'casteRigidity', fixed(50))
  expect(metersMonth(onNextFirst(set, rules), rules).provinces.b!.slaves).toBe(10_000)
})

test('slaves freed to the cap leave their jobs, in proportion', () => {
  const rules = casteRules()
  // b at 12%, every slave working the farm (the test world's farm needs no staff, so this is the record alone).
  const s = withProvince(start(rules), 'b', {
    population: 100_000,
    slaves: 12_000,
    buildings: ['farm'],
    staff: [{ lowWage: 0, middle: 0, elites: 0, slaves: 12_000 }],
  })
  const looser = moveMeter(s, rules, 'north', 'casteRigidity', fixed(-10), null)
  expect(looser.provinces.b!.slaves).toBe(10_000)
  expect(looser.provinces.b!.staff[0]!.slaves).toBe(10_000)
})

test('rising enslaves nobody', () => {
  const rules = casteRules()
  const s = withProvince(start(rules), 'b', { population: 100_000, slaves: 12_000 })
  const tighter = moveMeter(s, rules, 'north', 'casteRigidity', fixed(10), null)
  expect(tighter.provinces.b).toMatchObject({ population: 100_000, slaves: 12_000 })
})

test('below 30 a member may leave each month', () => {
  // The 2% chance made certain, so one month tells.
  const rules = federationRules({
    ...FEDERATION_METER,
    drift: 0,
    triggers: [{ kind: 'memberLeaves', below: fixed(30), chance: ONE }],
  })
  const month = (value: number, player: string | null = 'north') => {
    const first = onNextFirst(newGame(rules, 1, player), rules)
    const eve = withMeter(
      { ...first, day: first.day - 1 },
      'north',
      'federationDominance',
      fixed(value),
    )
    return advanceDay(eve, rules)
  }
  // East stands lowest with north (40, south 50): it leaves.
  const left = month(29)
  expect(left.diplomacy.federation).toEqual(['north', 'south'])
  expect(left.countries.north!.pending).toContainEqual(
    expect.objectContaining({
      kind: 'notice',
      notice: 'memberLeft',
      country: 'north',
      member: 'east',
    }),
  )
  expect(month(30).diplomacy.federation).toEqual(['north', 'south', 'east'])
  // A Seirone the computer plays loses one too, and the world log records it.
  const computer = month(29, null)
  expect(computer.diplomacy.federation).toEqual(['north', 'south'])
  expect(computer.log).toContainEqual(
    expect.objectContaining({ kind: 'leftFederation', member: 'east' }),
  )
  expect(left.log).toContainEqual(
    expect.objectContaining({ kind: 'leftFederation', member: 'east' }),
  )
  // At 2%, about one month in fifty (seeded dice).
  const slow = federationRules({
    ...FEDERATION_METER,
    drift: 0,
    triggers: [{ kind: 'memberLeaves', below: fixed(30), chance: percent(2) }],
  })
  let s = newGame(slow, 1, 'north')
  let months = 0
  while (s.diplomacy.federation.length === 3 && months < 600) {
    const first = onNextFirst(s, slow)
    const eve = { ...first, day: first.day - 1 }
    s = advanceDay(withMeter(eve, 'north', 'federationDominance', fixed(10)), slow)
    months++
  }
  expect(months).toBeGreaterThan(1)
  expect(months).toBeLessThan(600)
})

test('a drift percent scales the drift', () => {
  const rules = federationRules()
  const s = start(rules)
  const halved: GameState = {
    ...s,
    factions: {
      ...s.factions,
      north: {
        ...s.factions.north!,
        meters: {
          federationDominance: {
            ...s.factions.north!.meters.federationDominance!,
            driftPercent: percent(50),
          },
        },
      },
    },
  }
  expect(meterCauses(halved, rules, 'north', 'federationDominance')).toEqual([
    { cause: 'drift', amount: -fixed(0.5) },
  ])
  const after = metersMonth(halved, rules)
  expect(meterValue(after, rules, 'north', 'federationDominance')).toBe(fixed(49.5))
  // The scale stays for the months after.
  expect(after.factions.north!.meters.federationDominance!.driftPercent).toBe(percent(50))
})
