import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  advanceDay,
  applyCommand,
  fixed,
  mul,
  newGame,
  openingCost,
  ownedBy,
  priceOf,
  routeBlock,
  routeForecast,
  toNumber,
  wantOf,
  type Command,
  type GameState,
  type RouteOffer,
} from '../sim'
import { setStock, withWar } from '../sim/test-rules'
import { dealRows, forecastLines, priceText } from './trade-deals'
import type { DealFilter } from './ui-state'

// The base game as Seirone, with gold and stocks to trade.
const { rules, text } = await loadBaseContent()
const player = 'seirone'
const start = newGame(rules, 1, player)
const rich = (['goods', 'minerals', 'equipment'] as const).reduce(
  (s, good) => setStock(s, player, good, fixed(100_000)),
  setStock(start, player, 'gold', fixed(5_000)),
)
const ALL: DealFilter = { good: null, direction: null }
const rows = (g: GameState, filter = ALL) => dealRows(g, rules, player, text, filter)
/** A deal's worth, as the table orders them: a sale's gold, a purchase's worth here less its cost, and the tariff. */
const worth = (g: GameState, offer: RouteOffer) => {
  const f = routeForecast(g, rules, player, offer)!
  const own = offer.direction === 'buy' ? f.ownWorth : 0
  return own + f.grown.gold + f.grown.tariff
}
const act = (g: GameState, command: Command) => {
  const done = applyCommand(g, rules, player, command)
  if (!done.ok) throw new Error(done.refusal.reason)
  return done.state
}

test('deals come best first, sales and purchases together, 12 at most', () => {
  const deals = rows(rich)
  expect(deals).toHaveLength(12)
  const worths = deals.map((d) => worth(rich, d.offer))
  expect(worths).toEqual([...worths].sort((a, b) => b - a))
  // Nothing left out is better than the last.
  const everything = rules.countries.flatMap((partner) =>
    (['food', 'goods', 'minerals', 'equipment', 'luxuries', 'coal'] as const).flatMap((good) =>
      (['buy', 'sell'] as const).flatMap((direction) => {
        const offer = { partner, good, direction }
        const f = routeForecast(rich, rules, player, offer)
        const open = f !== null && routeBlock(rich, rules, player, partner) === null
        return open && f.grown.units > 0 && worth(rich, offer) > 0 ? [worth(rich, offer)] : []
      }),
    ),
  )
  expect(worths).toEqual(everything.sort((a, b) => b - a).slice(0, 12))
  const directions = new Set(
    [...rows(rich, { ...ALL, direction: 'sell' }), ...rows(rich, { ...ALL, direction: 'buy' })].map(
      (d) => d.offer.direction,
    ),
  )
  expect(directions).toEqual(new Set(['buy', 'sell']))
})

test('a partner that wants none of a good, refuses us, or already trades it with us has no row', () => {
  const selling = { good: 'minerals', direction: 'sell' } as const
  const before = rows(rich, selling)
  const first = before[0]!.offer
  expect(wantOf(rich, rules, first.partner, 'minerals')).toBeGreaterThan(0)
  const has = (g: GameState) => rows(g, selling).some((d) => d.offer.partner === first.partner)
  expect(has(rich)).toBe(true)
  // It has all it wants.
  expect(has(setStock(rich, first.partner, 'minerals', fixed(1_000_000)))).toBe(false)
  // At war it refuses.
  expect(has(withWar(rich, [player], [first.partner]))).toBe(false)
  // Already selling it there.
  expect(has(act(rich, { type: 'openRoute', ...first }))).toBe(false)
})

test('the filter narrows by good and by direction', () => {
  const equipment = rows(rich, { good: 'equipment', direction: null })
  expect(equipment.length).toBeGreaterThan(0)
  expect(new Set(equipment.map((d) => d.offer.good))).toEqual(new Set(['equipment']))
  const buys = rows(rich, { good: null, direction: 'buy' })
  expect(buys.length).toBeGreaterThan(0)
  expect(new Set(buys.map((d) => d.offer.direction))).toEqual(new Set(['buy']))
})

test('the price says scarce, fair or plentiful', () => {
  const at = (factor: number) =>
    priceText(rules, text, 'equipment', mul(rules.trade.values.equipment, fixed(factor)))
  expect(at(1.8)).toBe('0.36 (scarce)')
  expect(at(1.25)).toBe('0.25 (scarce)')
  expect(at(1.24)).toBe('0.25 (fair)')
  expect(at(1)).toBe('0.20 (fair)')
  expect(at(0.76)).toBe('0.15 (fair)')
  expect(at(0.75)).toBe('0.15 (plentiful)')
  expect(at(0.5)).toBe('0.10 (plentiful)')
  // Below 0.1, a third decimal.
  expect(priceText(rules, text, 'food', rules.trade.values.food)).toBe('0.050 (fair)')
})

test('the forecast shows both months, the opening cost and its payback, and for a purchase our own price', () => {
  const n = (f: number, signed = false) =>
    text.number(toNumber(f), signed ? { decimals: 1, signed: true } : { decimals: 0 })
  const cost = n(openingCost(rich, rules, player, 'international'))
  const [sale] = rows(rich, { good: 'equipment', direction: 'sell' })
  const s = routeForecast(rich, rules, player, sale!.offer)!
  expect(forecastLines(rich, rules, player, text, sale!.offer)).toEqual([
    `Price there: ${priceText(rules, text, 'equipment', s.price)}`,
    `First month: Equipment ${n(s.first.units)}, Gold ${n(s.first.gold, true)}, Tariff ${n(s.first.tariff, true)}`,
    `Once grown, a month: Equipment ${n(s.grown.units)}, Gold ${n(s.grown.gold, true)}, Tariff ${n(s.grown.tariff, true)}`,
    `Opening costs ${cost} gold, paid back in ${s.paybackMonths} month${s.paybackMonths === 1 ? '' : 's'}`,
    "Estimates at this month's prices",
  ])
  const [purchase] = rows(rich, { good: null, direction: 'buy' })
  const b = routeForecast(rich, rules, player, purchase!.offer)!
  const lines = forecastLines(rich, rules, player, text, purchase!.offer)
  expect(b.grown.gold).toBeLessThan(0)
  expect(lines[3]).toBe(
    `What we can use of it is worth ${n(b.ownWorth, true)} gold a month at our own price`,
  )
  expect(lines[4]).toBe(`Opening costs ${cost} gold`)
  // A sale that never pays back says so.
  const dear = {
    ...rules,
    trade: { ...rules.trade, open: { ...rules.trade.open, minGold: fixed(1_000_000) } },
  }
  expect(forecastLines(rich, dear, player, text, sale!.offer)[3]).toBe(
    'Opening costs 1,000,000 gold: too much to pay back in 20 years',
  )
})

test('a new game has deals with real numbers, and a partner gone or at war shows no forecast', () => {
  const deals = rows(start)
  expect(deals.length).toBeGreaterThan(0)
  for (const d of deals) {
    const lines = forecastLines(start, rules, player, text, d.offer)
    expect(lines.length).toBeGreaterThan(0)
    expect([d.partner, d.deal, d.price, d.first, d.grown, ...lines].join(' ')).not.toMatch(
      /NaN|Infinity|undefined|ui\./,
    )
  }
  const offer = { partner: 'leon', good: 'food', direction: 'sell' } as const
  const lines = (g: GameState) => forecastLines(g, rules, player, text, offer)
  expect(lines(start).length).toBeGreaterThan(0)
  expect(lines(withWar(start, [player], ['leon']))).toEqual([])
  const gone = ownedBy(start, rules, 'leon').reduce(
    (s, p) => ({
      ...s,
      provinces: { ...s.provinces, [p.key]: { ...s.provinces[p.key]!, owner: 'aidmir' } },
    }),
    start,
  )
  expect(lines(gone)).toEqual([])
})

test("a deal's row shows the price there and its gold in both months, tariff included", () => {
  const [d] = rows(rich)
  const f = routeForecast(rich, rules, player, d!.offer)!
  const gold = (m: { gold: number; tariff: number }) =>
    text.number(toNumber(m.gold + m.tariff), { decimals: 1, signed: true })
  expect(d).toEqual({
    offer: d!.offer,
    partner: text.t(`country.${d!.offer.partner}.name`),
    deal: text.t(`ui.trade.what.${d!.offer.direction}.${d!.offer.good}`),
    price: priceText(rules, text, d!.offer.good, f.price),
    first: gold(f.first),
    grown: gold(f.grown),
    testId: `trade-deal-${d!.offer.partner}-${d!.offer.direction}-${d!.offer.good}`,
  })
  // The next day's prices are kept, not worked out again.
  const next = advanceDay(rich, rules)
  expect(next.countries.leon!.prices!.food).toBe(priceOf(next, rules, 'leon', 'food'))
})

test('no deal buys what costs more than it is worth to us', () => {
  // Two months in, Mercia lacks no luxuries.
  for (const country of ['mercia', 'seirone', 'leon']) {
    let g = newGame(rules, 1, country, { ai: true })
    for (let day = 0; day < 60; day++) g = advanceDay(g, rules)
    const buys = dealRows(g, rules, country, text, { good: null, direction: 'buy' })
    for (const { offer } of buys) {
      const f = routeForecast(g, rules, country, offer)!
      expect(f.ownWorth + f.grown.gold + f.grown.tariff).toBeGreaterThan(0)
    }
  }
})

test('the paused first day already has the deals of the next', () => {
  const g = newGame(rules, 1, 'leon')
  const next = advanceDay(g, rules)
  for (const good of ['minerals', 'luxuries'] as const)
    for (const direction of ['buy', 'sell'] as const) {
      const at = (s: GameState) => dealRows(s, rules, 'leon', text, { good, direction }).length
      expect([good, direction, at(g) > 0]).toEqual([good, direction, at(next) > 0])
    }
})

test('coal is a deal to buy only for a country that burns it', () => {
  const coal: DealFilter = { good: 'coal', direction: 'buy' }
  const deals = (id: string) => dealRows(newGame(rules, 1, id), rules, id, text, coal)
  expect(deals('leon')).toEqual([])
  expect(deals('muberk')).toEqual([])
  expect(deals('seirone').length).toBeGreaterThan(0)
})
