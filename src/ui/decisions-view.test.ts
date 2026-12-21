import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { applyCommand, monthOfTax, monthsToDays, newGame, toNumber, type GameState } from '../sim'
import { setStock } from '../sim/test-rules'
import { decisionsView } from './decisions-view'

const { rules, text, defaultCountry: player } = await loadBaseContent()
// Gold for the festival's 3 months of tax, just over the starting 100 since Phase 17c's populations.
const start = () => setStock(newGame(rules, 1, player), player, 'gold', 1_000_000_000)
const whole = (fixed: number) => text.number(toNumber(fixed), { decimals: 0 })

const onCooldown = (g: GameState, months: number): GameState => ({
  ...g,
  countries: {
    ...g.countries,
    [player]: {
      ...g.countries[player]!,
      decisions: { royal_festival: g.day + monthsToDays(rules, months) },
    },
  },
})

test('the royal festival shows its cost and effect', () => {
  const g = start()
  const [row] = decisionsView(g, rules, player, text)
  expect(row).toEqual({
    id: 'royal_festival',
    name: 'Hold a royal festival',
    text: text.t('decision.royal_festival.text'),
    lines: [
      `Cost ${whole(monthOfTax(g, rules, player) * 3)} gold`,
      'Stability target +10 for 12 months',
    ],
    disabled: null,
    reasons: [],
  })
})

test('a decision on cooldown is greyed with the months left', () => {
  const [row] = decisionsView(onCooldown(start(), 41), rules, player, text)
  expect(row!.disabled).toBe('Cooldown: 41 months left')
  expect(row!.reasons).toEqual(['Cooldown: 41 months left'])
})

test('taking it starts the 60-month cooldown', () => {
  const taken = applyCommand(start(), rules, player, {
    type: 'takeDecision',
    decision: 'royal_festival',
  })
  if (!taken.ok) throw new Error(taken.refusal.reason)
  expect(decisionsView(taken.state, rules, player, text)[0]!.disabled).toBe(
    'Cooldown: 60 months left',
  )
})

test('every unmet reason is listed, the first greys the button', () => {
  const g = onCooldown(setStock(start(), player, 'gold', 0), 10)
  const [row] = decisionsView(g, rules, player, text)
  expect(row!.reasons).toEqual(['Cooldown: 10 months left', 'Not enough gold'])
  expect(row!.disabled).toBe('Cooldown: 10 months left')
})
