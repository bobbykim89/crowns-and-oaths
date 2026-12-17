import { expect, test } from 'vitest'
import { loadBaseContent } from '../../../tests/support/base-content'
import { advanceDay, aiChoice, fixed, newGame, type EventTargets, type GameState } from '../../sim'
import { onlyArmies, setStock, withMeter, withWar } from '../../sim/test-rules'

// How the AI answers the base game's faction events, by its goal profile.

const { rules } = await loadBaseContent()

/** The base game a month in, the AI on and no player: every country has a month of income to weigh by. */
const start: GameState = (() => {
  let s = newGame(rules, 1, null, { ai: true })
  for (let i = 0; i < 32; i++) s = advanceDay(s, rules)
  return s
})()

const at = (province: string | null): EventTargets => ({
  province,
  building: null,
  advisorType: null,
  advisor: null,
  person: null,
  subject: null,
  matches: [],
})

/** The option `country` takes in `event`, in the capital's province (or `province`). */
function choice(s: GameState, country: string, event: string, province: string | null = null) {
  const e = rules.events.events.find((x) => x.id === event)!
  return aiChoice(s, rules, country, e, at(province)).id
}

test('Muberk picks the side that pulls the Balance toward 50', () => {
  const high = withMeter(start, 'muberk', 'balanceOfPower', fixed(70))
  expect(choice(high, 'muberk', 'muberk_court_quarrel')).toBe('back_patriarch')
  const low = withMeter(start, 'muberk', 'balanceOfPower', fixed(30))
  expect(choice(low, 'muberk', 'muberk_court_quarrel')).toBe('back_emperor')
})

test('Seirone helps a federation member below its dominance target', () => {
  // With the gold to help (two months of tax).
  const s = setStock(
    withMeter(start, 'seirone', 'federationDominance', fixed(50)),
    'seirone',
    'gold',
    fixed(500),
  )
  expect(choice(s, 'seirone', 'federation_financial_problem')).toBe('help')
})

test('Aidmir pardons where legitimacy is lowest', () => {
  const here = start.factions.aidmir!
  const legitimacy = here.meters.legitimacy!
  const s: GameState = {
    ...start,
    factions: {
      ...start.factions,
      aidmir: {
        ...here,
        meters: {
          ...here.meters,
          legitimacy: { ...legitimacy, regions: { ...legitimacy.regions, aravell: fixed(15) } },
        },
      },
    },
  }
  expect(choice(s, 'aidmir', 'aidmir_pardon', 'villeas')).toBe('pardon')
})

test("Mercia obeys the Council when it can't refuse", () => {
  const strong = withMeter(start, 'mercia', 'councilPower', fixed(75))
  expect(choice(strong, 'mercia', 'mercia_order_embargo_leon')).toBe('obey')
  // Refusing is allowed at 55, but an embargo on a rival and 2 months of gold outscore 10 stability.
  const weaker = withMeter(start, 'mercia', 'councilPower', fixed(55))
  expect(choice(weaker, 'mercia', 'mercia_order_embargo_leon')).toBe('obey')
})

test('a Kush kingdom loosens its castes at war and tightens them in peace', () => {
  const s = withMeter(start, 'himesh', 'casteRigidity', fixed(60))
  expect(choice(s, 'himesh', 'kush_talent')).toBe('keep_castes')
  expect(choice(withWar(s, ['himesh'], ['black_forest']), 'himesh', 'kush_talent')).toBe(
    'open_ranks',
  )
})

test("a war order is refused when the war couldn't be won", () => {
  // Mercia without an army: Leon is far stronger.
  const unarmed = onlyArmies(
    start,
    Object.values(start.military.armies)
      .filter((a) => a.country !== 'mercia')
      .map((a) => a.id),
  )
  const s = withMeter(unarmed, 'mercia', 'councilPower', fixed(55))
  expect(choice(s, 'mercia', 'mercia_order_war_leon')).toBe('refuse')
})
