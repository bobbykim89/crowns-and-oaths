import { formatGameDate, type Text } from '../data/localization'
import {
  commandRefusal,
  fromDayNumber,
  leaderOf,
  offerCost,
  peacePoints,
  owedPeace,
  otherSideOf,
  peaceAnswer,
  pointsFor,
  provinceCost,
  ransomOf,
  sideIn,
  takeable,
  toNumber,
  warById,
  warPoints,
  warsOf,
  wholePoints,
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

export interface WarRowView {
  /** The war's id, for the peace dialog. */
  war: string
  /** "Leon, Mercia against Aidmir, Ipiron". */
  sidesText: string
  /** "War points +58", from the player's side. */
  pointsText: string
  /** Occupied, battles, total; one per line. */
  pointsTooltip: string[]
  /** "War support: Seirone 72 · Muberk 45": both leaders', ours first. */
  supportText: string
  /** The player's last change by cause, the ones that moved it, one per line ("Time -0.5"). */
  supportTooltip: string[]
  /** Make peace for a side's leader, Separate peace for anyone else. */
  action: 'peace' | 'separate'
  /** Null when the action may be taken, else its greyed reason. */
  actionRefusal: string | null
}

export interface WarSectionView {
  /** Each war the player fights, in the order they began. */
  wars: WarRowView[]
  /** "Truce with Aidmir until 1 March 154", one per truce the player is under. */
  truces: string[]
}

export interface PeaceDialogView {
  pointsText: string
  /** "Their war support: 45": the enemy leader's. */
  supportText: string
  /** The enemy capitulated and the player owes terms: the dialog can't be closed. */
  locked: boolean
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

/** A support value as shown: whole points, rounded down. */
const supportOf = (game: GameState, country: string) =>
  wholePoints(game.countries[country]?.support.value ?? 0)

/** Last 1st's change to `player`'s support, one line per cause that moved it. */
function supportCauses(game: GameState, text: Text, player: string): string[] {
  const last = game.countries[player]?.support.last
  if (!last) return []
  const causes = [
    [UI_TEXT.warSupportTime, last.time],
    [UI_TEXT.warSupportCasualties, last.casualties],
    [UI_TEXT.warSupportOccupation, last.occupation],
    [UI_TEXT.warSupportBattles, last.battles],
    [UI_TEXT.warSupportPeace, last.peace],
  ] as const
  return causes
    .filter(([, value]) => value !== 0)
    .map(([key, value]) => {
      const points = toNumber(value)
      const decimals = Number.isInteger(points) ? 0 : 1
      return text.t(key, { change: text.number(points, { decimals, signed: true }) })
    })
}

/** "Leon, Mercia": the countries' names in a list. */
const namesOf = (game: GameState, text: Text, list: readonly string[]) =>
  list.map((c) => countryName(game, text, c)).join(text.t(UI_TEXT.listSeparator))

/** One line per truce `country` is under: "Truce with Aidmir until 1 March 154". */
export function truceLines(
  game: GameState,
  rules: GameRules,
  text: Text,
  country: string,
): string[] {
  return game.war.truces
    .filter((tr) => tr.a === country || tr.b === country)
    .map((tr) =>
      text.t(UI_TEXT.warTruceWith, {
        country: countryName(game, text, tr.a === country ? tr.b : tr.a),
        date: formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, tr.until)),
      }),
    )
}

/** One line per war `country` fights: "At war with Aidmir, beside Eccitia". */
export function warLines(game: GameState, text: Text, country: string): string[] {
  return warsOf(game, country).map((war) => {
    const side = sideIn(war, country)!
    const enemies = namesOf(game, text, war.sides[otherSideOf(side)])
    const allies = war.sides[side].filter((c) => c !== country)
    return allies.length === 0
      ? text.t(UI_TEXT.diplomacyAtWarWith, { enemies })
      : text.t(UI_TEXT.diplomacyAtWarBeside, { enemies, allies: namesOf(game, text, allies) })
  })
}

/** The war section of the Military panel: each of the player's wars, and its truces. */
export function warSectionView(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
): WarSectionView {
  const { t } = text
  const wars = warsOf(game, player).map((war): WarRowView => {
    const side = sideIn(war, player)!
    const points = warPoints(game, rules, war)
    const sign = side === 'attackers' ? 1 : -1
    const leads = player === war.attacker || player === war.defender
    // White peace is always possible, so a side's leader may always open the dialog.
    const refusal = leads
      ? null
      : commandRefusal(game, rules, player, { type: 'separatePeace', war: war.id })
    return {
      war: war.id,
      sidesText: t(UI_TEXT.warSides, {
        ours: namesOf(game, text, war.sides[side]),
        theirs: namesOf(game, text, war.sides[otherSideOf(side)]),
      }),
      pointsText: t(UI_TEXT.warPoints, { points: signedWhole(text, sign * points.total) }),
      pointsTooltip: [
        t(UI_TEXT.warPointsOccupied, { points: signedWhole(text, sign * points.occupied) }),
        t(UI_TEXT.warPointsBattles, { points: signedWhole(text, sign * points.battles) }),
        t(UI_TEXT.warPointsTotal, { points: signedWhole(text, sign * points.total) }),
      ],
      supportText: t(UI_TEXT.warSupport, {
        ours: countryName(game, text, leaderOf(war, side)),
        ourSupport: supportOf(game, leaderOf(war, side)),
        theirs: countryName(game, text, leaderOf(war, otherSideOf(side))),
        theirSupport: supportOf(game, leaderOf(war, otherSideOf(side))),
      }),
      supportTooltip: supportCauses(game, text, player),
      action: leads ? 'peace' : 'separate',
      actionRefusal: refusal === null ? null : refusalText(text, refusal, rules.calendar),
    }
  })
  return { wars, truces: truceLines(game, rules, text, player) }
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
  // A capitulated enemy gives 100 to spend, whatever the war points.
  const points = war && side ? peacePoints(game, rules, war, side) : 0
  const costPoints = (value: Fixed) => t(UI_TEXT.warCostPoints, { cost: wholePoints(value) })
  const captives = war && side ? war.captives.filter((c) => sideIn(war, c.country) === side) : []

  const provinces = (war && side ? takeable(game, rules, war, side) : []).map((key) => ({
    key,
    name: t(`province.${key}.name`),
    costText: costPoints(war ? provinceCost(game, rules, war, key) : 0),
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
      case 'lowSupport':
        return t(UI_TEXT.warFactorLowSupport, { change })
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
  const owed = owedPeace(game)
  return {
    pointsText: t(UI_TEXT.warPoints, { points: signedWhole(text, points) }),
    supportText: t(UI_TEXT.warTheirSupport, {
      support: war && side ? supportOf(game, leaderOf(war, otherSideOf(side))) : 0,
    }),
    locked: owed !== null && owed.id === offer.war,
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
    noTermsRefusal: noTerms,
  }
}

export interface WarBoxLine {
  war: string
  /** The enemy leader's map color. */
  color: number
  /** The enemy leader's name. */
  name: string
  /** The player's side's points, signed: "+34". */
  pointsText: string
  /** 'up' above 0, 'down' below, 'even' at 0. */
  trend: 'up' | 'down' | 'even'
  /** "Support 72 / 45": the player's side's leader, then the enemy's. */
  supportText: string
  /** True when clicking opens the peace dialog: the player leads their side. */
  opensPeace: boolean
}

export interface WarBoxView {
  lines: WarBoxLine[]
  /** "+2 more" past the three shown; null when every war shows. */
  moreText: string | null
}

/** How many wars the box shows. */
const BOX_LINES = 3

/** The war-points box under the date: null at peace; else the player's wars with the most points either way. */
export function warBoxView(
  game: GameState,
  rules: GameRules,
  colors: ReadonlyMap<string, number>,
  player: string,
  text: Text,
): WarBoxView | null {
  const wars = warsOf(game, player)
  if (wars.length === 0) return null
  const all = wars.map((war) => {
    const side = sideIn(war, player)!
    const enemy = leaderOf(war, otherSideOf(side))
    const points = pointsFor(game, rules, war, side)
    const line: WarBoxLine = {
      war: war.id,
      color: colors.get(enemy) ?? 0,
      name: countryName(game, text, enemy),
      pointsText: signedWhole(text, points),
      trend: points > 0 ? 'up' : points < 0 ? 'down' : 'even',
      supportText: text.t(UI_TEXT.warBoxSupport, {
        ours: supportOf(game, leaderOf(war, side)),
        theirs: supportOf(game, enemy),
      }),
      opensPeace: player === war.attacker || player === war.defender,
    }
    return { line, size: Math.abs(points) }
  })
  // The largest first; the sort keeps the wars' order among equals.
  const shown = [...all].sort((a, b) => b.size - a.size).slice(0, BOX_LINES)
  const more = all.length - shown.length
  return {
    lines: shown.map((x) => x.line),
    moreText: more > 0 ? text.t(UI_TEXT.warBoxMore, { count: more }) : null,
  }
}
