import { expect, test } from 'vitest'
import { emptyLedger } from './economy-state'
import { fixed, mul, ONE, percent, roundDiv } from './fixed'
import { newGame, type GameState } from './game'
import { provinceOutput } from './province-output'
import {
  withProvince,
  normal,
  setStability,
  setTaxLevel,
  testRules,
  withBuildings,
  withHarvest,
  lasting,
  withModifier,
  withRules,
  withRulerTrait,
  withResearchBonuses,
  casteRules,
  withMeter,
  seironeRules,
  withColonies,
  withJobs,
  withStaffed,
  withLastMonth,
} from './test-rules'
import { classTax, luxuryClassTax } from './classes'
import { ratio } from './fixed'

const start = () => normal(newGame(testRules(), 1))

test('tax and corruption in a plain hill province', () => {
  const o = provinceOutput(start(), testRules(), 'b')
  expect([o.tax, o.corruption, o.corruptionRate]).toEqual([66_667, -13_333, 200_000])
})

test('a capital at infrastructure 5 with a palace: +20% tax, corruption 20% x 0.5 x 0.6', () => {
  const o = provinceOutput(start(), testRules(), 'a')
  expect([o.tax, o.corruptionRate, o.corruption]).toEqual([120_000, 60_000, -7_200])
})

test('a tax office adds 20% and cuts corruption by a tenth', () => {
  const o = provinceOutput(withBuildings(start(), 'b', ['tax_office']), testRules(), 'b')
  expect([o.tax, o.corruptionRate, o.corruption]).toEqual([80_000, 180_000, -14_400])
})

test('farming adds terrain and features, capped at -100%', () => {
  const g = start()
  expect(provinceOutput(g, testRules(), 'a').farming).toBe(fixed(7))
  expect(provinceOutput(g, testRules(), 'b').farming).toBe(fixed(2.55))
  expect(provinceOutput(g, testRules(), 'e').farming).toBe(fixed(1.2)) // shore + cold: -60%
  expect(provinceOutput(g, testRules(), 'c').farming).toBe(0) // desert
  const frozen = withRules((r) => {
    r.provinces[3]!.features = ['cold']
  })
  expect(provinceOutput(newGame(frozen, 1), frozen, 'c').farming).toBe(0) // -130% caps at -100%
})

test('a poor harvest takes 20% of farming but not the flat +5 of a fishing port', () => {
  const g = withBuildings(withHarvest(newGame(testRules(), 1), 'north', 'poor'), 'e', [
    'fishing_port',
  ])
  // 3 x 0.4 x 1.3 x 0.8 + 5
  expect(provinceOutput(g, testRules(), 'e').farming).toBe(fixed(1.248) + fixed(5))
})

test('a bountiful harvest adds 20%', () => {
  const g = withHarvest(newGame(testRules(), 1), 'north', 'bountiful')
  expect(provinceOutput(g, testRules(), 'a').farming).toBe(fixed(8.4))
})

test('a farm in mountains gives +30%, not +50%', () => {
  const rules = withRules((r) => {
    r.provinces[1]!.terrain = 'mountains'
  })
  const g = withBuildings(normal(newGame(rules, 1)), 'b', ['farm'])
  expect(provinceOutput(g, rules, 'b').farming).toBe(fixed(2.73)) // 3 x 0.7 x 1.3
})

test('mines: the +5 is added after the percentage', () => {
  const one = withBuildings(start(), 'b', ['mine'])
  expect(provinceOutput(one, testRules(), 'b').minerals).toBe(fixed(1.5) + fixed(5))
  const two = withBuildings(start(), 'b', ['mine', 'mine'])
  expect(provinceOutput(two, testRules(), 'b').minerals).toBe(fixed(2) + fixed(10))
})

test('a mine in mountains gives +70%', () => {
  const rules = withRules((r) => {
    r.provinces[1]!.terrain = 'mountains'
  })
  const g = withBuildings(normal(newGame(rules, 1)), 'b', ['mine'])
  expect(provinceOutput(g, rules, 'b').minerals).toBe(fixed(1.7) + fixed(5))
})

/** The test rules with a coal: a, plains, has coal; b keeps its minerals. */
const coalRules = withRules((r) => {
  r.provinces[0]!.features = ['coal']
})

test('a mine in a coal province makes a coal a day, Deep Mining applying', () => {
  const g = withBuildings(normal(newGame(coalRules, 1)), 'a', ['mine'])
  expect(provinceOutput(g, coalRules, 'a').coal).toBe(fixed(1))
  // A coal-only province makes no minerals.
  expect(provinceOutput(g, coalRules, 'a').minerals).toBe(0)
  const deep = withResearchBonuses(g, 'north', { 'building.mine.efficiency': percent(10) })
  expect(provinceOutput(deep, coalRules, 'a').coal).toBe(fixed(1.1))
  // No coal feature, no coal: b's mine makes minerals only.
  const b = withBuildings(normal(newGame(coalRules, 1)), 'b', ['mine'])
  expect(provinceOutput(b, coalRules, 'b').coal).toBe(0)
})

test('no minerals feature, no minerals', () => {
  expect(provinceOutput(start(), testRules(), 'a').minerals).toBe(0)
  expect(provinceOutput(start(), testRules(), 'b').minerals).toBe(fixed(1))
})

test('eating, goods and luxury demand scale with population and infrastructure', () => {
  const o = provinceOutput(start(), testRules(), 'a')
  // Its 4,500 nobles want 0.33 luxuries per 1,000 a day; the test world's serfs want none.
  expect([o.eaten, o.goods, o.luxuriesWanted]).toEqual([fixed(3), fixed(5), fixed(1.485)])
  expect([o.luxuries, o.workshops]).toEqual([0, 0])
})

test('artisan guilds make luxuries and workshops are counted', () => {
  const g = withBuildings(start(), 'b', ['artisan_guild', 'workshop', 'workshop'])
  const o = provinceOutput(g, testRules(), 'b')
  expect([o.luxuries, o.workshops]).toEqual([fixed(5), 2])
})

test('a guild makes its 5 luxuries, and its recipe asks 5 minerals for 5 more', () => {
  const o = provinceOutput(withBuildings(start(), 'b', ['artisan_guild']), testRules(), 'b')
  expect(o.luxuries).toBe(fixed(5))
  expect(o.guilds).toBe(1)
  expect(o.guild).toEqual({ minerals: fixed(5), luxuries: fixed(5) })
  // No guild, no recipe.
  expect(provinceOutput(start(), testRules(), 'b').guild).toEqual({ minerals: 0, luxuries: 0 })
})

/** The test rules with a's own luxury: spices. */
const spiceRules = withRules((r) => {
  r.provinces[0]!.luxury = 'spices'
})
const spiced = (buildings: string[]) =>
  withBuildings(normal(newGame(spiceRules, 1)), 'a', buildings)

test('a guild on a luxury province makes 15 a day of its kind', () => {
  const o = provinceOutput(spiced(['artisan_guild']), spiceRules, 'a')
  expect(o.luxuries).toBe(fixed(15))
  expect(o.ownLuxury).toEqual({ kind: 'spices', made: fixed(15) })
  // What it makes of minerals stays as it was, and is plain.
  expect(o.guild).toEqual({ minerals: fixed(5), luxuries: fixed(5) })
})

test('only the first guild there makes the luxury', () => {
  const o = provinceOutput(spiced(['artisan_guild', 'artisan_guild']), spiceRules, 'a')
  expect(o.luxuries).toBe(fixed(20))
  expect(o.ownLuxury).toEqual({ kind: 'spices', made: fixed(15) })
})

test('a half-staffed guild makes half of it', () => {
  const { buildings } = withJobs({ artisan_guild: { middle: 1000 } })
  const rules = { ...spiceRules, buildings }
  const g = withStaffed(spiced([]), 'a', ['artisan_guild'], [{ middle: 500 }])
  const o = provinceOutput(g, rules, 'a')
  expect(o.luxuries).toBe(fixed(7.5))
  expect(o.ownLuxury).toEqual({ kind: 'spices', made: fixed(7.5) })
})

test("research and stability raise a province's luxury as they do plain ones", () => {
  const g = withResearchBonuses(spiced(['artisan_guild']), 'north', {
    'building.artisan_guild.efficiency': percent(10),
  })
  expect(provinceOutput(g, spiceRules, 'a').ownLuxury!.made).toBe(fixed(16.5))
  const high = setStability(spiced(['artisan_guild']), 'north', fixed(100))
  expect(provinceOutput(high, spiceRules, 'a').ownLuxury!.made).toBe(fixed(18))
})

test('a luxury province with no guild makes none, and a guild elsewhere is plain', () => {
  expect(provinceOutput(spiced([]), spiceRules, 'a').ownLuxury).toBeNull()
  const elsewhere = withBuildings(spiced([]), 'b', ['artisan_guild'])
  const o = provinceOutput(elsewhere, spiceRules, 'b')
  expect([o.luxuries, o.ownLuxury]).toEqual([fixed(5), null])
})

test('two guilds may stand in one province, each with its recipe', () => {
  const g = withBuildings(start(), 'b', ['artisan_guild', 'artisan_guild'])
  const o = provinceOutput(g, testRules(), 'b')
  expect(o.guilds).toBe(2)
  expect(o.luxuries).toBe(fixed(10))
  expect(o.guild).toEqual({ minerals: fixed(10), luxuries: fixed(10) })
})

test('farming parts add up to farming', () => {
  const g = withBuildings(withHarvest(start(), 'north', 'poor'), 'e', ['fishing_port'])
  for (const key of ['a', 'b', 'e', 'c', 'd']) {
    const { farming, farmingParts: p } = provinceOutput(g, testRules(), key)
    expect(
      p.base + p.terrain + p.buildings + p.harvest + p.events + p.flat + p.ruler + p.stability,
      key,
    ).toBe(farming)
  }
})

test('unowned land farms at a normal harvest', () => {
  const g = withHarvest(start(), 'north', 'poor')
  expect(provinceOutput(g, testRules(), 'd').farming).toBe(fixed(3))
})

test('tax follows the tax level', () => {
  const moderate = provinceOutput(start(), testRules(), 'b').tax
  const at = (level: string) =>
    provinceOutput(setTaxLevel(start(), 'north', level), testRules(), 'b').tax
  expect(at('very_high')).toBe(mul(moderate, fixed(1.4)))
  expect(at('high')).toBe(mul(moderate, fixed(1.2)))
  expect(at('very_low')).toBe(mul(moderate, fixed(0.6)))
})

test('stability 100 adds 20% to tax and production, and cuts corruption by a fifth', () => {
  const g = withBuildings(start(), 'b', ['workshop', 'artisan_guild'])
  const at50 = provinceOutput(g, testRules(), 'b')
  const at100 = provinceOutput(setStability(g, 'north', fixed(100)), testRules(), 'b')
  expect(at100.tax).toBe(mul(at50.tax, fixed(1.2)))
  expect(at100.minerals).toBe(mul(at50.minerals, fixed(1.2)))
  expect(at100.goods).toBe(mul(at50.goods, fixed(1.2)))
  expect(at100.luxuries).toBe(mul(at50.luxuries, fixed(1.2)))
  expect(at100.farming).toBe(mul(at50.farming, fixed(1.2)))
  expect(at100.corruptionRate).toBe(mul(at50.corruptionRate, fixed(0.8)))
})

test('stability 0 takes 20% off, and corruption grows by a fifth', () => {
  const at50 = provinceOutput(start(), testRules(), 'b')
  const at0 = provinceOutput(setStability(start(), 'north', 0), testRules(), 'b')
  expect(at0.tax).toBe(mul(at50.tax, fixed(0.8)))
  expect(at0.minerals).toBe(mul(at50.minerals, fixed(0.8)))
  expect(at0.goods).toBe(mul(at50.goods, fixed(0.8)))
  expect(at0.corruptionRate).toBe(mul(at50.corruptionRate, fixed(1.2)))
})

test("food eaten, luxuries wanted and upkeep don't follow stability", () => {
  const g = withBuildings(start(), 'b', ['tax_office'])
  const at50 = provinceOutput(g, testRules(), 'b')
  const at0 = provinceOutput(setStability(g, 'north', 0), testRules(), 'b')
  expect([at0.eaten, at0.luxuriesWanted, at0.upkeep]).toEqual([
    at50.eaten,
    at50.luxuriesWanted,
    at50.upkeep,
  ])
})

test("farming's steps still add up with stability", () => {
  const g = withBuildings(setStability(start(), 'north', fixed(80)), 'e', ['fishing_port'])
  for (const key of ['a', 'b', 'e']) {
    const { farming, farmingParts: p } = provinceOutput(g, testRules(), key)
    expect(p.stability, key).not.toBe(0)
    expect(
      p.base + p.terrain + p.buildings + p.harvest + p.events + p.flat + p.ruler + p.stability,
      key,
    ).toBe(farming)
  }
})

test("a workshop's whole recipe scales with stability", () => {
  const g = setStability(withBuildings(start(), 'b', ['workshop']), 'north', fixed(100))
  expect(provinceOutput(g, testRules(), 'b').workshop).toEqual({
    minerals: fixed(6),
    goods: fixed(6),
    equipment: fixed(6),
  })
})

test("luxuries met last month raise the happy classes' tax by up to 10%", () => {
  const withLuxuries = (made: number): GameState => {
    const g = start()
    const north = g.countries.north!
    const lastMonth = { ...emptyLedger(), luxuriesMade: fixed(made), luxuriesWanted: fixed(4) }
    return { ...g, countries: { ...g.countries, north: { ...north, lastMonth } } }
  }
  const monthly = roundDiv(150_000 * fixed(0.1), 5000)
  // a has a palace (+20%). Its nobles pay 3% of its tax: all of them happy add 10% of that, half of them 5%.
  expect(provinceOutput(withLuxuries(4), testRules(), 'a').tax).toBe(
    mul(roundDiv(monthly, 30), ONE + percent(20) + mul(percent(10), percent(3))),
  )
  expect(provinceOutput(withLuxuries(2), testRules(), 'a').tax).toBe(
    mul(roundDiv(monthly, 30), ONE + percent(20) + mul(percent(5), percent(3))),
  )
})

test('unowned land works at base stability', () => {
  const g = start()
  const before = provinceOutput(g, testRules(), 'd')
  expect(provinceOutput(setStability(g, 'north', 0), testRules(), 'd')).toEqual(before)
  expect(before.farmingParts.stability).toBe(0)
})

test('a tax modifier adds to the tax bonus', () => {
  const plain = provinceOutput(start(), testRules(), 'b').tax
  const country = withModifier(start(), 'north', lasting('tax', percent(-20)))
  expect(provinceOutput(country, testRules(), 'b').tax).toBe(mul(plain, percent(80)))
  const here = withModifier(start(), 'north', lasting('tax', percent(-50), 'b'))
  expect(provinceOutput(here, testRules(), 'b').tax).toBe(mul(plain, percent(50)))
  expect(provinceOutput(here, testRules(), 'a').tax).toBe(
    provinceOutput(start(), testRules(), 'a').tax,
  )
})

test('a farming modifier is its own step after the harvest', () => {
  const s = withModifier(start(), 'north', lasting('farming', percent(50), 'a'))
  const o = provinceOutput(s, testRules(), 'a')
  const plain = provinceOutput(start(), testRules(), 'a')
  const afterHarvest =
    plain.farmingParts.base +
    plain.farmingParts.terrain +
    plain.farmingParts.buildings +
    plain.farmingParts.harvest
  expect(o.farmingParts.events).toBe(mul(afterHarvest, percent(50)))
  expect(plain.farmingParts.events).toBe(0)
  const p = o.farmingParts
  expect(
    p.base + p.terrain + p.buildings + p.harvest + p.events + p.flat + p.ruler + p.stability,
  ).toBe(o.farming)
})

test('corruption modifier points are added to the rate before the clamp', () => {
  const plain = provinceOutput(start(), testRules(), 'b').corruptionRate
  const s = withModifier(start(), 'north', lasting('corruption', percent(5)))
  expect(provinceOutput(s, testRules(), 'b').corruptionRate).toBe(plain + percent(5))
  const cleaned = withModifier(start(), 'north', lasting('corruption', percent(-100)))
  expect(provinceOutput(cleaned, testRules(), 'b').corruptionRate).toBe(0)
})

test("the ruler's corruption points join the rate before the clamp", () => {
  const plain = provinceOutput(start(), testRules(), 'b').corruptionRate
  const s = withRulerTrait(start(), 'north', 'dissolute')
  expect(provinceOutput(s, testRules(), 'b').corruptionRate).toBe(plain + percent(5))
})

test("the ruler's production bonus is its own farming step, and the parts still add up", () => {
  const plain = provinceOutput(start(), testRules(), 'b')
  const s = withRulerTrait(start(), 'north', 'engineer')
  const o = provinceOutput(s, testRules(), 'b')
  const p = o.farmingParts
  expect(p.ruler).toBe(
    mul(p.base + p.terrain + p.buildings + p.harvest + p.events + p.flat, percent(10)),
  )
  expect(plain.farmingParts.ruler).toBe(0)
  expect(
    p.base + p.terrain + p.buildings + p.harvest + p.events + p.flat + p.ruler + p.stability,
  ).toBe(o.farming)
  // Minerals and goods rise by the same 10% (stability is at base, so its modifier is 0).
  expect(o.minerals).toBe(mul(plain.minerals, ONE + percent(10)))
  expect(o.goods).toBe(mul(plain.goods, ONE + percent(10)))
  // Tax isn't production.
  expect(o.tax).toBe(plain.tax)
})

test('a non-core province pays half its tax', () => {
  const s = start()
  const core = provinceOutput(s, testRules(), 'b')
  const taken = provinceOutput(
    withProvince(s, 'b', {
      conquest: { from: 'south', integrateOn: s.day + 1000, integration: null },
    }),
    testRules(),
    'b',
  )
  expect(core.taxNonCore).toBe(0)
  expect(taken.taxNonCore).toBe(percent(-50))
  expect(taken.tax).toBe(mul(core.tax, percent(50)))
})

test("a finished Crop Rotation raises a farm's food", () => {
  const rules = testRules()
  const farmed = withBuildings(start(), 'b', ['farm'])
  const plain = provinceOutput(farmed, rules, 'b').farmingParts.buildings
  const researched = withResearchBonuses(farmed, 'north', {
    'building.farm.efficiency': percent(10),
  })
  expect(provinceOutput(researched, rules, 'b').farmingParts.buildings).toBe(
    roundDiv(plain * 11, 10),
  )
})

test("a province takes its owner's research", () => {
  const rules = testRules()
  const farmed = withBuildings(start(), 'b', ['farm'])
  const plain = provinceOutput(withProvince(farmed, 'b', { owner: 'south' }), rules, 'b')
  const researched = withProvince(
    withResearchBonuses(farmed, 'north', { 'building.farm.efficiency': percent(10) }),
    'b',
    { owner: 'south' },
  )
  expect(provinceOutput(researched, rules, 'b').farmingParts.buildings).toBe(
    plain.farmingParts.buildings,
  )
})

test("slaves pay tax only through their masters' cut", () => {
  const rules = testRules()
  const enslaved = provinceOutput(withProvince(start(), 'b', { slaves: 30_000 }), rules, 'b')
  // 70,000 free and 0.8 of each of 30,000 slaves: taxed as 94,000 free people.
  const asFree = provinceOutput(withProvince(start(), 'b', { population: 94_000 }), rules, 'b')
  expect(enslaved.tax).toBe(asFree.tax)
  expect(enslaved.tax).toBeLessThan(provinceOutput(start(), rules, 'b').tax)
})

test('slave labor adds half the slave share to production', () => {
  const rules = testRules()
  const free = provinceOutput(start(), rules, 'b')
  const o = provinceOutput(withProvince(start(), 'b', { slaves: 30_000 }), rules, 'b')
  expect(o.labor).toBe(percent(15))
  expect(free.labor).toBe(0)
  // At stability 50 with no ruler bonus, production is × (1 + labor).
  expect(o.farming).toBe(mul(free.farming, ONE + percent(15)))
  expect(o.goods).toBe(mul(free.goods, ONE + percent(15)))
  const p = o.farmingParts
  const before = p.base + p.terrain + p.buildings + p.harvest + p.events + p.flat
  expect(p.slaves).toBe(mul(before, percent(15)))
  expect(before + p.ruler + p.slaves + p.stability).toBe(o.farming)
})

test('slave labor works the mines too', () => {
  const rules = testRules()
  const key = rules.provinces.find((p) => p.features.includes('minerals'))!.key
  const free = provinceOutput(start(), rules, key)
  const half = start().provinces[key]!.population / 2
  const o = provinceOutput(withProvince(start(), key, { slaves: half }), rules, key)
  expect(o.minerals).toBe(mul(free.minerals, ONE + percent(25)))
})

test('food counts everyone, luxuries only the free', () => {
  const rules = testRules()
  const o = provinceOutput(withProvince(start(), 'b', { slaves: 30_000 }), rules, 'b')
  expect(o.eaten).toBe(provinceOutput(start(), rules, 'b').eaten)
  const asFree = provinceOutput(withProvince(start(), 'b', { population: 70_000 }), rules, 'b')
  expect(o.luxuriesWanted).toBe(asFree.luxuriesWanted)
})

test("the faction's production and tax join the province's formulas", () => {
  // North's caste rigidity at 50: production +10%, tax +10%.
  const rules = casteRules()
  // Both at national stability 50, so stability's modifier is 0 in each.
  const at50 = (g: GameState) => setStability(normal(g), 'north', fixed(50))
  const played = at50(withMeter(newGame(rules, 1, 'north'), 'north', 'casteRigidity', fixed(50)))
  // The same game with no faction meters: no band at all.
  const bare = { ...rules, factions: { ...rules.factions, meters: {} } }
  const unplayed = at50(newGame(bare, 1))
  const o = provinceOutput(played, rules, 'b')
  const plain = provinceOutput(unplayed, bare, 'b')
  expect(o.farming).toBe(mul(plain.farming, ONE + percent(10)))
  expect(o.goods).toBe(mul(plain.goods, ONE + percent(10)))
  const p = o.farmingParts
  const before = p.base + p.terrain + p.buildings + p.harvest + p.events + p.flat
  expect(p.faction).toBe(mul(before, percent(10)))
  expect(before + p.ruler + p.slaves + p.faction + p.stability).toBe(o.farming)
  expect(plain.farmingParts.faction).toBe(0)
  // Tax: beside the buildings' bonuses, as a +10% tax modifier would be.
  const taxed = provinceOutput(
    withModifier(unplayed, 'north', {
      from: 'event',
      source: 'test',
      kind: 'tax',
      amount: percent(10),
      province: null,
      until: unplayed.day + 100,
    }),
    bare,
    'b',
  )
  expect(o.tax).toBe(taxed.tax)
})

test('the coal term joins production', () => {
  // Seirone's player, its coal fully met last month: +10% on every output, the farming parts still adding up.
  const rules = seironeRules()
  // The same country with no coal burner: no coal term.
  const none = {
    ...rules,
    factions: { ...rules.factions, coal: { ...rules.factions.coal, burners: [] } },
  }
  const plain = provinceOutput(normal(newGame(none, 1, null)), none, 'b')
  const g = normal(newGame(rules, 1, 'north'))
  const met = {
    ...g,
    countries: {
      ...g.countries,
      north: { ...g.countries.north!, lastMonth: { ...emptyLedger(), coalWanted: fixed(1) } },
    },
  }
  const burned = (s: GameState): GameState => {
    const north = s.countries.north!
    const month = north.lastMonth!
    return {
      ...s,
      countries: {
        ...s.countries,
        north: { ...north, lastMonth: { ...month, coal: { ...month.coal, burned: -fixed(1) } } },
      },
    }
  }
  const o = provinceOutput(burned(met), rules, 'b')
  expect(o.goods).toBe(mul(plain.goods, ONE + percent(10)))
  expect(o.farming).toBe(mul(plain.farming, ONE + percent(10)))
  const p = o.farmingParts
  expect(p.coal).toBe(mul(plain.farming, percent(10)))
  expect(
    p.base +
      p.terrain +
      p.buildings +
      p.harvest +
      p.events +
      p.flat +
      p.ruler +
      p.slaves +
      p.faction +
      p.coal +
      p.stability,
  ).toBe(o.farming)
})

test("a colony's production and luxuries carry the bond's band, its mainland's none", () => {
  const rules = withColonies()
  const at = (bond: number) =>
    withBuildings(
      withMeter(normal(newGame(rules, 1, 'north')), 'north', 'bond', fixed(bond)),
      'd',
      ['artisan_guild'],
    )
  const low = provinceOutput(at(40), rules, 'd')
  const high = provinceOutput(at(100), rules, 'd')
  // Production's +25% on every output, then luxuries' own +25% on top.
  expect(high.farming).toBe(mul(low.farming, percent(125)))
  expect(high.luxuries).toBe(mul(mul(low.luxuries, percent(125)), percent(125)))
  expect(provinceOutput(at(100), rules, 'a').farming).toBe(
    provinceOutput(at(40), rules, 'a').farming,
  )
})

// Staffing (Phase 17a): a building works in proportion to its jobs filled.

test('a half-staffed tax office gives +10% tax', () => {
  const rules = withJobs({ tax_office: { elites: 2000 } })
  const plain = provinceOutput(start(), rules, 'b')
  const o = provinceOutput(
    withStaffed(start(), 'b', ['tax_office'], [{ elites: 1000 }]),
    rules,
    'b',
  )
  expect(o.tax).toBe(mul(plain.tax, ONE + percent(10)))
  // Half its corruption cut too: 20% x (1 - 5%).
  expect(o.corruptionRate).toBe(percent(19))
})

test('a half-staffed farm gives half its food bonus', () => {
  const rules = withJobs({ farm: { lowWage: 2000 } })
  const o = provinceOutput(withStaffed(start(), 'b', ['farm'], [{ lowWage: 1000 }]), rules, 'b')
  const p = o.farmingParts
  expect(p.buildings).toBe(mul(p.base + p.terrain, percent(25)))
})

test('a half-staffed workshop needs and makes half', () => {
  const rules = withJobs({ workshop: { middle: 1000 } })
  const full = provinceOutput(
    withStaffed(start(), 'b', ['workshop'], [{ middle: 1000 }]),
    rules,
    'b',
  )
  const half = provinceOutput(
    withStaffed(start(), 'b', ['workshop'], [{ middle: 500 }]),
    rules,
    'b',
  )
  expect(full.workshop).toEqual({ minerals: fixed(5), goods: fixed(5), equipment: fixed(5) })
  expect(half.workshop).toEqual({ minerals: fixed(2.5), goods: fixed(2.5), equipment: fixed(2.5) })
})

test('an unstaffed building gives nothing until it hires', () => {
  const rules = withJobs({ tax_office: { elites: 2000 } })
  const plain = provinceOutput(start(), rules, 'b')
  const o = provinceOutput(withStaffed(start(), 'b', ['tax_office'], []), rules, 'b')
  expect([o.tax, o.corruptionRate]).toEqual([plain.tax, plain.corruptionRate])
  // Its upkeep is paid in full all the same.
  expect(o.upkeep).toBe(roundDiv(fixed(0.5), 30))
})

test('slave labor raises base output only', () => {
  const rules = testRules()
  const bare = provinceOutput(start(), rules, 'b')
  const farmed = provinceOutput(withBuildings(start(), 'b', ['farm']), rules, 'b')
  // Half the people slaves: labor 25%, on the farming the province does without its farm.
  const slaves = withProvince(withBuildings(start(), 'b', ['farm']), 'b', { slaves: 50_000 })
  const o = provinceOutput(slaves, rules, 'b')
  expect(o.labor).toBe(percent(25))
  expect(o.farmingParts.slaves).toBe(mul(bare.farming, percent(25)))
  expect(o.farming).toBe(farmed.farming + mul(bare.farming, percent(25)))
  // Goods are all base output: raised in full.
  expect(o.goods).toBe(mul(bare.goods, ONE + percent(25)))
})

test('a palace outside the capital gives nothing, staffed or not', () => {
  const rules = withJobs({ royal_palace: { middle: 2000, elites: 1000 } })
  const plain = provinceOutput(start(), rules, 'b')
  const staffed = withStaffed(start(), 'b', ['royal_palace'], [{ middle: 2000, elites: 1000 }])
  const o = provinceOutput(staffed, rules, 'b')
  expect([o.tax, o.corruptionRate]).toEqual([plain.tax, plain.corruptionRate])
})

test('a happy class pays 10% more tax', () => {
  const l = emptyLedger()
  // Goods and luxuries all met: its nobles are happy.
  const s = withLastMonth(start(), 'north', {
    ...l,
    luxuriesMade: fixed(10),
    luxuriesWanted: fixed(10),
  })
  const b = s.provinces.b!
  const share = ratio(luxuryClassTax(testRules(), b), classTax(testRules(), b))
  expect(share).toBe(percent(3))
  expect(provinceOutput(s, testRules(), 'b').tax).toBe(mul(66_667, ONE + mul(percent(10), share)))
})

test('a country with no record pays no happy bonus', () => {
  expect(start().countries.north!.lastMonth).toBeNull()
  expect(provinceOutput(start(), testRules(), 'b').tax).toBe(66_667)
})
