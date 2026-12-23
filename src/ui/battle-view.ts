import type { Text } from '../data/localization'
import {
  armySoldiers,
  ONE,
  REBELS,
  sideArmies,
  sideMorale,
  toNumber,
  type Battle,
  type BattleDay,
  type BattleSideId,
  type Commander,
  type Fixed,
  type GameRules,
  type GameState,
  type PowerBreakdown,
  type ArmyPower,
} from '../sim'
import { factionLineName } from './faction-text'
import { textProvinceName } from './event-view'
import { armyTitle, commanderText } from './military-view'
import { UI_TEXT } from './text-keys'
import { countryName } from './country-name'

// A battle as the left panel and the map marker's tooltip show it.

export interface BattleSideView {
  /** "Seirone", or "Rebels" */
  name: string
  /** "Attacking" or "Defending" */
  roleText: string
  armies: { id: string; title: string }[]
  /** "11,400" */
  soldiersText: string
  /** "Lost 600 today, 1,200 in all" */
  lostText: string
  morale: { text: string; share: number }
  /** "Lost 2.3 morale today"; null before the first day. */
  moraleLostText: string | null
  /** Where the morale lost today came from: the power ratio, then the enemy's extras when there are any. */
  moraleTooltip: string[]
  /** "Rolled 5: ×1.15"; null before the first day. */
  diceText: string | null
  /** "Power 84.2"; null before the first day. */
  powerText: string | null
  /** The power's causes, one per line: units, then each modifier that isn't 0, then the total. */
  powerLines: string[]
  /** Whether today's power carried a landing penalty: the power links the Landings article. */
  landing: boolean
  /** The side's best commander for the stat it uses, or "No commander". */
  commanderText: string
}

export interface BattleView {
  id: string
  /** "Battle of Koskenmaa" */
  title: string
  province: string
  /** "Day 3" */
  dayText: string
  attacker: BattleSideView
  defender: BattleSideView
}

const whole = (text: Text, f: Fixed) => text.number(Math.round(toNumber(f)), { decimals: 0 })

/** A number with as few decimals as it needs, up to `most`: "4", "84.2", "1.15". */
function trimmed(text: Text, f: Fixed, most: number): string {
  const n = toNumber(f)
  let decimals = 0
  while (decimals < most && Math.round(n * 10 ** decimals) !== n * 10 ** decimals) decimals++
  return text.number(n, { decimals })
}

/** A ratio as a signed whole percentage: "-15%", "+5%". */
const signedPercent = (text: Text, f: Fixed) =>
  `${text.number(Math.round(toNumber(f) * 100), { decimals: 0, signed: true })}%`

/** The side's name: its first army's country, or the rebels. */
function sideName(game: GameState, text: Text, country: string | undefined): string {
  if (country === undefined) return ''
  return country === REBELS ? text.t(UI_TEXT.militaryRebels) : countryName(game, text, country)
}

/** A side's power, cause by cause; `faction` names the player's faction line when the side has one. */
function powerLines(text: Text, p: PowerBreakdown, faction: string): string[] {
  const { t } = text
  const lines = [t(UI_TEXT.battleCauseUnits, { value: trimmed(text, p.units, 1) })]
  const percents: [Fixed, (percent: string) => string][] = [
    [p.terrain, (percent) => t(UI_TEXT.battleCauseTerrain, { percent })],
    [p.matchups, (percent) => t(UI_TEXT.battleCauseMatchups, { percent })],
    [p.heritage, (percent) => t(UI_TEXT.battleCauseHeritage, { percent })],
    [p.landing, (percent) => t(UI_TEXT.battleCauseLanding, { percent })],
    [p.morale, (percent) => t(UI_TEXT.battleCauseMorale, { percent })],
    [p.archers, (percent) => t(UI_TEXT.battleCauseArchers, { percent })],
    [p.trait, (percent) => t(UI_TEXT.battleCauseTrait, { percent })],
    [p.research, (percent) => t(UI_TEXT.battleCauseResearch, { percent })],
    [p.faction, (change) => t(UI_TEXT.factionLine, { name: faction, change })],
    [p.fortress, (percent) => t(UI_TEXT.battleCauseFortress, { percent })],
    [p.food, (percent) => t(UI_TEXT.battleCauseFood, { percent })],
    [p.equipment ?? 0, (percent) => t(UI_TEXT.battleCauseEquipment, { percent })],
  ]
  for (const [value, line] of percents) {
    if (value !== 0) lines.push(line(signedPercent(text, value)))
  }
  if (p.coalShort) lines.push(t(UI_TEXT.battleCoalShort))
  if (p.commander !== ONE) {
    lines.push(t(UI_TEXT.battleCauseCommander, { factor: trimmed(text, p.commander, 2) }))
  }
  if (p.dice !== ONE) {
    lines.push(t(UI_TEXT.battleCauseDice, { factor: trimmed(text, p.dice, 2) }))
  }
  lines.push(t(UI_TEXT.battleCauseTotal, { value: trimmed(text, p.total, 1) }))
  return lines
}

/**
 * An army's standing attack or defense, factor by factor, in the battle lines' words: no terrain, foe or
 * dice, its own commander last before the total.
 */
export function strengthLines(text: Text, s: ArmyPower, faction: string): string[] {
  return powerLines(
    text,
    {
      ...s,
      terrain: 0,
      matchups: 0,
      morale: 0,
      fortress: 0,
      landing: 0,
      dice: ONE,
    },
    faction,
  )
}

/** The standing value shown beside a total: "46.8". */
export const strengthValue = (text: Text, f: Fixed) => trimmed(text, f, 1)

function moraleTooltip(text: Text, day: BattleDay): string[] {
  const { t } = text
  const lines = [
    t(UI_TEXT.battleMoraleCausePower, {
      value: trimmed(text, day.moraleLost - day.moraleExtra, 1),
    }),
  ]
  if (day.moraleExtra !== 0) {
    lines.push(t(UI_TEXT.battleMoraleCauseExtra, { value: trimmed(text, day.moraleExtra, 1) }))
  }
  return lines
}

/** The side's commander with the most points in the stat it fights with (the first on a tie). */
function bestCommander(game: GameState, battle: Battle, side: BattleSideId): Commander | undefined {
  const stat = side === 'attacker' ? 'offense' : 'defense'
  let best: Commander | undefined
  for (const army of sideArmies(game, battle, side)) {
    if (army.commander === null) continue
    const found = (game.military.commanders[army.country] ?? []).find(
      (c) => c.id === army.commander,
    )
    if (found && (best === undefined || found[stat] > best[stat])) best = found
  }
  return best
}

/**
 * What the side's faction line goes by: each of its countries' meters or faction ("Balance of Power"), once
 * each; the rebels have none.
 */
function sideFactionName(
  game: GameState,
  rules: GameRules,
  battle: Battle,
  side: BattleSideId,
  stat: string,
  text: Text,
): string {
  const countries = new Set(
    sideArmies(game, battle, side)
      .map((a) => a.country)
      .filter((c) => c !== REBELS),
  )
  const names = new Set(
    [...countries].map((c) => factionLineName(rules, c, stat, text)).filter((n) => n !== ''),
  )
  return [...names].join(text.t(UI_TEXT.listSeparator))
}

function sideView(
  game: GameState,
  rules: GameRules,
  battle: Battle,
  side: BattleSideId,
  text: Text,
): BattleSideView {
  const { t } = text
  const armies = sideArmies(game, battle, side)
  const { morale, max } = sideMorale(game, rules, battle, side)
  const today = battle.last?.[side] ?? null
  const commander = bestCommander(game, battle, side)
  return {
    name: sideName(game, text, armies[0]?.country),
    roleText: t(side === 'attacker' ? UI_TEXT.battleAttacking : UI_TEXT.battleDefending),
    armies: armies.map((a) => ({ id: a.id, title: armyTitle(game, text, a) })),
    soldiersText: whole(
      text,
      armies.reduce((sum, a) => sum + armySoldiers(a), 0),
    ),
    lostText: t(UI_TEXT.battleLost, {
      today: whole(text, today?.lost ?? 0),
      total: whole(text, battle[side].lost),
    }),
    morale: {
      text: t(UI_TEXT.militaryMorale, {
        value: text.number(toNumber(morale), { decimals: 1 }),
        max: text.number(toNumber(max), { decimals: 1 }),
      }),
      share: max === 0 ? 0 : toNumber(morale) / toNumber(max),
    },
    moraleLostText:
      today === null
        ? null
        : t(UI_TEXT.battleMoraleLost, { value: trimmed(text, today.moraleLost, 1) }),
    moraleTooltip: today === null ? [] : moraleTooltip(text, today),
    diceText:
      today === null
        ? null
        : t(UI_TEXT.battleRolled, { roll: today.roll, factor: trimmed(text, today.power.dice, 2) }),
    powerText:
      today === null
        ? null
        : t(UI_TEXT.battlePower, { power: trimmed(text, today.power.total, 1) }),
    powerLines:
      today === null
        ? []
        : powerLines(
            text,
            today.power,
            sideFactionName(
              game,
              rules,
              battle,
              side,
              side === 'attacker' ? 'army.attack' : 'army.defense',
              text,
            ),
          ),
    landing: today !== null && today.power.landing !== 0,
    commanderText: commander
      ? commanderText(text, rules, game, commander)
      : t(UI_TEXT.militaryPanelNoCommander),
  }
}

const battleTitle = (text: Text, battle: Battle) =>
  text.t(UI_TEXT.battleTitle, { province: textProvinceName(text)(battle.province) })

/** The battle's view, or null for one that is over. */
export function battleView(
  game: GameState,
  rules: GameRules,
  id: string,
  text: Text,
): BattleView | null {
  const battle = game.military.battles[id]
  if (!battle) return null
  return {
    id,
    title: battleTitle(text, battle),
    province: battle.province,
    dayText: text.t(UI_TEXT.battleDay, { day: battle.day }),
    attacker: sideView(game, rules, battle, 'attacker', text),
    defender: sideView(game, rules, battle, 'defender', text),
  }
}

/** The marker's tooltip: the title, the day, and each side's name, soldiers and morale. Null for a battle that is over. */
export function battleTooltip(
  game: GameState,
  rules: GameRules,
  id: string,
  text: Text,
): string[] | null {
  const view = battleView(game, rules, id, text)
  if (!view) return null
  const line = (side: BattleSideView) =>
    text.t(UI_TEXT.battleTooltipSide, {
      name: side.name,
      soldiers: side.soldiersText,
      morale: text.t(UI_TEXT.militaryMoralePercent, {
        share: text.number(Math.round(side.morale.share * 100), { decimals: 0 }),
      }),
    })
  return [view.title, view.dayText, line(view.attacker), line(view.defender)]
}
