import { expect, test } from 'vitest'
import { newGame, type GameState } from './game'
import { foundDynasty, crown } from './succession'
import { cedeProvince } from './ownership'
import { REBELS } from './military'
import { breakawayDay, rebelsDay } from './rebels'
import { makePeace, separatePeace } from './peace'
import { declareWar, joinWar } from './war-sides'
import { monthsToDays } from './modifiers'
import { setRevolt, testRules, withColonies, withEast, withProvince, withWar } from './test-rules'
import type { GameRules } from './game'

const rules = testRules()
const rebelsIn = (s: GameState, province: string) =>
  Object.values(s.military.armies).filter((a) => a.country === REBELS && a.province === province)
const start = (r: GameRules = rules) => newGame(r, 1, 'north')

test("a new game records each country's start", () => {
  const s = start()
  const north = s.records.north!
  const owned = Object.values(s.provinces).filter((p) => p.owner === 'north')
  expect(north.start).toEqual({
    provinces: owned.length,
    population: owned.reduce((sum, p) => sum + p.population, 0),
    income: null,
  })
  expect(north.provinces.most).toBe(owned.length)
  expect(north.rulers).toBe(1)
  // South's realm has no ruler.
  expect(s.records.south!.rulers).toBe(0)
})

test('a ruler crowned is counted, and the reign that ended is the longest so far', () => {
  const s = start()
  const later = { ...s, day: s.day + 400 }
  const old = later.countries.north!.dynasty!.ruler
  const crowned = crown(later, rules, 'north', 'died')
  const north = crowned.records.north!
  expect(north.rulers).toBe(2)
  expect(north.reignStart).toBe(later.day)
  expect(north.longestReign).toEqual({ given: old.given, regnal: old.regnal, days: 400 })
  // A shorter reign doesn't replace it.
  const again = crown({ ...crowned, day: crowned.day + 100 }, rules, 'north', 'died')
  expect(again.records.north!.rulers).toBe(3)
  expect(again.records.north!.longestReign!.days).toBe(400)
})

test('a country that founds a dynasty counts its founder', () => {
  const r = withEast()
  const s = start(r)
  // East without a family, as a dormant country waking in a great revolt has.
  const without: GameState = {
    ...s,
    countries: { ...s.countries, east: { ...s.countries.east!, dynasty: null } },
    records: { ...s.records, east: { ...s.records.east!, rulers: 0 } },
  }
  const founded = foundDynasty(without, r, 'east')
  expect(founded.records.east!.rulers).toBe(1)
})

test('a cede counts for both sides, and raises the most held', () => {
  const s = start()
  const before = s.records.north!.provinces.most
  const after = cedeProvince({ ...s, day: s.day + 5 }, rules, 'c', 'north')
  expect(after.records.north!.provinces).toEqual({
    gained: 1,
    lost: 0,
    most: before + 1,
    mostDay: s.day + 5,
  })
  expect(after.records.south!.provinces.lost).toBe(1)
})

/** Rebels in `province`, in revolt, who rose six months ago. */
function risen(s: GameState, r: GameRules, province: string): GameState {
  const raised = rebelsDay(setRevolt(s, province), r)
  const [army] = rebelsIn(raised, province)
  const rose = raised.day - monthsToDays(r, 6)
  return {
    ...raised,
    military: {
      ...raised.military,
      armies: { ...raised.military.armies, [army!.id]: { ...army!, rose } },
    },
  }
}

test('a colony lost to rebels broke away; one ceded at a peace did not', () => {
  const r = withColonies()
  const colony = withProvince(start(r), 'b', { colony: true })
  const broke = breakawayDay(risen(colony, r, 'b'), r)
  expect(broke.provinces.b!.owner).toBeNull()
  expect(broke.records.north!.coloniesBrokeAway).toBe(1)
  const war = withWar(colony, ['south'], ['north'])
  const ceded = makePeace(war, r, 'south', {
    war: war.war.wars[0]!.id,
    provinces: ['b'],
    terms: [],
  })
  expect(ceded.provinces.b!.owner).toBe('south')
  expect(ceded.records.north!.coloniesBrokeAway).toBe(0)
})

test('a declared war counts for every country on its sides, and one who joins later', () => {
  const r = withEast((x) => {
    x.start.owners.d = 'east'
  })
  const s = declareWar(start(r), r, 'north', 'south')
  const war = s.war.wars[0]!
  for (const c of [...war.sides.attackers, ...war.sides.defenders]) {
    expect(s.records[c]!.wars.fought).toBe(1)
  }
  expect(s.records.east!.wars.fought).toBe(0)
  const joined = joinWar(s, war, 'east', 'defenders')
  expect(joined.records.east!.wars.fought).toBe(1)
})

test('a peace with terms is won and lost; a white peace is drawn', () => {
  const s = withWar(start(), ['north'], ['south'])
  const id = s.war.wars[0]!.id
  const won = makePeace(s, rules, 'north', { war: id, provinces: ['c'], terms: [] })
  expect(won.records.north!.wars.won).toBe(1)
  expect(won.records.south!.wars.lost).toBe(1)
  const white = makePeace(s, rules, 'north', { war: id, provinces: [], terms: [] })
  expect(white.records.north!.wars.drawn).toBe(1)
  expect(white.records.south!.wars.drawn).toBe(1)
})

test('a separate peace is lost for the leaver only', () => {
  const r = withEast((x) => {
    x.start.owners.d = 'east'
  })
  const s = withWar(start(r), ['north', 'east'], ['south'])
  const after = separatePeace(s, r, 'east', s.war.wars[0]!.id)
  expect(after.records.east!.wars.lost).toBe(1)
  expect(after.records.north!.wars).toEqual(s.records.north!.wars)
  expect(after.records.south!.wars).toEqual(s.records.south!.wars)
})
