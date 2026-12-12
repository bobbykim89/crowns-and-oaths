import { expect, test } from 'vitest'
import { fixed, percent } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import type { GreatRevoltRules, MeterRules } from './faction-rules'
import { greatRevoltDay } from './great-revolts'
import { bandOf, factionBonus, factionLines, meterCauses, meterValue, metersMonth } from './meters'
import { monthsToDays } from './modifiers'
import { endRevolt } from './rebels'
import { EMPTY_MONTH, type Route } from './trade'
import {
  BALANCE_METER,
  COUNCIL_METER,
  onNextFirst,
  testRules,
  withFaction,
  withMeter,
  withWar,
} from './test-rules'

const balance = (): GameRules => withFaction(testRules(), 'north', 'muberk', [BALANCE_METER])
const council = (): GameRules => withFaction(testRules(), 'north', 'mercia', [COUNCIL_METER])
const start = (rules: GameRules): GameState => newGame(rules, 1, 'north')

/** A running domestic route of north's in province a. */
const domestic = (id: string): Route => ({
  id,
  kind: 'domestic',
  province: 'a',
  owner: 'north',
  merchants: 1,
  relationship: fixed(50),
  stopped: false,
  since: 0,
  month: EMPTY_MONTH,
  lastMonth: null,
  limit: null,
})

const withRoutes = (state: GameState, n: number): GameState => ({
  ...state,
  trade: {
    ...state.trade,
    routes: Array.from({ length: n }, (_, i) => domestic(`route-${i + 1}`)),
  },
})

test('a meter moves by its drift and inputs on the 1st and stays in its range', () => {
  const rules = council()
  const s = withRoutes(start(rules), 2)
  expect(meterValue(metersMonth(s, rules), rules, 'north', 'councilPower')).toBe(fixed(55.3))
  expect(meterCauses(s, rules, 'north', 'councilPower')).toEqual([
    { cause: 'drift', amount: fixed(0.2) },
    { cause: 'perActiveTradeRoute', amount: fixed(0.1) },
  ])
  const high = withMeter(start(rules), 'north', 'councilPower', fixed(99.9))
  expect(meterValue(metersMonth(high, rules), rules, 'north', 'councilPower')).toBe(fixed(100))
})

test("only the player's meters move", () => {
  const rules = withFaction(council(), 'south', 'mercia', [COUNCIL_METER])
  const s = metersMonth(start(rules), rules)
  expect(meterValue(s, rules, 'south', 'councilPower')).toBe(fixed(55))
  expect(meterValue(s, rules, 'north', 'councilPower')).toBe(fixed(55.2))
})

test('a lean adds its amount each month until it ends', () => {
  const rules = balance()
  const s = start(rules)
  const until = s.day + 60
  let leaning = withMeter(s, 'north', 'balanceOfPower', fixed(50), { perMonth: fixed(0.5), until })
  expect(meterCauses(leaning, rules, 'north', 'balanceOfPower')).toEqual([
    { cause: 'lean', amount: fixed(0.5) },
  ])
  leaning = metersMonth(leaning, rules)
  expect(meterValue(leaning, rules, 'north', 'balanceOfPower')).toBe(fixed(50.5))
  // Past its day it adds nothing and is gone.
  const ended = metersMonth({ ...leaning, day: until }, rules)
  expect(meterValue(ended, rules, 'north', 'balanceOfPower')).toBe(fixed(50.5))
  expect(ended.factions.north!.meters.balanceOfPower!.lean).toBeNull()
  // At its top it stays there.
  const top = withMeter(s, 'north', 'balanceOfPower', fixed(100), { perMonth: fixed(0.5), until })
  expect(meterValue(metersMonth(top, rules), rules, 'north', 'balanceOfPower')).toBe(fixed(100))
})

test("a band's sliding effect is interpolated", () => {
  const rules = balance()
  const at = (value: number) => withMeter(start(rules), 'north', 'balanceOfPower', fixed(value))
  const bonus = (value: number, stat: string) => factionBonus(at(value), rules, 'north', stat)
  expect(bonus(72.5, 'army.attack')).toBe(percent(10))
  expect(bonus(72.5, 'stability.target')).toBe(fixed(-2.5))
  expect(bonus(60, 'army.attack')).toBe(percent(5))
  expect(bonus(60, 'stability.target')).toBe(fixed(5))
  expect(bonus(85, 'army.defense')).toBe(percent(15))
  expect(bonus(85, 'stability.target')).toBe(fixed(-10))
  expect(bonus(27.5, 'stability.target')).toBe(fixed(10))
  expect(bonus(27.5, 'army.attack')).toBe(percent(-2.5))
  expect(bonus(10, 'army.attack')).toBe(0)
  expect(bandOf(rules, 'north', 'balanceOfPower', fixed(72.5))).toEqual({
    from: fixed(60),
    index: 3,
  })
  expect(factionLines(at(72.5), rules, 'north', 'army.attack')).toEqual([
    { meter: 'balanceOfPower', amount: percent(10) },
  ])
})

test('only the player gets band effects', () => {
  const rules = withFaction(balance(), 'south', 'muberk', [BALANCE_METER])
  const s = withMeter(start(rules), 'south', 'balanceOfPower', fixed(90))
  expect(factionBonus(s, rules, 'south', 'army.attack')).toBe(0)
  expect(factionBonus(s, rules, null, 'army.attack')).toBe(0)
  expect(factionLines(s, rules, 'south', 'army.attack')).toEqual([])
})

test('an at-war effect counts only at war', () => {
  const rules = council()
  const s = withMeter(start(rules), 'north', 'councilPower', fixed(75))
  expect(factionBonus(s, rules, 'north', 'trade.income')).toBe(percent(20))
  const war = withWar(s, ['north'], ['south'])
  expect(factionBonus(war, rules, 'north', 'trade.income')).toBe(percent(10))
  // Below 30 the Council's grip costs a fifth of the income.
  const weak = withMeter(start(rules), 'north', 'councilPower', fixed(25))
  expect(factionBonus(weak, rules, 'north', 'trade.income')).toBe(percent(-20))
})

test('a held bonus adds to the bands', () => {
  const rules = balance()
  const s = start(rules)
  const held = {
    ...s,
    factions: {
      ...s.factions,
      north: { ...s.factions.north!, bonuses: { 'army.attack': percent(10) } },
    },
  }
  expect(factionBonus(held, rules, 'north', 'army.attack')).toBe(percent(15))
})

test('the meters move on the 1st as the day turns, before stability closes', () => {
  const rules = council()
  const s = start(rules)
  const eve = { ...onNextFirst(s, rules), day: onNextFirst(s, rules).day - 1 }
  const first = advanceDay(eve, rules)
  expect(meterValue(first, rules, 'north', 'councilPower')).toBe(fixed(55.2))
  expect(meterValue(advanceDay(first, rules), rules, 'north', 'councilPower')).toBe(fixed(55.2))
})

test("stability's close reads the meter just moved", () => {
  const rules = balance()
  const s = start(rules)
  const first = onNextFirst(s, rules)
  const lean = { perMonth: fixed(0.5), until: first.day + 400 }
  const eve = withMeter(
    { ...first, day: first.day - 1 },
    'north',
    'balanceOfPower',
    fixed(39.9),
    lean,
  )
  const closed = advanceDay(eve, rules)
  expect(meterValue(closed, rules, 'north', 'balanceOfPower')).toBe(fixed(40.4))
  // At 40.4 the band from 40 gives +5; at 39.9 the sliding band would have given a little more.
  expect(closed.countries.north!.lastStability!.causes.faction).toBe(fixed(5))
})

/** Muberk's civil war on the test map: the Balance's triggers and its two causes. */
function civilWar(): GameRules {
  const meter: MeterRules = {
    ...BALANCE_METER,
    inputs: [{ kind: 'warLean', decision: 'restore_the_empire', perMonth: fixed(0.5) }],
    triggers: [
      { kind: 'civilWar', above: fixed(85), cause: 'patriarch_rising' },
      { kind: 'civilWar', below: fixed(15), cause: 'emperor_rising' },
    ],
  }
  const cause = (id: string, to: string): GreatRevoltRules => ({
    id,
    to,
    waitMonths: 6,
    defectOneIn: 3,
    reset: { meter: 'balanceOfPower', value: fixed(50) },
  })
  const rules = withFaction(testRules(), 'north', 'muberk', [meter], {}, [
    'patriarchs',
    'loyalists',
  ])
  return {
    ...rules,
    factions: {
      ...rules.factions,
      causes: [cause('patriarch_rising', 'patriarchs'), cause('emperor_rising', 'loyalists')],
    },
  }
}

/** The 1st after `s`, with north's Balance at `value` the day before. */
function firstAt(s: GameState, rules: GameRules, value: number): GameState {
  const first = onNextFirst(s, rules)
  const eve = withMeter({ ...first, day: first.day - 1 }, 'north', 'balanceOfPower', fixed(value))
  return advanceDay(eve, rules)
}

test("Balance above 85 raises the Patriarch's faction, below 15 the Emperor's, once", () => {
  const rules = civilWar()
  const s = start(rules)
  expect(firstAt(s, rules, 85).greatRevolts).toEqual([])
  const patriarch = firstAt(s, rules, 90)
  expect(patriarch.greatRevolts.map((r) => [r.cause, r.provinces])).toEqual([
    ['patriarch_rising', ['e']],
  ])
  // A second 1st at the clamp starts no second revolt while one stands.
  const again = firstAt(patriarch, rules, 100)
  expect(again.greatRevolts).toHaveLength(1)
  expect(firstAt(s, rules, 10).greatRevolts.map((r) => r.cause)).toEqual(['emperor_rising'])
  expect(firstAt(s, rules, 15).greatRevolts).toEqual([])
})

test('after the civil war the Balance is 50, beaten or broken away', () => {
  const rules = civilWar()
  const risen = firstAt(start(rules), rules, 90)
  const beaten = greatRevoltDay(endRevolt(risen, rules, 'e'), rules)
  expect(meterValue(beaten, rules, 'north', 'balanceOfPower')).toBe(fixed(50))
  const late = { ...risen, day: risen.greatRevolts[0]!.since + monthsToDays(rules, 6) }
  const broken = greatRevoltDay(late, rules)
  expect(broken.provinces.e!.owner).toBe('patriarchs')
  expect(meterValue(broken, rules, 'north', 'balanceOfPower')).toBe(fixed(50))
})

test('warLean leans toward the Emperor only at war, only after Restore the Empire', () => {
  const rules = civilWar()
  const s = start(rules)
  const restored = {
    ...s,
    countries: {
      ...s.countries,
      north: { ...s.countries.north!, decisions: { restore_the_empire: s.day } },
    },
  }
  const causes = (g: GameState) => meterCauses(g, rules, 'north', 'balanceOfPower')
  expect(causes(s)).toEqual([])
  expect(causes(restored)).toEqual([])
  expect(causes(withWar(s, ['north'], ['south']))).toEqual([])
  expect(causes(withWar(restored, ['north'], ['south']))).toEqual([
    { cause: 'warLean', amount: fixed(0.5) },
  ])
})
