import { expect, test } from 'vitest'
import { loadBaseContent } from '../../../tests/support/base-content'
import { newGame, startReasons } from '../../sim'
import { withHarvest, withRelation } from '../../sim/test-rules'

// Why each country's start is hard or easy, in the base game's 149.

const { rules, map } = await loadBaseContent()
const playable = map.countries.filter((c) => c.playable).map((c) => c.id)
const world = (seed: number) => newGame(rules, seed, null, { ai: true })
const base = world(1)

test('why four starts are hard or easy, by the 20c spec', () => {
  expect(startReasons(base, rules, 'leon')).toEqual({
    harder: [
      { kind: 'breakaway', provinces: 16 },
      { kind: 'unfriendly', countries: ['muberk', 'mercia'], more: 0 },
      { kind: 'worseTerms' },
      { kind: 'foodShort' },
    ],
    easier: [
      { kind: 'large', provinces: 32 },
      { kind: 'allOre' },
      { kind: 'luxuries', kinds: ['silver', 'coffee', 'chocolate'] },
    ],
  })
  expect(startReasons(base, rules, 'gorvana')).toEqual({
    harder: [{ kind: 'small', provinces: 4 }, { kind: 'noOre' }],
    easier: [{ kind: 'foodSurplus' }, { kind: 'luxuries', kinds: ['dyes', 'exotic_animals'] }],
  })
  expect(startReasons(base, rules, 'mercia')).toEqual({
    harder: [
      { kind: 'small', provinces: 4 },
      { kind: 'unfriendly', countries: ['aidmir', 'muberk', 'leon'], more: 6 },
      { kind: 'foodShort' },
    ],
    easier: [
      { kind: 'noNeighbours' },
      { kind: 'allOre' },
      { kind: 'luxuries', kinds: ['wool', 'whale_meat', 'fine_woods'] },
    ],
  })
  expect(startReasons(base, rules, 'seirone')).toEqual({
    harder: [
      { kind: 'unfriendly', countries: ['aidmir', 'eccitia', 'mercia'], more: 0 },
      { kind: 'stronger', countries: ['aidmir'], more: 0 },
    ],
    easier: [
      { kind: 'friendly', countries: ['dagoria', 'sarga', 'white_mountain'], more: 0 },
      { kind: 'allOre' },
      { kind: 'luxuries', kinds: ['jewelry', 'furs', 'clockworks'] },
    ],
  })
})

test("Aidmir's conquered regions may break away", () => {
  expect(startReasons(base, rules, 'aidmir').harder).toContainEqual({
    kind: 'breakaway',
    provinces: 36,
  })
})

test('names: the land border first, then the larger, and the rest counted', () => {
  // Taluvar borders Dakshavan (5 provinces) alone; Muberk, Aidmir, Leon and Kanthira lie further off.
  let s = base
  for (const c of ['dakshavan', 'kanthira', 'leon', 'aidmir', 'muberk']) {
    s = withRelation(s, 'taluvar', c, 10)
  }
  expect(startReasons(s, rules, 'taluvar').harder).toContainEqual({
    kind: 'unfriendly',
    countries: ['dakshavan', 'aidmir', 'muberk'],
    more: 2,
  })
})

test('the first harvest changes no country’s reasons', () => {
  for (const country of playable) {
    const of = (harvest: string) =>
      startReasons(withHarvest(base, country, harvest), rules, country)
    expect(of('poor'), country).toEqual(of('normal'))
    expect(of('bountiful'), country).toEqual(of('normal'))
  }
})

test('in ten worlds, every playable country has a reason on each side, and percents that make sense', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const s = world(seed)
    for (const country of playable) {
      const { harder, easier } = startReasons(s, rules, country)
      expect(harder.length, `${country} in world ${seed}`).toBeGreaterThan(0)
      expect(easier.length, `${country} in world ${seed}`).toBeGreaterThan(0)
      for (const r of harder) {
        if (r.kind !== 'someOre') continue
        expect(r.percent).toBeGreaterThanOrEqual(1)
        expect(r.percent).toBeLessThanOrEqual(99)
      }
    }
  }
})
