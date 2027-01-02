import { formatGameDate, type Text } from '../data/localization'
import {
  commandRefusal,
  joinConflicted,
  leaderOf,
  sideIn,
  warById,
  effectFood,
  effectGold,
  ageOf,
  canMarry,
  fromDayNumber,
  isRegional,
  type Calendar,
  monthsUntil,
  ONE,
  eventOptionProblem,
  PIRATES,
  protections,
  REBELS,
  spreadChance,
  toNumber,
  type Effect,
  type EventTargets,
  type Fixed,
  type GameRules,
  type GameState,
  type ModifierKind,
  type PendingEvent,
  type PlainEffect,
  type Refusal,
} from '../sim'
import {
  MODIFIER_LEFT,
  modifierEffectKey,
  NOTICE_GREAT_REVOLT_ROSE,
  NOTICE_GREAT_REVOLT_WAIT,
  NOTICE_REBELS_ROSE,
  peaceTermKey,
  PLOT_COOLDOWN,
  provinceNameKey,
  treatyEndedTextKey,
  treatyEndedTitleKey,
  NAVAL_SHIPS,
  PIRATES_SANK,
  WENT_HOME,
  TRANSPORTS_SUNK,
  UI_TEXT,
  shipLowerKey,
  shipNameKey,
  EFFECT_LEAN,
  regionNameKey,
  EFFECT_METER_LEAN,
} from './text-keys'
import { memberName, memberTrait, personName, visibleTrait } from './family-view'
import { projectEffectsText, researchProjectName } from './research-view'
import { countryOrFactionName, factionStatText, signedPoints } from './faction-text'
import { countryName } from './country-name'
import { logLine } from './world-log-view'

// Events as the pop-up shows them, and the timed modifiers they leave, as the tooltips list them. Every
// amount is worked out from today's state, the same way the rules will apply it.

/** One effect as the pop-up shows it: its line, what it means, and the wiki article that explains it. */
export interface EffectLineView {
  text: string
  note: string
  article: string
}

export interface EventOptionView {
  id: string
  label: string
  /** One line per effect, with real amounts. */
  lines: readonly EffectLineView[]
  /** Why it can't be taken now, or null. */
  disabled: string | null
}

export interface EventPopupView {
  instance: string
  /** A notice has one option, id 'ok', which dismisses it; an ask has two, 'accept' and 'refuse'. */
  kind: 'event' | 'result' | 'notice' | 'ask'
  title: string
  body: string
  /** The event's province key, for the title's link; null for none. */
  province: string | null
  /** Options for an event; one ("So be it") for a result or a notice. */
  options: readonly EventOptionView[]
  /** How many more wait behind this one. */
  waiting: number
}

/** Modifier kinds counted in points; the others are shares, shown as percentages. */
const POINTS_KINDS: ReadonlySet<ModifierKind> = new Set(['stabilityTarget', 'localStability'])

/** A province's name from the text, or its key when the text has none (as for test provinces). */
export const textProvinceName =
  (text: Text) =>
  (key: string): string =>
    text.has(provinceNameKey(key)) ? text.t(provinceNameKey(key)) : key

const signedWhole = (text: Text, n: number) => text.number(n, { decimals: 0, signed: true })
const signedPercent = (text: Text, share: Fixed) =>
  text.t(UI_TEXT.percent, { value: signedWhole(text, toNumber(share) * 100) })

/** A modifier's amount as the player reads it: "+10" in points, "-50%" for a share. */
function modifierAmount(text: Text, kind: ModifierKind, amount: Fixed): string {
  return POINTS_KINDS.has(kind) ? signedWhole(text, toNumber(amount)) : signedPercent(text, amount)
}

/**
 * The names an event's text may use: {province}, {building} and {advisor}; and for a family event {person}
 * (who it is about), {trait} (theirs) and {ruler}.
 */
function eventParams(
  game: GameState,
  rules: GameRules,
  country: string,
  targets: EventTargets,
  text: Text,
  provinceName: (key: string) => string,
): Record<string, string> {
  const { t } = text
  const type = targets.advisorType
  // The advisor the event named, while they still hold the post; otherwise the post itself.
  const inPost = type === null ? undefined : game.countries[country]?.advisors[type]
  const hired = inPost !== undefined && inPost.id === targets.advisor ? inPost : undefined
  const ruler = game.countries[country]?.dynasty?.ruler ?? null
  const { subject } = targets
  return {
    province: targets.province === null ? '' : provinceName(targets.province),
    building: targets.building === null ? '' : t(`building.${targets.building}.name`),
    advisor: hired
      ? t(UI_TEXT.advisorName, {
          given: t(`advisorName.given.${hired.given}`),
          family: t(`advisorName.family.${hired.family}`),
        })
      : type === null
        ? ''
        : t(`advisor.${type}.name`),
    // The person as they were when the event fired: they may have left the family since.
    person: subject
      ? personName(game, text, rules, country, subject)
      : (memberName(game, rules, country, targets.person, text) ?? ''),
    trait: subject
      ? visibleTrait(rules, subject.trait, subject.age, text)
      : memberTrait(game, rules, country, targets.person, text),
    // An event about the ruler names the ruler it was made for, even after the crown has passed.
    ruler:
      subject?.role === 'ruler'
        ? personName(game, text, rules, country, subject)
        : (memberName(game, rules, country, ruler?.id ?? null, text) ?? ''),
  }
}

/**
 * A chance as the player reads it: the simplest fraction with a denominator of 12 or less within half a
 * percent (67% is 2 in 3, 60% is 3 in 5); otherwise the smallest fraction in hundredths (3% is 3 in 100).
 */
function odds(chance: Fixed): { n: number; d: number } {
  const share = toNumber(chance)
  for (let d = 1; d <= 12; d++) {
    const n = Math.round(share * d)
    if (n >= 1 && Math.abs(n / d - share) <= 0.005 + 1e-9) return { n, d }
  }
  const hundredths = Math.round(share * 100)
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
  const g = gcd(hundredths, 100) || 1
  return { n: hundredths / g, d: 100 / g }
}

/** A refusal as the player reads it; a plot's cooldown counts its years; a war's names its province or treaty. */
/** A refusal's text; with the calendar, a `date` param (a day number) reads as a date. */
export function refusalText(text: Text, refusal: Refusal, calendar?: Calendar): string {
  if (refusal.reason === PLOT_COOLDOWN) {
    return text.plural(refusal.reason, Number(refusal.params.years), {})
  }
  const params = { ...refusal.params }
  if (refusal.reason.startsWith(WAR_REFUSAL)) {
    if (params.province !== undefined) params.province = textProvinceName(text)(params.province)
    if (params.treaty !== undefined) params.treaty = text.t(`treaty.${params.treaty}.name`)
  }
  // A date is a day number: a war refusal's, or an insult's block and wait.
  if (params.date !== undefined && calendar !== undefined) {
    params.date = formatGameDate(text, calendar, fromDayNumber(calendar, Number(params.date)))
  }
  return text.t(refusal.reason, params)
}

const WAR_REFUSAL = 'ui.war.refusal.'

/** Each effect kind's explanation key and wiki article, for its line's tooltip. */
const EXPLAINED: Record<
  PlainEffect['kind'] | 'gamble' | 'declareWar' | 'forcedPeace' | 'raiders' | 'estrangement',
  { key: string; article: string }
> = {
  gold: { key: UI_TEXT.explainGold, article: 'gold-and-tax' },
  food: { key: UI_TEXT.explainFood, article: 'food' },
  goods: { key: UI_TEXT.explainGoods, article: 'minerals-and-goods' },
  equipment: { key: UI_TEXT.explainEquipment, article: 'minerals-and-goods' },
  stability: { key: UI_TEXT.explainStability, article: 'stability' },
  population: { key: UI_TEXT.explainPopulation, article: 'population' },
  slaves: { key: UI_TEXT.explainSlaves, article: 'slaves' },
  modifier: { key: UI_TEXT.explainModifier, article: 'events' },
  taxLevel: { key: UI_TEXT.explainTaxLevel, article: 'tax-level' },
  revolt: { key: UI_TEXT.explainRevolt, article: 'revolts' },
  loseBuilding: { key: UI_TEXT.explainLoseBuilding, article: 'buildings' },
  spread: { key: UI_TEXT.explainSpread, article: 'events' },
  advisorLeaves: { key: UI_TEXT.explainAdvisorLeaves, article: 'advisors' },
  leaveFamily: { key: UI_TEXT.explainLeaveFamily, article: 'plots' },
  dies: { key: UI_TEXT.explainDies, article: 'plots' },
  marry: { key: UI_TEXT.explainMarry, article: 'rulers-and-traits' },
  gamble: { key: UI_TEXT.explainGamble, article: 'events' },
  meter: { key: UI_TEXT.explainMeter, article: 'events' },
  relation: { key: UI_TEXT.explainRelation, article: 'relationships' },
  treaty: { key: UI_TEXT.explainTreaty, article: 'federation' },
  regionModifier: { key: UI_TEXT.explainModifier, article: 'events' },
  coreTime: { key: UI_TEXT.explainCoreTime, article: 'cores' },
  cores: { key: UI_TEXT.explainCores, article: 'cores' },
  notice: { key: UI_TEXT.explainTask, article: 'events' },
  meterDrift: { key: UI_TEXT.explainMeterDrift, article: 'faction-meters' },
  leaveFederation: { key: UI_TEXT.explainLeaveFederation, article: 'federation' },
  coalition: { key: UI_TEXT.explainCoalition, article: 'kush-unification' },
  style: { key: UI_TEXT.explainStyle, article: 'kush-unification' },
  claim: { key: UI_TEXT.explainClaim, article: 'claims' },
  bonus: { key: UI_TEXT.explainBonus, article: 'events' },
  routeRelationship: { key: UI_TEXT.explainRouteRelationship, article: 'trade-routes' },
  embargo: { key: UI_TEXT.explainEmbargo, article: 'treaties' },
  flag: { key: UI_TEXT.explainTask, article: 'events' },
  task: { key: UI_TEXT.explainTask, article: 'events' },
  declareWar: { key: UI_TEXT.explainDeclareWar, article: 'war' },
  forcedPeace: { key: UI_TEXT.explainForcedPeace, article: 'peace' },
  raiders: { key: UI_TEXT.explainRaiders, article: 'pirates' },
  estrangement: { key: UI_TEXT.explainEstrangement, article: 'merchant-council' },
}

/**
 * One line per effect, with real amounts: "Gold -52", "Stability -5 on the 1st", "1 in 2: …"; each with what
 * it means and its wiki article. A plot reads as its own effects' lines.
 */
export function effectLines(
  game: GameState,
  rules: GameRules,
  country: string,
  targets: EventTargets,
  effects: readonly Effect[],
  text: Text,
  provinceName: (key: string) => string,
): EffectLineView[] {
  const { t } = text
  const explain = (kind: keyof typeof EXPLAINED, line: string): EffectLineView => ({
    text: line,
    note: t(EXPLAINED[kind].key, {
      points: signedWhole(text, toNumber(rules.events.revolt.localStability)),
      months: rules.events.revolt.months,
    }),
    article: EXPLAINED[kind].article,
  })
  const params = eventParams(game, rules, country, targets, text, provinceName)
  const province =
    targets.province !== null && game.provinces[targets.province] ? targets.province : null

  const plain = (e: PlainEffect): string | null => {
    switch (e.kind) {
      case 'gold': {
        const amount = effectGold(game, rules, country, targets, e)
        return amount === 0
          ? null
          : t(UI_TEXT.effectGold, { amount: signedWhole(text, toNumber(amount)) })
      }
      case 'food': {
        const amount = effectFood(game, rules, country, targets, e)
        return amount === 0
          ? null
          : t(UI_TEXT.effectFood, { amount: signedWhole(text, toNumber(amount)) })
      }
      case 'goods':
        return t(UI_TEXT.effectGoods, { amount: signedWhole(text, toNumber(e.amount)) })
      case 'equipment':
        return t(UI_TEXT.effectEquipment, { amount: signedWhole(text, toNumber(e.amount)) })
      case 'stability':
        return t(UI_TEXT.effectStability, { amount: signedWhole(text, toNumber(e.points)) })
      case 'population':
        return province === null
          ? null
          : t(UI_TEXT.effectPopulation, {
              province: params.province!,
              amount: signedPercent(text, e.share),
            })
      case 'slaves': {
        const percent = text.number(Math.abs(toNumber(e.share)) * 100, { decimals: 0 })
        return t(e.share < 0 ? UI_TEXT.effectSlavesFreed : UI_TEXT.effectSlavesMore, { percent })
      }
      case 'modifier': {
        const line = text.plural(modifierEffectKey(e.modifier), e.months, {
          amount: modifierAmount(text, e.modifier, e.amount),
        })
        if (e.on === 'country') return line
        return province === null
          ? null
          : t(UI_TEXT.effectHere, { province: params.province!, effect: line })
      }
      case 'regionModifier':
        return t(UI_TEXT.effectRegionModifier, {
          country: countryName(game, text, e.country),
          region: t(regionNameKey(e.region)),
          effect: text.plural(modifierEffectKey(e.modifier), e.months, {
            amount: modifierAmount(text, e.modifier, e.amount),
          }),
        })
      case 'coreTime': {
        const region = t(regionNameKey(e.region))
        return e.years === 0
          ? t(UI_TEXT.effectCoreTimeNow, { region })
          : t(UI_TEXT.effectCoreTime, { region, years: e.years })
      }
      case 'cores':
        return t(UI_TEXT.effectCores, { region: t(regionNameKey(e.region)) })
      case 'notice':
        return null
      case 'meterDrift':
        return t(UI_TEXT.effectMeterDrift, {
          name: t(`meter.${e.meter}.name`),
          percent: Math.round(toNumber(e.percent) * 100),
        })
      case 'leaveFederation':
        return t(UI_TEXT.effectLeaveFederation)
      case 'taxLevel': {
        const levels = rules.government.taxLevels
        const here = game.countries[country]!
        const index = levels.findIndex((l) => l.id === here.taxLevel) + e.steps
        const level = levels[Math.max(0, Math.min(levels.length - 1, index))]!
        return t(UI_TEXT.effectTaxLevel, { level: t(`taxLevel.${level.id}.name`) })
      }
      case 'revolt':
        return province === null ? null : t(UI_TEXT.effectRevolt, { province: params.province! })
      case 'loseBuilding':
        return province === null || targets.building === null
          ? null
          : t(UI_TEXT.effectLoseBuilding, { building: params.building! })
      case 'spread':
        return province === null
          ? null
          : t(UI_TEXT.effectSpread, {
              chance: t(UI_TEXT.percent, {
                value: text.number(toNumber(spreadChance(game, province, e)) * 100, {
                  decimals: 0,
                }),
              }),
            })
      case 'advisorLeaves':
        return targets.advisorType === null ||
          game.countries[country]?.advisors[targets.advisorType]?.id !== targets.advisor
          ? null
          : t(UI_TEXT.effectAdvisorLeaves, { advisor: params.advisor! })
      case 'leaveFamily':
      case 'dies': {
        const person = memberName(game, rules, country, targets.person, text)
        if (person === null) return null
        const key = e.kind === 'dies' ? UI_TEXT.effectDies : UI_TEXT.effectLeaveFamily
        return t(key, { person })
      }
      case 'marry': {
        const match = targets.matches[e.match]
        if (!match || !canMarry(game, country, targets)) return null
        return t(UI_TEXT.effectMarry, {
          person: t(`name.given.${match.given}`),
          age: ageOf(rules, match, game.day),
        })
      }
      case 'meter': {
        const name = t(`meter.${e.meter}.name`)
        const amount = signedPoints(text, e.amount)
        // A regional meter moves in its region: the one named, or the province's.
        const region =
          e.region ??
          (province === null ? null : rules.provinces.find((p) => p.key === province)?.region)
        if (isRegional(rules, country, e.meter) && region) {
          return t(UI_TEXT.effectMeterIn, { name, region: t(regionNameKey(region)), amount })
        }
        if (!e.lean) return t(UI_TEXT.effectMeter, { name, amount })
        const perMonth = signedPoints(text, e.lean.perMonth)
        return e.amount === 0
          ? text.plural(EFFECT_LEAN, e.lean.months, { name, perMonth })
          : text.plural(EFFECT_METER_LEAN, e.lean.months, { name, amount, perMonth })
      }
      case 'relation':
        if ('among' in e) {
          return t(UI_TEXT.effectRelationAmong, { amount: signedWhole(text, toNumber(e.amount)) })
        }
        return t(UI_TEXT.effectRelation, {
          name: countryOrFactionName(game, rules, e.with, text),
          amount: signedWhole(text, toNumber(e.amount)),
        })
      case 'treaty':
        return t(UI_TEXT.effectTreatyAmong, { treaty: t(`treaty.${e.treaty}.name`) })
      case 'claim':
        return rules.countries.includes(e.on)
          ? t(UI_TEXT.effectClaim, { country: countryName(game, text, e.on) })
          : t(e.every ? UI_TEXT.effectClaimFactionEvery : UI_TEXT.effectClaimFaction, {
              faction: t(`faction.${e.on}.name`),
            })
      case 'coalition': {
        const faction = rules.factions.coalition?.faction
        return faction === undefined
          ? null
          : t(UI_TEXT.effectCoalition, { faction: t(`faction.${faction}.name`) })
      }
      case 'style':
        return t(UI_TEXT.effectStyle, { name: countryName(game, text, e.name) })
      case 'bonus':
        return t(UI_TEXT.effectBonus, { effect: factionStatText(text, rules, e.stat, e.amount) })
      case 'routeRelationship': {
        const amount = signedWhole(text, toNumber(e.amount))
        return e.partner === null
          ? t(UI_TEXT.effectRouteRelationshipAll, { amount })
          : t(UI_TEXT.effectRouteRelationship, {
              name: countryOrFactionName(game, rules, e.partner, text),
              amount,
            })
      }
      case 'embargo':
        return t(UI_TEXT.effectEmbargo, { country: countryName(game, text, e.on) })
      case 'flag':
        // Flags are marks other conditions read: silent.
        return null
      case 'task': {
        const task = rules.events.tasks.find((x) => x.id === e.task)
        if (!task) return null
        return t(UI_TEXT.effectTask, { task: t(`task.${task.id}.name`), months: task.months })
      }
    }
  }

  const lines: EffectLineView[] = []
  for (const e of effects) {
    if (e.kind === 'plot') {
      const plot = rules.dynasty.plots.find((p) => p.id === e.plot)
      if (plot) {
        lines.push(...effectLines(game, rules, country, targets, plot.effects, text, provinceName))
      }
      continue
    }
    if (e.kind === 'repel') {
      const guards =
        province === null ? 0 : protections(game, rules, country, province, e.dominance)
      const chance = Math.min(ONE, guards * e.perProtection)
      const note = t(UI_TEXT.explainRepel, {
        percent: Math.round(toNumber(e.perProtection) * 100),
        dominance: Math.round(toNumber(e.dominance)),
      })
      const certain = chance >= ONE ? e.repelled : chance <= 0 ? e.raided : null
      if (certain) {
        lines.push(
          ...certain.effects
            .map(plain)
            .flatMap((l) => (l === null ? [] : [{ text: l, note, article: 'pirates' }])),
        )
        continue
      }
      for (const [outcome, odd] of [
        [e.repelled, chance],
        [e.raided, ONE - chance],
      ] as const) {
        const parts = outcome.effects.map(plain).filter((l): l is string => l !== null)
        const effect =
          parts.length > 0 ? parts.join(t(UI_TEXT.listSeparator)) : t(UI_TEXT.effectNothing)
        lines.push({
          text: t(UI_TEXT.effectChance, { ...odds(odd), effect }),
          note,
          article: 'pirates',
        })
      }
      continue
    }
    if (e.kind === 'task') {
      const task = rules.events.tasks.find((x) => x.id === e.task)
      const started = plain(e)
      if (!task || started === null) continue
      lines.push(explain(e.kind, started))
      const c = task.condition
      if (c.kind === 'dominance') {
        lines.push(
          explain(
            e.kind,
            t(UI_TEXT.effectTaskDominance, {
              percent: Math.round(toNumber(c.atLeast)),
              country: countryName(game, text, c.touching),
            }),
          ),
        )
      } else if (c.kind === 'armyIn') {
        lines.push(
          explain(
            e.kind,
            t(UI_TEXT.effectTaskArmy, { country: countryName(game, text, c.country) }),
          ),
        )
      }
      for (const [key, outcome] of [
        [UI_TEXT.effectTaskMet, task.success],
        [UI_TEXT.effectTaskFailed, task.failure],
      ] as const) {
        const parts = effectLines(game, rules, country, targets, outcome, text, provinceName).map(
          (l) => l.text,
        )
        if (parts.length > 0) {
          lines.push(explain(e.kind, t(key, { effects: parts.join(t(UI_TEXT.listSeparator)) })))
        }
      }
      continue
    }
    if (e.kind === 'declareWar') {
      lines.push(
        explain(e.kind, t(UI_TEXT.effectDeclareWar, { country: countryName(game, text, e.on) })),
      )
      continue
    }
    if (e.kind === 'forcedPeace') {
      lines.push(explain(e.kind, t(UI_TEXT.effectForcedPeace)))
      continue
    }
    if (e.kind === 'raiders' || e.kind === 'estrangement') {
      const relation = signedWhole(text, toNumber(e.relation))
      const below = Math.round(toNumber(e.claimBelow))
      const note =
        e.kind === 'raiders'
          ? t(UI_TEXT.explainRaiders, { months: e.taxMonths, relation, below })
          : t(UI_TEXT.explainEstrangement, {
              relation,
              exposed: signedWhole(text, toNumber(e.exposed)),
              below,
            })
      const targetsText = e.targets
        .map((id) => countryOrFactionName(game, rules, id, text))
        .join(t(UI_TEXT.listSeparator))
      const percent = Math.round(toNumber(e.chance) * 100)
      const { article } = EXPLAINED[e.kind]
      lines.push({
        text:
          e.kind === 'raiders'
            ? t(UI_TEXT.effectRaiders, { targets: targetsText, percent })
            : t(UI_TEXT.effectEstrangement, {
                targets: targetsText,
                percent,
                convoy: Math.round(toNumber(e.convoyChance) * 100),
              }),
        note,
        article,
      })
      const parts = e.success.effects.map(plain).filter((l): l is string => l !== null)
      if (parts.length > 0) {
        lines.push({
          text: t(UI_TEXT.effectRaidersSuccess, { effect: parts.join(t(UI_TEXT.listSeparator)) }),
          note,
          article,
        })
      }
      continue
    }
    if (e.kind !== 'gamble') {
      const line = plain(e)
      if (line !== null) lines.push(explain(e.kind, line))
      continue
    }
    for (const outcome of e.outcomes) {
      const parts = outcome.effects.map(plain).filter((l): l is string => l !== null)
      const effect =
        parts.length > 0 ? parts.join(t(UI_TEXT.listSeparator)) : t(UI_TEXT.effectNothing)
      lines.push(explain('gamble', t(UI_TEXT.effectChance, { ...odds(outcome.chance), effect })))
    }
  }
  return lines
}

/** A family notice as its pop-up: what happened, and one button. */
function noticePopup(
  game: GameState,
  rules: GameRules,
  notice: Extract<PendingEvent, { kind: 'notice' }>,
  waiting: number,
  text: Text,
): EventPopupView {
  const { t } = text
  const name = (who: Parameters<typeof personName>[4]) =>
    personName(game, text, rules, notice.country, who)
  const ok = (label: string) => [{ id: 'ok', label, lines: [], disabled: null }]
  const common = { instance: notice.instance, kind: 'notice' as const, province: null, waiting }
  const { dynasty } = rules
  switch (notice.notice) {
    case 'coronation':
    case 'crisis': {
      const ruler = name(notice.ruler)
      const crisis = notice.notice === 'crisis'
      const died = notice.how === 'died'
      const key = crisis
        ? died
          ? UI_TEXT.noticeCrisisDied
          : UI_TEXT.noticeCrisisAbdicated
        : died
          ? UI_TEXT.noticeCoronationDied
          : UI_TEXT.noticeCoronationAbdicated
      const told = t(key, {
        before: name(notice.before),
        ruler,
        age: notice.ruler.age,
        trait: visibleTrait(rules, notice.ruler.trait, notice.ruler.age, text),
        country: countryName(game, text, notice.country),
        change: signedWhole(text, toNumber(dynasty.crisis.stabilityTarget)),
        months: dynasty.crisis.months,
      })
      const regency =
        notice.ruler.age < dynasty.adultAge
          ? t(UI_TEXT.noticeRegency, {
              ruler,
              age: dynasty.adultAge,
              change: signedWhole(text, toNumber(dynasty.regencyStability)),
            })
          : null
      return {
        ...common,
        title: t(crisis ? UI_TEXT.noticeCrisisTitle : UI_TEXT.noticeCoronationTitle),
        body: regency === null ? told : `${told} ${regency}`,
        options: ok(t(UI_TEXT.noticeLongLive, { ruler })),
      }
    }
    case 'birth':
      return {
        ...common,
        title: t(UI_TEXT.noticeBirthTitle),
        body: t(UI_TEXT.noticeBirthText, { person: name(notice.person) }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    case 'death':
      return {
        ...common,
        title: t(UI_TEXT.noticeDeathTitle),
        body: t(UI_TEXT.noticeDeathText, { person: name(notice.person), age: notice.person.age }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    case 'plot':
      return {
        ...common,
        title: t(`plot.${notice.plot}.name`),
        body: t(`plot.${notice.plot}.outcome.${notice.outcome}`, { person: name(notice.person) }),
        options: ok(t(UI_TEXT.eventSoBeIt)),
      }
    case 'treatyEnded':
      return {
        ...common,
        title: t(treatyEndedTitleKey(notice.treaty)),
        body: t(treatyEndedTextKey(notice.treaty), {
          country: countryName(game, text, notice.with),
          years: rules.diplomacy.treaties.nonAggression.years ?? 0,
          below: rules.diplomacy.customsUnionBreaksBelow,
        }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    case 'commanderGone': {
      const c = notice.commander
      return {
        ...common,
        title: t(UI_TEXT.noticeCommanderGoneTitle),
        body: t(
          {
            died: UI_TEXT.noticeCommanderDied,
            killed: UI_TEXT.noticeCommanderKilled,
            captured: UI_TEXT.noticeCommanderCaptured,
            retired: UI_TEXT.noticeCommanderRetired,
          }[notice.how],
          {
            commander: t(UI_TEXT.advisorName, {
              given: t(`advisorName.given.${c.given}`),
              family: t(`advisorName.family.${c.family}`),
            }),
            age: ageOf(rules, c, notice.day),
          },
        ),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'admiralGone': {
      const a = notice.admiral
      return {
        ...common,
        title: t(UI_TEXT.noticeAdmiralGoneTitle),
        body: t(
          {
            died: UI_TEXT.noticeAdmiralDied,
            killed: UI_TEXT.noticeAdmiralKilled,
            captured: UI_TEXT.noticeAdmiralCaptured,
            retired: UI_TEXT.noticeAdmiralRetired,
          }[notice.how],
          {
            admiral: t(UI_TEXT.advisorName, {
              given: t(`advisorName.given.${a.given}`),
              family: t(`advisorName.family.${a.family}`),
            }),
            age: ageOf(rules, a, notice.day),
          },
        ),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'contractEnding':
      return {
        ...common,
        title: t(UI_TEXT.noticeContractEndingTitle),
        body: t(UI_TEXT.noticeContractEndingText, {
          unit: t(`unit.${notice.unit}.name`),
          date: formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, notice.ends)),
        }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    case 'shipFinished': {
      const province = textProvinceName(text)(notice.province)
      const ship = t(shipNameKey(notice.ship))
      return {
        ...common,
        province: notice.province,
        title: t(UI_TEXT.noticeShipFinishedTitle, { ship }),
        body: t(UI_TEXT.noticeShipFinishedText, { ship: t(shipLowerKey(notice.ship)), province }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'wentHome':
      return {
        ...common,
        title: t(UI_TEXT.noticeWentHomeTitle),
        body: text.plural(WENT_HOME, notice.regiments),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    case 'integrated': {
      const province = textProvinceName(text)(notice.province)
      return {
        ...common,
        province: notice.province,
        title: t(UI_TEXT.noticeIntegratedTitle),
        body: t(UI_TEXT.noticeIntegratedBody, { province }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'piratesAppeared': {
      const zone = textProvinceName(text)(notice.zone)
      return {
        ...common,
        province: notice.zone,
        title: t(UI_TEXT.noticePiratesAppearedTitle, { zone }),
        body: t(UI_TEXT.noticePiratesAppearedText, {
          zone,
          ships: text.plural(NAVAL_SHIPS, notice.ships),
        }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'piratesSank': {
      const zone = textProvinceName(text)(notice.zone)
      return {
        ...common,
        province: notice.zone,
        title: t(UI_TEXT.noticePiratesSankTitle, { zone }),
        body: text.plural(PIRATES_SANK, notice.ships, { zone }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'transportsSunk': {
      const zone = textProvinceName(text)(notice.zone)
      return {
        ...common,
        province: notice.zone,
        title: t(UI_TEXT.noticeTransportsSunkTitle, { zone }),
        body: text.plural(TRANSPORTS_SUNK, notice.ships, {
          zone,
          soldiers: text.number(Math.round(toNumber(notice.soldiers)), { decimals: 0 }),
        }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'lostAtSea': {
      const zone = textProvinceName(text)(notice.zone)
      return {
        ...common,
        province: notice.zone,
        title: t(UI_TEXT.noticeLostAtSeaTitle, { number: notice.number }),
        body: t(UI_TEXT.noticeLostAtSeaText, { number: notice.number, zone }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'landed': {
      const province = textProvinceName(text)(notice.province)
      return {
        ...common,
        province: notice.province,
        title: t(UI_TEXT.noticeLandedTitle, { number: notice.number }),
        body: t(UI_TEXT.noticeLandedText, { number: notice.number, province }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'broughtHome': {
      const name = textProvinceName(text)
      const params = {
        number: notice.number,
        from: name(notice.from),
        province: name(notice.province),
      }
      return {
        ...common,
        province: notice.province,
        title: t(UI_TEXT.noticeBroughtHomeTitle, params),
        body: t(UI_TEXT.noticeBroughtHomeText, params),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'researchFinished': {
      const project = researchProjectName(text, rules, notice.project)
      const effects = projectEffectsText(text, rules, notice.project)
      const category = rules.research.projects.find((p) => p.id === notice.project)?.category
      return {
        ...common,
        title: t(UI_TEXT.noticeResearchFinishedTitle, { project }),
        body:
          notice.next === null
            ? t(UI_TEXT.noticeResearchFinishedIdle, {
                effects,
                category: category ? t(`research.category.${category}`) : '',
              })
            : t(UI_TEXT.noticeResearchFinishedNext, {
                effects,
                next: researchProjectName(text, rules, notice.next),
              }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'researchBoostOff':
      return {
        ...common,
        title: t(UI_TEXT.noticeResearchBoostOffTitle),
        body: t(UI_TEXT.noticeResearchBoostOffText),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    case 'warDeclared': {
      const names = (list: readonly string[]) =>
        list.map((c) => countryName(game, text, c)).join(t(UI_TEXT.listSeparator))
      const [friends, enemies] =
        notice.ours === 'attackers'
          ? [notice.attackers, notice.defenders]
          : [notice.defenders, notice.attackers]
      const lines: string[] = []
      if (friends.length > 0) {
        lines.push(t(UI_TEXT.noticeWarJoinsUs, { countries: names(friends) }))
      }
      lines.push(t(UI_TEXT.noticeWarAgainst, { countries: names(enemies) }))
      if (notice.refused.length > 0) {
        lines.push(t(UI_TEXT.noticeWarRefused, { countries: names(notice.refused) }))
      }
      return {
        ...common,
        title: t(UI_TEXT.noticeWarTitle, { country: names(enemies.slice(0, 1)) }),
        body: lines.join(' '),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'world':
      return {
        ...common,
        title: t(UI_TEXT.noticeWorldTitle),
        body: logLine(game, text, notice.entry),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    case 'taskDone':
    case 'taskFailed': {
      const task = t(`task.${notice.task}.name`)
      const done = notice.notice === 'taskDone'
      return {
        ...common,
        title: t(done ? UI_TEXT.noticeTaskDoneTitle : UI_TEXT.noticeTaskFailedTitle, { task }),
        body:
          notice.outcome === undefined
            ? t(done ? UI_TEXT.noticeTaskDoneText : UI_TEXT.noticeTaskFailedText)
            : t(`task.${notice.task}.outcome.${notice.outcome}`),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'coalition': {
      const faction = t(`faction.${notice.faction}.name`)
      return {
        ...common,
        title: t(UI_TEXT.noticeCoalitionTitle, { faction }),
        body: t(UI_TEXT.noticeCoalitionText, { faction }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'message':
      return {
        ...common,
        title: t(`notice.${notice.id}.title`),
        body: t(`notice.${notice.id}.text`),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    case 'emigrated': {
      return {
        ...common,
        title: t(UI_TEXT.noticeEmigratedTitle),
        body: t(UI_TEXT.noticeEmigratedText, {
          people: text.number(notice.people, { decimals: 0 }),
        }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'raided': {
      const province = textProvinceName(text)(notice.province)
      const country = countryName(game, text, notice.by)
      return {
        ...common,
        province: notice.province,
        title: t(notice.took ? UI_TEXT.noticeRaidedTitle : UI_TEXT.noticeRaidedBeatenTitle, {
          province,
        }),
        body: t(notice.took ? UI_TEXT.noticeRaidedText : UI_TEXT.noticeRaidedBeatenText, {
          province,
          country,
        }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'estranged': {
      const country = countryName(game, text, notice.by)
      return {
        ...common,
        title: t(UI_TEXT.noticeEstrangedTitle, { country }),
        body: t(UI_TEXT.noticeEstrangedText, { country }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'framed': {
      const country = countryName(game, text, notice.victim)
      return {
        ...common,
        title: t(UI_TEXT.noticeFramedTitle, { country }),
        body: t(UI_TEXT.noticeFramedText, { country }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'estrangementExposed': {
      const country = countryName(game, text, notice.by)
      return {
        ...common,
        title: t(UI_TEXT.noticeEstrangementExposedTitle, { country }),
        body:
          notice.as === notice.country
            ? t(UI_TEXT.noticeEstrangementExposedOursText, { country })
            : t(UI_TEXT.noticeEstrangementExposedText, {
                country,
                as: countryName(game, text, notice.as),
              }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'memberLeft': {
      const country = countryName(game, text, notice.member)
      return {
        ...common,
        title: t(UI_TEXT.noticeMemberLeftTitle, { country }),
        body: t(UI_TEXT.noticeMemberLeftText, { country }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'brokeAway': {
      const province = textProvinceName(text)(notice.province)
      const months = String(rules.military.war.breakawayMonths)
      return {
        ...common,
        province: notice.province,
        title: t(UI_TEXT.noticeBrokeAwayTitle, { province }),
        body:
          notice.to === null
            ? t(UI_TEXT.noticeBrokeAwayUnowned, { province, months })
            : t(UI_TEXT.noticeBrokeAwayReturns, {
                province,
                months,
                country: countryName(game, text, notice.to),
              }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'peace': {
      const list = (items: readonly string[]) => items.join(t(UI_TEXT.listSeparator))
      const lines: string[] = []
      if (notice.provinces.length > 0) {
        const provinces = list(notice.provinces.map(textProvinceName(text)))
        lines.push(
          t(notice.lost ? UI_TEXT.noticePeaceTheyTake : UI_TEXT.noticePeaceProvinces, {
            provinces,
          }),
        )
      }
      if (notice.terms.length > 0) {
        const terms = list(notice.terms.map((term) => t(peaceTermKey(term))))
        lines.push(t(UI_TEXT.noticePeaceTerms, { terms }))
      }
      return {
        ...common,
        title: t(
          notice.capitulated === 'us'
            ? UI_TEXT.noticePeaceYouCapitulatedTitle
            : notice.capitulated === 'them'
              ? UI_TEXT.noticePeaceCapitulatedTitle
              : UI_TEXT.noticePeaceTitle,
          { country: countryName(game, text, notice.with) },
        ),
        body: lines.length > 0 ? lines.join(' ') : t(UI_TEXT.noticePeaceWhite),
        options: ok(t(notice.capitulated === 'us' ? UI_TEXT.noticePeaceAccept : UI_TEXT.noticeOk)),
      }
    }
    case 'greatRevoltRose': {
      const provinces = notice.provinces.map(textProvinceName(text)).join(t(UI_TEXT.listSeparator))
      return {
        ...common,
        title: t(`greatRevolt.${notice.cause}.name`),
        body: [
          text.plural(NOTICE_GREAT_REVOLT_ROSE, notice.regiments, { provinces }),
          text.plural(NOTICE_GREAT_REVOLT_WAIT, notice.months),
        ].join(' '),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'greatRevoltBeaten':
      return {
        ...common,
        title: t(UI_TEXT.noticeGreatRevoltBeatenTitle, {
          cause: t(`greatRevolt.${notice.cause}.name`),
        }),
        body: t(UI_TEXT.noticeGreatRevoltBeatenText),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    case 'greatRevoltBrokeAway': {
      const provinces = notice.provinces.map(textProvinceName(text)).join(t(UI_TEXT.listSeparator))
      return {
        ...common,
        title: t(UI_TEXT.noticeGreatRevoltBrokeAwayTitle, {
          cause: t(`greatRevolt.${notice.cause}.name`),
        }),
        body:
          notice.to === null
            ? t(UI_TEXT.noticeGreatRevoltBrokeAwayUnowned, { provinces })
            : t(UI_TEXT.noticeGreatRevoltBrokeAwayTo, {
                provinces,
                country: countryName(game, text, notice.to),
              }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'explored': {
      const province = textProvinceName(text)(notice.province)
      const gold = rules.factions.colonization?.responses.find((r) => r.id === 'trade')?.gold ?? 0
      const body = {
        welcome: () => t(UI_TEXT.noticeExploredWelcome, { province }),
        trade: () =>
          t(UI_TEXT.noticeExploredTrade, {
            province,
            gold: text.number(toNumber(gold), { decimals: 0 }),
          }),
        resist: () => t(UI_TEXT.noticeExploredResist, { province }),
      }[notice.response]()
      return {
        ...common,
        province: notice.province,
        title: t(UI_TEXT.noticeExploredTitle, { province }),
        body,
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'settled':
    case 'siteLost': {
      const province = textProvinceName(text)(notice.province)
      const settled = notice.notice === 'settled'
      return {
        ...common,
        province: notice.province,
        title: t(settled ? UI_TEXT.noticeSettledTitle : UI_TEXT.noticeSiteLostTitle, { province }),
        body: t(settled ? UI_TEXT.noticeSettledText : UI_TEXT.noticeSiteLostText, { province }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'landSettled':
    case 'landSiteLost': {
      const province = textProvinceName(text)(notice.province)
      const settled = notice.notice === 'landSettled'
      const body = settled
        ? t(notice.core ? UI_TEXT.noticeLandSettledCore : UI_TEXT.noticeLandSettledText, {
            province,
          })
        : t(UI_TEXT.noticeLandSiteLostText, { province })
      return {
        ...common,
        province: notice.province,
        title: t(settled ? UI_TEXT.noticeLandSettledTitle : UI_TEXT.noticeLandSiteLostTitle, {
          province,
        }),
        body,
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'rebelsRose': {
      const province = textProvinceName(text)(notice.province)
      return {
        ...common,
        province: notice.province,
        title: t(UI_TEXT.noticeRebelsRoseTitle, { province }),
        body: text.plural(NOTICE_REBELS_ROSE, notice.regiments, { province }),
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'navalBattle': {
      const zone = textProvinceName(text)(notice.zone)
      const ships = (n: number) => text.plural(NAVAL_SHIPS, n)
      const told = t(UI_TEXT.noticeNavalBattleText, {
        sunk: ships(notice.sunk),
        enemy:
          notice.enemy === PIRATES
            ? t(UI_TEXT.noticeNavalBattlePirates)
            : countryName(game, text, notice.enemy),
        enemySunk: ships(notice.enemySunk),
      })
      const fate = t(
        notice.loserFate === 'sunk'
          ? UI_TEXT.noticeNavalBattleSunk
          : UI_TEXT.noticeNavalBattleRetreated,
      )
      return {
        ...common,
        province: notice.zone,
        title: t(notice.won ? UI_TEXT.noticeNavalBattleWon : UI_TEXT.noticeNavalBattleLost, {
          zone,
        }),
        body: `${told} ${fate}`,
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
    case 'battle': {
      const province = textProvinceName(text)(notice.province)
      const soldiers = (f: Fixed) => text.number(Math.round(toNumber(f)), { decimals: 0 })
      const rebels = notice.enemy === REBELS
      const enemy = rebels ? t(UI_TEXT.noticeBattleRebels) : countryName(game, text, notice.enemy)
      const loser = notice.won
        ? rebels
          ? t(UI_TEXT.noticeBattleRebelsSubject)
          : enemy
        : t(UI_TEXT.noticeBattleOurs)
      const told = t(UI_TEXT.noticeBattleText, {
        lost: soldiers(notice.lost),
        enemy,
        enemyLost: soldiers(notice.enemyLost),
      })
      const fate = t(
        notice.loserFate === 'annihilated'
          ? UI_TEXT.noticeBattleAnnihilated
          : UI_TEXT.noticeBattleRetreated,
        { loser },
      )
      return {
        ...common,
        province: notice.province,
        title: t(notice.won ? UI_TEXT.noticeBattleWon : UI_TEXT.noticeBattleLost, { province }),
        body: `${told} ${fate}`,
        options: ok(t(UI_TEXT.noticeOk)),
      }
    }
  }
}

/** The pop-up for a question another country puts to `country`: its two answers, and what each brings. */
function askPopup(
  game: GameState,
  rules: GameRules,
  country: string,
  waiting: Extract<PendingEvent, { kind: 'ask' }>,
  more: number,
  text: Text,
): EventPopupView {
  const { t } = text
  const { ask } = waiting
  const names = (list: readonly string[]) =>
    list.map((c) => countryName(game, text, c)).join(t(UI_TEXT.listSeparator))
  const war = ask.kind === 'treaty' ? null : warById(game, ask.war)
  const asker = ask.kind === 'callToArms' ? ask.caller : ask.from
  const who = countryName(game, text, asker)
  const line = (lineText: string, note: string, article: string): EffectLineView => ({
    text: lineText,
    note,
    article,
  })
  const again = [
    line(
      t(UI_TEXT.askAgain, { months: String(rules.military.war.peace.askAgainMonths) }),
      t(UI_TEXT.askAgainNote),
      'peace',
    ),
  ]
  const answer = (accept: boolean) => {
    const problem = commandRefusal(game, rules, country, {
      type: 'answerAsk',
      instance: waiting.instance,
      accept,
    })
    return problem === null ? null : refusalText(text, problem, rules.calendar)
  }
  const common = { instance: waiting.instance, kind: 'ask' as const, province: null, waiting: more }
  const option = (id: 'accept' | 'refuse', label: string, lines: EffectLineView[]) => ({
    id,
    label,
    lines,
    disabled: answer(id === 'accept'),
  })
  switch (ask.kind) {
    case 'callToArms': {
      const side = war ? sideIn(war, ask.caller) : null
      // Bound elsewhere, the player may only stay out, and that costs nothing.
      const free = war !== null && side !== null && joinConflicted(game, war, country, side)
      const change = signedPoints(text, rules.military.war.joining.refusedRelationship)
      return {
        ...common,
        title: t(UI_TEXT.askCallTitle, { country: who }),
        body: t(UI_TEXT.askCallBody, {
          country: who,
          attackers: names(war?.sides.attackers ?? []),
          defenders: names(war?.sides.defenders ?? []),
        }),
        options: [
          option('accept', t(UI_TEXT.askCallAccept), []),
          option(
            'refuse',
            t(UI_TEXT.askCallRefuse),
            free
              ? []
              : [
                  line(
                    t(UI_TEXT.askCallRefuseLine, { country: who, change }),
                    t(UI_TEXT.askCallRefuseNote),
                    'war',
                  ),
                ],
          ),
        ],
      }
    }
    case 'peace': {
      const note = t(UI_TEXT.askPeaceNote)
      const given = [
        ...ask.provinces.map((p) =>
          line(t(UI_TEXT.askPeaceProvince, { province: textProvinceName(text)(p) }), note, 'peace'),
        ),
        ...ask.terms.map((term) => line(t(peaceTermKey(term)), note, 'peace')),
      ]
      return {
        ...common,
        title: t(UI_TEXT.askPeaceTitle, { country: who }),
        body: t(UI_TEXT.askPeaceBody, { country: who }),
        options: [
          option(
            'accept',
            t(UI_TEXT.askPeaceAccept),
            given.length > 0 ? given : [line(t(UI_TEXT.askPeaceWhite), note, 'peace')],
          ),
          option('refuse', t(UI_TEXT.askPeaceRefuse), again),
        ],
      }
    }
    case 'separatePeace': {
      const side = war ? sideIn(war, ask.from) : null
      const leader = war && side !== null ? leaderOf(war, side) : ask.from
      return {
        ...common,
        title: t(UI_TEXT.askLeaveTitle, { country: who }),
        body: t(UI_TEXT.askLeaveBody, {
          country: who,
          leader: countryName(game, text, leader),
          years: String(rules.military.war.truceYears),
        }),
        options: [
          option('accept', t(UI_TEXT.askLeaveAccept), []),
          option('refuse', t(UI_TEXT.askLeaveRefuse), again),
        ],
      }
    }
    case 'treaty': {
      const treaty = t(`treaty.${ask.treaty}.name`)
      return {
        ...common,
        title: t(UI_TEXT.askTreatyTitle, { country: who, treaty }),
        body: t(UI_TEXT.askTreatyBody, { country: who, treaty }),
        options: [
          option('accept', t(UI_TEXT.askTreatyAccept), []),
          option('refuse', t(UI_TEXT.askTreatyRefuse), [
            line(t(UI_TEXT.askTreatyRefuseLine), t(UI_TEXT.askTreatyRefuseNote), 'diplomacy'),
          ]),
        ],
      }
    }
  }
}

/** The pop-up for the oldest event, result or notice waiting for `country`, or null when none waits. */
export function eventPopupView(
  game: GameState,
  rules: GameRules,
  country: string,
  text: Text,
  provinceName: (key: string) => string,
): EventPopupView | null {
  const here = game.countries[country]
  if (!here) throw new Error(`no country "${country}"`)
  const first = here.pending[0]
  if (!first) return null
  if (first.kind === 'notice') return noticePopup(game, rules, first, here.pending.length - 1, text)
  if (first.kind === 'ask')
    return askPopup(game, rules, country, first, here.pending.length - 1, text)
  const event = rules.events.events.find((e) => e.id === first.event)
  if (!event) throw new Error(`no event "${first.event}"`)
  const { t } = text
  const params = eventParams(game, rules, country, first.targets, text, provinceName)
  const common = {
    instance: first.instance,
    title: t(`event.${event.id}.title`, params),
    province: event.scope === 'province' ? first.targets.province : null,
    waiting: here.pending.length - 1,
  }

  if (first.kind === 'event') {
    return {
      ...common,
      kind: 'event',
      body: t(`event.${event.id}.text`, params),
      options: event.options.map((o) => {
        const lines = effectLines(
          game,
          rules,
          country,
          first.targets,
          o.effects,
          text,
          provinceName,
        )
        const problem = eventOptionProblem(game, rules, country, first.targets, o)
        return {
          id: o.id,
          label: t(`event.${event.id}.option.${o.id}`),
          lines:
            lines.length > 0
              ? lines
              : [
                  {
                    text: t(UI_TEXT.effectNothing),
                    note: t(UI_TEXT.explainNothing),
                    article: 'events',
                  },
                ],
          disabled: problem === null ? null : refusalText(text, problem),
        }
      }),
    }
  }

  const outcome = event.options
    .find((o) => o.id === first.option)
    ?.effects.flatMap((e): readonly { id: string; effects: readonly PlainEffect[] }[] =>
      e.kind === 'gamble'
        ? e.outcomes
        : e.kind === 'repel'
          ? [e.repelled, e.raided]
          : e.kind === 'raiders' || e.kind === 'estrangement'
            ? [e.success, e.failure]
            : [],
    )
    .find((o) => o.id === first.outcome)
  // A revolt with no province to rise did nothing; the outcome's own text would say otherwise.
  const fizzled =
    first.targets.province === null && (outcome?.effects.some((e) => e.kind === 'revolt') ?? false)
  return {
    ...common,
    kind: 'result',
    body: fizzled
      ? t(UI_TEXT.eventNoProvince)
      : t(`event.${event.id}.outcome.${first.outcome}`, params),
    options: [{ id: 'ok', label: t(UI_TEXT.eventSoBeIt), lines: [], disabled: null }],
  }
}

/**
 * One note per timed modifier of `kinds` on `country` in `provinces` (null for country-wide ones), in the
 * order they were added: "Hold a royal festival +10 · 8 months left". With `after`, only those still standing
 * after that day (a stability target modifier counts only if it lasts past the next close).
 */
export function modifierNotes(
  game: GameState,
  rules: GameRules,
  country: string,
  kinds: readonly ModifierKind[],
  provinces: readonly (string | null)[],
  text: Text,
  provinceName: (key: string) => string,
  after: number | null = null,
): string[] {
  const here = game.countries[country]
  if (!here) return []
  const { t } = text
  return here.modifiers
    .filter(
      (m) =>
        kinds.includes(m.kind) &&
        provinces.includes(m.province) &&
        (after === null || m.until > after),
    )
    .map((m) => {
      const source =
        m.from === 'decision'
          ? t(`decision.${m.source}.name`)
          : m.from === 'dynasty'
            ? t(`ui.dynasty.${m.source}`)
            : t(
                m.from === 'military'
                  ? `ui.military.modifier.${m.source}`
                  : `event.${m.source}.title`,
                { province: m.province === null ? '' : provinceName(m.province) },
              )
      if (m.until === Number.MAX_SAFE_INTEGER) {
        return t(UI_TEXT.modifierUntilPeace, {
          source,
          amount: modifierAmount(text, m.kind, m.amount),
        })
      }
      // Past its end day it still applies until the 1st removes it: never "0 months left".
      return text.plural(MODIFIER_LEFT, Math.max(1, monthsUntil(rules, game.day, m.until)), {
        source,
        amount: modifierAmount(text, m.kind, m.amount),
      })
    })
}
