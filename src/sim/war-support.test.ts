import { expect, test } from 'vitest'
import { fixed } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { REBELS } from './military'
import {
  addArmy,
  addBattle,
  onlyArmies,
  testRules,
  withEast,
  withProvince,
  withWar,
} from './test-rules'
import { recordWarBattle, supportChangeOf, supportMonth } from './war-support'

const rules = testRules()
/**
 * North at war with south, no armies. North's weight is 10: a (its capital) 7, b 1.5, e 1.5, none built up.
 */
function atWar(r: GameRules = rules): GameState {
  let s = withWar(onlyArmies(newGame(r, 1, 'north'), []), ['north'], ['south'])
  s = withProvince(s, 'a', { population: 350_000, infrastructure: 0, buildings: [] })
  s = withProvince(s, 'b', { population: 150_000, infrastructure: 0, buildings: [] })
  return withProvince(s, 'e', { population: 150_000, infrastructure: 0, buildings: [] })
}
const withBattles = (s: GameState, points: number): GameState => ({
  ...s,
  war: { ...s.war, wars: [{ ...s.war.wars[0]!, battles: fixed(points) }, ...s.war.wars.slice(1)] },
})
const editCountry = (s: GameState, id: string, edit: Partial<GameState['countries'][string]>) => ({
  ...s,
  countries: { ...s.countries, [id]: { ...s.countries[id]!, ...edit } },
})
const support = (s: GameState, id: string) => s.countries[id]!.support
const withSupport = (s: GameState, id: string, value: number) =>
  editCountry(s, id, { support: { ...support(s, id), value: fixed(value) } })
const NONE = { time: 0, casualties: 0, occupation: 0, battles: 0, peace: 0 }

test('every country starts at 100', () => {
  const s = newGame(rules, 1, 'north')
  for (const id of rules.countries) expect(support(s, id).value).toBe(fixed(100))
})

test('a month at war costs 0.5', () => {
  expect(supportChangeOf(atWar(), rules, 'north')).toEqual({ ...NONE, time: fixed(-0.5) })
})

test('casualties cost 1 per 1% of maximum manpower lost since the last 1st', () => {
  let s = editCountry(atWar(), 'north', { manpower: 10_000 })
  const record = s.records.north!
  s = {
    ...s,
    records: {
      ...s.records,
      north: {
        ...record,
        soldiers: {
          ...record.soldiers,
          lostInBattle: record.soldiers.lostInBattle + fixed(150),
          lostOutside: record.soldiers.lostOutside + fixed(50),
        },
      },
    },
  }
  expect(supportChangeOf(s, rules, 'north').casualties).toBe(fixed(-2))
})

test('a country with no manpower that lost soldiers counts against 1 person, without dividing by zero', () => {
  let s = editCountry(atWar(), 'north', { manpower: 0 })
  const record = s.records.north!
  s = {
    ...s,
    records: {
      ...s.records,
      north: {
        ...record,
        soldiers: { ...record.soldiers, lostInBattle: record.soldiers.lostInBattle + fixed(1) },
      },
    },
  }
  expect(supportChangeOf(s, rules, 'north').casualties).toBe(fixed(-100))
})

test('occupation costs 0.1 per 1%, and 0.2 per 1% above 50%', () => {
  const thirty = withProvince(withProvince(atWar(), 'b', { occupier: 'south' }), 'e', {
    occupier: 'south',
  })
  expect(supportChangeOf(thirty, rules, 'north').occupation).toBe(fixed(-3))
  const seventy = withProvince(atWar(), 'a', { occupier: 'south' })
  expect(supportChangeOf(seventy, rules, 'north').occupation).toBe(fixed(-9))
})

test('every loss is halved while the side holds +25 points or more in every war', () => {
  // South holds 30% of north (−30); battles bring north to +30.
  const held = withProvince(withProvince(atWar(), 'b', { occupier: 'south' }), 'e', {
    occupier: 'south',
  })
  const winning = withBattles(held, 60)
  expect(supportChangeOf(winning, rules, 'north')).toEqual({
    ...NONE,
    time: fixed(-0.25),
    occupation: fixed(-1.5),
  })
  // A second war where north stands at +10: not winning every war, so nothing is halved.
  const r = withEast()
  let two = withProvince(withProvince(atWar(r), 'b', { occupier: 'south' }), 'e', {
    occupier: 'south',
  })
  two = withBattles(withWar(two, ['north'], ['east']), 60)
  two = {
    ...two,
    war: {
      ...two.war,
      wars: [two.war.wars[0]!, { ...two.war.wars[1]!, battles: fixed(10) }],
    },
  }
  expect(supportChangeOf(two, r, 'north')).toMatchObject({
    time: fixed(-0.5),
    occupation: fixed(-3),
  })
})

test('a war battle won is +1 and lost −1', () => {
  let s = recordWarBattle(atWar(), ['north'], ['south'])
  s = recordWarBattle(s, ['north', 'north'], ['south'])
  expect(support(s, 'north')).toMatchObject({ won: 2, lost: 0 })
  expect(supportChangeOf(s, rules, 'north').battles).toBe(fixed(2))
  expect(supportChangeOf(s, rules, 'south').battles).toBe(fixed(-2))
})

/** North's 10 levies against one army of `enemy` in d, the battle on its 5th day; the enemy breaks. */
function battle(enemy: string): GameState {
  let s = addArmy(atWar(), rules, 'army-1', 'north', 'd', Array<string>(10).fill('levy'))
  s = addArmy(s, rules, 'army-2', enemy, 'd', ['levy'])
  s = addBattle(s, ['army-1'], ['army-2'], { day: 5 })
  const weak = s.military.armies['army-2']!
  return {
    ...s,
    military: { ...s.military, armies: { ...s.military.armies, 'army-2': { ...weak, morale: 1 } } },
  }
}

test('a land battle in a war counts for support; one against rebels counts nothing', () => {
  const won = advanceDay(battle('south'), rules)
  expect(support(won, 'north')).toMatchObject({ won: 1, lost: 0 })
  expect(support(won, 'south')).toMatchObject({ won: 0, lost: 1 })
  const rebels = advanceDay(battle(REBELS), rules)
  // The battle was fought and won (the rebels are gone), but not in a war.
  expect(rebels.military.armies['army-2']).toBeUndefined()
  expect(support(rebels, 'north')).toMatchObject({ won: 0, lost: 0 })
})

test('at peace a country gains 5 a month, up to 100', () => {
  const peace = withSupport(onlyArmies(newGame(rules, 1, 'north'), []), 'north', 97)
  expect(supportChangeOf(peace, rules, 'north')).toEqual({ ...NONE, peace: fixed(3) })
  const low = withSupport(peace, 'north', 50)
  expect(supportChangeOf(low, rules, 'north')).toEqual({ ...NONE, peace: fixed(5) })
  expect(support(supportMonth(peace, rules), 'north').value).toBe(fixed(100))
})

test('supportMonth applies the change, clamps at 0, resets the counters and moves the mark', () => {
  let s = withSupport(atWar(), 'north', 1)
  s = recordWarBattle(s, ['south'], ['north'])
  s = recordWarBattle(s, ['south'], ['north'])
  const record = s.records.north!
  s = {
    ...s,
    records: {
      ...s.records,
      north: {
        ...record,
        soldiers: { ...record.soldiers, lostOutside: record.soldiers.lostOutside + fixed(7) },
      },
    },
  }
  const change = supportChangeOf(s, rules, 'north')
  const after = support(supportMonth(s, rules), 'north')
  expect(after.value).toBe(0)
  expect(after).toMatchObject({ won: 0, lost: 0, last: change })
  expect(after.lostMark).toBe(
    s.records.north!.soldiers.lostInBattle + s.records.north!.soldiers.lostOutside,
  )
})

test('the 1st runs supportMonth', () => {
  // No armies and nothing occupied: the first 1st at war costs only time.
  let s = atWar()
  for (let i = 0; i < 40 && support(s, 'north').last === null; i++) s = advanceDay(s, rules)
  expect(support(s, 'north').last).toEqual({ ...NONE, time: fixed(-0.5) })
  expect(support(s, 'north').value).toBe(fixed(99.5))
})
