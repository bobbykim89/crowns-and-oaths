import { expect, test } from 'vitest'
import {
  advisorMove,
  buildMove,
  economyOutlook,
  projectValue,
  settingMoves,
  wageRoom,
  wantedTaxLevel,
} from './ai-economy'
import { bestRouteValues } from './ai-route-value'
import { equipmentWanted } from './market'
import {
  applyCommand,
  commandCost,
  commandRefusal,
  type BuildCommand,
  type Command,
} from './commands'
import { emptyLedger, fullyStaffed } from './economy-state'
import { aiDay } from './ai'
import { fromDayNumber } from './calendar'
import { fixed, mul, ONE, percent, ratio } from './fixed'
import { repairEquipment } from './navy-day'
import { shipOf } from './navy-rules'
import { addBuilding, fitStaff, fullStaff, hiredIn, hiringFactor } from './classes'
import type { GameRules } from './game'
import { classNeeds } from './needs'
import { newGame, type GameState } from './game'
import { provinceOutput } from './province-output'
import {
  addArmy,
  addFleet,
  setConstruction,
  setStock,
  testBuilding,
  testRules,
  withAdvisor,
  withBuildings,
  withEast,
  withProvince,
  withInfirmary,
  withLuxuriesToday,
  withMarket,
  withNeeds,
  withRules,
  withWorkingBuildings,
} from './test-rules'

const rules = testRules()
const game = () => newGame(rules, 1, 'north', { ai: true })
/** `s` moved to the day before south's think (day 2 of the month). */
function eveOfSouth(s: GameState): GameState {
  let day = s.day + 1
  while (fromDayNumber(rules.calendar, day).day !== 2) day++
  return { ...s, day: day - 1 }
}

/** `country` at `stability`, on `taxLevel` if given. */
function at(s: GameState, country: string, stability: number, taxLevel?: string): GameState {
  const here = s.countries[country]!
  const changed = { ...here, stability: fixed(stability), taxLevel: taxLevel ?? here.taxLevel }
  return { ...s, countries: { ...s.countries, [country]: changed } }
}

const picks = (s: GameState, country: string) =>
  settingMoves(s, rules, country).flatMap((c) => (c.type === 'pickResearch' ? [c.project] : []))

test('the tax level follows stability: high from 60 with no revolt, low below 30, else moderate', () => {
  const s = game()
  expect(wantedTaxLevel(at(s, 'north', 60), rules, 'north')).toBe('high')
  expect(
    wantedTaxLevel(withProvince(at(s, 'north', 60), 'b', { revolt: true }), rules, 'north'),
  ).toBe('moderate')
  expect(wantedTaxLevel(at(s, 'north', 29), rules, 'north')).toBe('low')
  expect(wantedTaxLevel(at(s, 'north', 45), rules, 'north')).toBe('moderate')
})

test('settings set the tax level only when it differs', () => {
  const s = game()
  const taxes = (t: GameState) =>
    settingMoves(t, rules, 'south').filter((c) => c.type === 'setTaxLevel')
  expect(taxes(at(s, 'south', 45, 'moderate'))).toEqual([])
  expect(taxes(at(s, 'south', 70, 'moderate'))).toEqual([{ type: 'setTaxLevel', level: 'high' }])
})

test('an AI picks the cheapest open project in each category its profile works in', () => {
  expect(picks(game(), 'south')).toEqual(['crop_rotation_1'])
})

test('military joins the categories while a reachable rival is stronger', () => {
  const s = addArmy(game(), rules, 'army-1', 'north', 'a', Array<string>(10).fill('knight'))
  expect(picks(s, 'south')).toEqual(['crop_rotation_1', 'drill_1'])
})

test('a category with an active project gets no pick', () => {
  const s = game()
  const here = s.research.south!
  const busy = {
    ...s,
    research: { ...s.research, south: { ...here, active: { production: 'deep_mining_1' } } },
  }
  expect(picks(busy, 'south')).toEqual([])
})

test('a country with no land or a dormant one gets no settings', () => {
  const r = withEast((x) => {
    x.factions = { ...x.factions, dormant: ['east'] }
  })
  const s = newGame(r, 1, 'north', { ai: true })
  expect(settingMoves(s, r, 'east')).toEqual([])
})

test("a project is worth its province's output gain a month at trade values, less its upkeep", () => {
  const s = game()
  const taxOf = (t: GameState) => {
    const out = provinceOutput(t, rules, 'a')
    return out.tax + out.corruption
  }
  const office = withBuildings(s, 'a', [...s.provinces.a!.buildings, 'tax_office'])
  const command: BuildCommand = { type: 'build', province: 'a', building: 'tax_office' }
  expect(projectValue(s, rules, 'north', command)).toBe(
    30 * (taxOf(office) - taxOf(s)) - fixed(0.5),
  )
})

/** `rules` with the tax office hiring 2,000 elites. */
function officeWithJobs(rules: GameRules): GameRules {
  return {
    ...rules,
    buildings: rules.buildings.map((b) =>
      b.id === 'tax_office' ? { ...b, jobs: { ...b.jobs, elites: 2000 } } : b,
    ),
  }
}

/** `key`'s output a day at trade values less its people's needs, as the AI values it with nothing short and no market. */
function worth(t: GameState, key: string, r: GameRules = rules): number {
  const out = provinceOutput(t, r, key)
  const v = r.trade.values
  return (
    out.tax +
    out.corruption +
    mul(out.farming, v.food) +
    mul(out.minerals - out.workshop.minerals, v.minerals) +
    mul(out.coal, v.coal) +
    mul(out.goods + out.workshop.goods, v.goods) +
    mul(out.workshop.equipment, v.equipment) +
    mul(out.luxuries, v.luxuries) -
    mul(out.goodsWanted, v.goods) -
    mul(out.luxuriesWanted, v.luxuries)
  )
}

test("a project's workers' needs count against it at trade values", () => {
  // Elites want 1 goods and 10 luxuries a day per 1,000; the tax office hires 2,000 elites, so 2 and 20.
  const needy = officeWithJobs(withNeeds({ elites: 1 }, { elites: 10 }))
  const plain = officeWithJobs(withNeeds({}, {}))
  const s = newGame(needy, 1, 'north', { ai: true })
  const cmd: BuildCommand = { type: 'build', province: 'a', building: 'tax_office' }
  const { goods, luxuries } = needy.trade.values
  expect(projectValue(s, plain, 'north', cmd) - projectValue(s, needy, 'north', cmd)).toBe(
    30 * (mul(fixed(2), goods) + mul(fixed(20), luxuries)),
  )
})

test('a building is valued at the staff its province can hire: slaves first, up to the serfs free', () => {
  // The farm with the base game's 10,000 low-wage jobs.
  const r: GameRules = {
    ...rules,
    buildings: rules.buildings.map((b) =>
      b.id === 'farm' ? { ...b, jobs: { ...b.jobs, lowWage: 10000 } } : b,
    ),
  }
  const fed = setStock(newGame(r, 1, 'north', { ai: true }), 'north', 'food', fixed(100000))
  const farm: BuildCommand = { type: 'build', province: 'a', building: 'farm' }
  const valuedAs = (t: GameState, slavesFree: number) => {
    const staffed = fitStaff(r, addBuilding(t0(t), 'farm', fullStaff(r, 'farm', slavesFree)))
    return 30 * (worth(withProvince(t, 'a', staffed), 'a', r) - worth(t, 'a', r))
  }
  // 1,000 people, 200 of them slaves: the farm's 10,000 jobs take the 200 slaves and the 776 serfs.
  const small = withProvince(fed, 'a', { population: 1000, slaves: 200 })
  expect(projectValue(small, r, 'north', farm)).toBe(valuedAs(small, 200))
  expect(projectValue(small, r, 'north', farm)).not.toBe(valuedAs(small, 0))
  // Slaves already working on another farm aren't counted again.
  const working = addBuilding(t0(small), 'farm', { lowWage: 0, middle: 0, elites: 0, slaves: 200 })
  const busy = withProvince(small, 'a', working)
  expect(projectValue(busy, r, 'north', farm)).toBe(valuedAs(busy, 0))
})

test("a market is worth its share of its province's needs at market values, more in a bigger province", () => {
  // Serfs want 1 goods a day per 1,000; nobles want luxuries, none met before a month has closed.
  const r = withNeeds({ serfs: 1 }, { nobles: 10 })
  const shareless: GameRules = {
    ...r,
    buildings: r.buildings.map((b) =>
      b.id === 'market' ? { ...b, effects: { ...b.effects, marketShare: 0 } } : b,
    ),
  }
  const s = newGame(r, 1, 'north', { ai: true })
  const market: BuildCommand = { type: 'build', province: 'a', building: 'market' }
  const gain = (t: GameState) =>
    projectValue(t, r, 'north', market) - projectValue(t, shareless, 'north', market)
  const after = addBuilding(t0(s), 'market', fullStaff(r, 'market', 0))
  const { goldShare, goodsValue } = r.economy.market
  expect(gain(s)).toBe(30 * mul(goldShare, mul(classNeeds(r, after).goods, goodsValue)))
  expect(gain(s)).toBeGreaterThan(0)
  const bigger = withProvince(s, 'a', { population: 2 * s.provinces.a!.population })
  expect(gain(bigger)).toBeGreaterThan(gain(s))
})

/** Province a's state in `s`. */
const t0 = (s: GameState) => s.provinces.a!

test('an infirmary is worth growthYears of its growth on its province tax, more in a bigger province', () => {
  const r = withInfirmary(rules)
  const still: GameRules = {
    ...r,
    buildings: r.buildings.map((b) =>
      b.id === 'infirmary' ? { ...b, effects: { ...b.effects, growth: 0 } } : b,
    ),
  }
  const s = newGame(r, 1, 'north', { ai: true })
  const infirmary: BuildCommand = { type: 'build', province: 'a', building: 'infirmary' }
  const gain = (t: GameState) =>
    projectValue(t, r, 'north', infirmary) - projectValue(t, still, 'north', infirmary)
  const built = withProvince(s, 'a', addBuilding(t0(s), 'infirmary', fullStaff(r, 'infirmary', 0)))
  const out = provinceOutput(built, r, 'a')
  expect(r.ai.economy.growthYears).toBe(20)
  expect(gain(s)).toBe(30 * mul(out.tax + out.corruption, percent(0.25) * 20))
  const bigger = withProvince(s, 'a', { population: 2 * s.provinces.a!.population })
  expect(gain(bigger)).toBeGreaterThan(gain(s))
})

/** The test world with a school (1,000 middle, its hiring bonus `bonus`) and the workshop's 5,000 middle jobs. */
function withSchool(bonus: number): GameRules {
  return {
    ...rules,
    buildings: [
      ...rules.buildings.map((b) =>
        b.id === 'workshop' ? { ...b, jobs: { ...b.jobs, middle: 5000 } } : b,
      ),
      testBuilding('school', { hiringBonus: bonus }, { middle: 1000 }),
    ],
  }
}

/** What a school is worth in province a of `s` over the same building without its hiring bonus. */
function schoolGain(s: GameState): number {
  const school: BuildCommand = { type: 'build', province: 'a', building: 'school' }
  return (
    projectValue(s, withSchool(ONE), 'north', school) -
    projectValue(s, withSchool(0), 'north', school)
  )
}

test('a school is worth a month of its extra hiring where jobs wait', () => {
  const r = withSchool(ONE)
  const s = withBuildings(game(), 'a', [...game().provinces.a!.buildings, 'workshop'])
  const here = t0(s)
  const built = withProvince(
    s,
    'a',
    fitStaff(r, addBuilding(here, 'school', fullStaff(r, 'school', 0))),
  )
  const after = (factor: number) => withProvince(built, 'a', hiredIn(built, r, 'a', factor))
  const faster = hiringFactor(r, t0(built))
  const usual = hiringFactor(r, here)
  expect(faster).toBe(usual + ONE)
  expect(schoolGain(s)).toBe(30 * (worth(after(faster), 'a', r) - worth(after(usual), 'a', r)))
  expect(schoolGain(s)).toBeGreaterThan(0)
})

test('a school where no jobs wait, or no serfs are free, adds nothing for its hiring', () => {
  const r = withSchool(ONE)
  const s = withBuildings(game(), 'a', [...game().provinces.a!.buildings, 'workshop'])
  // The workshop full: no jobs wait.
  expect(schoolGain(withProvince(s, 'a', fullyStaffed(r, t0(s))))).toBe(0)
  // 1,031 people: 31 nobles, and the school's 1,000 staff take every serf.
  expect(schoolGain(withProvince(s, 'a', { population: 1031 }))).toBe(0)
})

test("equipment wanted is its damaged ships' repairs and its regiments' refills", () => {
  const s = game()
  expect(equipmentWanted(s, rules, 'north')).toBe(0)
  // A caravel 10 hull short.
  const fleet = addFleet(s, rules, 'fleet-1', 'north', 'e', ['caravel'])
  const ship = fleet.navy.fleets['fleet-1']!.ships[0]!
  const damaged: GameState = {
    ...fleet,
    navy: {
      ...fleet.navy,
      fleets: {
        ...fleet.navy.fleets,
        'fleet-1': {
          ...fleet.navy.fleets['fleet-1']!,
          ships: [{ ...ship, hull: shipOf(rules, 'caravel').hull - fixed(10) }],
        },
      },
    },
  }
  expect(equipmentWanted(damaged, rules, 'north')).toBe(repairEquipment(fixed(10)))
  // A knight regiment (15 equipment) at half strength, and a mercenary one that never refills.
  const half = rules.military.regimentSize / 2
  const army = addArmy(s, rules, 'army-1', 'north', 'a', ['knight', 'knight'])
  const regiments = army.military.armies['army-1']!.regiments
  const halved: GameState = {
    ...army,
    military: {
      ...army.military,
      armies: {
        ...army.military.armies,
        'army-1': {
          ...army.military.armies['army-1']!,
          regiments: [
            { ...regiments[0]!, soldiers: half },
            { ...regiments[1]!, soldiers: half, mercenary: { ends: 999_999, totalDays: 0 } },
          ],
        },
      },
    },
  }
  // Beside the refill, 12 months of the first knight's upkeep (15 a month); the mercenary pays none.
  const upkeep = 12 * fixed(15)
  expect(equipmentWanted(halved, rules, 'north')).toBe(
    mul(fixed(15), ratio(rules.military.regimentSize - half, rules.military.regimentSize)) + upkeep,
  )
  expect(equipmentWanted(halved, rules, 'north')).toBe(fixed(7.5) + upkeep)
})

test('a month of upkeep counts toward the equipment the AI wants', () => {
  // Two knights at full strength, 15 equipment a month each: 12 months of it.
  expect(rules.trade.stocks.equipment.wantMonths).toBe(12)
  const s = addArmy(game(), rules, 'army-1', 'north', 'a', ['knight', 'knight'])
  expect(equipmentWanted(s, rules, 'north')).toBe(12 * fixed(30))
})

test("equipment counts equipmentShortWeight times while the stock is below what's wanted", () => {
  const workshop: BuildCommand = { type: 'build', province: 'a', building: 'workshop' }
  const s = addArmy(game(), rules, 'army-1', 'north', 'a', ['knight'])
  const army = s.military.armies['army-1']!
  const waiting: GameState = {
    ...sellingEquipment(s, 'north'),
    military: {
      ...s.military,
      armies: {
        ...s.military.armies,
        'army-1': { ...army, regiments: [{ ...army.regiments[0]!, soldiers: 0 }] },
      },
    },
  }
  const { equipment } = rules.trade.values
  expect(rules.ai.economy.equipmentShortWeight).toBe(fixed(3))
  // Minerals enough for the workshop; the knight waits on 15 to refill and 180 (12 months) of upkeep.
  const mined = setStock(waiting, 'north', 'minerals', fixed(10_000))
  const short = projectValue(mined, rules, 'north', workshop)
  const stocked = projectValue(
    setStock(mined, 'north', 'equipment', fixed(195)),
    rules,
    'north',
    workshop,
  )
  // The workshop makes 5 equipment a day.
  expect(short - stocked).toBe(
    30 * (mul(mul(fixed(5), equipment), fixed(3)) - mul(fixed(5), equipment)),
  )
  // Only the knight's upkeep waiting: 180 in stock is no shortage, nor is it a surplus.
  const kept = setStock(
    setStock(s, 'north', 'minerals', fixed(10_000)),
    'north',
    'equipment',
    fixed(180),
  )
  expect(projectValue(kept, rules, 'north', workshop)).toBe(
    projectValue(setStock(kept, 'north', 'equipment', fixed(200)), rules, 'north', workshop),
  )
})

/** `s` with a route of `country`'s that sold some equipment to south last month. */
function sellingEquipment(s: GameState, country: string): GameState {
  const route = {
    id: 'sale',
    owner: country,
    kind: 'international',
    partner: 'south',
    good: 'equipment',
    direction: 'sell',
    merchants: 1,
    relationship: 0,
    stopped: false,
    since: s.day,
    month: { moved: 0, gold: 0, tariff: 0 },
    lastMonth: { moved: fixed(1), gold: fixed(1), tariff: 0 },
    limit: null,
  } as GameState['trade']['routes'][number]
  return { ...s, trade: { ...s.trade, routes: [...s.trade.routes, route] } }
}

test('equipment it neither wants nor sells is worth nothing in a new workshop', () => {
  const workshop: BuildCommand = { type: 'build', province: 'a', building: 'workshop' }
  // No equipped regiment, and in stock the 500 it wants whatever its army.
  const wanting = setStock(game(), 'north', 'minerals', fixed(10_000))
  expect(economyOutlook(wanting, rules, 'north').equipmentIdle).toBe(false)
  const s = setStock(wanting, 'north', 'equipment', rules.trade.stocks.equipment.wantPlus)
  const idle = setStock(s, 'north', 'equipment', fixed(1_000_000))
  const at = (t: GameState) => projectValue(t, rules, 'north', workshop)
  expect(economyOutlook(s, rules, 'north').equipmentIdle).toBe(true)
  expect(at(s)).toBe(at(idle))
  const selling = sellingEquipment(s, 'north')
  expect(economyOutlook(selling, rules, 'north').equipmentIdle).toBe(false)
  expect(at(selling) - at(s)).toBe(30 * mul(fixed(5), rules.trade.values.equipment))
})

test("a workshop's equipment is worth nothing while the stock is in surplus", () => {
  // A knight uses 15 a month: 3 years of it is 540, and the floor 500 more.
  const workshop: BuildCommand = { type: 'build', province: 'a', building: 'workshop' }
  const s = setStock(
    sellingEquipment(addArmy(game(), rules, 'army-1', 'north', 'a', ['knight']), 'north'),
    'north',
    'minerals',
    fixed(10_000),
  )
  expect(rules.trade.stocks.equipment.spareMonths).toBe(36)
  expect(rules.trade.stocks.equipment.sparePlus).toBe(fixed(500))
  const at = (stock: number) =>
    projectValue(setStock(s, 'north', 'equipment', stock), rules, 'north', workshop)
  // The workshop makes 5 equipment a day.
  expect(at(fixed(1040)) - at(fixed(1040) + 1)).toBe(
    30 * mul(fixed(5), rules.trade.values.equipment),
  )
})

test('a country with no equipped regiments values what it sells while its stock is below the floor', () => {
  const workshop: BuildCommand = { type: 'build', province: 'a', building: 'workshop' }
  const s = setStock(sellingEquipment(game(), 'north'), 'north', 'minerals', fixed(10_000))
  const at = (stock: number) =>
    projectValue(setStock(s, 'north', 'equipment', stock), rules, 'north', workshop)
  expect(at(fixed(500))).toBe(at(0))
  expect(at(fixed(500)) - at(fixed(500) + 1)).toBe(30 * mul(fixed(5), rules.trade.values.equipment))
})

test('a workshop with no minerals to work is worth nothing', () => {
  // South mines none; its knight waits on equipment, so equipment is short and weighs threefold.
  const workshop: BuildCommand = { type: 'build', province: 'c', building: 'workshop' }
  const s = addArmy(game(), rules, 'army-1', 'south', 'c', ['knight'])
  expect(projectValue(s, rules, 'south', workshop)).toBeLessThanOrEqual(0)
  // With two years of its use in stock, it is worth building.
  expect(
    projectValue(setStock(s, 'south', 'minerals', 730 * fixed(5)), rules, 'south', workshop),
  ).toBeGreaterThan(0)
  // With half that, its output counts at half.
  const { goods, equipment } = rules.trade.values
  const half = projectValue(
    setStock(s, 'south', 'minerals', 365 * fixed(5)),
    rules,
    'south',
    workshop,
  )
  const all = projectValue(
    setStock(s, 'south', 'minerals', 730 * fixed(5)),
    rules,
    'south',
    workshop,
  )
  // Half the output (5 goods and 5 equipment threefold a day); with no workshop yet, its stock is a surplus,
  // so the minerals it uses cost nothing.
  expect(all - half).toBe(30 * (mul(fixed(2.5), goods) + mul(mul(fixed(2.5), equipment), fixed(3))))
})

/**
 * `s` with `country`'s last month: 30 days, its people wanting `wanted` luxuries a day, its provinces making `got`
 * and its routes selling `sold` of those.
 */
function luxuriesLastMonth(
  s: GameState,
  country: string,
  wanted: number,
  got: number,
  sold = 0,
): GameState {
  const ledger = emptyLedger()
  const lastMonth = {
    ...ledger,
    days: 30,
    luxuriesWanted: 30 * fixed(wanted),
    luxuriesMade: 30 * fixed(got),
    luxuriesSold: 30 * fixed(sold),
  }
  return { ...s, countries: { ...s.countries, [country]: { ...s.countries[country]!, lastMonth } } }
}

test("a guild's luxuries count only up to the people's unmet want", () => {
  const guild: BuildCommand = { type: 'build', province: 'a', building: 'artisan_guild' }
  const s = setStock(game(), 'north', 'minerals', fixed(10_000))
  const { luxuries } = rules.trade.values
  const at = (wanted: number, got: number) =>
    projectValue(luxuriesLastMonth(s, 'north', wanted, got), rules, 'north', guild)
  // Met last month: its luxuries are worth nothing. 3 a day unmet: 3 of its 10 count.
  expect(at(20, 17) - at(20, 20)).toBe(30 * mul(fixed(3), luxuries))
  // 30 a day unmet: all 10 count (its 5, and 5 more from minerals).
  expect(at(40, 10) - at(20, 20)).toBe(30 * mul(fixed(10), luxuries))
})

test("minerals are worth nothing above two years of the workshops' use", () => {
  const mine: BuildCommand = { type: 'build', province: 'b', building: 'mine' }
  const g = game()
  const s = withBuildings(g, 'a', [...g.provinces.a!.buildings, 'workshop'])
  expect(rules.ai.economy.mineralsYears).toBe(2)
  const mined = withBuildings(s, 'b', [...s.provinces.b!.buildings, 'mine'])
  const { minerals } = rules.trade.values
  const dug =
    30 *
    (mul(provinceOutput(mined, rules, 'b').minerals, minerals) -
      mul(provinceOutput(s, rules, 'b').minerals, minerals))
  // The workshop uses 5 a day: two years of it is 3,650.
  const at = (t: GameState, stock: number) =>
    projectValue(setStock(t, 'north', 'minerals', stock), rules, 'north', mine)
  expect(at(s, 730 * fixed(5)) - at(s, 730 * fixed(5) + 1)).toBe(dug)
  // No workshop: any minerals at all are a surplus.
  expect(at(g, 0) - at(g, 1)).toBe(dug)
})

test('food counts foodShortWeight times while food is short', () => {
  const s = setStock(game(), 'north', 'food', fixed(100000))
  const farm: BuildCommand = { type: 'build', province: 'a', building: 'farm' }
  const full = projectValue(s, rules, 'north', farm)
  expect(full).toBeGreaterThan(0)
  expect(projectValue(setStock(s, 'north', 'food', 0), rules, 'north', farm)).toBe(3 * full)
})

test('merchants count for a trade-minded profile only', () => {
  const s = game()
  const guild: BuildCommand = { type: 'build', province: 'a', building: 'merchant_guild' }
  const minded = withRules((x) => {
    x.ai = {
      ...x.ai,
      profiles: x.ai.profiles.map((p) => (p.id === 'defensive' ? { ...p, tradeMinded: true } : p)),
    }
  })
  expect(projectValue(s, minded, 'north', guild) - projectValue(s, rules, 'north', guild)).toBe(
    2 * fixed(3),
  )
})

test('short of equipment with no merchants, an AI values merchants as a trade-minded one does, and the upkeep they could buy', () => {
  const guild: BuildCommand = { type: 'build', province: 'a', building: 'merchant_guild' }
  const short = addArmy(game(), rules, 'army-1', 'north', 'a', ['knight'])
  // A new route's gold, and the knight's 15 equipment a month at 0.2, weighted threefold.
  const buying = mul(mul(fixed(15), rules.trade.values.equipment), fixed(3))
  expect(
    projectValue(short, rules, 'north', guild) - projectValue(game(), rules, 'north', guild),
  ).toBe(2 * fixed(3) + buying)
  // With merchants of its own already (a guild at its capital), no more than usual.
  const trading = (t: GameState) => {
    const guilded = withBuildings(t, 'a', [...t.provinces.a!.buildings, 'merchant_guild'])
    return withProvince(guilded, 'a', fullyStaffed(rules, guilded.provinces.a!))
  }
  expect(projectValue(trading(short), rules, 'north', guild)).toBe(
    projectValue(trading(game()), rules, 'north', guild),
  )
})

test('equipped, with no minerals and no merchants, an AI values merchants before it runs short', () => {
  const guild = (key: string): BuildCommand => ({
    type: 'build',
    province: key,
    building: 'merchant_guild',
  })
  // South mines no minerals: with a knight stocked for years, a merchant guild is still worth a trade-minded one's,
  // and the knight's upkeep it could buy.
  const buying = mul(mul(fixed(15), rules.trade.values.equipment), fixed(3))
  const knight = setStock(
    addArmy(game(), rules, 'army-1', 'south', 'c', ['knight']),
    'south',
    'equipment',
    fixed(1000),
  )
  expect(
    projectValue(knight, rules, 'south', guild('c')) -
      projectValue(game(), rules, 'south', guild('c')),
  ).toBe(2 * fixed(3) + buying)
  // North mines minerals in b: stocked, it values merchants as usual.
  const north = setStock(
    addArmy(game(), rules, 'army-1', 'north', 'a', ['knight']),
    'north',
    'equipment',
    fixed(1000),
  )
  expect(projectValue(north, rules, 'north', guild('a'))).toBe(
    projectValue(game(), rules, 'north', guild('a')),
  )
})

test("goods are worth nothing while the stock holds 3 years of its people's needs plus the floor", () => {
  const raise: BuildCommand = { type: 'raiseInfrastructure', province: 'a' }
  const s = game()
  expect(rules.ai.economy.goodsSurplusYears).toBe(3)
  expect(rules.ai.economy.goodsFloor).toBe(fixed(1000))
  const wanted = ['a', 'b', 'e'].reduce(
    (sum, k) => sum + provinceOutput(s, rules, k).goodsWanted,
    0,
  )
  const line = 3 * 365 * wanted + fixed(1000)
  const raised = withProvince(s, 'a', { infrastructure: s.provinces.a!.infrastructure + 1 })
  const made = provinceOutput(raised, rules, 'a').goods - provinceOutput(s, rules, 'a').goods
  expect(made).toBeGreaterThan(0)
  const at = (stock: number) =>
    projectValue(setStock(s, 'north', 'goods', stock), rules, 'north', raise)
  expect(at(line) - at(line + 1)).toBe(30 * mul(made, rules.trade.values.goods))
})

test("a fortress is worth fortressGoldPerMonth on a rival's border, nothing elsewhere", () => {
  const s = game()
  const fortress: BuildCommand = { type: 'build', province: 'c', building: 'fortress' }
  expect(projectValue(s, rules, 'south', fortress)).toBeLessThanOrEqual(0)
  const bordered = withProvince(s, 'd', { owner: 'north' })
  expect(projectValue(bordered, rules, 'south', fortress)).toBe(fixed(2) - fixed(2))
  expect(projectValue(bordered, rules, 'south', fortress)).toBeGreaterThan(
    projectValue(s, rules, 'south', fortress),
  )
})

/** South with `building` gold saved for building and 1000 for its army, with no more in its treasury. */
function savedFor(s: GameState, building: number): GameState {
  const none = { army: 0, navy: 0, building: 0, trade: 0 }
  const savings = {
    shares: none,
    saved: { ...none, army: fixed(1000), building },
    counted: none,
  }
  const south = { ...s.countries.south!, savings }
  return setStock(
    { ...s, countries: { ...s.countries, south } },
    'south',
    'gold',
    fixed(1000) + building,
  )
}

test("the best project is paid from building's savings", () => {
  // Bills of 3 gold a month: it keeps no months of them back.
  const ledger = emptyLedger()
  const lastMonth = { ...ledger, gold: { ...ledger.gold, upkeep: -fixed(2), armies: -fixed(1) } }
  let s = setStock(game(), 'south', 'goods', fixed(10000))
  s = { ...s, countries: { ...s.countries, south: { ...s.countries.south!, lastMonth } } }
  const best = buildMove(setStock(s, 'south', 'gold', fixed(10000)), rules, 'south')
  expect(best).not.toBeNull()
  const cost = commandCost(s, rules, best as BuildCommand).gold
  expect(buildMove(savedFor(s, cost), rules, 'south')).toEqual(best)
  expect(buildMove(savedFor(s, cost - 1), rules, 'south')).toBeNull()
})

test('while equipment is short, a workshop may use any savings', () => {
  // South: a knight waiting on equipment, and minerals to work.
  let s = setStock(game(), 'south', 'goods', fixed(10000))
  s = addArmy(s, rules, 'army-1', 'south', 'c', ['knight'])
  s = setStock(s, 'south', 'minerals', fixed(10_000))
  const workshop: BuildCommand = { type: 'build', province: 'c', building: 'workshop' }
  const cost = commandCost(s, rules, workshop).gold
  const none = savedFor(s, 0)
  expect(buildMove(setStock(none, 'south', 'gold', cost), rules, 'south')).toEqual(workshop)
  expect(buildMove(setStock(none, 'south', 'gold', cost - 1), rules, 'south')).toBeNull()
  // With its equipment stocked, only building's savings count again.
  const stocked = setStock(none, 'south', 'equipment', fixed(1000))
  expect(buildMove(setStock(stocked, 'south', 'gold', cost), rules, 'south')).toBeNull()
})

test('the think starts the best-paying project, one a month', () => {
  let s = setStock(game(), 'south', 'gold', fixed(10000))
  s = setStock(s, 'south', 'goods', fixed(10000))
  const candidates: BuildCommand[] = [
    ...rules.buildings.map((b): BuildCommand => ({ type: 'build', province: 'c', building: b.id })),
    { type: 'raiseInfrastructure', province: 'c' },
  ]
  const payback = (c: BuildCommand) => {
    const cost = commandCost(s, rules, c)
    return (
      projectValue(s, rules, 'south', c) / (cost.gold + mul(cost.goods, rules.trade.values.goods))
    )
  }
  const open = candidates.filter((c) => commandRefusal(s, rules, 'south', c as Command) === null)
  const best = open.reduce((x, y) => (payback(y) > payback(x) ? y : x))
  const eve = eveOfSouth(s)
  const after = aiDay({ ...eve, day: eve.day + 1 }, rules)
  const building = Object.entries(after.provinces).filter(
    ([, p]) => p.owner === 'south' && p.construction !== null,
  )
  expect(building.map(([key]) => key)).toEqual(['c'])
  const started = building[0]![1].construction!
  expect(started.kind === 'building' ? started.building : 'infrastructure').toBe(
    best.type === 'build' ? best.building : 'infrastructure',
  )
})

/** `country`'s last month with `tax` earned and `armies` paid, and treasury candidates of these stats. */
function hiring(
  s: GameState,
  country: string,
  tax: number,
  stats: number[],
  armies = 0,
): GameState {
  const ledger = emptyLedger()
  const here = s.countries[country]!
  const { names } = rules.advisors
  const treasury = stats.map((stat, i) => ({
    id: `treasury-${i}`,
    type: 'treasury',
    given: names.given[0]!,
    family: names.family[0]!,
    stat,
  }))
  const gold = { ...ledger.gold, tax: fixed(tax), armies: -fixed(armies) }
  const changed = {
    ...here,
    lastMonth: { ...ledger, gold },
    candidates: { ...here.candidates, treasury },
  }
  return { ...s, countries: { ...s.countries, [country]: changed } }
}

test("the AI hires the best wanted candidate when last month's gold rose by more than the salary", () => {
  expect(advisorMove(hiring(game(), 'south', 16, [2, 4]), rules, 'south')).toEqual({
    type: 'hireAdvisor',
    advisor: 'treasury-1',
  })
})

test('it hires none when the salary would leave its gold falling', () => {
  expect(advisorMove(hiring(game(), 'south', 16, [4, 2], 13), rules, 'south')).toEqual({
    type: 'hireAdvisor',
    advisor: 'treasury-1',
  })
  expect(advisorMove(hiring(game(), 'south', 16, [4, 2], 16), rules, 'south')).toBeNull()
})

test('it hires none whose wage passes a quarter of its income', () => {
  // 25% of 9 is 2.25.
  expect(advisorMove(hiring(game(), 'south', 9, [4, 2]), rules, 'south')).toEqual({
    type: 'hireAdvisor',
    advisor: 'treasury-1',
  })
  expect(advisorMove(hiring(game(), 'south', 9, [4]), rules, 'south')).toBeNull()
  // The wages it pays already count: with a marshal of 1, 1.25 are left.
  const paying = withAdvisor(hiring(game(), 'south', 9, [2]), 'south', 'marshal', 1)
  expect(advisorMove(paying, rules, 'south')).toBeNull()
})

test('between the limits to hire and to fire, it keeps the advisor it has but hires no such', () => {
  // A wage of 3 from an income of 10: over a quarter, under a third.
  expect(advisorMove(hiring(game(), 'south', 10, [3]), rules, 'south')).toBeNull()
  const paying = withAdvisor(hiring(game(), 'south', 10, []), 'south', 'treasury', 3)
  const rich = setStock({ ...paying, player: 'north' }, 'south', 'gold', fixed(1000))
  const days = Array.from({ length: 28 }, (_, d) => aiDay({ ...rich, day: rich.day + d }, rules))
  for (const s of days) expect(s.countries.south!.advisors.treasury?.stat).toBe(3)
})

test("its advisors' wages are weighed against its income after its other bills", () => {
  const s = withAdvisor(hiring(game(), 'south', 20, []), 'south', 'treasury', 4)
  const room = (lines: Partial<GameState['countries'][string]['month']['gold']>) => {
    const here = s.countries.south!
    const gold = { ...here.lastMonth!.gold, ...lines }
    const south = { ...here, lastMonth: { ...here.lastMonth!, gold } }
    return wageRoom({ ...s, countries: { ...s.countries, south } }, rules, 'south', percent(33))
  }
  expect(room({})).toBe(fixed(6.6 - 4))
  // Buildings cost 5; the wages themselves, and the army's pay, don't count.
  expect(room({ upkeep: -fixed(5) })).toBe(fixed(4.95 - 4))
  expect(room({ advisors: -fixed(4), armies: -fixed(10) })).toBe(fixed(6.6 - 4))
  expect(room({ upkeep: -fixed(50) })).toBe(-fixed(4))
})

test('a filled post or an unwanted type is never hired', () => {
  const filled = withAdvisor(hiring(game(), 'south', 40, [2, 4]), 'south', 'treasury', 1)
  expect(advisorMove(filled, rules, 'south')).toBeNull()
  const wantsNone = withRules((x) => {
    x.ai = {
      ...x.ai,
      profiles: x.ai.profiles.map((p) => (p.id === 'southern' ? { ...p, advisors: [] } : p)),
    }
  })
  expect(advisorMove(hiring(game(), 'south', 40, [2, 4]), wantsNone, 'south')).toBeNull()
})

/** `withEast` with north no rival of south's and 30 gold a merchant: the base game's load of 10 minerals a day. */
const trading = withEast((r) => {
  r.ai = {
    ...r.ai,
    profiles: r.ai.profiles.map((p) => (p.id === 'southern' ? { ...p, rivals: [] } : p)),
  }
  r.trade.merchantGoldPerMonth = fixed(30)
})

/** South, with `buildings` in its capital and no ore, beside east in d with `spare` minerals; north has none. */
function oreless(spare: number, buildings: string[] = []): GameState {
  let s = withProvince(newGame(trading, 1, 'north', { ai: true }), 'd', { owner: 'east' })
  s = withWorkingBuildings(s, trading, 'c', ['royal_palace', ...buildings])
  for (const id of ['north', 'south', 'east']) {
    s = withMarket(setStock(s, id, 'gold', fixed(100_000)), trading, id)
    s = setStock(s, id, 'minerals', 0)
  }
  return setStock(s, 'east', 'minerals', fixed(spare))
}
const outlookOf = (s: GameState) => economyOutlook(s, trading, 'south')

test('minerals a route brought last month count for a new workshop', () => {
  const s = oreless(0)
  const ledger = emptyLedger()
  const withTrade = (trade: number): GameState => {
    const lastMonth = {
      ...ledger,
      days: 30,
      minerals: { ...ledger.minerals, trade: fixed(trade) },
    }
    return { ...s, countries: { ...s.countries, south: { ...s.countries.south!, lastMonth } } }
  }
  const none = outlookOf(withTrade(0))
  const some = outlookOf(withTrade(300))
  expect(some.mineralsForWorkshops - none.mineralsForWorkshops).toBe(fixed(10))
  expect(some.mineralsSpare - none.mineralsSpare).toBe(fixed(10))
  // What it sold is no loss: it sells only what it can spare.
  expect(outlookOf(withTrade(-300)).mineralsForWorkshops).toBe(none.mineralsForWorkshops)
})

test("a country with no ore counts one merchant's load when a partner can spare minerals", () => {
  const found = (s: GameState) => outlookOf(s).mineralsForWorkshops
  expect(found(oreless(100_000, ['merchant_guild']))).toBe(fixed(10))
  // No merchants, or nobody with minerals to spare: none.
  expect(found(oreless(100_000))).toBe(0)
  expect(found(oreless(0, ['merchant_guild']))).toBe(0)
  // Both merchants on a domestic route still count; on routes abroad they don't.
  const guild = oreless(100_000, ['merchant_guild'])
  const issue = (s: GameState, commands: readonly Command[]) =>
    commands.reduce((state, command) => {
      const done = applyCommand(state, trading, 'south', command)
      if (!done.ok) throw new Error(`refused: ${command.type}`)
      return done.state
    }, s)
  const twice = (open: Command) =>
    issue(guild, [open, { type: 'routeAction', route: 'route-1', action: 'addMerchant' }])
  expect(found(twice({ type: 'openDomesticRoute', province: 'c' }))).toBe(fixed(10))
  expect(
    found(twice({ type: 'openRoute', partner: 'east', good: 'food', direction: 'sell' })),
  ).toBe(0)
  // A workshop or guild on its way would take that load; anything else wouldn't.
  const building = (id: string) =>
    setConstruction(guild, 'c', { kind: 'building', building: id, progress: 0 })
  expect(found(building('workshop'))).toBe(0)
  expect(found(building('artisan_guild'))).toBe(0)
  expect(found(building('farm'))).toBe(fixed(10))
})

test("ore from a new route counts only if trade can pay for a merchant's worth", () => {
  const s = oreless(100_000, ['merchant_guild'])
  const none = { army: 0, navy: 0, building: 0, trade: 0 }
  const ore = (trade: number) => {
    const savings = { shares: none, saved: { ...none, trade }, counted: none }
    const south = { ...s.countries.south!, savings }
    const t = { ...s, countries: { ...s.countries, south } }
    return outlookOf(t).mineralsForWorkshops
  }
  expect(ore(trading.trade.merchantGoldPerMonth)).toBe(fixed(10))
  expect(ore(trading.trade.merchantGoldPerMonth - 1)).toBe(0)
})

test('with no merchant free, a merchant guild is worth the best routes its merchants could open', () => {
  const guild: BuildCommand = { type: 'build', province: 'c', building: 'merchant_guild' }
  const selling = (stock: number, buildings: string[] = []) => {
    let s = setStock(oreless(0, buildings), 'south', 'equipment', fixed(stock))
    s = setStock(s, 'south', 'coal', 0)
    s = withMarket(s, trading, 'east', { equipment: [0, 100] }, { equipment: 1.5 })
    return setStock(s, 'east', 'equipment', 0)
  }
  const rich = selling(1_000_000)
  const best = bestRouteValues(rich, trading, 'south', 3)
  expect(best.length).toBeGreaterThan(0)
  expect(outlookOf(rich).routeWorths).toEqual(best)
  const worth = (s: GameState, r = trading) => projectValue(s, r, 'south', guild)
  const plain = { ...outlookOf(rich), routeWorths: [] }
  const sum = best.slice(0, 2).reduce((a, b) => a + b, 0)
  expect(worth(rich) - projectValue(rich, trading, 'south', guild, undefined, plain)).toBe(sum)
  // With a merchant free it needs no more of them.
  expect(outlookOf(selling(1_000_000, ['merchant_guild'])).routeWorths).toEqual([])
  // A trade-minded country counts no less than a new route's load for each.
  const minded = {
    ...trading,
    ai: {
      ...trading.ai,
      profiles: trading.ai.profiles.map((p) =>
        p.id === 'southern' ? { ...p, tradeMinded: true } : p,
      ),
    },
  }
  const load = 2 * fixed(6)
  const mindedWorth = (routeWorths: readonly number[]) =>
    projectValue(rich, minded, 'south', guild, undefined, { ...plain, routeWorths }) -
    projectValue(rich, trading, 'south', guild, undefined, plain)
  expect(mindedWorth([])).toBe(load)
  expect(mindedWorth([fixed(1)])).toBe(load)
  expect(mindedWorth([fixed(20), fixed(10), fixed(5)])).toBe(fixed(30))
})

test('a country short of ore researches commerce', () => {
  const r = withRules((x) => {
    const [first] = x.research.projects
    x.research.projects = [
      ...x.research.projects,
      { ...first!, id: 'contracts', category: 'commerce', requires: [] },
    ]
  })
  const picked = (made: number, used: number) => {
    const s = withMarket(newGame(r, 1, 'north', { ai: true }), r, 'north', {
      minerals: [made, used],
    })
    return settingMoves(s, r, 'north').flatMap((c) =>
      c.type === 'pickResearch' ? [c.project] : [],
    )
  }
  expect(picked(5, 5)).not.toContain('contracts')
  expect(picked(5, 6)).toContain('contracts')
})

test('a guild on a luxury province is worth three plain ones', () => {
  // Guilds that make nothing more of minerals: 5 a day, or 15 of the province's own.
  const of = (luxury: string | null) =>
    withRules((r) => {
      r.provinces.find((p) => p.key === 'a')!.luxury = luxury
      r.buildings = r.buildings.map((b) =>
        b.id === 'artisan_guild' ? { ...b, effects: { ...b.effects, guild: null } } : b,
      )
    })
  const guild: BuildCommand = { type: 'build', province: 'a', building: 'artisan_guild' }
  /** What its luxuries are worth: with its people wanting all of them, over none. */
  const luxuries = (r: typeof rules) => {
    const s = newGame(r, 1, 'north', { ai: true })
    const at = (got: number) =>
      projectValue(luxuriesLastMonth(s, 'north', 40, got), r, 'north', guild)
    return at(0) - at(40)
  }
  expect(luxuries(of('spices'))).toBe(3 * luxuries(of(null)))
  expect(luxuries(of('spices'))).toBe(30 * mul(fixed(15), rules.trade.values.luxuries))
})

/**
 * South, with a merchant guild's two merchants, its people wanting 20 luxuries a day last month and making `got`, all
 * past their want sold abroad.
 */
const sellingLuxuries = (
  got: number,
  eastWants: number,
  buildings = ['merchant_guild'],
  sold = Math.max(0, got - 20),
) => {
  const s = luxuriesLastMonth(oreless(0, buildings), 'south', 20, got, sold)
  return withLuxuriesToday(withLuxuriesToday(s, 'north', {}), 'east', { wanted: eastWants })
}

test('luxuries past its own want count up to what its merchants can carry', () => {
  // 10 a day each, two merchants.
  expect(outlookOf(sellingLuxuries(20, 50)).luxuriesRoom).toBe(fixed(20))
  // 4 a day over already: 16 more.
  expect(outlookOf(sellingLuxuries(24, 50)).luxuriesRoom).toBe(fixed(16))
  expect(outlookOf(sellingLuxuries(50, 50)).luxuriesRoom).toBe(0)
  // Short of them itself, the larger of the two.
  expect(outlookOf(sellingLuxuries(17, 50)).luxuriesRoom).toBe(fixed(20))
})

test('no guild for export while luxuries lie unsold', () => {
  const room = (got: number, sold: number) =>
    outlookOf(sellingLuxuries(got, 50, ['merchant_guild'], sold)).luxuriesRoom
  // 4 a day past its want. Half a unit left over is no pile.
  expect(room(24, 4)).toBe(fixed(16))
  expect(room(24, 3.5)).toBe(fixed(16))
  expect(room(24, 3.4)).toBe(0)
  expect(room(24, 0)).toBe(0)
  // Having sold all 24, its people got none: what they lack still counts.
  expect(room(24, 24)).toBe(fixed(20))
})

test('luxuries to sell count no more than what partners in reach want', () => {
  expect(outlookOf(sellingLuxuries(20, 12)).luxuriesRoom).toBe(fixed(12))
  // What it sells already is part of that market.
  const s = sellingLuxuries(24, 12)
  const south = s.countries.south!
  const today = { ...south.luxuriesToday, sold: fixed(4) }
  const sold = { ...s, countries: { ...s.countries, south: { ...south, luxuriesToday: today } } }
  expect(outlookOf(sold).luxuriesRoom).toBe(fixed(12))
})

test('merchants busy with another good carry no luxuries; those on domestic or luxury routes could', () => {
  const s = sellingLuxuries(20, 50)
  const route = {
    id: 'route-1',
    owner: 'south',
    merchants: 1,
    relationship: 0,
    stopped: false,
    since: s.day,
    month: { moved: 0, gold: 0, tariff: 0 },
    lastMonth: null,
    limit: null,
  }
  const room = (more: object) =>
    outlookOf({
      ...s,
      trade: { ...s.trade, routes: [{ ...route, ...more } as (typeof s.trade.routes)[number]] },
    }).luxuriesRoom
  const abroad = { kind: 'international', partner: 'east' }
  expect(room({ ...abroad, good: 'minerals', direction: 'buy' })).toBe(fixed(10))
  expect(room({ ...abroad, good: 'luxuries', direction: 'buy' })).toBe(fixed(10))
  expect(room({ ...abroad, good: 'luxuries', direction: 'sell' })).toBe(fixed(20))
  expect(room({ kind: 'domestic', province: 'c' })).toBe(fixed(20))
})

test('a guild on its way takes its share of the room', () => {
  const s = sellingLuxuries(20, 50)
  const building = (id: string) =>
    outlookOf({
      ...s,
      provinces: {
        ...s.provinces,
        c: { ...s.provinces.c!, construction: { kind: 'building', building: id, progress: 0 } },
      },
    } as GameState).luxuriesRoom!
  expect(building('merchant_guild')).toBe(fixed(20))
  const left = building('artisan_guild')
  expect(left).toBeLessThan(fixed(20))
  expect(left).toBeGreaterThanOrEqual(fixed(10))
})

test('with no merchant, or no partner that wants any, only its own lack counts', () => {
  expect(outlookOf(sellingLuxuries(17, 50, [])).luxuriesRoom).toBe(fixed(3))
  expect(outlookOf(sellingLuxuries(24, 50, [])).luxuriesRoom).toBe(0)
  expect(outlookOf(sellingLuxuries(17, 0)).luxuriesRoom).toBe(fixed(3))
  // Before a month has closed there is nothing to go by.
  expect(outlookOf(oreless(0, ['merchant_guild'])).luxuriesRoom).toBeNull()
})
