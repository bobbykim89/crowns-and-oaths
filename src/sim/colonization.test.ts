import { expect, test } from 'vitest'
import { answerSite, colonizationDay, colonizable, siteCost } from './colonization'
import { applyCommand } from './commands'
import { isColony } from './faction-rules'
import { fixed, percent } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { REBELS } from './military'
import { monthsToDays } from './modifiers'
import { cedeProvince } from './ownership'
import { rebelsDay } from './rebels'
import { localStability } from './stability'
import { addArmy, setStock, withColonies } from './test-rules'

// Colonization: Leon explores unowned land next to a colony, the natives answer, and Leon settles it.

const COLONIZATION = {
  factions: ['leon'],
  regions: ['wilds'],
  explore: { gold: fixed(30), food: fixed(10), months: 4 },
  settle: { gold: fixed(50), food: fixed(20), months: 12, manpower: 1_000 },
  harder: { terrains: ['jungle', 'mountains'], percent: percent(50) },
  responses: [
    { id: 'welcome' as const, chance: percent(40), settleTime: percent(50) },
    { id: 'trade' as const, chance: percent(40), gold: fixed(25) },
    { id: 'resist' as const, chance: percent(20) },
  ],
  natives: { peoplePerRegiment: 20_000 },
}

const rules: GameRules = withColonies((r) => {
  r.factions.colonization = COLONIZATION
})

/** The same, g a jungle province. */
const jungle: GameRules = withColonies((r) => {
  r.factions.colonization = COLONIZATION
  r.provinces.find((p) => p.key === 'g')!.terrain = 'jungle'
})

/** North (Leon, the player) with 500 gold, 500 food and 5,000 manpower. */
function start(seed = 1, r: GameRules = rules): GameState {
  let s = newGame(r, seed, 'north')
  s = setStock(setStock(s, 'north', 'gold', fixed(500)), 'north', 'food', fixed(500))
  return {
    ...s,
    countries: { ...s.countries, north: { ...s.countries.north!, manpowerPool: fixed(5_000) } },
  }
}

function run(s: GameState, command: Parameters<typeof applyCommand>[3], r: GameRules = rules) {
  const result = applyCommand(s, r, 'north', command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

function refusal(s: GameState, command: Parameters<typeof applyCommand>[3], r = rules) {
  const result = applyCommand(s, r, 'north', command)
  return result.ok ? null : result.refusal.reason
}

/** `s` on the day g's site is due, then that day's colonization. */
function due(s: GameState, r: GameRules = rules): GameState {
  return colonizationDay({ ...s, day: s.colonization.g!.until! }, r)
}

/** The answer the natives give g on seed `seed`. */
const answer = (seed: number) => due(run(start(seed), { type: 'explore', province: 'g' }))

const natives = (s: GameState, province = 'g') =>
  Object.values(s.military.armies).filter((a) => a.country === REBELS && a.province === province)

test('Leon explores unowned land next to a colony: 30 gold, 10 food, 4 months', () => {
  const s = start()
  expect(colonizable(s, rules, 'north', 'g')).toBe(true)
  const after = run(s, { type: 'explore', province: 'g' })
  const north = after.countries.north!
  expect(north.stock.gold).toBe(fixed(470))
  expect(north.stock.food).toBe(fixed(490))
  expect(north.month.gold.colonies).toBe(fixed(-30))
  expect(north.month.food.colonies).toBe(fixed(-10))
  expect(after.colonization.g).toEqual({
    country: 'north',
    stage: 'exploring',
    until: s.day + monthsToDays(rules, 4),
    response: null,
  })
})

test('exploring is refused: not Leon, outside the regions, owned land, already a site, not next to a colony, too poor', () => {
  const s = start()
  const others = withColonies((r) => {
    r.factions.colonization = { ...COLONIZATION, factions: ['mercia'] }
  })
  expect(refusal(s, { type: 'explore', province: 'g' }, others)).toBe('ui.colony.notLeon')
  expect(refusal(s, { type: 'explore', province: 'c' })).toBe('ui.colony.notNative')
  const owned = withColonies((r) => {
    r.factions.colonization = { ...COLONIZATION, regions: ['wilds', 'east'] }
  })
  expect(refusal(start(1, owned), { type: 'explore', province: 'c' }, owned)).toBe(
    'ui.colony.owned',
  )
  const exploring = run(s, { type: 'explore', province: 'g' })
  expect(refusal(exploring, { type: 'explore', province: 'g' })).toBe('ui.colony.site')
  // d ceded away: no colony of north's borders g.
  expect(refusal(cedeProvince(s, rules, 'd', 'south'), { type: 'explore', province: 'g' })).toBe(
    'ui.colony.notNext',
  )
  expect(refusal(setStock(s, 'north', 'gold', fixed(29)), { type: 'explore', province: 'g' })).toBe(
    'ui.event.needGold',
  )
  expect(refusal(setStock(s, 'north', 'food', fixed(9)), { type: 'explore', province: 'g' })).toBe(
    'ui.event.needFood',
  )
})

test('jungle costs and takes 50% more', () => {
  expect(siteCost(jungle, 'g', 'explore', null)).toEqual({
    gold: fixed(45),
    food: fixed(15),
    manpower: 0,
    months: 6,
  })
  expect(siteCost(jungle, 'g', 'settle', 'trade')).toEqual({
    gold: fixed(75),
    food: fixed(30),
    manpower: 1_500,
    months: 18,
  })
  expect(siteCost(jungle, 'g', 'settle', 'welcome').months).toBe(9)
  expect(siteCost(rules, 'g', 'settle', 'welcome').months).toBe(6)
})

test('explored, the natives answer 40/40/20 by the dice', () => {
  const counts = { welcome: 0, trade: 0, resist: 0 }
  for (let seed = 1; seed <= 500; seed++) counts[answer(seed).colonization.g!.response!]++
  expect(counts.welcome).toBeGreaterThan(160)
  expect(counts.welcome).toBeLessThan(240)
  expect(counts.trade).toBeGreaterThan(160)
  expect(counts.trade).toBeLessThan(240)
  expect(counts.resist).toBeGreaterThan(70)
  expect(counts.resist).toBeLessThan(130)
})

/** The first seed whose natives give `response`. */
function seedFor(response: 'welcome' | 'trade' | 'resist'): number {
  for (let seed = 1; ; seed++) if (answer(seed).colonization.g!.response === response) return seed
}

test('explored: welcome is told; trade pays 25 gold; resist raises 2 regiments of natives', () => {
  const welcome = answer(seedFor('welcome'))
  expect(welcome.colonization.g).toMatchObject({ stage: 'explored', until: null })
  expect(welcome.countries.north!.pending.filter((p) => p.kind === 'notice')).toMatchObject([
    { notice: 'explored', country: 'north', province: 'g', response: 'welcome' },
  ])
  const trade = answer(seedFor('trade'))
  expect(trade.countries.north!.stock.gold).toBe(fixed(470 + 25))
  expect(trade.countries.north!.month.gold.colonies).toBe(fixed(-30 + 25))
  expect(trade.countries.north!.month.goldIn - welcome.countries.north!.month.goldIn).toBe(
    fixed(25),
  )
  const resist = answer(seedFor('resist'))
  expect(natives(resist).map((a) => a.regiments.length)).toEqual([2])
  expect(natives(welcome)).toEqual([])
})

test("resisting natives don't disband, march or take land", () => {
  let s = answer(seedFor('resist'))
  for (let i = 0; i < 60; i++) s = advanceDay(s, rules)
  expect(natives(s)).toHaveLength(1)
  expect(s.provinces.g!.owner).toBe(null)
  expect(rebelsDay(s, rules).military.armies).toEqual(s.military.armies)
  expect(refusal(s, { type: 'settle', province: 'g' })).toBe('ui.colony.natives')
})

test("Leon's army beats the natives and settling opens", () => {
  let s = answer(seedFor('resist'))
  s = addArmy(s, rules, 'army-90', 'north', 'g', Array(10).fill('spear'))
  for (let i = 0; i < 60 && natives(s).length > 0; i++) s = advanceDay(s, rules)
  expect(natives(s)).toEqual([])
  expect(refusal(s, { type: 'settle', province: 'g' })).toBe(null)
})

test('an army on native land with no natives fights, besieges and occupies nothing', () => {
  let s = addArmy(start(), rules, 'army-90', 'north', 'g', ['spear', 'spear'])
  for (let i = 0; i < 30; i++) s = advanceDay(s, rules)
  expect(s.provinces.g).toMatchObject({ owner: null, occupier: null, siege: null })
  expect(Object.keys(s.military.battles)).toEqual([])
})

test('settling: 50 gold, 20 food, 1,000 manpower, 12 months; welcome halves the time', () => {
  const trade = answer(seedFor('trade'))
  expect(refusal(trade, { type: 'settle', province: 'g' })).toBe(null)
  const settling = run(trade, { type: 'settle', province: 'g' })
  const north = settling.countries.north!
  expect(north.stock.gold).toBe(fixed(470 + 25 - 50))
  expect(north.stock.food).toBe(fixed(490 - 20))
  expect(north.manpowerPool).toBe(fixed(4_000))
  expect(north.month.manpower.colonies).toBe(fixed(-1_000))
  expect(settling.colonization.g).toMatchObject({
    stage: 'settling',
    until: trade.day + monthsToDays(rules, 12),
    response: 'trade',
  })
  const welcome = run(answer(seedFor('welcome')), { type: 'settle', province: 'g' })
  expect(welcome.colonization.g!.until).toBe(welcome.day + monthsToDays(rules, 6))
  // Not yet explored, or still exploring: refused.
  expect(refusal(start(), { type: 'settle', province: 'g' })).toBe('ui.colony.notExplored')
  const short = { ...trade.countries.north!, manpowerPool: fixed(999) }
  expect(
    refusal(
      { ...trade, countries: { ...trade.countries, north: short } },
      {
        type: 'settle',
        province: 'g',
      },
    ),
  ).toBe('ui.colony.needManpower')
})

test('settled, the province is a core colony of Leon with its people and the settlers', () => {
  const settled = due(run(answer(seedFor('trade')), { type: 'settle', province: 'g' }))
  expect(settled.provinces.g).toMatchObject({
    owner: 'north',
    colony: true,
    conquest: null,
    population: 41_000,
  })
  expect(isColony(settled, rules, 'g')).toBe(true)
  expect(settled.colonization.g).toBeUndefined()
  expect(settled.factions.north!.tally).toEqual({ built: 0, settled: 1 })
  expect(settled.countries.north!.pending.filter((p) => p.kind === 'notice').at(-1)).toMatchObject({
    notice: 'settled',
    country: 'north',
    province: 'g',
  })
})

test('a site whose land is taken, or no longer borders a colony, ends with a notice and no refund', () => {
  const settling = run(answer(seedFor('trade')), { type: 'settle', province: 'g' })
  const lost = colonizationDay(cedeProvince(settling, rules, 'd', 'south'), rules)
  expect(lost.colonization.g).toBeUndefined()
  expect(lost.provinces.g!.owner).toBe(null)
  expect(lost.countries.north!.stock.gold).toBe(settling.countries.north!.stock.gold)
  expect(lost.countries.north!.pending.filter((p) => p.kind === 'notice').at(-1)).toMatchObject({
    notice: 'siteLost',
    country: 'north',
    province: 'g',
  })
  const taken = colonizationDay(cedeProvince(settling, rules, 'g', 'south'), rules)
  expect(taken.colonization.g).toBeUndefined()
  expect(taken.provinces.g!.owner).toBe('south')
})

test('the sites run on their own: exploring finishes by the days, with no command', () => {
  let s = run(start(), { type: 'explore', province: 'g' })
  for (let i = 1; i < monthsToDays(rules, 4); i++) s = advanceDay(s, rules)
  expect(s.colonization.g!.stage).toBe('exploring')
  s = advanceDay(s, rules)
  expect(s.colonization.g!.stage).toBe('explored')
})

test("answerSite gives an exploration the natives' answer at once, without the dice", () => {
  const exploring = run(start(), { type: 'explore', province: 'g' })
  const trade = answerSite(exploring, rules, 'g', 'trade')
  expect(trade.dice).toEqual(exploring.dice)
  expect(trade.colonization.g).toMatchObject({ stage: 'explored', until: null, response: 'trade' })
  expect(trade.countries.north!.stock.gold).toBe(fixed(470 + 25))
  expect(natives(answerSite(exploring, rules, 'g', 'resist'))).toHaveLength(1)
  // Nothing to answer: unchanged.
  expect(answerSite(start(), rules, 'g', 'welcome')).toEqual(start())
})

test('a colony settled mid-month has its local stability at once, not the 0 of unowned land', () => {
  const settled = due(run(answer(seedFor('trade')), { type: 'settle', province: 'g' }))
  expect(localStability(settled, rules, 'g')).toBeGreaterThan(0)
  expect(settled.provinces.g!.stability).toBe(localStability(settled, rules, 'g'))
})

test('settling is refused once no colony borders the land, before anything is paid', () => {
  const trade = answer(seedFor('trade'))
  expect(refusal(cedeProvince(trade, rules, 'd', 'south'), { type: 'settle', province: 'g' })).toBe(
    'ui.colony.notNext',
  )
})

test("an AI Leon's colony settled is logged; its exploring and settling send the player nothing", () => {
  // North plays as the computer; south watches.
  const watched = (s: GameState): GameState => ({ ...s, player: 'south' })
  const explored = due(watched(run(start(seedFor('trade')), { type: 'explore', province: 'g' })))
  const settled = due(run(explored, { type: 'settle', province: 'g' }))
  expect(settled.provinces.g!.owner).toBe('north')
  expect(settled.log).toContainEqual(
    expect.objectContaining({ kind: 'colonySettled', country: 'north', province: 'g' }),
  )
  for (const s of [explored, settled]) {
    // Only world news (south borders north), never the colonizer's own notices.
    const told = s.countries.south!.pending.flatMap((p) => (p.kind === 'notice' ? [p.notice] : []))
    expect(told.filter((n) => n !== 'world')).toEqual([])
  }
})

test('a colony settled counts as founded in its settler’s record', () => {
  const settled = due(run(answer(seedFor('trade')), { type: 'settle', province: 'g' }))
  expect(settled.records.north!.coloniesFounded).toBe(1)
  expect(settled.records.north!.provinces.gained).toBe(1)
})
