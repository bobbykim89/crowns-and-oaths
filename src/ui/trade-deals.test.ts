import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  advanceDay,
  applyCommand,
  fixed,
  middlemanForecast,
  middlemanPrices,
  mul,
  newGame,
  openingCost,
  ownedBy,
  priceOf,
  routeBlock,
  routeForecast,
  toNumber,
  TRADE_GOODS,
  wantOf,
  type Command,
  type GameState,
  type MiddlemanOffer,
  type RouteOffer,
} from '../sim'
import {
  setStock,
  withWorkingBuildings,
  withLuxuriesToday,
  withMarket,
  withMiddleman,
  withRelation,
  withWar,
} from '../sim/test-rules'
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
/** `g` with equipment cheap and plentiful in `seller`, and dear and wanted in `buyer`, which has gold for it. */
const withGap = (g: GameState, seller: string, buyer: string): GameState => {
  const cheap = withMarket(g, rules, seller, { equipment: [100, 0] }, { equipment: 0.5 })
  const dear = withMarket(cheap, rules, buyer, { equipment: [0, 100] }, { equipment: 1.8 })
  const stocked = setStock(
    setStock(dear, seller, 'equipment', fixed(100_000)),
    buyer,
    'equipment',
    0,
  )
  return setStock(stocked, buyer, 'gold', fixed(100_000))
}
/** Seirone with a second merchant's worth of guild, so it can run a middleman route. */
const guilded = withWorkingBuildings(start, rules, 'seirone', [
  ...start.provinces.seirone!.buildings,
  'merchant_guild',
])
const gap = withGap(setStock(guilded, player, 'gold', fixed(5_000)), 'leon', 'dagoria')
const ALL: DealFilter = { good: null, direction: null }
const allRows = (g: GameState, filter = ALL) => dealRows(g, rules, player, text, filter)
/** The deals that sell to a partner or buy from it. */
const rows = (g: GameState, filter = ALL) =>
  allRows(g, filter).flatMap((d) => ('partner' in d.offer ? [{ ...d, offer: d.offer }] : []))
/** The deals that carry between two others. */
const middlemen = (g: GameState, good: DealFilter['good'] = null) =>
  allRows(g, { good, direction: 'middleman' }).map((d) => ({
    ...d,
    offer: d.offer as MiddlemanOffer,
  }))
/**
 * A deal's worth for each merchant, as the table orders them: a sale's gold, a purchase's worth here less its cost, a
 * middleman's half of its profit, and the tariff.
 */
const worth = (g: GameState, offer: RouteOffer | MiddlemanOffer) => {
  if ('seller' in offer) {
    const { grown } = middlemanForecast(g, rules, player, offer)!
    return (grown.gold + grown.tariff) / 2
  }
  const f = routeForecast(g, rules, player, offer)!
  const own = offer.direction === 'buy' ? f.ownWorth : 0
  return own + f.grown.gold + f.grown.tariff
}
const act = (g: GameState, command: Command) => {
  const done = applyCommand(g, rules, player, command)
  if (!done.ok) throw new Error(done.refusal.reason)
  return done.state
}

test('deals come best first, sales, purchases and middleman routes together, 12 at most', () => {
  const deals = allRows(gap)
  expect(deals).toHaveLength(12)
  const worths = deals.map((d) => worth(gap, d.offer))
  expect(worths).toEqual([...worths].sort((a, b) => b - a))
  // Nothing left out is better than the last.
  const open = rules.countries.filter(
    (c) => c !== player && routeBlock(gap, rules, player, c) === null,
  )
  const everything = open.flatMap((partner) =>
    TRADE_GOODS.flatMap((good) => [
      ...(['buy', 'sell'] as const).flatMap((direction) => {
        const offer = { partner, good, direction }
        const f = routeForecast(gap, rules, player, offer)
        return f !== null && f.grown.units > 0 ? [worth(gap, offer)] : []
      }),
      ...open.flatMap((buyer) => {
        const offer = { seller: partner, buyer, good }
        const f = middlemanForecast(gap, rules, player, offer)
        return f !== null && f.grown.units > 0 ? [worth(gap, offer)] : []
      }),
    ]),
  )
  const best = everything.filter((w) => w > 0).sort((a, b) => b - a)
  expect(worths).toEqual(best.slice(0, 12))
  expect(deals.some((d) => 'seller' in d.offer)).toBe(true)
  expect(deals.some((d) => 'partner' in d.offer)).toBe(true)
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

test('a middleman deal names both ends, its good and both prices, and counts its tariffs', () => {
  const [d] = middlemen(rich, 'luxuries')
  const { seller, buyer, good } = d!.offer
  const f = middlemanForecast(rich, rules, player, d!.offer)!
  const gold = (m: { gold: number; tariff: number }) =>
    text.number(toNumber(m.gold + m.tariff), { decimals: 1, signed: true })
  const price = (p: number) => priceText(rules, text, good, p).split(' ')[0]
  expect(d).toEqual({
    offer: { seller, buyer, good: 'luxuries' },
    partner: `${text.t(`country.${seller}.name`)} → ${text.t(`country.${buyer}.name`)}`,
    deal: 'Middleman: luxuries',
    price: `${price(f.buys)} → ${price(f.sells)}`,
    first: gold(f.first),
    grown: gold(f.grown),
    testId: `trade-deal-middleman-${seller}-${buyer}-luxuries`,
  })
})

test('the Middleman filter shows only them, of any good or one', () => {
  const all = allRows(rich, { good: null, direction: 'middleman' })
  expect(all.length).toBeGreaterThan(0)
  expect(all.every((d) => 'seller' in d.offer)).toBe(true)
  const luxuries = middlemen(rich, 'luxuries')
  expect(luxuries.length).toBeGreaterThan(0)
  expect(new Set(luxuries.map((d) => d.offer.good))).toEqual(new Set(['luxuries']))
  for (const direction of ['buy', 'sell'] as const)
    expect(allRows(rich, { good: null, direction }).some((d) => 'seller' in d.offer)).toBe(false)
})

test('with fewer than two merchants in all, middleman deals show only under their own filter', () => {
  // Seirone starts with one merchant.
  const one = withGap(setStock(start, player, 'gold', fixed(5_000)), 'leon', 'dagoria')
  const carried = (g: GameState) => allRows(g).filter((d) => 'seller' in d.offer).length
  expect(carried(one)).toBe(0)
  expect(allRows(one)).toHaveLength(12)
  expect(middlemen(one, 'equipment').length).toBeGreaterThan(0)
  // With two it may free them, so they show whether or not they are at work.
  expect(carried(gap)).toBeGreaterThan(0)
})

test('a middleman deal goes when it is open already, or either end is at war with us or refuses', () => {
  const { seller, buyer, good } = middlemen(rich)[0]!.offer
  const has = (g: GameState) =>
    middlemen(g, good).some((d) => d.offer.seller === seller && d.offer.buyer === buyer)
  expect(has(rich)).toBe(true)
  expect(has(withMiddleman(rich, [player, seller, buyer], { good }))).toBe(false)
  for (const end of [seller, buyer]) {
    expect(has(withWar(rich, [player], [end])), end).toBe(false)
    expect(has(withRelation(rich, player, end, 10)), end).toBe(false)
  }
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

// Two months in, Mercia lacks no luxuries. One test each: two months of the world is most of a second's work.
test.each(['mercia', 'seirone', 'leon'])(
  'no deal buys what costs more than it is worth to us: %s',
  (country) => {
    let g = newGame(rules, 1, country, { ai: true })
    for (let day = 0; day < 60; day++) g = advanceDay(g, rules)
    const buys = dealRows(g, rules, country, text, { good: null, direction: 'buy' })
    for (const { offer } of buys) {
      if (!('partner' in offer)) throw new Error('a purchase has one partner')
      const f = routeForecast(g, rules, country, offer)!
      expect(f.ownWorth + f.grown.gold + f.grown.tariff).toBeGreaterThan(0)
    }
  },
)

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

const lines = (
  country: string,
  offer: RouteOffer | MiddlemanOffer,
  g = newGame(rules, 1, country),
) => forecastLines(g, rules, country, text, offer)

test('buying luxuries, the forecast names what the partner makes and which are rare here', () => {
  const buying: RouteOffer = { partner: 'kanthira', good: 'luxuries', direction: 'buy' }
  expect(lines(player, buying)).toContain('They make: Spices (rare here), plain ones')
  // Of a kind we make too, it isn't rare; plain ones alone never are.
  let g = withLuxuriesToday(start, 'kanthira', { made: 20, kinds: { spices: 10, silk: 10 } })
  g = withLuxuriesToday(g, player, { made: 5, kinds: { silk: 5 } })
  expect(lines(player, buying, g)).toContain('They make: Spices (rare here), Silk')
  expect(lines(player, { ...buying, partner: 'leon' })).toContain('They make: plain ones')
  // Another good says nothing of it, nor does a partner that makes none.
  const says = (offer: RouteOffer) => lines(player, offer).some((l) => l.includes('make: '))
  expect(says({ ...buying, good: 'food' })).toBe(false)
  expect(says({ ...buying, partner: 'black_forest' })).toBe(false)
})

test('selling luxuries, it names which of ours are rare there', () => {
  let g = withLuxuriesToday(start, player, { made: 20, kinds: { silk: 10, wine: 5 } })
  g = withLuxuriesToday(g, 'leon', { made: 5, kinds: { wine: 5 } })
  expect(lines(player, { partner: 'leon', good: 'luxuries', direction: 'sell' }, g)).toContain(
    'We make: Silk (rare there), Wine, plain ones',
  )
})

test('a large side is named with its terms and the relationship that ends them', () => {
  const food = (partner: string, direction: 'buy' | 'sell') =>
    ({ partner, good: 'food', direction }) as const
  expect(lines(player, food('muberk', 'sell'))).toContain(
    'Muberk is a large country: it pays 25% more until our relationship is 60 (now 50)',
  )
  expect(lines(player, food('muberk', 'buy'))).toContain(
    'Muberk is a large country: it sells for 25% less until our relationship is 60 (now 50)',
  )
  expect(lines('aidmir', food('kanthira', 'buy'))).toContain(
    "We're a large country: we pay Kanthira 25% more until our relationship is 60 (now 50)",
  )
  expect(lines('aidmir', food('kanthira', 'sell'))).toContain(
    "We're a large country: we sell to Kanthira for 25% less until our relationship is 60 (now 50)",
  )
  // Both large: both say so. A friend of a large country has none.
  expect(
    lines('aidmir', food('leon', 'buy')).filter((l) => l.includes('large country')),
  ).toHaveLength(2)
  expect(lines(player, food('leon', 'buy')).some((l) => l.includes('large country'))).toBe(false)
})

test('a friendship made mid-month ends a large country’s terms on the 1st', () => {
  // The terms hold for the month, as the prices do, once the first day has set them.
  const g = withRelation(advanceDay(newGame(rules, 1, player), rules), player, 'muberk', 63)
  const selling = { partner: 'muberk', good: 'food', direction: 'sell' } as const
  expect(lines(player, selling, g)).toContain(
    'Muberk is a large country: it pays 25% more until the 1st (our relationship is now 63)',
  )
})

test('a route that goes on overland says where it lands', () => {
  const to = (partner: string) => ({ partner, good: 'food', direction: 'buy' }) as const
  expect(lines('mercia', to('himesh'))).toContain('Lands at Paschimar, then overland')
  const lands = (partner: string) =>
    lines('mercia', to(partner)).some((l) => l.includes('Lands at'))
  expect(lands('kanthira')).toBe(false)
})

test("a deal's price is the one charged; scarce and plentiful are the partner's own price", () => {
  // Muberk, short of equipment and rich, pays 25% more than its own price.
  const hungry = setStock(
    setStock(rich, 'muberk', 'equipment', 0),
    'muberk',
    'gold',
    fixed(100_000),
  )
  const offer = { partner: 'muberk', good: 'equipment', direction: 'sell' } as const
  const own = priceOf(hungry, rules, 'muberk', 'equipment')
  const charged = mul(own, fixed(1.25))
  const word = /\((\w+)\)/.exec(priceText(rules, text, 'equipment', own))![1]
  const [line] = lines(player, offer, hungry)
  expect(line).toBe(`Price there: ${text.number(toNumber(charged), { decimals: 2 })} (${word})`)
  // The next day charges it.
  const next = advanceDay(act(hungry, { type: 'openRoute', ...offer }), rules)
  const { month } = next.trade.routes[0]!
  expect(month.moved).toBeGreaterThan(0)
  expect(toNumber(month.gold) / toNumber(month.moved)).toBeCloseTo(toNumber(charged), 3)
})

test("a middleman's forecast shows both prices, both months, the opening and its payback", () => {
  const { offer } = middlemen(gap, 'equipment')[0]!
  expect(offer).toEqual({ seller: 'leon', buyer: 'dagoria', good: 'equipment' })
  const f = middlemanForecast(gap, rules, player, offer)!
  const n = (v: number, signed = false) =>
    text.number(toNumber(v), signed ? { decimals: 1, signed: true } : { decimals: 0 })
  const name = (c: string) => text.t(`country.${c}.name`)
  const own = (c: string, price: number) =>
    priceText(rules, text, 'equipment', price, priceOf(gap, rules, c, 'equipment'))
  const shown = lines(player, offer, gap)
  expect(shown[0]).toBe(
    `${name(offer.seller)} sells at ${own(offer.seller, f.buys)}, ` +
      `${name(offer.buyer)} pays ${own(offer.buyer, f.sells)}`,
  )
  expect(shown.slice(-4)).toEqual([
    `First month: Equipment ${n(f.first.units)}, Gold ${n(f.first.gold, true)}, Tariff ${n(f.first.tariff, true)}`,
    `Once grown, a month: Equipment ${n(f.grown.units)}, Gold ${n(f.grown.gold, true)}, Tariff ${n(f.grown.tariff, true)}`,
    `Opening costs ${n(f.opening)} gold` +
      (f.paybackMonths === null
        ? ': too much to pay back in 20 years'
        : `, paid back in ${f.paybackMonths} month${f.paybackMonths === 1 ? '' : 's'}`),
    "Estimates at this month's prices",
  ])
})

test("a middleman's forecast names the seller's luxuries rare to the buyer", () => {
  let g = withLuxuriesToday(start, 'kanthira', { made: 20, kinds: { spices: 10, silk: 5 } })
  g = withLuxuriesToday(g, 'leon', { made: 5, kinds: { silk: 5 } })
  const offer = { seller: 'kanthira', buyer: 'leon', good: 'luxuries' } as const
  expect(lines(player, offer, g)).toContain(
    'Kanthira makes: Spices (rare in Leon), Silk, plain ones',
  )
  expect(lines(player, { ...offer, good: 'food' }, g).some((l) => l.includes('makes: '))).toBe(
    false,
  )
})

test("a middleman's forecast names large countries' terms at each end, and each landing port", () => {
  const between = (seller: string, buyer: string) => ({ seller, buyer, good: 'food' }) as const
  const mine = lines('aidmir', between('kanthira', 'himesh'))
  expect(mine).toContain(
    "We're a large country: we pay Kanthira 25% more until our relationship is 60 (now 50)",
  )
  expect(mine).toContain(
    "We're a large country: we sell to Himesh for 25% less until our relationship is 60 (now 50)",
  )
  expect(lines(player, between('leon', 'muberk'))).toContain(
    'Muberk is a large country: it pays 25% more until our relationship is 60 (now 50)',
  )
  for (const offer of [between('himesh', 'kanthira'), between('kanthira', 'himesh')])
    expect(lines('mercia', offer).filter((l) => l.includes('overland'))).toEqual([
      'For Himesh it lands at Paschimar, then overland',
    ])
})

test('a middleman forecast says when the buyer pays no more than the seller asks', () => {
  const offer = middlemen(gap, 'equipment')[0]!.offer
  const back = { seller: offer.buyer, buyer: offer.seller, good: 'equipment' } as const
  const { buys, sells } = middlemanPrices(gap, rules, player, back)
  expect(sells).toBeLessThanOrEqual(buys)
  const name = (c: string) => text.t(`country.${c}.name`)
  expect(lines(player, back, gap)).toContain(
    `${name(back.buyer)} pays no more than ${name(back.seller)} asks`,
  )
  // The same country twice has none.
  expect(lines(player, { ...offer, buyer: offer.seller }, gap)).toEqual([])
})

test("the player is shown middleman deals with its AI's rivals too", () => {
  // Aidmir's AI never trades with Mercia; the player may.
  const friends = withRelation(newGame(rules, 1, 'aidmir'), 'aidmir', 'mercia', 70)
  const g = withGap(setStock(friends, 'aidmir', 'gold', fixed(5_000)), 'mercia', 'leon')
  const deals = dealRows(g, rules, 'aidmir', text, { good: 'equipment', direction: 'middleman' })
  expect(deals.map((d) => d.offer)).toContainEqual({
    seller: 'mercia',
    buyer: 'leon',
    good: 'equipment',
  })
})
