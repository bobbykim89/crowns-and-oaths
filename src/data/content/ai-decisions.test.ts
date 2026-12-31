import { expect, test } from 'vitest'
import { loadBaseContent } from '../../../tests/support/base-content'
import {
  advanceDay,
  applyCommand,
  decisionMove,
  expensesOf,
  fixed,
  meterCrisisMove,
  monthOfTax,
  newGame,
  think,
  type GameState,
} from '../../sim'
import {
  addArmy,
  onlyArmies,
  setStability,
  setStock,
  withMeter,
  withTemperament,
} from '../../sim/test-rules'

// The AI's decisions in the base game: at its think, by its profile, and in a meter crisis.

const { rules } = await loadBaseContent()

/** The base game a month in, the AI on and no player. */
const start: GameState = (() => {
  let s = newGame(rules, 1, null, { ai: true })
  for (let i = 0; i < 32; i++) s = advanceDay(s, rules)
  // No equipment, as before countries started with their armies' upkeep: Leon's expedition (10 equipment)
  // stays out of the gold tests.
  for (const id of rules.countries) s = setStock(s, id, 'equipment', 0)
  return s
})()

const take = (decision: string) => ({ type: 'takeDecision', decision })

/** `country`'s gold: `over` more than the reserve (`reserveMonths` of last month's expenses). */
const aboveReserve = (s: GameState, country: string, over: number) =>
  setStock(s, country, 'gold', rules.ai.reserveMonths * expensesOf(s, country) + fixed(over))

test('Leon invests in its colonies when the bond falls low', () => {
  const rich = setStock(start, 'leon', 'gold', fixed(1000))
  expect(decisionMove(withMeter(rich, 'leon', 'bond', fixed(40)), rules, 'leon')).toEqual(
    take('leon_invest_in_colonies'),
  )
  // Within its band it has better uses for the gold (a royal festival, at 3 months of tax for +10 stability).
  expect(decisionMove(withMeter(rich, 'leon', 'bond', fixed(60)), rules, 'leon')).not.toEqual(
    take('leon_invest_in_colonies'),
  )
})

test('Seirone bribes a member below its dominance target', () => {
  const s = setStock(
    withMeter(start, 'seirone', 'federationDominance', fixed(50)),
    'seirone',
    'gold',
    fixed(1000),
  )
  expect(decisionMove(s, rules, 'seirone')?.type).toBe('takeDecision')
  expect((decisionMove(s, rules, 'seirone') as { decision: string }).decision).toMatch(/^bribe_/)
})

/** Himesh holding every province of `regions`, stability 40, the claim's 200 gold over its reserve. */
function himeshHolding(regions: readonly string[]): GameState {
  let s = start
  const provinces = { ...s.provinces }
  for (const p of rules.provinces) {
    if (regions.includes(p.region!) && provinces[p.key]) {
      provinces[p.key] = { ...provinces[p.key]!, owner: 'himesh', occupier: null }
    }
  }
  s = setStability({ ...s, provinces }, 'himesh', fixed(40))
  return aboveReserve(s, 'himesh', 200)
}

/** Himesh with `mine` regiments against Tavrakand's 10, no other armies. */
function armed(s: GameState, mine: number): GameState {
  const home = (c: string) => rules.provinces.find((p) => s.provinces[p.key]?.owner === c)!.key
  let out = onlyArmies(s, [])
  out = addArmy(out, rules, 'army-h', 'himesh', home('himesh'), Array<string>(mine).fill('levies'))
  return addArmy(
    out,
    rules,
    'army-t',
    'tavrakand',
    home('tavrakand'),
    Array<string>(10).fill('levies'),
  )
}

test('a content kingdom never claims the throne; an ambitious one does when strong enough', () => {
  const s = himeshHolding(['white_kush'])
  const claims = (state: GameState) =>
    (decisionMove(state, rules, 'himesh') as { decision?: string } | null)?.decision ===
    'claim_kush_throne'
  expect(claims(withTemperament(armed(s, 16), 'himesh', 'ambitious'))).toBe(true)
  expect(claims(withTemperament(armed(s, 14), 'himesh', 'ambitious'))).toBe(false)
  expect(claims(withTemperament(armed(s, 40), 'himesh', 'content'))).toBe(false)
})

test('a zealous kingdom forms the Kush Empire once it can', () => {
  const all = ['north_kush', 'white_kush', 'central_kush', 'west_kush', 'southern_kush']
  const claimed = (s: GameState): GameState => {
    const here = s.countries.himesh!
    return {
      ...s,
      countries: {
        ...s.countries,
        himesh: { ...here, decisions: { ...here.decisions, claim_kush_throne: s.day } },
      },
    }
  }
  const zealous = withTemperament(claimed(himeshHolding(all)), 'himesh', 'zealous')
  expect(decisionMove(zealous, rules, 'himesh')).toEqual(take('form_kush_empire'))
  const short = withTemperament(claimed(himeshHolding(all.slice(1))), 'himesh', 'zealous')
  expect(decisionMove(short, rules, 'himesh')).not.toEqual(take('form_kush_empire'))
})

test('a decision leaves the reserve unless the meter is below its target', () => {
  const cost = 2 * monthOfTax(start, rules, 'leon')
  const low = withMeter(start, 'leon', 'bond', fixed(40))
  // Just over the cost but under the reserve: nothing.
  expect(decisionMove(setStock(low, 'leon', 'gold', cost + fixed(1)), rules, 'leon')).toBeNull()
  // In a bond crisis it may spend below the reserve, never below 0.
  const crisis = setStock(
    withMeter(start, 'leon', 'bond', fixed(15)),
    'leon',
    'gold',
    cost + fixed(1),
  )
  expect(meterCrisisMove(crisis, rules, 'leon')).toEqual(take('leon_invest_in_colonies'))
  expect(decisionMove(crisis, rules, 'leon')).toBeNull()
  expect(
    meterCrisisMove(setStock(crisis, 'leon', 'gold', cost - fixed(1)), rules, 'leon'),
  ).toBeNull()
  // Below its target band but out of danger (bond 40), it steers the meter all the same.
  expect(meterCrisisMove(setStock(low, 'leon', 'gold', cost + fixed(1)), rules, 'leon')).toEqual(
    take('leon_invest_in_colonies'),
  )
  // Within its band there is none.
  const content = withMeter(start, 'leon', 'bond', fixed(60))
  expect(meterCrisisMove(setStock(content, 'leon', 'gold', fixed(1000)), rules, 'leon')).toBeNull()
  // Above its band but out of danger, it keeps the reserve: Mercia's Council at 80 waits for Royal Prerogative.
  const council = withMeter(start, 'mercia', 'councilPower', fixed(80))
  expect(
    meterCrisisMove(setStock(council, 'mercia', 'gold', fixed(101)), rules, 'mercia'),
  ).toBeNull()
  // The think takes it.
  const thought = think(crisis, rules, 'leon')
  expect(thought.countries.leon!.decisions.leon_invest_in_colonies).toBeGreaterThan(crisis.day)
})

test('a committing decision is logged', () => {
  const s = withTemperament(armed(himeshHolding(['white_kush']), 16), 'himesh', 'ambitious')
  const claimed = applyCommand(s, rules, 'himesh', take('claim_kush_throne') as never)
  if (!claimed.ok) throw new Error(claimed.refusal.reason)
  expect(claimed.state.log.at(-1)).toMatchObject({
    kind: 'decision',
    country: 'himesh',
    decision: 'claim_kush_throne',
  })
  const bribe = applyCommand(setStock(start, 'seirone', 'gold', fixed(1000)), rules, 'seirone', {
    type: 'takeDecision',
    decision: 'bribe_sarga',
  })
  if (!bribe.ok) throw new Error(bribe.refusal.reason)
  expect(bribe.state.log.filter((e) => e.kind === 'decision')).toEqual([])
})
