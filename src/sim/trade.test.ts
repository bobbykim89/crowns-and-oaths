import { expect, test } from 'vitest'
import { applyCommand, commandRefusal, type Command } from './commands'
import { withRelationChange } from './diplomacy'
import { monthOfTax } from './event-effects'
import { fixed, mul, percent } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import {
  withWar,
  setRevolt,
  setStock,
  testRules,
  treaty,
  withBuildings,
  withEast,
  withHarbour,
  withLanding,
  withRelation,
  withResearchBonuses,
  withRules,
  withTreaty,
  withJobs,
  withStaffed,
  withWorkingBuildings,
} from './test-rules'
import {
  fitMerchants,
  isActive,
  landingPorts,
  merchantsOf,
  editCost,
  baseCapacity,
  monthlyCapacity,
  openingCost,
  routeBlock,
  routeEnds,
  routePath,
  type Route,
} from './trade'
import { closeTrade, routeGrowth } from './trade-day'
import type { TradeGood } from './trade-rules'

const rules = testRules()
const game = (r: GameRules = rules) => newGame(r, 1, 'north')
/** North with a merchant guild in its capital: two merchants. */
const guilded = (r: GameRules = rules) =>
  withBuildings(game(r), 'a', ['royal_palace', 'merchant_guild'])

const ok = (state: GameState, command: Command, r: GameRules = rules, country = 'north') => {
  const result = applyCommand(state, r, country, command)
  if (!result.ok) throw new Error(`refused: ${result.refusal.reason}`)
  return result.state
}
const refusal = (state: GameState, command: Command, r: GameRules = rules, country = 'north') => {
  const result = applyCommand(state, r, country, command)
  return result.ok ? null : result.refusal
}
const sellFood = { type: 'openRoute', partner: 'south', good: 'food', direction: 'sell' } as const
const routes = (state: GameState) => state.trade.routes

test('merchants come from the buildings', () => {
  expect(merchantsOf(game(), rules, 'north')).toEqual({ total: 0, working: 0 })
  const built = withBuildings(guilded(), 'e', ['trading_port'])
  expect(merchantsOf(built, rules, 'north')).toEqual({ total: 3, working: 0 })
  expect(merchantsOf(ok(built, sellFood), rules, 'north')).toEqual({ total: 3, working: 1 })
})

test('a land path runs through friendly or unowned land, never past a country under 30', () => {
  expect(routePath(game(), rules, 'north', 'south')).toBe('land')
  // d given to east, which north counts at 20 (hostile): the only way through is shut.
  const blocked = withEast((r) => {
    r.start.owners.d = 'east'
  })
  const g = game(blocked)
  expect(routePath(g, blocked, 'north', 'south')).toBeNull()
  expect(
    routePath(withRelationChange(g, 'north', 'east', fixed(9.99)), blocked, 'north', 'south'),
  ).toBeNull()
  expect(
    routePath(withRelationChange(g, 'north', 'east', fixed(10)), blocked, 'north', 'south'),
  ).toBe('land')
})

test('a sea path needs a trading port on the same water at each end', () => {
  const r = withHarbour()
  const g = game(r)
  expect(routePath(g, r, 'north', 'east')).toBe('sea')
  expect(routePath(withBuildings(g, 'f', []), r, 'north', 'east')).toBeNull()
  const apart = withHarbour((x) => {
    x.provinces.find((p) => p.key === 'f')!.waters = ['far_sea']
  })
  expect(routePath(game(apart), apart, 'north', 'east')).toBeNull()
})

test('two ports on one body of water go by sea even with a land path', () => {
  const r = withHarbour((x) => {
    x.start.owners.d = 'east'
  })
  expect(routePath(game(r), r, 'north', 'east')).toBe('sea')
  expect(routePath(withBuildings(game(r), 'f', []), r, 'north', 'east')).toBe('land')
})

// Overland from a friendly port (Phase 20b).

test('goods land at a friendly port and go on overland', () => {
  const r = withLanding()
  const g = game(r)
  expect(routePath(g, r, 'north', 'south')).toBe('sea')
  expect(landingPorts(g, r, 'north', 'south')).toEqual(['f'])
  expect(routeBlock(g, r, 'north', 'south')).toBeNull()
  // The other way nothing sails: south has no port of its own.
  expect(routePath(g, r, 'south', 'north')).toBeNull()
  // Nor does north, without one.
  expect(routePath(withBuildings(g, 'e', []), r, 'north', 'south')).toBeNull()
  expect(routePath(withBuildings(g, 'f', []), r, 'north', 'south')).toBeNull()
})

test('a direct sea path comes first, then land, then a landing port', () => {
  const direct = withLanding((r) => {
    const c = r.provinces.find((p) => p.key === 'c')!
    c.features = ['desert', 'shore']
    c.waters = ['north_sea']
    r.start.buildings.c = ['royal_palace', 'trading_port']
  })
  expect(routePath(game(direct), direct, 'north', 'south')).toBe('sea')
  expect(landingPorts(game(direct), direct, 'north', 'south')).toEqual([])
  const land = withLanding((r) => {
    r.provinces.find((p) => p.key === 'a')!.neighbors = ['b', 'd']
    r.provinces.find((p) => p.key === 'd')!.neighbors = ['a', 'c', 'f']
  })
  expect(routePath(game(land), land, 'north', 'south')).toBe('land')
  expect(landingPorts(game(land), land, 'north', 'south')).toEqual([])
})

test('a landing port needs a relationship of 30 and no war', () => {
  const r = withLanding()
  const g = game(r)
  const at = (points: number) => withRelation(g, 'north', 'east', points)
  expect(routePath(at(30), r, 'north', 'south')).toBe('sea')
  expect(routePath(at(29), r, 'north', 'south')).toBeNull()
  expect(routeBlock(at(29), r, 'north', 'south')).toBe('noPath')
  // A war shuts it the same day, whatever they think of each other, and peace opens it again.
  const war = withWar(g, ['north'], ['east'])
  expect(routePath(war, r, 'north', 'south')).toBeNull()
  expect(landingPorts(war, r, 'north', 'south')).toEqual([])
  expect(routePath(g, r, 'north', 'south')).toBe('sea')
  // Another's war is none of ours.
  expect(routePath(withWar(g, ['south'], ['east']), r, 'north', 'south')).toBe('sea')
})

test('the land beyond must be ours to cross', () => {
  // West, whom north doesn't trust, holds d, between the port and south.
  const shut = withLanding((r) => {
    r.countries.push('west')
    r.dynasty.realms.west = { government: 'empire', culture: 'test' }
    r.start.dynasties.west = r.start.dynasties.east!
    r.start.owners.d = 'west'
  })
  const g = game(shut)
  expect(routePath(g, shut, 'north', 'south')).toBeNull()
  const friends = withRelation(g, 'north', 'west', 40)
  expect(routePath(friends, shut, 'north', 'south')).toBe('sea')
  expect(routePath(withWar(friends, ['north'], ['west']), shut, 'north', 'south')).toBeNull()
})

test('opening a route pays a month of tax, never under 10 gold, and uses a merchant', () => {
  const g = guilded()
  const cost = openingCost(g, rules, 'north', 'international')
  expect(cost).toBe(Math.max(monthOfTax(g, rules, 'north'), fixed(10)))
  const after = ok(g, sellFood)
  expect(after.countries.north!.stock.gold).toBe(g.countries.north!.stock.gold - cost)
  expect(after.countries.north!.month.gold.routes).toBe(-cost)
  const [route] = routes(after)
  expect(route).toMatchObject({
    owner: 'north',
    kind: 'international',
    partner: 'south',
    good: 'food',
    direction: 'sell',
    merchants: 1,
    relationship: fixed(20),
    stopped: false,
    limit: null,
    lastMonth: null,
  })
  // South's own month of tax is tiny: it would pay the 10-gold floor.
  expect(openingCost(g, rules, 'south', 'international')).toBe(fixed(10))
})

test('a domestic route costs half', () => {
  const g = guilded()
  const cost = openingCost(g, rules, 'north', 'domestic')
  expect(cost).toBe(mul(openingCost(g, rules, 'north', 'international'), percent(50)))
  const after = ok(g, { type: 'openDomesticRoute', province: 'b' })
  expect(after.countries.north!.stock.gold).toBe(g.countries.north!.stock.gold - cost)
  expect(routes(after)[0]).toMatchObject({ kind: 'domestic', province: 'b', merchants: 1 })
})

test('every odd trade command is refused with its reason, and the state is unchanged', () => {
  const g = guilded()
  const reason = (state: GameState, command: Command, r: GameRules = rules) =>
    refusal(state, command, r)?.reason
  expect(reason(g, { ...sellFood, partner: 'north' })).toBe('ui.diplomacy.self')
  expect(reason(g, { ...sellFood, partner: 'nowhere' })).toBe('ui.diplomacy.unknownCountry')
  expect(reason(g, { ...sellFood, good: 'gems' as 'food' })).toBe('ui.trade.unknownGood')
  expect(reason(game(), sellFood)).toBe('ui.trade.noMerchant')
  expect(reason(ok(g, sellFood), sellFood)).toBe('ui.trade.alreadyOpen')
  // The same good the other way is a different route.
  expect(reason(ok(g, sellFood), { ...sellFood, direction: 'buy' })).toBeUndefined()
  expect(reason(withTreaty(g, treaty('embargo', 'north', 'south', g.day)), sellFood)).toBe(
    'ui.trade.embargo',
  )
  expect(reason(withTreaty(g, treaty('embargo', 'south', 'north', g.day)), sellFood)).toBe(
    'ui.trade.embargo',
  )
  expect(refusal(withRelationChange(g, 'north', 'south', fixed(-20.01)), sellFood)).toEqual({
    reason: 'ui.trade.refuses',
    params: { country: 'south', value: '30' },
  })
  expect(reason(withRelationChange(g, 'north', 'south', fixed(-20)), sellFood)).toBeUndefined()
  const r = withHarbour()
  const harbour = withBuildings(withBuildings(game(r), 'f', []), 'a', [
    'royal_palace',
    'merchant_guild',
  ])
  expect(refusal(harbour, { ...sellFood, partner: 'east' }, r)).toEqual({
    reason: 'ui.trade.noPath',
    params: { country: 'east' },
  })
  expect(reason(setStock(g, 'north', 'gold', fixed(5)), sellFood)).toBe('ui.trade.needGold')
  expect(reason(g, { type: 'openDomesticRoute', province: 'c' })).toBe('ui.build.notYours')
  expect(reason(g, { type: 'openDomesticRoute', province: 'zz' })).toBe('ui.build.notYours')
  const domestic = ok(g, { type: 'openDomesticRoute', province: 'b' })
  expect(reason(domestic, { type: 'openDomesticRoute', province: 'b' })).toBe(
    'ui.trade.alreadyOpen',
  )
  const opened = ok(g, sellFood)
  const id = routes(opened)[0]!.id
  expect(reason(opened, { type: 'routeAction', route: 'route-99', action: 'stop' })).toBe(
    'ui.trade.noRoute',
  )
  expect(
    refusal(opened, { type: 'routeAction', route: id, action: 'stop' }, rules, 'south')?.reason,
  ).toBe('ui.trade.noRoute')
  expect(reason(opened, { type: 'routeAction', route: id, action: 'resume' })).toBe(
    'ui.trade.notStopped',
  )
  expect(reason(opened, { type: 'routeAction', route: id, action: 'removeMerchant' })).toBe(
    'ui.trade.lastMerchant',
  )
  const stopped = ok(opened, { type: 'routeAction', route: id, action: 'stop' })
  expect(reason(stopped, { type: 'routeAction', route: id, action: 'stop' })).toBe(
    'ui.trade.alreadyStopped',
  )
})

test('editing a route changes its good and direction, keeps its relationship and merchants, and costs half an opening', () => {
  let g = ok(guilded(), sellFood)
  const id = routes(g)[0]!.id
  g = ok(g, { type: 'routeAction', route: id, action: 'addMerchant' })
  const before = routes(g)[0]!
  g = {
    ...g,
    trade: { ...g.trade, routes: [{ ...before, relationship: fixed(60), limit: 'cargo' }] },
  }
  const cost = editCost(g, rules, 'north')
  expect(cost).toBe(mul(openingCost(g, rules, 'north', 'international'), percent(50)))
  const after = ok(g, { type: 'editRoute', route: id, good: 'goods', direction: 'buy' })
  expect(routes(after)).toHaveLength(1)
  expect(routes(after)[0]).toEqual({
    ...routes(g)[0]!,
    good: 'goods',
    direction: 'buy',
    limit: null,
  })
  expect(after.countries.north!.stock.gold).toBe(g.countries.north!.stock.gold - cost)
  expect(after.countries.north!.month.gold.routes).toBe(g.countries.north!.month.gold.routes - cost)
  // The direction alone is a change too.
  expect(refusal(g, { type: 'editRoute', route: id, good: 'food', direction: 'buy' })).toBeNull()
})

test('an edit is refused with its reason, and nothing is paid', () => {
  // Food and Goods sold to South, and (apart) a domestic route.
  const g = ok(ok(guilded(), sellFood), { ...sellFood, good: 'goods' })
  const [food, goods] = routes(g)
  const home = ok(guilded(), { type: 'openDomesticRoute', province: 'b' })
  const reason = (state: GameState, command: Command, country = 'north') =>
    refusal(state, command, rules, country)?.reason
  const edit = (route: string, good = 'minerals', direction: 'buy' | 'sell' = 'sell') =>
    ({ type: 'editRoute', route, good, direction }) as Command
  expect(reason(g, edit('route-99'))).toBe('ui.trade.noRoute')
  expect(reason(g, edit(food!.id), 'south')).toBe('ui.trade.noRoute')
  expect(reason(home, edit(routes(home)[0]!.id))).toBe('ui.trade.editDomestic')
  expect(reason(g, edit(food!.id, 'gems'))).toBe('ui.trade.unknownGood')
  expect(reason(g, edit(food!.id, 'food'))).toBe('ui.trade.unchanged')
  // Goods to South is open already, the same way.
  expect(reason(g, edit(food!.id, 'goods'))).toBe('ui.trade.alreadyOpen')
  expect(reason(g, edit(goods!.id, 'food', 'buy'))).toBeUndefined()
  expect(reason(setStock(g, 'north', 'gold', fixed(1)), edit(food!.id))).toBe('ui.trade.needGold')
})

test('merchants are added and removed, never past the total', () => {
  const opened = ok(guilded(), sellFood)
  const id = routes(opened)[0]!.id
  const two = ok(opened, { type: 'routeAction', route: id, action: 'addMerchant' })
  expect(routes(two)[0]!.merchants).toBe(2)
  expect(merchantsOf(two, rules, 'north')).toEqual({ total: 2, working: 2 })
  expect(refusal(two, { type: 'routeAction', route: id, action: 'addMerchant' })?.reason).toBe(
    'ui.trade.noMerchant',
  )
  const one = ok(two, { type: 'routeAction', route: id, action: 'removeMerchant' })
  expect(routes(one)[0]!.merchants).toBe(1)
})

test('stop, resume and close', () => {
  const g = guilded()
  const opened = ok(g, sellFood)
  const id = routes(opened)[0]!.id
  const stopped = ok(opened, { type: 'routeAction', route: id, action: 'stop' })
  expect(routes(stopped)[0]!.stopped).toBe(true)
  // A stopped route keeps its merchant.
  expect(merchantsOf(stopped, rules, 'north').working).toBe(1)
  const resumed = ok(stopped, { type: 'routeAction', route: id, action: 'resume' })
  expect(routes(resumed)[0]!.stopped).toBe(false)
  const closed = ok(resumed, { type: 'routeAction', route: id, action: 'close' })
  expect(routes(closed)).toEqual([])
  expect(merchantsOf(closed, rules, 'north').working).toBe(0)
  // Reopening pays again, under a new ID.
  const gold = closed.countries.north!.stock.gold
  const again = ok(closed, sellFood)
  expect(again.countries.north!.stock.gold).toBeLessThan(gold)
  expect(routes(again)[0]!.id).not.toBe(id)
})

test('losing a building takes merchants off the newest routes', () => {
  // A guild (2) and a port (1): three routes of one merchant each.
  let g = withBuildings(guilded(), 'e', ['trading_port'])
  g = ok(g, sellFood)
  g = ok(g, { ...sellFood, good: 'goods' })
  g = ok(g, { type: 'openDomesticRoute', province: 'b' })
  const [first] = routes(g) as Route[]
  // The guild burns: one merchant is left, for the oldest route.
  const burned = fitMerchants(withBuildings(g, 'a', ['royal_palace']), rules)
  expect(routes(burned).map((r) => r.id)).toEqual([first!.id])
  expect(merchantsOf(burned, rules, 'north')).toEqual({ total: 1, working: 1 })
  // With merchants enough, nothing changes.
  expect(fitMerchants(g, rules)).toBe(g)
  // A newest route with two merchants gives one back before closing.
  const two = ok(ok(withBuildings(guilded(), 'e', ['trading_port']), sellFood), {
    type: 'openDomesticRoute',
    province: 'b',
  })
  const id = routes(two)[1]!.id
  const doubled = ok(two, { type: 'routeAction', route: id, action: 'addMerchant' })
  const lost = fitMerchants(withBuildings(doubled, 'e', []), rules)
  expect(routes(lost).map((r) => r.merchants)).toEqual([1, 1])
  // A province in revolt still counts its buildings.
  expect(merchantsOf(setRevolt(g, 'a'), rules, 'north').total).toBe(3)
})

test("a building lost to an event's answer takes its merchants at once, while paused", () => {
  // An earthquake-like event whose answer burns the targeted building.
  const r = withRules((x) => {
    x.events = {
      ...x.events,
      events: [
        ...x.events.events,
        {
          id: 'quake',
          scope: 'province',
          who: null,
          conditions: [],
          weight: 0,
          cooldownMonths: 0,
          defaultOption: 'ruins',
          options: [{ id: 'ruins', effects: [{ kind: 'loseBuilding' }] }],
        },
      ],
    }
  })
  let g = withBuildings(guilded(r), 'e', ['trading_port'])
  g = ok(g, sellFood, r)
  g = ok(g, { ...sellFood, good: 'goods' }, r)
  g = ok(g, { type: 'openDomesticRoute', province: 'b' }, r)
  const oldest = routes(g)[0]!.id
  const north = g.countries.north!
  const targets = {
    province: 'a',
    building: 'merchant_guild',
    advisorType: null,
    advisor: null,
    person: null,
    subject: null,
    matches: [],
  }
  const waiting = {
    ...g,
    countries: {
      ...g.countries,
      north: {
        ...north,
        pending: [
          { kind: 'event' as const, instance: 'quake-1', event: 'quake', day: g.day, targets },
        ],
      },
    },
  }
  const burned = ok(waiting, { type: 'answerEvent', instance: 'quake-1', option: 'ruins' }, r)
  expect(burned.provinces.a!.buildings).toEqual(['royal_palace'])
  // No day has passed: the guild's two merchants have already left the newest routes.
  expect(routes(burned).map((x) => x.id)).toEqual([oldest])
  expect(merchantsOf(burned, r, 'north')).toEqual({ total: 1, working: 1 })
})

test('a route across the sides is blocked by the war', () => {
  const g = game()
  expect(routeBlock(g, rules, 'north', 'south')).toBeNull()
  const war = withWar(g, ['north'], ['south'])
  expect(routeBlock(war, rules, 'north', 'south')).toBe('war')
  expect(refusal(withWar(guilded(), ['north'], ['south']), sellFood)?.reason).toBe('ui.trade.atWar')
})

test('Merchant Charters add merchants to a guild', () => {
  const charters = { 'building.merchant_guild.merchants': fixed(1) }
  expect(merchantsOf(withResearchBonuses(guilded(), 'north', charters), rules, 'north').total).toBe(
    3,
  )
  // A guild outside the capital doesn't work: no merchants, research or not.
  const away = withResearchBonuses(
    withBuildings(game(), 'b', ['merchant_guild']),
    'north',
    charters,
  )
  expect(merchantsOf(away, rules, 'north').total).toBe(0)
  // South's research gives north nothing.
  expect(merchantsOf(withResearchBonuses(guilded(), 'south', charters), rules, 'north').total).toBe(
    2,
  )
})

test("a building's terrain gives its merchants, and Merchant Charters add to them", () => {
  // A modded guild whose merchants come only on plains (a, north's capital, is plains).
  const plainsGuild = withRules((r) => {
    const guild = r.buildings.find((b) => b.id === 'merchant_guild')!
    guild.effects = { ...guild.effects, merchants: 0 }
    guild.inTerrain = { plains: { merchants: 2 } }
  })
  const charters = { 'building.merchant_guild.merchants': fixed(1) }
  expect(merchantsOf(guilded(plainsGuild), plainsGuild, 'north').total).toBe(2)
  expect(
    merchantsOf(withResearchBonuses(guilded(plainsGuild), 'north', charters), plainsGuild, 'north')
      .total,
  ).toBe(3)
})

test('a route with many merchants and Trade Contracts holds its capacity without overflowing', () => {
  const g = withResearchBonuses(ok(guilded(), sellFood), 'north', { 'trade.capacity': percent(30) })
  const route = (merchants: number): Route => ({
    ...routes(g)[0]!,
    merchants,
    relationship: fixed(100),
  })
  // 15 gold a merchant at full relationship, × 1.3.
  expect(monthlyCapacity(g, rules, route(232))).toBe(fixed(4_524))
  expect(monthlyCapacity(g, rules, route(400))).toBe(fixed(7_800))
})

test("Trade Contracts raise a route's capacity", () => {
  const g = ok(guilded(), sellFood)
  const route = routes(g)[0]!
  const contracted = withResearchBonuses(g, 'north', { 'trade.capacity': percent(10) })
  expect(monthlyCapacity(contracted, rules, route)).toBe(
    mul(monthlyCapacity(g, rules, route), percent(110)),
  )
  // The partner's research doesn't count.
  const theirs = withResearchBonuses(g, 'south', { 'trade.capacity': percent(10) })
  expect(monthlyCapacity(theirs, rules, route)).toBe(monthlyCapacity(g, rules, route))
})

test('a domestic route has its own capacity and its own share of Trade Contracts', () => {
  const r = withRules((x) => {
    x.trade.merchantGoldPerMonth = fixed(30)
    x.trade.domestic.merchantGoldPerMonth = fixed(15)
  })
  const g = withResearchBonuses(ok(guilded(r), sellFood, r), 'north', {
    'trade.capacity': percent(30),
    'trade.domesticCapacity': percent(10),
  })
  const abroad: Route = { ...routes(g)[0]!, relationship: fixed(100) }
  const { id, owner, merchants, relationship, stopped, since, month, lastMonth, limit } = abroad
  const shared = { id, owner, merchants, relationship, stopped, since, month, lastMonth, limit }
  const home: Route = { ...shared, kind: 'domestic', province: 'a' }
  expect(monthlyCapacity(g, r, abroad)).toBe(fixed(39))
  expect(monthlyCapacity(g, r, home)).toBe(fixed(16.5))
  expect([baseCapacity(r, abroad), baseCapacity(r, home)]).toEqual([fixed(30), fixed(15)])
})

test("a merchant guild's merchants scale with its staff, rounded up", () => {
  const r = withJobs({ merchant_guild: { middle: 1000 }, trading_port: { lowWage: 1000 } })
  const s = withStaffed(game(r), 'a', ['royal_palace', 'merchant_guild'], [{}, { middle: 250 }])
  // The guild's 2 at a quarter: 1 (0.5 rounded up); an empty port: none.
  expect(merchantsOf(withStaffed(s, 'e', ['trading_port'], []), r, 'north').total).toBe(1)
  // The port's 1 at half: 1.
  expect(
    merchantsOf(withStaffed(s, 'e', ['trading_port'], [{ lowWage: 500 }]), r, 'north').total,
  ).toBe(2)
})

test('a port that loses a few of its workers keeps its merchants and its routes', () => {
  const r = withJobs({ merchant_guild: { middle: 1000 }, trading_port: { lowWage: 1000 } })
  const full = withStaffed(
    withStaffed(game(r), 'a', ['royal_palace', 'merchant_guild'], [{}, { middle: 1000 }]),
    'e',
    ['trading_port'],
    [{ lowWage: 1000 }],
  )
  let g = ok(full, sellFood, r)
  g = ok(g, { ...sellFood, good: 'goods' }, r)
  g = ok(g, { type: 'openDomesticRoute', province: 'b' }, r)
  expect(routes(g)).toHaveLength(3)
  // A plague takes 2% of each staff: every route stays open.
  const plague = withStaffed(
    withStaffed(g, 'a', ['royal_palace', 'merchant_guild'], [{}, { middle: 980 }]),
    'e',
    ['trading_port'],
    [{ lowWage: 980 }],
  )
  expect(merchantsOf(plague, r, 'north').total).toBe(3)
  expect(routes(fitMerchants(plague, r))).toHaveLength(3)
})

// What the player lets others sell it.

/** South, an AI, with a merchant guild, selling north `good`. */
const importing = (good: TradeGood, player: string | null = 'north') => {
  const s = withBuildings(newGame(rules, 1, player), 'c', ['royal_palace', 'merchant_guild'])
  const command = { type: 'openRoute', partner: 'north', good, direction: 'sell' } as const
  return { s, command }
}
const accept = (s: GameState, good: TradeGood, on: boolean) =>
  ok(s, { type: 'acceptImports', good, accept: on })

test('the player starts by accepting food and luxuries only', () => {
  expect(game().trade.imports).toEqual({
    food: true,
    luxuries: true,
    goods: false,
    minerals: false,
    equipment: false,
    coal: false,
  })
})

test('an AI may not open a route selling the player a good whose switch is off', () => {
  const { s, command } = importing('minerals')
  expect(commandRefusal(s, rules, 'south', command)).toEqual({
    reason: 'ui.trade.importsOff',
    params: { country: 'north' },
  })
  expect(commandRefusal(accept(s, 'minerals', true), rules, 'south', command)).toBeNull()
  expect(commandRefusal(s, rules, 'south', importing('food').command)).toBeNull()
})

test('a running route selling the player that good stops when the switch goes off, and runs again', () => {
  const { s, command } = importing('food')
  const open = ok(s, command, rules, 'south')
  const route = routes(open)[0]!
  expect(isActive(open, rules, route)).toBe(true)
  const off = accept(open, 'food', false)
  expect(isActive(off, rules, route)).toBe(false)
  // Its trade relationship declines, like a blocked route's.
  expect(routes(closeTrade(off, rules))[0]!.relationship).toBeLessThan(route.relationship)
  expect(isActive(accept(off, 'food', true), rules, route)).toBe(true)
})

test("the player's own routes, what others buy, and routes between AIs ignore the switches", () => {
  const { s, command } = importing('minerals')
  expect(commandRefusal(s, rules, 'south', { ...command, direction: 'buy' })).toBeNull()
  expect(commandRefusal({ ...s, player: null }, rules, 'south', command)).toBeNull()
  const mine = ok(guilded(), { ...command, partner: 'south', direction: 'buy' })
  expect(isActive(mine, rules, routes(mine)[0]!)).toBe(true)
})

test('switching an import to what it already is, or an unknown good, is refused', () => {
  const set = (good: string, on: boolean) =>
    commandRefusal(game(), rules, 'north', {
      type: 'acceptImports',
      good: good as TradeGood,
      accept: on,
    })?.reason
  expect(set('food', true)).toBe('ui.trade.unchanged')
  expect(set('coal', false)).toBe('ui.trade.unchanged')
  expect(set('gems', true)).toBe('ui.trade.unknownGood')
  expect(set('coal', true)).toBeUndefined()
})

// Middleman routes: south, with two guilds (4 merchants), between north and east, which holds d.
const between = withEast((r) => {
  r.start.owners.d = 'east'
})
const GUILDS = ['royal_palace', 'merchant_guild', 'merchant_guild']
const middle = (buildings = GUILDS) =>
  withWorkingBuildings(
    setStock(newGame(between, 1, 'south'), 'south', 'gold', fixed(1000)),
    between,
    'c',
    buildings,
  )
const carry = { type: 'openMiddleman', seller: 'north', buyer: 'east', good: 'minerals' } as const
const act = (state: GameState, command: Command) => ok(state, command, between, 'south')
const why = (state: GameState, command: Command) =>
  refusal(state, command, between, 'south')?.reason ?? null

test('a route reaches its partner, a middleman route its seller and buyer, a domestic one nobody', () => {
  const opened = act(middle(), carry)
  expect(routeEnds(routes(opened)[0]!)).toEqual(['north', 'east'])
  const sold = ok(guilded(), sellFood)
  expect(routeEnds(routes(sold)[0]!)).toEqual(['south'])
  const home = ok(guilded(), { type: 'openDomesticRoute', province: 'b' })
  expect(routeEnds(routes(home)[0]!)).toEqual([])
})

test('a middleman route opens with two merchants, for what any route abroad costs', () => {
  const s = middle()
  const opened = act(s, carry)
  expect(routes(opened)).toMatchObject([
    { kind: 'middleman', owner: 'south', seller: 'north', buyer: 'east', good: 'minerals' },
  ])
  expect(merchantsOf(opened, between, 'south')).toEqual({ total: 4, working: 2 })
  const cost = openingCost(s, between, 'south', 'international')
  expect(openingCost(s, between, 'south', 'middleman')).toBe(cost)
  expect(opened.countries.south!.stock.gold).toBe(fixed(1000) - cost)
  expect(isActive(opened, between, routes(opened)[0]!)).toBe(true)
})

test('a middleman route is refused without two free merchants, two other countries, or the gold', () => {
  expect(why(middle(), { ...carry, buyer: 'north' })).toBe('ui.trade.sameEnds')
  expect(why(middle(), { ...carry, buyer: 'south' })).toBe('ui.diplomacy.self')
  expect(why(middle(), { ...carry, seller: 'nowhere' })).toBe('ui.diplomacy.unknownCountry')
  expect(why(middle(), { ...carry, good: 'salt' as TradeGood })).toBe('ui.trade.unknownGood')
  const opened = act(middle(), carry)
  expect(why(opened, carry)).toBe('ui.trade.alreadyOpen')
  expect(why(opened, { ...carry, good: 'food' })).toBeNull()
  const busy = act(middle(GUILDS.slice(0, 2)), { type: 'openDomesticRoute', province: 'c' })
  expect(why(busy, carry)).toBe('ui.trade.needTwoMerchants')
  expect(why(setStock(middle(), 'south', 'gold', 0), carry)).toBe('ui.trade.needGold')
})

test('a middleman route is refused, and a running one blocked, while either end is', () => {
  const opened = act(middle(), carry)
  const running = (s: GameState) => isActive(s, between, routes(opened)[0]!)
  for (const end of ['north', 'east']) {
    const cold = (s: GameState) => withRelation(s, 'south', end, 29)
    // North's goods cross east's land, so without east's trust there is no way to north either.
    const reason = end === 'north' ? 'ui.trade.refuses' : 'ui.trade.noPath'
    expect(why(cold(middle()), carry), end).toBe(reason)
    expect(running(cold(opened)), end).toBe(false)
    const shut = (s: GameState) => withTreaty(s, treaty('embargo', end, 'south', s.day))
    expect(why(shut(middle()), carry), end).toBe('ui.trade.embargo')
    expect(running(shut(opened)), end).toBe(false)
    const war = (s: GameState) => withWar(s, ['south'], [end])
    expect(why(war(middle()), carry), end).toBe('ui.trade.atWar')
    expect(running(war(opened)), end).toBe(false)
  }
})

test('the two ends of a middleman route may be at war with each other', () => {
  const s = withWar(middle(), ['north'], ['east'])
  expect(isActive(act(s, carry), between, routes(act(s, carry))[0]!)).toBe(true)
})

test("an AI's middleman route sells the player only what it accepts", () => {
  const s = { ...middle(), player: 'east' }
  expect(why(s, carry)).toBe('ui.trade.importsOff')
  expect(why(s, { ...carry, good: 'food' })).toBeNull()
  const shut = ok(
    act(s, { ...carry, good: 'food' }),
    { type: 'acceptImports', good: 'food', accept: false },
    between,
    'east',
  )
  expect(isActive(shut, between, routes(shut)[0]!)).toBe(false)
  // The player's spare is for sale to all, as on any route.
  expect(why({ ...middle(), player: 'north' }, carry)).toBeNull()
})

test('merchants join and leave a middleman route in pairs', () => {
  const opened = act(middle(), carry)
  const id = routes(opened)[0]!.id
  const add = { type: 'routeAction', route: id, action: 'addMerchant' } as const
  const remove = { type: 'routeAction', route: id, action: 'removeMerchant' } as const
  expect(why(opened, remove)).toBe('ui.trade.lastPair')
  const four = act(opened, add)
  expect(routes(four)[0]!.merchants).toBe(4)
  expect(routes(act(four, remove))[0]!.merchants).toBe(2)
  const one = act(opened, { type: 'openDomesticRoute', province: 'c' })
  expect(why(one, add)).toBe('ui.trade.needTwoMerchants')
})

test('a pair carries and grows like one merchant on any route', () => {
  const [pair] = routes(act(middle(), carry))
  const full = { ...pair!, relationship: fixed(100) }
  const each = between.trade.merchantGoldPerMonth
  expect(baseCapacity(between, full)).toBe(each)
  expect(baseCapacity(between, { ...full, merchants: 4 })).toBe(2 * each)
  const s = act(middle(), {
    type: 'openRoute',
    partner: 'north',
    good: 'minerals',
    direction: 'buy',
  })
  const grows = (r: Route) => routeGrowth(s, between, r)
  expect(grows(pair!)).toBe(grows(routes(s)[0]!))
  expect(grows({ ...pair!, merchants: 4 })).toBe(grows({ ...routes(s)[0]!, merchants: 2 }))
})

test('losing one merchant of a pair takes the pair off the route and frees the other', () => {
  const opened = act(middle(), carry)
  const id = routes(opened)[0]!.id
  const four = act(opened, { type: 'routeAction', route: id, action: 'addMerchant' })
  // A guild burns, and a port (1 merchant) stands beside the other: 3 are left.
  const three = fitMerchants(
    withWorkingBuildings(four, between, 'c', ['royal_palace', 'merchant_guild', 'trading_port']),
    between,
  )
  expect(merchantsOf(three, between, 'south')).toEqual({ total: 3, working: 2 })
  const none = fitMerchants(withWorkingBuildings(four, between, 'c', ['trading_port']), between)
  expect(routes(none)).toEqual([])
})

test('a middleman route can be stopped and closed, but not edited', () => {
  const opened = act(middle(), carry)
  const id = routes(opened)[0]!.id
  expect(why(opened, { type: 'editRoute', route: id, good: 'food', direction: 'buy' })).toBe(
    'ui.trade.editMiddleman',
  )
  const stopped = act(opened, { type: 'routeAction', route: id, action: 'stop' })
  expect(isActive(stopped, between, routes(stopped)[0]!)).toBe(false)
  expect(routes(act(opened, { type: 'routeAction', route: id, action: 'close' }))).toEqual([])
})
