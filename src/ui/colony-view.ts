import type { Text } from '../data/localization'
import {
  bordersLand,
  colonyCommandCost,
  colonyCommandRefusal,
  coveringMeter,
  exploreProblem,
  isColony,
  monthsToDays,
  nativeLand,
  toNumber,
  type ColonyCommand,
  type GameRules,
  type GameState,
} from '../sim'
import { refusalText } from './event-view'
import { COLONY_EXPLORING, COLONY_MONTHS, COLONY_SETTLING, UI_TEXT } from './text-keys'

// The province panel's colony part: for the player whose faction colonizes (Leon), a colony's line with its
// bond, or native land's Explore or Settle with its cost; for any player, Settle on land beside it that broke
// away; and how far a site has come.

export interface ColonyView {
  /** Which heading the section takes: Colonization, or Settling for land that broke away. */
  heading: 'colony' | 'settle'
  /** "Colony · Bond with Colonies 60" for one of the player's colonies; else null. */
  line: string | null
  /** Explore or Settle, with its cost and why it can't be given now (null when it can). */
  action: { label: string; cost: string; command: ColonyCommand; refusal: string | null } | null
  /** How far the site has come: the months left, or the natives' answer. */
  status: string | null
}

/** The colony part of `province`'s panel for `player`, or null when it has none. */
export function colonyView(
  game: GameState,
  rules: GameRules,
  text: Text,
  player: string,
  province: string,
): ColonyView | null {
  const { t } = text
  const here = game.provinces[province]
  if (!here) return null
  if (here.owner === player) {
    const meter = coveringMeter(rules, player)
    if (!meter || !isColony(game, rules, province)) return null
    const value = game.factions[player]?.meters[meter.id]?.value ?? 0
    return {
      heading: 'colony',
      line: t(UI_TEXT.colonyLine, {
        meter: t(`meter.${meter.id}.name`),
        value: text.number(Math.round(toNumber(value)), { decimals: 0 }),
      }),
      action: null,
      status: null,
    }
  }
  const site = game.colonization[province]
  const action = (command: ColonyCommand): NonNullable<ColonyView['action']> => {
    const cost = colonyCommandCost(game, rules, command)
    const refusal = colonyCommandRefusal(game, rules, player, command)
    const amounts = {
      gold: text.number(toNumber(cost.gold), { decimals: 0 }),
      food: text.number(toNumber(cost.food), { decimals: 0 }),
      manpower: text.number(cost.manpower, { decimals: 0 }),
      months: text.plural(COLONY_MONTHS, cost.months),
    }
    return {
      label: t(command.type === 'explore' ? UI_TEXT.colonyExplore : UI_TEXT.colonySettle),
      cost: t(cost.manpower > 0 ? UI_TEXT.colonyCostManpower : UI_TEXT.colonyCost, amounts),
      command,
      refusal: refusal === null ? null : refusalText(text, refusal),
    }
  }
  // Land that broke away: Settle for a neighbour (refused while another settles it), else how far its own has come.
  if (here.owner === null && rules.factions.colonization && !nativeLand(rules, province)) {
    if (site?.country === player) {
      const months = siteMonthsLeft(game, rules, site.until ?? game.day)
      return {
        heading: 'settle',
        line: null,
        status: text.plural(COLONY_SETTLING, months),
        action: null,
      }
    }
    if (!bordersLand(game, rules, player, province)) return null
    return {
      heading: 'settle',
      line: null,
      status: null,
      action: action({ type: 'settle', province }),
    }
  }
  if (site && site.country !== player) return null
  if (!site) {
    if (exploreProblem(game, rules, player, province) !== null) return null
    return {
      heading: 'colony',
      line: null,
      status: null,
      action: action({ type: 'explore', province }),
    }
  }
  if (site.stage === 'explored') {
    const answer = {
      welcome: UI_TEXT.colonyWelcome,
      trade: UI_TEXT.colonyTrade,
      resist: UI_TEXT.colonyResist,
    }[site.response!]
    return {
      heading: 'colony',
      line: null,
      status: t(answer),
      action: action({ type: 'settle', province }),
    }
  }
  const months = siteMonthsLeft(game, rules, site.until ?? game.day)
  const key = site.stage === 'exploring' ? COLONY_EXPLORING : COLONY_SETTLING
  return { heading: 'colony', line: null, status: text.plural(key, months), action: null }
}

/**
 * The fewest whole months whose days (as an order counts them) cover the days until `until`, at least 1: an
 * order of 6 months shows 6, never "0 months" while a day is left.
 */
export function siteMonthsLeft(game: GameState, rules: GameRules, until: number): number {
  const days = Math.max(0, until - game.day)
  let months = 1
  while (monthsToDays(rules, months) < days) months++
  return months
}
