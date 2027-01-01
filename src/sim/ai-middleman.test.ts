import { expect, test } from 'vitest'
import { middlemanOffers, middlemanWorth } from './ai-middleman'
import { newRouteMemo } from './ai-route-value'
import { cargoShipCost } from './ai-cargo'
import type { MiddlemanOffer } from './deals'
import { fixed, mulWide, ONE } from './fixed'
import type { GameRules, GameState } from './game'
import { middlemanForecast } from './middleman'
import { addPirateFleet } from './pirates'
import {
  middlemanRules,
  middlemanWorld,
  seaMiddlemanRules,
  setStock,
  treaty,
  withMarket,
  withRelation,
  withTreaty,
} from './test-rules'

const rules = middlemanRules()
const carry: MiddlemanOffer = { seller: 'north', buyer: 'east', good: 'minerals' }
const offers = (s: GameState, r: GameRules = rules, country = 'south') =>
  middlemanOffers(s, r, country, newRouteMemo())
const worth = (
  s: GameState,
  r: GameRules = rules,
  country = 'south',
  offer = carry,
  pairs = 1,
  isNew = true,
) => middlemanWorth(s, r, country, offer, newRouteMemo(), pairs, isNew)

// Four sellers and four buyers of minerals around south, all reached through north's land.
const MANY = ['w1', 'w2', 'w3', 'x1', 'x2', 'x3']
const crowd = (choices: number) =>
  middlemanRules((r) => {
    r.ai = { ...r.ai, economy: { ...r.ai.economy, middlemanChoices: choices } }
    for (const id of MANY) {
      r.countries.push(id)
      r.dynasty.realms[id] = r.dynasty.realms.east!
      r.start.dynasties[id] = r.start.dynasties.east!
      const key = `p_${id}`
      r.provinces.push({
        ...r.provinces.find((p) => p.key === 'd')!,
        key,
        neighbors: ['c'],
      })
      const c = r.provinces.find((p) => p.key === 'c')!
      c.neighbors = [...c.neighbors, key]
      r.start.owners[key] = id
      r.start.capitals[id] = key
      r.start.population[key] = 10_000
      r.start.relations.value[['south', id].sort().join(':')] = fixed(50)
    }
  })

test('it weighs the cheapest sellers against the best buyers, as many of each as it is told', () => {
  const r = crowd(3)
  let s = middlemanWorld(r)
  const at = (id: string, used: number, factor: number, stock: number) => {
    s = setStock(s, id, 'gold', fixed(100_000))
    s = withMarket(s, r, id, { minerals: [0, used] }, { minerals: factor })
    s = setStock(s, id, 'minerals', stock)
    s = withRelation(s, 'south', id, 50)
  }
  // North asks 0.5 of the value; w1, w2, w3 ask 0.4, 0.6 and 0.55. East pays 2; x1, x2, x3 pay 1.9, 2.1 and 1.8.
  for (const [id, factor] of [
    ['w1', 0.4],
    ['w2', 0.6],
    ['w3', 0.55],
  ] as const)
    at(id, 0, factor, 1e12)
  for (const [id, factor] of [
    ['x1', 1.9],
    ['x2', 2.1],
    ['x3', 1.8],
  ] as const)
    at(id, 100, factor, 0)
  const found = offers(s, r).filter((o) => o.good === 'minerals')
  expect(new Set(found.map((o) => o.seller))).toEqual(new Set(['w1', 'north', 'w3']))
  expect(new Set(found.map((o) => o.buyer))).toEqual(new Set(['x2', 'east', 'x1']))
  expect(found).toHaveLength(9)
})

test('no offer involves a rival, a blocked country, a seller with none to spare or a buyer that wants none', () => {
  const s = middlemanWorld(rules)
  expect(offers(s)).toEqual([carry])
  expect(offers(setStock(s, 'north', 'minerals', 0))).toEqual([])
  expect(offers(setStock(s, 'east', 'minerals', 1e12))).toEqual([])
  expect(offers(setStock(s, 'east', 'gold', 0))).toEqual([])
  for (const end of ['north', 'east']) {
    expect(offers(withTreaty(s, treaty('embargo', end, 'south', s.day)))).toEqual([])
  }
  const rivals = middlemanRules((r) => {
    r.ai = {
      ...r.ai,
      profiles: r.ai.profiles.map((p) => (p.id === 'southern' ? { ...p, rivals: ['east'] } : p)),
    }
  })
  expect(offers(middlemanWorld(rivals), rivals)).toEqual([])
  // Nor one where the buyer pays no more than the seller asks.
  const flat = withMarket(s, rules, 'east', { minerals: [0, 100] }, { minerals: 0.5 })
  expect(offers(flat)).toEqual([])
  // Nor one the player refuses to import.
  const played = (minerals: boolean) => ({
    ...s,
    player: 'east',
    trade: { ...s.trade, imports: { ...s.trade.imports, minerals } },
  })
  expect(offers(played(true))).toEqual([carry])
  expect(offers(played(false))).toEqual([])
})

test('its worth is the forecast less its ships', () => {
  const s = middlemanWorld(rules)
  const f = middlemanForecast(s, rules, 'south', carry)!
  expect(worth(s)).toBe(f.grown.gold + f.grown.tariff)
  expect(worth(s, rules, 'south', carry, 2)).toBe(2 * worth(s))
  // By sea from north to east, with a shipyard and no ships: the six it needs, over 24 months.
  const sea = seaMiddlemanRules((r) => {
    r.start.buildings.e = ['trading_port', 'shipyard']
  })
  let x = middlemanWorld(sea, 'south')
  x = setStock(withMarket(x, sea, 'south', {}, { minerals: 0.5 }), 'south', 'minerals', 1e12)
  x = setStock(x, 'north', 'goods', fixed(10_000))
  x = { ...x, navy: { ...x.navy, merchant: {} } }
  const offer = { seller: 'south', buyer: 'east', good: 'minerals' } as const
  const all = middlemanForecast(x, sea, 'north', offer, undefined, 1, 'needed')!
  const cost = cargoShipCost(sea, 'north')
  const ships = Math.floor((6 * (cost.gold + mulWide(cost.goods, sea.trade.values.goods))) / 24)
  expect(worth(x, sea, 'north', offer)).toBe(Math.max(0, all.grown.gold + all.grown.tariff - ships))
  expect(worth(x, sea, 'north', offer)).toBeGreaterThan(0)
  // Past pirates a new one is worth nothing; one it has is still worth what it brings.
  const pirates = addPirateFleet(x, sea, 'north_sea', 2)
  expect(worth(pirates, sea, 'north', offer)).toBe(0)
  expect(worth(pirates, sea, 'north', offer, 1, false)).toBeGreaterThan(0)
})

test('a new one that pays back too slowly is worth nothing', () => {
  const dear = (gold: number) =>
    middlemanRules((r) => {
      r.trade.open = { ...r.trade.open, monthsOfTax: 0, minGold: fixed(gold) }
    })
  const at = (gold: number, isNew = true) =>
    worth(middlemanWorld(dear(gold)), dear(gold), 'south', carry, 1, isNew)
  // 10.5 gold the first month and 0.525 more each month: about 1,560 after 60 months.
  expect(at(1500)).toBeGreaterThan(50 * ONE)
  expect(at(1700)).toBe(0)
  expect(at(1700, false)).toBeGreaterThan(50 * ONE)
})
