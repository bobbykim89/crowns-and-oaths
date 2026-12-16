import { expect, test } from 'vitest'
import { fixed } from './fixed'
import { advanceDay, newGame, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { addArmy, addBattle, onlyArmies, testRules, withProvince, withWar } from './test-rules'
import { warDay } from './war'
import { isStalemate, provinceValue, warPoints } from './war-points'

const rules = testRules()
/** North at war with south, no armies: north holds a (capital), b and e; south holds c (capital). */
const atWar = (): GameState =>
  withWar(onlyArmies(newGame(rules, 1, 'north'), []), ['north'], ['south'])
const withBattles = (s: GameState, battles: number): GameState => ({
  ...s,
  war: { ...s.war, wars: [{ ...s.war.wars[0]!, battles: fixed(battles) }] },
})

test("a province's value is its weight over its side's total: capital 4, city 2, else 1", () => {
  // b at infrastructure 3 is a city: north's total is 4 + 2 + 1 = 7.
  const s = withProvince(atWar(), 'b', { infrastructure: 3 })
  expect(provinceValue(s, rules, s.war.wars[0]!, 'a')).toBe(Math.round((100_000_000 * 4) / 7))
  expect(provinceValue(s, rules, s.war.wars[0]!, 'b')).toBe(Math.round((100_000_000 * 2) / 7))
  expect(provinceValue(s, rules, s.war.wars[0]!, 'e')).toBe(Math.round((100_000_000 * 1) / 7))
  expect(provinceValue(s, rules, s.war.wars[0]!, 'c')).toBe(fixed(100))
  // Unowned land, and land of neither side, is worth nothing.
  expect(provinceValue(s, rules, s.war.wars[0]!, 'd')).toBe(0)
})

test('occupying every enemy province is 100 war points', () => {
  const s = withProvince(atWar(), 'c', { occupier: 'north' })
  expect(warPoints(s, rules, s.war.wars[0]!)).toEqual({
    occupied: fixed(100),
    battles: 0,
    total: fixed(100),
  })
  // Theirs held by the enemy count against: south holding b.
  const lost = withProvince(atWar(), 'b', { occupier: 'south' })
  expect(warPoints(lost, rules, lost.war.wars[0]!).occupied).toBe(
    -provinceValue(lost, rules, lost.war.wars[0]!, 'b'),
  )
})

test('a battle won is +1, an annihilation +3, a defeat the same against', () => {
  /** North's 10 levies against south's one in d, the battle fought `day` days; `weak` loses. */
  const battle = (day: number, weak: 'north' | 'south'): GameState => {
    let s = addArmy(
      atWar(),
      rules,
      'army-1',
      'north',
      'd',
      weak === 'north' ? ['levy'] : Array(10).fill('levy'),
    )
    s = addArmy(
      s,
      rules,
      'army-2',
      'south',
      'd',
      weak === 'south' ? ['levy'] : Array(10).fill('levy'),
    )
    s = addBattle(s, ['army-1'], ['army-2'], { day })
    const weakId = weak === 'north' ? 'army-1' : 'army-2'
    return {
      ...s,
      military: {
        ...s.military,
        armies: { ...s.military.armies, [weakId]: { ...s.military.armies[weakId]!, morale: 1 } },
      },
    }
  }
  const after = (s: GameState) => {
    const next = advanceDay(s, rules)
    return warPoints(next, rules, next.war.wars[0]!).battles
  }
  expect(after(battle(5, 'south'))).toBe(fixed(1))
  expect(after(battle(0, 'south'))).toBe(fixed(3))
  expect(after(battle(5, 'north'))).toBe(-fixed(1))
  expect(after(battle(0, 'north'))).toBe(-fixed(3))
})

test('war points stay within −100..100', () => {
  const s = withProvince(atWar(), 'c', { occupier: 'north' })
  const fought = withBattles(s, 30)
  expect(warPoints(fought, rules, fought.war.wars[0]!)).toEqual({
    occupied: fixed(100),
    battles: fixed(30),
    total: fixed(100),
  })
  const lost = withBattles(atWar(), -150)
  expect(warPoints(lost, rules, lost.war.wars[0]!).total).toBe(-fixed(100))
})

test('a stalemate needs 5 years without a move of more than 10 points', () => {
  const s = atWar()
  const years = monthsToDays(rules, 5 * 12)
  expect(isStalemate(s, rules, s.war.wars[0]!)).toBe(false)
  // 5 years on with nothing changed.
  const calm = warDay({ ...s, day: s.day + years }, rules)
  expect(isStalemate(calm, rules, calm.war.wars[0]!)).toBe(true)
  // A move of exactly 10 keeps the clock; more resets it.
  const ten = warDay({ ...withBattles(s, 10), day: s.day + years }, rules)
  expect(isStalemate(ten, rules, ten.war.wars[0]!)).toBe(true)
  const moved = warDay({ ...withBattles(s, 11), day: s.day + years }, rules)
  expect(moved.war.wars[0]!.calm).toEqual({ points: fixed(11), since: s.day + years })
  expect(isStalemate(moved, rules, moved.war.wars[0]!)).toBe(false)
})
