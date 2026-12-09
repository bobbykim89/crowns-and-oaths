import { expect, test } from 'vitest'
import { applyCommand, type Command } from './commands'
import { fixed } from './fixed'
import { newGame, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { setStock, testRules, withClaim, withRelation } from './test-rules'

const rules = testRules()
const justify: Command = { type: 'justifyClaim', target: 'south' }
/** North at 20 points with south, and gold to spare. */
const ready = () =>
  setStock(
    withRelation(newGame(rules, 1, 'north'), 'north', 'south', 20),
    'north',
    'gold',
    fixed(500),
  )

function refusal(state: GameState, command: Command) {
  const result = applyCommand(state, rules, 'north', command)
  if (result.ok) throw new Error('expected a refusal')
  return result.refusal
}

test('justifying a claim is refused at 30 or more, while another runs, when claimed, or without the gold', () => {
  const s = ready()
  expect(refusal(s, { type: 'justifyClaim', target: 'north' }).reason).toBe('ui.diplomacy.self')
  expect(refusal(s, { type: 'justifyClaim', target: 'nowhere' }).reason).toBe(
    'ui.diplomacy.unknownCountry',
  )
  const war = {
    ...s,
    war: {
      ...s.war,
      current: {
        attacker: 'north',
        defender: 'south',
        sides: { attackers: ['north'], defenders: ['south'] },
        since: s.day,
        claimed: false,
        battles: 0,
        calm: { points: 0, since: s.day },
        captives: [],
      },
    },
  }
  expect(refusal(war, justify).reason).toBe('ui.war.refusal.atWarWith')
  expect(refusal(withClaim(s, 'north', 'south', s.day + 10), justify).reason).toBe(
    'ui.war.refusal.claimed',
  )
  const running = {
    ...s,
    war: { ...s.war, justifying: { country: 'north', on: 'south', daysLeft: 3 } },
  }
  expect(refusal(running, justify).reason).toBe('ui.war.refusal.justifying')
  expect(refusal(withRelation(s, 'north', 'south', 30), justify)).toEqual({
    reason: 'ui.war.refusal.relationship',
    params: { below: '30' },
  })
  expect(refusal(setStock(s, 'north', 'gold', fixed(60) - 1), justify).reason).toBe(
    'ui.war.refusal.gold',
  )
  expect(applyCommand(withRelation(s, 'north', 'south', 29), rules, 'north', justify).ok).toBe(true)
  // Until their tasks build them, declaring war and offering peace are refused.
  expect(refusal(s, { type: 'declareWar', target: 'south' }).reason).toBe('ui.war.refusal.notYet')
  expect(refusal(s, { type: 'offerPeace', provinces: [], terms: [] }).reason).toBe(
    'ui.war.refusal.notYet',
  )
})

test("a claim's gold is on the claims line", () => {
  const s = ready()
  const result = applyCommand(s, rules, 'north', justify)
  if (!result.ok) throw new Error(result.refusal.reason)
  const north = result.state.countries.north!
  expect(north.stock.gold).toBe(fixed(440))
  expect(north.month.gold.claims).toBe(-fixed(60))
  expect(result.state.war.justifying).toEqual({
    country: 'north',
    on: 'south',
    daysLeft: monthsToDays(rules, 7),
  })
})
