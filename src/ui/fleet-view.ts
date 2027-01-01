import type { Text } from '../data/localization'
import {
  commandRefusal,
  daysToSail,
  dominanceOf,
  fleetPower,
  maxFleetMorale,
  mul,
  operationOf,
  ONE,
  PIRATES,
  ratio,
  routeZones,
  type Route,
  sideFleets,
  SHIP_TYPES,
  shipOf,
  toNumber,
  warshipGold,
  type BattleSideId,
  type Command,
  type Commander,
  type Fixed,
  type Fleet,
  type GameRules,
  type GameState,
  type NavalBattle,
  type NavalPower,
  type Operation,
  type Refusal,
  type Ship,
  type ShipType,
} from '../sim'
import { refusalText, textProvinceName } from './event-view'
import { commanderText, type LeaderChoice, type StrengthView } from './military-view'
import { researchNotes } from './research-view'
import {
  NAVY_DOING_RETREATING,
  NAVY_DOING_SAILING,
  NAVY_RETREATING,
  NAVY_SAILING,
  shipNameKey,
  UI_TEXT,
} from './text-keys'
import { countryName } from './country-name'

// Fleets as the map, the left panel and the counters' tooltips show them, and naval battles as their panel
// and marker show them: plain strings worked out from the game state.

export interface FleetView {
  id: string
  /** "Fleet 1 of Seirone" */
  title: string
  /** "In Grey Reach · sailing to Whale Road, 7 days", "Docked at Torvik" */
  where: string
  /** The sea zone or port it is in. */
  place: string
  /** The naval battle it fights in or is joining, or null. */
  battle: string | null
  /** "Hull 140 / 160" */
  hull: { text: string; share: number }
  morale: { text: string; share: number }
  /** "Supplies 41 of 60 days" */
  supplies: string
  admiral: string | null
  /** Its standing attack and defense with each factor (no terrain, morale or dice), its admiral last. */
  strength: { attack: StrengthView; defense: StrengthView }
  /**
   * Grouped by type: "Caravel ×3 60/60" and the type's own "Attack 4 · Defense 3", with its order for the
   * player's own fleet.
   */
  ships: readonly {
    type: ShipType
    text: string
    statsText: string
    id: string
    order: FleetShipOrder | null
  }[]
  /** "Upkeep -3.0 gold, -1.1 food a month" */
  costs: string
  /** The research in its upkeep: "Gunpowder Weapons: Warship upkeep +25%". */
  research: readonly string[]
  /** "Patrol: Grey Reach, Whale Road", "Convoy to Dagoria", "Raid: Grey Reach", or null when on none. */
  operation: string | null
  /**
   * The Operation menu, empty for another country's fleet: 'patrol' and 'raid' start picking zones;
   * 'convoy:<route>' and 'join:<operation>' order at once. Each refusal is the greyed reason, or null.
   */
  operationMenu: readonly { id: string; label: string; refusal: string | null }[]
  /** Every hired admiral, in hiring order, then No admiral; null for another country's fleet. */
  admirals: LeaderChoice[] | null
  /** Each ship, in the fleet's order, for Split's list: "Caravel", "Hull 20 / 20". Null for another country's. */
  splitList: { id: string; text: string; hullText: string }[] | null
  /** Why the deep-water ships can't split off from the galleys, or null; null for another country's too. */
  splitDeep: string | null
  /** Empty for another country's fleet. Each refusal is the greyed reason, or null. */
  actions: readonly {
    id: 'split' | 'merge' | 'stop' | 'setHome'
    label: string
    refusal: string | null
  }[]
  own: boolean
}

/** Decommissioning (a cargo type) or scrapping (a galley) the type's most damaged ship, greyed with why. */
export interface FleetShipOrder {
  kind: 'decommission' | 'scrap'
  label: string
  command: Command
  refusal: string | null
}

export interface FleetCounterView {
  kind: 'fleet'
  id: string
  country: string
  /** "⚓ 6" */
  shipsText: string
  /** Its hull's share of full, 0..1. */
  hull: number
  selected: boolean
  /** The sea zone or port it is in. */
  place: string
}

export type NavalCounterView =
  FleetCounterView | { kind: 'navalBattle'; id: string; selected: boolean; place: string }

export interface NavalBattleSideView {
  /** The side's first fleet's country. */
  name: string
  /** "Attacking" or "Defending" */
  roleText: string
  fleets: readonly { id: string; title: string }[]
  /** "Hull 84" */
  hullText: string
  /** "Lost 6.2 hull today, 18.4 in all" */
  lostText: string
  /** "Sunk 2" */
  sunkText: string
  morale: { text: string; share: number }
  /** Null before the first day. */
  moraleLostText: string | null
  diceText: string | null
  powerText: string | null
  /** The power's causes, one per line, then the total. */
  powerLines: readonly string[]
  /** The side's best admiral for the stat it uses, or "No admiral". */
  admiralText: string
}

export interface NavalBattleView {
  id: string
  /** "Naval battle at Grey Reach" */
  title: string
  zone: string
  /** "Day 3" */
  dayText: string
  attacker: NavalBattleSideView
  defender: NavalBattleSideView
}

const whole = (text: Text, f: Fixed) => text.number(Math.round(toNumber(f)), { decimals: 0 })
const oneDecimal = (text: Text, f: Fixed) => text.number(toNumber(f), { decimals: 1 })

/** A number with as few decimals as it needs, up to `most`: "4", "84.2", "1.15". */
function trimmed(text: Text, f: Fixed, most: number): string {
  const n = toNumber(f)
  let decimals = 0
  while (decimals < most && Math.round(n * 10 ** decimals) !== n * 10 ** decimals) decimals++
  return text.number(n, { decimals })
}

const signedPercent = (text: Text, f: Fixed) =>
  `${text.number(Math.round(toNumber(f) * 100), { decimals: 0, signed: true })}%`

/** A navy refusal's text, with the province it names put in by name. */
export function navyRefusalText(text: Text, refusal: Refusal): string {
  const params = { ...refusal.params }
  if (params.province !== undefined) params.province = textProvinceName(text)(params.province)
  if (params.project !== undefined) params.project = text.t(`research.${params.project}.name`)
  return refusalText(text, { ...refusal, params })
}

/** "Fleet 1 of Seirone". */
export function fleetTitle(
  game: GameState,
  text: Text,
  fleet: Pick<Fleet, 'country' | 'number'>,
): string {
  if (fleet.country === PIRATES) return text.t(UI_TEXT.navyPiratesTitle)
  return text.t(UI_TEXT.navyFleetTitle, {
    number: fleet.number,
    country: countryName(game, text, fleet.country),
  })
}

/** The naval battle `fleet` fights in or is joining, or null. */
export function navalBattleOf(game: GameState, fleet: string): NavalBattle | null {
  for (const battle of Object.values(game.navy.battles)) {
    if (
      battle.attacker.fleets.includes(fleet) ||
      battle.defender.fleets.includes(fleet) ||
      battle.joining.some((j) => j.fleet === fleet)
    ) {
      return battle
    }
  }
  return null
}

const fullHull = (rules: GameRules, fleet: Fleet) =>
  fleet.ships.reduce((sum, x) => sum + shipOf(rules, x.type).hull, 0)
const hullOf = (fleet: Fleet) => fleet.ships.reduce((sum, x) => sum + x.hull, 0)

/** The fleet's hull as a share of full, 0..1. */
export function hullShare(rules: GameRules, fleet: Fleet): number {
  const full = fullHull(rules, fleet)
  return full === 0 ? 0 : toNumber(hullOf(fleet)) / toNumber(full)
}

/** The fleet's morale as a share of its maximum, 0..1. */
export function fleetMoraleShare(rules: GameRules, fleet: Fleet): number {
  const max = maxFleetMorale(rules, fleet)
  return max === 0 ? 0 : toNumber(fleet.morale) / toNumber(max)
}

/** "Upkeep -3.0 gold, -1.1 food a month" for `country`'s `ships`, its Gunpowder in the gold. */
export function upkeepText(
  text: Text,
  game: GameState,
  rules: GameRules,
  country: string,
  ships: readonly { type: ShipType }[],
) {
  let gold = 0
  let food = 0
  for (const ship of ships) {
    gold += warshipGold(game, rules, country, ship.type)
    food += shipOf(rules, ship.type).upkeep.food
  }
  return text.t(UI_TEXT.navyFleetUpkeep, {
    gold: oneDecimal(text, -gold),
    food: oneDecimal(text, -food),
  })
}

function admiralOf(game: GameState, fleet: Fleet): Commander | undefined {
  if (fleet.admiral === null) return undefined
  return (game.navy.admirals[fleet.country] ?? []).find((a) => a.id === fleet.admiral)
}

/**
 * "In Grey Reach", "Docked at Torvik", "In Grey Reach · sailing to Whale Road, 7 days", "In battle at Grey
 * Reach, day 3" or "In Grey Reach · retreating to Torvik, 4 days".
 */
function whereText(game: GameState, rules: GameRules, fleet: Fleet, text: Text): string {
  const name = textProvinceName(text)
  const battle = navalBattleOf(game, fleet.id)
  if (battle) {
    return text.t(UI_TEXT.navyFleetInBattle, { zone: name(battle.zone), day: battle.day })
  }
  if (fleet.path.length === 0) {
    return fleet.docked
      ? text.t(UI_TEXT.navyFleetDocked, { port: name(fleet.place) })
      : text.t(UI_TEXT.navyFleetIn, { place: name(fleet.place) })
  }
  return text.plural(fleet.retreating ? NAVY_RETREATING : NAVY_SAILING, daysToSail(rules, fleet), {
    place: name(fleet.place),
    to: name(fleet.path[fleet.path.length - 1]!),
  })
}

/** An operation as the player reads it: "Patrol: Grey Reach, Whale Road", "Convoy to Dagoria", "Raid: …". */
export function operationText(game: GameState, text: Text, op: Operation): string {
  const name = textProvinceName(text)
  if (op.kind === 'patrol') {
    return text.t(UI_TEXT.navyOperationPatrol, {
      zones: op.zones.map(name).join(text.t(UI_TEXT.listSeparator)),
    })
  }
  if (op.kind === 'raid') return text.t(UI_TEXT.navyOperationRaid, { zone: name(op.zones[0]!) })
  if (op.kind === 'support') {
    return text.t(UI_TEXT.navyOperationSupport, { zone: name(op.zones[0]!) })
  }
  const route = game.trade.routes.find((r) => r.id === op.route)
  return convoyText(game, text, route, 'operation')
}

/** A convoy of `route`, as an operation or as what a fleet is `doing`: "Convoy to Dagoria", "Convoying Leon → Dagoria". */
function convoyText(
  game: GameState,
  text: Text,
  route: Route | undefined,
  as: 'operation' | 'doing',
): string {
  const doing = as === 'doing'
  if (route?.kind === 'middleman') {
    return text.t(doing ? UI_TEXT.navyDoingConvoyingBetween : UI_TEXT.navyOperationConvoyBetween, {
      seller: countryName(game, text, route.seller),
      buyer: countryName(game, text, route.buyer),
    })
  }
  return text.t(doing ? UI_TEXT.navyDoingConvoying : UI_TEXT.navyOperationConvoy, {
    partner: route?.kind === 'international' ? countryName(game, text, route.partner) : '',
  })
}

/**
 * "Idle", "Docked at Torvik", "Sailing to Whale Road, 7 days", "In battle at Grey Reach", "Retreating …"; on
 * an operation, "Patrolling Grey Reach", "Convoying to Dagoria", "Raiding Grey Reach", "Restocking at
 * Torvik" or "Joining the battle at Grey Reach".
 */
export function fleetDoingText(
  game: GameState,
  rules: GameRules,
  fleet: Fleet,
  text: Text,
): string {
  const name = textProvinceName(text)
  const battle = navalBattleOf(game, fleet.id)
  if (battle) return text.t(UI_TEXT.navyDoingBattle, { zone: name(battle.zone) })
  const duty = game.navy.duties[fleet.id]
  const op = operationOf(game, fleet.id)
  if (duty && op && !fleet.retreating) {
    const target = fleet.path[fleet.path.length - 1] ?? fleet.place
    if (duty.errand === 'help') return text.t(UI_TEXT.navyDoingJoining, { zone: name(target) })
    if (duty.errand === 'restock')
      return text.t(UI_TEXT.navyDoingRestocking, { port: name(target) })
    if (op.kind === 'patrol') return text.t(UI_TEXT.navyDoingPatrolling, { zone: name(target) })
    if (op.kind === 'raid') return text.t(UI_TEXT.navyDoingRaiding, { zone: name(op.zones[0]!) })
    if (op.kind === 'support') {
      return text.t(UI_TEXT.navyDoingSupporting, { zone: name(op.zones[0]!) })
    }
    const route = game.trade.routes.find((r) => r.id === op.route)
    if (route && route.kind !== 'domestic') return convoyText(game, text, route, 'doing')
  }
  if (fleet.path.length > 0) {
    const key = fleet.retreating ? NAVY_DOING_RETREATING : NAVY_DOING_SAILING
    return text.plural(key, daysToSail(rules, fleet), {
      to: name(fleet.path[fleet.path.length - 1]!),
    })
  }
  return fleet.docked
    ? text.t(UI_TEXT.navyDoingDocked, { port: name(fleet.place) })
    : text.t(UI_TEXT.navyDoingIdle)
}

/**
 * The Operation menu for the player's `fleet`, on `current` or none: patrol, a convoy for each of its sea
 * routes, raid, landing support, and joining each of its other operations. Patrol, raid and landing support
 * are greyed only for what picking zones can't fix.
 */
function operationMenu(
  game: GameState,
  rules: GameRules,
  text: Text,
  fleet: Fleet,
  current: Operation | null,
): FleetView['operationMenu'] {
  const { t } = text
  const refusal = (command: Command, ignore: readonly string[] = []) => {
    const problem = commandRefusal(game, rules, fleet.country, command)
    if (problem === null || ignore.some((r) => problem.reason.endsWith(`.${r}`))) return null
    return navyRefusalText(text, problem)
  }
  const routes = game.trade.routes.filter(
    (r) => r.owner === fleet.country && routeZones(game, rules, r).length > 0,
  )
  const others = Object.values(game.navy.operations).filter(
    (op) => op.country === fleet.country && op.id !== current?.id,
  )
  return [
    {
      id: 'patrol',
      label: t(UI_TEXT.navyOperationPickPatrol),
      refusal: refusal({ type: 'startPatrol', fleet: fleet.id, zones: [] }, ['noZones']),
    },
    ...routes.map((r) => {
      const command: Command = { type: 'startConvoy', fleet: fleet.id, route: r.id }
      return {
        id: `convoy:${r.id}`,
        label: convoyText(game, text, r, 'operation'),
        refusal: refusal(command),
      }
    }),
    {
      id: 'raid',
      label: t(UI_TEXT.navyOperationPickRaid),
      refusal: refusal({ type: 'startRaid', fleet: fleet.id, zone: '' }, ['noEnemyShore']),
    },
    {
      id: 'support',
      label: t(UI_TEXT.navyOperationPickSupport),
      refusal: refusal({ type: 'startSupport', fleet: fleet.id, zone: '' }, ['noShore']),
    },
    ...others.map((op) => ({
      id: `join:${op.id}`,
      label: t(UI_TEXT.navyOperationJoin, { operation: operationText(game, text, op) }),
      refusal: refusal({ type: 'joinOperation', fleet: fleet.id, operation: op.id }),
    })),
  ]
}

/** The fleet's view, or null when it is gone. `player` is the country whose fleets show buttons. */
export function fleetView(
  game: GameState,
  rules: GameRules,
  id: string,
  text: Text,
  player: string | null,
): FleetView | null {
  const fleet = game.navy.fleets[id]
  if (!fleet) return null
  const { t } = text
  const own = fleet.country === player
  const refusal = (command: Command) => {
    const problem = commandRefusal(game, rules, fleet.country, command)
    return problem === null ? null : navyRefusalText(text, problem)
  }
  // A cargo type goes back to the merchant fleet, a galley is scrapped: its most damaged ship first.
  const shipOrder = (type: ShipType, of: readonly Ship[]): FleetShipOrder => {
    const worst = of.reduce((a, b) => (b.hull < a.hull ? b : a))
    const kind = shipOf(rules, type).cargo > 0 ? 'decommission' : 'scrap'
    const command: Command = {
      type: kind === 'decommission' ? 'decommissionShip' : 'scrapShip',
      fleet: id,
      ship: worst.id,
    }
    return {
      kind,
      label: t(kind === 'decommission' ? UI_TEXT.navyDecommission : UI_TEXT.navyScrap),
      command,
      refusal: refusal(command),
    }
  }
  const ships = SHIP_TYPES.flatMap((type) => {
    const of = fleet.ships.filter((x) => x.type === type)
    if (of.length === 0) return []
    return [
      {
        type,
        id: type,
        text: t(UI_TEXT.navyFleetShips, {
          ship: t(shipNameKey(type)),
          count: of.length,
          hull: whole(
            text,
            of.reduce((sum, x) => sum + x.hull, 0),
          ),
          max: whole(text, of.length * shipOf(rules, type).hull),
        }),
        statsText: t(UI_TEXT.fleetShipStats, {
          attack: statNumber(text, shipOf(rules, type).attack),
          defense: statNumber(text, shipOf(rules, type).defense),
        }),
        order: own ? shipOrder(type, of) : null,
      },
    ]
  })
  const admiral = admiralOf(game, fleet)
  const days = rules.navy.range.days
  const op = operationOf(game, id)
  const strength = (stat: 'attack' | 'defense'): StrengthView => {
    const power = fleetPower(game, rules, fleet, stat)
    return {
      text: t(
        stat === 'attack' ? UI_TEXT.militaryStrengthAttack : UI_TEXT.militaryStrengthDefense,
        {
          value: trimmed(text, power.total, 1),
        },
      ),
      lines: powerLines(text, { ...power, terrain: 0, morale: 0, dice: ONE }),
    }
  }
  return {
    id,
    strength: { attack: strength('attack'), defense: strength('defense') },
    title: fleetTitle(game, text, fleet),
    where: whereText(game, rules, fleet, text),
    place: fleet.place,
    battle: navalBattleOf(game, id)?.id ?? null,
    hull: {
      text: t(UI_TEXT.navyFleetHull, {
        hull: whole(text, hullOf(fleet)),
        max: whole(text, fullHull(rules, fleet)),
      }),
      share: hullShare(rules, fleet),
    },
    morale: {
      text: t(UI_TEXT.navyFleetMorale, {
        value: oneDecimal(text, fleet.morale),
        max: oneDecimal(text, maxFleetMorale(rules, fleet)),
      }),
      share: fleetMoraleShare(rules, fleet),
    },
    supplies: t(UI_TEXT.navyFleetSupplies, { left: Math.max(0, days - fleet.daysAway), days }),
    admiral: admiral ? commanderText(text, rules, game, admiral) : null,
    ships,
    costs: upkeepText(text, game, rules, fleet.country, fleet.ships),
    research: researchNotes(game, rules, fleet.country, ['warship.upkeep'], text),
    operation: op ? operationText(game, text, op) : null,
    operationMenu: own ? operationMenu(game, rules, text, fleet, op) : [],
    admirals: own ? admiralChoices(game, rules, fleet, text, refusal) : null,
    splitList: own
      ? fleet.ships.map((s) => ({
          id: s.id,
          text: t(shipNameKey(s.type)),
          hullText: t(UI_TEXT.navyFleetHull, {
            hull: whole(text, s.hull),
            max: whole(text, shipOf(rules, s.type).hull),
          }),
        }))
      : null,
    splitDeep: own ? refusal({ type: 'splitFleet', fleet: id, deepWater: true }) : null,
    actions: own
      ? [
          {
            id: 'split',
            label: t(UI_TEXT.navySplit),
            refusal: refusal({ type: 'splitFleet', fleet: id }),
          },
          {
            id: 'merge',
            label: t(UI_TEXT.navyMerge),
            refusal: refusal({ type: 'mergeFleets', fleet: id }),
          },
          {
            id: 'stop',
            label: t(UI_TEXT.navyStop),
            refusal: refusal({ type: 'stopFleet', fleet: id }),
          },
          {
            id: 'setHome',
            label: t(UI_TEXT.navySetHome),
            refusal: refusal({ type: 'setHomePort', fleet: id }),
          },
        ]
      : [],
    own,
  }
}

/** The player's admirals for `fleet`'s list, each with where they lead and what choosing them sends. */
function admiralChoices(
  game: GameState,
  rules: GameRules,
  fleet: Fleet,
  text: Text,
  refusal: (command: Command) => string | null,
): LeaderChoice[] {
  const rows = (game.navy.admirals[fleet.country] ?? []).map((a): LeaderChoice => {
    const leading = Object.values(game.navy.fleets).find((f) => f.admiral === a.id)
    const current = leading?.id === fleet.id
    const command: Command | null = current
      ? null
      : { type: 'assignAdmiral', admiral: a.id, fleet: fleet.id }
    return {
      id: a.id,
      text: commanderText(text, rules, game, a),
      where: leading ? fleetTitle(game, text, leading) : text.t(UI_TEXT.militaryLeaderIdle),
      current,
      command,
      refusal: command ? refusal(command) : null,
    }
  })
  const none: Command | null =
    fleet.admiral === null ? null : { type: 'unassignAdmiral', admiral: fleet.admiral }
  return [
    ...rows,
    {
      id: null,
      text: text.t(UI_TEXT.navyNoAdmiral),
      where: '',
      current: fleet.admiral === null,
      command: none,
      refusal: none ? refusal(none) : null,
    },
  ]
}

/** A fleet counter's tooltip: title, ships, hull, morale, admiral, where and supplies. Empty when gone. */
export function fleetTooltip(game: GameState, rules: GameRules, text: Text, id: string): string[] {
  const fleet = game.navy.fleets[id]
  if (!fleet) return []
  const view = fleetView(game, rules, id, text, fleet.country)!
  return [
    view.title,
    ...view.ships.map((s) => s.text),
    view.hull.text,
    view.morale.text,
    view.admiral ?? text.t(UI_TEXT.navyNoAdmiral),
    view.where,
    view.supplies,
  ]
}

/**
 * The naval dominance mode's tooltip over a sea zone: the player's dominance there, then the fleets in it:
 * the player's, then other countries' by country and number, then pirates.
 */
export function zoneTooltip(game: GameState, rules: GameRules, text: Text, zone: string): string[] {
  const points =
    game.player === null ? 0 : Math.round(toNumber(dominanceOf(game, game.player, zone)))
  const rank = (f: Fleet) => (f.country === game.player ? 0 : f.country === PIRATES ? 2 : 1)
  const here = Object.values(game.navy.fleets)
    .filter((f) => f.place === zone)
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.country < b.country ? -1 : a.country > b.country ? 1 : 0) ||
        a.number - b.number,
    )
  void rules
  return [
    text.t(UI_TEXT.navyZoneDominance, { points: text.number(points, { decimals: 0 }) }),
    ...here.map((f) => fleetTitle(game, text, f)),
  ]
}

/**
 * Every fleet's counter by country then number, except that a naval battle's fleets show as its
 * attackers, then the battle's marker, then its defenders.
 */
export function fleetCounterViews(
  game: GameState,
  rules: GameRules,
  text: Text,
  selected: { fleet: string | null; navalBattle: string | null },
): NavalCounterView[] {
  const counter = (fleet: Fleet): FleetCounterView => ({
    kind: 'fleet',
    id: fleet.id,
    country: fleet.country,
    shipsText: text.t(UI_TEXT.navyCounter, { count: fleet.ships.length }),
    hull: hullShare(rules, fleet),
    selected: fleet.id === selected.fleet,
    place: fleet.place,
  })
  const battles = Object.values(game.navy.battles).sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  )
  const fighting = new Set<string>()
  const battleCounters = battles.flatMap((battle): NavalCounterView[] => {
    const side = (id: BattleSideId) =>
      [
        ...battle[id].fleets,
        ...battle.joining.filter((j) => j.side === id).map((j) => j.fleet),
      ].flatMap((fleet) => {
        const found = game.navy.fleets[fleet]
        if (!found || fighting.has(fleet)) return []
        fighting.add(fleet)
        return [counter(found)]
      })
    return [
      ...side('attacker'),
      {
        kind: 'navalBattle',
        id: battle.id,
        selected: battle.id === selected.navalBattle,
        place: battle.zone,
      },
      ...side('defender'),
    ]
  })
  const others = Object.values(game.navy.fleets)
    .filter((fleet) => !fighting.has(fleet.id))
    .sort((a, b) =>
      a.country === b.country ? a.number - b.number : a.country < b.country ? -1 : 1,
    )
    .map(counter)
  return [...others, ...battleCounters]
}

/** A ship's or unit's stat with as few decimals as it needs: "4", "2.5". */
const statNumber = (text: Text, f: Fixed) => trimmed(text, f, 1)

function powerLines(text: Text, p: NavalPower): string[] {
  const { t } = text
  const lines = [t(UI_TEXT.navyBattleShips, { value: trimmed(text, p.ships, 1) })]
  if (p.terrain !== 0) {
    lines.push(t(UI_TEXT.battleCauseTerrain, { percent: signedPercent(text, p.terrain) }))
  }
  if (p.research !== 0) {
    lines.push(t(UI_TEXT.battleCauseResearch, { percent: signedPercent(text, p.research) }))
  }
  if (p.morale !== 0) {
    lines.push(t(UI_TEXT.battleCauseMorale, { percent: signedPercent(text, p.morale) }))
  }
  if (p.range !== ONE) {
    lines.push(t(UI_TEXT.navyBattleSupplies, { factor: trimmed(text, p.range, 2) }))
  }
  if (p.admiral !== ONE) {
    lines.push(t(UI_TEXT.navyBattleAdmiral, { factor: trimmed(text, p.admiral, 2) }))
  }
  if (p.dice !== ONE) lines.push(t(UI_TEXT.battleCauseDice, { factor: trimmed(text, p.dice, 2) }))
  lines.push(t(UI_TEXT.battleCauseTotal, { value: trimmed(text, p.total, 1) }))
  return lines
}

function sideView(
  game: GameState,
  rules: GameRules,
  battle: NavalBattle,
  side: BattleSideId,
  text: Text,
): NavalBattleSideView {
  const { t } = text
  const fleets = sideFleets(game, battle, side)
  // On the battle's scale: the hull-weighted average of the side's ships' morale × 10, however many fleets.
  const max = maxFleetMorale(rules, { ships: fleets.flatMap((f) => f.ships) })
  const held = fleets.reduce((sum, f) => sum + f.morale, 0)
  const maxSum = fleets.reduce((sum, f) => sum + maxFleetMorale(rules, f), 0)
  const morale = maxSum === 0 ? 0 : mul(max, ratio(held, maxSum))
  const today = battle.last?.[side] ?? null
  const stat = side === 'attacker' ? 'offense' : 'defense'
  let best: Commander | undefined
  for (const fleet of fleets) {
    const found = admiralOf(game, fleet)
    if (found && (best === undefined || found[stat] > best[stat])) best = found
  }
  const country = fleets[0]?.country
  return {
    name:
      country === undefined
        ? ''
        : country === PIRATES
          ? t(UI_TEXT.navyPiratesTitle)
          : countryName(game, text, country),
    roleText: t(side === 'attacker' ? UI_TEXT.battleAttacking : UI_TEXT.battleDefending),
    fleets: fleets.map((f) => ({ id: f.id, title: fleetTitle(game, text, f) })),
    hullText: t(UI_TEXT.navyBattleHull, {
      hull: whole(
        text,
        fleets.reduce((sum, f) => sum + hullOf(f), 0),
      ),
    }),
    lostText: t(UI_TEXT.navyBattleLost, {
      today: oneDecimal(text, today?.damage ?? 0),
      total: oneDecimal(text, battle[side].lostHull),
    }),
    sunkText: t(UI_TEXT.navyBattleSunk, { count: battle[side].sunk }),
    morale: {
      text: t(UI_TEXT.navyFleetMorale, {
        value: oneDecimal(text, morale),
        max: oneDecimal(text, max),
      }),
      share: max === 0 ? 0 : toNumber(morale) / toNumber(max),
    },
    moraleLostText:
      today === null
        ? null
        : t(UI_TEXT.battleMoraleLost, { value: trimmed(text, today.moraleLost, 1) }),
    diceText:
      today === null
        ? null
        : t(UI_TEXT.battleRolled, { roll: today.roll, factor: trimmed(text, today.power.dice, 2) }),
    powerText:
      today === null
        ? null
        : t(UI_TEXT.battlePower, { power: trimmed(text, today.power.total, 1) }),
    powerLines: today === null ? [] : powerLines(text, today.power),
    admiralText: best ? commanderText(text, rules, game, best) : t(UI_TEXT.navyNoAdmiral),
  }
}

/** The naval battle's view, or null for one that is over. */
export function navalBattleView(
  game: GameState,
  rules: GameRules,
  id: string,
  text: Text,
): NavalBattleView | null {
  const battle = game.navy.battles[id]
  if (!battle) return null
  return {
    id,
    title: text.t(UI_TEXT.navyBattleTitle, { zone: textProvinceName(text)(battle.zone) }),
    zone: battle.zone,
    dayText: text.t(UI_TEXT.battleDay, { day: battle.day }),
    attacker: sideView(game, rules, battle, 'attacker', text),
    defender: sideView(game, rules, battle, 'defender', text),
  }
}
