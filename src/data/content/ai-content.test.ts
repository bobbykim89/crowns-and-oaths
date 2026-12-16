import { expect, test } from 'vitest'
import { loadBaseContent } from '../../../tests/support/base-content'
import { fixed, percent, profileOf } from '../../sim'
import { loadContent } from './load-content'
import { TEST_AI, testPack } from './test-pack'

test('the base pack loads ai.json: a profile per faction and the generic ones', async () => {
  const { rules } = await loadBaseContent()
  expect(rules.ai.profiles.map((p) => p.id)).toEqual([
    'aidmir',
    'seirone',
    'federation',
    'leon',
    'mercia',
    'muberk',
    'kush',
    'defensive',
    'rebel_state',
  ])
  expect(profileOf(rules, 'himesh').id).toBe('kush')
  expect(profileOf(rules, 'dagoria').id).toBe('federation')
  expect(profileOf(rules, 'black_forest').id).toBe('defensive')
  expect(profileOf(rules, 'eccitia').id).toBe('defensive')
  expect(profileOf(rules, 'free_aravell').id).toBe('rebel_state')
  const mercia = profileOf(rules, 'mercia')
  expect(mercia).toMatchObject({ prefers: 'trade', attacks: 'rivals', ratio: fixed(1.3) })
  expect(mercia.armyShare).toBe(percent(40))
  expect(rules.ai).toMatchObject({
    armyEveryDays: 5,
    retreatWithin: 2,
    attackRatio: fixed(1.2),
    reserveMonths: 6,
    minStability: fixed(30),
    warManpower: percent(50),
    peace: { demandAt: fixed(50), whiteAt: fixed(-50), whiteStability: fixed(20), whiteYears: 5 },
  })
})

test('ai.json names only known countries, factions and profiles, and has the generic profiles', () => {
  const broken = structuredClone(TEST_AI) as typeof TEST_AI & Record<string, unknown>
  broken.profiles[0]!.rivals = ['atlantis']
  broken.countries = { nowhere: 'defensive', south: 'nobody' }
  broken.profiles = broken.profiles.filter((p) => p.id !== 'rebel_state')
  const result = loadContent(testPack({ 'common/ai.json': JSON.stringify(broken) }))
  expect(result.ok ? [] : result.problems).toEqual([
    'common/ai.json: profiles.0.rivals: unknown country or faction "atlantis"',
    'common/ai.json: profiles: needs the profile "rebel_state"',
    'common/ai.json: countries.nowhere: unknown country',
    'common/ai.json: countries.south: unknown profile "nobody"',
  ])
})

test('ai.json gives each profile its trade-mindedness, research, advisors and embargoes', async () => {
  const { rules } = await loadBaseContent()
  expect(profileOf(rules, 'muberk')).toMatchObject({
    tradeMinded: true,
    research: ['commerce', 'government', 'production'],
    advisors: ['commerce', 'exterior', 'treasury'],
    embargoRivals: false,
  })
  expect(profileOf(rules, 'aidmir')).toMatchObject({ tradeMinded: false, embargoRivals: true })
  expect(rules.ai.economy).toEqual({
    tax: {
      high: 'high',
      moderate: 'moderate',
      low: 'low',
      highFrom: fixed(60),
      lowBelow: fixed(30),
    },
    foodShortDays: 30,
    foodShortWeight: fixed(3),
    fortressGoldPerMonth: fixed(2),
    proposeToPlayerMonths: 12,
  })
})

test('ai.json names only known advisor types and tax levels', () => {
  const broken = structuredClone(TEST_AI) as typeof TEST_AI & Record<string, unknown>
  broken.profiles[0]!.advisors = ['spymaster']
  broken.economy.tax.high = 'crushing'
  const result = loadContent(testPack({ 'common/ai.json': JSON.stringify(broken) }))
  expect(result.ok ? [] : result.problems).toEqual([
    'common/ai.json: profiles.0.advisors: unknown advisor type "spymaster"',
    'common/ai.json: economy.tax.high: unknown tax level "crushing"',
  ])
})
