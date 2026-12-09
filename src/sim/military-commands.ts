import { findPath, mayEnter } from './army-paths'
import type { Refusal } from './commands'
import type { CountryState } from './economy-state'
import { fixed, mul, ratio, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import {
  atMoraleShare,
  freeArmyNumber,
  moraleShare,
  recruitCost,
  recruitProblem,
  armySoldiers,
  trainingDays,
  type Army,
} from './military'

// The player's military as commands: recruit a regiment or cancel its training; move, stop, merge, split
// or disband an army. Checked, then applied at once, even while paused.

export type MilitaryCommand =
  | { type: 'recruit'; province: string; unit: string }
  | { type: 'cancelTraining'; training: string }
  | { type: 'moveArmy'; army: string; to: string }
  | { type: 'stopArmy'; army: string }
  | { type: 'mergeArmies'; army: string }
  | { type: 'splitArmy'; army: string }
  | { type: 'disbandArmy'; army: string }

export const MILITARY_COMMANDS: readonly MilitaryCommand['type'][] = [
  'recruit',
  'cancelTraining',
  'moveArmy',
  'stopArmy',
  'mergeArmies',
  'splitArmy',
  'disbandArmy',
]

export function isMilitaryCommand(command: { type: string }): command is MilitaryCommand {
  return (MILITARY_COMMANDS as readonly string[]).includes(command.type)
}

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/** `country`'s other idle armies in the army's province, by number. */
function mergeable(state: GameState, army: Army): Army[] {
  return Object.values(state.military.armies)
    .filter(
      (a) =>
        a.id !== army.id &&
        a.country === army.country &&
        a.province === army.province &&
        a.path.length === 0,
    )
    .sort((a, b) => a.number - b.number)
}

/** Why `country` can't order `army` so, or null when it can. */
function armyRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  command: Exclude<MilitaryCommand, { type: 'recruit' } | { type: 'cancelTraining' }>,
): Refusal | null {
  const army = state.military.armies[command.army]
  if (army?.country !== country) return refuse('ui.military.refusal.notYourArmy')
  switch (command.type) {
    case 'moveArmy': {
      if (command.to === army.province) return refuse('ui.military.refusal.alreadyThere')
      if (!rules.provinces.some((p) => p.key === command.to)) {
        return refuse('ui.military.refusal.noLandPath')
      }
      if (!mayEnter(state, rules, country, command.to)) {
        return refuse('ui.military.refusal.closed', { province: command.to })
      }
      return findPath(state, rules, army, command.to)
        ? null
        : refuse('ui.military.refusal.noLandPath')
    }
    case 'stopArmy':
      return army.path.length > 0 ? null : refuse('ui.military.refusal.notMoving')
    case 'mergeArmies':
      return mergeable(state, army).length > 0 ? null : refuse('ui.military.refusal.nothingToMerge')
    case 'splitArmy':
      return army.regiments.length > 1 ? null : refuse('ui.military.refusal.tooSmallToSplit')
    case 'disbandArmy':
      return null
  }
}

/** Why `country` can't give `command` now, or null when it can. */
export function militaryCommandRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  command: MilitaryCommand,
): Refusal | null {
  switch (command.type) {
    case 'recruit':
      return recruitProblem(state, rules, country, command.province, command.unit)
    case 'cancelTraining': {
      const training = state.military.training.find((t) => t.id === command.training)
      return training?.country === country ? null : refuse('ui.military.refusal.noTraining')
    }
    default:
      return armyRefusal(state, rules, country, command)
  }
}

/** `country` paying (sign 1) or refunded (sign −1) a regiment of `unit`, on the recruiting lines. */
function payRecruit(
  here: CountryState,
  cost: ReturnType<typeof recruitCost>,
  sign: 1 | -1,
): CountryState {
  const pay = (v: Fixed) => sign * v
  return {
    ...here,
    stock: {
      ...here.stock,
      gold: here.stock.gold - pay(cost.gold),
      equipment: here.stock.equipment - pay(cost.equipment),
    },
    manpowerPool: here.manpowerPool - pay(cost.manpower),
    month: {
      ...here.month,
      gold: { ...here.month.gold, recruiting: here.month.gold.recruiting - pay(cost.gold) },
      equipment: {
        ...here.month.equipment,
        recruiting: here.month.equipment.recruiting - pay(cost.equipment),
      },
      manpower: {
        ...here.month.manpower,
        recruiting: here.month.manpower.recruiting - pay(cost.manpower),
      },
    },
  }
}

/** `state` with `armies` set (an army mapped to null is removed). */
export function withArmies(state: GameState, armies: Record<string, Army | null>): GameState {
  const all: Record<string, Army> = { ...state.military.armies }
  for (const [id, army] of Object.entries(armies)) {
    if (army === null) delete all[id]
    else all[id] = army
  }
  return { ...state, military: { ...state.military, armies: all } }
}

/** `soldiers` back into `country`'s pool, never past its maximum, on the line `manpower.disbanded`. */
export function returnToPool(state: GameState, country: string, soldiers: Fixed): GameState {
  const here = state.countries[country]!
  const returned = Math.min(soldiers, Math.max(0, fixed(here.manpower) - here.manpowerPool))
  if (returned === 0) return state
  const changed: CountryState = {
    ...here,
    manpowerPool: here.manpowerPool + returned,
    month: {
      ...here.month,
      manpower: { ...here.month.manpower, disbanded: here.month.manpower.disbanded + returned },
    },
  }
  return { ...state, countries: { ...state.countries, [country]: changed } }
}

/** `command` applied for `country`; `militaryCommandRefusal` has already passed it. */
export function applyMilitaryCommand(
  state: GameState,
  rules: GameRules,
  country: string,
  command: MilitaryCommand,
): GameState {
  const here = state.countries[country]!
  switch (command.type) {
    case 'recruit': {
      const id = `training-${state.military.nextId}`
      return {
        ...state,
        countries: {
          ...state.countries,
          [country]: payRecruit(here, recruitCost(rules, command.unit), 1),
        },
        military: {
          ...state.military,
          training: [
            ...state.military.training,
            {
              id,
              country,
              province: command.province,
              unit: command.unit,
              daysLeft: trainingDays(state, rules, command.province, command.unit),
            },
          ],
          nextId: state.military.nextId + 1,
        },
      }
    }
    case 'cancelTraining': {
      const training = state.military.training.find((t) => t.id === command.training)!
      return {
        ...state,
        countries: {
          ...state.countries,
          [country]: payRecruit(here, recruitCost(rules, training.unit), -1),
        },
        military: {
          ...state.military,
          training: state.military.training.filter((t) => t.id !== command.training),
        },
      }
    }
    case 'moveArmy': {
      const army = state.military.armies[command.army]!
      const { path } = findPath(state, rules, army, command.to)!
      // Still bound for the same province: the days already spent toward it count.
      const progress = path[0] === army.path[0] ? army.progress : 0
      return withArmies(state, { [army.id]: { ...army, path, progress } })
    }
    case 'stopArmy': {
      // The army finishes the step it has started; one not yet under way stays.
      const army = state.military.armies[command.army]!
      const path = army.progress > 0 ? army.path.slice(0, 1) : []
      return withArmies(state, { [army.id]: { ...army, path } })
    }
    case 'mergeArmies': {
      const army = state.military.armies[command.army]!
      const others = mergeable(state, army)
      const all = [army, ...others]
      // The merged army's morale: the armies' shares weighted by their soldiers.
      let soldiers = 0
      let weighted = 0
      for (const a of all) {
        const count = armySoldiers(a)
        soldiers += count
        weighted += mul(moraleShare(rules, a), count)
      }
      const share = soldiers === 0 ? moraleShare(rules, army) : ratio(weighted, soldiers)
      const merged = atMoraleShare(
        rules,
        { ...army, regiments: all.flatMap((a) => a.regiments) },
        share,
      )
      return withArmies(state, {
        [army.id]: merged,
        ...Object.fromEntries(others.map((a) => [a.id, null])),
      })
    }
    case 'splitArmy': {
      const army = state.military.armies[command.army]!
      const order = new Map(rules.military.units.map((u, i) => [u.id, i]))
      const sorted = [...army.regiments].sort((a, b) => order.get(a.unit)! - order.get(b.unit)!)
      const share = moraleShare(rules, army)
      const kept = atMoraleShare(
        rules,
        { ...army, regiments: sorted.filter((_, i) => i % 2 === 0) },
        share,
      )
      const id = `army-${state.military.nextId}`
      const split = atMoraleShare(
        rules,
        {
          id,
          country,
          number: freeArmyNumber(state, country),
          province: army.province,
          regiments: sorted.filter((_, i) => i % 2 === 1),
          commander: null,
          morale: 0,
          path: [],
          progress: 0,
        },
        share,
      )
      const next = withArmies(state, { [army.id]: kept, [id]: split })
      return { ...next, military: { ...next.military, nextId: next.military.nextId + 1 } }
    }
    case 'disbandArmy': {
      const army = state.military.armies[command.army]!
      return returnToPool(withArmies(state, { [army.id]: null }), country, armySoldiers(army))
    }
  }
}
