import type { Text } from '../data/localization'
import {
  ageOf,
  armiesOf,
  armyPower,
  armySoldiers,
  armyUpkeep,
  battleOf,
  commanderSalary,
  daysToArrive,
  daysToLand,
  equipmentUpkeepOf,
  landingOf,
  maxMorale,
  mercenaryCost,
  mercenaryFor,
  mercenaryProblem,
  militaryCommandRefusal,
  moraleShare,
  REBELS,
  recruitCost,
  recruitProblem,
  soldierFood,
  supplyLimit,
  toNumber,
  trainingDays,
  unitOf,
  type Army,
  type Commander,
  type Fixed,
  type GameRules,
  type GameState,
  type Command,
  type MilitaryCommand,
  type Refusal,
  type UnitRules,
  hasFortress,
  onSameSide,
  siegeDays,
} from '../sim'
import { strengthLines, strengthValue } from './battle-view'
import { refusalText, textProvinceName } from './event-view'
import { factionLineName } from './faction-text'
import { researchNotes, siegeResearchNotes } from './research-view'
import { warSectionView, type WarSectionView } from './war-view'
import {
  MILITARY_CONTRACT_LEFT,
  MILITARY_AT_SEA,
  MILITARY_DOING_LANDING,
  MILITARY_DOING_MARCHING,
  MILITARY_DOING_RETREATING,
  MILITARY_MARCHING,
  MILITARY_RETREATING,
  MILITARY_TRAINING,
  MILITARY_TRAINS_IN,
  UI_TEXT,
  unitShapeNameKey,
  unitTagNameKey,
} from './text-keys'
import { countryName } from './country-name'

// The military as the map, the army panel, the Military panel and the province's Recruit list show it:
// plain strings worked out from the game state.

/** One row of an army's commander list or a fleet's admiral list. */
export interface LeaderChoice {
  /** The commander or admiral, or null for the "No commander" / "No admiral" row. */
  id: string | null
  /** "Aldric Venn, 30 · Offense 2 · Defense 1", or "No commander". */
  text: string
  /** The army or fleet they lead now, by its title, or "Idle"; empty for the none row. */
  where: string
  /** They lead this army or fleet now; for the none row, it has none. */
  current: boolean
  /** What choosing the row sends, or null when it changes nothing. */
  command: Command | null
  /** Why the command is refused, or null. */
  refusal: string | null
}

/** A standing total ("Attack 46.8") and the lines that make it. */
export interface StrengthView {
  text: string
  lines: string[]
}

export interface ArmyView {
  id: string
  /** "Army 1 of Leon", or "Rebels in Koskenmaa" */
  title: string
  /** The province it stands in, by key. */
  province: string
  /** The battle it fights in or is joining, or null. */
  battle: string | null
  /** "In Valdren · marching to Hessmoor, 9 days", "In battle at Koskenmaa, day 3" */
  whereText: string
  /** Aboard transports on a landing: the where line links the Landings article. */
  atSea: boolean
  /** "12,000 / 12,000" */
  soldiersText: string
  morale: { text: string; share: number }
  commander: { text: string; id: string } | null
  /**
   * Its standing attack and defense with each factor (no terrain, foe or dice), its own commander last:
   * "Attack 46.8" over "Units 83", "Archers +10%", …, "= 46.8".
   */
  strength: { attack: StrengthView; defense: StrengthView }
  /** Grouped by unit: "Pikemen ×4", "4,000", "Attack 5 · Defense 5 · Mobility 5 · Morale 2". */
  regiments: { text: string; soldiersText: string; statsText: string }[]
  /** The share done of the siege its side runs where it stands (0..1), or null. */
  siege: number | null
  /**
   * The research that sets a fortress siege's days: the fortress controller's Fortification, then each
   * besieging country's siege cuts ("Battle Engine Siege Rig: Battle Engines siege cut +25%").
   */
  siegeNotes: readonly string[]
  /** Null for the rebels, who pay nothing. */
  upkeepText: string | null
  /** "Supply: 12 of 15 regiments"; null for the rebels and an army at sea, which takes no attrition. */
  supplyText: string | null
  /** The research that raises its country's supply limits: "Logistics: Supply limit +25%". */
  supplyNotes: readonly string[]
  /** Every hired commander, in hiring order, then No commander; null for another country's army. */
  leaders: LeaderChoice[] | null
  /** Each regiment, in the army's order, for Split's list: "Pikemen", "2,500". Null for another country's. */
  splitList: { id: string; text: string; soldiersText: string }[] | null
  /** Null for another country's army: it shows no buttons. Each is the greyed reason, or null. */
  actions: {
    split: string | null
    merge: string | null
    stop: string | null
    disband: string | null
  } | null
}

/** A counter on the map: an army's, or a battle's marker. */
export type CounterView =
  | {
      kind: 'army'
      id: string
      province: string
      country: string
      /** "12,000" */
      soldiersText: string
      /** 0..1 */
      morale: number
      /** The share done of the siege its side runs where it stands (0..1), or null. */
      siege: number | null
      /** Aboard transports on a landing: the counter shows a ship. */
      atSea: boolean
      selected: boolean
    }
  | { kind: 'battle'; id: string; province: string; selected: boolean }

export interface MilitaryPanelView {
  armies: {
    id: string
    title: string
    /** "20,000 · 93%": its soldiers and morale. */
    strengthText: string
    whereText: string
    doingText: string
  }[]
  /** "Ostwick: Pikemen ×2, 41 days": regiments of one unit in one province due the same day. */
  training: { id: string; text: string; province: string }[]
  commanders: {
    id: string
    text: string
    /** The army it leads, or null. */
    army: string | null
    armyText: string
    assignTo: { army: string; title: string }[]
  }[]
  candidates: { id: string; text: string; salaryText: string }[]
  /** Null for a roster without any. */
  mercenaries: { unit: string; name: string; costText: string; refusal: string | null }[] | null
  contracts: { regiment: string; text: string; extendRefusal: string | null }[]
  costs: { upkeepText: string; equipmentText: string; foodText: string; manpowerText: string }
  /** The wars the player fights and its truces. */
  war: WarSectionView
}

export interface RecruitOption {
  unit: string
  name: string
  /** "40 gold · 10 eq." */
  costText: string
  /** Its stats, training time here and matchups, one per line. */
  tooltip: string
  refusal: string | null
}

/** Days in a displayed month. */
const MONTH_DAYS = 30

const unitName = (text: Text, unit: string) => text.t(`unit.${unit}.name`)

/** A number with no decimals when whole, else one: "5", "1.5". */
function short(text: Text, n: number): string {
  const rounded = Math.round(n * 10) / 10
  return text.number(rounded, { decimals: Number.isInteger(rounded) ? 0 : 1 })
}

const whole = (text: Text, f: Fixed) => text.number(Math.round(toNumber(f)), { decimals: 0 })
const oneDecimal = (text: Text, f: Fixed) => text.number(toNumber(f), { decimals: 1 })

/** A military refusal's text, with the province or roster it names put in by name. */
export function militaryRefusalText(text: Text, refusal: Refusal): string {
  const params = { ...refusal.params }
  if (params.province !== undefined) params.province = textProvinceName(text)(params.province)
  if (params.roster !== undefined) params.roster = text.t(`roster.${params.roster}.name`)
  return refusalText(text, { ...refusal, params })
}

const armyName = (text: Text, army: Army) =>
  text.t(UI_TEXT.militaryArmyName, { number: army.number })

/**
 * What a right-click on `to` orders the selected `army` to do: a landing when Shift is held, or when no land
 * path reaches `to`; a march otherwise, which keeps its own refusal (a closed border is not a landing).
 */
export function armyOrder(
  game: GameState,
  rules: GameRules,
  player: string,
  army: string,
  to: string,
  shift: boolean,
): MilitaryCommand {
  const move: MilitaryCommand = { type: 'moveArmy', army, to }
  const land: MilitaryCommand = { type: 'landArmy', army, to }
  if (shift) return land
  const refusal = militaryCommandRefusal(game, rules, player, move)
  return refusal?.reason === 'ui.military.refusal.noLandPath' ? land : move
}

/** Every army standing in `province`: `player`'s first, then by country and number. */
export function provinceArmies(
  game: GameState,
  rules: GameRules,
  province: string,
  text: Text,
  player: string,
): { id: string; title: string; soldiersText: string }[] {
  const rank = (a: Army) => (a.country === player ? 0 : 1)
  return Object.values(game.military.armies)
    .filter((a) => a.province === province)
    .sort((a, b) => rank(a) - rank(b) || a.country.localeCompare(b.country) || a.number - b.number)
    .map((a) => ({
      id: a.id,
      title: armyTitle(game, text, a),
      soldiersText: whole(text, armySoldiers(a)),
    }))
}

/** The player's commanders for `army`'s list, each with where they lead and what choosing them sends. */
function leaderChoices(
  game: GameState,
  rules: GameRules,
  army: Army,
  text: Text,
  refusal: (command: MilitaryCommand) => string | null,
): LeaderChoice[] {
  const rows = (game.military.commanders[army.country] ?? []).map((c): LeaderChoice => {
    const leading = Object.values(game.military.armies).find((a) => a.commander === c.id)
    const current = leading?.id === army.id
    const command: MilitaryCommand | null = current
      ? null
      : { type: 'assignCommander', commander: c.id, army: army.id }
    return {
      id: c.id,
      text: commanderText(text, rules, game, c),
      where: leading ? armyTitle(game, text, leading) : text.t(UI_TEXT.militaryLeaderIdle),
      current,
      command,
      refusal: command ? refusal(command) : null,
    }
  })
  const none: MilitaryCommand | null =
    army.commander === null ? null : { type: 'unassignCommander', commander: army.commander }
  return [
    ...rows,
    {
      id: null,
      text: text.t(UI_TEXT.militaryPanelNoCommander),
      where: '',
      current: army.commander === null,
      command: none,
      refusal: none ? refusal(none) : null,
    },
  ]
}

/** "Army 1 of Leon", or "Rebels in Koskenmaa". */
export function armyTitle(game: GameState, text: Text, army: Army): string {
  const { t } = text
  return army.country === REBELS
    ? t(UI_TEXT.militaryRebelsTitle, { province: textProvinceName(text)(army.province) })
    : t(UI_TEXT.militaryArmyTitle, {
        number: army.number,
        country: countryName(game, text, army.country),
      })
}

export function commanderText(text: Text, rules: GameRules, game: GameState, c: Commander): string {
  const { t } = text
  return t(UI_TEXT.militaryCommander, {
    age: ageOf(rules, c, game.day),
    name: t(UI_TEXT.advisorName, {
      given: t(`advisorName.given.${c.given}`),
      family: t(`advisorName.family.${c.family}`),
    }),
    offense: c.offense,
    defense: c.defense,
  })
}

const goldAMonth = (text: Text, f: Fixed) =>
  text.t(UI_TEXT.militaryUpkeep, { gold: oneDecimal(text, f) })

/** A unit's own stats: "Attack 5 · Defense 5 · Mobility 5 · Morale 2". */
function regimentStats(rules: GameRules, unit: string, text: Text): string {
  const u = unitOf(rules, unit)
  const n = (f: Fixed) => strengthValue(text, f)
  return text.t(UI_TEXT.militaryRegimentStats, {
    attack: n(u.attack),
    defense: n(u.defense),
    mobility: n(u.mobility),
    morale: n(u.morale),
  })
}

/** The army's standing `stat`; its faction line goes by its own country's meters or faction. */
function armyStrength(
  game: GameState,
  rules: GameRules,
  army: Army,
  stat: 'attack' | 'defense',
  text: Text,
): StrengthView {
  const power = armyPower(game, rules, army, stat)
  const faction =
    army.country === REBELS ? '' : factionLineName(rules, army.country, `army.${stat}`, text)
  return {
    text: text.t(
      stat === 'attack' ? UI_TEXT.militaryStrengthAttack : UI_TEXT.militaryStrengthDefense,
      {
        value: strengthValue(text, power.total),
      },
    ),
    lines: strengthLines(text, power, faction),
  }
}

/** The army's view, or null when it is gone. `player` is the country whose armies show buttons. */
export function armyView(
  game: GameState,
  rules: GameRules,
  id: string,
  text: Text,
  player: string,
): ArmyView | null {
  const army = game.military.armies[id]
  if (!army) return null
  const { t } = text
  const max = army.regiments.length * rules.military.regimentSize
  const grouped = new Map<string, { count: number; soldiers: Fixed }>()
  for (const r of army.regiments) {
    const group = grouped.get(r.unit) ?? { count: 0, soldiers: 0 }
    grouped.set(r.unit, { count: group.count + 1, soldiers: group.soldiers + r.soldiers })
  }
  const commander =
    army.commander === null
      ? undefined
      : (game.military.commanders[army.country] ?? []).find((c) => c.id === army.commander)
  const here = Object.values(game.military.armies)
    .filter((a) => a.country === army.country && a.province === army.province)
    .reduce((sum, a) => sum + a.regiments.length, 0)
  const refusal = (command: MilitaryCommand) => {
    const problem = militaryCommandRefusal(game, rules, player, command)
    return problem === null ? null : militaryRefusalText(text, problem)
  }
  const rebels = army.country === REBELS
  return {
    id,
    title: armyTitle(game, text, army),
    province: army.province,
    battle: battleOf(game, id)?.id ?? null,
    whereText: whereText(game, rules, army, text),
    atSea: landingOf(game, id) !== null,
    soldiersText: t(UI_TEXT.militarySoldiers, {
      soldiers: whole(text, armySoldiers(army)),
      max: whole(text, max),
    }),
    morale: {
      text: t(UI_TEXT.militaryMorale, {
        value: oneDecimal(text, army.morale),
        max: oneDecimal(text, maxMorale(rules, army)),
      }),
      share: toNumber(moraleShare(rules, army)),
    },
    commander: commander
      ? { id: commander.id, text: commanderText(text, rules, game, commander) }
      : null,
    strength: {
      attack: armyStrength(game, rules, army, 'attack', text),
      defense: armyStrength(game, rules, army, 'defense', text),
    },
    regiments: [...grouped].map(([unit, g]) => ({
      text: t(UI_TEXT.militaryRegiments, { unit: unitName(text, unit), count: g.count }),
      soldiersText: whole(text, g.soldiers),
      statsText: regimentStats(rules, unit, text),
    })),
    siege: armySiege(game, rules, army)?.share ?? null,
    siegeNotes: siegeNotes(game, rules, army, text),
    upkeepText: rebels ? null : goldAMonth(text, armyUpkeep(rules, army)),
    supplyText:
      rebels || landingOf(game, id) !== null
        ? null
        : t(UI_TEXT.militarySupply, {
            count: here,
            limit: Math.max(1, supplyLimit(game, rules, army.country, army.province)),
          }),
    supplyNotes:
      rebels || landingOf(game, id) !== null
        ? []
        : researchNotes(game, rules, army.country, ['army.supplyLimit'], text),
    leaders: army.country === player ? leaderChoices(game, rules, army, text, refusal) : null,
    splitList:
      army.country === player
        ? army.regiments.map((r) => ({
            id: r.id,
            text: unitName(text, r.unit),
            soldiersText: whole(text, r.soldiers),
          }))
        : null,
    actions:
      army.country === player
        ? {
            split: refusal({ type: 'splitArmy', army: id }),
            merge: refusal({ type: 'mergeArmies', army: id }),
            stop: refusal({ type: 'stopArmy', army: id }),
            disband: refusal({ type: 'disbandArmy', army: id }),
          }
        : null,
  }
}

/**
 * "In Valdren", "In Valdren · marching to Hessmoor, 9 days", "In battle at Valdren, day 3" or "In Valdren ·
 * retreating to Hessmoor, 4 days".
 */
function whereText(game: GameState, rules: GameRules, army: Army, text: Text): string {
  const province = textProvinceName(text)
  const battle = battleOf(game, army.id)
  if (battle) {
    return text.t(UI_TEXT.militaryArmyInBattle, {
      province: province(battle.province),
      day: battle.day,
    })
  }
  const landing = landingOf(game, army.id)
  if (landing) {
    return text.plural(MILITARY_AT_SEA, daysToLand(rules, landing), {
      zone: province(army.province),
      province: province(landing.to),
    })
  }
  if (army.path.length === 0) {
    return text.t(UI_TEXT.militaryArmyIn, { province: province(army.province) })
  }
  const key = army.retreating ? MILITARY_RETREATING : MILITARY_MARCHING
  return text.plural(key, daysToArrive(game, rules, army), {
    province: province(army.province),
    to: province(army.path[army.path.length - 1]!),
  })
}

/**
 * A counter's tooltip, one line each: the army, its units, soldiers, morale, commander and what it's doing.
 * Null for an army that is gone.
 */
export function counterTooltip(
  game: GameState,
  rules: GameRules,
  id: string,
  text: Text,
): string[] | null {
  const army = game.military.armies[id]
  if (!army) return null
  const view = armyView(game, rules, id, text, army.country)!
  return [
    view.title,
    ...view.regiments.map((r) => r.text),
    text.t(UI_TEXT.militaryTooltipSoldiers, { soldiers: view.soldiersText }),
    text.t(UI_TEXT.militaryTooltipMorale, { morale: view.morale.text }),
    view.commander?.text ?? text.t(UI_TEXT.militaryPanelNoCommander),
    view.whereText,
  ]
}

/**
 * Every counter on the map: the armies by country then number, except that a battle's province shows its
 * attackers, then the battle's marker, then its defenders.
 */
export function counterViews(
  game: GameState,
  rules: GameRules,
  text: Text,
  selected: { army: string | null; battle: string | null },
): CounterView[] {
  const armyCounter = (army: Army): CounterView => ({
    kind: 'army',
    id: army.id,
    province: army.province,
    country: army.country,
    soldiersText: whole(text, armySoldiers(army)),
    morale: toNumber(moraleShare(rules, army)),
    siege: armySiege(game, rules, army)?.share ?? null,
    atSea: landingOf(game, army.id) !== null,
    selected: army.id === selected.army,
  })
  const battles = Object.values(game.military.battles).sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  )
  const fighting = new Set<string>()
  const battleCounters = battles.flatMap((battle): CounterView[] => {
    const side = (id: 'attacker' | 'defender') =>
      [
        ...battle[id].armies,
        ...battle.joining.filter((j) => j.side === id).map((j) => j.army),
      ].flatMap((army) => {
        const found = game.military.armies[army]
        if (!found || fighting.has(army)) return []
        fighting.add(army)
        return [armyCounter(found)]
      })
    return [
      ...side('attacker'),
      {
        kind: 'battle',
        id: battle.id,
        province: battle.province,
        selected: battle.id === selected.battle,
      },
      ...side('defender'),
    ]
  })
  const others = Object.values(game.military.armies)
    .filter((army) => !fighting.has(army.id))
    .sort((a, b) =>
      a.country === b.country ? a.number - b.number : a.country < b.country ? -1 : 1,
    )
    .map(armyCounter)
  return [...others, ...battleCounters]
}

/**
 * The siege `army`'s side runs where it stands, if it takes part (standing still, not retreating): its days,
 * the days needed and the share done, and whether a fortress makes it a siege rather than an occupation.
 */
function armySiege(
  game: GameState,
  rules: GameRules,
  army: Army,
): { days: number; needed: number; share: number; fortress: boolean } | null {
  const siege = game.provinces[army.province]?.siege
  if (!siege || army.retreating || army.path.length > 0 || army.country === REBELS) return null
  if (army.country !== siege.country && !onSameSide(game, army.country, siege.country)) {
    return null
  }
  const needed = siegeDays(game, rules, army.province, siege.country)
  return {
    days: siege.days,
    needed,
    share: Math.min(1, siege.days / needed),
    fortress: hasFortress(game, rules, army.province),
  }
}

/** The research notes for the fortress siege `army` takes part in; none for an occupation or no siege. */
function siegeNotes(game: GameState, rules: GameRules, army: Army, text: Text): string[] {
  return armySiege(game, rules, army)?.fortress
    ? siegeResearchNotes(game, rules, army.province, text)
    : []
}

/**
 * "Idle", "Marching to Hessmoor, 9 days", "In battle at Valdren", "Besieging Aidmir 12/60", "Occupying
 * Hengara 4/10" or "Retreating to Hessmoor, 4 days".
 */
function doingText(game: GameState, rules: GameRules, army: Army, text: Text): string {
  const province = textProvinceName(text)
  const battle = battleOf(game, army.id)
  if (battle) return text.t(UI_TEXT.militaryDoingBattle, { province: province(battle.province) })
  const landing = landingOf(game, army.id)
  if (landing) {
    return text.plural(MILITARY_DOING_LANDING, daysToLand(rules, landing), {
      province: province(landing.to),
    })
  }
  const siege = armySiege(game, rules, army)
  if (siege) {
    return text.t(siege.fortress ? UI_TEXT.militaryBesieging : UI_TEXT.militaryOccupying, {
      province: province(army.province),
      days: siege.days,
      needed: siege.needed,
    })
  }
  if (army.path.length === 0) return text.t(UI_TEXT.militaryIdle)
  const key = army.retreating ? MILITARY_DOING_RETREATING : MILITARY_DOING_MARCHING
  return text.plural(key, daysToArrive(game, rules, army), {
    to: province(army.path[army.path.length - 1]!),
  })
}

/** The player's Military panel. */
export function militaryPanelView(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
): MilitaryPanelView {
  const { t } = text
  const province = textProvinceName(text)
  const armies = armiesOf(game, player)
  const here = game.countries[player]!
  const roster = rules.military.rosters[rules.military.countryRoster[player] ?? ''] ?? []
  const refusal = (problem: Refusal | null) =>
    problem === null ? null : militaryRefusalText(text, problem)

  const training = new Map<
    string,
    { id: string; unit: string; province: string; days: number; count: number }
  >()
  for (const tr of game.military.training) {
    if (tr.country !== player) continue
    const key = `${tr.province}|${tr.unit}|${tr.daysLeft}`
    const group = training.get(key)
    if (group) group.count++
    else
      training.set(key, {
        id: tr.id,
        unit: tr.unit,
        province: tr.province,
        days: tr.daysLeft,
        count: 1,
      })
  }

  const mercenaryUnits = roster
    .map((id) => rules.military.units.find((u) => u.id === id))
    .filter((u): u is UnitRules => u !== undefined && mercenaryFor(player, u))

  const contracts: MilitaryPanelView['contracts'] = []
  for (const army of armies) {
    for (const r of army.regiments) {
      if (!r.mercenary) continue
      contracts.push({
        regiment: r.id,
        text: text.plural(MILITARY_CONTRACT_LEFT, r.mercenary.ends - game.day, {
          unit: unitName(text, r.unit),
          army: armyName(text, army),
        }),
        extendRefusal: refusal(
          militaryCommandRefusal(game, rules, player, { type: 'extendContract', regiment: r.id }),
        ),
      })
    }
  }

  return {
    war: warSectionView(game, rules, player, text),
    armies: armies.map((army) => ({
      id: army.id,
      title: armyName(text, army),
      strengthText: t(UI_TEXT.militaryStrength, {
        soldiers: whole(text, armySoldiers(army)),
        morale: t(UI_TEXT.militaryMoralePercent, {
          share: text.number(Math.round(toNumber(moraleShare(rules, army)) * 100), { decimals: 0 }),
        }),
      }),
      whereText: province(army.province),
      doingText: doingText(game, rules, army, text),
    })),
    training: [...training.values()].map((g) => ({
      id: g.id,
      province: g.province,
      text: text.plural(MILITARY_TRAINING, g.days, {
        province: province(g.province),
        unit: unitName(text, g.unit),
        regiments: g.count,
      }),
    })),
    commanders: (game.military.commanders[player] ?? []).map((c) => {
      const leads = armies.find((a) => a.commander === c.id)
      return {
        id: c.id,
        text: commanderText(text, rules, game, c),
        army: leads?.id ?? null,
        armyText: leads ? armyName(text, leads) : t(UI_TEXT.militaryUnassigned),
        assignTo: armies
          .filter((a) => a !== leads)
          .map((a) => ({ army: a.id, title: armyName(text, a) })),
      }
    }),
    candidates:
      game.player === player
        ? (game.military.candidates[player] ?? []).map((c) => ({
            id: c.id,
            text: commanderText(text, rules, game, c),
            salaryText: t(UI_TEXT.militarySalary, {
              gold: short(text, toNumber(commanderSalary(rules, c))),
            }),
          }))
        : [],
    mercenaries:
      mercenaryUnits.length === 0
        ? null
        : mercenaryUnits.map((u) => ({
            unit: u.id,
            name: unitName(text, u.id),
            costText: t(UI_TEXT.militaryMercenaryCost, {
              gold: short(text, toNumber(mercenaryCost(rules, u.id))),
              months: Math.round(u.mercenary!.days / MONTH_DAYS),
            }),
            refusal: refusal(mercenaryProblem(game, rules, player, u.id)),
          })),
    contracts,
    costs: {
      // Army upkeep and every hired commander's salary, assigned or not.
      upkeepText: t(UI_TEXT.militaryCostsUpkeep, {
        gold: oneDecimal(
          text,
          armies.reduce((sum, a) => sum + armyUpkeep(rules, a), 0) +
            (game.military.commanders[player] ?? []).reduce(
              (sum, c) => sum + commanderSalary(rules, c),
              0,
            ),
        ),
      }),
      equipmentText: t(UI_TEXT.militaryCostsEquipment, {
        equipment: whole(text, equipmentUpkeepOf(game, rules, player)),
      }),
      foodText: t(UI_TEXT.militaryCostsFood, {
        food: short(text, toNumber(soldierFood(game, rules, player) * MONTH_DAYS)),
      }),
      manpowerText: t(UI_TEXT.militaryCostsManpower, {
        pool: text.number(Math.floor(toNumber(here.manpowerPool)), { decimals: 0 }),
        max: text.number(here.manpower, { decimals: 0 }),
      }),
    },
  }
}

/**
 * The province's Recruit list: its country's roster but the mercenaries, in roster order. Null unless it
 * is the player's own province and not in revolt.
 */
export function recruitOptions(
  game: GameState,
  rules: GameRules,
  key: string,
  player: string,
  text: Text,
): RecruitOption[] | null {
  if (game.provinces[key]?.owner !== player || game.provinces[key]?.revolt) return null
  const { t } = text
  const roster = rules.military.rosters[rules.military.countryRoster[player] ?? ''] ?? []
  const separator = t(UI_TEXT.listSeparator)
  const tags = (list: readonly string[]) =>
    list.map((tag) => t(unitTagNameKey(tag))).join(separator)
  return roster
    .map((id) => rules.military.units.find((u) => u.id === id))
    .filter((u): u is UnitRules => u !== undefined && !mercenaryFor(player, u))
    .map((u) => {
      const cost = recruitCost(rules, player, u.id)
      const gold = short(text, toNumber(cost.gold))
      const lines = [
        t(UI_TEXT.militaryStats, {
          attack: short(text, toNumber(u.attack)),
          defense: short(text, toNumber(u.defense)),
          mobility: short(text, toNumber(u.mobility)),
          morale: short(text, toNumber(u.morale)),
        }),
        ...(u.shape === null ? [] : [t(unitShapeNameKey(u.shape))]),
        text.plural(MILITARY_TRAINS_IN, trainingDays(game, rules, key, u.id)),
        ...(u.equipmentUpkeepPerMonth > 0
          ? [
              t(UI_TEXT.militaryRecruitUpkeepEquipment, {
                equipment: short(text, toNumber(u.equipmentUpkeepPerMonth)),
              }),
            ]
          : []),
      ]
      if (u.strongAgainst.length > 0) {
        lines.push(t(UI_TEXT.militaryStrongAgainst, { list: tags(u.strongAgainst) }))
      }
      if (u.weakAgainst.length > 0) {
        lines.push(t(UI_TEXT.militaryWeakAgainst, { list: tags(u.weakAgainst) }))
      }
      lines.push(...researchNotes(game, rules, player, ['army.trainingTime'], text))
      const problem = recruitProblem(game, rules, player, key, u.id)
      return {
        unit: u.id,
        name: unitName(text, u.id),
        costText:
          cost.slaves > 0
            ? t(UI_TEXT.militaryRecruitCostSlaves, {
                gold,
                slaves: text.number(cost.slaves, { decimals: 0 }),
              })
            : cost.equipment > 0
              ? t(UI_TEXT.militaryRecruitCost, {
                  gold,
                  equipment: short(text, toNumber(cost.equipment)),
                })
              : t(UI_TEXT.militaryRecruitCostGold, { gold }),
        tooltip: lines.join('\n'),
        refusal: problem === null ? null : militaryRefusalText(text, problem),
      }
    })
}
