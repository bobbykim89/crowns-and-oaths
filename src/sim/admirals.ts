import { daysInYear } from './calendar'
import { rollPick, rollStat } from './commanders'
import { nextFloat } from './dice'
import { ageOf, rollBorn } from './dynasty'
import { ONE, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import type { Commander } from './military'
import { charge, withFleets, type Fleet } from './navy'
import { ownedBy } from './ownership'
import { notify } from './succession'

// Admirals, like commanders: every landed country's three candidates roll on the start date and each
// 1 January; hired ones draw a salary, lead a fleet each, and may die or retire on their birthday.

/**
 * Every landed country's admiral candidates replaced, the player's first, then the rest in rules order:
 * offense, defense, given, family, age, then the day of the year they were born, in that order each, on the
 * commanders' tables.
 */
export function rollAdmirals(state: GameState, rules: GameRules): GameState {
  const { admirals } = rules.navy
  const { statChances } = rules.military.commanders
  const names = rules.advisors.names
  let dice = state.dice
  let nextId = state.navy.nextId
  const order = [
    ...(state.player === null ? [] : [state.player]),
    ...rules.countries.filter((c) => c !== state.player),
  ].filter((c) => state.countries[c] !== undefined && ownedBy(state, rules, c).length > 0)
  const candidates: Record<string, Commander[]> = {}
  for (const country of order) {
    const list: Commander[] = []
    for (let i = 0; i < admirals.candidates; i++) {
      let offense: number,
        defense: number,
        given: string,
        family: string,
        roll: number,
        born: number
      ;[offense, dice] = rollStat(dice, statChances)
      ;[defense, dice] = rollStat(dice, statChances)
      ;[given, dice] = rollPick(dice, names.given)
      ;[family, dice] = rollPick(dice, names.family)
      ;[roll, dice] = nextFloat(dice)
      const age = admirals.ageMin + Math.floor(roll * (admirals.ageMax - admirals.ageMin + 1))
      ;[born, dice] = rollBorn(rules, dice, age, state.day)
      list.push({ id: `admiral-${nextId++}`, given, family, offense, defense, born })
    }
    candidates[country] = list
  }
  return { ...state, dice, navy: { ...state.navy, admiralCandidates: candidates, nextId } }
}

/** A month's salary: salaryPerPoint × (offense + defense). */
export function admiralSalary(rules: GameRules, a: Commander): Fixed {
  return rules.navy.admirals.salaryPerPoint * (a.offense + a.defense)
}

/** Each country pays its admirals a 30th of a month's salary a day, as the line Admirals. */
export function payAdmirals(state: GameState, rules: GameRules): GameState {
  let s = state
  for (const [country, list] of Object.entries(state.navy.admirals)) {
    if (list.length === 0) continue
    const monthly = list.reduce((sum, a) => sum + admiralSalary(rules, a), 0)
    s = charge(s, country, 'gold', 'admirals', roundDiv(monthly, 30))
  }
  return s
}

/** `state` without `country`'s admiral `id`: off the list and off any fleet. */
export function withoutAdmiral(state: GameState, country: string, id: string): GameState {
  const list = state.navy.admirals[country] ?? []
  const fleets: Record<string, Fleet> = {}
  for (const fleet of Object.values(state.navy.fleets)) {
    if (fleet.admiral === id) fleets[fleet.id] = { ...fleet, admiral: null }
  }
  const s = withFleets(state, fleets)
  return {
    ...s,
    navy: {
      ...s.navy,
      admirals: { ...s.navy.admirals, [country]: list.filter((a) => a.id !== id) },
    },
  }
}

/**
 * On an admiral's birthday: a die for death, then from the retirement age a die to retire, on the
 * commanders' chances. One gone leaves its fleet without an admiral, with a notice.
 */
export function admiralsAge(state: GameState, rules: GameRules): GameState {
  const { death, retire } = rules.military.commanders
  const year = daysInYear(rules.calendar)
  let s = state
  for (const country of Object.keys(state.navy.admirals).sort()) {
    for (const a of state.navy.admirals[country]!) {
      if ((s.day - a.born) % year !== 0) continue
      const age = ageOf(rules, a, s.day)
      let dice = s.dice
      let roll: number
      ;[roll, dice] = nextFloat(dice)
      const dieChance = death.base + Math.max(0, age - death.fromAge) * death.perYear
      let how: 'died' | 'retired' | null = roll * 1_000_000 < dieChance ? 'died' : null
      if (how === null && age >= retire.fromAge) {
        ;[roll, dice] = nextFloat(dice)
        if (roll * 1_000_000 < retire.chance) how = 'retired'
      }
      s = { ...s, dice }
      if (how === null) continue
      s = withoutAdmiral(s, country, a.id)
      if (country === s.player) s = notify(s, { notice: 'admiralGone', country, admiral: a, how })
    }
  }
  return s
}

/** The fleet's admiral's bonus: 1 + bonusPerPoint × offense (attack) or × defense (defense); ONE with none. */
export function admiralFactor(
  state: GameState,
  rules: GameRules,
  fleet: Fleet,
  stat: 'attack' | 'defense',
): Fixed {
  if (fleet.admiral === null) return ONE
  const a = (state.navy.admirals[fleet.country] ?? []).find((x) => x.id === fleet.admiral)
  if (!a) return ONE
  return ONE + rules.navy.admirals.bonusPerPoint * (stat === 'attack' ? a.offense : a.defense)
}
