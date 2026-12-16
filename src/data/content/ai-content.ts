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
  }
}

/** Every name ai.json gives is a known country, faction or profile; the generic profiles are there. */
export function checkAi(
  file: AiFile,
  countries: ReadonlySet<string>,
  factions: ReadonlySet<string>,
  report: (file: string, field: string | null, message: string) => void,
): void {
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
  })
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
