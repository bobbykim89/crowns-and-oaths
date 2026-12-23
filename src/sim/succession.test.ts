import { expect, test } from 'vitest'
import { daysInYear } from './calendar'
import { ageOf, isRegency, type Person } from './dynasty'
import { dynastyDay } from './dynasty-day'
import { fixed, percent } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { stabilityTarget } from './stability'
import { crown, headline, leaveFamily, notify, snapshot } from './succession'
import { editDynasty, testRules, withRules } from './test-rules'

const rules = testRules()
const YEAR = daysInYear(rules.calendar)

function person(
  state: GameState,
  id: string,
  given: string,
  sex: Person['sex'],
  age: number,
): Person {
  return { id, given, sex, born: state.day - age * YEAR - 100, trait: 'reserved' }
}

const withChildren = (s: GameState, children: Person[]) =>
  editDynasty(s, 'north', (d) => ({ ...d, children }))

test('the heir is crowned with the next regnal number for the name', () => {
  const g = newGame(rules, 1)
  const s = withChildren(g, [person(g, 'north-9', 'anna', 'female', 20)])
  const d = crown(s, rules, 'north', 'died').countries.north!.dynasty!
  expect(d.ruler).toMatchObject({ id: 'north-9', given: 'anna', regnal: 3 })
  expect(d.regnal).toEqual({ anna: 3 })
  expect(d.chosenHeir).toBeNull()
  // A new name starts at 1.
  const carl = crown(newGame(rules, 1), rules, 'north', 'died').countries.north!.dynasty!
  expect(carl.ruler).toMatchObject({ given: 'carl', regnal: 1 })
  expect(carl.regnal).toEqual({ anna: 2, carl: 1 })
})

test("the new ruler's siblings and the old ruler's spouse leave the family", () => {
  const d = crown(newGame(rules, 1), rules, 'north', 'died').countries.north!.dynasty!
  expect(d.ruler.given).toBe('carl')
  expect(d.spouse).toBeNull()
  expect(d.children).toEqual([])
})

test('a ruler leaving the family crowns the heir; a child leaving lifts their lock', () => {
  const g = newGame(rules, 1)
  const crowned = leaveFamily(g, rules, 'north', 'north-0', 'left', false)
  expect(crowned.countries.north!.dynasty!.ruler.given).toBe('carl')
  const locked = editDynasty(g, 'north', (d) => ({ ...d, chosenHeir: 'north-3' }))
  const gone = leaveFamily(locked, rules, 'north', 'north-3', 'died', false).countries.north!
    .dynasty!
  expect(gone.chosenHeir).toBeNull()
  expect(gone.children.map((c) => c.given)).toEqual(['carl', 'emil'])
  // Someone not in the family: nothing changes.
  expect(leaveFamily(g, rules, 'north', 'north-77', 'died', true)).toEqual(g)
})

test('when the ruler and the heir die the same day, the next in line is crowned', () => {
  // Everyone 16 and over dies today; children under 16 don't.
  const deadly = withRules((r) => {
    r.dynasty.birth.chance = 0
    r.dynasty.death = [
      { from: 0, chance: 0 },
      { from: 16, chance: percent(100 * YEAR) },
    ]
    r.dynasty.childDeath = 0
  })
  const g = newGame(deadly, 1)
  const s = withChildren(g, [
    person(g, 'north-2', 'carl', 'male', 17),
    person(g, 'north-3', 'dora', 'female', 12),
    person(g, 'north-4', 'emil', 'male', 8),
  ])
  const d = dynastyDay(s, deadly).countries.north!.dynasty!
  expect(d.ruler.given).toBe('emil')
  expect(d.children).toEqual([])
})

test('with no heir a relative of the house takes the throne, married, and the crisis begins', () => {
  const g = newGame(rules, 1, 'north')
  const s = crown(withChildren(g, []), rules, 'north', 'died')
  const d = s.countries.north!.dynasty!
  expect(d.house).toBe('testhouse')
  expect(d.ruler.id).toBe('north-5')
  expect(ageOf(rules, d.ruler, s.day)).toBeGreaterThanOrEqual(25)
  expect(ageOf(rules, d.ruler, s.day)).toBeLessThanOrEqual(50)
  expect(rules.dynasty.cultures.test![d.ruler.sex]).toContain(d.ruler.given)
  expect(d.spouse).not.toBeNull()
  expect(d.spouse!.sex).not.toBe(d.ruler.sex)
  expect(ageOf(rules, d.spouse!, s.day)).toBeGreaterThanOrEqual(25)
  expect(ageOf(rules, d.spouse!, s.day)).toBeLessThanOrEqual(50)
  expect(d.nextId).toBe(7)
  expect(s.countries.north!.modifiers).toContainEqual({
    from: 'dynasty',
    source: 'crisis',
    kind: 'stabilityTarget',
    amount: fixed(-20),
    province: null,
    until: s.day + monthsToDays(rules, 24),
  })
  expect(s.countries.north!.pending).toEqual([
    expect.objectContaining({
      kind: 'notice',
      notice: 'crisis',
      country: 'north',
      how: 'died',
      before: expect.objectContaining({ given: 'anna', regnal: 2, role: 'ruler' }),
      ruler: expect.objectContaining({ given: d.ruler.given, role: 'ruler' }),
    }),
  ])
  expect(stabilityTarget(s, rules, 'north', null).causes.modifiers).toBe(fixed(-20))
})

/** South as a ruled country: an order (one Grand Master) or a kingdom with an heir. */
function withSouth(government: 'order' | 'kingdom', announced: string[] = ['north']): GameRules {
  return withRules((r) => {
    r.dynasty.realms.south = { government, culture: 'test' }
    r.dynasty.announced = announced
    r.start.dynasties.south =
      government === 'order'
        ? {
            house: null,
            ruler: { given: 'gus', sex: 'male', age: 62, regnal: 1, trait: null },
            spouse: null,
            children: [],
          }
        : {
            house: 'testhouse',
            ruler: { given: 'gus', sex: 'male', age: 62, regnal: 1, trait: null },
            spouse: { given: 'eva', age: 60 },
            children: [{ given: 'finn', sex: 'male', age: 30 }],
          }
  })
}

test('an order elects a new Grand Master aged 45-60, into the chronicle', () => {
  const order = withSouth('order')
  const s = crown(newGame(order, 1, 'north'), order, 'south', 'died')
  const d = s.countries.south!.dynasty!
  expect(d.house).toBeNull()
  expect(d.spouse).toBeNull()
  expect(d.ruler.given).not.toBe('gus')
  expect(ageOf(order, d.ruler, s.day)).toBeGreaterThanOrEqual(45)
  expect(ageOf(order, d.ruler, s.day)).toBeLessThanOrEqual(60)
  expect(s.countries.south!.modifiers).toEqual([])
  expect(s.chronicle).toEqual([
    expect.objectContaining({ day: s.day, country: 'south', kind: 'elected' }),
  ])
  expect(s.countries.north!.pending).toEqual([])
})

test("the player's own coronation and a great power's pop up; others go to the chronicle", () => {
  const quiet = withSouth('kingdom', ['north'])
  const own = crown(newGame(quiet, 1, 'north'), quiet, 'north', 'died')
  expect(own.countries.north!.pending).toEqual([
    expect.objectContaining({ notice: 'coronation', country: 'north', how: 'died' }),
  ])
  expect(own.chronicle).toEqual([])
  const other = crown(newGame(quiet, 1, 'north'), quiet, 'south', 'abdicated')
  expect(other.countries.north!.pending).toEqual([])
  expect(other.chronicle).toEqual([
    expect.objectContaining({
      country: 'south',
      kind: 'crowned',
      ruler: expect.objectContaining({ given: 'finn', regnal: 1, role: 'ruler' }),
    }),
  ])
  const loud = withSouth('kingdom', ['south'])
  const announced = crown(newGame(loud, 1, 'north'), loud, 'south', 'died')
  expect(announced.countries.north!.pending).toEqual([
    expect.objectContaining({ notice: 'coronation', country: 'south' }),
  ])
  // With no player, nothing pops up: every coronation is chronicled, newest first, at most chronicleLength.
  const short = withRules((r) => {
    r.dynasty.chronicleLength = 2
  })
  let s = newGame(short, 1)
  for (let i = 0; i < 3; i++) s = { ...crown(s, short, 'north', 'died'), day: s.day + 1 }
  expect(s.chronicle).toHaveLength(2)
  expect(s.chronicle[0]!.day).toBeGreaterThan(s.chronicle[1]!.day)
})

test('a crowned child rules through a regency', () => {
  const g = newGame(rules, 1)
  const s = crown(
    withChildren(g, [person(g, 'north-9', 'carl', 'male', 10)]),
    rules,
    'north',
    'died',
  )
  expect(isRegency(rules, s.countries.north!.dynasty!, s.day)).toBe(true)
  expect(stabilityTarget(s, rules, 'north', null).causes.ruler).toBe(fixed(-5))
})

test('notices never share an instance, even after one is dismissed', () => {
  const g = newGame(rules, 1, 'north')
  const person = snapshot(
    rules,
    g.countries.north!.dynasty!,
    g.countries.north!.dynasty!.ruler,
    g.day,
  )
  const birth = { notice: 'birth' as const, country: 'north', person }
  const two = notify(notify(g, birth), birth)
  const north = two.countries.north!
  const dismissed = {
    ...two,
    countries: { ...two.countries, north: { ...north, pending: north.pending.slice(1) } },
  }
  const instances = notify(dismissed, birth).countries.north!.pending.map((p) => p.instance)
  expect(new Set(instances).size).toBe(2)
})

test('headline keeps a country headline', () => {
  const state = newGame(testRules(), 1, 'north')
  const after = headline(state, { kind: 'claimOnUs', country: 'south' })
  expect(after.countries.north!.headlines.at(-1)).toEqual({
    day: state.day,
    kind: 'claimOnUs',
    country: 'south',
  })
})
