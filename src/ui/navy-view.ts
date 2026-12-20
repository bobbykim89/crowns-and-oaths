import type { Text } from '../data/localization'
import {
  admiralSalary,
  atWar,
  cargoAway,
  cargoNeed,
  cargoOf,
  cargoShare,
  commandRefusal,
  fleetsOf,
  hasBuilding,
  mayRaid,
  portCapacity,
  portWarships,
  orderCost,
  refitCost,
  refitDays,
  SHIP_TYPES,
  CARGO_SHIP_TYPES,
  cargoUpkeepIn,
  noCargo,
  type CargoShipType,
  shipOf,
  toNumber,
  warshipGold,
  type Command,
  type Fixed,
  type GameRules,
  type GameState,
  type Operation,
  type ShipType,
  shipDays,
} from '../sim'
import { textProvinceName } from './event-view'
import {
  fleetDoingText,
  fleetMoraleShare,
  hullShare,
  navyRefusalText,
  operationText,
} from './fleet-view'
import { commanderText } from './military-view'
import {
  NAVY_BUILDING,
  NAVY_REFITTING,
  NAVY_SUMMARY,
  shipLowerKey,
  shipNameKey,
  UI_TEXT,
} from './text-keys'
import { researchNotes } from './research-view'
import { countryName } from './country-name'

// The Navy panel (N) and the province panel's shipyard and military port sections: plain strings worked
// out from the game state.

export interface NavyPanelView {
  merchant: {
    /** "Cargo 14 of 16 needed · trade 88%" */
    cargo: string
    /** "Caravels 10 · Carracks 2" */
    ships: string
    /** "3 away as transports", or null with none away. */
    transports: string | null
  }
  fleets: readonly { id: string; name: string; summary: string; doing: string }[]
  /**
   * Each operation: "Patrol: Grey Reach", its fleets, "Fleet 1, Fleet 3", and for a raid on shores at peace
   * "Raiding at peace: -2 relations a month with Leon" (null otherwise).
   */
  operations: readonly { id: string; label: string; fleets: string; note: string | null }[]
  /** "Torvik: Caravel, 42 days", "Torvik: Galley (queued)", "Torvik: refitting a caravel, 20 days" */
  building: readonly string[]
  admirals: {
    hired: readonly { id: string; text: string; fleet: string | null }[]
    candidates: readonly { id: string; text: string; refusal: string | null }[]
  }
  costs: string
  /** The research in the warships' costs: "Gunpowder Weapons: Warship upkeep +25%". */
  research: readonly string[]
}

export interface ShipyardView {
  build: readonly { ship: ShipType; label: string; refusal: string | null }[]
  queue: readonly { order: string; text: string }[]
  /** The research that shortens the player's ships: "Shipwright Guilds I: Shipyard speed +10%". */
  research: readonly string[]
}

export interface MilitaryPortView {
  refit: readonly { ship: CargoShipType; label: string; refusal: string | null }[]
  /** "Warships 4 of 25" */
  warships: string
  /** The research in its capacity and refits: "Naval Docks I: Military port capacity +5". */
  research: readonly string[]
  /** Each type's target, and why its + is greyed, or null. */
  targets: readonly { ship: ShipType; count: number; more: string | null }[]
  /** Why its replacements wait, or null. */
  waiting: string | null
}

const whole = (text: Text, n: number) => text.number(Math.round(n), { decimals: 0 })
const oneDecimal = (text: Text, f: Fixed) => text.number(toNumber(f), { decimals: 1 })
const percent = (text: Text, share: number) => whole(text, share * 100)

function refusalOf(
  game: GameState,
  rules: GameRules,
  text: Text,
  player: string,
  command: Command,
): string | null {
  const problem = commandRefusal(game, rules, player, command)
  return problem === null ? null : navyRefusalText(text, problem)
}

/** The orders and refits of `player`, at `province` when given, as the panel lists them, in queue order. */
function buildingLines(
  game: GameState,
  text: Text,
  player: string,
  province: string | null,
): { id: string; text: string }[] {
  const { t } = text
  const name = textProvinceName(text)
  const seen = new Set<string>()
  const orders = game.navy.orders
    .filter((o) => o.country === player && (province === null || o.province === province))
    .map((o) => {
      const first = !seen.has(o.province)
      seen.add(o.province)
      const port = name(o.province)
      const ship = t(shipNameKey(o.type))
      return {
        id: o.id,
        text: first
          ? text.plural(NAVY_BUILDING, o.daysLeft, { port, ship })
          : t(UI_TEXT.navyQueued, { port, ship }),
      }
    })
  const refits = game.navy.refits
    .filter((r) => r.country === player && (province === null || r.province === province))
    .map((r) => ({
      id: r.id,
      text: text.plural(NAVY_REFITTING, r.daysLeft, {
        port: name(r.province),
        ship: t(shipLowerKey(r.type)),
      }),
    }))
  return [...orders, ...refits]
}

/** The player's Navy panel. */
/** A raid's at-peace cost: "Raiding at peace: -2 relations a month with Leon"; null for none. */
function peaceRaidNote(
  game: GameState,
  rules: GameRules,
  text: Text,
  op: Operation,
): string | null {
  if (op.kind !== 'raid') return null
  const victims: string[] = []
  for (const key of rules.seas.find((z) => z.key === op.zones[0])?.touches ?? []) {
    const owner = game.provinces[key]?.owner ?? null
    if (owner === null || victims.includes(owner) || atWar(game, op.country, owner)) continue
    if (mayRaid(game, rules, op.country, owner)) victims.push(owner)
  }
  if (victims.length === 0) return null
  return text.t(UI_TEXT.navyRaidAtPeace, {
    amount: text.number(toNumber(rules.factions.peaceRaidRelation), { decimals: 0, signed: true }),
    countries: victims.map((c) => countryName(game, text, c)).join(text.t(UI_TEXT.listSeparator)),
  })
}

export function navyPanelView(
  game: GameState,
  rules: GameRules,
  text: Text,
  player: string,
): NavyPanelView {
  const { t } = text
  const merchant = game.navy.merchant[player] ?? noCargo()
  const need = cargoNeed(game, rules, player)
  const cargo = cargoOf(game, rules, player)
  const away = cargoAway(game, rules, player)
  const fleets = fleetsOf(game, player)
  let gold = 0
  let food = 0
  for (const fleet of fleets) {
    for (const ship of fleet.ships) {
      gold += warshipGold(game, rules, player, ship.type)
      food += shipOf(rules, ship.type).upkeep.food
    }
  }
  const cargoGold = cargoUpkeepIn(rules, merchant)
  const hired = game.navy.admirals[player] ?? []
  const salaries = hired.reduce((sum, a) => sum + admiralSalary(rules, a), 0)
  const costs = {
    gold: oneDecimal(text, -gold),
    food: oneDecimal(text, -food),
    cargo: oneDecimal(text, -cargoGold),
    admirals: oneDecimal(text, -salaries),
  }
  return {
    merchant: {
      cargo:
        need === 0
          ? t(UI_TEXT.navyCargoIdle, { cargo })
          : t(UI_TEXT.navyCargo, {
              cargo,
              need,
              share: percent(text, toNumber(cargoShare(game, rules, player))),
            }),
      ships: t(UI_TEXT.navyMerchantShips, {
        caravels: merchant.caravel,
        carracks: merchant.carrack,
        galleons: merchant.galleon,
      }),
      transports: away === 0 ? null : t(UI_TEXT.navyTransportsAway, { cargo: away }),
    },
    fleets: fleets.map((fleet) => ({
      id: fleet.id,
      name: t(UI_TEXT.navyFleetName, { number: fleet.number }),
      summary: text.plural(NAVY_SUMMARY, fleet.ships.length, {
        hull: percent(text, hullShare(rules, fleet)),
        morale: percent(text, fleetMoraleShare(rules, fleet)),
      }),
      doing: fleetDoingText(game, rules, fleet, text),
    })),
    operations: Object.values(game.navy.operations)
      .filter((op) => op.country === player)
      .map((op) => ({
        id: op.id,
        label: operationText(game, text, op),
        fleets: op.fleets
          .flatMap((id) => {
            const fleet = game.navy.fleets[id]
            return fleet ? [t(UI_TEXT.navyFleetName, { number: fleet.number })] : []
          })
          .join(t(UI_TEXT.listSeparator)),
        note: peaceRaidNote(game, rules, text, op),
      })),
    building: buildingLines(game, text, player, null).map((line) => line.text),
    admirals: {
      hired: hired.map((a) => ({
        id: a.id,
        text: commanderText(text, rules, game, a),
        fleet: fleets.find((f) => f.admiral === a.id)?.id ?? null,
      })),
      candidates: (game.navy.admiralCandidates[player] ?? []).map((a) => ({
        id: a.id,
        text: commanderText(text, rules, game, a),
        refusal: refusalOf(game, rules, text, player, { type: 'hireAdmiral', candidate: a.id }),
      })),
    },
    costs: t(salaries === 0 ? UI_TEXT.navyCosts : UI_TEXT.navyCostsAdmirals, costs),
    research: researchNotes(game, rules, player, ['warship.upkeep'], text),
  }
}

/** The province panel's shipyard section: null unless it is the player's province with a shipyard. */
export function shipyardView(
  game: GameState,
  rules: GameRules,
  text: Text,
  player: string,
  province: string,
): ShipyardView | null {
  const here = game.provinces[province]
  if (!here || here.owner !== player || !hasBuilding(game, rules, province, 'shipyard')) {
    return null
  }
  const { t } = text
  return {
    build: SHIP_TYPES.map((ship) => {
      const type = shipOf(rules, ship)
      const cost = orderCost(rules, player, ship, type.cargo === 0)
      // A warship-only type (a galley) pays its crew and equipment with the order.
      return {
        ship,
        label: t(type.cargo > 0 ? UI_TEXT.navyBuild : UI_TEXT.navyBuildWarship, {
          ship: t(shipNameKey(ship)),
          gold: whole(text, toNumber(cost.gold)),
          goods: whole(text, toNumber(cost.goods)),
          crew: whole(text, toNumber(type.crew)),
          equipment: whole(text, toNumber(type.equipment)),
          days: shipDays(game, rules, player, ship),
        }),
        refusal: refusalOf(game, rules, text, player, { type: 'buildShip', province, ship }),
      }
    }),
    queue: buildingLines(game, text, player, province)
      .filter((line) => game.navy.orders.some((o) => o.id === line.id))
      .map((line) => ({ order: line.id, text: line.text })),
    research: researchNotes(game, rules, player, ['shipyard.speed'], text),
  }
}

/** The province panel's military port section: null unless it is the player's with a military port. */
export function militaryPortView(
  game: GameState,
  rules: GameRules,
  text: Text,
  player: string,
  province: string,
): MilitaryPortView | null {
  const here = game.provinces[province]
  if (!here || here.owner !== player || !hasBuilding(game, rules, province, 'militaryPort')) {
    return null
  }
  const { t } = text
  const targets = game.navy.targets[province]
  const waiting = game.navy.waiting[province] ?? null
  return {
    refit: CARGO_SHIP_TYPES.map((ship) => ({
      ship,
      label: t(UI_TEXT.navyRefit, {
        ship: t(shipLowerKey(ship)),
        crew: whole(text, toNumber(shipOf(rules, ship).crew)),
        equipment: whole(text, toNumber(refitCost(game, rules, player, ship).equipment)),
        days: refitDays(rules, player),
      }),
      refusal: refusalOf(game, rules, text, player, { type: 'refitShip', province, ship }),
    })),
    warships: t(UI_TEXT.navyWarships, {
      count: portWarships(game, province),
      capacity: portCapacity(game, rules, player, province),
    }),
    research: researchNotes(
      game,
      rules,
      player,
      ['militaryPort.capacity', 'refit.equipment'],
      text,
    ),
    targets: SHIP_TYPES.map((ship) => {
      const count = targets?.[ship] ?? 0
      const more = { type: 'setShipTarget', port: province, ship, count: count + 1 } as const
      return { ship, count, more: refusalOf(game, rules, text, player, more) }
    }),
    waiting: waiting === null ? null : t(waiting),
  }
}
