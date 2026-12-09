import { expect, test } from 'vitest'
import { applyCommand, type Command } from './commands'
import { fixed, ONE, roundDiv } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { armiesOf, maxMorale, trainingDays, type Army } from './military'
import {
  onNextFirst,
  runDays,
  setRevolt,
  setStability,
  setStock,
  testRules,
  withBuildings,
  withHarbour,
} from './test-rules'

const rules = testRules()
const game = (r: GameRules = rules) => newGame(r, 1, 'north')

const withPool = (state: GameState, country: string, pool: number): GameState => ({
  ...state,
  countries: {
    ...state.countries,
    [country]: { ...state.countries[country]!, manpowerPool: pool },
  },
})
/** North with plenty of everything a regiment costs. */
const rich = (state: GameState = game(), country = 'north'): GameState =>
  withPool(
    setStock(setStock(state, country, 'gold', fixed(1000)), country, 'equipment', fixed(1000)),
    country,
    fixed(100_000),
  )

const ok = (state: GameState, command: Command, r: GameRules = rules, country = 'north') => {
  const result = applyCommand(state, r, country, command)
  if (!result.ok) throw new Error(`refused: ${result.refusal.reason}`)
  return result.state
}
const refusal = (state: GameState, command: Command, r: GameRules = rules, country = 'north') => {
  const result = applyCommand(state, r, country, command)
  return result.ok ? null : result.refusal
}
const recruit = (unit: string, province = 'a'): Command => ({ type: 'recruit', province, unit })
const north = (state: GameState) => state.countries.north!
/** The last day of the month, so the next day is a 1st. */
const eveOfFirst = (state: GameState) => {
  const first = onNextFirst(state, rules)
  return { ...first, day: first.day - 1 }
}

test('recruiting pays gold, equipment and 1,000 manpower at once and starts training', () => {
  const before = rich()
  const after = ok(before, recruit('knight'))
  expect(north(after).stock.gold).toBe(north(before).stock.gold - fixed(60))
  expect(north(after).stock.equipment).toBe(north(before).stock.equipment - fixed(15))
  expect(north(after).manpowerPool).toBe(north(before).manpowerPool - fixed(1000))
  expect(north(after).month.gold.recruiting).toBe(-fixed(60))
  expect(north(after).month.equipment.recruiting).toBe(-fixed(15))
  expect(north(after).month.manpower.recruiting).toBe(-fixed(1000))
  expect(after.military.training).toEqual([
    { id: expect.any(String), country: 'north', province: 'a', unit: 'knight', daysLeft: 240 },
  ])
})

test('recruiting with exactly enough leaves nothing; a millionth short is refused', () => {
  const exact = withPool(
    setStock(setStock(game(), 'north', 'gold', fixed(60)), 'north', 'equipment', fixed(15)),
    'north',
    fixed(1000),
  )
  const after = ok(exact, recruit('knight'))
  expect([
    north(after).stock.gold,
    north(after).stock.equipment,
    north(after).manpowerPool,
  ]).toEqual([0, 0, 0])
  expect(refusal(setStock(exact, 'north', 'gold', fixed(60) - 1), recruit('knight'))?.reason).toBe(
    'ui.military.refusal.gold',
  )
  expect(
    refusal(setStock(exact, 'north', 'equipment', fixed(15) - 1), recruit('knight'))?.reason,
  ).toBe('ui.military.refusal.equipment')
  expect(refusal(withPool(exact, 'north', fixed(1000) - 1), recruit('knight'))?.reason).toBe(
    'ui.military.refusal.manpower',
  )
})

test('a refused recruit says why and changes nothing', () => {
  const g = rich()
  const reason = (state: GameState, command: Command) => {
    const result = applyCommand(state, rules, 'north', command)
    if (result.ok) throw new Error('expected a refusal')
    return result.refusal.reason
  }
  expect(reason(g, recruit('levy', 'c'))).toBe('ui.military.refusal.notOwned')
  expect(reason(g, recruit('levy', 'd'))).toBe('ui.military.refusal.notOwned')
  expect(reason(g, recruit('levy', 'nowhere'))).toBe('ui.military.refusal.notOwned')
  expect(reason(setRevolt(g, 'a'), recruit('levy'))).toBe('ui.military.refusal.inRevolt')
  expect(reason(g, recruit('siege'))).toBe('ui.military.refusal.notInRoster')
  expect(reason(g, recruit('dragon'))).toBe('ui.military.refusal.notInRoster')
  expect(reason(g, recruit('sellsword'))).toBe('ui.military.refusal.mercenary')
  expect(reason(setStock(g, 'north', 'gold', 0), recruit('levy'))).toBe('ui.military.refusal.gold')
  expect(reason(withPool(g, 'north', 0), recruit('levy'))).toBe('ui.military.refusal.manpower')
  expect(reason(setStock(g, 'north', 'equipment', 0), recruit('knight'))).toBe(
    'ui.military.refusal.equipment',
  )
  // Nothing changed: the same state recruits normally.
  expect(ok(g, recruit('levy')).military.training).toHaveLength(1)
  expect(g.military.training).toHaveLength(0)
})

test('a barrack cuts infantry training by 20%, a stable cavalry', () => {
  const g = game()
  expect(trainingDays(g, rules, 'a', 'spear')).toBe(90)
  expect(trainingDays(withBuildings(g, 'a', ['barrack']), rules, 'a', 'spear')).toBe(72)
  expect(trainingDays(withBuildings(g, 'a', ['barrack']), rules, 'a', 'knight')).toBe(240)
  expect(trainingDays(withBuildings(g, 'a', ['stable']), rules, 'a', 'knight')).toBe(192)
  expect(trainingDays(withBuildings(g, 'a', ['stable']), rules, 'a', 'levy')).toBe(30)
  // 30 days less 20% is 24; the training that starts takes the cut days.
  const after = ok(rich(withBuildings(g, 'a', ['barrack'])), recruit('levy'))
  expect(after.military.training[0]!.daysLeft).toBe(24)
})

test('siege needs an active route with a country of its roster', () => {
  const r = withHarbour()
  const g = rich(newGame(r, 1, 'north'), 'east')
  const siege = recruit('siege', 'f')
  expect(refusal(g, siege, r, 'east')).toEqual({
    reason: 'ui.military.refusal.needsRoute',
    params: { roster: 'test' },
  })
  const open: Command = { type: 'openRoute', partner: 'north', good: 'goods', direction: 'buy' }
  const routed = ok(g, open, r, 'east')
  expect(routed.trade.routes).toHaveLength(1)
  expect(refusal(routed, siege, r, 'east')).toBeNull()
})

test('a trained regiment joins the idle army there, or forms Army N', () => {
  const g = ok(rich(), recruit('levy'))
  expect(armiesOf(runDays(g, 29), 'north')).toEqual([])
  const formed = runDays(g, 30)
  const [first] = armiesOf(formed, 'north')
  expect(first).toMatchObject({ country: 'north', number: 1, province: 'a', path: [] })
  expect(first!.regiments).toEqual([
    { id: expect.any(String), unit: 'levy', soldiers: fixed(1000), mercenary: null },
  ])
  expect(first!.morale).toBe(maxMorale(rules, first!))
  expect(first!.morale).toBe(fixed(10))
  expect(formed.military.training).toEqual([])

  const joined = runDays(ok(formed, recruit('levy')), 30)
  expect(armiesOf(joined, 'north')).toHaveLength(1)
  expect(armiesOf(joined, 'north')[0]!.regiments).toHaveLength(2)

  const second = runDays(ok(joined, recruit('levy', 'b')), 30)
  expect(armiesOf(second, 'north').map((a) => [a.number, a.province])).toEqual([
    [1, 'a'],
    [2, 'b'],
  ])
  // Army 1 gone: its number is free again.
  const armies = { ...second.military.armies }
  delete armies[armiesOf(second, 'north')[0]!.id]
  const freed = { ...second, military: { ...second.military, armies } }
  const reused = runDays(ok(freed, recruit('levy', 'e')), 30)
  expect(armiesOf(reused, 'north').map((a) => [a.number, a.province])).toEqual([
    [1, 'e'],
    [2, 'b'],
  ])
})

test('a trained regiment never joins an army on the move', () => {
  const formed = runDays(ok(rich(), recruit('levy')), 30)
  const army = armiesOf(formed, 'north')[0]!
  const moving: Army = { ...army, path: ['b'] }
  const marching = {
    ...formed,
    military: { ...formed.military, armies: { ...formed.military.armies, [army.id]: moving } },
  }
  // Recruited while the army waits a day before it moves on: here it never moves, the path stays.
  const after = runDays(ok(marching, recruit('levy')), 30, rules)
  const inA = armiesOf(after, 'north').filter((a) => a.province === 'a' && a.path.length === 0)
  expect(inA).toHaveLength(1)
  expect(inA[0]!.number).toBe(2)
  expect(inA[0]!.regiments).toHaveLength(1)
})

test('cancelling training refunds gold, equipment and manpower', () => {
  const before = rich()
  const started = ok(before, recruit('knight'))
  const training = started.military.training[0]!.id
  const cancelled = ok(started, { type: 'cancelTraining', training })
  expect(cancelled.military.training).toEqual([])
  expect(north(cancelled).stock).toEqual(north(before).stock)
  expect(north(cancelled).manpowerPool).toBe(north(before).manpowerPool)
  expect(north(cancelled).month.gold.recruiting).toBe(0)
  expect(north(cancelled).month.equipment.recruiting).toBe(0)
  expect(north(cancelled).month.manpower.recruiting).toBe(0)
  expect(refusal(cancelled, { type: 'cancelTraining', training })?.reason).toBe(
    'ui.military.refusal.noTraining',
  )
  // Someone else's training is not yours to cancel.
  expect(refusal(started, { type: 'cancelTraining', training }, rules, 'south')?.reason).toBe(
    'ui.military.refusal.noTraining',
  )
})

test('the pool refills 1/120 of the maximum on the 1st and never passes it', () => {
  const empty = withPool(eveOfFirst(game()), 'north', 0)
  const refilled = advanceDay(empty, rules)
  const max = north(refilled).manpower
  expect(max).toBeGreaterThan(0)
  expect(north(refilled).manpowerPool).toBe(roundDiv(max * ONE, 120))
  expect(north(refilled).month.manpower.refill).toBe(roundDiv(max * ONE, 120))
  // The maximum that 1st brings, then a pool a millionth under it.
  const max1st = north(advanceDay(eveOfFirst(game()), rules)).manpower
  const nearlyFull = withPool(eveOfFirst(game()), 'north', fixed(max1st) - 1)
  const capped = advanceDay(nearlyFull, rules)
  expect(north(capped).manpower).toBe(max1st)
  expect(north(capped).manpowerPool).toBe(fixed(north(capped).manpower))
  expect(north(capped).month.manpower.refill).toBe(1)
})

test('the pool starts full and is cut to a lower maximum', () => {
  const g = game()
  expect(north(g).manpowerPool).toBe(fixed(north(g).manpower))
  const after = advanceDay(setStability(eveOfFirst(g), 'north', 0), rules)
  expect(north(after).manpower).toBeLessThan(north(g).manpower)
  expect(north(after).manpowerPool).toBe(fixed(north(after).manpower))
})
