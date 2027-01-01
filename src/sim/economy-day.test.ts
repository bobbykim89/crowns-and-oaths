import { expect, test } from 'vitest'
import { runEconomyDay } from './economy-day'
import { STOCK_IDS } from './economy-rules'
import { ledgerChange } from './economy-state'
import { fixed, percent } from './fixed'
import { advanceDay, currentDate, newGame, type GameState } from './game'
import { withLuxuries } from './first-day'
import { provinceOutput } from './province-output'
import { applyCommand } from './commands'
import { declareWar } from './war-sides'
import {
  withRelation,
  withPower,
  setRevolt,
  withProvince,
  withWar,
  normal,
  setStability,
  setStock,
  setTaxLevel,
  testRules,
  withBuildings,
  withRules,
} from './test-rules'

const start = () => normal(newGame(testRules(), 1))
const net = (g: GameState, key: string) => {
  const o = provinceOutput(g, testRules(), key)
  return o.tax + o.corruption
}

test("a day adds each province's net tax to gold and records it", () => {
  const g0 = start()
  const n = runEconomyDay(g0, testRules()).countries.north!
  const gained = n.stock.gold - g0.countries.north!.stock.gold
  expect(gained).toBe(120_000 - 7_200 + 66_667 - 13_333 + net(g0, 'e'))
  expect(n.month.gold.tax + n.month.gold.corruption).toBe(gained)
  // Received: the tax, before corruption takes its share.
  expect(n.month.goldIn - g0.countries.north!.month.goldIn).toBe(n.month.gold.tax)
  expect(n.month.gold.corruption).toBe(
    -7_200 - 13_333 + provinceOutput(g0, testRules(), 'e').corruption,
  )
})

test("a day records each province's own farming and eating", () => {
  const g = runEconomyDay(start(), testRules())
  expect([g.provinces.b!.foodMade, g.provinces.b!.foodEaten]).toEqual([fixed(2.55), fixed(2)])
})

test('food: farming in, eating out, and the unmet share when the store runs dry', () => {
  const g = setStock(start(), 'south', 'food', 0)
  const s = runEconomyDay(g, testRules()).countries.south!
  expect(s.stock.food).toBe(0)
  expect(s.month.foodUnmet).toBe(fixed(0.4)) // the desert capital eats 0.4 and grows nothing
  expect(s.month.food.eaten).toBe(0)
})

test('food over 180 days of demand spoils', () => {
  const g = setStock(start(), 'north', 'food', fixed(7.1) * 180)
  const n = runEconomyDay(g, testRules()).countries.north!
  expect(n.stock.food).toBe(fixed(7.1) * 180)
  expect(n.month.food.spoiled).toBe(-(fixed(10.75) - fixed(7.1)))
  expect(n.month.food.eaten).toBe(-fixed(7.1))
})

test("mined coal joins the stock and the month's ledger", () => {
  const rules = withRules((r) => {
    r.provinces[0]!.features = ['coal']
  })
  const g = withBuildings(normal(newGame(rules, 1)), 'a', ['mine'])
  const n = runEconomyDay(g, rules).countries.north!
  expect(n.month.coal.mined).toBe(fixed(1))
  expect(n.stock.coal).toBe(fixed(1))
})

test('minerals, goods and luxuries are made and recorded', () => {
  const g0 = withBuildings(start(), 'a', ['royal_palace', 'artisan_guild'])
  const n = runEconomyDay(g0, testRules()).countries.north!
  expect(n.month.minerals.mined).toBe(fixed(1))
  expect(n.month.goods.made).toBe(fixed(5 + 1 + 1))
  // The guild's 5, and 1 more from the 1 mineral b mined (its recipe: 5 more for 5 minerals).
  expect(n.month.luxuriesMade).toBe(fixed(5 + 1))
  // The nobles' wants: 4,500, 3,000 and 3,150 of them at 0.33 per 1,000 a day.
  expect(n.month.luxuriesWanted).toBe(fixed(1.485 + 0.99 + 1.0395))
})

test('workshops short of minerals all work at the same share', () => {
  // b gets two workshops (need 10 a day); minerals stock 4, plus b's own 1 mined today: share 0.5
  const g = setStock(
    withBuildings(start(), 'b', ['workshop', 'workshop']),
    'north',
    'minerals',
    fixed(4),
  )
  const n = runEconomyDay(g, testRules()).countries.north!
  expect(n.workshopShare).toBe(percent(50))
  expect(n.month.minerals.workshops).toBe(-fixed(5))
  expect(n.month.goods.workshops).toBe(fixed(5))
  expect(n.month.equipment.workshops).toBe(fixed(5))
  expect(n.stock.minerals).toBe(0)
})

test('with enough minerals, workshops work in full', () => {
  const g = setStock(withBuildings(start(), 'b', ['workshop']), 'north', 'minerals', fixed(50))
  const n = runEconomyDay(g, testRules()).countries.north!
  expect(n.workshopShare).toBe(fixed(1))
  expect(n.stock.minerals).toBe(fixed(50 + 1 - 5))
})

test('unowned land produces for no one', () => {
  const g = runEconomyDay(start(), testRules())
  expect([g.provinces.d!.foodMade, g.provinces.d!.foodEaten]).toEqual([0, 0])
  expect(g.countries.north!.month.food.farming).toBe(fixed(7 + 2.55 + 1.2))
})

test('advanceDay runs the economy, then moves the date', () => {
  const g0 = start()
  const g1 = advanceDay(g0, testRules())
  expect(g1.day).toBe(g0.day + 1)
  expect(g1.countries.north!.month.gold.tax).toBeGreaterThan(0)
})

test("over a year, each month's lines add up to each stock's change", () => {
  const rules = testRules()
  let g = newGame(rules, 3)
  let before = g
  let closes = 0
  for (let i = 0; i < 365; i++) {
    g = advanceDay(g, rules)
    if (currentDate(g, rules).day !== 1) continue
    closes++
    for (const id of ['north', 'south']) {
      for (const stock of STOCK_IDS) {
        const change = g.countries[id]!.stock[stock] - before.countries[id]!.stock[stock]
        expect(ledgerChange(g.countries[id]!.lastMonth!, stock), `${id} ${stock}`).toBe(change)
      }
    }
    before = g
  }
  expect(closes).toBe(12)
})

test("at stability 80 and very high tax, each month's lines still add up", () => {
  const rules = testRules()
  let g = setTaxLevel(setStability(newGame(rules, 3), 'north', fixed(80)), 'north', 'very_high')
  g = withBuildings(g, 'b', ['workshop', 'tax_office'])
  let before = g
  for (let i = 0; i < 365; i++) {
    g = advanceDay(g, rules)
    if (currentDate(g, rules).day !== 1) continue
    for (const id of ['north', 'south']) {
      for (const stock of STOCK_IDS) {
        const change = g.countries[id]!.stock[stock] - before.countries[id]!.stock[stock]
        expect(ledgerChange(g.countries[id]!.lastMonth!, stock), `${id} ${stock}`).toBe(change)
      }
    }
    before = g
  }
})

test('a large mineral stock with workshops neither overflows nor slows them', () => {
  const g = setStock(
    withBuildings(start(), 'b', ['workshop']),
    'north',
    'minerals',
    fixed(1_000_000),
  )
  const n = runEconomyDay(g, testRules()).countries.north!
  expect(n.workshopShare).toBe(fixed(1))
  expect(n.stock.minerals).toBe(fixed(1_000_000 + 1 - 5))
})

const recipe = (minerals: number, made: number) => ({
  mineralsPerDay: fixed(minerals),
  goodsPerDay: fixed(made),
  equipmentPerDay: fixed(made),
})

test("a workshop's terrain recipe is the one it works by", () => {
  // In hills (province b), a workshop turns 5 minerals into 10 goods and 10 equipment.
  const rules = withRules((r) => {
    const workshop = r.buildings.find((b) => b.id === 'workshop')!
    workshop.inTerrain = { ...workshop.inTerrain, hills: { workshop: recipe(5, 10) } }
  })
  const g = setStock(withBuildings(start(), 'b', ['workshop']), 'north', 'minerals', fixed(50))
  const n = runEconomyDay(g, rules).countries.north!
  expect(n.month.minerals.workshops).toBe(-fixed(5))
  expect(n.month.goods.workshops).toBe(fixed(10))
  expect(n.month.equipment.workshops).toBe(fixed(10))
})

test('every building with a workshop recipe works by its own, sharing minerals alike', () => {
  // The artisan guild also runs a workshop: 10 minerals into 2 goods and 2 equipment. Together they need
  // 15 a day; 4 in stock plus b's 1 mined make a third of that.
  const rules = withRules((r) => {
    const guild = r.buildings.find((b) => b.id === 'artisan_guild')!
    guild.effects = { ...guild.effects, workshop: recipe(10, 2) }
  })
  const g = setStock(
    withBuildings(start(), 'b', ['workshop', 'artisan_guild']),
    'north',
    'minerals',
    fixed(4),
  )
  const n = runEconomyDay(g, rules).countries.north!
  expect(n.workshopShare).toBe(333_333)
  expect(n.month.goods.workshops).toBe(2_333_331) // (5 + 2) × 0.333333
  expect(n.month.equipment.workshops).toBe(2_333_331)
})

// Province b mines 1 mineral a day. A workshop takes 5; a guild 5, for 5 more luxuries.
const guilded = (minerals: number) =>
  setStock(
    withBuildings(start(), 'b', ['workshop', 'artisan_guild']),
    'north',
    'minerals',
    fixed(minerals),
  )

test('guilds share the minerals the workshops leave, workshops first', () => {
  // 6 in stock and 1 mined: the workshop takes its 5, the guild gets 2 of its 5.
  const n = runEconomyDay(guilded(6), testRules()).countries.north!
  expect(n.workshopShare).toBe(fixed(1))
  expect(n.guildShare).toBe(percent(40))
  expect(n.month.minerals.workshops).toBe(-fixed(5))
  expect(n.month.minerals.guilds).toBe(-fixed(2))
  expect(n.stock.minerals).toBe(0)
  expect(n.month.luxuriesMade).toBe(fixed(5 + 2))
  expect(n.luxuriesToday.made).toBe(fixed(5 + 2))
})

test('a guild with no minerals makes its 5 luxuries and nothing more', () => {
  const g = setStock(withBuildings(start(), 'a', ['artisan_guild']), 'north', 'minerals', 0)
  const n = runEconomyDay(g, testRules()).countries.north!
  // Province a mines nothing; b's 1 a day is all there is: a fifth of the guild's 5.
  expect(n.guildShare).toBe(percent(20))
  expect(n.month.luxuriesMade).toBe(fixed(5 + 1))
  const none = runEconomyDay(guilded(0), testRules()).countries.north!
  // The workshop takes b's 1: the guild gets none.
  expect(none.guildShare).toBe(0)
  expect(none.month.minerals.guilds).toBe(0)
  expect(none.month.luxuriesMade).toBe(fixed(5))
})

test('a guild with full minerals makes 10 luxuries a day', () => {
  const n = runEconomyDay(guilded(1000), testRules()).countries.north!
  expect(n.guildShare).toBe(fixed(1))
  expect(n.month.luxuriesMade).toBe(fixed(10))
  expect(n.stock.minerals).toBe(fixed(1000 + 1 - 5 - 5))
})

/** a's own luxury is spices; b has no minerals, so its guild makes plain luxuries only. */
const spiceRules = withRules((r) => {
  r.provinces[0]!.luxury = 'spices'
  r.provinces[1]!.features = []
})
const spiceGuilds = () =>
  withBuildings(withBuildings(normal(newGame(spiceRules, 1)), 'a', ['artisan_guild']), 'b', [
    'artisan_guild',
  ])

test("the day's luxuries keep their kinds, and the month counts its own", () => {
  const n = runEconomyDay(setStock(spiceGuilds(), 'north', 'minerals', 0), spiceRules).countries
    .north!
  expect(n.luxuriesToday.made).toBe(fixed(20))
  expect(n.luxuriesToday.kinds).toEqual({ spices: fixed(15) })
  expect(n.month.luxuriesMade).toBe(fixed(20))
  expect(n.month.luxuriesOwn).toBe(fixed(15))
  const again = runEconomyDay(
    { ...spiceGuilds(), countries: { ...spiceGuilds().countries, north: n } },
    spiceRules,
  ).countries.north!
  expect(again.month.luxuriesOwn).toBe(fixed(30))
  expect(again.luxuriesToday.kinds).toEqual({ spices: fixed(15) })
})

test('two provinces with the same luxury make one kind, and none makes no kinds', () => {
  const rules = withRules((r) => {
    r.provinces[0]!.luxury = 'spices'
    r.provinces[1]!.luxury = 'spices'
  })
  const n = runEconomyDay(spiceGuilds(), rules).countries.north!
  expect(n.luxuriesToday.kinds).toEqual({ spices: fixed(30) })
  expect(runEconomyDay(spiceGuilds(), testRules()).countries.north!.luxuriesToday.kinds).toEqual({})
})

test('before a day has run, the first day gives the same kinds', () => {
  const g = spiceGuilds()
  const before = withLuxuries(g, spiceRules, 'north').luxuriesToday
  expect(before.kinds).toEqual({ spices: fixed(15) })
  const after = runEconomyDay(g, spiceRules).countries.north!.luxuriesToday
  expect(before).toEqual(after)
})

test('a tax office costs 0.5 gold a month, taken daily', () => {
  const g = withBuildings(start(), 'b', ['tax_office'])
  let s = g
  for (let i = 0; i < 30; i++) s = advanceDay(s, testRules())
  expect(s.countries.north!.month.gold.upkeep).toBe(-30 * 16_667) // roundDiv(500_000, 30) a day
  expect(provinceOutput(g, testRules(), 'b').upkeep).toBe(16_667)
})

test('gold below zero is not clamped: the day just adds its lines', () => {
  const g = setStock(withBuildings(start(), 'b', ['tax_office']), 'north', 'gold', -fixed(1000))
  const next = runEconomyDay(g, testRules()).countries.north!
  expect(next.month.gold.upkeep).toBe(-16_667)
  expect(next.stock.gold).toBe(-fixed(1000) + ledgerChange(next.month, 'gold'))
})

test('an occupied province gives its owner nothing and builds nothing', () => {
  const war = withWar(start(), ['north'], ['south'])
  const occupied = withProvince(war, 'b', { occupier: 'south' })
  const revolted = setRevolt(war, 'b')
  const day = (s: GameState) => runEconomyDay(s, testRules()).countries.north!.month
  // As a revolt is: no tax, no food, no minerals from b.
  expect(day(occupied)).toEqual(day(revolted))
  expect(day(occupied).gold.tax).toBeLessThan(day(war).gold.tax)
  // The occupier gets nothing from it either.
  expect(runEconomyDay(occupied, testRules()).countries.south!.month).toEqual(
    runEconomyDay(war, testRules()).countries.south!.month,
  )
})

test('ledgers add up through a war, a peace and its reparations', () => {
  const rules = withRules((r) => {
    r.start.owners.d = 'south'
  })
  let g = withPower(withRelation(newGame(rules, 3, 'north'), 'north', 'south', 20), 'north', 100)
  g = declareWar(g, rules, 'north', 'south')
  g = { ...g, war: { ...g.war, wars: [{ ...g.war.wars[0]!, battles: fixed(60) }] } }
  const result = applyCommand(g, rules, 'north', {
    type: 'offerPeace',
    war: 'war-1',
    provinces: [],
    terms: ['reparations', 'humiliation'],
  })
  if (!result.ok) throw new Error(result.refusal.reason)
  g = result.state
  let before = g
  let paid = 0
  for (let i = 0; i < 730; i++) {
    g = advanceDay(g, rules)
    if (currentDate(g, rules).day !== 1) continue
    for (const id of ['north', 'south']) {
      for (const stock of STOCK_IDS) {
        const change = g.countries[id]!.stock[stock] - before.countries[id]!.stock[stock]
        expect(ledgerChange(g.countries[id]!.lastMonth!, stock), `${id} ${stock}`).toBe(change)
      }
    }
    paid += g.countries.north!.lastMonth!.gold.reparations
    before = g
  }
  expect(paid).toBeGreaterThan(0)
})
