import { formatGameDate, type Text } from '../data/localization'
import {
  atWar,
  acceptance,
  baselineOf,
  baseProfileOf,
  claimCost,
  fromDayNumber,
  hasClaim,
  improveBlockedUntil,
  oldClaim,
  monthsToDays,
  warSides,
  commandRefusal,
  hasTreaty,
  isDormant,
  isFederation,
  oneTimeCost,
  pairKey,
  powerGain,
  relationOf,
  stageOf,
  toNumber,
  TREATY_KINDS,
  wholePoints,
  type Command,
  type Fixed,
  type GameRules,
  type GameState,
  type ProposedTreaty,
  type TreatyKind,
} from '../sim'
import type { StatView, TooltipRow } from './economy-view'
import { refusalText } from './event-view'
import { roundToTotal } from './round-to-total'
import {
  attitudeFactorKey,
  breakKey,
  CLAIM_JUSTIFYING,
  factorKey,
  proposeKey,
  UI_TEXT,
} from './text-keys'
import { heritageView, type HeritageView } from './heritage-view'
import { countryName as styledName } from './country-name'
import { truceLines, warLines } from './war-view'

// The Diplomacy panel and the top bar's diplomatic power, worked out from the game state as plain strings.

export interface DiplomacyRow {
  country: string
  name: string
  /** Whole points. */
  relation: number
  arrow: 'up' | 'down' | null
  /** Treaty names joined by " · " ("Embassy · Customs union", "Embassy · Federation", "Embargo"); '' for none. */
  treaties: string
}

export interface DiplomacyAction {
  label: string
  command: Command
  /** The reason it can't be used, or null. */
  disabled: string | null
  /** A proposal's answer, shown beside it: "Will accept (+14)"; null for other actions. */
  verdict: string | null
  /** Lines joined by "\n": the cost, then for a proposal each factor and the verdict, then the reason. */
  tooltip: string
  testId: string
}

export interface DiplomacyDetail {
  country: string
  name: string
  /** "Relationship 72 (baseline 70)". */
  relation: string
  /** "Drifting back to 70: -1 a month", "Improving: +0.25 a day", or '' at the baseline. */
  drift: string
  /** "Claim until 12 Mar 154", "Justifying: 4 months left", "Old claim: land we held", "Historical claim", or ''. */
  claim: string
  /**
   * The country's claim on the player: "Claim on us until 12 Mar 199", "Justifying a claim on us", "They hold an
   * old claim on us", or ''.
   */
  theirClaim: string
  /** "Insulted: they can't make up until 1 Mar 196" while the player's insult blocks them, or ''. */
  insulted: string
  /** "Aims: Expanding" and the stage's sentence, for an AI country whose profile has stages; else null. */
  stage: { name: string; description: string } | null
  /** "At war with Aidmir, beside Eccitia", one per war it fights. */
  wars: readonly string[]
  /** "Truce with Leon until 1 March 154", one per truce. */
  truces: readonly string[]
  /** "Alliance with Muberk", one per treaty it holds with a country other than the player; no embassies or embargoes. */
  treaties: readonly string[]
  /** The country's heritage, or null for none. */
  heritage: HeritageView | null
  actions: readonly DiplomacyAction[]
}

export interface DiplomacyView {
  /** "64/100 (+0.6 a day)". */
  power: string
  rows: readonly DiplomacyRow[]
  selected: DiplomacyDetail | null
}

const ARTICLE = 'diplomacy'

/** Treaties shown by name in a row, after the embassy; the Federation stands for its pact and union. */
const LISTED: readonly TreatyKind[] = TREATY_KINDS.filter((k) => k !== 'embassy')

/** Defensive pacts and customs unions between Federation members: neither proposed nor broken. */
const comesWithFederation = (game: GameState, a: string, b: string, kind: TreatyKind) =>
  (kind === 'defensivePact' || kind === 'customsUnion') && isFederation(game, a, b)

/** A power amount without needless decimals: "30", "37.5". */
const amount = (text: Text, value: Fixed) => {
  const n = toNumber(value)
  return text.number(n, { decimals: Number.isInteger(n) ? 0 : 1 })
}

/** The day's power: each cause as a tooltip row, rounded to add up to the shown net. */
function powerRows(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
): { rows: TooltipRow[]; net: number } {
  const { t } = text
  const gain = powerGain(game, rules, player)
  const running = game.diplomacy.actions.filter((a) => a.from === player).length
  const embassies = game.diplomacy.treaties.filter(
    (tr) => tr.kind === 'embassy' && tr.from === player,
  ).length
  const lines: [string, Fixed][] = [
    [t(UI_TEXT.diplomacyBase), gain.base],
    [t(UI_TEXT.diplomacyRuler), gain.ruler],
    [t('advisor.exterior.name'), gain.advisor],
    [t(UI_TEXT.diplomacyEmbassies, { count: embassies }), gain.embassies],
    [t(UI_TEXT.diplomacyActions), -rules.diplomacy.action.powerPerDay * running],
  ]
  const kept = lines.filter(([, v]) => v !== 0)
  const rounded = roundToTotal(
    kept.map(([, v]) => toNumber(v)),
    1,
  )
  const signed = (n: number) => text.number(n, { decimals: 1, signed: true })
  return {
    rows: kept.map(([label], i) => ({ label, value: signed(rounded[i]!) })),
    net: rounded.reduce((sum, v) => sum + v, 0),
  }
}

/** The top bar's diplomatic power: "Diplomacy 64/100", the day's net change and its causes. */
export function diplomacyStat(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
): StatView {
  const here = game.countries[player]
  if (!here) throw new Error(`no country "${player}"`)
  const { t } = text
  const cap = wholePoints(rules.diplomacy.power.cap)
  const { rows, net } = powerRows(game, rules, player, text)
  const shown = Math.round(net * 10) / 10
  const change = text.number(shown, { decimals: 1, signed: true })
  return {
    id: 'diplomacy',
    text: t(UI_TEXT.diplomacyStat, { value: wholePoints(here.diplomaticPower), cap }),
    change,
    direction: shown > 0 ? 'up' : shown < 0 ? 'down' : 'none',
    greyed: false,
    breakdown: {
      title: t(UI_TEXT.diplomacyPowerTitle),
      rows,
      notes: [t(UI_TEXT.diplomacyCapNote, { cap })],
      article: ARTICLE,
    },
  }
}

/** Every other country's relationship with the player in whole points, for the map. */
export function relationShades(
  game: GameState,
  rules: GameRules,
  player: string,
): ReadonlyMap<string, number> {
  return new Map(
    rules.countries
      .filter((c) => c !== player && game.countries[c] && !isDormant(game, rules, c))
      .map((c) => [c, wholePoints(relationOf(game, player, c))]),
  )
}

/** What the map's relationship shades read, as a string: it changes only when a whole point does. */
export function relationSignature(game: GameState, rules: GameRules, player: string): string {
  return [...relationShades(game, rules, player)].map(([c, v]) => `${c}:${v}`).join(',')
}

/** The Diplomacy panel for `player`: power, every other country, and the one selected. */
export function diplomacyView(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  selected: string | null,
): DiplomacyView {
  const here = game.countries[player]
  if (!here) throw new Error(`no country "${player}"`)
  const { t } = text
  const countryName = (c: string) => styledName(game, text, c)
  const others = rules.countries.filter(
    (c) => c !== player && game.countries[c] && !isDormant(game, rules, c),
  )

  const treatyNames = (c: string): string => {
    const names: string[] = []
    if (hasTreaty(game, rules, 'embassy', player, c)) names.push(t('treaty.embassy.name'))
    if (isFederation(game, player, c)) names.push(t(UI_TEXT.diplomacyInFederation))
    for (const kind of LISTED) {
      if (comesWithFederation(game, player, c, kind)) continue
      if (hasTreaty(game, rules, kind, player, c)) names.push(t(`treaty.${kind}.name`))
    }
    if (hasTreaty(game, rules, 'embargo', player, c)) names.push(t('treaty.embargo.name'))
    return names.join(' · ')
  }

  const running = (c: string) =>
    game.diplomacy.actions.find((a) => a.from === player && a.to === c) ?? null

  const rows = others
    .map((c): DiplomacyRow => ({
      country: c,
      name: countryName(c),
      relation: wholePoints(relationOf(game, player, c)),
      arrow: running(c)?.kind === 'improve' ? 'up' : running(c)?.kind === 'damage' ? 'down' : null,
      treaties: treatyNames(c),
    }))
    // A stable sort: ties keep the rules' order.
    .sort((a, b) => b.relation - a.relation)

  const { net } = powerRows(game, rules, player, text)
  const power = t(UI_TEXT.diplomacyPower, {
    value: wholePoints(here.diplomaticPower),
    cap: wholePoints(rules.diplomacy.power.cap),
    change: text.number(Math.round(net * 10) / 10, { decimals: 1, signed: true }),
  })

  const chosen =
    selected !== null && others.includes(selected)
      ? detail(game, rules, player, text, selected)
      : null
  return { power, rows, selected: chosen }
}

function detail(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  country: string,
): DiplomacyDetail {
  const { t } = text
  const signedWhole = (n: number) => text.number(n, { decimals: 0, signed: true })
  const relation = relationOf(game, player, country)
  const baseline = baselineOf(game, rules, player, country)
  const running = game.diplomacy.actions.find((a) => a.from === player && a.to === country)
  const { powerPerDay, pointsPerDay } = rules.diplomacy.action
  const perDay = (sign: number) =>
    text.number(sign * toNumber(pointsPerDay), { decimals: 2, signed: true })

  let drift = ''
  if (atWar(game, player, country)) {
    drift = t(UI_TEXT.diplomacyHeldByWar)
  } else if (running) {
    drift = t(running.kind === 'improve' ? UI_TEXT.diplomacyImproving : UI_TEXT.diplomacyDamaging, {
      change: perDay(running.kind === 'improve' ? 1 : -1),
    })
  } else if (relation !== baseline) {
    const step = toNumber(rules.diplomacy.driftPerMonth)
    drift = t(UI_TEXT.diplomacyDrifting, {
      baseline: wholePoints(baseline),
      change: text.number(relation > baseline ? -step : step, { decimals: 0, signed: true }),
    })
  }

  /**
   * An action with its refusal, if any, as its greyed reason and its tooltip's last line; a proposal's
   * "Won't accept" is its verdict line already.
   */
  const action = (
    label: string,
    command: Command,
    testId: string,
    lines: string[],
    verdict: string | null = null,
  ): DiplomacyAction => {
    const refusal = commandRefusal(game, rules, player, command)
    const disabled = refusal === null ? null : refusalText(text, refusal, rules.calendar)
    const repeats = refusal?.reason === UI_TEXT.diplomacyWontAccept
    const tooltip = disabled === null || repeats ? lines : [...lines, disabled]
    return { label, command, disabled, verdict, tooltip: tooltip.join('\n'), testId }
  }

  const actions: DiplomacyAction[] = []
  const relationAction = (kind: 'improve' | 'damage') => {
    const sign = kind === 'improve' ? 1 : -1
    return action(
      t(kind === 'improve' ? UI_TEXT.diplomacyImprove : UI_TEXT.diplomacyDamage),
      { type: 'relationAction', target: country, action: kind },
      `diplomacy-${kind}`,
      [
        t(UI_TEXT.diplomacyCostPerDay, { cost: amount(text, powerPerDay) }),
        t(UI_TEXT.diplomacyMovesPerDay, { change: perDay(sign) }),
      ],
    )
  }
  if (running) {
    actions.push(
      action(
        t(
          running.kind === 'improve'
            ? UI_TEXT.diplomacyStopImproving
            : UI_TEXT.diplomacyStopDamaging,
        ),
        { type: 'relationAction', target: country, action: 'stop' },
        'diplomacy-stop',
        [],
      ),
    )
  } else {
    actions.push(relationAction('improve'), relationAction('damage'))
  }
  const { cost: insultCost, points: insultPoints, blockMonths } = rules.diplomacy.insult
  actions.push(
    action(t(UI_TEXT.diplomacyInsult), { type: 'insult', target: country }, 'diplomacy-insult', [
      t(UI_TEXT.diplomacyCost, { cost: amount(text, insultCost) }),
      t(UI_TEXT.diplomacyInsultEffect, {
        points: wholePoints(insultPoints),
        months: blockMonths,
      }),
    ]),
  )

  for (const kind of TREATY_KINDS) {
    if (comesWithFederation(game, player, country, kind)) continue
    if (hasTreaty(game, rules, kind, player, country)) {
      const { partner, others } = rules.diplomacy.breaking
      actions.push(
        action(
          t(breakKey(kind)),
          { type: 'breakTreaty', target: country, treaty: kind },
          `diplomacy-break-${kind}`,
          kind === 'embassy'
            ? [t(UI_TEXT.diplomacyCloseFree)]
            : [
                t(UI_TEXT.diplomacyBreakCost, {
                  partner: signedWhole(toNumber(partner)),
                  others: signedWhole(toNumber(others)),
                }),
              ],
        ),
      )
    } else {
      const lines = proposalLines(game, rules, player, text, country, kind)
      actions.push(
        action(
          t(proposeKey(kind)),
          { type: 'propose', target: country, treaty: kind },
          `diplomacy-propose-${kind}`,
          lines,
          lines.at(-1)!,
        ),
      )
    }
  }

  if (hasTreaty(game, rules, 'embargo', player, country)) {
    actions.push(
      action(
        t(UI_TEXT.diplomacyLiftEmbargo),
        { type: 'embargo', target: country, on: false },
        'diplomacy-lift-embargo',
        [t(UI_TEXT.diplomacyLiftFree)],
      ),
    )
  } else {
    const cost = oneTimeCost(game, rules, player, country, rules.diplomacy.embargo.cost)
    actions.push(
      action(
        t(UI_TEXT.diplomacyEmbargo),
        { type: 'embargo', target: country, on: true },
        'diplomacy-embargo',
        [t(UI_TEXT.diplomacyCost, { cost: amount(text, cost) })],
      ),
    )
  }

  actions.push(
    action(
      t(UI_TEXT.diplomacyJustify),
      { type: 'justifyClaim', target: country },
      'diplomacy-justify-claim',
      justifyLines(game, rules, player, text, country),
    ),
    action(
      t(UI_TEXT.diplomacyDeclareWar),
      { type: 'declareWar', target: country },
      'diplomacy-declare-war',
      declareLines(game, rules, player, text, country),
    ),
  )

  return {
    country,
    name: styledName(game, text, country),
    claim: claimText(game, rules, player, text, country),
    theirClaim: theirClaimText(game, rules, player, text, country),
    insulted: insultedText(game, rules, player, text, country),
    stage: stageText(game, rules, text, country),
    relation: t(UI_TEXT.diplomacyRelation, {
      value: wholePoints(relation),
      baseline: wholePoints(baseline),
    }),
    drift,
    wars: warLines(game, text, country),
    truces: truceLines(game, rules, text, country),
    treaties: game.diplomacy.treaties
      .filter((tr) => tr.kind !== 'embassy' && tr.kind !== 'embargo')
      .filter(
        (tr) =>
          (tr.from === country || tr.to === country) && tr.from !== player && tr.to !== player,
      )
      .map((tr) =>
        t(UI_TEXT.diplomacyTreatyWith, {
          treaty: t(`treaty.${tr.kind}.name`),
          country: styledName(game, text, tr.from === country ? tr.to : tr.from),
        }),
      ),
    heritage: heritageView(rules, country, text),
    actions,
  }
}

/** A proposal's tooltip: its cost, each acceptance factor, and the verdict. */
function proposalLines(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  country: string,
  kind: ProposedTreaty,
): string[] {
  const { t } = text
  const signedWhole = (n: number) => text.number(n, { decimals: 0, signed: true })
  const cost = oneTimeCost(game, rules, player, country, rules.diplomacy.treaties[kind].cost)
  const answer = acceptance(game, rules, player, country, kind)
  const attitude = rules.start.relations.attitude[pairKey(player, country)] ?? 'neutral'
  const allies = game.diplomacy.treaties.filter(
    (tr) => tr.kind === 'alliance' && (tr.from === country || tr.to === country),
  ).length
  const factorLine = ({ factor, value }: (typeof answer.factors)[number]): string => {
    const change = signedWhole(value)
    switch (factor) {
      case 'relationship':
        return t(factorKey('relationship'), {
          value: wholePoints(relationOf(game, player, country)),
          needed: rules.diplomacy.treaties[kind].threshold,
          change,
        })
      case 'attitude':
        return t(attitudeFactorKey(attitude), { change })
      case 'alliances':
        return t(factorKey('alliances'), { count: allies, change })
      default:
        return t(factorKey(factor), { change })
    }
  }
  return [
    t(UI_TEXT.diplomacyCost, { cost: amount(text, cost) }),
    ...answer.factors.map(factorLine),
    t(answer.accepts ? UI_TEXT.diplomacyWillAccept : UI_TEXT.diplomacyWontAccept, {
      total: signedWhole(answer.total),
    }),
  ]
}

/** The player's claim on `country`, standing, being justified (paused without power) or historical. */
const dateText = (text: Text, rules: GameRules, day: number) =>
  formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, day))

/** `country`'s claim on the player: a standing one with its date, one being justified, or an old one. */
function theirClaimText(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  country: string,
): string {
  const { t } = text
  const standing = game.war.claims.find((c) => c.country === country && c.on === player)
  if (standing)
    return t(UI_TEXT.diplomacyClaimOnUsUntil, { date: dateText(text, rules, standing.until) })
  if (game.war.justifying.some((j) => j.country === country && j.on === player)) {
    return t(UI_TEXT.diplomacyClaimJustifyingOnUs)
  }
  return oldClaim(game, rules, country, player) ? t(UI_TEXT.diplomacyClaimOldOnUs) : ''
}

/** While the player's insult blocks `country` from improving with it: until when. */
function insultedText(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  country: string,
): string {
  const until = improveBlockedUntil(game, rules, country, player)
  return until === null
    ? ''
    : text.t(UI_TEXT.diplomacyInsultBlocks, { date: dateText(text, rules, until) })
}

function claimText(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  country: string,
): string {
  const { t } = text
  const standing = game.war.claims.find((c) => c.country === player && c.on === country)
  if (standing) {
    const date = formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, standing.until))
    return t(UI_TEXT.diplomacyClaimUntil, { date })
  }
  const justifying = game.war.justifying.find((j) => j.country === player)
  if (justifying && justifying.on === country) {
    // Whole months of the calendar's average length, at least 1.
    const month = monthsToDays(rules, 12) / 12
    const months = Math.max(1, Math.round(justifying.daysLeft / month))
    const left = text.plural(CLAIM_JUSTIFYING, months, {})
    const power = game.countries[player]?.diplomaticPower ?? 0
    return power < rules.military.war.claims.powerPerDay
      ? t(UI_TEXT.diplomacyClaimPaused, { text: left })
      : left
  }
  // Land the player held at the start reads as an old claim; a region the scenario gave it, as historical.
  const heldOurs = rules.provinces.some(
    (p) => game.provinces[p.key]?.owner === country && rules.start.owners[p.key] === player,
  )
  if (heldOurs) return t(UI_TEXT.diplomacyClaimOld)
  return hasClaim(game, rules, player, country) ? t(UI_TEXT.diplomacyClaimHistorical) : ''
}

/** Justify claim's tooltip: its gold, its days and its power a day. */
function justifyLines(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  country: string,
): string[] {
  const { t } = text
  const { gold, days } = claimCost(game, rules, player, country)
  const perDay = toNumber(rules.military.war.claims.powerPerDay)
  return [
    t(UI_TEXT.diplomacyCostGold, { gold: amount(text, gold) }),
    t(UI_TEXT.diplomacyTakesDays, { days }),
    t(UI_TEXT.diplomacyCostPerDay, {
      cost: text.number(perDay, { decimals: Number.isInteger(perDay) ? 0 : 2 }),
    }),
  ]
}

/** Declare war's tooltip: its power, then the sides as warSides has them, then the no-claim penalty. */
function declareLines(
  game: GameState,
  rules: GameRules,
  player: string,
  text: Text,
  country: string,
): string[] {
  const { t } = text
  const { power, noClaimStability } = rules.military.war.declare
  const lines = [t(UI_TEXT.diplomacyCost, { cost: amount(text, power) })]
  if (atWar(game, player, country)) return lines
  const names = (list: readonly string[]) =>
    list.map((c) => styledName(game, text, c)).join(t(UI_TEXT.listSeparator))
  const sides = warSides(game, rules, player, country)
  const us = sides.attackers.filter((c) => c !== player)
  const them = sides.defenders.filter((c) => c !== country)
  if (us.length > 0) lines.push(t(UI_TEXT.declareJoinsUs, { countries: names(us) }))
  if (them.length > 0) lines.push(t(UI_TEXT.declareJoinsThem, { countries: names(them) }))
  if (sides.refused.length > 0) {
    const refused = sides.refused.map((r) => r.country)
    lines.push(t(UI_TEXT.declareRefuses, { countries: names(refused) }))
  }
  if (sides.neutral.length > 0) {
    lines.push(t(UI_TEXT.declareStaysOut, { countries: names(sides.neutral) }))
  }
  if (!hasClaim(game, rules, player, country)) {
    const change = text.number(wholePoints(noClaimStability), { decimals: 0, signed: true })
    lines.push(t(UI_TEXT.declareNoClaim, { change }))
  }
  return lines
}

/** `country`'s aims: its stage's name and sentence; null for a profile without stages. */
function stageText(
  game: GameState,
  rules: GameRules,
  text: Text,
  country: string,
): { name: string; description: string } | null {
  const stage = stageOf(game, rules, country)
  if (stage === null) return null
  const key = `aiStage.${baseProfileOf(rules, country).id}.${stage.id}`
  return {
    name: text.t(UI_TEXT.diplomacyStage, { stage: text.t(`${key}.name`) }),
    description: text.t(`${key}.description`),
  }
}
