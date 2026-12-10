import { expect, test } from 'vitest'
import { nearestOwnProvince } from './army-paths'
import { applyCommand, type Command } from './commands'
import { fixed } from './fixed'
import { newGame, type GameState } from './game'
import { landingOf } from './landings'
import { militaryDay } from './military-day'
import { navyDay } from './navy-day'
import { addArmy, onlyArmies, withSeaLane, withWar } from './test-rules'

// North's Army 1 (3 levies) in e, at war with south; the voyage to c sails north_sea, north_deep, south_sea.
const rules = withSeaLane()

function start(units: string[] = ['levy', 'levy', 'levy']): GameState {
  let s = withWar(newGame(rules, 1, 'north'), ['north'], ['south'])
  s = onlyArmies(s, [])
  return addArmy(s, rules, 'army-1', 'north', 'e', units)
}

function apply(state: GameState, command: Command): GameState {
  const result = applyCommand(state, rules, 'north', command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

const landed = (s: GameState) => apply(s, { type: 'landArmy', army: 'army-1', to: 'c' })

function day(state: GameState): GameState {
  return { ...navyDay(militaryDay(state, rules), rules), day: state.day + 1 }
}
function days(state: GameState, n: number): GameState {
  let s = state
  for (let i = 0; i < n; i++) s = day(s)
  return s
}
const army = (s: GameState) => s.military.armies['army-1']
const notices = (s: GameState) =>
  s.countries.north!.pending.filter((p) => p.kind === 'notice') as unknown as Record<
    string,
    unknown
  >[]
const peace = (s: GameState): GameState => ({ ...s, war: { ...s.war, current: null } })

test('the transports spend 7 days in each zone and land the army after the last', () => {
  const s0 = landed(start())
  expect(army(days(s0, 6))!.province).toBe('north_sea')
  expect(army(days(s0, 7))!.province).toBe('north_deep')
  expect(army(days(s0, 14))!.province).toBe('south_sea')
  const s = days(s0, 21)
  expect(army(s)).toMatchObject({ province: 'c', path: [] })
  expect(army(s)!.landed?.day).toBe(s0.day + 20)
  expect(landingOf(s, 'army-1')).toBeNull()
})

test('a landing notice tells the player where the army landed', () => {
  expect(notices(days(landed(start()), 21))).toContainEqual(
    expect.objectContaining({ notice: 'landed', army: 'army-1', number: 1, province: 'c' }),
  )
})

test('the transports come home 21 days after landing', () => {
  const s0 = landed(start())
  const ashore = days(s0, 21)
  expect(ashore.navy.merchant.north).toEqual({ caravel: 1, carrack: 0 })
  expect(ashore.navy.returning).toEqual([
    { country: 'north', caravel: 3, carrack: 0, day: s0.day + 41 },
  ])
  expect(days(ashore, 20).navy.merchant.north).toEqual({ caravel: 1, carrack: 0 })
  const home = days(ashore, 21)
  expect(home.navy.merchant.north).toEqual({ caravel: 4, carrack: 0 })
  expect(home.navy.returning).toEqual([])
})

test('an army at sea takes no attrition and pays upkeep', () => {
  // A sea zone supplies nothing: on land with no supply, three regiments would waste away.
  const s0 = landed(start())
  const s = days(s0, 5)
  expect(army(s)!.regiments.map((r) => r.soldiers)).toEqual([fixed(1000), fixed(1000), fixed(1000)])
  const ashore = days(start(), 5)
  expect(s.countries.north!.month.gold.armies).toBe(ashore.countries.north!.month.gold.armies)
  expect(s.countries.north!.month.gold.armies).toBeLessThan(0)
})

test('an army at sea is not sent home by a peace and does not march', () => {
  const s = day(peace(landed(start())))
  expect(army(s)!.province).toBe('north_sea')
  expect(landingOf(s, 'army-1')).toMatchObject({ at: 0, days: 1 })
})

test('a landing whose target closed lands in the nearest own province', () => {
  const s0 = landed(start())
  const s = days(peace(days(s0, 10)), 11)
  expect(landingOf(s, 'army-1')).toBeNull()
  expect(army(s)!.province).toBe(nearestOwnProvince(s, rules, 'north', 'c'))
})

test('an army emptied at sea ends its landing and its transports come home', () => {
  const s0 = landed(start(['sellsword', 'sellsword']))
  const hired = {
    ...s0,
    military: {
      ...s0.military,
      armies: {
        ...s0.military.armies,
        'army-1': {
          ...army(s0)!,
          regiments: army(s0)!.regiments.map((r) => ({
            ...r,
            mercenary: { ends: s0.day + 5, totalDays: 100 },
          })),
        },
      },
    },
  }
  const s = days(hired, 6)
  expect(army(s)).toBeUndefined()
  expect(s.military.landings).toEqual({})
  expect(days(s, 10).navy.merchant.north).toEqual({ caravel: 4, carrack: 0 })
})

test('an army that lands where a hostile army stands attacks it that day', () => {
  const s0 = addArmy(landed(start()), rules, 'army-9', 'south', 'c', ['levy'])
  const s = days(s0, 21)
  const battle = Object.values(s.military.battles).find((b) => b.province === 'c')
  expect(battle?.attacker.armies).toContain('army-1')
})
