import { expect, test } from 'vitest'
import { toDayNumber } from './calendar'
import { campaignHeld } from './campaign'
import { applyCommand } from './commands'
import { advanceDay, newGame, type GameState } from './game'
import { testRules } from './test-rules'

const rules = testRules()
const start = (player: string | null = 'north') => newGame(rules, 1, player)

/** `state` with every province `from` owns given to `to`, with no record or peace. */
function emptied(state: GameState, from: string, to: string): GameState {
  const provinces = { ...state.provinces }
  for (const [key, p] of Object.entries(provinces)) {
    if (p.owner === from) provinces[key] = { ...p, owner: to }
  }
  return { ...state, provinces }
}

const on = (state: GameState, year: number, month: number, day: number): GameState => ({
  ...state,
  day: toDayNumber(rules.calendar, { year, month, day }),
})

test('a new game has neither fallen nor reached year 500', () => {
  const s = start()
  expect(s.campaign).toEqual({ fallen: false, yearEnd: 'ahead' })
  expect(campaignHeld(s)).toBe(false)
})

test('the player who owns nothing has fallen that day', () => {
  const s = start()
  // Still holding land: the day runs as usual.
  expect(advanceDay(s, rules).campaign.fallen).toBe(false)
  const fallen = advanceDay(emptied(s, 'north', 'south'), rules)
  expect(fallen.campaign.fallen).toBe(true)
  expect(campaignHeld(fallen)).toBe(true)
  // With nobody playing, an emptied country doesn't end the game.
  const watched = advanceDay(emptied(start(null), 'north', 'south'), rules)
  expect(watched.campaign.fallen).toBe(false)
})

test('1 January 500 asks once', () => {
  const eve = on(start(), 499, 12, 31)
  expect(advanceDay(on(start(), 499, 12, 30), rules).campaign.yearEnd).toBe('ahead')
  // Keep playing is refused before the question.
  const early = applyCommand(eve, rules, 'north', { type: 'keepPlaying' })
  expect(early.ok).toBe(false)
  if (!early.ok) expect(early.refusal.reason).toBe('ui.campaign.refusal.notAsked')

  const asked = advanceDay(eve, rules)
  expect(asked.campaign.yearEnd).toBe('asking')
  expect(campaignHeld(asked)).toBe(true)

  const kept = applyCommand(asked, rules, 'north', { type: 'keepPlaying' })
  if (!kept.ok) throw new Error('keepPlaying was refused')
  expect(kept.state.campaign.yearEnd).toBe('kept')
  expect(campaignHeld(kept.state)).toBe(false)
  // A year on, the question doesn't come back.
  const nextYear = advanceDay(on(kept.state, 500, 12, 31), rules)
  expect(nextYear.campaign.yearEnd).toBe('kept')
  expect(campaignHeld(nextYear)).toBe(false)
})

test('game over beats the year-500 question on the same day', () => {
  const s = advanceDay(emptied(on(start(), 499, 12, 31), 'north', 'south'), rules)
  expect(s.campaign).toEqual({ fallen: true, yearEnd: 'ahead' })
  expect(campaignHeld(s)).toBe(true)
})
