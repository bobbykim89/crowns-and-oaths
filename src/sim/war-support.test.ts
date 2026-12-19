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
  withRules,
  withWar,
} from './test-rules'
import { applyCommand } from './commands'
import { peaceAnswer, peacePoints } from './peace'
import { owedPeace, recordWarBattle, supportChangeOf, supportMonth } from './war-support'
import { separatePeace } from './peace'
import { stabilityTarget } from './stability'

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
const NONE = { time: 0, casualties: 0, occupation: 0, battles: 0 }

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

test('losses past all its manpower cost 100 at most, however many soldiers fell', () => {
  // The 15a soak: a country with no manpower lost thousands of men, 257,001% of its 1 person.
  let s = editCountry(atWar(), 'north', { manpower: 0 })
  const record = s.records.north!
  s = {
    ...s,
    records: {
      ...s.records,
      north: {
        ...record,
        soldiers: { ...record.soldiers, lostInBattle: record.soldiers.lostInBattle + fixed(2570) },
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

test('at peace support stays at 100 and changes by nothing', () => {
  const peace = onlyArmies(newGame(rules, 1, 'north'), [])
  expect(supportChangeOf(peace, rules, 'north')).toEqual(NONE)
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
  // At 0 it capitulates, and with the war over it is back at 100, all 100 of it lost now fatigue.
  expect(after).toMatchObject({ value: fixed(100), fatigue: fixed(100) })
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

/** South holds c (its capital) and d; north (the player when `player`) occupies d. */
const landRules = withRules((x) => {
  x.start.owners.d = 'south'
})
function landWar(player: string | null): GameState {
  const s = withWar(onlyArmies(newGame(landRules, 1, player), []), ['north'], ['south'])
  return withProvince(s, 'd', { occupier: 'north' })
}

test('an AI leader at 0 capitulates: the other AI leader takes its demand and the war ends', () => {
  const s = supportMonth(withSupport(landWar(null), 'south', 0.5), landRules)
  expect(s.war.wars).toEqual([])
  // d costs twice its 50 points: 99 of the 100 a capitulation grants.
  expect(s.provinces.d!.owner).toBe('north')
})

test('a player leader whose enemy capitulates owes terms, which are accepted up to 100', () => {
  const s = supportMonth(withSupport(landWar('north'), 'south', 0), landRules)
  const war = s.war.wars[0]!
  expect(war.capitulated).toBe('defenders')
  expect(owedPeace(s)?.id).toBe(war.id)
  expect(peacePoints(s, landRules, war, 'attackers')).toBe(fixed(100))
  const white = { war: war.id, provinces: [], terms: [] }
  expect(peaceAnswer(s, landRules, 'north', white).accepts).toBe(true)
  // d costs 99 of the 100: accepted (their spent support alone adds +25).
  expect(peaceAnswer(s, landRules, 'north', { ...white, provinces: ['d'] }).accepts).toBe(true)
  // Making it ends the war, and the player hears of a capitulation.
  const done = applyCommand(s, landRules, 'north', {
    type: 'offerPeace',
    ...white,
    provinces: ['d'],
  })
  if (!done.ok) throw new Error(done.refusal.reason)
  expect(owedPeace(done.state)).toBeNull()
  expect(done.state.countries.north!.pending.at(-1)).toMatchObject({
    notice: 'peace',
    capitulated: 'them',
    with: 'south',
  })
})

test("a player leader at 0 signs the winner's demand and hears it as a capitulation", () => {
  const s = supportMonth(withSupport(landWar('south'), 'south', 0), landRules)
  expect(s.war.wars).toEqual([])
  expect(s.provinces.d!.owner).toBe('north')
  expect(s.countries.south!.pending.at(-1)).toMatchObject({
    notice: 'peace',
    capitulated: 'us',
    lost: true,
    with: 'north',
    provinces: ['d'],
  })
})

test('an ally at 0 leaves by a separate white peace; the war goes on', () => {
  const r = withEast()
  let s = withWar(onlyArmies(newGame(r, 1, 'north'), []), ['north', 'east'], ['south'])
  s = supportMonth(withSupport(s, 'east', 0), r)
  expect(s.war.wars[0]!.sides).toEqual({ attackers: ['north'], defenders: ['south'] })
})

test('both leaders at 0 end the war in one white peace', () => {
  let s = withSupport(withSupport(landWar(null), 'south', 0), 'north', 0)
  const drawn = (x: GameState, c: string) => x.records[c]!.wars.drawn
  const before = [drawn(s, 'north'), drawn(s, 'south')]
  s = supportMonth(s, landRules)
  expect(s.war.wars).toEqual([])
  expect(s.provinces.d!.owner).toBe('south')
  expect([drawn(s, 'north'), drawn(s, 'south')]).toEqual([before[0]! + 1, before[1]! + 1])
})

test('a country leading one war and following in another capitulates in the first and leaves the second', () => {
  const r = withEast()
  // South leads the first war against north; in the second it fights beside north against east.
  let s = withWar(onlyArmies(newGame(r, 1, null), []), ['south'], ['north'])
  s = withWar(s, ['north', 'south'], ['east'])
  s = supportMonth(withSupport(s, 'south', 0), r)
  expect(s.war.wars.map((w) => w.id)).toEqual(['war-2'])
  expect(s.war.wars[0]!.sides).toEqual({ attackers: ['north'], defenders: ['east'] })
})

/** `id`'s War fatigue modifiers, by kind. */
const fatigueOf = (s: GameState, id: string) =>
  Object.fromEntries(
    s.countries[id]!.modifiers.filter((m) => m.source === 'warFatigue').map((m) => [
      m.kind,
      m.amount,
    ]),
  )
const withFatigue = (s: GameState, id: string, value: number) =>
  editCountry(s, id, { support: { ...support(s, id), fatigue: fixed(value) } })

test("when its last war ends, a country's support is back at 100 and what it lost is war fatigue", () => {
  // South capitulates at 0; north, the winner holding d (+25 or more), lost half of 0.5 to time.
  const s = supportMonth(withSupport(landWar(null), 'south', 0.5), landRules)
  expect(s.war.wars).toEqual([])
  expect(support(s, 'south')).toMatchObject({ value: fixed(100), fatigue: fixed(100) })
  expect(support(s, 'north')).toMatchObject({ value: fixed(100), fatigue: fixed(0.25) })
  // −0.2 stability target and −0.2% tax per point of fatigue.
  expect(fatigueOf(s, 'south')).toEqual({ stabilityTarget: fixed(-20), tax: fixed(-0.2) })
  expect(fatigueOf(s, 'north')).toEqual({ stabilityTarget: fixed(-0.05), tax: fixed(-0.0005) })
})

test('war fatigue lowers the stability target as a modifier', () => {
  const s = supportMonth(withSupport(landWar(null), 'south', 0.5), landRules)
  const { causes } = stabilityTarget(s, landRules, 'south', null)
  expect(causes.modifiers).toBe(fixed(-20))
})

test('a separate peace resets a country with no war left, and leaves one still at war as it was', () => {
  const r = withEast()
  let s = withWar(onlyArmies(newGame(r, 1, null), []), ['north', 'east'], ['south'])
  s = withSupport(s, 'east', 60)
  const left = separatePeace(s, r, 'east', s.war.wars[0]!.id)
  expect(support(left, 'east')).toMatchObject({ value: fixed(100), fatigue: fixed(40) })
  // In a second war, it keeps its support and has no fatigue yet.
  const twice = withWar(s, ['east'], ['north'])
  const still = separatePeace(twice, r, 'east', twice.war.wars[0]!.id)
  expect(support(still, 'east')).toMatchObject({ value: fixed(60), fatigue: 0 })
})

test('war fatigue adds up, at most 100', () => {
  const s = withFatigue(withSupport(landWar(null), 'south', 0.5), 'south', 70)
  // The 1st fades 70 to 65 before the capitulation adds 100.
  expect(support(supportMonth(s, landRules), 'south').fatigue).toBe(fixed(100))
})

test('war fatigue fades 5 a month, at peace or at war, and its modifiers follow', () => {
  const peace = withFatigue(onlyArmies(newGame(rules, 1, 'north'), []), 'north', 40)
  const next = supportMonth(peace, rules)
  expect(support(next, 'north').fatigue).toBe(fixed(35))
  expect(fatigueOf(next, 'north')).toEqual({ stabilityTarget: fixed(-7), tax: fixed(-0.07) })
  expect(support(supportMonth(withFatigue(atWar(), 'north', 40), rules), 'north').fatigue).toBe(
    fixed(35),
  )
  // The last 5 fade away, and the modifiers with them.
  const gone = supportMonth(withFatigue(peace, 'north', 5), rules)
  expect(support(gone, 'north').fatigue).toBe(0)
  expect(fatigueOf(gone, 'north')).toEqual({})
})

test('a country beaten to 0 and declared on again before the next 1st does not capitulate on it', () => {
  // South capitulates, then north declares again at once: on the next 1st south is at 99.5, not 0.
  let s = supportMonth(withSupport(landWar(null), 'south', 0.5), landRules)
  s = withWar(s, ['north'], ['south'])
  s = supportMonth(s, landRules)
  expect(s.war.wars).toHaveLength(1)
  expect(support(s, 'south').value).toBe(fixed(99.5))
})
