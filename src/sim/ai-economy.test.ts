import { expect, test } from 'vitest'
import {
  advisorMove,
  buildMove,
  expensesOf,
  projectValue,
  settingMoves,
  wantedTaxLevel,
} from './ai-economy'
import { equipmentWanted } from './market'
import { commandCost, commandRefusal, type BuildCommand, type Command } from './commands'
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
  setStock,
  testBuilding,
  testRules,
  withAdvisor,
  withBuildings,
  withEast,
  withProvince,
  withInfirmary,
  withNeeds,
  withRules,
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
    ...s,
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

test("a workshop's equipment is worth nothing while the stock is in surplus", () => {
  // A knight uses 15 a month: 3 years of it is 540, and the floor 500 more.
  const workshop: BuildCommand = { type: 'build', province: 'a', building: 'workshop' }
  const s = setStock(
    addArmy(game(), rules, 'army-1', 'north', 'a', ['knight']),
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

test('a country with no equipped regiments still values equipment below the floor', () => {
  const workshop: BuildCommand = { type: 'build', province: 'a', building: 'workshop' }
  const s = setStock(game(), 'north', 'minerals', fixed(10_000))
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

/** `s` with `country`'s last month: 30 days, its people wanting `wanted` luxuries a day and getting `got`. */
function luxuriesLastMonth(s: GameState, country: string, wanted: number, got: number): GameState {
  const ledger = emptyLedger()
  const lastMonth = {
    ...ledger,
    days: 30,
    luxuriesWanted: 30 * fixed(wanted),
    luxuriesMade: 30 * fixed(got),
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

/** `country` with last month's bills: upkeep 2 and armies 1 gold. */
function billed(s: GameState, country: string): GameState {
  const ledger = emptyLedger()
  const lastMonth = { ...ledger, gold: { ...ledger.gold, upkeep: -fixed(2), armies: -fixed(1) } }
  return { ...s, countries: { ...s.countries, [country]: { ...s.countries[country]!, lastMonth } } }
}

test("the AI builds nothing while its gold doesn't cover 6 months of expenses plus the cost", () => {
  const s = setStock(billed(game(), 'south'), 'south', 'goods', fixed(10000))
  expect(expensesOf(s, 'south')).toBe(fixed(3))
  const best = buildMove(setStock(s, 'south', 'gold', fixed(10000)), rules, 'south')
  expect(best).not.toBeNull()
  const cost = commandCost(s, rules, best as BuildCommand).gold
  const enough = 6 * fixed(3) + cost
  expect(buildMove(setStock(s, 'south', 'gold', enough - 1), rules, 'south')).toBeNull()
  expect(buildMove(setStock(s, 'south', 'gold', enough + 1), rules, 'south')).toEqual(best)
})

test('while equipment is short, a workshop needs only its cost, not the reserve', () => {
  // South: a knight waiting on equipment, minerals to work, and gold for a workshop but not the reserve too.
  let s = setStock(billed(game(), 'south'), 'south', 'goods', fixed(10000))
  s = addArmy(s, rules, 'army-1', 'south', 'c', ['knight'])
  s = setStock(s, 'south', 'minerals', fixed(10_000))
  const workshop: BuildCommand = { type: 'build', province: 'c', building: 'workshop' }
  const cost = commandCost(s, rules, workshop).gold
  expect(buildMove(setStock(s, 'south', 'gold', cost), rules, 'south')).toEqual(workshop)
  expect(buildMove(setStock(s, 'south', 'gold', cost - 1), rules, 'south')).toBeNull()
  // With its equipment stocked, the reserve holds again.
  const stocked = setStock(setStock(s, 'south', 'gold', cost), 'south', 'equipment', fixed(1000))
  expect(buildMove(stocked, rules, 'south')).toBeNull()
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

/** `country`'s last month with its gold changed by `rise`, and treasury candidates of these stats. */
function hiring(s: GameState, country: string, rise: number, stats: number[]): GameState {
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
  const changed = {
    ...here,
    lastMonth: { ...ledger, gold: { ...ledger.gold, tax: fixed(rise) } },
    candidates: { ...here.candidates, treasury },
  }
  return { ...s, countries: { ...s.countries, [country]: changed } }
}

test("the AI hires the best wanted candidate when last month's gold rose by more than the salary", () => {
  expect(advisorMove(hiring(game(), 'south', 5, [2, 4]), rules, 'south')).toEqual({
    type: 'hireAdvisor',
    advisor: 'treasury-1',
  })
})

test('it hires none when the salary would leave its gold falling', () => {
  expect(advisorMove(hiring(game(), 'south', 3, [4, 2]), rules, 'south')).toEqual({
    type: 'hireAdvisor',
    advisor: 'treasury-1',
  })
  expect(advisorMove(hiring(game(), 'south', 0, [4, 2]), rules, 'south')).toBeNull()
})

test('a filled post or an unwanted type is never hired', () => {
  const filled = withAdvisor(hiring(game(), 'south', 10, [2, 4]), 'south', 'treasury', 1)
  expect(advisorMove(filled, rules, 'south')).toBeNull()
  const wantsNone = withRules((x) => {
    x.ai = {
      ...x.ai,
      profiles: x.ai.profiles.map((p) => (p.id === 'southern' ? { ...p, advisors: [] } : p)),
    }
  })
  expect(advisorMove(hiring(game(), 'south', 10, [2, 4]), wantsNone, 'south')).toBeNull()
})
