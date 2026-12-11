import { rulerEffects } from './dynasty'
import { outsideEconomy } from './economy-state'
import { mul, ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { buildingWorks } from './ownership'
import type { ResearchCategory } from './research-rules'

// Each country's research: what it has finished, what it works on, and the research it earns a day.

export interface CountryResearch {
  /** Finished projects, in the order they finished. */
  finished: readonly string[]
  /** Each category's active project; a category absent is idle. */
  active: Readonly<Partial<Record<ResearchCategory, string>>>
  /** Research put into each unfinished project so far, kept while it is set aside. */
  progress: Readonly<Record<string, Fixed>>
  /** Research earned with nowhere to go, spent on the next pick. */
  pool: Fixed
  /** The gold boost is on. */
  boost: boolean
  /** Each stat's total from the finished projects, before its cap. */
  bonuses: Readonly<Record<string, Fixed>>
  /** Everything the finished projects unlocked. */
  unlocks: readonly string[]
}

/** Every country's research, by country ID. */
export type ResearchState = Readonly<Record<string, CountryResearch>>

/** The stat totals and unlocks of `finished`. */
export function bonusesOf(
  rules: GameRules,
  finished: readonly string[],
): { bonuses: Record<string, Fixed>; unlocks: string[] } {
  const bonuses: Record<string, Fixed> = {}
  const unlocks: string[] = []
  for (const id of finished) {
    const project = rules.research.projects.find((p) => p.id === id)
    for (const effect of project?.effects ?? []) {
      if (effect.kind === 'stat') bonuses[effect.stat] = (bonuses[effect.stat] ?? 0) + effect.amount
      else if (!unlocks.includes(effect.unlock)) unlocks.push(effect.unlock)
    }
  }
  return { bonuses, unlocks }
}

/** Every country's research at the start: its starting finished projects, nothing active. */
export function startingResearch(rules: GameRules): ResearchState {
  return Object.fromEntries(
    rules.countries.map((id) => {
      const finished = rules.start.research[id] ?? []
      return [
        id,
        {
          finished,
          active: {},
          progress: {},
          pool: 0,
          boost: false,
          ...bonusesOf(rules, finished),
        },
      ]
    }),
  )
}

/** `amounts` summed with each after the first worth `further` of the one before. */
export function fallingTotal(amounts: readonly Fixed[], further: Fixed): Fixed {
  let factor = ONE
  let total = 0
  for (const amount of amounts) {
    total += mul(amount, factor)
    factor = mul(factor, further)
  }
  return total
}

/**
 * What `country` earns a day: its capital-only buildings' research in full (the palace), every other
 * building's (each university) at 80% of the one before in map order, the ruler's trait on the sum, then the
 * boost on that when it is on. Only its own provinces that are in its economy count.
 */
export function researchPoints(
  state: GameState,
  rules: GameRules,
  country: string,
): {
  palace: Fixed
  universities: readonly { province: string; amount: Fixed }[]
  trait: Fixed
  boost: Fixed
  total: Fixed
} {
  let palace = 0
  const raw: { province: string; amount: Fixed }[] = []
  for (const province of rules.provinces) {
    const here = state.provinces[province.key]
    if (!here || here.owner !== country || outsideEconomy(here)) continue
    for (const id of here.buildings) {
      const building = rules.buildings.find((b) => b.id === id)
      if (!building || !buildingWorks(state, building, province.key)) continue
      const amount = { ...building.effects, ...building.inTerrain[province.terrain] }.researchPerDay
      if (!amount) continue
      if (building.where.capital) palace += amount
      else raw.push({ province: province.key, amount })
    }
  }
  let factor = ONE
  const universities = raw.map((u) => {
    const amount = mul(u.amount, factor)
    factor = mul(factor, rules.research.furtherUniversity)
    return { province: u.province, amount }
  })
  const base = universities.reduce((sum, u) => sum + u.amount, palace)
  const trait = rulerEffects(state, rules, country).research
  const withTrait = mul(base, ONE + trait)
  const boost = state.research[country]?.boost ? mul(withTrait, rules.research.boost) : 0
  return { palace, universities, trait, boost, total: withTrait + boost }
}
