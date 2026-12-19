import { expect, test } from 'vitest'
import { applyCommand, commandRefusal } from './commands'
import type { EventTargets } from './economy-state'
import { applyEffects } from './event-effects'
import { fixed } from './fixed'
import { newGame, type GameState } from './game'
import {
  integrationCost,
  integrationDay,
  integrationMonthsDone,
  integrationPaused,
  type IntegrationCommand,
} from './integration'
import { monthsToDays } from './modifiers'
import { cedeProvince } from './ownership'
import { setRevolt, setStock, testRules, withProvince } from './test-rules'

const rules = testRules()
const start = (): GameState => newGame(rules, 1, 'north')

test('a province costs 1 gold per 2,000 people, at least 25, and 12 months plus 1 per 25,000', () => {
  const cost = (population: number) =>
    integrationCost(withProvince(start(), 'b', { population }), rules, 'b')
  expect(cost(150_000)).toEqual({ gold: 75, months: 18 })
  expect(cost(10_000)).toEqual({ gold: 25, months: 12 })
  expect(cost(2_000_000)).toEqual({ gold: 1000, months: 92 })
  expect(cost(49_999)).toEqual({ gold: 25, months: 13 })
})

test('a province changing hands ends its integration, with no refund', () => {
  // South took b from north and is integrating it.
  let s = cedeProvince(start(), rules, 'b', 'south')
  const conquest = s.provinces.b!.conquest!
  s = withProvince(s, 'b', {
    conquest: { ...conquest, integration: { gold: 75, months: 18, days: 100 } },
  })
  const gold = s.countries.south!.stock.gold
  const later = { ...s, day: s.day + 400 }
  // Lost (left unowned here): no integration, a fresh wait, south's gold as it was.
  const lost = cedeProvince(later, rules, 'b', null)
  expect(lost.provinces.b!.conquest).toEqual({
    from: 'north',
    integrateOn: later.day + monthsToDays(rules, 5 * 12),
    integration: null,
  })
  expect(lost.countries.south!.stock.gold).toBe(gold)
  // Given back to north, whose core it was: a core again.
  expect(cedeProvince(later, rules, 'b', 'north').provinces.b!.conquest).toBeNull()
})

/** North holds c (150,000 people), taken from south, past its 5-year wait, with `gold` gold. */
function ready(gold = 100): GameState {
  let s = withProvince(start(), 'c', { population: 150_000 })
  s = cedeProvince(s, rules, 'c', 'north')
  s = { ...s, day: s.provinces.c!.conquest!.integrateOn }
  return setStock(s, 'north', 'gold', fixed(gold))
}

const integrate = { type: 'integrateProvince', province: 'c' } as const
const cancel = { type: 'cancelIntegration', province: 'c' } as const

function started(gold = 100): GameState {
  const result = applyCommand(ready(gold), rules, 'north', integrate)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

const days = (s: GameState, n: number): GameState => {
  let next = s
  for (let i = 0; i < n; i++) next = integrationDay({ ...next, day: next.day + 1 }, rules)
  return next
}

const notices = (s: GameState) =>
  s.countries.north!.pending.filter((p) => p.kind === 'notice' && p.notice === 'integrated')

test('integrating pays the gold at once and fixes the months', () => {
  const s = started()
  expect(s.countries.north!.stock.gold).toBe(fixed(25))
  expect(s.countries.north!.month.gold.integration).toBe(fixed(-75))
  expect(s.provinces.c!.conquest!.integration).toEqual({ gold: 75, months: 18, days: 0 })
})

test('integrating is refused with a reason', () => {
  const reason = (s: GameState, country = 'north', command: IntegrationCommand = integrate) =>
    commandRefusal(s, rules, country, command)
  expect(reason(ready(), 'south')?.reason).toBe('ui.integration.refusal.notYours')
  expect(reason(ready(), 'north', { type: 'integrateProvince', province: 'a' })?.reason).toBe(
    'ui.integration.refusal.core',
  )
  const early = { ...ready(), day: ready().day - 30 }
  expect(reason(early)).toEqual({
    reason: 'ui.integration.refusal.tooSoon',
    params: { days: '30' },
  })
  expect(reason(ready(74))?.reason).toBe('ui.event.needGold')
  expect(reason(withProvince(ready(), 'c', { occupier: 'south' }))?.reason).toBe(
    'ui.integration.refusal.occupied',
  )
  expect(reason(setRevolt(ready(), 'c'))?.reason).toBe('ui.integration.refusal.inRevolt')
  expect(reason(started())?.reason).toBe('ui.integration.refusal.running')
  expect(reason(ready(75))).toBeNull()
})

test('each free day counts; it completes on its last day, a core with a notice', () => {
  const total = monthsToDays(rules, 18)
  const before = days(started(), total - 1)
  expect(before.provinces.c!.conquest!.integration!.days).toBe(total - 1)
  expect(notices(before)).toHaveLength(0)
  const done = days(before, 1)
  expect(done.provinces.c!.conquest).toBeNull()
  expect(notices(done)).toHaveLength(1)
  expect(notices(done)[0]).toMatchObject({ notice: 'integrated', country: 'north', province: 'c' })
})

test('it pauses while the province is occupied or in revolt', () => {
  let s = days(started(), 5)
  s = days(withProvince(s, 'c', { occupier: 'south' }), 10)
  expect(integrationPaused(s, 'c')).toBe('occupied')
  expect(s.provinces.c!.conquest!.integration!.days).toBe(5)
  s = days(setRevolt(withProvince(s, 'c', { occupier: null }), 'c'), 10)
  expect(integrationPaused(s, 'c')).toBe('revolt')
  expect(s.provinces.c!.conquest!.integration!.days).toBe(5)
  s = days(setRevolt(s, 'c', false), 3)
  expect(integrationPaused(s, 'c')).toBeNull()
  expect(s.provinces.c!.conquest!.integration!.days).toBe(8)
})

test('due on a day it is occupied, it waits for the first free day', () => {
  const total = monthsToDays(rules, 18)
  let s = days(started(), total - 1)
  s = days(withProvince(s, 'c', { occupier: 'south' }), 20)
  expect(s.provinces.c!.conquest!.integration!.days).toBe(total - 1)
  expect(notices(s)).toHaveLength(0)
  s = days(withProvince(s, 'c', { occupier: null }), 1)
  expect(s.provinces.c!.conquest).toBeNull()
  expect(notices(s)).toHaveLength(1)
})

test('the player cancels it with no refund; cancelling nothing is refused', () => {
  const s = days(started(), 40)
  const result = applyCommand(s, rules, 'north', cancel)
  if (!result.ok) throw new Error(result.refusal.reason)
  expect(result.state.provinces.c!.conquest!.integration).toBeNull()
  expect(result.state.countries.north!.stock.gold).toBe(fixed(25))
  expect(commandRefusal(result.state, rules, 'north', cancel)?.reason).toBe(
    'ui.integration.refusal.notRunning',
  )
  expect(commandRefusal(s, rules, 'south', cancel)?.reason).toBe('ui.integration.refusal.notYours')
})

test('made a core another way, it ends with no notice and no refund', () => {
  const none: EventTargets = {
    province: null,
    building: null,
    advisorType: null,
    advisor: null,
    person: null,
    subject: null,
    matches: [],
  }
  const s = days(started(), 40)
  const cored = applyEffects(s, rules, 'north', none, [{ kind: 'cores', region: 'east' }], {
    from: 'event',
    id: 'test',
  }).state
  expect(cored.provinces.c!.conquest).toBeNull()
  const after = days(cored, 5)
  expect(notices(after)).toHaveLength(0)
  expect(after.countries.north!.stock.gold).toBe(fixed(25))
})

test('months done count whole months of progress', () => {
  const at = (d: number) => integrationMonthsDone(rules, { gold: 75, months: 18, days: d })
  expect(at(0)).toBe(0)
  expect(at(monthsToDays(rules, 7))).toBe(7)
  expect(at(monthsToDays(rules, 7) - 1)).toBe(6)
  expect(at(monthsToDays(rules, 30))).toBe(18)
})

test('with the Exiles wait at 0, a conquest there can start integrating the day it is taken', () => {
  let s = start()
  s = {
    ...s,
    countries: { ...s.countries, north: { ...s.countries.north!, coreTimes: { east: 0 } } },
  }
  s = setStock(cedeProvince(s, rules, 'c', 'north'), 'north', 'gold', fixed(100))
  expect(commandRefusal(s, rules, 'north', integrate)).toBeNull()
})
