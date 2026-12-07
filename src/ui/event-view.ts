import type { Text } from '../data/localization'
import {
  effectFood,
  effectGold,
  ageOf,
  canMarry,
  monthsUntil,
  optionProblem,
  spreadChance,
  toNumber,
  type Effect,
  type EventTargets,
  type Fixed,
  type GameRules,
  type GameState,
  type ModifierKind,
  type PlainEffect,
  type Refusal,
} from '../sim'
import {
  MODIFIER_LEFT,
  modifierEffectKey,
  PLOT_COOLDOWN,
  provinceNameKey,
  UI_TEXT,
} from './text-keys'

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
  kind: 'event' | 'result'
  title: string
  body: string
  /** The event's province key, for the title's link; null for none. */
  province: string | null
  /** Options for an event; one ("So be it") for a result. */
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
  const ruler = game.countries[country]?.dynasty?.ruler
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
    person: personName(game, country, targets.person, text) ?? '',
    trait: traitName(game, country, targets.person, text),
    ruler: ruler ? t(`name.given.${ruler.given}`) : '',
  }
}

/** The trait of a family member as text, or '' when they are no longer in the family. */
function traitName(game: GameState, country: string, person: string | null, text: Text): string {
  const found = familyMember(game, country, person)
  return found ? text.t(`trait.${found.trait}.name`) : ''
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

/**
 * A family member's name as an effect line gives it, or null when they are no longer in `country`'s family.
 * (Task 6 gives them their titles.)
 */
export function personName(
  game: GameState,
  country: string,
  person: string | null,
  text: Text,
): string | null {
  const found = familyMember(game, country, person)
  return found ? text.t(`name.given.${found.given}`) : null
}

/** The ruler, spouse or child of `country` with this ID, or undefined. */
function familyMember(game: GameState, country: string, person: string | null) {
  const dynasty = game.countries[country]?.dynasty
  if (!dynasty || person === null) return undefined
  return [dynasty.ruler, ...(dynasty.spouse ? [dynasty.spouse] : []), ...dynasty.children].find(
    (p) => p.id === person,
  )
}

/** A refusal as the player reads it; a plot's cooldown counts its years. */
export function refusalText(text: Text, refusal: Refusal): string {
  if (refusal.reason === PLOT_COOLDOWN) {
    return text.plural(refusal.reason, Number(refusal.params.years), {})
  }
  return text.t(refusal.reason, refusal.params)
}

/** Each effect kind's explanation key and wiki article, for its line's tooltip. */
const EXPLAINED: Record<PlainEffect['kind'] | 'gamble', { key: string; article: string }> = {
  gold: { key: UI_TEXT.explainGold, article: 'gold-and-tax' },
  food: { key: UI_TEXT.explainFood, article: 'food' },
  stability: { key: UI_TEXT.explainStability, article: 'stability' },
  population: { key: UI_TEXT.explainPopulation, article: 'population' },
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
  const params = eventParams(game, country, targets, text, provinceName)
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
      case 'stability':
        return t(UI_TEXT.effectStability, { amount: signedWhole(text, toNumber(e.points)) })
      case 'population':
        return province === null
          ? null
          : t(UI_TEXT.effectPopulation, {
              province: params.province!,
              amount: signedPercent(text, e.share),
            })
      case 'modifier': {
        const line = text.plural(modifierEffectKey(e.modifier), e.months, {
          amount: modifierAmount(text, e.modifier, e.amount),
        })
        if (e.on === 'country') return line
        return province === null
          ? null
          : t(UI_TEXT.effectHere, { province: params.province!, effect: line })
      }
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
        const person = personName(game, country, targets.person, text)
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

/** The pop-up for the oldest event or result waiting for `country`, or null when none waits. */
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
  // Family notices get their own view (Phase 7b, Task 6).
  if (first.kind === 'notice') return null
  const event = rules.events.events.find((e) => e.id === first.event)
  if (!event) throw new Error(`no event "${first.event}"`)
  const { t } = text
  const params = eventParams(game, country, first.targets, text, provinceName)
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
        const problem = optionProblem(game, rules, country, first.targets, o.effects)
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
    ?.effects.flatMap((e) => (e.kind === 'gamble' ? e.outcomes : []))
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
          : t(`event.${m.source}.title`, {
              province: m.province === null ? '' : provinceName(m.province),
            })
      // Past its end day it still applies until the 1st removes it: never "0 months left".
      return text.plural(MODIFIER_LEFT, Math.max(1, monthsUntil(rules, game.day, m.until)), {
        source,
        amount: modifierAmount(text, m.kind, m.amount),
      })
    })
}
