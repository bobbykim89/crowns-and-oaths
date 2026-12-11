import { expect, test } from 'vitest'
import { daysInYear } from './calendar'
import { seedDice } from './dice'
import { ageOf, heirOf, isRegency, rollTrait, rulerEffects, type Person } from './dynasty'
import { fixed, percent } from './fixed'
import { newGame } from './game'
import { editDynasty, testRules, withRules } from './test-rules'

const rules = testRules()
const YEAR = daysInYear(rules.calendar)
const start = () => newGame(rules, 1)

test('a new game starts each ruled country with its family', () => {
  const g = start()
  const d = g.countries.north!.dynasty!
  expect(d.house).toBe('testhouse')
  expect(d.ruler).toMatchObject({
    id: 'north-0',
    given: 'anna',
    sex: 'female',
    regnal: 2,
    trait: 'reserved',
  })
  expect(d.regnal).toEqual({ anna: 2 })
  expect(d.spouse).toMatchObject({ id: 'north-1', given: 'bert', sex: 'male' })
  expect(d.children.map((c) => [c.id, c.given, c.sex])).toEqual([
    ['north-2', 'carl', 'male'],
    ['north-3', 'dora', 'female'],
    ['north-4', 'emil', 'male'],
  ])
  expect(d.chosenHeir).toBeNull()
  expect(d.successionLaw).toBe(false)
  expect(d.plotCooldowns).toEqual({})
  expect(d.marriageDay).toBeNull()
  expect(d.nextId).toBe(5)
  expect(g.countries.south!.dynasty).toBeNull()
})

test('starting ages are exact on the start date, birthdays spread over the year', () => {
  const g = start()
  const d = g.countries.north!.dynasty!
  expect(ageOf(rules, d.ruler, g.day)).toBe(40)
  expect(ageOf(rules, d.spouse!, g.day)).toBe(42)
  expect(d.children.map((c) => ageOf(rules, c, g.day))).toEqual([15, 12, 8])
  const days = [d.ruler, d.spouse!, ...d.children].map((p) => ((p.born % YEAR) + YEAR) % YEAR)
  expect(new Set(days).size).toBeGreaterThan(1)
})

test('a starting trait left out is rolled, the same for the same seed', () => {
  const unset = withRules((r) => {
    r.start.dynasties.north!.ruler.trait = null
  })
  const traits = [1, 2, 3, 4, 5, 6, 7, 8].map(
    (seed) => newGame(unset, seed).countries.north!.dynasty!.ruler.trait,
  )
  expect(traits.every((t) => rules.dynasty.traits.some((x) => x.id === t))).toBe(true)
  expect(new Set(traits).size).toBeGreaterThan(1)
  expect(newGame(unset, 3).countries.north!.dynasty!.ruler.trait).toBe(traits[2])
})

test('traits are rolled by their odds', () => {
  let dice = seedDice(7)
  const counts: Record<string, number> = {}
  const n = 4000
  for (let i = 0; i < n; i++) {
    let trait: string
    ;[trait, dice] = rollTrait(rules, dice)
    counts[trait] = (counts[trait] ?? 0) + 1
  }
  expect(counts.pious! / n).toBeGreaterThan(0.46)
  expect(counts.pious! / n).toBeLessThan(0.54)
  expect(counts.tyrant! / n).toBeGreaterThan(0.045)
  expect(counts.tyrant! / n).toBeLessThan(0.08)
})

test('the heir is the chosen heir, else the eldest son, else the eldest daughter', () => {
  const g = start()
  const d = g.countries.north!.dynasty!
  expect(heirOf(d)).toEqual({ person: d.children[0], why: 'eldestSon' })
  expect(heirOf({ ...d, chosenHeir: 'north-3' })).toEqual({ person: d.children[1], why: 'chosen' })
  // A chosen heir no longer in the family names no one: primogeniture applies.
  expect(heirOf({ ...d, chosenHeir: 'north-9' })?.why).toBe('eldestSon')
  const daughters = { ...d, children: d.children.filter((c) => c.sex === 'female') }
  expect(heirOf(daughters)).toEqual({ person: d.children[1], why: 'eldestDaughter' })
  expect(heirOf({ ...d, children: [] })).toBeNull()
  // The eldest by birth, whatever the list order.
  expect(heirOf({ ...d, children: [...d.children].reverse() })?.person.given).toBe('carl')
})

test('a regency gives −5 and no trait effects until 16', () => {
  const g0 = start()
  const born = g0.day - 10 * YEAR
  const child: Person = { id: 'north-0', given: 'anna', sex: 'female', born, trait: 'engineer' }
  const g = editDynasty(g0, 'north', (d) => ({ ...d, ruler: { ...child, regnal: 2 } }))
  expect(isRegency(rules, g.countries.north!.dynasty!, g.day)).toBe(true)
  expect(rulerEffects(g, rules, 'north')).toEqual({
    stability: fixed(-5),
    corruption: 0,
    production: 0,
    diplomacy: 0,
    trade: 0,
    attack: 0,
    defense: 0,
    research: 0,
  })
  const grown = { ...g, day: born + 16 * YEAR + 1 }
  expect(isRegency(rules, grown.countries.north!.dynasty!, grown.day)).toBe(false)
  expect(rulerEffects(grown, rules, 'north')).toEqual({
    stability: 0,
    corruption: 0,
    production: percent(10),
    diplomacy: 0,
    trade: 0,
    attack: 0,
    defense: 0,
    research: percent(15),
  })
})

test('a country without a ruler has no ruler effects', () => {
  expect(rulerEffects(start(), rules, 'south')).toEqual({
    stability: 0,
    corruption: 0,
    production: 0,
    diplomacy: 0,
    trade: 0,
    attack: 0,
    defense: 0,
    research: 0,
  })
})

test('a conqueror adds 10% attack and defense; a regency adds none', () => {
  const conqueror = {
    ...rules.dynasty.traits[0]!,
    id: 'conqueror',
    stability: 0,
    attack: percent(10),
    defense: percent(10),
  }
  const r = {
    ...rules,
    dynasty: { ...rules.dynasty, traits: [...rules.dynasty.traits, conqueror] },
  }
  const g0 = start()
  const adult = g0.day - 30 * YEAR
  const crowned = editDynasty(g0, 'north', (d) => ({
    ...d,
    ruler: {
      id: 'north-9',
      given: 'anna',
      sex: 'female',
      born: adult,
      trait: 'conqueror',
      regnal: 1,
    },
  }))
  expect(rulerEffects(crowned, r, 'north')).toMatchObject({
    attack: percent(10),
    defense: percent(10),
  })
  const child = editDynasty(g0, 'north', (d) => ({
    ...d,
    ruler: { ...d.ruler, born: g0.day - 10 * YEAR, trait: 'conqueror' },
  }))
  expect(rulerEffects(child, r, 'north')).toMatchObject({ attack: 0, defense: 0 })
})

test("rulerEffects gives the trait's research", () => {
  const rules = testRules()
  const pious = editDynasty(newGame(rules, 1), 'north', (d) => ({
    ...d,
    ruler: { ...d.ruler, trait: 'pious' },
  }))
  expect(rulerEffects(pious, rules, 'north').research).toBe(percent(-15))
})
