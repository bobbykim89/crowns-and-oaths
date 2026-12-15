import type { Text } from '../data/localization'
import {
  commandRefusal,
  isStalemate,
  offerCost,
  otherSideOf,
  peaceAnswer,
  pointsFor,
  provinceValue,
  ransomOf,
  sideIn,
  takeable,
  toNumber,
  warById,
  warPoints,
  warsOf,
  wholePoints,
  type War,
  type Fixed,
  type GameRules,
  type GameState,
  type PeaceOffer,
  type PeaceTermId,
} from '../sim'
import { refusalText } from './event-view'
import { peaceTermKey, UI_TEXT } from './text-keys'
import { countryName } from './country-name'

// The Military panel's war section and the peace dialog, worked out from the game state as plain strings.

export interface WarSectionView {
  /** The war's id, for the peace dialog. */
  war: string
  /** "Leon, Mercia against Aidmir, Ipiron". */
  sidesText: string
  /** "War points +58". */
  pointsText: string
  /** Occupied, battles, total; one per line. */
  pointsTooltip: string[]
  /** Null when peace may be offered, else its greyed reason ("Needs 50 war points or a stalemate"). */
  peaceRefusal: string | null
}

export interface PeaceDialogView {
  pointsText: string
  provinces: { key: string; name: string; costText: string }[]
  terms: { id: PeaceTermId; name: string; costText: string; refusal: string | null }[]
  /** "Cost 34 of 58". */
  costText: string
  /** "Will accept (+9)" or "Won't accept (-6)"; the factors and the soldiers in the tooltip. */
  verdict: string
  verdictTooltip: string[]
  /** The offer's refusal, or null. */
  refusal: string | null
  /** Greyed until a stalemate. */
  noTermsRefusal: string | null
}

const TERMS: readonly PeaceTermId[] = [
  'reparations',
  'guaranteedTrade',
  'humiliation',
  'returnCaptives',
]

const signedWhole = (text: Text, value: Fixed) =>
  text.number(wholePoints(value), { decimals: 0, signed: true })

/** "Needs 50 war points or a stalemate" until peace opens for `player` in `war`, else null. */
function peaceClosed(
  game: GameState,
  rules: GameRules,
  war: War,
  player: string,
  text: Text,
): string | null {
  const { opensAt } = rules.military.war.peace
  const side = sideIn(war, player)
  if (side === null) return null
  if (pointsFor(game, rules, war, side) >= opensAt || isStalemate(game, rules, war)) return null
  return text.t(UI_TEXT.warNotOpen, { points: String(wholePoints(opensAt)) })
}

/** The war section of the Military panel, or null when `player` isn't at war. */
export function warSectionView(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
): WarSectionView | null {
  const war = warsOf(game, player)[0]
  const side = war ? sideIn(war, player) : null
  if (!war || side === null) return null
  const { t } = text
  const names = (list: readonly string[]) =>
    list.map((c) => countryName(game, text, c)).join(t(UI_TEXT.listSeparator))
  const points = warPoints(game, rules, war)
  const sign = side === 'attackers' ? 1 : -1
  return {
    war: war.id,
    sidesText: t(UI_TEXT.warSides, {
      ours: names(war.sides[side]),
      theirs: names(war.sides[otherSideOf(side)]),
    }),
    pointsText: t(UI_TEXT.warPoints, { points: signedWhole(text, sign * points.total) }),
    pointsTooltip: [
      t(UI_TEXT.warPointsOccupied, { points: signedWhole(text, sign * points.occupied) }),
      t(UI_TEXT.warPointsBattles, { points: signedWhole(text, sign * points.battles) }),
      t(UI_TEXT.warPointsTotal, { points: signedWhole(text, sign * points.total) }),
    ],
    peaceRefusal: peaceClosed(game, rules, war, player, text),
  }
}

/** The peace dialog for `offer`: what may be taken, what each costs, and whether they'd sign. */
export function peaceDialogView(
  game: GameState,
  rules: GameRules,
  player: string,
  offer: PeaceOffer,
  text: Text,
): PeaceDialogView {
  const { t } = text
  const { terms: termRules } = rules.military.war
  const war = warById(game, offer.war)
  const side = war ? sideIn(war, player) : null
  const points = war && side ? pointsFor(game, rules, war, side) : 0
  const costPoints = (value: Fixed) => t(UI_TEXT.warCostPoints, { cost: wholePoints(value) })
  const captives = war && side ? war.captives.filter((c) => sideIn(war, c.country) === side) : []

  const provinces = (war && side ? takeable(game, rules, war, side) : []).map((key) => ({
    key,
    name: t(`province.${key}.name`),
    costText: costPoints(war ? provinceValue(game, rules, war, key) : 0),
  }))

  const terms = TERMS.map((id) => {
    const name = t(peaceTermKey(id))
    switch (id) {
      case 'returnCaptives':
        return {
          id,
          name,
          costText: t(UI_TEXT.warRansom, {
            gold: text.number(toNumber(ransomOf(rules, captives)), { decimals: 0 }),
          }),
          refusal: captives.length === 0 ? t(UI_TEXT.warNoCaptives) : null,
        }
      default:
        return { id, name, costText: costPoints(termRules[id].cost), refusal: null }
    }
  })

  const answer = peaceAnswer(game, rules, player, offer)
  const soldiers = (value: Fixed) => text.number(Math.round(toNumber(value)), { decimals: 0 })
  const verdictTooltip = answer.factors.map(({ factor, value }) => {
    const change = signedWhole(text, value)
    switch (factor) {
      case 'warPoints':
        return t(UI_TEXT.warPoints, { points: change })
      case 'terms':
        // Minus the cost as the cost line shows it, so the two agree.
        return t(UI_TEXT.warFactorTerms, {
          change: text.number(0 - wholePoints(-value), { decimals: 0, signed: true }),
        })
      case 'armiesStand':
        return t(UI_TEXT.warFactorArmiesStand, {
          change,
          theirs: soldiers(answer.soldiers.theirs),
          ours: soldiers(answer.soldiers.ours),
        })
      case 'capitalHeld':
        return t(UI_TEXT.warFactorCapitalHeld, { change })
    }
  })
  if (answer.accepts && answer.how === 'capitulation') {
    verdictTooltip.push(t(UI_TEXT.warCapitulates))
  } else if (answer.accepts && answer.how === 'stalemate') {
    verdictTooltip.push(t(UI_TEXT.warStalled))
  }

  const refusalOf = (o: PeaceOffer) => {
    const refusal = commandRefusal(game, rules, player, { type: 'offerPeace', ...o })
    return refusal === null ? null : refusalText(text, refusal)
  }
  const noTerms = refusalOf({ war: offer.war, provinces: [], terms: [] })
  return {
    pointsText: t(UI_TEXT.warPoints, { points: signedWhole(text, points) }),
    provinces,
    terms,
    costText: t(UI_TEXT.warCostOf, {
      cost: wholePoints(offerCost(game, rules, offer)),
      points: Math.max(0, wholePoints(points)),
    }),
    verdict: t(answer.accepts ? UI_TEXT.diplomacyWillAccept : UI_TEXT.diplomacyWontAccept, {
      total: signedWhole(text, answer.total),
    }),
    verdictTooltip,
    refusal: refusalOf(offer),
    noTermsRefusal:
      noTerms ?? (war && isStalemate(game, rules, war) ? null : t(UI_TEXT.warNeedsStalemate)),
  }
}
