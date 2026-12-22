import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { applyCommand, fixed, monthsToDays, newGame, REBELS, type GameState } from '../sim'
import { cedeProvince } from '../sim/ownership'
import { addArmy, setStock } from '../sim/test-rules'
import { colonyView } from './colony-view'

// The province panel's colony line and action, as Leon, on the base map: Costa Serena is a colony, Tolomai
// (plains) and Ombrasi (jungle) native land next to it, Xitomba native land no colony borders.

const { rules, text } = await loadBaseContent()
const start = (): GameState => newGame(rules, 1, 'leon')
const view = (g: GameState, province: string, player = 'leon') =>
  colonyView(g, rules, text, player, province)

function explore(g: GameState, province: string): GameState {
  const result = applyCommand(g, rules, 'leon', { type: 'explore', province })
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

/** `province` explored, the natives answering `response`. */
function explored(g: GameState, province: string, response: 'welcome' | 'trade' | 'resist') {
  return {
    ...g,
    colonization: {
      ...g.colonization,
      [province]: { country: 'leon', stage: 'explored' as const, until: null, response },
    },
  }
}

test("a colony shows 'Colony · Bond with Colonies 60'", () => {
  expect(view(start(), 'costa_serena')).toEqual({
    heading: 'colony',
    line: 'Colony · Bond with Colonies 60',
    action: null,
    status: null,
  })
  expect(view(start(), 'leon')).toBe(null)
})

test('native land next to a colony offers Explore with its cost, greyed with its reason', () => {
  const g = start()
  expect(view(g, 'tolomai')).toEqual({
    heading: 'colony',
    line: null,
    status: null,
    action: {
      label: 'Explore',
      cost: '30 gold · 10 food · 4 months',
      command: { type: 'explore', province: 'tolomai' },
      refusal: null,
    },
  })
  expect(view(g, 'ombrasi')!.action!.cost).toBe('45 gold · 15 food · 6 months')
  expect(view(setStock(g, 'leon', 'gold', fixed(29)), 'tolomai')!.action!.refusal).toBe(
    'Not enough gold',
  )
})

test("exploring shows the months left; explored shows the natives' answer and Settle", () => {
  const g = explore(start(), 'tolomai')
  const until = g.colonization.tolomai!.until!
  expect(view({ ...g, day: until - 62 }, 'tolomai')).toEqual({
    heading: 'colony',
    line: null,
    status: 'Exploring: 3 months left',
    action: null,
  })
  expect(view({ ...g, day: until - 1 }, 'tolomai')!.status).toBe('Exploring: 1 month left')
  const trade = explored(start(), 'tolomai', 'trade')
  expect(view(trade, 'tolomai')).toEqual({
    heading: 'colony',
    line: null,
    status: 'The natives trade with us',
    action: {
      label: 'Settle',
      cost: '50 gold · 20 food · 1,000 manpower · 12 months',
      command: { type: 'settle', province: 'tolomai' },
      refusal: null,
    },
  })
  expect(view(explored(start(), 'tolomai', 'welcome'), 'tolomai')!.action!.cost).toBe(
    '50 gold · 20 food · 1,000 manpower · 6 months',
  )
  const settle = applyCommand(trade, rules, 'leon', { type: 'settle', province: 'tolomai' })
  if (!settle.ok) throw new Error(settle.refusal.reason)
  const left = settle.state.colonization.tolomai!.until! - settle.state.day
  expect(left).toBe(monthsToDays(rules, 12))
  expect(view(settle.state, 'tolomai')).toEqual({
    heading: 'colony',
    line: null,
    status: 'Settling: 12 months left',
    action: null,
  })
})

test('resisting natives grey Settle until beaten', () => {
  const g = addArmy(explored(start(), 'tolomai', 'resist'), rules, 'army-900', REBELS, 'tolomai', [
    'rebels',
  ])
  const v = view(g, 'tolomai')!
  expect(v.status).toBe('The natives resist')
  expect(v.action!.refusal).toBe('The natives resist: beat their army first')
})

test('no colony view for another faction, or land no colony borders', () => {
  expect(view(start(), 'xitomba')).toBe(null)
  const other = newGame(rules, 1, 'dagoria')
  expect(view(other, 'tolomai', 'dagoria')).toBe(null)
  expect(view(other, 'costa_serena', 'dagoria')).toBe(null)
})

test('a stage just ordered shows its own months left, whatever the calendar rounds', () => {
  // Ombrasi (jungle): 6 months to explore, 183 days on a 365-day calendar.
  const g = explore(start(), 'ombrasi')
  expect(g.colonization.ombrasi!.until! - g.day).toBe(monthsToDays(rules, 6))
  expect(view(g, 'ombrasi')!.status).toBe('Exploring: 6 months left')
  expect(view({ ...g, day: g.day + 1 }, 'ombrasi')!.status).toBe('Exploring: 6 months left')
})

// Settling land that broke away: Torvik (plains), Seirone's, borders Seirone and Sarga.

/** Seirone's Torvik broken away, unowned. */
const brokenAway = (): GameState =>
  cedeProvince(newGame(rules, 1, 'seirone'), rules, 'torvik', null)

test('a neighbouring player is offered Settle on land that broke away', () => {
  expect(view(brokenAway(), 'torvik', 'seirone')).toEqual({
    heading: 'settle',
    line: null,
    status: null,
    action: {
      label: 'Settle',
      cost: '50 gold · 20 food · 1,000 manpower · 12 months',
      command: { type: 'settle', province: 'torvik' },
      refusal: null,
    },
  })
})

test('land another country is settling shows Settle refused', () => {
  const g = brokenAway()
  const theirs = {
    ...g,
    colonization: {
      torvik: { country: 'sarga', stage: 'settling' as const, until: g.day + 300, response: null },
    },
  }
  expect(view(theirs, 'torvik', 'seirone')!.action!.refusal).toBe(
    'Already explored or being settled',
  )
})

test("a player whose land doesn't border it sees nothing", () => {
  expect(view(brokenAway(), 'torvik', 'leon')).toBeNull()
})

test('its own site shows the months left', () => {
  const result = applyCommand(brokenAway(), rules, 'seirone', {
    type: 'settle',
    province: 'torvik',
  })
  if (!result.ok) throw new Error(result.refusal.reason)
  expect(view(result.state, 'torvik', 'seirone')).toEqual({
    heading: 'settle',
    line: null,
    status: 'Settling: 12 months left',
    action: null,
  })
})
