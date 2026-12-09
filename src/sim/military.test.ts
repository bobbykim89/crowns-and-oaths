import { expect, test } from 'vitest'
import { applyCommand, type Command } from './commands'
import { fixed, ONE, roundDiv } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { armiesOf, maxMorale, trainingDays, type Army, type Regiment } from './military'
import {
  onNextFirst,
  treaty,
  withRules,
  withTreaty,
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

let nextRegiment = 1
const regiment = (unit: string, soldiers = 1000): Regiment => ({
  id: `regiment-t${nextRegiment++}`,
  unit,
  soldiers: fixed(soldiers),
  mercenary: null,
})
/** `state` with an army of `units` standing in `province`, full of morale. */
const withArmy = (
  state: GameState,
  id: string,
  units: string[],
  province = 'a',
  extra: Partial<Army> = {},
): GameState => {
  const base: Army = {
    id,
    country: 'north',
    number: Number(id.replace(/\D/g, '')) || 1,
    province,
    regiments: units.map((u) => regiment(u)),
    commander: null,
    morale: 0,
    path: [],
    progress: 0,
    ...extra,
  }
  const army = { ...base, morale: maxMorale(rules, base) }
  // IDs the game hands out later start past this one.
  const nextId = Math.max(state.military.nextId, base.number + 1)
  return {
    ...state,
    military: { ...state.military, armies: { ...state.military.armies, [id]: army }, nextId },
  }
}
const armyIn = (state: GameState, id: string) => state.military.armies[id]!

test('a moving army enters each province when its days are done and stops at the end', () => {
  // a → b (hills: 15 days) → e (plains: 10 days).
  const moving = ok(withArmy(game(), 'army-1', ['spear']), {
    type: 'moveArmy',
    army: 'army-1',
    to: 'e',
  })
  expect(armyIn(moving, 'army-1')).toMatchObject({ province: 'a', path: ['b', 'e'], progress: 0 })
  expect(armyIn(runDays(moving, 14), 'army-1')).toMatchObject({ province: 'a', progress: 14 })
  expect(armyIn(runDays(moving, 15), 'army-1')).toMatchObject({
    province: 'b',
    path: ['e'],
    progress: 0,
  })
  expect(armyIn(runDays(moving, 25), 'army-1')).toMatchObject({
    province: 'e',
    path: [],
    progress: 0,
  })
  expect(armyIn(runDays(moving, 40), 'army-1')).toMatchObject({ province: 'e', path: [] })
})

test('every impossible move is refused and changes nothing', () => {
  const island = withRules((r) => {
    r.provinces.push({
      key: 'g',
      terrain: 'plains',
      features: [],
      owner: null,
      capital: false,
      region: 'east',
      neighbors: [],
      waters: [],
    })
    r.start.population.g = 100
  })
  const g = withArmy(
    withArmy(newGame(island, 1, 'north'), 'army-1', ['spear']),
    'army-2',
    ['spear'],
    'c',
    { country: 'south' },
  )
  const move = (army: string, to: string) => refusal(g, { type: 'moveArmy', army, to }, island)
  expect(move('army-1', 'a')?.reason).toBe('ui.military.refusal.alreadyThere')
  expect(move('army-1', 'g')?.reason).toBe('ui.military.refusal.noLandPath')
  expect(move('army-1', 'zz')?.reason).toBe('ui.military.refusal.noLandPath')
  expect(move('army-1', 'c')).toEqual({
    reason: 'ui.military.refusal.closed',
    params: { province: 'c' },
  })
  expect(move('army-2', 'd')?.reason).toBe('ui.military.refusal.notYourArmy')
  expect(move('army-9', 'd')?.reason).toBe('ui.military.refusal.notYourArmy')
  expect(armyIn(g, 'army-1').path).toEqual([])
})

test('a new move replaces the order, keeping the days spent if the next province is the same', () => {
  const moving = runDays(
    ok(withArmy(game(), 'army-1', ['spear']), { type: 'moveArmy', army: 'army-1', to: 'e' }),
    5,
  )
  const same = ok(moving, { type: 'moveArmy', army: 'army-1', to: 'b' })
  expect(armyIn(same, 'army-1')).toMatchObject({ path: ['b'], progress: 5 })
  const other = ok(moving, { type: 'moveArmy', army: 'army-1', to: 'd' })
  expect(armyIn(other, 'army-1')).toMatchObject({ path: ['d'], progress: 0 })
})

test('stop lets the army finish the step it is on', () => {
  const moving = runDays(
    ok(withArmy(game(), 'army-1', ['spear']), { type: 'moveArmy', army: 'army-1', to: 'e' }),
    5,
  )
  const stopped = ok(moving, { type: 'stopArmy', army: 'army-1' })
  expect(armyIn(stopped, 'army-1')).toMatchObject({ province: 'a', path: ['b'], progress: 5 })
  expect(armyIn(runDays(stopped, 10), 'army-1')).toMatchObject({ province: 'b', path: [] })
  expect(
    refusal(withArmy(game(), 'army-1', ['spear']), { type: 'stopArmy', army: 'army-1' })?.reason,
  ).toBe('ui.military.refusal.notMoving')
})

test('merge gathers idle armies in the province into the selected one', () => {
  let g = withArmy(game(), 'army-1', ['spear'], 'a', { commander: 'commander-1' })
  g = withArmy(g, 'army-2', ['levy', 'levy'], 'a', { commander: 'commander-2' })
  g = withArmy(g, 'army-3', ['knight'], 'a', { path: ['b'] })
  g = withArmy(g, 'army-4', ['knight'], 'b')
  const merged = ok(g, { type: 'mergeArmies', army: 'army-1' })
  expect(armyIn(merged, 'army-1').regiments.map((r) => r.unit)).toEqual(['spear', 'levy', 'levy'])
  expect(armyIn(merged, 'army-1').commander).toBe('commander-1')
  expect(merged.military.armies['army-2']).toBeUndefined()
  expect(Object.values(merged.military.armies).some((a) => a.commander === 'commander-2')).toBe(
    false,
  )
  expect(armyIn(merged, 'army-3').regiments).toHaveLength(1)
  expect(armyIn(merged, 'army-4').regiments).toHaveLength(1)
  expect(armyIn(merged, 'army-1').morale).toBe(maxMorale(rules, armyIn(merged, 'army-1')))
  expect(refusal(merged, { type: 'mergeArmies', army: 'army-1' })?.reason).toBe(
    'ui.military.refusal.nothingToMerge',
  )
})

test('split alternates regiments by unit into a new army', () => {
  const g = withArmy(game(), 'army-1', ['knight', 'levy', 'spear', 'levy', 'spear'])
  const split = ok(g, { type: 'splitArmy', army: 'army-1' })
  const [first, second] = armiesOf(split, 'north')
  expect(first!.regiments.map((r) => r.unit)).toEqual(['levy', 'spear', 'knight'])
  expect(second).toMatchObject({ number: 2, province: 'a', path: [], commander: null })
  expect(second!.regiments.map((r) => r.unit)).toEqual(['levy', 'spear'])
  expect(second!.morale).toBe(maxMorale(rules, second!))
  expect(
    refusal(withArmy(game(), 'army-1', ['levy']), { type: 'splitArmy', army: 'army-1' })?.reason,
  ).toBe('ui.military.refusal.tooSmallToSplit')
})

test('disband returns soldiers to the pool and frees the commander', () => {
  const max = fixed(north(game()).manpower)
  const g = withPool(
    withArmy(game(), 'army-1', ['levy', 'spear'], 'a', { commander: 'commander-1' }),
    'north',
    max - fixed(5000),
  )
  const disbanded = ok(g, { type: 'disbandArmy', army: 'army-1' })
  expect(disbanded.military.armies['army-1']).toBeUndefined()
  expect(north(disbanded).manpowerPool).toBe(max - fixed(3000))
  expect(north(disbanded).month.manpower.disbanded).toBe(fixed(2000))
  // Never past the maximum: only what fits comes back.
  const nearlyFull = ok(withPool(g, 'north', max - fixed(500)), {
    type: 'disbandArmy',
    army: 'army-1',
  })
  expect(north(nearlyFull).manpowerPool).toBe(max)
  expect(north(nearlyFull).month.manpower.disbanded).toBe(fixed(500))
})

test('an army left on land it may no longer enter goes home to its nearest own province', () => {
  const allied = withTreaty(game(), treaty('alliance', 'north', 'south', game().day))
  const standing = withArmy(allied, 'army-1', ['spear'], 'c', { path: [] })
  expect(armyIn(runDays(standing, 1), 'army-1').province).toBe('c')
  const ended = { ...standing, diplomacy: { ...standing.diplomacy, treaties: [] } }
  expect(armyIn(runDays(ended, 1), 'army-1')).toMatchObject({
    province: 'a',
    path: [],
    progress: 0,
  })
})
