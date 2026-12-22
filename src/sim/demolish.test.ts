import { expect, test } from 'vitest'
import { classesOf, demolition, type Staff } from './classes'
import { applyCommand, commandRefusal, type Command } from './commands'
import { newGame, type GameState } from './game'
import { NO_TARGETS } from './decisions'
import { setConstruction, setRevolt, withJobs, withStaffed } from './test-rules'

// The test map: north (the player) holds a, its capital, and b; south holds c.

const middleRules = withJobs({
  workshop: { middle: 1000 },
  artisan_guild: { middle: 1000 },
  tax_office: { middle: 500 },
})

/** North's capital a with a palace, a tax office, an artisan guild and a workshop, middle workers in each. */
function middleCase(): GameState {
  return withStaffed(
    newGame(middleRules, 1, 'north'),
    'a',
    ['royal_palace', 'tax_office', 'artisan_guild', 'workshop'],
    [{}, { middle: 200 }, { middle: 900 }, { middle: 1000 }],
  )
}

const staff = (s: GameState, key: string) => s.provinces[key]!.staff
const none: Staff = { lowWage: 0, middle: 0, elites: 0, slaves: 0 }

test('its workers fill open jobs of their kind in the province, oldest first, and the rest become serfs', () => {
  const { here, moved, idle } = demolition(middleCase(), middleRules, 'a', 3)
  expect(here.buildings).toEqual(['royal_palace', 'tax_office', 'artisan_guild'])
  expect(here.staff[1]!.middle).toBe(500)
  expect(here.staff[2]!.middle).toBe(1000)
  expect(moved).toEqual({ ...none, middle: 400 })
  expect(idle).toEqual({ ...none, middle: 600 })
})

test('slaves take open low-wage jobs first and stay slaves', () => {
  const rules = withJobs({ farm: { lowWage: 1000 }, mine: { lowWage: 1000 } })
  let s = newGame(rules, 1, 'north')
  s = { ...s, provinces: { ...s.provinces, b: { ...s.provinces.b!, slaves: 300 } } }
  s = withStaffed(s, 'b', ['farm', 'mine'], [{ lowWage: 600 }, { slaves: 300, lowWage: 400 }])
  const { here, moved, idle } = demolition(s, rules, 'b', 1)
  expect(here.staff).toEqual([{ ...none, lowWage: 700, slaves: 300 }])
  expect(moved).toEqual({ ...none, slaves: 300, lowWage: 100 })
  expect(idle).toEqual({ ...none, lowWage: 300 })
  expect(here.slaves).toBe(300)
})

test('a building that does not work where it stands takes nobody in', () => {
  const rules = withJobs({ royal_palace: { elites: 1000 }, tax_office: { elites: 500 } })
  // b is not north's capital: a palace there doesn't work.
  const s = withStaffed(
    newGame(rules, 1, 'north'),
    'b',
    ['royal_palace', 'tax_office'],
    [{}, { elites: 500 }],
  )
  const { here, idle } = demolition(s, rules, 'b', 1)
  expect(here.staff).toEqual([none])
  expect(idle).toEqual({ ...none, elites: 500 })
})

test('twin buildings: demolishing the second leaves the first and its staff', () => {
  const rules = withJobs({ farm: { lowWage: 1000 } })
  const s = withStaffed(
    newGame(rules, 1, 'north'),
    'b',
    ['farm', 'farm'],
    [{ lowWage: 100 }, { lowWage: 700 }],
  )
  const { here, idle } = demolition(s, rules, 'b', 1)
  expect(here.buildings).toEqual(['farm'])
  expect(here.staff).toEqual([{ ...none, lowWage: 800 }])
  expect(idle).toEqual(none)
})

test('people add up', () => {
  const s = middleCase()
  const before = s.provinces.a!
  const { here, idle } = demolition(s, middleRules, 'a', 3)
  expect(here.population).toBe(before.population)
  expect(here.slaves).toBe(before.slaves)
  expect(classesOf(middleRules, here).serfs - classesOf(middleRules, before).serfs).toBe(
    idle.lowWage + idle.middle + idle.elites,
  )
})

const demolish = (province: string, index: number, building: string): Command => ({
  type: 'demolish',
  province,
  index,
  building,
})

test('demolish is free, instant, and works while paused', () => {
  const s = middleCase()
  const result = applyCommand(s, middleRules, 'north', demolish('a', 1, 'tax_office'))
  if (!result.ok) throw new Error(result.refusal.reason)
  expect(result.state.provinces.a!.buildings).toEqual(['royal_palace', 'artisan_guild', 'workshop'])
  expect(result.state.countries.north!.stock).toEqual(s.countries.north!.stock)
  expect(result.state.day).toBe(s.day)
})

test('demolish is refused', () => {
  const s = middleCase()
  const reason = (state: GameState, command: Command) =>
    commandRefusal(state, middleRules, 'north', command)?.reason
  expect(reason(s, demolish('c', 0, 'royal_palace'))).toBe('ui.build.notYours')
  expect(reason(setRevolt(s, 'a'), demolish('a', 1, 'tax_office'))).toBe('ui.build.inRevolt')
  const occupied = {
    ...s,
    provinces: { ...s.provinces, a: { ...s.provinces.a!, occupier: 'south' } },
  }
  expect(reason(occupied, demolish('a', 1, 'tax_office'))).toBe('ui.build.occupied')
  expect(reason(s, demolish('a', 9, 'tax_office'))).toBe('ui.demolish.gone')
  expect(reason(s, demolish('a', 1, 'farm'))).toBe('ui.demolish.gone')
})

test('a construction under way is untouched', () => {
  const building = { kind: 'building' as const, building: 'farm', progress: 0 }
  const s = setConstruction(middleCase(), 'a', building)
  const result = applyCommand(s, middleRules, 'north', demolish('a', 1, 'tax_office'))
  if (!result.ok) throw new Error(result.refusal.reason)
  expect(result.state.provinces.a!.construction).toEqual(building)
  expect(staff(result.state, 'a')).toHaveLength(3)
})

test('a building a waiting event names cannot be demolished until it is answered', () => {
  const s = middleCase()
  const waiting = {
    kind: 'event' as const,
    instance: 'event-1',
    event: 'earthquake',
    day: s.day,
    targets: { ...NO_TARGETS, province: 'a', building: 'tax_office' },
  }
  const asked: GameState = {
    ...s,
    countries: {
      ...s.countries,
      north: { ...s.countries.north!, pending: [...s.countries.north!.pending, waiting] },
    },
  }
  const reason = (command: Command) => commandRefusal(asked, middleRules, 'north', command)?.reason
  expect(reason(demolish('a', 1, 'tax_office'))).toBe('ui.demolish.eventWaiting')
  // Its other buildings stay free to demolish.
  expect(reason(demolish('a', 3, 'workshop'))).toBeUndefined()
})
