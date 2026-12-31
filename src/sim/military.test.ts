import { expect, test } from 'vitest'
import { applyCommand, type Command } from './commands'
import { fixed, ONE, roundDiv } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import {
  armiesOf,
  armyUpkeep,
  foodShort,
  maxMorale,
  moraleShare,
  recruitCost,
  soldierFood,
  soldiersOf,
  supplyLimit,
  trainingDays,
  REBELS,
  type Army,
  type Regiment,
} from './military'
import { emptyLedger, foodDemand, ledgerChange } from './economy-state'
import { mul, percent, ratio } from './fixed'
import {
  withProvince,
  addArmy,
  addBattle,
  addCommander,
  onlyArmies,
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
  withResearchBonuses,
  regionalRules,
  withRegionValue,
  federationRules,
  withMeter,
  withWar,
  withHeritage,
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
/** North at war with south: base units (levies) can be raised. */
const war = (state: GameState) => withWar(state, ['north'], ['south'])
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
  const g = war(rich())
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
  const after = ok(war(rich(withBuildings(g, 'a', ['barrack']))), recruit('levy'))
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
  const g = ok(war(rich()), recruit('levy'))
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
  // Army 1 sets out from a on a step longer than the training: it is still under way, in a, when the
  // regiment is trained there, so the regiment forms Army 2 instead of joining the march.
  const slow = {
    ...rules,
    military: { ...rules.military, movement: { ...rules.military.movement, daysBase: 1000 } },
  }
  const marching = withArmy(rich(game(slow)), 'army-1', ['spear'], 'a', {
    path: ['b'],
    progress: 1,
  })
  const after = runDays(ok(war(marching), recruit('levy'), slow), 30, slow)
  expect(armyIn(after, 'army-1')).toMatchObject({ province: 'a', path: ['b'] })
  expect(armyIn(after, 'army-1').regiments).toHaveLength(1)
  const formed = armiesOf(after, 'north').filter((a) => a.id !== 'army-1')
  expect(formed.map((a) => [a.number, a.province, a.regiments.length, a.path])).toEqual([
    [2, 'a', 1, []],
  ])
})

test('cancelling training refunds gold, equipment and manpower', () => {
  // A pool with room under its maximum for the refund.
  const before = withPool(rich(), 'north', fixed(north(rich()).manpower) - fixed(2000))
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

test('cancelling training never lifts the pool past its maximum', () => {
  const started = ok(rich(), recruit('knight'))
  const max = fixed(north(started).manpower)
  const full = withPool(started, 'north', max - fixed(400))
  const training = full.military.training[0]!.id
  const cancelled = ok(full, { type: 'cancelTraining', training })
  // Only 400 of the 1,000 fit back in the pool; gold and equipment come back in full.
  expect(north(cancelled).manpowerPool).toBe(max)
  expect(north(cancelled).month.manpower.recruiting).toBe(-fixed(600))
  expect(north(cancelled).stock).toEqual(north(rich()).stock)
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
    retreating: false,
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
    retreating: false,
  })
  expect(armyIn(runDays(moving, 25), 'army-1')).toMatchObject({
    province: 'e',
    path: [],
    progress: 0,
    retreating: false,
  })
  expect(armyIn(runDays(moving, 40), 'army-1')).toMatchObject({ province: 'e', path: [] })
})

test('every impossible move is refused and changes nothing', () => {
  const island = withRules((r) => {
    r.provinces.push({
      key: 'g',
      terrain: 'plains',
      features: [],
      region: 'east',
      neighbors: [],
      waters: [],
      seaZones: [],
      luxury: null,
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

test('merging into a marching army stops it: the merged army has no path', () => {
  let g = withArmy(game(), 'army-1', ['spear'], 'a', { path: ['b'], progress: 3 })
  g = withArmy(g, 'army-2', ['levy'], 'a')
  const merged = ok(g, { type: 'mergeArmies', army: 'army-1' })
  expect(armyIn(merged, 'army-1')).toMatchObject({ province: 'a', path: [], progress: 0 })
  expect(armyIn(merged, 'army-1').regiments).toHaveLength(2)
})

test('merging two large full armies keeps full morale and never throws', () => {
  const tens = Array.from({ length: 10 }, () => 'levy')
  let g = withArmy(game(), 'army-1', tens, 'a')
  g = withArmy(g, 'army-2', tens, 'a')
  const merged = ok(g, { type: 'mergeArmies', army: 'army-1' })
  expect(armyIn(merged, 'army-1').regiments).toHaveLength(20)
  expect(armyIn(merged, 'army-1').morale).toBe(maxMorale(rules, armyIn(merged, 'army-1')))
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

test('a split with a list takes exactly those regiments, the commander staying', () => {
  let g = addCommander(game(), 'north', 'cmd-1', 2, 2)
  g = withArmy(g, 'army-1', ['knight', 'levy', 'spear', 'levy'], 'a', { commander: 'cmd-1' })
  // Two-thirds morale, shared by both halves.
  const army = armyIn(g, 'army-1')
  g = {
    ...g,
    military: {
      ...g.military,
      armies: {
        ...g.military.armies,
        'army-1': { ...army, morale: Math.floor((army.morale * 2) / 3) },
      },
    },
  }
  const before = armyIn(g, 'army-1')
  const [r0, r1, r2, r3] = before.regiments.map((r) => r.id)
  const split = ok(g, { type: 'splitArmy', army: 'army-1', regiments: [r3!, r1!] })
  const [kept, made] = armiesOf(split, 'north')
  expect(kept!.regiments.map((r) => r.id)).toEqual([r0, r2])
  expect(kept!.commander).toBe('cmd-1')
  // In the army's order, whatever order they were ticked in.
  expect(made!.regiments.map((r) => r.id)).toEqual([r1, r3])
  expect(made).toMatchObject({ province: 'a', commander: null, path: [] })
  expect(moraleShare(rules, kept!)).toBe(moraleShare(rules, before))
  expect(moraleShare(rules, made!)).toBe(moraleShare(rules, before))
})

test('a split list is refused when empty, whole, or naming a stranger', () => {
  const g = withArmy(withArmy(game(), 'army-1', ['levy', 'spear']), 'army-2', ['knight'])
  const ids = armyIn(g, 'army-1').regiments.map((r) => r.id)
  const stranger = armyIn(g, 'army-2').regiments[0]!.id
  const cases: [readonly string[], string][] = [
    [[], 'ui.military.refusal.splitNone'],
    [ids, 'ui.military.refusal.splitAll'],
    [[ids[0]!, stranger], 'ui.military.refusal.notInArmy'],
    [[ids[0]!, 'regiment-nowhere'], 'ui.military.refusal.notInArmy'],
  ]
  for (const [regiments, reason] of cases) {
    const result = applyCommand(g, rules, 'north', { type: 'splitArmy', army: 'army-1', regiments })
    expect(result.ok ? null : result.refusal.reason).toBe(reason)
  }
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
    retreating: false,
  })
})

/** `state` with province `key` at infrastructure `level`. */
const withInfrastructure = (state: GameState, key: string, level: number): GameState => ({
  ...state,
  provinces: { ...state.provinces, [key]: { ...state.provinces[key]!, infrastructure: level } },
})
const times = (n: number, unit: string) => Array.from({ length: n }, () => unit)

test('every regiment costs its upkeep a day, as the gold line Armies', () => {
  const g = ok(withArmy(rich(), 'army-1', ['spear']), recruit('knight'))
  expect(north(runDays(g, 1)).month.gold.armies).toBe(-roundDiv(fixed(0.5), 30))
  const hired = withArmy(game(), 'army-1', [], 'a', {
    regiments: [{ ...regiment('sellsword'), mercenary: { ends: 999_999, totalDays: 0 } }],
  })
  expect(north(runDays(hired, 1)).month.gold.armies).toBe(-roundDiv(fixed(0.75), 30))
})

test("soldiers eat 0.15 food a day per 5,000, less engineers' saving", () => {
  const twelve = withArmy(game(), 'army-1', times(12, 'levy'))
  expect(soldiersOf(twelve, 'north')).toBe(fixed(12_000))
  expect(soldierFood(twelve, rules, 'north')).toBe(fixed(0.36))
  const engineered = withArmy(game(), 'army-1', [...times(10, 'levy'), 'engineer', 'engineer'])
  expect(soldierFood(engineered, rules, 'north')).toBe(fixed(0.288))
  expect(soldierFood(game(), rules, 'north')).toBe(0)
  // The day's food line.
  expect(north(runDays(twelve, 1)).month.food.armies).toBe(-fixed(0.36))
})

test('a short store is shared by people and soldiers, line by line', () => {
  const hungry = setStock(withArmy(game(), 'army-1', times(400, 'levy')), 'north', 'food', 0)
  const soldiers = soldierFood(hungry, rules, 'north')
  const people = foodDemand(hungry, rules, 'north')
  const month = north(runDays(hungry, 1)).month
  const unmet = month.foodUnmet
  expect(unmet).toBeGreaterThan(0)
  expect(month.food.eaten + month.food.armies).toBe(-(people + soldiers - unmet))
  expect(month.food.armies).toBe(-(soldiers - mul(unmet, ratio(soldiers, soldiers + people))))
})

test('the supply limit doubles at home, halves in desert and cold winters', () => {
  const g = withInfrastructure(withInfrastructure(game(), 'd', 5), 'e', 5)
  expect(supplyLimit(g, rules, 'north', 'a')).toBe(20)
  expect(supplyLimit(g, rules, 'north', 'd')).toBe(10)
  // c: south's desert at infrastructure 5, doubled at home and halved.
  expect(supplyLimit(g, rules, 'south', 'c')).toBe(10)
  expect(supplyLimit(g, rules, 'north', 'c')).toBe(5)
  // e: north's cold shore; the game starts in January.
  expect(supplyLimit(g, rules, 'north', 'e')).toBe(10)
  expect(supplyLimit({ ...g, day: g.day + 180 }, rules, 'north', 'e')).toBe(20)
})

test('an army over supply loses 1% a month for each 10% over', () => {
  // 22 regiments at a's limit of 20: 10% over, 1% a month, a 30th a day. No pool, so no refill.
  const over = withPool(withArmy(game(), 'army-1', times(22, 'levy')), 'north', 0)
  const after = armyIn(runDays(over, 1), 'army-1')
  expect(after.regiments.every((r) => r.soldiers === fixed(1000) - 333_333)).toBe(true)
  // 20 fit: no loss.
  const fits = withPool(withArmy(game(), 'army-1', times(20, 'levy')), 'north', 0)
  expect(armyIn(runDays(fits, 1), 'army-1').regiments[0]!.soldiers).toBe(fixed(1000))
  // Two armies share the limit: 11 and 11.
  const shared = withPool(
    withArmy(withArmy(game(), 'army-1', times(11, 'levy')), 'army-2', times(11, 'levy')),
    'north',
    0,
  )
  expect(armyIn(runDays(shared, 1), 'army-2').regiments[0]!.soldiers).toBe(fixed(1000) - 333_333)
})

test('armies in desert lose 1% a month; a food shortage adds 1% per 10% short', () => {
  const inDesert = withPool(
    withArmy(game(), 'army-1', ['levy'], 'c', { country: 'south' }),
    'south',
    0,
  )
  expect(armyIn(runDays(inDesert, 1), 'army-1').regiments[0]!.soldiers).toBe(fixed(1000) - 333_333)
  // Last month 25% of the food went unmet: two whole steps, +2%.
  const lastMonth = {
    ...emptyLedger(),
    food: { ...emptyLedger().food, eaten: -fixed(75) },
    foodUnmet: fixed(25),
  }
  const short = {
    ...inDesert,
    countries: { ...inDesert.countries, south: { ...inDesert.countries.south!, lastMonth } },
  }
  expect(foodShort(short, 'south')).toBe(percent(20))
  expect(foodShort(inDesert, 'south')).toBe(0)
  expect(armyIn(runDays(short, 1), 'army-1').regiments[0]!.soldiers).toBe(fixed(1000) - fixed(1))
})

test('a stack far over its supply loses at most every soldier, and never throws', () => {
  const levies = Array.from({ length: 1000 }, () => 'levy')
  const huge = withPool(withArmy(game(), 'army-1', levies, 'c', { country: 'south' }), 'south', 0)
  const regiments = armyIn(runDays(huge, 1), 'army-1').regiments
  expect(regiments[0]!.soldiers).toBeLessThan(fixed(1000))
  expect(regiments.every((r) => r.soldiers >= 0)).toBe(true)
  // It loses a third a day: within 20 days each regiment is under one soldier, and the army is gone.
  expect(runDays(huge, 20).military.armies['army-1']).toBeUndefined()
})

test('a regiment worn below one soldier is lost, and an army left with none is gone', () => {
  // No pool, so nothing refills. army-1 keeps its whole levy; army-2, led, loses its only regiment.
  let g = withPool(game(), 'north', 0)
  g = withArmy(g, 'army-1', [], 'a', { regiments: [regiment('levy', 0.9), regiment('levy')] })
  g = addCommander(g, 'north', 'commander-9', 2, 2)
  g = withArmy(g, 'army-2', [], 'b', {
    regiments: [regiment('levy', 0.4)],
    commander: 'commander-9',
  })
  const after = runDays(g, 1)
  expect(armyIn(after, 'army-1').regiments.map((r) => r.soldiers)).toEqual([fixed(1000)])
  expect(after.military.armies['army-2']).toBeUndefined()
  // Its commander is idle, still the country's.
  expect(after.military.commanders.north!.some((c) => c.id === 'commander-9')).toBe(true)
  // An army in a battle keeps its regiments: the battle decides its fate.
  const fighting = addBattle(
    withArmy(g, 'army-3', ['levy'], 'b', { country: 'south' }),
    ['army-3'],
    ['army-2'],
  )
  expect(runDays(fighting, 1).military.armies['army-2']).toBeDefined()
})

test('refill restores 10% a month at home, paid from the pool and equipment', () => {
  const g = rich()
  const pool = north(g).manpowerPool
  const equipment = north(g).stock.equipment
  const half = (unit: string) => ({ ...regiment(unit), soldiers: fixed(500) })
  const home = withArmy(g, 'army-1', [], 'a', { regiments: [half('knight')] })
  const after = runDays(home, 1)
  expect(armyIn(after, 'army-1').regiments[0]!.soldiers).toBe(fixed(500) + 3_333_333)
  expect(north(after).manpowerPool).toBe(pool - 3_333_333)
  expect(north(after).month.manpower.refilling).toBe(-3_333_333)
  expect(north(after).month.equipment.refilling).toBe(-50_000)
  expect(north(after).stock.equipment - equipment).toBe(
    north(after).month.equipment.workshops +
      north(after).month.equipment.refilling +
      north(after).month.equipment.upkeep,
  )
  // Abroad, or a mercenary: no refill.
  const abroad = withArmy(g, 'army-1', [], 'd', { regiments: [half('knight')] })
  expect(armyIn(runDays(abroad, 1), 'army-1').regiments[0]!.soldiers).toBe(fixed(500))
  const hired = withArmy(g, 'army-1', [], 'a', {
    regiments: [{ ...half('sellsword'), mercenary: { ends: 999_999, totalDays: 0 } }],
  })
  expect(armyIn(runDays(hired, 1), 'army-1').regiments[0]!.soldiers).toBe(fixed(500))
  // A full regiment takes nothing.
  const full = withArmy(g, 'army-1', ['knight'])
  expect(north(runDays(full, 1)).month.manpower.refilling).toBe(0)
})

test('refill stops at what the pool and equipment can pay', () => {
  const half = { ...regiment('knight'), soldiers: fixed(500) }
  const army = (state: GameState) => withArmy(state, 'army-1', [], 'a', { regiments: [half] })
  const onePerson = army(withPool(rich(), 'north', fixed(1)))
  const a = runDays(onePerson, 1)
  expect(armyIn(a, 'army-1').regiments[0]!.soldiers).toBe(fixed(501))
  expect(north(a).manpowerPool).toBe(0)
  // North has no workshop. The knight's day of upkeep (0.5) goes first; the hundredth of equipment left buys
  // 1000 × 0.01 ÷ 15 soldiers, no more.
  const scarce = runDays(army(setStock(rich(), 'north', 'equipment', 510_000)), 1)
  expect(armyIn(scarce, 'army-1').regiments[0]!.soldiers).toBe(fixed(500) + 666_666)
  expect(north(scarce).stock.equipment).toBe(0)
  const none = army(setStock(rich(), 'north', 'equipment', 0))
  expect(armyIn(runDays(none, 1), 'army-1').regiments[0]!.soldiers).toBe(fixed(500))
})

test('morale recovers 10% of its maximum a day at home, 5% abroad', () => {
  // withArmy sets full morale: start the army at half instead.
  const at = (province: string) => {
    const g = withArmy(game(), 'army-1', ['levy'], province)
    const half = { ...armyIn(g, 'army-1'), morale: fixed(5) }
    const start = { ...g, military: { ...g.military, armies: { 'army-1': half } } }
    return armyIn(runDays(start, 1), 'army-1').morale
  }
  expect(at('a')).toBe(fixed(6))
  expect(at('d')).toBe(fixed(5.5))
  const full = withArmy(game(), 'army-1', ['levy'])
  expect(armyIn(runDays(full, 1), 'army-1').morale).toBe(fixed(10))
})

test('a year of armies keeps every ledger adding up', () => {
  let s = withArmy(rich(), 'army-1', [...times(24, 'levy'), 'knight', 'engineer'])
  s = withArmy(s, 'army-2', times(3, 'spear'), 'c', { country: 'south' })
  s = ok(s, recruit('knight', 'b'))
  s = ok(s, { type: 'moveArmy', army: 'army-1', to: 'e' })
  type Stock = 'gold' | 'food' | 'equipment'
  const atClose = (state: GameState, id: string, stock: Stock) =>
    state.countries[id]!.stock[stock] - ledgerChange(state.countries[id]!.month, stock)
  const poolAtClose = (state: GameState, id: string) => {
    const c = state.countries[id]!
    return c.manpowerPool - Object.values(c.month.manpower).reduce((a, b) => a + b, 0)
  }
  for (let month = 0; month < 12; month++) {
    const before = s
    s = runDays(s, rules.calendar.months[month]!.days)
    for (const id of rules.countries) {
      const last = s.countries[id]!.lastMonth!
      for (const stock of ['gold', 'food', 'equipment'] as const) {
        expect(ledgerChange(last, stock), `${id} ${stock} month ${month + 1}`).toBe(
          atClose(s, id, stock) - atClose(before, id, stock),
        )
      }
      expect(
        Object.values(last.manpower).reduce((a, b) => a + b, 0),
        `${id} manpower month ${month + 1}`,
      ).toBe(poolAtClose(s, id) - poolAtClose(before, id))
    }
  }
  expect(north(s).lastMonth!.gold.armies).toBeLessThan(0)
})

// Orders in battle, in retreat, and the 25% rule.

/** North's army-1 (2 levies) in a, rebels' army-2 (2 rebels) in b, b in revolt. */
const facingRebels = (extra: Partial<Army> = {}) => {
  let s = setRevolt(onlyArmies(game(), []), 'b')
  s = addArmy(s, rules, 'army-1', 'north', 'a', ['levy', 'levy'], extra)
  return addArmy(s, rules, 'army-2', REBELS, 'b', ['rebels', 'rebels'])
}

test("an army in battle refuses every order, and its commander can't be moved", () => {
  let s = addArmy(facingRebels(), rules, 'army-3', 'north', 'a', ['levy'])
  s = addArmy(s, rules, 'army-4', REBELS, 'a', ['rebels'])
  s = setRevolt(s, 'a')
  s = addBattle(s, ['army-4'], ['army-1', 'army-3'], { day: 1 })
  s = addCommander(addCommander(s, 'north', 'cmd-1', 2, 2), 'north', 'cmd-2', 1, 1)
  s = {
    ...s,
    military: {
      ...s.military,
      armies: {
        ...s.military.armies,
        'army-1': { ...s.military.armies['army-1']!, commander: 'cmd-1' },
      },
    },
  }
  const inBattle = { reason: 'ui.military.refusal.inBattle', params: {} }
  for (const command of [
    { type: 'moveArmy', army: 'army-1', to: 'b' },
    { type: 'stopArmy', army: 'army-1' },
    { type: 'mergeArmies', army: 'army-1' },
    { type: 'splitArmy', army: 'army-1' },
    { type: 'disbandArmy', army: 'army-1' },
    { type: 'assignCommander', commander: 'cmd-2', army: 'army-1' },
    { type: 'unassignCommander', commander: 'cmd-1' },
    { type: 'dismissCommander', commander: 'cmd-1' },
  ] as Command[]) {
    expect(refusal(s, command)).toEqual(inBattle)
  }
  // Joining counts as in battle.
  const joining = addBattle(s, ['army-4'], ['army-1'], {
    day: 1,
    joining: [{ army: 'army-3', side: 'defender' }],
  })
  expect(refusal(joining, { type: 'disbandArmy', army: 'army-3' })).toEqual(inBattle)
})

test('a retreating army refuses orders until it arrives', () => {
  const s = facingRebels({ retreating: true, path: ['d'], morale: 0 })
  const retreating = { reason: 'ui.military.refusal.retreating', params: {} }
  expect(refusal(s, { type: 'stopArmy', army: 'army-1' })).toEqual(retreating)
  expect(refusal(s, { type: 'moveArmy', army: 'army-1', to: 'b' })).toEqual(retreating)
  expect(refusal(s, { type: 'disbandArmy', army: 'army-1' })).toEqual(retreating)
})

test('an army passing through rebels stops and fights them', () => {
  const moving = ok(facingRebels(), { type: 'moveArmy', army: 'army-1', to: 'e' })
  expect(armyIn(moving, 'army-1').path).toEqual(['b', 'e'])
  let s = moving
  for (let day = 0; day < 60 && armyIn(s, 'army-1').province !== 'b'; day++) {
    s = advanceDay(s, rules)
  }
  expect(armyIn(s, 'army-1')).toMatchObject({ province: 'b', path: [] })
  const battle = Object.values(s.military.battles)[0]!
  expect(battle.province).toBe('b')
  expect(battle.attacker.armies).toEqual(['army-1'])
})

test('a weak army stops short of rebels, and its order through them is refused', () => {
  // 20% of its maximum morale of 10.
  const weak = facingRebels({ morale: fixed(2) })
  expect(refusal(weak, { type: 'moveArmy', army: 'army-1', to: 'e' })).toEqual({
    reason: 'ui.military.refusal.moraleTooLow',
    params: {},
  })
  expect(refusal(weak, { type: 'moveArmy', army: 'army-1', to: 'd' })).toBeNull()
  // Already on its way when its morale fell: it stops in a rather than enter b.
  const marching = facingRebels({ morale: fixed(2), path: ['b', 'e'], progress: 999 })
  const next = advanceDay(marching, rules)
  expect(armyIn(next, 'army-1')).toMatchObject({ province: 'a', path: [] })
  expect(next.military.battles).toEqual({})
})

test('merge leaves out armies in battle or retreating', () => {
  let s = facingRebels()
  s = addArmy(s, rules, 'army-3', 'north', 'a', ['levy'], { retreating: true, path: ['d'] })
  s = addArmy(s, rules, 'army-5', 'north', 'a', ['levy'])
  s = addArmy(s, rules, 'army-6', REBELS, 'a', ['rebels'])
  s = addBattle(setRevolt(s, 'a'), ['army-6'], ['army-5'], { day: 1 })
  expect(refusal(s, { type: 'mergeArmies', army: 'army-1' })).toEqual({
    reason: 'ui.military.refusal.nothingToMerge',
    params: {},
  })
})

test('recruiting in a non-core province is refused', () => {
  const g = war(rich())
  const taken = withProvince(g, 'b', {
    conquest: { from: 'south', integrateOn: g.day + 1000, integration: null },
  })
  const result = applyCommand(taken, rules, 'north', recruit('levy', 'b'))
  expect(result.ok ? null : result.refusal.reason).toBe('ui.military.refusal.notCore')
  expect(applyCommand(g, rules, 'north', recruit('levy', 'b')).ok).toBe(true)
})

test('Training Grounds cut training days with the barrack', () => {
  const g = withResearchBonuses(withBuildings(game(), 'a', ['barrack']), 'north', {
    'army.trainingTime': -percent(10),
  })
  // A 30-day levy: the barrack's 20% and Training Grounds' 10% leave 70%.
  expect(trainingDays(g, rules, 'a', 'levy')).toBe(21)
  // The province's owner's research: south's doesn't count.
  const theirs = withResearchBonuses(withBuildings(game(), 'a', ['barrack']), 'south', {
    'army.trainingTime': -percent(10),
  })
  expect(trainingDays(theirs, rules, 'a', 'levy')).toBe(24)
})

test('Logistics raises the supply limit', () => {
  const g = withResearchBonuses(withInfrastructure(game(), 'd', 5), 'north', {
    'army.supplyLimit': percent(25),
  })
  // 10 at +25% is 12.5, floored.
  expect(supplyLimit(g, rules, 'north', 'd')).toBe(12)
  // Only the country's own research counts.
  expect(supplyLimit(g, rules, 'south', 'd')).toBe(
    supplyLimit(withInfrastructure(game(), 'd', 5), rules, 'south', 'd'),
  )
})

/** The test rules with `thrall`, a levy recruited from slaves, in the `test` roster. */
const thrallRules = withRules((r) => {
  r.military.units.push({ ...r.military.units[0]!, id: 'thrall', fromSlaves: true })
  r.military.rosters.test = [...r.military.rosters.test!, 'thrall']
})
/** North rich and at war (so it may raise base units), with `slaves` of a's 150,000 people slaves. */
const enslaved = (slaves: number) => war(withProvince(rich(game(thrallRules)), 'a', { slaves }))

test('Slave Infantry costs a regiment of slaves, not manpower', () => {
  expect(recruitCost(thrallRules, 'north', 'thrall')).toEqual({
    gold: fixed(10),
    equipment: 0,
    manpower: 0,
    slaves: 1000,
  })
  expect(recruitCost(thrallRules, 'north', 'knight').slaves).toBe(0)
})

test("Slave Infantry can't be recruited without 1,000 slaves there", () => {
  expect(refusal(enslaved(999), recruit('thrall'), thrallRules)?.reason).toBe(
    'ui.military.refusal.slaves',
  )
  expect(refusal(enslaved(1000), recruit('thrall'), thrallRules)).toBeNull()
})

test('recruiting Slave Infantry takes the slaves from the province, not the pool', () => {
  const before = enslaved(5000)
  const after = ok(before, recruit('thrall'), thrallRules)
  expect(after.provinces.a).toMatchObject({ population: 149_000, slaves: 4000 })
  expect(north(after).manpowerPool).toBe(north(before).manpowerPool)
  expect(north(after).month.manpower.recruiting).toBe(0)
})

test('cancelling Slave Infantry returns its slaves to the province while its owner holds it', () => {
  const ordered = ok(enslaved(5000), recruit('thrall'), thrallRules)
  const training = ordered.military.training[0]!.id
  const cancel: Command = { type: 'cancelTraining', training }
  expect(ok(ordered, cancel, thrallRules).provinces.a).toMatchObject({
    population: 150_000,
    slaves: 5000,
  })
  // Lost meanwhile: gold comes back, the slaves don't, and nothing throws.
  const lost = withProvince(ordered, 'a', { owner: 'south' })
  const after = ok(lost, cancel, thrallRules)
  expect(after.provinces.a).toMatchObject({ population: 149_000, slaves: 4000 })
  expect(north(after).stock.gold).toBe(north(ordered).stock.gold + fixed(10))
})

test('a disbanded Slave Infantry regiment returns no one to the pool', () => {
  const s = addArmy(withPool(enslaved(5000), 'north', 0), thrallRules, 'army-90', 'north', 'a', [
    'thrall',
    'thrall',
    'levy',
  ])
  const after = ok(s, { type: 'disbandArmy', army: 'army-90' }, thrallRules)
  // Only the levy's 1,000 came from the pool.
  expect(north(after).manpowerPool).toBe(fixed(1000))
  expect(after.provinces.a!.slaves).toBe(5000)
})

test('Slave Infantry refills from the slaves where it stands, not the pool', () => {
  const halfThrall = (slaves: number) =>
    addArmy(enslaved(slaves), thrallRules, 'army-90', 'north', 'a', ['thrall'], {
      regiments: [{ id: 'army-90-r0', unit: 'thrall', soldiers: fixed(500), mercenary: null }],
    })
  const before = halfThrall(5000)
  const after = runDays(before, 1, thrallRules)
  // 3.33 soldiers: three whole ones crossed, three slaves taken.
  expect(armyIn(after, 'army-90').regiments[0]!.soldiers).toBe(fixed(500) + 3_333_333)
  expect(after.provinces.a).toMatchObject({ population: 149_997, slaves: 4997 })
  expect(north(after).manpowerPool).toBe(north(before).manpowerPool)
  expect(north(after).month.manpower.refilling).toBe(0)
  // A month takes a slave for each whole soldier gained.
  const month = runDays(before, 30, thrallRules)
  const gained = armyIn(month, 'army-90').regiments[0]!.soldiers - fixed(500)
  expect(month.provinces.a!.slaves).toBe(5000 - Math.floor(gained / ONE))
  // No slaves there: no refill, and the pool stays.
  const none = halfThrall(0)
  const idle = runDays(none, 1, thrallRules)
  expect(armyIn(idle, 'army-90').regiments[0]!.soldiers).toBe(fixed(500))
  expect(north(idle).manpowerPool).toBe(north(none).manpowerPool)
})

/** Sellswords hired only while north's grip in r1 is 50 or more, as Eccitian Legionaries are in Eccitia. */
const gated = (): GameRules => {
  const rules = regionalRules()
  return {
    ...rules,
    military: {
      ...rules.military,
      units: rules.military.units.map((u) =>
        u.id === 'sellsword'
          ? { ...u, gate: { meter: 'grip', region: 'r1', atLeast: fixed(50) } }
          : u,
      ),
    },
  }
}
const hire: Command = { type: 'hireMercenary', unit: 'sellsword' }

test("Eccitian Legionaries can't be hired below 50 in Eccitia", () => {
  const rules = gated()
  const at = (value: number) =>
    withRegionValue(rich(game(rules)), 'north', 'grip', 'r1', fixed(value))
  expect(refusal(at(49.9), hire, rules)?.reason).toBe('unit.sellsword.gated')
  expect(refusal(at(50), hire, rules)).toBeNull()
})

test("a country without the meter isn't gated", () => {
  const rules = gated()
  expect(refusal(rich(game(rules), 'south'), hire, rules, 'south')).toBeNull()
})

/** Knights recruited and sellswords hired only at Federation Dominance 30, as the federation's cavalry. */
const cavalry = (): GameRules => {
  const r = federationRules()
  const gate = { meter: 'federationDominance', region: null, atLeast: fixed(30) }
  return {
    ...r,
    military: {
      ...r.military,
      units: r.military.units.map((u) =>
        u.id === 'knight' || u.id === 'sellsword' ? { ...u, gate } : u,
      ),
    },
  }
}

test('the federation cavalry needs dominance 30', () => {
  const r = cavalry()
  const at = (value: number) =>
    withMeter(rich(game(r)), 'north', 'federationDominance', fixed(value))
  expect(refusal(at(29.9), recruit('knight'), r)?.reason).toBe('unit.knight.gated')
  expect(refusal(at(29.9), hire, r)?.reason).toBe('unit.sellsword.gated')
  expect(refusal(at(30), recruit('knight'), r)).toBeNull()
  expect(refusal(at(30), hire, r)).toBeNull()
  // Seirone, having left, holds the meter no more: refused all the same.
  const s = at(50)
  const north = s.factions.north!
  const meters = Object.fromEntries(
    Object.entries(north.meters).filter(([id]) => id !== 'federationDominance'),
  )
  const left = { ...s, factions: { ...s.factions, north: { ...north, meters } } }
  expect(refusal(left, recruit('knight'), r)?.reason).toBe('unit.knight.gated')
  expect(refusal(left, hire, r)?.reason).toBe('unit.sellsword.gated')
})

test('a unit is ordinary for its home country: no contract, no gate', () => {
  const base = cavalry()
  const r: GameRules = {
    ...base,
    military: {
      ...base.military,
      units: base.military.units.map((u) => (u.id === 'sellsword' ? { ...u, home: ['north'] } : u)),
    },
  }
  // Below the gate: the home's sellswords are recruited like any unit, its knights still gated.
  const s = withMeter(rich(game(r)), 'north', 'federationDominance', fixed(29.9))
  expect(refusal(s, recruit('sellsword'), r)).toBeNull()
  expect(refusal(s, hire, r)?.reason).toBe('ui.military.refusal.notMercenary')
  expect(refusal(s, recruit('knight'), r)?.reason).toBe('unit.knight.gated')
  const done = ok(s, recruit('sellsword'), r)
  expect(done.military.training.map((t) => t.unit)).toEqual(['sellsword'])
  expect(north(s).stock.gold - north(done).stock.gold).toBe(fixed(20))
  // Elsewhere it is a mercenary still.
  const south = rich(game(r), 'south')
  expect(refusal(south, recruit('sellsword', 'c'), r, 'south')?.reason).toBe(
    'ui.military.refusal.mercenary',
  )
})

test('a base unit is raised only in a war or a great revolt', () => {
  const peace = rich()
  expect(refusal(peace, recruit('levy'))?.reason).toBe('ui.military.refusal.peace')
  expect(refusal(peace, recruit('spear'))).toBeNull()
  expect(refusal(withWar(peace, ['north'], ['south']), recruit('levy'))).toBeNull()
  const revolt: GameState = {
    ...peace,
    greatRevolts: [{ cause: 'x', country: 'north', provinces: ['b'], since: 0, waiting: [] }],
  }
  expect(refusal(revolt, recruit('levy'))).toBeNull()
  // Rebels in a province of its own are no war.
  const rebels = addArmy(peace, rules, 'army-r', REBELS, 'b', ['rebels'])
  expect(refusal(rebels, recruit('levy'))?.reason).toBe('ui.military.refusal.peace')
})

test('Knightly State: heavy cavalry costs 10% more gold to recruit and keep', () => {
  const knightly = withHeritage(rules, 'north', [
    { stat: 'units.heavy_cavalry.gold', amount: percent(10), regions: null },
  ])
  expect(recruitCost(knightly, 'north', 'knight').gold).toBe(fixed(66))
  expect(recruitCost(knightly, 'south', 'knight').gold).toBe(fixed(60))
  expect(recruitCost(knightly, 'north', 'levy').gold).toBe(fixed(10))
  const s = addArmy(onlyArmies(game(knightly), []), knightly, 'army-1', 'north', 'a', [
    'knight',
    'levy',
  ])
  const t = addArmy(onlyArmies(game(knightly), []), knightly, 'army-1', 'south', 'c', [
    'knight',
    'levy',
  ])
  // A knight's 1.5 a month is 1.65; a levy's 0.2 stays.
  expect(armyUpkeep(knightly, s.military.armies['army-1']!)).toBe(fixed(1.85))
  expect(armyUpkeep(knightly, t.military.armies['army-1']!)).toBe(fixed(1.7))
})
