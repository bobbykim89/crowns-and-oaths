import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  advanceDay,
  applyCommand,
  emptyLedger,
  fixed,
  newGame,
  editCost,
  fullStaff,
  middlemanPrices,
  monthlyCapacity,
  openingCost,
  percent,
  routeNeed,
  toNumber,
  type Command,
  type GameState,
  type Route,
  type TradeGood,
} from '../sim'
import {
  setStock,
  treaty,
  withFinishedResearch,
  withMeter,
  withMiddleman,
  withTreaty,
  withWar,
} from '../sim/test-rules'
import { provinceEconomyView, topBarView } from './economy-view'
import { stabilityView } from './stability-view'
import { priceText } from './trade-deals'
import { tradeLinePoints, tradeLines, tradeView } from './trade-view'
import type { TradeDraft } from './ui-state'

// The base game as Seirone: its trading port in Torvik gives it one merchant; Leon (70) has an artisan
// guild and is reached overland; the Archipelago Natives' islands are on the far ocean.
const { rules, text } = await loadBaseContent()
const player = 'seirone'
const start = () => newGame(rules, 1, player)

function act(state: GameState, command: Command): GameState {
  const result = applyCommand(state, rules, player, command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

const buyLuxuries: TradeDraft = {
  kind: 'international',
  partner: 'leon',
  good: 'luxuries',
  direction: 'buy',
}
const view = (g: GameState, draft: TradeDraft = buyLuxuries) =>
  tradeView(g, rules, player, text, draft)
const opened = () =>
  act(start(), { type: 'openRoute', partner: 'leon', good: 'luxuries', direction: 'buy' })

test('the trade view counts merchants and lists routes', () => {
  expect(view(start()).merchants).toBe('Merchants 0 of 1 working')
  expect(view(start()).routes).toEqual([])
  const g = opened()
  expect(view(g).merchants).toBe('Merchants 1 of 1 working')
  expect(view(g).routes).toHaveLength(1)
})

test('a route row says what it moves, its relationship and why it moved less', () => {
  const g = opened()
  const [row] = view(g).routes
  expect(row).toMatchObject({
    id: 'route-1',
    name: text.t('country.leon.name'),
    what: 'Buy luxuries',
    merchants: '1 merchant',
    relationship: 'Trade relationship 20 → 6 gold a month',
    lastMonth: '',
    note: null,
  })
  expect(row!.actions.map((a) => a.testId)).toEqual([
    'trade-stop-route-1',
    'trade-close-route-1',
    'trade-add-merchant-route-1',
    'trade-remove-merchant-route-1',
  ])
  expect(row!.actions[2]!.disabled).toBe('No free merchant')
  expect(row!.actions[3]!.disabled).toBe('A route needs a merchant; close it instead')
  // In debt: the day's tax comes in before trade runs, and still leaves nothing to pay with.
  const broke = advanceDay(setStock(g, player, 'gold', fixed(-100)), rules)
  expect(view(broke).routes[0]!.note).toBe('Not enough gold')
  const short = {
    ...g,
    trade: { ...g.trade, routes: [{ ...g.trade.routes[0]!, limit: 'cargo' as const }] },
  }
  expect(view(short).routes[0]!.note).toBe('Not enough cargo ships')
  const stopped = act(g, { type: 'routeAction', route: 'route-1', action: 'stop' })
  expect(view(stopped).routes[0]!.note).toBe('Stopped')
  expect(view(stopped).routes[0]!.actions[0]!.testId).toBe('trade-resume-route-1')
  // A month later the row shows what it moved and paid.
  let month = g
  for (let i = 0; i < 31; i++) month = advanceDay(month, rules)
  expect(view(month).routes[0]!.lastMonth).toMatch(
    /^Luxuries \+[\d.]+, Gold -[\d.]+, Tariff \+[\d.]+$/,
  )
})

test('a sea route says the cargo ships it needs, and the panel how much sea trade moves', () => {
  expect(view(opened()).cargo).toBeNull()
  expect(view(opened()).routes[0]!.cargo).toBeNull()
  const g = act(start(), {
    type: 'openRoute',
    partner: 'dagoria',
    good: 'luxuries',
    direction: 'buy',
  })
  const route = g.trade.routes[0]!
  const need = routeNeed(g, rules, route)
  expect(view(g).routes[0]!.cargo).toBe(`Needs ${need} cargo ship${need === 1 ? '' : 's'}`)
  // Three routes like it, and cargo for two of them: two thirds of sea trade moves.
  const three: GameState = {
    ...g,
    trade: {
      ...g.trade,
      routes: [route, { ...route, id: 'route-8' }, { ...route, id: 'route-9' }],
    },
    navy: { ...g.navy, merchant: { [player]: { caravel: 2 * need, carrack: 0, galleon: 0 } } },
  }
  expect(view(three).cargo).toBe(`Cargo ${2 * need} of ${3 * need} needed: 67% of sea trade moves`)
})

test('a domestic route shows its tax bonus', () => {
  const g = act(start(), { type: 'openDomesticRoute', province: 'seirone' })
  expect(view(g).routes[0]).toMatchObject({
    name: text.t('province.seirone.name'),
    what: 'Domestic',
    lastMonth: 'Tax +5%',
  })
})

test('the Open button names the cost and greys with the reason for the draft', () => {
  const g = start()
  const cost = text.number(toNumber(openingCost(g, rules, player, 'international')), {
    decimals: 0,
  })
  const open = view(g).newRoute.open
  expect(open.label).toBe(`Open (-${cost} gold)`)
  expect(open.disabled).toBeNull()
  expect(open.command).toEqual({
    type: 'openRoute',
    partner: 'leon',
    good: 'luxuries',
    direction: 'buy',
  })
  expect(open.testId).toBe('trade-open')
  const far = view(g, { ...buyLuxuries, partner: 'archipelago_natives' }).newRoute.open
  expect(far.disabled).toBe(`No land or sea path to ${text.t('country.archipelago_natives.name')}`)
  expect(view(opened()).newRoute.open.disabled).toBe('Already trading this')
  expect(view(opened(), { ...buyLuxuries, good: 'food' }).newRoute.open.disabled).toBe(
    'No free merchant',
  )
  const domestic = view(g, { kind: 'domestic', province: 'seirone' }).newRoute.open
  expect(domestic.command).toEqual({ type: 'openDomesticRoute', province: 'seirone' })
})

test("the route editor names the edit's cost and greys with the reason", () => {
  const g = opened()
  // Closed: the row offers Edit with its good and direction to start from.
  expect(view(g).routes[0]!.edit).toEqual({ good: 'luxuries', direction: 'buy' })
  expect(view(g).routes[0]!.editor).toBeNull()
  const editing = (good: 'luxuries' | 'food', direction: 'buy' | 'sell') =>
    tradeView(g, rules, player, text, buyLuxuries, { route: 'route-1', good, direction }).routes[0]!
      .editor!
  const cost = text.number(toNumber(editCost(g, rules, player)), { decimals: 0 })
  const same = editing('luxuries', 'buy')
  expect(same.good).toBe('luxuries')
  expect(same.direction).toBe('buy')
  expect(same.goods.map((x) => x.id)).toEqual([
    'food',
    'goods',
    'minerals',
    'equipment',
    'luxuries',
    'coal',
  ])
  expect(same.apply.label).toBe(`Change: ${cost} gold`)
  expect(same.apply.testId).toBe('trade-edit-apply-route-1')
  expect(same.apply.disabled).toBe('No change')
  const food = editing('food', 'sell')
  expect(food.apply.disabled).toBeNull()
  expect(food.apply.command).toEqual({
    type: 'editRoute',
    route: 'route-1',
    good: 'food',
    direction: 'sell',
  })
  // A domestic route has no Edit.
  const home = act(start(), { type: 'openDomesticRoute', province: 'seirone' })
  expect(view(home).routes[0]!.edit).toBeNull()
})

test('the partner list offers every other country awake, then each of our provinces as domestic', () => {
  const { partners, goods, draft } = view(start(), { ...buyLuxuries, partner: null }).newRoute
  // A dormant country holds nothing to trade with.
  const countries = rules.countries.filter(
    (c) => c !== player && !rules.factions.dormant.includes(c),
  )
  expect(countries.length).toBe(rules.countries.length - 1 - rules.factions.dormant.length)
  const mine = rules.provinces.filter((p) => rules.start.owners[p.key] === player)
  expect(partners.map((p) => p.value)).toEqual([
    ...countries,
    ...mine.map((p) => `province:${p.key}`),
  ])
  expect(partners.at(-mine.length)!.label).toBe(
    `Domestic: ${text.t(`province.${mine[0]!.key}.name`)}`,
  )
  expect(goods.map((g) => g.value)).toEqual([
    'food',
    'goods',
    'minerals',
    'equipment',
    'luxuries',
    'coal',
  ])
  expect(goods[1]!.label).toBe('Consumer goods')
  expect(draft).toEqual({ ...buyLuxuries, partner: countries[0] })
})

test('the gold tooltip shows routes opened, trade and tariffs', () => {
  const g = advanceDay(opened(), rules)
  const gold = topBarView(g, rules, player, text).find((s) => s.id === 'gold')!
  const labels = gold.breakdown!.rows.map((r) => r.label)
  expect(labels).toContain('Routes opened')
  expect(labels).toContain('Trade')
  expect(labels).toContain('Tariffs')
})

test('the luxuries tooltip shows bought and sold', () => {
  const g = advanceDay(opened(), rules)
  const luxuries = topBarView(g, rules, player, text).find((s) => s.id === 'luxuries')!
  // Leon's starting guild makes plain ones.
  expect(luxuries.breakdown!.rows.map((r) => r.label)).toContain('Others bought')
})

test('the stability tooltip shows variety', () => {
  const g = start()
  const month = {
    ...emptyLedger(),
    luxuriesBought: fixed(1000),
    luxuriesWorth: fixed(1500),
    luxuriesWanted: fixed(10),
    luxuryKinds: ['silver', 'silk'],
    days: 1,
  }
  const varied = {
    ...g,
    countries: { ...g.countries, [player]: { ...g.countries[player]!, month } },
  }
  expect(stabilityView(varied, rules, player, text).breakdown.notes).toContain(
    'Rare luxuries of 2 kinds: +2',
  )
})

test('the trade lines follow the routes', () => {
  const g = opened()
  expect(tradeLines(g, rules, player)).toEqual({
    routes: [{ partner: 'leon', active: true, sea: null }],
    domestic: [],
  })
  const stopped = act(g, { type: 'routeAction', route: 'route-1', action: 'stop' })
  expect(tradeLines(stopped, rules, player).routes).toEqual([
    { partner: 'leon', active: false, sea: null },
  ])
  const home = act(act(stopped, { type: 'routeAction', route: 'route-1', action: 'close' }), {
    type: 'openDomesticRoute',
    province: 'seirone',
  })
  expect(tradeLines(home, rules, player)).toEqual({ routes: [], domestic: ['seirone'] })
})

test('a province with a domestic route notes its trade tax', () => {
  const g = act(start(), { type: 'openDomesticRoute', province: 'seirone' })
  const gold = provinceEconomyView(g, rules, 'seirone', text, player)!.produces.find(
    (p) => p.id === 'gold',
  )!
  expect(gold.breakdown!.notes).toContain('Domestic trade: tax +5%')
})

test("a sea route's line runs port to port through its zones", () => {
  const g = act(start(), { type: 'openRoute', partner: 'dagoria', good: 'food', direction: 'sell' })
  const [route] = tradeLines(g, rules, player).routes
  expect(route).toEqual({
    partner: 'dagoria',
    active: true,
    sea: { from: 'torvik', zones: ['grey_reach'], to: 'dagor', overland: false },
  })
  const centre = (key: string) => ({ x: key.length, y: key.charCodeAt(0) })
  expect(tradeLinePoints(g, player, route!, centre)).toEqual(
    ['torvik', 'grey_reach', 'dagor'].map(centre),
  )
  // A land route runs capital to capital.
  const land = { partner: 'leon', active: true, sea: null }
  expect(tradeLinePoints(g, player, land, centre)).toEqual(
    [g.countries[player]!.capital, g.countries.leon!.capital].map((k) => centre(k!)),
  )
  // A place with no centre draws nothing.
  expect(
    tradeLinePoints(g, player, route!, (k) => (k === 'grey_reach' ? null : centre(k))),
  ).toEqual([])
})

test("a route by a landing port says so, and its line runs on to the partner's capital", () => {
  const open = (partner: string) => {
    const g = setStock(newGame(rules, 1, 'mercia'), 'mercia', 'gold', fixed(1000))
    const command = { type: 'openRoute', partner, good: 'food', direction: 'buy' } as const
    const done = applyCommand(g, rules, 'mercia', command)
    if (!done.ok) throw new Error(done.refusal.reason)
    return done.state
  }
  const row = (g: GameState) => tradeView(g, rules, 'mercia', text, buyLuxuries).routes[0]!
  const g = open('himesh')
  expect(row(g).landing).toEqual(['Lands at Paschimar, then overland'])
  const [route] = tradeLines(g, rules, 'mercia').routes
  expect(route!.sea).toMatchObject({ to: 'paschimar', overland: true })
  const centre = (key: string) => ({ x: key.length, y: key.charCodeAt(0) })
  expect(tradeLinePoints(g, 'mercia', route!, centre)).toEqual(
    [route!.sea!.from, ...route!.sea!.zones, 'paschimar', g.countries.himesh!.capital!].map(centre),
  )
  // One to the partner's own port ends there.
  const direct = open('kanthira')
  expect(row(direct).landing).toEqual([])
  expect(
    tradeLinePoints(direct, 'mercia', tradeLines(direct, rules, 'mercia').routes[0]!, centre).at(
      -1,
    ),
  ).toEqual(centre('kanthira'))
})

test("a route's row and its forecast show the price the next day charges", () => {
  const sell = { partner: 'muberk', good: 'equipment', direction: 'sell' } as const
  const stocked = setStock(start(), player, 'equipment', fixed(100_000))
  const g = setStock(setStock(stocked, 'muberk', 'equipment', 0), 'muberk', 'gold', fixed(100_000))
  const shown = view(g, { kind: 'international', ...sell }).newRoute.forecast[0]!
  const running = act(g, { type: 'openRoute', ...sell })
  const price = shown.replace('Price there: ', '')
  expect(view(running).routes[0]!.price).toBe(`Price ${price}`)
  const { month } = advanceDay(running, rules).trade.routes[0]!
  expect((toNumber(month.gold) / toNumber(month.moved)).toFixed(2)).toBe(price.split(' ')[0])
})

test('the Trade panel names its research', () => {
  expect(view(start()).research).toEqual([])
  const g = withFinishedResearch(opened(), rules, player, [
    'merchant_charters_1',
    'merchant_charters_2',
    'merchant_charters_3',
    'trade_contracts_1',
    'trade_contracts_2',
    'trade_contracts_3',
    'harbor_expansion_1',
    'customs_houses',
  ])
  const and = text.t('ui.list.separator')
  expect(view(g).research).toEqual([
    'Merchant Charters III: Merchant guild merchants +3',
    `Trade Contracts III: Trade capacity +90%${and}Domestic route capacity +30%`,
    `Harbor Expansion I: Sea route tariffs +5%${and}Sea route growth +5%`,
    'Customs Houses: Tariffs +10%',
  ])
  // The route's capacity counts Trade Contracts: 6 gold × 1.9.
  expect(view(g).routes[0]!.relationship).toBe('Trade relationship 20 → 11 gold a month')
})

test("the Trade panel names the Merchant Council's hold on its income", () => {
  expect(view(start()).faction).toEqual([])
  const mercia = newGame(rules, 1, 'mercia')
  const weak = withMeter(mercia, 'mercia', 'councilPower', fixed(25))
  expect(tradeView(weak, rules, 'mercia', text, buyLuxuries).faction).toEqual([
    'Merchant Council -20%',
  ])
})

test("the Trade panel names a decision's bonus to trade income: Form the Kush Empire's +10%", () => {
  const g = newGame(rules, 1, 'madhyavar')
  const bonused: GameState = {
    ...g,
    factions: {
      ...g.factions,
      madhyavar: { ...g.factions.madhyavar!, bonuses: { 'trade.income': percent(10) } },
    },
  }
  expect(tradeView(bonused, rules, 'madhyavar', text, buyLuxuries).faction).toContain(
    'The Kush kingdoms +10%',
  )
})

test('a route shows the price it trades at, and its capacity at that price', () => {
  const priced = (factor: number): GameState => {
    const g = opened()
    const prices = { ...rules.trade.values, luxuries: rules.trade.values.luxuries * factor }
    return { ...g, countries: { ...g.countries, leon: { ...g.countries.leon!, prices } } }
  }
  const row = (g: GameState) => view(g).routes[0]!
  // A new route carries 6 gold's worth at the base price.
  expect(row(priced(1)).price).toBe('Price 0.10 (fair)')
  expect(row(priced(1)).relationship).toBe('Trade relationship 20 → 6 gold a month')
  expect(row(priced(2)).price).toBe('Price 0.20 (scarce)')
  expect(row(priced(2)).relationship).toBe('Trade relationship 20 → 12 gold a month')
  expect(row(act(start(), { type: 'openDomesticRoute', province: 'seirone' })).price).toBeNull()
})

test('a route selling what its partner has enough of says so', () => {
  const g = act(start(), { type: 'openRoute', partner: 'leon', good: 'goods', direction: 'sell' })
  const noteFor = (good: TradeGood) => {
    const route = { ...g.trade.routes[0]!, good, limit: 'wants' } as Route
    return view({ ...g, trade: { ...g.trade, routes: [route] } }).routes[0]!.note
  }
  expect(noteFor('goods')).toBe('Leon has all the consumer goods it needs')
  expect(noteFor('minerals')).toBe('Leon has all the minerals it needs')
  expect(noteFor('equipment')).toBe('Leon has all the equipment it needs')
  expect(noteFor('coal')).toBe('Leon has all the coal it needs')
})

test('the imports list has every good with its switch', () => {
  const imports = (g: GameState) => view(g).imports
  expect(imports(start()).map((i) => [i.good, i.name, i.accepted])).toEqual([
    ['food', 'Food', true],
    ['goods', text.t('trade.good.goods.name'), false],
    ['minerals', 'Minerals', false],
    ['equipment', 'Equipment', false],
    ['luxuries', 'Luxuries', true],
    ['coal', 'Coal', false],
  ])
  const [food, goods] = imports(start())
  expect(food!.action.command).toEqual({ type: 'acceptImports', good: 'food', accept: false })
  expect(goods!.action.command).toEqual({ type: 'acceptImports', good: 'goods', accept: true })
  expect(goods!.action.disabled).toBeNull()
  expect(imports(act(start(), goods!.action.command))[1]!.accepted).toBe(true)
})

test("the new route shows the draft's forecast; a domestic one has none", () => {
  const { forecast } = view(start()).newRoute
  expect(forecast[0]).toMatch(/^Price there: /)
  expect(forecast.at(-1)).toBe("Estimates at this month's prices")
  expect(view(start(), { kind: 'domestic', province: 'seirone' }).newRoute.forecast).toEqual([])
})

test('the panel redraws quickly before the first month closes', () => {
  // Leon reaches the most partners. With no month closed, each country's tax is worked out from its provinces.
  const first = newGame(rules, 1, 'leon')
  let later = first
  for (let day = 0; day < 5; day++) later = advanceDay(later, rules)
  const from = performance.now()
  for (const g of [first, later])
    for (let i = 0; i < 20; i++) tradeView(g, rules, 'leon', text, buyLuxuries)
  expect(performance.now() - from).toBeLessThan(1000)
})

// A middleman route of Seirone's, its merchants given to it.
const middle = (change: Parameters<typeof withMiddleman>[2] = {}) =>
  withMiddleman(start(), [player, 'leon', 'dagoria'], { good: 'food', ...change })
const middleRow = (g: GameState) => view(g).routes[0]!

test('a middleman route names both its ends and prices, and what it carried and earned', () => {
  const g = middle({
    relationship: fixed(34),
    lastMonth: { moved: fixed(62), gold: fixed(12), tariff: fixed(1.5) },
  })
  const { buys, sells } = middlemanPrices(g, rules, player, {
    seller: 'leon',
    buyer: 'dagoria',
    good: 'food',
  })
  const price = (p: number) => priceText(rules, text, 'food', p).split(' ')[0]
  const need = routeNeed(g, rules, g.trade.routes[0]!)
  expect(need).toBeGreaterThan(0)
  expect(middleRow(g)).toMatchObject({
    name: 'Leon → Dagoria',
    what: 'Middleman: food',
    merchants: '2 merchants',
    price: `Price ${price(buys)} → ${price(sells)}`,
    lastMonth: 'Food 62, Gold +12.0, Tariff +1.5',
    cargo: `Needs ${need} cargo ship${need === 1 ? '' : 's'}`,
    edit: null,
    editor: null,
  })
  // What its capacity could earn it: the difference in price on the units it could carry.
  const units =
    toNumber(monthlyCapacity(g, rules, g.trade.routes[0]!)) / toNumber(rules.trade.values.food)
  const gold = Math.round(units * Math.max(0, toNumber(sells - buys)))
  expect(middleRow(g).relationship).toBe(`Trade relationship 34 → ${gold} gold a month`)
  expect(middleRow(middle()).lastMonth).toBe('')
})

test('a middleman route says why it moved less, and which end blocks it', () => {
  const why = (limit: Route['limit']) => middleRow(middle({ limit })).note
  expect(why('price')).toBe('Dagoria pays no more than Leon asks')
  expect(why('spare')).toBe('Leon has none to spare')
  expect(why('wants')).toBe('Dagoria has all the food it needs')
  expect(why('gold')).toBe("Dagoria can't pay")
  expect(why('cargo')).toBe('Not enough cargo ships')
  expect(why(null)).toBeNull()
  expect(middleRow(middle({ stopped: true })).note).toBe('Stopped')
  for (const [end, name] of [
    ['leon', 'Leon'],
    ['dagoria', 'Dagoria'],
  ] as const)
    expect(middleRow(withWar(middle(), [player], [end])).note).toBe(`At war with ${name}`)
})

test('a middleman route takes and frees merchants two at a time', () => {
  const g = middle()
  const { actions } = middleRow(g)
  expect(actions.map((a) => a.label)).toEqual(['Stop', 'Close', '+ 2 Merchants', '- 2 Merchants'])
  expect(actions[2]!.tooltip).toContain('Two more merchants')
  expect(actions[2]!.disabled).toBe('Needs two free merchants')
  expect(actions[3]!.tooltip).toContain('Frees two merchants')
  expect(actions[3]!.disabled).toBe('It needs its two merchants; close it instead')
})

test('the new middleman route fills in its ends, and greys with the reason', () => {
  const draft: TradeDraft = { kind: 'middleman', seller: null, buyer: null, good: 'food' }
  const shown = (d: TradeDraft, g = start()) => view(g, d).newRoute
  const filled = shown(draft).draft
  const [first, second] = shown(draft).countries.map((c) => c.value)
  expect(filled).toEqual({ ...draft, seller: first, buyer: second })
  // The one chosen isn't filled in for the other.
  expect(shown({ ...draft, buyer: first! }).draft).toEqual({
    ...draft,
    seller: second,
    buyer: first,
  })
  expect(shown(draft).countries.some((c) => c.value.startsWith('province:'))).toBe(false)
  const ends = { ...draft, seller: 'leon', buyer: 'dagoria' }
  const open = shown(ends).open
  const cost = text.number(toNumber(openingCost(start(), rules, player, 'middleman')), {
    decimals: 0,
  })
  expect(open.label).toBe(`Open (-${cost} gold)`)
  expect(open.command).toEqual({
    type: 'openMiddleman',
    seller: 'leon',
    buyer: 'dagoria',
    good: 'food',
  })
  // Seirone has one merchant.
  expect(open.disabled).toBe('Needs two free merchants')
  expect(shown(ends).forecast.length).toBeGreaterThan(0)
  expect(shown({ ...ends, buyer: 'leon' }).open.disabled).toBe('Choose two different countries')
  expect(shown({ ...ends, buyer: 'leon' }).forecast).toEqual([])
})

test('a middleman route refused names the end that blocks it', () => {
  const ends: TradeDraft = { kind: 'middleman', seller: 'leon', buyer: 'dagoria', good: 'food' }
  const capital = start().countries[player]!.capital!
  const here = start().provinces[capital]!
  const staffed: GameState = {
    ...start(),
    provinces: {
      ...start().provinces,
      [capital]: {
        ...here,
        buildings: [...here.buildings, 'merchant_guild'],
        staff: [...here.staff, fullStaff(rules, 'merchant_guild', 0)],
      },
    },
  }
  const rich = setStock(staffed, player, 'gold', fixed(1_000))
  const why = (g: GameState) => view(g, ends).newRoute.open.disabled
  expect(why(rich)).toBeNull()
  for (const [end, name] of [
    ['leon', 'Leon'],
    ['dagoria', 'Dagoria'],
  ] as const) {
    expect(why(withWar(rich, [player], [end]))).toBe(`At war with ${name}`)
    expect(why(withTreaty(rich, treaty('embargo', end, player, rich.day)))).toBe(
      `An embargo stands between us and ${name}`,
    )
  }
})

test('the map draws a middleman route to each end', () => {
  const g = middle()
  expect(tradeLines(g, rules, player).routes).toEqual([
    { partner: 'leon', active: true, sea: null },
    {
      partner: 'dagoria',
      active: true,
      sea: { from: 'torvik', zones: ['grey_reach'], to: 'dagor', overland: false },
    },
  ])
  const stopped = tradeLines(middle({ stopped: true }), rules, player).routes
  expect(stopped.map((r) => r.active)).toEqual([false, false])
})

test('a middleman route that goes on overland says for which end', () => {
  const g = withMiddleman(newGame(rules, 1, 'mercia'), ['mercia', 'kanthira', 'himesh'])
  expect(tradeView(g, rules, 'mercia', text, buyLuxuries).routes[0]!.landing).toEqual([
    'For Himesh it lands at Paschimar, then overland',
  ])
})
