import { fixed, percent } from '../../sim/fixed'
import type { AiRules } from '../../sim/ai-rules'
import type { WorldRules } from '../../sim/world-log'
import type { AiFile } from './ai-schemas'

/** The world's rules and the AI's: one file. */
export const AI_FILE = 'common/ai.json'

/** The profiles every game needs: for the Black Forest and its like, and for a woken dormant country. */
const GENERIC = ['defensive', 'rebel_state'] as const

export function toWorldRules(file: AiFile): WorldRules {
  return { logEntries: file.world.logEntries }
}

export function toAiRules(file: AiFile): AiRules {
  return {
    profiles: file.profiles.map((p) => ({
      id: p.id,
      friends: p.friends,
      rivals: p.rivals,
      attacks: p.attacks,
      ratio: fixed(p.ratio),
      withoutClaim: p.withoutClaim,
      armyShare: percent(p.armySharePercent),
      warArmyShare: percent(p.warArmySharePercent),
      actionsPerMonth: p.actionsPerMonth,
      prefers: p.prefers,
      tradeMinded: p.tradeMinded,
      research: p.research,
      advisors: p.advisors,
      embargoRivals: p.embargoRivals,
      navyShare: percent(p.navySharePercent),
      guardsColonialLanes: p.guardsColonialLanes,
      habits: p.habits.raids ? { raids: { months: p.habits.raids.months } } : {},
    })),
    countries: file.countries,
    armyEveryDays: file.armyEveryDays,
    retreatWithin: file.retreatWithin,
    attackRatio: fixed(file.attackRatio),
    reserveMonths: file.reserveMonths,
    minStability: fixed(file.minStability),
    warManpower: percent(file.warManpowerPercent),
    peace: {
      demandAt: fixed(file.peace.demandAt),
      whiteAt: fixed(file.peace.whiteAt),
      whiteStability: fixed(file.peace.whiteStability),
      whiteYears: file.peace.whiteYears,
    },
    economy: {
      tax: {
        high: file.economy.tax.high,
        moderate: file.economy.tax.moderate,
        low: file.economy.tax.low,
        highFrom: fixed(file.economy.tax.highFrom),
        lowBelow: fixed(file.economy.tax.lowBelow),
      },
      foodShortDays: file.economy.foodShortDays,
      foodShortWeight: fixed(file.economy.foodShortWeight),
      fortressGoldPerMonth: fixed(file.economy.fortressGoldPerMonth),
      proposeToPlayerMonths: file.economy.proposeToPlayerMonths,
    },
    navy: { ready: percent(file.navy.readyPercent), splitFrom: file.navy.splitFrom },
  }
}

/**
 * Every name ai.json gives is a known country, faction, profile, advisor type or tax level; the generic
 * profiles are there.
 */
export function checkAi(
  file: AiFile,
  known: {
    countries: ReadonlySet<string>
    factions: ReadonlySet<string>
    advisorTypes: ReadonlySet<string>
    taxLevels: ReadonlySet<string>
    /** How many months the calendar has. */
    months: number
  },
  report: (file: string, field: string | null, message: string) => void,
): void {
  const { countries, factions } = known
  const profiles = new Set<string>()
  file.profiles.forEach((p, i) => {
    if (profiles.has(p.id)) report(AI_FILE, `profiles.${i}.id`, `duplicate profile "${p.id}"`)
    profiles.add(p.id)
    for (const key of ['friends', 'rivals'] as const) {
      for (const name of p[key]) {
        if (!countries.has(name) && !factions.has(name)) {
          report(AI_FILE, `profiles.${i}.${key}`, `unknown country or faction "${name}"`)
        }
      }
    }
    for (const month of p.habits.raids?.months ?? []) {
      if (month > known.months) {
        report(AI_FILE, `profiles.${i}.habits.raids.months`, `no month ${month} in the calendar`)
      }
    }
    for (const type of p.advisors) {
      if (!known.advisorTypes.has(type)) {
        report(AI_FILE, `profiles.${i}.advisors`, `unknown advisor type "${type}"`)
      }
    }
  })
  for (const key of ['high', 'moderate', 'low'] as const) {
    const level = file.economy.tax[key]
    if (!known.taxLevels.has(level)) {
      report(AI_FILE, `economy.tax.${key}`, `unknown tax level "${level}"`)
    }
  }
  for (const generic of GENERIC) {
    if (!profiles.has(generic)) report(AI_FILE, 'profiles', `needs the profile "${generic}"`)
  }
  for (const [country, profile] of Object.entries(file.countries)) {
    if (!countries.has(country)) report(AI_FILE, `countries.${country}`, 'unknown country')
    else if (!profiles.has(profile)) {
      report(AI_FILE, `countries.${country}`, `unknown profile "${profile}"`)
    }
  }
}
