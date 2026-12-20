import type { Text } from '../data/localization'
import {
  breakawayDayOf,
  daysInYear,
  isRegency,
  localCauses,
  localStability,
  luxuryVariety,
  meterValue,
  nextFirst,
  provinceFactionLines,
  projectedTarget,
  REBELS,
  revoltRisk,
  toNumber,
  type Fixed,
  type GameRules,
  type GameState,
} from '../sim'
import type { StabilityShade } from '../render/map-modes'
import type { Breakdown, TooltipRow } from './economy-view'
import { modifierNotes, textProvinceName } from './event-view'
import { roundToTotal } from './round-to-total'
import { factionAmount, factionNotes } from './faction-text'
import { GOVERNMENT_GREAT_REVOLT, LUXURY_VARIETY, UI_TEXT } from './text-keys'
import { provinceResearchNotes } from './research-view'

// Stability as the top bar, the Government panel and the province panel show it. Every number comes from
// the state's record, so a tooltip's rows add up to the change in its title.

export interface StabilityView {
  /** "Stability 46 -2" (last month's change), or "Stability 50" before a month ends. */
  text: string
  change: string | null
  direction: 'up' | 'down' | 'none'
  breakdown: Breakdown
}

const ARTICLE = 'stability'

const points = (f: Fixed) => toNumber(f)

/** National stability for `country`: its value, last month's change and how it was made. */
export function stabilityView(
  game: GameState,
  rules: GameRules,
  country: string,
  text: Text,
): StabilityView {
  const state = game.countries[country]
  if (!state) throw new Error(`no country "${country}"`)
  const { t } = text
  const whole = (n: number) => text.number(n, { decimals: 0 })
  const signedWhole = (n: number) => text.number(n, { decimals: 0, signed: true })
  const record = state.lastStability
  const name = t(UI_TEXT.stabilityName)
  const value = whole(points(state.stability))

  // Where it is heading: the target the next 1st will set if the tax level, treasury and luxuries hold.
  const { target, causes } = projectedTarget(game, rules, country)
  const { contentment } = rules.government
  // The share behind a cause, in percent, so the two always agree.
  const shareBehind = (cause: Fixed, full: Fixed) => (full === 0 ? 0 : (cause / full) * 100)
  const level = t(`taxLevel.${state.taxLevel}.name`)
  const notes = [
    t(UI_TEXT.stabilityHeading, { target: whole(points(target)) }),
    t(UI_TEXT.stabilityBase, { value: whole(points(rules.government.stability.base)) }),
    t(UI_TEXT.stabilityTaxLevel, { name: level, change: signedWhole(points(causes.taxLevel)) }),
    t(UI_TEXT.stabilityHappy, {
      share: whole(shareBehind(causes.happy, contentment.happy)),
      change: signedWhole(points(causes.happy)),
    }),
  ]
  if (causes.unhappy !== 0) {
    notes.push(
      t(UI_TEXT.stabilityUnhappy, {
        share: whole(shareBehind(causes.unhappy, contentment.unhappy)),
        change: signedWhole(points(causes.unhappy)),
      }),
    )
  }
  // The kinds behind the cause, from the month `projectedTarget` reads.
  const variety = luxuryVariety(state.month.days > 0 ? state.month : state.lastMonth)
  if (causes.variety !== 0) {
    notes.push(
      text.plural(LUXURY_VARIETY, variety, {
        count: variety,
        change: signedWhole(points(causes.variety)),
      }),
    )
  }
  if (causes.treasury !== 0) {
    notes.push(t(UI_TEXT.stabilityTreasury, { change: signedWhole(points(causes.treasury)) }))
  }
  if (causes.advisor !== 0) {
    notes.push(t(UI_TEXT.stabilityAdvisor, { change: signedWhole(points(causes.advisor)) }))
  }
  if (causes.slaves !== 0) {
    notes.push(t(UI_TEXT.stabilitySlaves, { change: signedWhole(points(causes.slaves)) }))
  }
  if (causes.ruler !== 0) {
    const dynasty = state.dynasty!
    const change = signedWhole(points(causes.ruler))
    notes.push(
      isRegency(rules, dynasty, game.day)
        ? t(UI_TEXT.stabilityRegency, { change })
        : t(UI_TEXT.stabilityRuler, { trait: t(`trait.${dynasty.ruler.trait}.name`), change }),
    )
  }
  notes.push(...factionNotes(game, rules, country, 'stability.target', text))
  // Only those that will still count at the next close, as "Heading to" counts them.
  notes.push(
    ...modifierNotes(
      game,
      rules,
      country,
      ['stabilityTarget'],
      [null],
      text,
      textProvinceName(text),
      nextFirst(rules, game.day),
    ),
  )
  // This month's pushes from events, applied at the next close.
  if (state.month.stabilityEvents !== 0) {
    notes.push(
      t(UI_TEXT.stabilityEventsPending, {
        change: signedWhole(points(state.month.stabilityEvents)),
      }),
    )
  }

  if (record === null) {
    notes.push(t(UI_TEXT.stabilityNoMonthYet))
    return {
      text: t(UI_TEXT.stability, { value }),
      change: null,
      direction: 'none',
      breakdown: { title: name, rows: [], notes, article: ARTICLE },
    }
  }

  const total = points(state.stability - record.before)
  const change = signedWhole(total)
  const shown = Math.round(total)
  return {
    text: t(UI_TEXT.resource, { name, value, change }),
    change,
    direction: shown > 0 ? 'up' : shown < 0 ? 'down' : 'none',
    breakdown: {
      title: t(UI_TEXT.econLastMonth, { name, change }),
      rows: wholeRows(text, [
        [t(UI_TEXT.stabilityMoved), record.moved],
        [t(UI_TEXT.stabilityHarvest), record.harvest],
        [t(UI_TEXT.stabilityEvents), record.events],
      ]),
      notes,
      article: ARTICLE,
    },
  }
}

/** Labelled points, rounded to whole points that add up; lines that are 0 are left out. */
function wholeRows(text: Text, lines: readonly [string, Fixed][]): TooltipRow[] {
  const kept = lines.filter(([, v]) => v !== 0)
  const rounded = roundToTotal(
    kept.map(([, v]) => points(v)),
    0,
  )
  return kept.map(([label], i) => ({
    label,
    value: text.number(rounded[i]!, { decimals: 0, signed: true }),
  }))
}

/**
 * National first, unsigned and always shown, then each local cause that isn't 0, signed: all rounded
 * together to whole points so they add up to the local stability shown.
 */
function localRows(text: Text, lines: readonly [string, Fixed][]): TooltipRow[] {
  const kept = lines.filter(([, v], i) => i === 0 || v !== 0)
  const rounded = roundToTotal(
    kept.map(([, v]) => points(v)),
    0,
  )
  return kept.map(([label], i) => ({
    label,
    value: text.number(rounded[i]!, { decimals: 0, signed: i > 0 }),
  }))
}

export interface GovernmentView {
  stability: StabilityView
  /** Lowest to highest; `pressed` on the current one; tooltip "High: tax +20%, stability target -10". */
  taxLevels: { id: string; name: string; pressed: boolean; tooltip: string }[]
  /** The current level's tooltip text, shown under the buttons. */
  taxNote: string
  /** The country's provinces in revolt, in map order. */
  revolts: { key: string; name: string }[]
  /** Each great revolt of the country's: "The Uprising in B, E: rebels ×20; breaks away in 4 months unless beaten". */
  greatRevolts: string[]
}

/** The Government panel for `country`. `provinceName` names a province by its key. */
export function governmentView(
  game: GameState,
  rules: GameRules,
  country: string,
  text: Text,
  provinceName: (key: string) => string,
): GovernmentView {
  const state = game.countries[country]
  if (!state) throw new Error(`no country "${country}"`)
  const { t } = text
  const signedWhole = (n: number) => text.number(n, { decimals: 0, signed: true })
  const taxLevels = rules.government.taxLevels.map((level) => {
    const name = t(`taxLevel.${level.id}.name`)
    return {
      id: level.id,
      name,
      pressed: level.id === state.taxLevel,
      tooltip: t(UI_TEXT.taxLevelTooltip, {
        name,
        tax: signedWhole(points(level.tax) * 100),
        stability: signedWhole(points(level.stability)),
      }),
    }
  })
  return {
    stability: stabilityView(game, rules, country, text),
    taxLevels,
    taxNote: taxLevels.find((l) => l.pressed)?.tooltip ?? '',
    revolts: rules.provinces
      .filter((p) => game.provinces[p.key]?.owner === country && game.provinces[p.key]?.revolt)
      .map((p) => ({ key: p.key, name: provinceName(p.key) })),
    greatRevolts: game.greatRevolts
      .filter((r) => r.country === country)
      .map((r) => {
        const left = breakawayDayOf(rules, r) - game.day
        // To the nearest month: the calendar's months are uneven.
        const months = Math.max(1, Math.round((left * 12) / daysInYear(rules.calendar)))
        let regiments = 0
        for (const a of Object.values(game.military.armies)) {
          if (a.country === REBELS && r.provinces.includes(a.province))
            regiments += a.regiments.length
        }
        return text.plural(GOVERNMENT_GREAT_REVOLT, months, {
          cause: t(`greatRevolt.${r.cause}.name`),
          provinces: r.provinces.map(provinceName).join(t(UI_TEXT.listSeparator)),
          regiments: String(regiments),
        })
      }),
  }
}

export interface ProvinceStabilityView {
  /** Its local stability, e.g. "38". */
  text: string
  /** National + each local cause. */
  breakdown: Breakdown
  /** "Revolt risk: none" or "Revolt risk: 2.0% a month"; null while in revolt. */
  risk: string | null
}

/**
 * An owned province's local stability, from today's causes (a patrol office counts once it stands); null on
 * unowned land.
 */
export function provinceStabilityView(
  game: GameState,
  rules: GameRules,
  key: string,
  text: Text,
): ProvinceStabilityView | null {
  const here = game.provinces[key]
  const owner = here?.owner
  if (!owner || !here) return null
  const { t } = text
  const whole = (n: number) => text.number(n, { decimals: 0 })
  const national = game.countries[owner]!.stability
  const local = localStability(game, rules, key)
  const causes = localCauses(game, rules, key)
  const capped =
    local -
    (national +
      causes.buildings +
      causes.shortfall +
      causes.events +
      causes.nonCore +
      causes.contentment)
  const value = whole(points(local))
  // The player's regional meters add to its risk: "Legitimacy 12: revolt risk +4%".
  const region = rules.provinces.find((p) => p.key === key)?.region
  const meterLines = provinceFactionLines(game, rules, key, 'revolt.risk')
  const chance = revoltRisk(rules, local) + meterLines.reduce((sum, l) => sum + l.amount, 0)
  const meterNotes = meterLines.map((l) =>
    t(UI_TEXT.revoltMeterRisk, {
      name: t(`meter.${l.meter}.name`),
      value: whole(points(meterValue(game, rules, owner, l.meter, region ?? null) ?? 0)),
      amount: factionAmount(text, 'revolt.risk', l.amount),
    }),
  )
  return {
    text: value,
    breakdown: {
      title: t(UI_TEXT.stability, { value }),
      rows: localRows(text, [
        [t(UI_TEXT.stabilityNational), national],
        [t(UI_TEXT.stabilityBuildings), causes.buildings],
        [t(UI_TEXT.stabilityShortfall), causes.shortfall],
        [t(UI_TEXT.stabilityEvents), causes.events],
        [t(UI_TEXT.stabilityNotCore), causes.nonCore],
        [t(UI_TEXT.stabilityContentment), causes.contentment],
        [t(UI_TEXT.stabilityCapped), capped],
      ]),
      notes: [
        ...modifierNotes(
          game,
          rules,
          owner,
          ['localStability'],
          [key],
          text,
          textProvinceName(text),
        ),
        ...provinceResearchNotes(game, rules, key, ['localStability'], text),
        ...meterNotes,
      ],
      article: ARTICLE,
    },
    risk: here.revolt
      ? null
      : chance === 0
        ? t(UI_TEXT.revoltRiskNone)
        : t(UI_TEXT.revoltRisk, { chance: text.number(points(chance) * 100, { decimals: 1 }) }),
  }
}

/** "In revolt: …" for a province in revolt, else null. */
export function revoltText(
  game: GameState,
  rules: GameRules,
  key: string,
  text: Text,
): string | null {
  if (!game.provinces[key]?.revolt) return null
  const threshold = text.number(points(rules.government.revolt.threshold), { decimals: 0 })
  return text.t(UI_TEXT.provinceInRevolt, { threshold })
}

/**
 * The stability map mode's shades: each owned land province's local stability (as the province panel shows
 * it) and revolt, by map province ID. `ids` maps a province's key to its map ID.
 */
export function stabilityShades(
  game: GameState,
  rules: GameRules,
  ids: ReadonlyMap<string, number>,
): Map<number, StabilityShade> {
  const shades = new Map<number, StabilityShade>()
  for (const p of rules.provinces) {
    const id = ids.get(p.key)
    const here = game.provinces[p.key]
    if (!here || here.owner === null || id === undefined) continue
    shades.set(id, { local: points(localStability(game, rules, p.key)), revolt: here.revolt })
  }
  return shades
}

/**
 * What the shades depend on, as one string: each country's stability, and each province's stored stability,
 * shortfall, buildings and revolt. Equal signatures give equal shades, so the map re-tints only on change.
 */
export function stabilitySignature(game: GameState): string {
  const countries = Object.values(game.countries).map((c) => c.stability)
  const provinces = Object.values(game.provinces).map(
    (p) => `${p.stability}/${p.shortfall}/${p.buildings.length}/${p.revolt ? 1 : 0}`,
  )
  return `${countries.join(',')}|${provinces.join(',')}`
}
