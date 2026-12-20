import { expect, test } from 'vitest'
import { nearestOwnProvince } from './army-paths'
import { applyCommand, type Command } from './commands'
import { fixed } from './fixed'
import { newGame, type GameState } from './game'
import { landingOf, landingPenalty } from './landings'
import { militaryDay } from './military-day'
import { PIRATES } from './navy'
import { navyDay } from './navy-day'
import { addPirateFleet } from './pirates'
import {
  addArmy,
  addBattle,
  addCommander,
  addFleet,
  onlyArmies,
  withSeaLane,
  withWar,
} from './test-rules'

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
const peace = (s: GameState): GameState => ({ ...s, war: { ...s.war, wars: [] } })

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
  expect(ashore.navy.merchant.north).toEqual({ caravel: 1, carrack: 0, galleon: 0 })
  expect(ashore.navy.returning).toEqual([
    { country: 'north', caravel: 3, carrack: 0, galleon: 0, day: s0.day + 41 },
  ])
  expect(days(ashore, 20).navy.merchant.north).toEqual({ caravel: 1, carrack: 0, galleon: 0 })
  const home = days(ashore, 21)
  expect(home.navy.merchant.north).toEqual({ caravel: 4, carrack: 0, galleon: 0 })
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

test('levies at sea when peace comes stay aboard, then go home once ashore', () => {
  const s0 = landed(start())
  const atPeace = peace(days(s0, 10))
  const aboard = days(atPeace, 1)
  expect(landingOf(aboard, 'army-1')).not.toBeNull()
  expect(army(aboard)!.regiments).toHaveLength(3)
  expect(army(days(atPeace, 11))).toBeUndefined()
})

test('a landing whose target closed lands in the nearest own province', () => {
  // Spears, a standing unit: levies would go home on landing, the war being over.
  const s0 = landed(start(['spear', 'spear', 'spear']))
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
  expect(days(s, 10).navy.merchant.north).toEqual({ caravel: 4, carrack: 0, galleon: 0 })
})

test('an army that lands where a hostile army stands attacks it that day', () => {
  const s0 = addArmy(landed(start()), rules, 'army-9', 'south', 'c', ['levy'])
  const s = days(s0, 21)
  const battle = Object.values(s.military.battles).find((b) => b.province === 'c')
  expect(battle?.attacker.armies).toContain('army-1')
})

// Interception.

const soldiers = (s: GameState) => army(s)!.regiments.map((r) => r.soldiers)
const transports = (s: GameState) => landingOf(s, 'army-1')?.transports
/** `state` with every pirate fleet gone. */
function noPirates(state: GameState): GameState {
  const fleets = Object.fromEntries(
    Object.entries(state.navy.fleets).filter(([, f]) => f.country !== PIRATES),
  )
  return { ...state, navy: { ...state.navy, fleets, pirates: {} } }
}

test('each hostile ship in the zone sinks a transport a day, each taking 1,000 soldiers', () => {
  // The army enters north_deep on day 7; the pirates there strike the next day.
  const s0 = addPirateFleet(landed(start()), rules, 'north_deep', 2)
  expect(transports(days(s0, 7))).toEqual({ caravel: 3, carrack: 0, galleon: 0 })
  const s = days(s0, 8)
  expect(transports(s)).toEqual({ caravel: 1, carrack: 0, galleon: 0 })
  expect(soldiers(s).reduce((a, b) => a + b, 0)).toBe(fixed(1000))
})

test('soldiers lost at sea are spread over the regiments by headcount', () => {
  const s1 = start()
  const s2 = {
    ...s1,
    military: {
      ...s1.military,
      armies: {
        'army-1': {
          ...army(s1)!,
          regiments: army(s1)!.regiments.map((r, i) =>
            i === 2 ? { ...r, soldiers: fixed(500) } : r,
          ),
        },
      },
    },
  }
  const s = days(addPirateFleet(landed(s2), rules, 'north_deep', 1), 8)
  expect(soldiers(s)).toEqual([fixed(600), fixed(600), fixed(300)])
})

test('caravels sink before carracks, a carrack taking 2,000 soldiers', () => {
  const s1 = start()
  const s2 = {
    ...s1,
    navy: { ...s1.navy, merchant: { north: { caravel: 1, carrack: 1, galleon: 0 } } },
  }
  const s0 = addPirateFleet(landed(s2), rules, 'north_deep', 1)
  const s = days(s0, 8)
  expect(transports(s)).toEqual({ caravel: 0, carrack: 1, galleon: 0 })
  expect(soldiers(s).reduce((a, b) => a + b, 0)).toBe(fixed(2000))
  expect(army(days(s, 1))).toBeUndefined()
})

test('sunk transports go caravels first and galleons last; galleons afloat sail home', () => {
  const s1 = start()
  const merchant = { north: { caravel: 0, carrack: 1, galleon: 1 } }
  const s2 = { ...s1, navy: { ...s1.navy, merchant } }
  const s8 = noPirates(days(addPirateFleet(landed(s2), rules, 'north_deep', 1), 8))
  expect(transports(s8)).toEqual({ caravel: 0, carrack: 0, galleon: 1 })
  expect(days(s8, 34).navy.merchant.north).toEqual({ caravel: 0, carrack: 0, galleon: 1 })
})

test('an enemy fleet at war intercepts too', () => {
  const s0 = addFleet(landed(start()), rules, 'fleet-9', 'south', 'north_deep', ['caravel'], 'c')
  expect(transports(days(s0, 8))).toEqual({ caravel: 2, carrack: 0, galleon: 0 })
})

test('an escort in the zone makes the transports wait for its battle', () => {
  let s = days(landed(start()), 7)
  s = addPirateFleet(s, rules, 'north_deep', 2)
  s = addFleet(s, rules, 'fleet-5', 'north', 'north_deep', Array(5).fill('caravel'))
  s = day(s)
  expect(transports(s)).toEqual({ caravel: 3, carrack: 0, galleon: 0 })
  expect(landingOf(s, 'army-1')).toMatchObject({ at: 1, days: 0 })
  for (let i = 0; i < 30 && Object.values(s.navy.battles).length > 0; i++) {
    s = day(s)
    expect(landingOf(s, 'army-1')).toMatchObject({ at: 1, days: 0 })
  }
  expect(Object.values(s.navy.fleets).filter((f) => f.country === PIRATES)).toEqual([])
  expect(transports(s)).toEqual({ caravel: 3, carrack: 0, galleon: 0 })
  expect(army(days(s, 7))!.province).toBe('south_sea')
})

test('an army whose transports are all sunk is lost with its commander', () => {
  let s0 = addCommander(start(), 'north', 'commander-1', 2, 2)
  s0 = {
    ...s0,
    military: {
      ...s0.military,
      armies: { 'army-1': { ...army(s0)!, commander: 'commander-1' } },
    },
  }
  const s = days(addPirateFleet(landed(s0), rules, 'north_deep', 3), 8)
  expect(army(s)).toBeUndefined()
  expect(s.military.landings).toEqual({})
  expect(s.military.commanders.north ?? []).toEqual([])
  expect(notices(s)).toContainEqual(
    expect.objectContaining({ notice: 'lostAtSea', number: 1, zone: 'north_deep' }),
  )
  expect(notices(s)).toContainEqual(
    expect.objectContaining({ notice: 'commanderGone', how: 'killed' }),
  )
})

test('only the transports afloat come home', () => {
  const s8 = noPirates(days(addPirateFleet(landed(start()), rules, 'north_deep', 1), 8))
  expect(transports(s8)).toEqual({ caravel: 2, carrack: 0, galleon: 0 })
  expect(days(s8, 34).navy.merchant.north).toEqual({ caravel: 3, carrack: 0, galleon: 0 })
})

test('the player hears how many transports sank and the soldiers lost', () => {
  const s = days(addPirateFleet(landed(start()), rules, 'north_deep', 2), 8)
  expect(notices(s)).toContainEqual(
    expect.objectContaining({
      notice: 'transportsSunk',
      zone: 'north_deep',
      ships: 2,
      soldiers: fixed(2000),
    }),
  )
})

test('a retreating hostile fleet sinks nothing', () => {
  let s = addPirateFleet(landed(start()), rules, 'north_deep', 2)
  const pirates = Object.values(s.navy.fleets).find((f) => f.country === PIRATES)!
  s = {
    ...s,
    navy: {
      ...s.navy,
      fleets: { ...s.navy.fleets, [pirates.id]: { ...pirates, retreating: true } },
    },
  }
  expect(transports(days(s, 8))).toEqual({ caravel: 3, carrack: 0, galleon: 0 })
})

// The landing penalty.

const battleIn = (s: GameState, province: string) =>
  Object.values(s.military.battles).find((b) => b.province === province)

test('a battle started on the landing day carries the landing penalty', () => {
  const s = days(addArmy(landed(start()), rules, 'army-9', 'south', 'c', ['levy']), 21)
  expect(battleIn(s, 'c')?.landing).toEqual({ 'army-1': -500_000 })
})

test('an army landing into a battle joins it with the penalty', () => {
  // East, north's ally in the war, is fighting south's army in c when Army 1 lands there.
  let s = withWar(days(landed(start()), 20), ['north', 'east'], ['south'])
  s = addArmy(s, rules, 'army-8', 'east', 'c', Array(6).fill('levy'))
  s = addArmy(s, rules, 'army-9', 'south', 'c', Array(6).fill('levy'))
  s = addBattle(s, ['army-8'], ['army-9'], { day: 1 })
  s = day(s)
  const battle = battleIn(s, 'c')!
  expect(battle.joining).toContainEqual({ army: 'army-1', side: 'attacker' })
  expect(battle.landing).toEqual({ 'army-1': -500_000 })
})

test('a battle started the day after the landing has no penalty', () => {
  let s = days(landed(start()), 21)
  s = day(addArmy(s, rules, 'army-9', 'south', 'c', ['levy']))
  expect(battleIn(s, 'c')).toBeDefined()
  expect(battleIn(s, 'c')!.landing?.['army-1']).toBeUndefined()
})

test('landing support at 75 dominance cuts the penalty to -20%', () => {
  let s = addFleet(start(), rules, 'fleet-5', 'north', 'south_sea', ['caravel'])
  s = apply(s, { type: 'startSupport', fleet: 'fleet-5', zone: 'south_sea' })
  const at = (points: number, country = 'north'): GameState => ({
    ...s,
    navy: { ...s.navy, dominance: { [country]: { south_sea: fixed(points) } } },
  })
  expect(landingPenalty(at(75), rules, 'north', 'c')).toBe(-200_000)
  expect(landingPenalty(at(74), rules, 'north', 'c')).toBe(-500_000)
  // Landing support counts its own country's dominance: south's 100 there doesn't help north.
  expect(landingPenalty(at(100, 'south'), rules, 'north', 'c')).toBe(-500_000)
  // No fleet on support there: dominance alone doesn't do it.
  const unsupported = {
    ...start(),
    navy: { ...start().navy, dominance: { north: { south_sea: fixed(100) } } },
  }
  expect(landingPenalty(unsupported, rules, 'north', 'c')).toBe(-500_000)
})

test('soldiers lost with their transports count as lost outside battle', () => {
  const s = days(addPirateFleet(landed(start()), rules, 'north_deep', 2), 8)
  expect(s.records.north!.soldiers.lostOutside).toBe(fixed(2000))
  expect(s.records.north!.soldiers.lostInBattle).toBe(0)
})
