import { expect, test } from 'vitest'
import { daysInYear } from './calendar'
import { seedDice } from './dice'
import { ageOf, type Dynasty, type Person } from './dynasty'
import { dynastyDay } from './dynasty-day'
import { percent } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { optionProblem } from './plots'
import { leaveFamily } from './succession'
import { editDynasty, testRules, withRules } from './test-rules'

const YEAR = daysInYear(testRules().calendar)

/** Someone `age` years old today, whose birthday isn't today. */
function person(
  state: GameState,
  id: string,
  given: string,
  sex: Person['sex'],
  age: number,
): Person {
  return { id, given, sex, born: state.day - age * YEAR - 100, trait: 'reserved' }
}

/** A daily chance as the yearly one the rules take: 1% a day is 365% a year. */
const daily = (p: number) => percent(p * YEAR)

/** The share of `trials` single days on which `happened` is true, each from its own seed. */
function rate(
  rules: GameRules,
  setup: (s: GameState) => GameState,
  happened: (before: GameState, after: GameState) => boolean,
  trials = 4000,
  player: string | null = null,
): number {
  const base = setup(newGame(rules, 1, player))
  let count = 0
  for (let i = 0; i < trials; i++) {
    const s = { ...base, dice: seedDice(1000 + i) }
    if (happened(s, dynastyDay(s, rules))) count++
  }
  return count / trials
}

const alone = (age: number) => (s: GameState) =>
  editDynasty(s, 'north', (d) => ({
    ...d,
    ruler: { ...person(s, d.ruler.id, 'anna', 'female', age), regnal: 2 },
    spouse: null,
    children: [],
  }))
const rulerGone = (a: GameState, b: GameState) =>
  a.countries.north!.dynasty!.ruler.id !== b.countries.north!.dynasty!.ruler.id

test('people die by the yearly chance for their age', () => {
  // Each band's yearly chance, spread over the year's days: 1%, 2%, 3% and 4% a day; children 5%.
  const rules = withRules((r) => {
    r.dynasty.death = [
      { from: 0, chance: daily(1) },
      { from: 40, chance: daily(2) },
      { from: 60, chance: daily(3) },
      { from: 70, chance: daily(4) },
    ]
    r.dynasty.childDeath = daily(5)
  })
  const within = (value: number, expected: number) => {
    expect(value).toBeGreaterThan(expected * 0.75)
    expect(value).toBeLessThan(expected * 1.25)
  }
  within(rate(rules, alone(30), rulerGone), 0.01)
  within(rate(rules, alone(45), rulerGone), 0.02)
  within(rate(rules, alone(65), rulerGone), 0.03)
  within(rate(rules, alone(75), rulerGone), 0.04)
  within(rate(rules, alone(12), rulerGone), 0.05)
})

test('a ruler with a spouse, the mother 18-45, has children at about 15% a year', () => {
  const rules = withRules((r) => {
    r.dynasty.birth.chance = daily(10)
    r.dynasty.death = [{ from: 0, chance: 0 }]
    r.dynasty.childDeath = 0
  })
  const mother = (age: number) => (s: GameState) =>
    editDynasty(s, 'north', (d) => ({
      ...d,
      ruler: { ...person(s, d.ruler.id, 'anna', 'female', age), regnal: 2 },
    }))
  const born = (a: GameState, b: GameState) =>
    b.countries.north!.dynasty!.children.length > a.countries.north!.dynasty!.children.length
  const at30 = rate(rules, mother(30), born)
  expect(at30).toBeGreaterThan(0.075)
  expect(at30).toBeLessThan(0.125)
  expect(rate(rules, mother(46), born, 500)).toBe(0)
  expect(rate(rules, mother(17), born, 500)).toBe(0)
  // With no spouse, no children.
  const widowed = (s: GameState) =>
    editDynasty(mother(30)(s), 'north', (d) => ({ ...d, spouse: null }))
  expect(rate(rules, widowed, born, 500)).toBe(0)
  // The base game's 15% a year, spread over the days.
  expect(testRules().dynasty.birth.chance).toBe(percent(15))
})

test('a newborn joins the family youngest, with a name of its sex not borne by the living family', () => {
  const rules = withRules((r) => {
    r.dynasty.birth.chance = percent(100 * YEAR)
    r.dynasty.death = [{ from: 0, chance: 0 }]
    r.dynasty.childDeath = 0
  })
  let s = editDynasty(newGame(rules, 1), 'north', (d) => ({
    ...d,
    ruler: { ...person(newGame(rules, 1), d.ruler.id, 'anna', 'female', 30), regnal: 2 },
  }))
  for (let i = 0; i < 6; i++) s = { ...dynastyDay(s, rules), day: s.day + 1 }
  const d: Dynasty = s.countries.north!.dynasty!
  expect(d.children).toHaveLength(9)
  const newborns = d.children.slice(3)
  expect(newborns.map((c) => c.id)).toEqual([
    'north-5',
    'north-6',
    'north-7',
    'north-8',
    'north-9',
    'north-10',
  ])
  expect(d.nextId).toBe(11)
  for (const c of newborns) {
    expect(rules.dynasty.cultures.test![c.sex]).toContain(c.given)
    expect(rules.dynasty.traits.some((t) => t.id === c.trait)).toBe(true)
  }
  // Births are in order: the newest is youngest.
  expect(newborns.every((c, i) => i === 0 || c.born > newborns[i - 1]!.born)).toBe(true)
  // Until the culture's list runs out, no two living members share a name.
  const firstFew = [d.ruler, d.spouse!, ...d.children.slice(0, 5)].map((p) => p.given)
  expect(new Set(firstFew).size).toBe(firstFew.length)
})

test("the player hears of a birth and of a child's or spouse's death", () => {
  const births = withRules((r) => {
    r.dynasty.birth.chance = percent(100 * YEAR)
    r.dynasty.death = [{ from: 0, chance: 0 }]
    r.dynasty.childDeath = 0
  })
  const young = (s: GameState) =>
    editDynasty(s, 'north', (d) => ({
      ...d,
      ruler: { ...person(s, d.ruler.id, 'anna', 'female', 30), regnal: 2 },
    }))
  const s = young(newGame(births, 1, 'north'))
  const born = dynastyDay(s, births).countries.north!.pending
  expect(born).toEqual([
    expect.objectContaining({
      kind: 'notice',
      notice: 'birth',
      country: 'north',
      person: expect.objectContaining({ role: 'child', age: 0 }),
    }),
  ])
  expect(dynastyDay(young(newGame(births, 1)), births).countries.north!.pending).toEqual([])

  const deaths = withRules((r) => {
    r.dynasty.birth.chance = 0
    r.dynasty.death = [
      { from: 0, chance: 0 },
      { from: 41, chance: percent(100 * YEAR) },
    ]
    r.dynasty.childDeath = percent(100 * YEAR)
  })
  const after = dynastyDay(newGame(deaths, 1, 'north'), deaths)
  // Bert (42) and the three children die; Anna (40) lives.
  expect(after.countries.north!.dynasty!.children).toEqual([])
  expect(after.countries.north!.dynasty!.spouse).toBeNull()
  expect(after.countries.north!.pending.map((p) => p.kind === 'notice' && p.notice)).toEqual([
    'death',
    'death',
    'death',
    'death',
  ])
  const first = after.countries.north!.pending[0]!
  expect(first).toMatchObject({ person: { given: 'carl', role: 'child', age: 15 } })
  expect(after.countries.north!.pending[3]).toMatchObject({
    person: { given: 'bert', role: 'spouse' },
  })
})

test('dynastyDay draws no dice for a country without a ruler', () => {
  const rules = testRules()
  const s = editDynasty(newGame(rules, 1), 'north', () => null as unknown as Dynasty)
  expect(dynastyDay(s, rules).dice).toEqual(s.dice)
  expect(dynastyDay(newGame(rules, 1), rules).dice).not.toEqual(newGame(rules, 1).dice)
})

test('ages count whole years', () => {
  const s = newGame(testRules(), 1)
  expect(ageOf(testRules(), { born: s.day - YEAR }, s.day)).toBe(1)
  expect(ageOf(testRules(), { born: s.day - YEAR + 1 }, s.day)).toBe(0)
})

/** The test rules with no deaths or births. */
const quiet = withRules((r) => {
  r.dynasty.death = [{ from: 0, chance: 0 }]
  r.dynasty.childDeath = 0
  r.dynasty.birth.chance = 0
})
/** North's children set to `children`, for the player. */
const withKids = (children: (s: GameState) => Person[]) => {
  const g = newGame(quiet, 1, 'north')
  return editDynasty(g, 'north', (d) => ({ ...d, children: children(g) }))
}
/** Turning 13 today, with `trait`. */
const thirteen = (s: GameState, id: string, given: string, trait: string): Person => ({
  id,
  given,
  sex: 'male',
  born: s.day - 13 * YEAR,
  trait,
})
const natureShows = (s: GameState) =>
  s.countries.north!.pending.filter((p) => p.kind === 'event' && p.event === 'nature_shows')

test('a trait shows on the 13th birthday, and a bad trait in the heir fires nature shows for the player', () => {
  const tyrant = withKids((s) => [thirteen(s, 'north-9', 'finn', 'tyrant')])
  const shown = natureShows(dynastyDay(tyrant, quiet))
  expect(shown).toHaveLength(1)
  expect(shown[0]!.kind === 'event' && shown[0]!.targets.person).toBe('north-9')
  // Not the day before.
  expect(natureShows(dynastyDay({ ...tyrant, day: tyrant.day - 1 }, quiet))).toEqual([])
  // A good trait fires nothing.
  const pious = withKids((s) => [thirteen(s, 'north-9', 'finn', 'pious')])
  expect(natureShows(dynastyDay(pious, quiet))).toEqual([])
  // Nor does a bad one in a child not first in line.
  const second = withKids((s) => [
    person(s, 'north-8', 'gus', 'male', 15),
    thirteen(s, 'north-9', 'finn', 'tyrant'),
  ])
  expect(natureShows(dynastyDay(second, quiet))).toEqual([])
})

test('a nature-shows plot is greyed once the child is gone', () => {
  const s = dynastyDay(
    withKids((g) => [thirteen(g, 'north-9', 'finn', 'dissolute')]),
    quiet,
  )
  const waiting = natureShows(s)[0]!
  if (waiting.kind !== 'event') throw new Error('expected an event')
  const gone = leaveFamily(s, quiet, 'north', 'north-9', 'died', false)
  const event = quiet.events.events.find((e) => e.id === 'nature_shows')!
  const effects = (id: string) => event.options.find((o) => o.id === id)!.effects
  expect(optionProblem(gone, quiet, 'north', waiting.targets, effects('monastery'))).toEqual({
    reason: 'ui.family.notFound',
    params: {},
  })
  expect(optionProblem(gone, quiet, 'north', waiting.targets, effects('accident'))).toEqual({
    reason: 'ui.family.notFound',
    params: {},
  })
  expect(optionProblem(gone, quiet, 'north', waiting.targets, effects('accept'))).toBeNull()
  expect(optionProblem(s, quiet, 'north', waiting.targets, effects('monastery'))).toBeNull()
})
