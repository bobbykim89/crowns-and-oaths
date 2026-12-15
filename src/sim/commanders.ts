import { daysInYear } from './calendar'
import type { CountryState } from './economy-state'
import { nextFloat, type DiceState } from './dice'
import { ageOf, rollBorn } from './dynasty'
import { roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import type { Army, Commander } from './military'
import { ownedBy } from './ownership'
import { notify } from './succession'

// Commanders, like advisors: every landed country's three candidates roll on the start date and each 1 January;
// hired ones draw a salary, lead an army each, and may die or retire on their birthday.

/** A stat from the chances table: stat = index + 1. */
export function rollStat(dice: DiceState, chances: readonly number[]): [number, DiceState] {
  const [roll, next] = nextFloat(dice)
  const target = roll * 100
  let running = 0
  for (let i = 0; i < chances.length; i++) {
    running += chances[i]!
    if (target < running) return [i + 1, next]
  }
  return [chances.length, next]
}

export function rollPick(dice: DiceState, list: readonly string[]): [string, DiceState] {
  const [roll, next] = nextFloat(dice)
  return [list[Math.floor(roll * list.length)]!, next]
}

/**
 * Every landed country's candidates replaced, the player's first (so its candidates on a seed don't depend on
 * the others), then the rest in rules order: offense, defense, given, family, age, then the day of the year
 * they were born, in that order each.
 */
export function rollCommanders(state: GameState, rules: GameRules): GameState {
  const { commanders } = rules.military
  const names = rules.advisors.names
  let dice = state.dice
  let nextId = state.military.nextId
  const order = [
    ...(state.player === null ? [] : [state.player]),
    ...rules.countries.filter((c) => c !== state.player),
  ].filter((c) => state.countries[c] !== undefined && ownedBy(state, rules, c).length > 0)
  const candidates: Record<string, Commander[]> = {}
  for (const country of order) {
    const list: Commander[] = []
    for (let i = 0; i < commanders.candidates; i++) {
      let offense: number,
        defense: number,
        given: string,
        family: string,
        roll: number,
        born: number
      ;[offense, dice] = rollStat(dice, commanders.statChances)
      ;[defense, dice] = rollStat(dice, commanders.statChances)
      ;[given, dice] = rollPick(dice, names.given)
      ;[family, dice] = rollPick(dice, names.family)
      ;[roll, dice] = nextFloat(dice)
      const age = commanders.ageMin + Math.floor(roll * (commanders.ageMax - commanders.ageMin + 1))
      ;[born, dice] = rollBorn(rules, dice, age, state.day)
      list.push({ id: `commander-${nextId++}`, given, family, offense, defense, born })
    }
    candidates[country] = list
  }
  return { ...state, dice, military: { ...state.military, candidates, nextId } }
}

/** A month's salary: salaryPerPoint × (offense + defense). */
export function commanderSalary(rules: GameRules, c: Commander): Fixed {
  return rules.military.commanders.salaryPerPoint * (c.offense + c.defense)
}

/** Each country pays its commanders a 30th of a month's salary a day, as the line Commanders. */
export function payCommanders(state: GameState, rules: GameRules): GameState {
  let countries: Record<string, CountryState> | null = null
  for (const [country, list] of Object.entries(state.military.commanders)) {
    if (list.length === 0) continue
    const here = (countries ?? state.countries)[country]
    if (!here) continue
    const monthly = list.reduce((sum, c) => sum + commanderSalary(rules, c), 0)
    const paid = roundDiv(monthly, 30)
    countries ??= { ...state.countries }
    countries[country] = {
      ...here,
      stock: { ...here.stock, gold: here.stock.gold - paid },
      month: {
        ...here.month,
        gold: { ...here.month.gold, commanders: here.month.gold.commanders - paid },
      },
    }
  }
  return countries ? { ...state, countries } : state
}

/** `state` without `country`'s commander `id`: off the list and off any army. */
export function withoutCommander(state: GameState, country: string, id: string): GameState {
  const list = state.military.commanders[country] ?? []
  const armies: Record<string, Army> = {}
  for (const [key, army] of Object.entries(state.military.armies)) {
    armies[key] = army.commander === id ? { ...army, commander: null } : army
  }
  return {
    ...state,
    military: {
      ...state.military,
      armies,
      commanders: { ...state.military.commanders, [country]: list.filter((c) => c.id !== id) },
    },
  }
}

/**
 * On a commander's birthday: a die for death (base + perYear for each year past fromAge), then, from the
 * retirement age, a die to retire. One gone leaves its army without a commander, with a notice.
 */
export function commandersAge(state: GameState, rules: GameRules): GameState {
  const { death, retire } = rules.military.commanders
  const year = daysInYear(rules.calendar)
  let s = state
  for (const country of Object.keys(state.military.commanders).sort()) {
    for (const c of state.military.commanders[country]!) {
      if ((s.day - c.born) % year !== 0) continue
      const age = ageOf(rules, c, s.day)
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
      s = withoutCommander(s, country, c.id)
      if (country === s.player)
        s = notify(s, { notice: 'commanderGone', country, commander: c, how })
    }
  }
  return s
}
