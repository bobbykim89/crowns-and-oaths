import { rulerEffects } from './dynasty'
import type { BuildingEffects, BuildingRules, ProvinceRules } from './economy-rules'
import { outsideEconomy } from './economy-state'
import { mul, ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { factionBonus } from './meters'
import { heritageBonus } from './heritage-rules'
import { shipOf, type ShipType } from './navy-rules'
import { controllerOf, ownedBy } from './ownership'
import { staffedEffects, staffingOf, workingBuildings } from './classes'
import {
  efficiencyStat,
  EFFICIENCY_EFFECTS,
  type ResearchCategory,
  type ResearchUnlock,
} from './research-rules'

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

/** `country`'s total of `stat` from its finished projects, held to the stat's cap; none for no country. */
export function researchBonus(
  state: GameState,
  rules: GameRules,
  country: string | null,
  stat: string,
): Fixed {
  if (country === null) return 0
  const total = state.research[country]?.bonuses[stat] ?? 0
  const cap = rules.research.caps[stat]
  return cap === undefined ? total : Math.min(total, cap)
}

/** The first project, in data order, whose effects grant `unlock`; null when none does. */
export function unlockedBy(rules: GameRules, unlock: ResearchUnlock): string | null {
  const project = rules.research.projects.find((p) =>
    p.effects.some((e) => e.kind === 'unlock' && e.unlock === unlock),
  )
  return project?.id ?? null
}

/** Whether `country`'s finished projects unlocked `unlock`. */
export function hasUnlock(state: GameState, country: string, unlock: string): boolean {
  return state.research[country]?.unlocks.includes(unlock) ?? false
}

/**
 * `effects` with every number efficiency scales raised by `efficiency`: the workshop's goods and equipment
 * and the guild's luxuries but not the minerals they use, and a corruption cut no more than all of it.
 */
export function withEfficiency(effects: BuildingEffects, efficiency: Fixed): BuildingEffects {
  if (efficiency === 0) return effects
  const up = (n: Fixed) => mul(n, ONE + efficiency)
  const scaled: BuildingEffects = { ...effects }
  for (const kind of EFFICIENCY_EFFECTS) {
    if (kind === 'workshop' || kind === 'guild' || kind === 'fortress') continue
    scaled[kind] = up(effects[kind])
  }
  if (effects.fortress) scaled.fortress = { defense: up(effects.fortress.defense) }
  scaled.corruptionCut = Math.min(scaled.corruptionCut, ONE)
  if (effects.guild) {
    scaled.guild = { ...effects.guild, luxuriesPerDay: up(effects.guild.luxuriesPerDay) }
  }
  if (effects.workshop) {
    scaled.workshop = {
      ...effects.workshop,
      goodsPerDay: up(effects.workshop.goodsPerDay),
      equipmentPerDay: up(effects.workshop.equipmentPerDay),
    }
  }
  return scaled
}

/**
 * `building`'s effects in `province`: its terrain's overlay, then `instead` (a luxury province's guild), then its
 * owner's efficiency for it.
 */
export function effectsIn(
  state: GameState,
  rules: GameRules,
  building: BuildingRules,
  province: ProvinceRules,
  instead: Partial<BuildingEffects> = {},
): BuildingEffects {
  const effects = { ...building.effects, ...building.inTerrain[province.terrain], ...instead }
  const owner = state.provinces[province.key]?.owner ?? null
  return withEfficiency(effects, researchBonus(state, rules, owner, efficiencyStat(building.id)))
}

/**
 * The fortress in `province` (its best, by defense, through its terrain's overlay) with its controller's
 * efficiency (the occupier's when occupied, else the owner's) and its staffing. Null without one.
 */
export function fortressIn(
  state: GameState,
  rules: GameRules,
  province: string,
): { defense: Fixed; efficiency: Fixed; staffing: Fixed } | null {
  let best: { defense: Fixed; efficiency: Fixed; staffing: Fixed } | null = null
  const controller = controllerOf(state, province)
  const here = state.provinces[province]
  const terrain = rules.provinces.find((p) => p.key === province)?.terrain
  for (const [index, id] of (here?.buildings ?? []).entries()) {
    const building = rules.buildings.find((b) => b.id === id)
    if (!building) continue
    const effects = { ...building.effects, ...(terrain ? building.inTerrain[terrain] : undefined) }
    if (!effects.fortress) continue
    const efficiency = researchBonus(state, rules, controller, efficiencyStat(building.id))
    const staffing = staffingOf(rules, here!, index)
    const defense = staffedEffects(withEfficiency(effects, efficiency), staffing).fortress!.defense
    if (best === null || defense > best.defense) best = { defense, efficiency, staffing }
  }
  return best
}

/**
 * The days a ship of `type` takes `country`'s shipyards: its days × (1 + its heritage's `ship.days`) ÷ (1 +
 * shipyard speed), rounded up.
 */
export function shipDays(
  state: GameState,
  rules: GameRules,
  country: string,
  type: ShipType,
): number {
  const speed = researchBonus(state, rules, country, 'shipyard.speed')
  const days = shipOf(rules, type).cost.days * (ONE + heritageBonus(rules, country, 'ship.days'))
  return Math.ceil(days / (ONE + speed))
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
  /** The faction's research bonus on the rest. */
  faction: Fixed
  total: Fixed
} {
  let palace = 0
  const raw: { province: string; amount: Fixed }[] = []
  for (const province of ownedBy(state, rules, country)) {
    const here = state.provinces[province.key]!
    if (outsideEconomy(here)) continue
    for (const { building, staffing } of workingBuildings(state, rules, province.key)) {
      // Only a building whose data gives research can: efficiency scales what is there.
      const own =
        building.inTerrain[province.terrain]?.researchPerDay ?? building.effects.researchPerDay
      if (!own) continue
      const amount = staffedEffects(
        effectsIn(state, rules, building, province),
        staffing,
      ).researchPerDay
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
  const faction = mul(withTrait + boost, factionBonus(state, rules, country, 'research'))
  return { palace, universities, trait, boost, faction, total: withTrait + boost + faction }
}
