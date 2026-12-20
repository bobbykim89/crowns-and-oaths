import { findPath, mayEnter } from './army-paths'
import { hostile } from './battles'
import { withoutCommander } from './commanders'
import type { Refusal } from './commands'
import type { CountryState } from './economy-state'
import { outsideEconomy } from './economy-state'
import { fixed, mul, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { applyLanding, landingOf, landingProblem } from './landings'
import {
  armySoldiers,
  atMoraleShare,
  freeArmyNumber,
  inBattle,
  mercenaryFor,
  moraleShare,
  placeRegiment,
  unitOf,
  recruitCost,
  recruitProblem,
  trainingDays,
  unitGateProblem,
  type Army,
} from './military'
import { capitalOf } from './ownership'
import { addSlaves } from './slaves'
import { moveMeter } from './meters'

// The player's military as commands: recruit a regiment or cancel its training; move, stop, merge, split
// or disband an army. Checked, then applied at once, even while paused.

export type MilitaryCommand =
  | { type: 'recruit'; province: string; unit: string }
  | { type: 'cancelTraining'; training: string }
  | { type: 'moveArmy'; army: string; to: string }
  /** Carried by transports from the merchant fleet to a shore across the sea. */
  | { type: 'landArmy'; army: string; to: string }
  | { type: 'stopArmy'; army: string }
  | { type: 'mergeArmies'; army: string }
  /** Halves the army by unit; with `regiments`, those split off and the rest stay. */
  | { type: 'splitArmy'; army: string; regiments?: readonly string[] }
  | { type: 'disbandArmy'; army: string }
  /** One regiment sent home (the AI's way out of debt); its army goes with its last regiment. */
  | { type: 'disbandRegiment'; regiment: string }
  | { type: 'hireCommander'; candidate: string }
  /** Puts a commander on an army; an army that has one swaps them. */
  | { type: 'assignCommander'; commander: string; army: string }
  | { type: 'unassignCommander'; commander: string }
  | { type: 'dismissCommander'; commander: string }
  /** A mercenary regiment in the capital, for gold alone. */
  | { type: 'hireMercenary'; unit: string }
  | { type: 'extendContract'; regiment: string }

export const MILITARY_COMMANDS: readonly MilitaryCommand['type'][] = [
  'recruit',
  'cancelTraining',
  'moveArmy',
  'landArmy',
  'stopArmy',
  'mergeArmies',
  'splitArmy',
  'disbandArmy',
  'disbandRegiment',
  'hireCommander',
  'assignCommander',
  'unassignCommander',
  'dismissCommander',
  'hireMercenary',
  'extendContract',
]

export function isMilitaryCommand(command: { type: string }): command is MilitaryCommand {
  return (MILITARY_COMMANDS as readonly string[]).includes(command.type)
}

const refuse = (reason: string, params: Record<string, string> = {}): Refusal => ({
  reason,
  params,
})

/** `country`'s other idle armies in the army's province (not retreating or in battle), by number. */
function mergeable(state: GameState, army: Army): Army[] {
  return Object.values(state.military.armies)
    .filter(
      (a) =>
        a.id !== army.id &&
        a.country === army.country &&
        a.province === army.province &&
        a.path.length === 0 &&
        !a.retreating &&
        !inBattle(state, a.id),
    )
    .sort((a, b) => a.number - b.number)
}

type ArmyCommand = Extract<
  MilitaryCommand,
  { type: 'moveArmy' | 'landArmy' | 'stopArmy' | 'mergeArmies' | 'splitArmy' | 'disbandArmy' }
>

/** What a mercenary regiment of `unit` costs to hire or extend: its gold × the mercenary multiplier. */
export function mercenaryCost(rules: GameRules, unit: string): Fixed {
  return mul(unitOf(rules, unit).gold, rules.military.mercenaries.costMultiplier)
}

/** `country`'s mercenary regiment `id` and its army, or null. */
function findMercenary(state: GameState, country: string, id: string) {
  for (const army of Object.values(state.military.armies)) {
    if (army.country !== country) continue
    const regiment = army.regiments.find((r) => r.id === id)
    if (regiment?.mercenary) return { army, regiment, contract: regiment.mercenary }
  }
  return null
}

/** Why `country` can't hire `unit` as a mercenary now, or null when it can. */
export function mercenaryProblem(
  state: GameState,
  rules: GameRules,
  country: string,
  unit: string,
): Refusal | null {
  const treasury = state.countries[country]
  const capital = capitalOf(state, country)
  if (!treasury || capital === null) return refuse('ui.military.refusal.notOwned')
  const roster = rules.military.rosters[rules.military.countryRoster[country] ?? ''] ?? []
  const type = rules.military.units.find((u) => u.id === unit)
  if (!type || !roster.includes(unit)) return refuse('ui.military.refusal.notInRoster')
  if (!mercenaryFor(country, type)) return refuse('ui.military.refusal.notMercenary')
  const gated = unitGateProblem(state, rules, country, unit)
  if (gated) return gated
  if (state.provinces[capital]!.revolt) return refuse('ui.military.refusal.inRevolt')
  if (outsideEconomy(state.provinces[capital]!)) return refuse('ui.military.refusal.occupied')
  if (treasury.stock.gold < mercenaryCost(rules, unit)) return refuse('ui.military.refusal.gold')
  return null
}

type CommanderCommand = Extract<
  MilitaryCommand,
  { type: 'hireCommander' | 'assignCommander' | 'unassignCommander' | 'dismissCommander' }
>

/** Why `country` can't give a commander command now, or null when it can. */
function commanderRefusal(
  state: GameState,
  country: string,
  command: CommanderCommand,
): Refusal | null {
  if (command.type === 'hireCommander') {
    return (state.military.candidates[country] ?? []).some((c) => c.id === command.candidate)
      ? null
      : refuse('ui.military.refusal.noCandidate')
  }
  const hired = (state.military.commanders[country] ?? []).some((c) => c.id === command.commander)
  if (!hired) return refuse('ui.military.refusal.noCommander')
  const leading = Object.values(state.military.armies).find(
    (a) => a.commander === command.commander,
  )
  if (command.type === 'assignCommander') {
    const army = state.military.armies[command.army]
    if (army?.country !== country) return refuse('ui.military.refusal.notYourArmy')
    if (inBattle(state, army.id) || (leading && inBattle(state, leading.id))) {
      return refuse('ui.military.refusal.inBattle')
    }
    return null
  }
  if (leading && inBattle(state, leading.id)) return refuse('ui.military.refusal.inBattle')
  if (command.type === 'unassignCommander') {
    const assigned = Object.values(state.military.armies).some(
      (a) => a.commander === command.commander,
    )
    return assigned ? null : refuse('ui.military.refusal.notAssigned')
  }
  return null
}

/**
 * Why `country` can't order `army` so, or null when it can: never in battle or on a retreat; below the
 * morale to attack, never into a province with a hostile army on the way.
 */
function armyRefusal(
  state: GameState,
  rules: GameRules,
  country: string,
  command: ArmyCommand,
): Refusal | null {
  const army = state.military.armies[command.army]
  if (army?.country !== country) return refuse('ui.military.refusal.notYourArmy')
  if (inBattle(state, army.id)) return refuse('ui.military.refusal.inBattle')
  if (army.retreating) return refuse('ui.military.refusal.retreating')
  if (landingOf(state, army.id)) return refuse('ui.military.refusal.atSea')
  switch (command.type) {
    case 'landArmy':
      return landingProblem(state, rules, country, army, command.to)
    case 'moveArmy': {
      if (command.to === army.province) return refuse('ui.military.refusal.alreadyThere')
      if (!rules.provinces.some((p) => p.key === command.to)) {
        return refuse('ui.military.refusal.noLandPath')
      }
      if (!mayEnter(state, rules, country, command.to)) {
        return refuse('ui.military.refusal.closed', { province: command.to })
      }
      const found = findPath(state, rules, army, command.to)
      if (!found) return refuse('ui.military.refusal.noLandPath')
      const weak = moraleShare(rules, army) < rules.military.battle.attackMorale
      const enemyOnPath = Object.values(state.military.armies).some(
        (a) =>
          !a.retreating && hostile(state, a.country, country) && found.path.includes(a.province),
      )
      return weak && enemyOnPath ? refuse('ui.military.refusal.moraleTooLow') : null
    }
    case 'stopArmy':
      return army.path.length > 0 ? null : refuse('ui.military.refusal.notMoving')
    case 'mergeArmies':
      return mergeable(state, army).length > 0 ? null : refuse('ui.military.refusal.nothingToMerge')
    case 'splitArmy': {
      if (army.regiments.length <= 1) return refuse('ui.military.refusal.tooSmallToSplit')
      const listed = command.regiments
      if (listed === undefined) return null
      if (listed.length === 0) return refuse('ui.military.refusal.splitNone')
      const ids = new Set(army.regiments.map((r) => r.id))
      if (!listed.every((id) => ids.has(id))) return refuse('ui.military.refusal.notInArmy')
      return new Set(listed).size >= ids.size ? refuse('ui.military.refusal.splitAll') : null
    }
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
    case 'disbandRegiment': {
      const army = armyOfRegiment(state, command.regiment)
      if (army?.country !== country) return refuse('ui.military.refusal.notYourArmy')
      return armyRefusal(state, rules, country, { type: 'disbandArmy', army: army.id })
    }
    case 'recruit':
      return recruitProblem(state, rules, country, command.province, command.unit)
    case 'cancelTraining': {
      const training = state.military.training.find((t) => t.id === command.training)
      return training?.country === country ? null : refuse('ui.military.refusal.noTraining')
    }
    case 'hireCommander':
    case 'assignCommander':
    case 'unassignCommander':
    case 'dismissCommander':
      return commanderRefusal(state, country, command)
    case 'hireMercenary':
      return mercenaryProblem(state, rules, country, command.unit)
    case 'extendContract': {
      const found = findMercenary(state, country, command.regiment)
      if (!found) return refuse('ui.military.refusal.notMercenaryRegiment')
      const terms = unitOf(rules, found.regiment.unit).mercenary!
      if (found.contract.totalDays + terms.days > terms.maxDays) {
        return refuse('ui.military.refusal.contractMax')
      }
      if (state.countries[country]!.stock.gold < mercenaryCost(rules, found.regiment.unit)) {
        return refuse('ui.military.refusal.gold')
      }
      return null
    }
    default:
      return armyRefusal(state, rules, country, command)
  }
}

/** `country` paying `gold` for a mercenary contract, on the line Mercenaries. */
function payGold(state: GameState, country: string, gold: Fixed): GameState {
  const here = state.countries[country]!
  const paid: CountryState = {
    ...here,
    stock: { ...here.stock, gold: here.stock.gold - gold },
    month: {
      ...here.month,
      gold: { ...here.month.gold, mercenaries: here.month.gold.mercenaries - gold },
    },
  }
  return { ...state, countries: { ...state.countries, [country]: paid } }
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

/** A cancelled recruit's refund: gold and equipment in full, manpower only up to the pool's maximum. */
function refundCost(
  here: CountryState,
  cost: ReturnType<typeof recruitCost>,
): ReturnType<typeof recruitCost> {
  const room = Math.max(0, fixed(here.manpower) - here.manpowerPool)
  return { ...cost, manpower: Math.min(cost.manpower, room) }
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

/** The army holding regiment `id`, or null. */
function armyOfRegiment(state: GameState, id: string): Army | null {
  for (const army of Object.values(state.military.armies)) {
    if (army.regiments.some((r) => r.id === id)) return army
  }
  return null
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
      const cost = recruitCost(rules, country, command.unit)
      // Raising it moves a meter at once: Slave Infantry costs its region's legitimacy.
      const moves = unitOf(rules, command.unit).onRecruit
      const region = rules.provinces.find((p) => p.key === command.province)?.region ?? null
      const moved = moves
        ? moveMeter(state, rules, country, moves.meter, moves.amount, region)
        : state
      const s = addSlaves(moved, command.province, -cost.slaves)
      // A base unit is raised for a war: its country is on the list sent home at peace, even when the war ends
      // before the next day's step would list it.
      const called =
        unitOf(rules, command.unit).class === 'base' && !s.military.mobilized.includes(country)
      return {
        ...s,
        countries: {
          ...s.countries,
          [country]: payRecruit(here, cost, 1),
        },
        military: {
          ...s.military,
          mobilized: called ? [...s.military.mobilized, country] : s.military.mobilized,
          training: [
            ...s.military.training,
            {
              id,
              country,
              province: command.province,
              unit: command.unit,
              daysLeft: trainingDays(state, rules, command.province, command.unit),
            },
          ],
          nextId: s.military.nextId + 1,
        },
      }
    }
    case 'cancelTraining': {
      const training = state.military.training.find((t) => t.id === command.training)!
      // Its slaves go back to its province only while the country still holds it.
      const slaves = recruitCost(rules, country, training.unit).slaves
      const held = state.provinces[training.province]?.owner === country
      const s = held ? addSlaves(state, training.province, slaves) : state
      return {
        ...s,
        countries: {
          ...s.countries,
          [country]: payRecruit(
            here,
            refundCost(here, recruitCost(rules, country, training.unit)),
            -1,
          ),
        },
        military: {
          ...s.military,
          training: s.military.training.filter((t) => t.id !== command.training),
        },
      }
    }
    case 'landArmy':
      return applyLanding(state, rules, state.military.armies[command.army]!, command.to)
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
      // The merged army's morale: the armies' shares weighted by their soldiers. Soldiers are in millionths,
      // so share × soldiers passes 2^53 past about 5,000 soldiers: the sum is kept in BigInt.
      let soldiers = 0n
      let weighted = 0n
      for (const a of all) {
        const count = BigInt(armySoldiers(a))
        soldiers += count
        weighted += BigInt(moraleShare(rules, a)) * count
      }
      const share =
        soldiers === 0n
          ? moraleShare(rules, army)
          : Number((2n * weighted + soldiers) / (2n * soldiers))
      const merged = atMoraleShare(
        rules,
        // Merging stops the army: idle regiments don't join a march partway through.
        { ...army, regiments: all.flatMap((a) => a.regiments), path: [], progress: 0 },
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
      // A list splits off those regiments in the army's order; none halves it by unit.
      const listed = command.regiments
      const leaves = (r: (typeof sorted)[number], i: number) =>
        listed ? listed.includes(r.id) : i % 2 === 1
      const regiments = listed ? army.regiments : sorted
      const share = moraleShare(rules, army)
      const kept = atMoraleShare(
        rules,
        { ...army, regiments: regiments.filter((r, i) => !leaves(r, i)) },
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
          regiments: regiments.filter(leaves),
          commander: null,
          morale: 0,
          path: [],
          progress: 0,
          retreating: false,
        },
        share,
      )
      const next = withArmies(state, { [army.id]: kept, [id]: split })
      return { ...next, military: { ...next.military, nextId: next.military.nextId + 1 } }
    }
    case 'disbandArmy': {
      // Mercenaries' and slaves' soldiers never came from the pool and don't go back to it.
      const army = state.military.armies[command.army]!
      const recruited = army.regiments
        .filter((r) => !r.mercenary && !unitOf(rules, r.unit).fromSlaves)
        .reduce((sum, r) => sum + r.soldiers, 0)
      return returnToPool(withArmies(state, { [army.id]: null }), country, recruited)
    }
    case 'disbandRegiment': {
      const army = armyOfRegiment(state, command.regiment)!
      const regiment = army.regiments.find((r) => r.id === command.regiment)!
      const regiments = army.regiments.filter((r) => r.id !== regiment.id)
      const recruited =
        regiment.mercenary || unitOf(rules, regiment.unit).fromSlaves ? 0 : regiment.soldiers
      const kept = regiments.length === 0 ? null : { ...army, regiments }
      return returnToPool(withArmies(state, { [army.id]: kept }), country, recruited)
    }
    case 'hireCommander': {
      const own = state.military.candidates[country] ?? []
      const hired = own.find((c) => c.id === command.candidate)!
      return {
        ...state,
        military: {
          ...state.military,
          candidates: {
            ...state.military.candidates,
            [country]: own.filter((c) => c.id !== hired.id),
          },
          commanders: {
            ...state.military.commanders,
            [country]: [...(state.military.commanders[country] ?? []), hired],
          },
        },
      }
    }
    case 'assignCommander': {
      const target = state.military.armies[command.army]!
      const previous = Object.values(state.military.armies).find(
        (a) => a.commander === command.commander,
      )
      if (previous?.id === target.id) return state
      const changes: Record<string, Army> = {
        [target.id]: { ...target, commander: command.commander },
      }
      // Swap: the target's commander takes the moved one's old army, or none.
      if (previous) changes[previous.id] = { ...previous, commander: target.commander }
      return withArmies(state, changes)
    }
    case 'unassignCommander': {
      const army = Object.values(state.military.armies).find(
        (a) => a.commander === command.commander,
      )!
      return withArmies(state, { [army.id]: { ...army, commander: null } })
    }
    case 'dismissCommander':
      return withoutCommander(state, country, command.commander)
    case 'hireMercenary': {
      const terms = unitOf(rules, command.unit).mercenary!
      const id = `regiment-${state.military.nextId}`
      const paid = payGold(state, country, mercenaryCost(rules, command.unit))
      const numbered = { ...paid, military: { ...paid.military, nextId: paid.military.nextId + 1 } }
      return placeRegiment(numbered, rules, country, capitalOf(state, country)!, {
        id,
        unit: command.unit,
        soldiers: rules.military.regimentSize,
        mercenary: { ends: state.day + terms.days, totalDays: terms.days },
      })
    }
    case 'extendContract': {
      const { army, regiment, contract } = findMercenary(state, country, command.regiment)!
      const terms = unitOf(rules, regiment.unit).mercenary!
      const extended = {
        ...regiment,
        mercenary: { ends: contract.ends + terms.days, totalDays: contract.totalDays + terms.days },
      }
      const paid = payGold(state, country, mercenaryCost(rules, regiment.unit))
      return withArmies(paid, {
        [army.id]: {
          ...army,
          regiments: army.regiments.map((r) => (r.id === regiment.id ? extended : r)),
        },
      })
    }
  }
}
