import { expect, test } from 'vitest'
import { runEconomyDay } from './economy-day'
import { STOCK_IDS } from './economy-rules'
import { emptyLedger, foodDemand, foodUnmetShare, ledgerChange, type Ledger } from './economy-state'
import { fixed, mul, ONE, percent, roundDiv } from './fixed'
import { advanceDay, currentDate, newGame } from './game'
import { nextFirst } from './modifiers'
import { provinceFactionBonus } from './meters'
import { provinceOutput } from './province-output'
import {
  closeStability,
  localCauses,
  localStability,
  luxuriesShare,
  projectedTarget,
  revoltRisk,
  rollRevolts,
  stabilityModifier,
  stabilityTarget,
} from './stability'
import {
  normal,
  runDays,
  setRevolt,
  setStability,
  setStock,
  setTaxLevel,
  testRules,
  withBuildings,
  withHarvest,
  lasting,
  withModifier,
  withProvince,
  withRules,
  withRulerTrait,
  withResearchBonuses,
  BALANCE_METER,
  withFaction,
  withMeter,
  regionalRules,
  withRegionValue,
  withColonies,
  withLastMonth,
  withNeeds,
  withStaffed,
} from './test-rules'
import { contentmentPoints, countryContentment, provinceMood } from './needs'

// North owns a, b and e; south owns c (a desert: it farms nothing); d is unowned.
/** How much a bought luxury counts: the base game's 1.5x. */
const WEIGHT = fixed(1.5)
const g = () => normal(newGame(testRules(), 1))

test('every country starts at its target, 50, and so does local stability', () => {
  const s = newGame(testRules(), 1)
  expect(s.countries.north!.stability).toBe(fixed(50))
  expect(s.countries.north!.taxLevel).toBe('moderate')
  expect(s.countries.north!.lastStability).toBeNull()
  expect(s.provinces.b!.stability).toBe(fixed(50))
  expect(s.provinces.b!.shortfall).toBe(0)
  expect(s.provinces.b!.revolt).toBe(false)
  expect(s.provinces.d!.stability).toBe(0)
})

test("stability's modifier is 0.4% a point away from 50", () => {
  expect(stabilityModifier(testRules(), fixed(50))).toBe(0)
  expect(stabilityModifier(testRules(), fixed(100))).toBe(200_000)
  expect(stabilityModifier(testRules(), 0)).toBe(-200_000)
})

test('stability walks up to 2 a month toward its target', () => {
  const s = runDays(setTaxLevel(g(), 'north', 'very_high'), 31)
  expect(s.countries.north!.lastStability).toMatchObject({
    before: fixed(50),
    target: fixed(30),
    moved: -fixed(2),
  })
  expect(s.countries.north!.stability).toBe(fixed(48))
  expect(runDays(s, 28).countries.north!.stability).toBe(fixed(46))
})

test('it stops at the target', () => {
  const s = setStability(setTaxLevel(g(), 'north', 'very_high'), 'north', fixed(31))
  expect(runDays(s, 31).countries.north!.stability).toBe(fixed(30))
})

test('a tax level held 10 days of 31 counts for 10/31', () => {
  const s = setTaxLevel(runDays(g(), 21), 'north', 'very_high')
  const record = runDays(s, 10).countries.north!.lastStability!
  expect(record.causes.taxLevel).toBe(roundDiv(-fixed(20) * 10, 31))
  expect(record.target).toBe(fixed(50) + roundDiv(-fixed(20) * 10, 31))
})

test('famine lowers the target, not a push', () => {
  const south = runDays(setStock(g(), 'south', 'food', 0), 31).countries.south!
  const share = foodUnmetShare(south.lastMonth!)
  expect(share).toBeGreaterThan(0)
  expect(south.lastStability!.causes.unhappy).toBe(mul(fixed(-20), share))
  expect(south.lastStability).not.toHaveProperty('food')
  // Stability walks toward the lower target at the monthly step.
  expect(south.stability).toBe(fixed(48))
})

test('on 1 January the new harvest pushes stability', () => {
  const s = withHarvest(g(), 'north', 'bountiful')
  expect(closeStability(s, testRules(), true).countries.north!.lastStability!.harvest).toBe(
    fixed(5),
  )
  expect(closeStability(s, testRules(), false).countries.north!.lastStability!.harvest).toBe(0)
})

test('on 1 January the push uses the harvest just rolled', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7]) {
    const dec31 = runDays(normal(newGame(testRules(), seed)), 364)
    const jan1 = runDays(dec31, 1)
    const push = testRules().government.stability.harvests[jan1.countries.north!.harvest] ?? 0
    expect(jan1.countries.north!.lastStability!.harvest).toBe(push)
  }
})

test('stability and its target stay within 0-100', () => {
  // At 5 it moves 2 toward its target of 50, then an event's −20 takes only what there is: 7 → 0.
  let s = setStability(g(), 'south', fixed(5))
  const south = s.countries.south!
  s = {
    ...s,
    countries: {
      ...s.countries,
      south: { ...south, month: { ...south.month, stabilityEvents: -fixed(20) } },
    },
  }
  s = runDays(s, 31)
  expect(s.countries.south!.stability).toBe(0)
  expect(s.countries.south!.lastStability!.events).toBe(-fixed(7))
  // 99 moves to 97 toward 50, then a bountiful harvest's +5 stops at 100.
  const high = withHarvest(setStability(g(), 'north', fixed(99)), 'north', 'bountiful')
  const closed = closeStability(high, testRules(), true).countries.north!
  expect(closed.stability).toBe(fixed(100))
  expect(closed.lastStability!.harvest).toBe(fixed(3))
  const generous = withRules((r) => {
    r.government.stability.base = fixed(95)
  })
  const low = setTaxLevel(newGame(generous, 1), 'north', 'very_low')
  expect(stabilityTarget(low, generous, 'north', null).target).toBe(fixed(100)) // 95 + 20
})

test("local stability adds the patrol office and the province's own food shortfall", () => {
  const s = runDays(g(), 31)
  const e = s.provinces.e! // a cold shore: it farms less than it eats
  expect(e.shortfall).toBeGreaterThan(0)
  expect(e.shortfall).toBeLessThan(ONE)
  expect(e.stability).toBe(s.countries.north!.stability + mul(-fixed(20), e.shortfall))
  const guarded = runDays(withBuildings(g(), 'e', ['patrol_office']), 31)
  expect(guarded.provinces.e!.stability).toBe(e.stability + fixed(20))
  expect(s.provinces.d!.stability).toBe(0)
})

test('the luxuries share and a negative treasury move the target', () => {
  const guild = runDays(withBuildings(g(), 'a', ['royal_palace', 'artisan_guild']), 31)
  const share = luxuriesShare(guild.countries.north!.lastMonth, WEIGHT)
  expect(share).toBeGreaterThan(0)
  // Goods and food met: the luxury share met is the share of nobles happy.
  expect(guild.countries.north!.lastStability!.causes.happy).toBe(mul(fixed(10), share))
  expect(
    luxuriesShare({ ...emptyLedger(), luxuriesMade: fixed(3), luxuriesWanted: fixed(4) }, WEIGHT),
  ).toBe(750_000)
  expect(
    luxuriesShare({ ...emptyLedger(), luxuriesMade: fixed(5), luxuriesWanted: fixed(4) }, WEIGHT),
  ).toBe(ONE)
  expect(
    luxuriesShare({ ...emptyLedger(), luxuriesMade: fixed(5), luxuriesWanted: 0 }, WEIGHT),
  ).toBe(0)
  expect(luxuriesShare(null, WEIGHT)).toBe(0)
  const broke = runDays(setStock(g(), 'north', 'gold', -fixed(1000)), 31)
  expect(broke.countries.north!.lastStability!.causes.treasury).toBe(-fixed(10))
  expect(guild.countries.north!.lastStability!.causes.treasury).toBe(0)
})

// Revolts

test('the risk is (30 − local) x 0.5% a month', () => {
  expect(revoltRisk(testRules(), fixed(10))).toBe(percent(10))
  expect(revoltRisk(testRules(), 0)).toBe(percent(15))
  expect(revoltRisk(testRules(), fixed(29))).toBe(percent(0.5))
  expect(revoltRisk(testRules(), fixed(30))).toBe(0)
  expect(revoltRisk(testRules(), fixed(80))).toBe(0)
})

test('about one in ten provinces at 10 revolt in a month', () => {
  let revolts = 0
  for (let seed = 1; seed <= 1000; seed++) {
    const s = withProvince(newGame(testRules(), seed), 'b', { stability: fixed(10) })
    if (rollRevolts(s, testRules()).provinces.b!.revolt) revolts++
  }
  expect(revolts).toBeGreaterThan(70)
  expect(revolts).toBeLessThan(130)
})

test('a province at 30 or above never revolts and draws no dice', () => {
  const s = withProvince(g(), 'b', { stability: fixed(30) })
  const rolled = rollRevolts(s, testRules())
  expect(rolled.provinces.b!.revolt).toBe(false)
  expect(rolled.dice).toEqual(s.dice)
})

test('revolts roll on the stability the month just closed', () => {
  let revolts = 0
  for (let seed = 1; seed <= 200; seed++) {
    // From 32, a month with no food takes the target to 30 (−20 unhappy) and stability with it.
    const s = setStability(
      setStock(normal(newGame(testRules(), seed)), 'south', 'food', 0),
      'south',
      fixed(32),
    )
    expect(runDays(s, 30).provinces.c!.revolt).toBe(false)
    const feb1 = runDays(s, 31)
    expect(feb1.provinces.c!.stability).toBe(fixed(10)) // national 30, all its own food short: −20
    if (feb1.provinces.c!.revolt) revolts++
  }
  expect(revolts).toBeGreaterThan(0)
})

test('a province in revolt pays, makes and eats nothing, and costs no upkeep', () => {
  const s = setRevolt(withBuildings(g(), 'b', ['tax_office']), 'b')
  const day = runEconomyDay(s, testRules())
  const north = day.countries.north!.month
  const tax = (key: string) => provinceOutput(s, testRules(), key).tax
  expect(north.gold.tax).toBe(tax('a') + tax('e'))
  expect(north.gold.upkeep).toBe(0)
  expect(north.minerals.mined).toBe(0) // only b has minerals
  expect([day.provinces.b!.foodMade, day.provinces.b!.foodEaten]).toEqual([0, 0])
  expect(north.food.eaten).toBe(
    -(provinceOutput(s, testRules(), 'a').eaten + provinceOutput(s, testRules(), 'e').eaten),
  )
})

test('a province in revolt keeps its people, and nobody moves into it', () => {
  const s = withProvince(setRevolt(g(), 'b'), 'b', { shortfall: 300_000 })
  const feb1 = runDays(s, 31)
  const b = feb1.provinces.b!
  expect(b.population).toBe(s.provinces.b!.population)
  expect(b.lastChange).toEqual({ grew: 0, movedAway: 0, movedIn: 0, died: 0 })
  expect(b.shortfall).toBe(300_000)
  const e = feb1.provinces.e!.lastChange!
  expect(e.movedAway).toBeGreaterThan(0) // a cold shore, short of its own food
  expect(feb1.provinces.a!.lastChange!.movedIn).toBe(e.movedAway)
})

test('it recovers on the first 1st its local stability is 30 or above, keeping its shortfall', () => {
  const recovered = runDays(setRevolt(g(), 'b'), 31)
  expect(recovered.provinces.b!.revolt).toBe(false)
  // All its own food short (−20) and national 40: local 22 after the close, so it stays in revolt.
  const s = withProvince(setStability(setRevolt(g(), 'b'), 'north', fixed(40)), 'b', {
    shortfall: ONE,
  })
  const still = runDays(s, 31)
  expect(still.provinces.b!.stability).toBe(fixed(22))
  expect(still.provinces.b!.revolt).toBe(true)
  expect(still.provinces.b!.shortfall).toBe(ONE)
})

test("over a year with a revolt, every month's lines add up", () => {
  const rules = testRules()
  let s = withBuildings(newGame(rules, 3), 'b', ['tax_office', 'workshop'])
  let before = s
  for (let i = 0; i < 365; i++) {
    if (i === 9) s = setRevolt(s, 'b')
    s = advanceDay(s, rules)
    if (currentDate(s, rules).day !== 1) continue
    for (const id of ['north', 'south']) {
      for (const stock of STOCK_IDS) {
        const change = s.countries[id]!.stock[stock] - before.countries[id]!.stock[stock]
        expect(ledgerChange(s.countries[id]!.lastMonth!, stock), `${id} ${stock}`).toBe(change)
      }
    }
    before = s
  }
})

test('a month in revolt shows no population change, not the month before it', () => {
  const jan = runDays(g(), 31) // b grew in January
  expect(jan.provinces.b!.lastChange!.grew).toBeGreaterThan(0)
  const held = withProvince(setStability(setRevolt(jan, 'b'), 'north', fixed(20)), 'b', {
    shortfall: ONE,
  })
  const mar1 = runDays(held, 28)
  expect(mar1.provinces.b!.revolt).toBe(true)
  expect(mar1.provinces.b!.population).toBe(jan.provinces.b!.population)
  expect(mar1.provinces.b!.lastChange).toEqual({ grew: 0, movedAway: 0, movedIn: 0, died: 0 })
})

test("a revolt doesn't shrink the store, so nothing spoils when a province rises", () => {
  // South's only province rises with the store full: it keeps its food for when c returns.
  const full = foodDemand(g(), testRules(), 'south') * testRules().economy.food.storeDays
  const s = setRevolt(setStock(g(), 'south', 'food', full), 'c')
  const day = runEconomyDay(s, testRules()).countries.south!
  expect(day.month.food.spoiled).toBe(0)
  expect(day.stock.food).toBe(full)
})

test('a stabilityTarget modifier is a cause of the target', () => {
  const s = withModifier(g(), 'north', lasting('stabilityTarget', fixed(10)))
  const { target, causes } = stabilityTarget(s, testRules(), 'north', null)
  expect(causes.modifiers).toBe(fixed(10))
  expect(target).toBe(fixed(60))
})

test("the month's event pushes apply at the close, after the harvest", () => {
  const s = g()
  const north = s.countries.north!
  const pushed = {
    ...s,
    countries: {
      ...s.countries,
      north: { ...north, lastMonth: { ...emptyLedger(), stabilityEvents: -fixed(5) } },
    },
  }
  const record = closeStability(pushed, testRules(), false).countries.north!.lastStability!
  expect(record.events).toBe(-fixed(5))
  const after = runDays(
    {
      ...s,
      countries: {
        ...s.countries,
        north: { ...north, month: { ...north.month, stabilityEvents: -fixed(5) } },
      },
    },
    31,
  )
  expect(after.countries.north!.lastStability!.events).toBe(-fixed(5))
  expect(after.countries.north!.stability).toBe(fixed(45))
})

test("a localStability modifier lowers the province's local stability", () => {
  const s = withModifier(g(), 'north', lasting('localStability', -fixed(20), 'b'))
  expect(localCauses(s, testRules(), 'b').events).toBe(-fixed(20))
  expect(localStability(s, testRules(), 'b')).toBe(fixed(30))
  expect(localStability(s, testRules(), 'a')).toBe(fixed(50))
})

test('the projected target leaves out a stability target modifier that ends before the next close', () => {
  const festival = (until: number) =>
    withModifier(g(), 'north', { ...lasting('stabilityTarget', fixed(10)), until: g().day + until })
  // 1 January: ending 6 January, it's removed on 1 February, before that close.
  expect(projectedTarget(festival(5), testRules(), 'north').target).toBe(fixed(50))
  // Ending on 1 February itself it is removed then too; a day later, it still counts.
  expect(projectedTarget(festival(31), testRules(), 'north').target).toBe(fixed(50))
  expect(projectedTarget(festival(32), testRules(), 'north').target).toBe(fixed(60))
})

test("the next 1st is the next month's first day, never today", () => {
  const rules = testRules()
  expect(nextFirst(rules, 0)).toBe(31)
  expect(nextFirst(rules, 30)).toBe(31)
  expect(nextFirst(rules, 31)).toBe(59)
  expect(nextFirst(rules, 364)).toBe(365)
})

test("the ruler's trait is a cause of the target", () => {
  const s = withRulerTrait(g(), 'north', 'pious')
  const { target, causes } = stabilityTarget(s, testRules(), 'north', null)
  expect(causes.ruler).toBe(fixed(10))
  expect(target).toBe(fixed(60))
})

test('a non-core province has −10 local stability as its own cause', () => {
  const s = normal(newGame(testRules(), 1))
  const taken = withProvince(s, 'b', {
    conquest: { from: 'south', integrateOn: s.day + 1000, integration: null },
  })
  expect(localCauses(s, testRules(), 'b').nonCore).toBe(0)
  expect(localCauses(taken, testRules(), 'b').nonCore).toBe(-fixed(10))
  expect(localStability(taken, testRules(), 'b')).toBe(
    localStability(s, testRules(), 'b') - fixed(10),
  )
})

test("Policing raises a patrol office's local stability", () => {
  const rules = testRules()
  const s = withResearchBonuses(withBuildings(newGame(rules, 1), 'a', ['patrol_office']), 'north', {
    'building.patrol_office.efficiency': percent(10),
  })
  expect(localCauses(s, rules, 'a').buildings).toBe(fixed(22))
})

test("the faction's stability joins the target as its own cause", () => {
  const rules = withFaction(testRules(), 'north', 'muberk', [BALANCE_METER])
  const s = withMeter(newGame(rules, 1, 'north'), 'north', 'balanceOfPower', fixed(27.5))
  const { target, causes } = stabilityTarget(s, rules, 'north', null)
  expect(causes.faction).toBe(fixed(10))
  expect(target).toBe(
    stabilityTarget(newGame(testRules(), 1, 'north'), testRules(), 'north', null).target +
      fixed(10),
  )
  expect(stabilityTarget(g(), testRules(), 'north', null).causes.faction).toBe(0)
})

/** North as `faction`, its provinces a, b and e each `share` slaves; masters feel above 30%, −1 per 5%. */
function slaveShareOf(faction: string, share: number) {
  const r = withFaction(testRules(), 'north', faction, [])
  const rules = {
    ...r,
    factions: {
      ...r.factions,
      slaves: {
        ...r.factions.slaves,
        factions: ['masters', 'castes'],
        stability: [
          { faction: 'masters', above: percent(30), step: percent(5), points: fixed(-1) },
        ],
      },
    },
  }
  let s = normal(newGame(rules, 1))
  for (const key of ['a', 'b', 'e']) {
    const people = s.provinces[key]!.population
    s = withProvince(s, key, { slaves: roundDiv(people * percent(share), ONE) })
  }
  return stabilityTarget(s, rules, 'north', null).causes.slaves
}

test("Aidmir's slave share above 30% weighs on its target", () => {
  expect(slaveShareOf('masters', 30)).toBe(0)
  expect(slaveShareOf('masters', 34.9)).toBe(0)
  expect(slaveShareOf('masters', 35)).toBe(fixed(-1))
  expect(slaveShareOf('masters', 50)).toBe(fixed(-4))
})

test('Kush pays nothing for its slaves', () => {
  expect(slaveShareOf('castes', 50)).toBe(0)
})

// A regional meter's band adds revolt risk to its region's provinces: north's grip below 20 in r1 (b).

test("legitimacy below 20 adds to a province's revolt risk", () => {
  const rules = regionalRules()
  let revolts = 0
  for (let seed = 1; seed <= 1000; seed++) {
    // b settled (local 30: no risk of its own); grip in r1 at 0: 10% a month.
    const s = withProvince(
      withRegionValue(newGame(rules, seed, 'north'), 'north', 'grip', 'r1', 0),
      'b',
      { stability: fixed(30) },
    )
    if (rollRevolts(s, rules).provinces.b!.revolt) revolts++
  }
  expect(revolts).toBeGreaterThan(70)
  expect(revolts).toBeLessThan(130)
  // At 20 it adds nothing, and a settled province draws no dice.
  const calm = withProvince(
    withRegionValue(newGame(rules, 1, 'north'), 'north', 'grip', 'r1', fixed(20)),
    'b',
    { stability: fixed(30) },
  )
  expect(rollRevolts(calm, rules).dice).toEqual(calm.dice)
})

test('a province risen by it stays risen while its region is below 20, and recovers once it is not', () => {
  const rules = regionalRules()
  const risen = withProvince(newGame(rules, 1, 'north'), 'b', {
    stability: fixed(30),
    revolt: true,
  })
  const low = withRegionValue(risen, 'north', 'grip', 'r1', fixed(19))
  expect(rollRevolts(low, rules).provinces.b!.revolt).toBe(true)
  const back = withRegionValue(risen, 'north', 'grip', 'r1', fixed(20))
  expect(rollRevolts(back, rules).provinces.b!.revolt).toBe(false)
})

test('a colony below bond 20 adds (20 − bond) × 0.5% to its revolt risk; the mainland nothing', () => {
  const rules = withColonies()
  const at = (bond: number) => withMeter(newGame(rules, 1, 'north'), 'north', 'bond', fixed(bond))
  expect(provinceFactionBonus(at(10), rules, 'd', 'revolt.risk')).toBe(percent(5))
  expect(provinceFactionBonus(at(0), rules, 'd', 'revolt.risk')).toBe(percent(10))
  expect(provinceFactionBonus(at(20), rules, 'd', 'revolt.risk')).toBe(0)
  expect(provinceFactionBonus(at(0), rules, 'a', 'revolt.risk')).toBe(0)
})

// Needs and moods

/** A month with goods and luxuries met as given, and food unmet. */
function needsMonth(
  goods: { wanted: number; met: number; firstWanted?: number; firstMet?: number },
  luxuries: { made: number; wanted: number; from?: string[] },
): Ledger {
  const l = emptyLedger()
  return {
    ...l,
    luxuriesMade: fixed(luxuries.made),
    luxuriesWanted: fixed(luxuries.wanted),
    luxuriesFrom: luxuries.from ?? [],
    needs: {
      ...l.needs,
      goodsWanted: fixed(goods.wanted),
      goodsMet: fixed(goods.met),
      goodsFirstWanted: fixed(goods.firstWanted ?? 0),
      goodsFirstMet: fixed(goods.firstMet ?? 0),
    },
  }
}

test('a country meeting its needs and 60% of luxuries gains +6', () => {
  const ledger = needsMonth({ wanted: 10, met: 10 }, { made: 6, wanted: 10 })
  const { causes } = stabilityTarget(g(), testRules(), 'north', ledger)
  expect([causes.happy, causes.unhappy]).toEqual([fixed(6), 0])
})

test('a country 30% short of goods loses 6 points of target', () => {
  const ledger = needsMonth({ wanted: 10, met: 7 }, { made: 0, wanted: 10 })
  const { causes } = stabilityTarget(g(), testRules(), 'north', ledger)
  expect([causes.happy, causes.unhappy]).toEqual([0, fixed(-6)])
})

test('a province with a market whose needs are met is more stable than its country', () => {
  const r = withNeeds({ serfs: 0.01 })
  let s = withStaffed(normal(newGame(r, 1)), 'b', ['market'], [{ middle: 2000 }])
  s = withLastMonth(
    s,
    'north',
    needsMonth({ wanted: 10, met: 5, firstWanted: 2, firstMet: 2 }, { made: 10, wanted: 10 }),
  )
  const country = countryContentment(s, r, 'north', s.countries.north!.lastMonth)
  const countryPoints = mul(fixed(10), country.happy) + mul(fixed(-20), country.unhappy)
  const contentment = localCauses(s, r, 'b').contentment
  expect(contentment).toBe(contentmentPoints(r, s, 'b', provinceMood(s, r, 'b')) - countryPoints)
  expect(contentment).toBeGreaterThan(0)
  expect(localCauses(s, r, 'a').contentment).toBeLessThan(0)
})

test('variety still counts, × the luxury share', () => {
  const ledger = needsMonth({ wanted: 0, met: 0 }, { made: 5, wanted: 10, from: ['south', 'east'] })
  // Two countries' luxuries at 1 point each, × the half met.
  expect(stabilityTarget(g(), testRules(), 'north', ledger).causes.variety).toBe(fixed(1))
})
