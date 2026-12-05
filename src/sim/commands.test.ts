import { expect, test } from 'vitest'
import {
  applyCommand,
  commandCost,
  commandRefusal,
  type BuildCommand,
  type Command,
} from './commands'
import { ledgerChange } from './economy-state'
import { fixed, mul } from './fixed'
import { newGame, type GameState } from './game'
import { provinceOutput } from './province-output'
import {
  normal,
  runDays,
  setConstruction,
  setRevolt,
  setStock,
  testRules,
  withBuildings,
} from './test-rules'

// North owns a (the level-5 capital with a palace), b (level-1 hills with minerals) and e (a cold shore);
// c is south's; d is unowned.
const g = () => normal(newGame(testRules(), 1))
const refusal = (s: GameState, c: Command) => commandRefusal(s, testRules(), 'north', c)
const build = (province: string, building: string): BuildCommand => ({
  type: 'build',
  province,
  building,
})
const raise = (province: string): BuildCommand => ({ type: 'raiseInfrastructure', province })

test('building pays gold and goods at once and starts the construction', () => {
  const r = applyCommand(g(), testRules(), 'north', build('a', 'farm'))
  if (!r.ok) throw new Error(r.refusal.reason)
  const north = r.state.countries.north!
  expect(north.stock.gold).toBe(fixed(50))
  expect(north.stock.goods).toBe(fixed(60))
  expect(north.month.gold.construction).toBe(-fixed(50))
  expect(north.month.goods.construction).toBe(-fixed(40))
  expect(r.state.provinces.a!.construction).toEqual({
    kind: 'building',
    building: 'farm',
    progress: 0,
  })
  expect(r.state.provinces.a!.buildings).toEqual(['royal_palace'])
})

test('raising infrastructure costs 50 gold and 20 goods times the new level', () => {
  const r = applyCommand(g(), testRules(), 'north', raise('b'))
  if (!r.ok) throw new Error(r.refusal.reason)
  expect(r.state.countries.north!.stock.gold).toBe(0) // 100 − 50 × 2
  expect(r.state.countries.north!.stock.goods).toBe(fixed(60)) // 100 − 20 × 2
  expect(r.state.provinces.b!.construction).toEqual({ kind: 'infrastructure', progress: 0 })
  expect(commandCost(g(), testRules(), raise('b'))).toEqual({
    gold: fixed(100),
    goods: fixed(40),
    days: 180,
  })
})

test('each refusal names its reason', () => {
  expect(refusal(g(), build('c', 'farm'))?.reason).toBe('ui.build.notYours')
  expect(refusal(g(), build('d', 'farm'))?.reason).toBe('ui.build.notYours')
  expect(refusal(g(), build('no_such', 'farm'))?.reason).toBe('ui.build.notYours')
  expect(refusal(g(), build('a', 'castle'))?.reason).toBe('ui.build.unknown')
  expect(refusal(g(), build('e', 'farm'))).toEqual({
    reason: 'ui.build.notFeature',
    params: { feature: 'shore' },
  })
  expect(refusal(g(), build('b', 'royal_palace'))?.reason).toBe('ui.build.needsCapital')
  expect(refusal(g(), build('a', 'royal_palace'))?.reason).toBe('ui.build.alreadyBuilt')
  const busy = setConstruction(g(), 'a', { kind: 'infrastructure', progress: 0 })
  expect(refusal(busy, build('a', 'farm'))?.reason).toBe('ui.build.busy')
  const busyB = setConstruction(g(), 'b', { kind: 'building', building: 'mine', progress: 0 })
  expect(refusal(busyB, raise('b'))?.reason).toBe('ui.build.busy')
  const full = withBuildings(g(), 'b', ['workshop', 'workshop', 'workshop', 'workshop'])
  expect(refusal(full, build('b', 'workshop'))?.reason).toBe('ui.build.noSlot')
  expect(refusal(g(), raise('a'))?.reason).toBe('ui.build.maxInfrastructure')
  expect(refusal(setStock(g(), 'north', 'goods', 0), build('a', 'farm'))?.reason).toBe(
    'ui.build.needGoods',
  )
})

test('exactly the cost is enough; a millionth less is not', () => {
  expect(refusal(setStock(g(), 'north', 'gold', fixed(50)), build('a', 'farm'))).toBeNull()
  expect(refusal(setStock(g(), 'north', 'gold', fixed(50) - 1), build('a', 'farm'))?.reason).toBe(
    'ui.build.needGold',
  )
})

test('a refused command leaves the state as it was', () => {
  const s = g()
  const r = applyCommand(s, testRules(), 'north', build('c', 'farm'))
  expect(r).toEqual({ ok: false, refusal: { reason: 'ui.build.notYours', params: {} } })
  expect(s).toEqual(g())
})

test("a build paid mid-month still adds up in the month's lines", () => {
  const start = g()
  const r = applyCommand(runDays(start, 4), testRules(), 'north', build('a', 'farm'))
  if (!r.ok) throw new Error(r.refusal.reason)
  const after = runDays(r.state, 27) // to 1 February
  const north = after.countries.north!
  for (const stock of ['gold', 'goods'] as const) {
    expect(ledgerChange(north.lastMonth!, stock)).toBe(
      north.stock[stock] - start.countries.north!.stock[stock],
    )
  }
})

test('at the highest level, Raise says so even while something is being built', () => {
  const busy = setConstruction(g(), 'a', { kind: 'building', building: 'farm', progress: 0 })
  expect(refusal(busy, raise('a'))?.reason).toBe('ui.build.maxInfrastructure')
})

test('nothing can be built or raised in a province in revolt', () => {
  const s = setRevolt(g(), 'b')
  expect(refusal(s, build('b', 'patrol_office'))?.reason).toBe('ui.build.inRevolt')
  expect(refusal(s, raise('b'))?.reason).toBe('ui.build.inRevolt')
  expect(refusal(s, build('c', 'farm'))?.reason).toBe('ui.build.notYours')
})

test('setting the tax level applies at once, and tax follows from the next day', () => {
  const s = g()
  const r = applyCommand(s, testRules(), 'north', { type: 'setTaxLevel', level: 'high' })
  if (!r.ok) throw new Error(r.refusal.reason)
  expect(r.state.countries.north!.taxLevel).toBe('high')
  expect(r.state.countries.north!.stock).toEqual(s.countries.north!.stock)
  const day = runDays(r.state, 1).countries.north!.month.gold.tax
  const moderate = ['a', 'b', 'e'].map((k) => provinceOutput(s, testRules(), k).tax)
  expect(day).toBe(moderate.reduce((sum, t) => sum + mul(t, fixed(1.2)), 0))
})

test('an unknown tax level is refused, and so is a country not in the game', () => {
  expect(refusal(g(), { type: 'setTaxLevel', level: 'crushing' })?.reason).toBe('ui.tax.unknown')
  expect(
    commandRefusal(g(), testRules(), 'nobody', { type: 'setTaxLevel', level: 'high' })?.reason,
  ).toBe('ui.build.notYours')
  expect(refusal(g(), { type: 'setTaxLevel', level: 'moderate' })).toBeNull()
})
