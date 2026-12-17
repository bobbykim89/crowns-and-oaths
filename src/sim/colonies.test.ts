import { expect, test } from 'vitest'
import { coloniesOf, isColony } from './faction-rules'
import { countColonyWork, laneDominance } from './meters'
import { fixed, ONE, percent } from './fixed'
import { newGame, type GameState } from './game'
import { advanceConstruction } from './construction'
import { factionBonus, meterCauses, meterValue, metersMonth, provinceFactionLines } from './meters'
import { cedeProvince } from './ownership'
import { setConstruction, withColonies, withMeter } from './test-rules'
import { greatRevoltDay } from './great-revolts'
import { monthsToDays } from './modifiers'
import { endRevolt } from './rebels'
import { isDormant } from './faction-rules'

const rules = withColonies()

/** North (Leon, the player) with its bond at `bond`. */
function leon(bond: number, player: string | null = 'north'): GameState {
  return withMeter(newGame(rules, 1, player), 'north', 'bond', fixed(bond))
}

/** `s` with g settled by north as a colony. */
function settled(s: GameState): GameState {
  return {
    ...s,
    provinces: { ...s.provinces, g: { ...s.provinces.g!, owner: 'north', colony: true } },
  }
}

test('a colony is a province of a covered region, or one its owner settled', () => {
  const s = leon(60)
  expect(coloniesOf(s, rules, 'north')).toEqual(['d'])
  expect(isColony(s, rules, 'd')).toBe(true)
  expect(isColony(s, rules, 'a')).toBe(false)
  expect(isColony(s, rules, 'g')).toBe(false)
  const more = settled(s)
  expect(isColony(more, rules, 'g')).toBe(true)
  expect(coloniesOf(more, rules, 'north')).toEqual(['d', 'g'])
})

test("a covered region's province is no colony of a country with no covering meter", () => {
  const s = cedeProvince(leon(60), rules, 'd', 'south')
  expect(isColony(s, rules, 'd')).toBe(false)
  expect(coloniesOf(s, rules, 'south')).toEqual([])
})

test('a settled colony that changes hands is ordinary land, even back with its settler', () => {
  const lost = cedeProvince(settled(leon(60)), rules, 'g', 'south')
  expect(lost.provinces.g!.colony).toBeUndefined()
  const back = cedeProvince(cedeProvince(lost, rules, 'g', 'north'), rules, 'd', 'south')
  expect(isColony(back, rules, 'g')).toBe(false)
  const regained = cedeProvince(back, rules, 'd', 'north')
  expect(isColony(regained, rules, 'd')).toBe(true)
})

test("the bond's bands reach only the colonies", () => {
  const s = leon(100)
  expect(provinceFactionLines(s, rules, 'd', 'production')).toEqual([
    { meter: 'bond', amount: percent(25) },
  ])
  expect(provinceFactionLines(s, rules, 'd', 'luxuries')).toEqual([
    { meter: 'bond', amount: percent(25) },
  ])
  expect(provinceFactionLines(s, rules, 'a', 'production')).toEqual([])
  expect(factionBonus(s, rules, 'north', 'production')).toBe(0)
})

test('the bond slides from +10% at 50 to +25% at 100, and gives nothing from 20 to 49', () => {
  const at = (bond: number) => provinceFactionLines(leon(bond), rules, 'd', 'production')
  expect(at(50)).toEqual([{ meter: 'bond', amount: percent(10) }])
  expect(at(75)).toEqual([{ meter: 'bond', amount: percent(17.5) }])
  expect(at(100)).toEqual([{ meter: 'bond', amount: percent(25) }])
  expect(at(49)).toEqual([])
  expect(at(20)).toEqual([])
})

test("an AI's bond reaches its colonies as the player's does", () => {
  expect(provinceFactionLines(leon(100, 'south'), rules, 'd', 'production')).toEqual([
    { meter: 'bond', amount: percent(25) },
  ])
})

// The bond's inputs: buildings finished in a colony, colonies settled, and the colonial lanes.

const inputs = withColonies((r) => {
  r.factions.meters.leon![0]!.inputs = [
    { kind: 'colonyBuildings', amount: fixed(2) },
    { kind: 'coloniesSettled', amount: fixed(3) },
    { kind: 'colonialLink', below: fixed(50), amount: fixed(-1) },
  ]
  r.start.colonialLanes = ['south_sea', 'north_sea']
})

/** North (Leon, the player) at bond 60 with its dominance on the lanes at 50 each: the link holds. */
function linked(): GameState {
  const s = newGame(inputs, 1, 'north')
  const lanes = { south_sea: fixed(50), north_sea: fixed(50) }
  return { ...s, navy: { ...s.navy, dominance: { north: lanes } } }
}

/** `s` with a building and an infrastructure level about to finish in `province`. */
function finishing(s: GameState, province: string): GameState {
  const almost = ONE - 1
  return advanceConstruction(
    setConstruction(
      advanceConstruction(
        setConstruction(s, province, { kind: 'building', building: 'farm', progress: almost }),
        inputs,
      ),
      province,
      { kind: 'infrastructure', progress: almost },
    ),
    inputs,
  )
}

test('each building or level finished in a colony raises the bond 2 on the 1st, then the tally clears', () => {
  const s = finishing(linked(), 'd')
  expect(s.factions.north!.tally).toEqual({ built: 2, settled: 0 })
  expect(meterCauses(s, inputs, 'north', 'bond')).toEqual([
    { cause: 'drift', amount: fixed(-0.5) },
    { cause: 'colonyBuildings', amount: fixed(4) },
  ])
  const month = metersMonth(s, inputs)
  expect(meterValue(month, inputs, 'north', 'bond')).toBe(fixed(63.5))
  expect(month.factions.north!.tally).toEqual({ built: 0, settled: 0 })
})

test("a building finished on the mainland counts nothing; one in an AI Leon's colony counts", () => {
  expect(finishing(linked(), 'a').factions.north!.tally ?? { built: 0 }).toMatchObject({ built: 0 })
  const ai = finishing(newGame(inputs, 1, 'south'), 'd')
  expect(ai.factions.north!.tally).toMatchObject({ built: 2 })
})

test('each colony settled raises the bond 3', () => {
  const s = countColonyWork(linked(), inputs, 'north', 'settled')
  expect(meterCauses(s, inputs, 'north', 'bond')).toContainEqual({
    cause: 'coloniesSettled',
    amount: fixed(3),
  })
})

test('the link costs 1 a month while the lanes average below 50%', () => {
  const at = (south: number, north: number) => {
    const s = linked()
    return {
      ...s,
      navy: {
        ...s.navy,
        dominance: { north: { south_sea: fixed(south), north_sea: fixed(north) } },
      },
    }
  }
  expect(laneDominance(at(100, 0), inputs, 'north')).toBe(fixed(50))
  expect(meterCauses(at(100, 0), inputs, 'north', 'bond')).toEqual([
    { cause: 'drift', amount: fixed(-0.5) },
  ])
  expect(meterCauses(at(60, 30), inputs, 'north', 'bond')).toContainEqual({
    cause: 'colonialLink',
    amount: fixed(-1),
  })
  // With no lanes listed, the link costs nothing.
  const none = { ...inputs, start: { ...inputs.start, colonialLanes: [] } }
  expect(laneDominance(at(0, 0), none, 'north')).toBe(0)
  expect(meterCauses(at(0, 0), none, 'north', 'bond')).toEqual([
    { cause: 'drift', amount: fixed(-0.5) },
  ])
})

// At bond 0 the colonies rise together and, unbeaten, break away to the dormant free_colonies.

/** North (Leon, the player) with its bond at 0 on a 1st: the colonies rise. */
function risen(from: GameState = leon(0)): GameState {
  return metersMonth(withMeter(from, 'north', 'bond', 0), rules)
}

test('at bond 0 the colonies rise together and break away after 6 months', () => {
  const s = risen(settled(leon(0)))
  expect(s.greatRevolts.map((r) => [r.cause, r.provinces])).toEqual([
    ['colonies_rising', ['d', 'g']],
  ])
  expect(s.provinces.a!.revolt).toBe(false)
  const gone = greatRevoltDay(
    { ...s, day: s.greatRevolts[0]!.since + monthsToDays(rules, 6) },
    rules,
  )
  expect(gone.provinces.d!.owner).toBe('free_colonies')
  expect(gone.provinces.g!.owner).toBe('free_colonies')
  expect(isDormant(gone, rules, 'free_colonies')).toBe(false)
  expect(meterValue(gone, rules, 'north', 'bond')).toBe(fixed(30))
})

test('a second 1st at 0 raises nothing more', () => {
  const again = risen(risen())
  expect(again.greatRevolts).toHaveLength(1)
})

test('with no colonies the bond at 0 raises nothing', () => {
  const none = cedeProvince(leon(0), rules, 'd', 'south')
  expect(risen(none).greatRevolts).toEqual([])
})

test('beaten, the revolt ends and the bond is 30', () => {
  const s = greatRevoltDay(endRevolt(risen(), rules, 'd'), rules)
  expect(s.greatRevolts).toEqual([])
  expect(s.provinces.d!.owner).toBe('north')
  expect(meterValue(s, rules, 'north', 'bond')).toBe(fixed(30))
})

test("the colonial link reads the meter country's dominance", () => {
  const s = linked()
  const south = { ...s, navy: { ...s.navy, dominance: { south: { south_sea: fixed(80) } } } }
  expect(laneDominance(south, inputs, 'south')).toBe(fixed(40))
  expect(laneDominance(south, inputs, 'north')).toBe(0)
})
