import { expect, test } from 'vitest'
import { AREAS, type Area, type ByArea } from './ai-rules'
import {
  available,
  freeIncome,
  importRoom,
  importsLast,
  investFee,
  sharesNow,
  sharesOf,
  withSavings,
} from './ai-savings'
import { emptyLedger, type Ledger, type Savings } from './economy-state'
import { fixed } from './fixed'
import { advanceDay, newGame, type GameState } from './game'
import { closeMonth } from './month'
import { addArmy, onlyArmies, setStock, testRules, withWar } from './test-rules'

const rules = testRules()

type Gold = Partial<Record<keyof Ledger['gold'], number>>

const country = (s: GameState, id: string, edit: Partial<GameState['countries'][string]>) => ({
  ...s,
  countries: { ...s.countries, [id]: { ...s.countries[id]!, ...edit } },
})
/** A month's ledger with these gold lines. */
const ledger = (gold: Gold, edit: Partial<Ledger> = {}): Ledger => {
  const empty = emptyLedger()
  const lines = Object.fromEntries(Object.entries(gold).map(([k, n]) => [k, fixed(n)]))
  return { ...empty, ...edit, gold: { ...empty.gold, ...lines } }
}
const by = ([army, navy, building, trade]: readonly number[]): ByArea => ({
  army: fixed(army!),
  navy: fixed(navy!),
  building: fixed(building!),
  trade: fixed(trade!),
})
const nothing = by([0, 0, 0, 0])
/** The savings in gold, in the order army, navy, building, trade. */
const saved = (s: GameState) => AREAS.map((a) => s.countries.south!.savings!.saved[a] / 1e6)
const percents = (p: ByArea) => AREAS.map((a) => p[a] / 1e4)

/** South alone with `gold`, earning `tax` last month and paying `lines`. No country has an army. */
function south(gold: number, tax: number, lines: Gold = {}): GameState {
  const s = onlyArmies(newGame(rules, 1, null, { ai: true }), [])
  const paid = country(s, 'south', { lastMonth: ledger({ tax, ...lines }) })
  return setStock(paid, 'south', 'gold', fixed(gold))
}
const saving = (s: GameState, amounts: readonly number[], edit: Partial<Savings> = {}) =>
  country(s, 'south', {
    savings: {
      shares: rules.ai.profiles.find((p) => p.id === 'southern')!.priorities,
      saved: by(amounts),
      counted: nothing,
      ...edit,
    },
  })
/** South having saved `amounts` before last month began, which it then spent as its ledger says. */
const since = (s: GameState, amounts: readonly number[]) =>
  closeMonth(country(saving(s, amounts), 'south', { month: s.countries.south!.lastMonth! }), rules)

test('free income adds last month’s imports back and takes off the bills of no area', () => {
  const bills = { upkeep: -5, advisors: -4, merchantFleet: -1, navy: -7, admirals: -2, armies: -20 }
  const s = south(100, 100, { ...bills, trade: -33 })
  const trading = country(s, 'south', {
    // 3 more went on food, which trade's savings don't pay for.
    lastMonth: { ...s.countries.south!.lastMonth!, imports: fixed(30) },
  })
  expect(importsLast(trading, 'south')).toBe(fixed(30))
  // 100 − 33 + 30, less 5, 4 and 1. Warships, admirals and regiments are areas' own.
  expect(freeIncome(trading, 'south')).toBe(fixed(87))
  expect(freeIncome(south(100, 5, bills), 'south')).toBe(0)
  // Before a month has closed there is none.
  expect(freeIncome(newGame(rules, 1, null, { ai: true }), 'south')).toBe(0)
})

test('the first think splits the treasury by the shares, within the limits', () => {
  expect(saved(withSavings(south(100, 50), rules, 'south'))).toEqual([40, 10, 30, 20])
  expect(saved(withSavings(south(5000, 50), rules, 'south'))).toEqual([300, 300, 400, 250])
  expect(saved(withSavings(south(-50, 50), rules, 'south'))).toEqual([0, 0, 0, 0])
})

test('each area saves its share and pays for its own', () => {
  const s = south(1000, 100, { armies: -10, construction: -80, routes: -15 })
  // 40, 10, 30 and 20 come in; building can't go below 0.
  expect(saved(withSavings(since(s, [50, 50, 50, 50]), rules, 'south'))).toEqual([80, 60, 0, 55])
  const all = south(1000, 0, {
    commanders: -1,
    recruiting: -2,
    mercenaries: -3,
    admirals: -4,
    shipbuilding: -5,
    repairs: -6,
  })
  expect(saved(withSavings(since(all, [50, 50, 50, 50]), rules, 'south'))).toEqual([44, 35, 50, 50])
})

test('trade pays for what its routes bought', () => {
  const s = south(1000, 100, { trade: -30 })
  const lastMonth = { ...s.countries.south!.lastMonth!, imports: fixed(30) }
  const bought = since(country(s, 'south', { lastMonth }), [50, 50, 50, 50])
  expect(saved(withSavings(bought, rules, 'south'))).toEqual([90, 60, 80, 40])
})

test('spending on both sides of a month’s end is charged once', () => {
  let s = since(south(1000, 100, { armies: -10 }), [50, 50, 50, 50])
  s = country(s, 'south', { month: ledger({ armies: -6 }) })
  s = withSavings(s, rules, 'south')
  expect(saved(s)[0]).toBe(50 + 40 - 10 - 6)
  // By the month's end the 6 had grown to 14; only 8 are new.
  s = closeMonth(country(s, 'south', { month: ledger({ tax: 100, armies: -14 }) }), rules)
  expect(saved(withSavings(s, rules, 'south'))[0]).toBe(74 + 40 - 8)
})

test('no area saves past its limit, and the rest is free for any area', () => {
  const s = withSavings(saving(south(1000, 100), [290, 0, 0, 0]), rules, 'south')
  expect(saved(s)).toEqual([300, 10, 30, 20])
  expect(available(s, 'south', 'army')).toBe(fixed(1000 - 60))
  expect(available(s, 'south', 'navy')).toBe(fixed(1000 - 350))
  expect(available(s, 'south', 'trade', 'building')).toBe(fixed(1000 - 310))
})

test('with less gold than the savings add up to, all shrink in proportion; in debt none has any', () => {
  const even = saving(south(20, 0), [50, 50, 50, 50])
  expect(saved(withSavings(even, rules, 'south'))).toEqual([5, 5, 5, 5])
  const owing = withSavings(setStock(even, 'south', 'gold', -fixed(20)), rules, 'south')
  expect(saved(owing)).toEqual([0, 0, 0, 0])
  for (const area of AREAS) expect(available(owing, 'south', area)).toBe(0)
  // A decision has taken 80 of the 200 since: each area may spend its part of what is left.
  const drained = setStock(even, 'south', 'gold', fixed(120))
  for (const area of AREAS) expect(available(drained, 'south', area)).toBe(fixed(30))
  expect(available(drained, 'south', 'trade', 'building')).toBe(fixed(60))
  expect(available(drained, 'south')).toBe(0)
})

test('before its first think every area may use the treasury, by the profile’s own shares', () => {
  const s = south(100, 50)
  for (const area of AREAS) expect(available(s, 'south', area)).toBe(fixed(100))
  expect(percents(sharesOf(s, rules, 'south'))).toEqual([40, 10, 30, 20])
})

test('war moves half of building’s and trade’s shares to the army', () => {
  const s = withWar(south(100, 50), ['north'], ['south'])
  expect(percents(sharesNow(s, rules, 'south'))).toEqual([65, 10, 15, 10])
  // The think keeps them for the month.
  const thought = withSavings(s, rules, 'south')
  expect(percents(sharesOf(thought, rules, 'south'))).toEqual([65, 10, 15, 10])
})

test('under half as strong as its strongest rival, a third of building’s share goes to the army', () => {
  const armed = (north: number, mine: number) => {
    const s = addArmy(south(100, 50), rules, 'army-9', 'north', 'a', Array(north).fill('knight'))
    return addArmy(s, rules, 'army-1', 'south', 'c', Array(mine).fill('knight'))
  }
  expect(percents(sharesNow(armed(5, 2), rules, 'south'))).toEqual([49.9, 10, 20.1, 20])
  // Half as strong is enough.
  expect(percents(sharesNow(armed(4, 2), rules, 'south'))).toEqual([40, 10, 30, 20])
})

test('with under 75% of the luxuries its people want, a third of building’s share goes to trade', () => {
  const fed = (made: number, bought: number, sold = 0) => {
    const month = {
      luxuriesWanted: fixed(100),
      luxuriesMade: fixed(made),
      luxuriesSold: fixed(sold),
      luxuriesWorth: fixed(bought),
    }
    return country(south(100, 50), 'south', { lastMonth: ledger({ tax: 50 }, month) })
  }
  expect(percents(sharesNow(fed(50, 24), rules, 'south'))).toEqual([40, 10, 20.1, 29.9])
  // All it makes counts, guilds' plain luxuries too.
  expect(percents(sharesNow(fed(50, 25), rules, 'south'))).toEqual([40, 10, 30, 20])
  expect(percents(sharesNow(fed(75, 0), rules, 'south'))).toEqual([40, 10, 30, 20])
  // What it sells abroad doesn't reach its people.
  expect(percents(sharesNow(fed(100, 0, 26), rules, 'south'))).toEqual([40, 10, 20.1, 29.9])
  // War, then threat, come first.
  const atWar = withWar(fed(0, 0), ['north'], ['south'])
  expect(percents(sharesNow(atWar, rules, 'south'))).toEqual([65, 10, 15, 10])
  const threatened = addArmy(fed(0, 0), rules, 'army-9', 'north', 'a', ['knight'])
  expect(percents(sharesNow(threatened, rules, 'south'))).toEqual([49.9, 10, 20.1, 20])
})

test('what an area spends at the think comes off its own savings at once', () => {
  const s = saving(south(180, 100), [50, 50, 50, 50], { counted: by([3, 0, 0, 0]) })
  // 20 on recruits since the think counted 3: the others are still offered all they saved.
  const spent = country(s, 'south', { month: ledger({ recruiting: -23 }) })
  for (const area of ['navy', 'building', 'trade'] as const)
    expect(available(spent, 'south', area)).toBe(fixed(50))
  expect(available(spent, 'south', 'army')).toBe(fixed(30))
})

test('a fee for a route that earns takes trade’s savings first, then building’s, and is charged once', () => {
  /** South with these savings and 1,000 gold, having just paid a fee of 25. */
  const after = (amounts: readonly number[]) => {
    const s = country(saving(south(975, 100), amounts), 'south', { month: ledger({ routes: -25 }) })
    return investFee(s, 'south', fixed(25))
  }
  // With no area named, what is free for any.
  const left = (s: GameState, area: Area) =>
    (available(s, 'south', area) - available(s, 'south')) / 1e6
  const paid = after([50, 50, 50, 10])
  expect([left(paid, 'building'), left(paid, 'trade')]).toEqual([35, 0])
  // The next think sees the whole 25 in the ledger, and trade isn't charged building's 15.
  const month = ledger({ tax: 100, routes: -25 })
  const next = closeMonth(country(paid, 'south', { month }), rules)
  expect(saved(withSavings(next, rules, 'south'))).toEqual([90, 60, 65, 20])
  // Trade's savings cover it: building pays nothing.
  const covered = after([0, 0, 50, 30])
  expect([left(covered, 'building'), left(covered, 'trade')]).toEqual([50, 5])
  // Building can't go below 0, and a country without savings has nothing to charge.
  const broke = after([0, 0, 5, 10])
  expect([left(broke, 'building'), left(broke, 'trade')]).toEqual([0, 0])
  const fresh = south(100, 50)
  expect(investFee(fresh, 'south', fixed(25))).toBe(fresh)
})

test('what trade paid since the think stays off its savings when the month closes', () => {
  const room = (s: GameState) => importRoom(s, rules, 'south')
  const own = (s: GameState, area: Area) => available(s, 'south', area) - available(s, 'south')
  // All 200 of its savings spent on imports: on the 1st only the month's share, 20 of 100, is left.
  const month = ledger({ tax: 100, trade: -200 }, { imports: fixed(200) })
  const spent = country(saving(south(1000, 100), [0, 0, 0, 200]), 'south', { month })
  expect(own(spent, 'trade')).toBe(0)
  const closed = country(closeMonth(spent, rules), 'south', { lastMonth: ledger({ tax: 100 }) })
  expect(own(closed, 'trade')).toBe(0)
  expect(room(closed)).toBe(fixed(20))
  // The next think charges the 200 once.
  expect(saved(withSavings(closed, rules, 'south'))[3]).toBe(200 + 20 - 200)

  // A fee of 60, 10 of it paid by trade and 50 by building, leaves neither any on either side of the 1st.
  const fee = country(saving(south(1000, 100), [0, 0, 50, 10]), 'south', {
    month: ledger({ routes: -60 }),
  })
  const shared = investFee(fee, 'south', fixed(60))
  for (const s of [shared, closeMonth(shared, rules)]) {
    expect([own(s, 'building'), own(s, 'trade'), room(s)]).toEqual([
      0,
      0,
      s === shared ? fixed(20) : 0,
    ])
  }
})

test('with less gold than the savings add up to, imports have trade’s part of it', () => {
  // 400 saved, and 100 left of it after a crisis: 25 each, though a month's share is 2.
  const s = saving(south(100, 10), [100, 100, 100, 100])
  expect(available(s, 'south', 'trade')).toBe(fixed(25))
  expect(importRoom(s, rules, 'south')).toBe(fixed(25))
  // Once spent, it takes no more of the others'.
  const month = ledger({ trade: -25 }, { imports: fixed(25) })
  const spent = setStock(country(s, 'south', { month }), 'south', 'gold', fixed(75))
  expect(AREAS.map((a) => available(spent, 'south', a) / 1e6)).toEqual([25, 25, 25, 0])
  expect(importRoom(spent, rules, 'south')).toBe(fixed(25))
  // An area with nothing left has nothing to lose: the others bear the shortfall.
  const armyless = country(s, 'south', { month: ledger({ armies: -100 }) })
  const left = AREAS.map((a) => available(armyless, 'south', a) / 1e6)
  expect(left[0]).toBe(0)
  for (const gold of left.slice(1)) expect(gold).toBeCloseTo(100 / 3, 4)
})

test('with less gold than the savings add up to, a fee takes trade’s part, then building’s, and no other’s', () => {
  // 400 saved and 80 left: 20 each. Opening a route for 25 takes trade's 20 and 5 of building's.
  const s = saving(south(55, 100), [100, 100, 100, 100])
  const paid = investFee(
    country(s, 'south', { month: ledger({ routes: -25 }) }),
    'south',
    fixed(25),
  )
  const left = (t: GameState) => AREAS.map((a) => available(t, 'south', a) / 1e6)
  for (const [i, gold] of [20, 20, 15, 0].entries()) expect(left(paid)[i]).toBeCloseTo(gold, 4)
  // The next think charges building the 5 and trade the 20.
  const month = ledger({ tax: 100, routes: -25 })
  const rich = setStock(country(paid, 'south', { month }), 'south', 'gold', fixed(1000))
  expect(saved(withSavings(closeMonth(rich, rules), rules, 'south'))).toEqual([140, 110, 125, 100])
})

test('the player never has savings, nor anyone with the AI off', () => {
  let s = newGame(rules, 1, 'north', { ai: true })
  let off = newGame(rules, 1, null, { ai: false })
  for (let i = 0; i < 65; i++) {
    s = advanceDay(s, rules)
    off = advanceDay(off, rules)
  }
  expect(s.countries.north!.savings).toBeNull()
  expect(off.countries.south!.savings).toBeNull()
  const { saved: kept } = s.countries.south!.savings!
  for (const area of AREAS) expect(kept[area]).toBeGreaterThanOrEqual(0)
  expect(AREAS.reduce((sum, a) => sum + kept[a], 0)).toBeGreaterThan(0)
})
