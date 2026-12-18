import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { fixed, newGame } from '../sim'
import { normal, testRules, withRules } from '../sim/test-rules'
import { GameClock } from './game-clock'
import type { Speed } from './ui-state'

const { rules: RULES, speeds } = await loadBaseContent()
const clock = () => new GameClock(RULES, speeds, newGame(RULES, 1))

/** Runs `n` frames of 1/60 s at `speed` and returns the days they ran. */
function frames(c: GameClock, n: number, speed: Speed): number {
  let days = 0
  for (let i = 0; i < n; i++) days += c.tick(1 / 60, true, speed)
  return days
}

test('x1 runs one day in two seconds of frames', () => {
  const c = clock()
  expect(frames(c, 119, 1)).toBe(0)
  expect(frames(c, 1, 1)).toBe(1)
})

test('x5 runs ten days in one second', () => {
  expect(frames(clock(), 60, 5)).toBe(10)
})

test('nothing runs while held, and the partial day is kept', () => {
  const c = clock()
  frames(c, 60, 1) // half a day
  expect(c.tick(10, false, 1)).toBe(0)
  expect(frames(c, 60, 1)).toBe(1) // the other half completes it
})

test('changing speed keeps the partial day', () => {
  const c = clock()
  frames(c, 60, 1) // 1 s at x1: half a day
  expect(c.tick(0.04, true, 5)).toBe(0) // +0.4 day: 0.9
  expect(c.tick(0.02, true, 5)).toBe(1) // +0.2 day: 1.1, so one day runs
})

test('a long frame runs at most a quarter second of time', () => {
  expect(clock().tick(5, true, 5)).toBe(2) // 0.25 s × 10 days/s = 2.5 → 2 days, 0.5 carried
})

test('the clock advances its state by the days it ran', () => {
  const c = clock()
  frames(c, 60, 5)
  expect(c.state.day).toBe(newGame(RULES, 1).day + 10)
})

test('a command applies at once, even with no frame run', () => {
  const c = new GameClock(testRules(), speeds, normal(newGame(testRules(), 1)))
  const r = c.apply('north', { type: 'build', province: 'a', building: 'farm' })
  expect(r.ok).toBe(true)
  expect(c.state.countries.north!.stock.gold).toBe(fixed(50))
  expect(c.state.provinces.a!.construction).not.toBeNull()
})

test('a refused command leaves the state alone', () => {
  const c = new GameClock(testRules(), speeds, normal(newGame(testRules(), 1)))
  const before = c.state
  const r = c.apply('north', { type: 'build', province: 'c', building: 'farm' })
  expect(r).toEqual({ ok: false, refusal: { reason: 'ui.build.notYours', params: {} } })
  expect(c.state).toBe(before)
})

test('an event that fires mid-frame stops the days after it, and the clock holds until it is answered', () => {
  const rules = withRules((r) => {
    r.events.oneInDays = 1
  })
  const c = new GameClock(rules, speeds, normal(newGame(rules, 1, 'north')))
  // x5 for a quarter second is two and a half days, but the event on the first stops the rest.
  expect(c.tick(0.25, true, 5)).toBe(1)
  expect(c.state.countries.north!.pending).toHaveLength(1)
  expect(c.tick(0.25, true, 5)).toBe(0)
  const waiting = c.state.countries.north!.pending[0]!
  if (waiting.kind !== 'event') throw new Error('expected an event')
  const answered = c.apply('north', {
    type: 'answerEvent',
    instance: waiting.instance,
    option: rules.events.events.find((e) => e.id === waiting.event)!.defaultOption,
  })
  expect(answered.ok).toBe(true)
  expect(c.tick(0.25, true, 5)).toBeGreaterThan(0)
})

test('the transform edits the game in place, for the e2e hook', () => {
  const c = clock()
  const before = c.state.day
  c.transform((s) => ({ ...s, day: s.day + 3 }))
  expect(c.state.day).toBe(before + 3)
})

test("the clock doesn't run while the campaign holds it", () => {
  const s = newGame(RULES, 1, 'seirone')
  const c = new GameClock(RULES, speeds, { ...s, campaign: { fallen: false, yearEnd: 'asking' } })
  expect(c.held).toBe(true)
  expect(c.tick(0.25, true, 5)).toBe(0)
  const fallen = new GameClock(RULES, speeds, {
    ...s,
    campaign: { fallen: true, yearEnd: 'ahead' },
  })
  expect(fallen.held).toBe(true)
  expect(fallen.tick(0.25, true, 5)).toBe(0)
})

test("the clock doesn't run while the player owes terms to an enemy that capitulated", () => {
  const s = newGame(RULES, 1, 'seirone')
  const war = {
    id: 'war-1',
    attacker: 'seirone',
    defender: 'aidmir',
    sides: { attackers: ['seirone'], defenders: ['aidmir'] },
    since: s.day,
    claimed: false,
    battles: 0,
    calm: { points: 0, since: s.day },
    captives: [],
    offerAfter: {},
    capitulated: 'defenders' as const,
  }
  const c = new GameClock(RULES, speeds, { ...s, war: { ...s.war, wars: [war] } })
  expect(c.held).toBe(true)
  expect(c.tick(0.25, true, 5)).toBe(0)
})
