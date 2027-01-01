import { advisorEffects } from './advisors'
import { difficultyProduction } from './difficulty'
import { coalProduction } from './coal'
import { rulerEffects } from './dynasty'
import type { BuildingEffects } from './economy-rules'
import { eatenBy } from './economy-state'
import { mul, ONE, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { taxLevelOf } from './government-rules'
import { modifierTotal } from './modifiers'
import { factionBonus, provinceFactionBonus } from './meters'
import { stabilityModifier, varietyTaxBonus } from './stability'
import { isCore } from './ownership'
import { effectsIn } from './research'
import { slaveShare } from './slaves'
import { classTax, staffedEffects, workingBuildings } from './classes'
import { isActive } from './trade'
import { classNeeds, happyTaxBonus, marketShare } from './needs'

// One province's day: the single source of every economy number, for the daily step and the UI alike.
// Each step rounds as it goes, in the order the spec writes the formulas.

export interface ProvinceOutput {
  /** Tax before corruption, and what corruption takes (≤ 0): the treasury gets tax + corruption. */
  tax: Fixed
  corruption: Fixed
  corruptionRate: Fixed
  farming: Fixed
  /** What its own people eat (≥ 0). */
  eaten: Fixed
  minerals: Fixed
  /** Coal its mines dig, in a province with coal. */
  coal: Fixed
  /** Goods from infrastructure; workshops are counted nationally. */
  goods: Fixed
  /** Workshop buildings here. */
  workshops: number
  /** What its workshops need and make in a day at full share, each by its own (terrain) recipe. */
  workshop: { minerals: Fixed; goods: Fixed; equipment: Fixed }
  /** Artisan guild buildings here. */
  guilds: number
  /** What its guilds need and make in a day at full share: minerals for luxuries on top of their own. */
  guild: { minerals: Fixed; luxuries: Fixed }
  luxuries: Fixed
  /** Of those, what its first working guild makes of the province's own kind; null with no such guild. */
  ownLuxury: { kind: string; made: Fixed } | null
  /** Its people's needs a day. */
  luxuriesWanted: Fixed
  goodsWanted: Fixed
  /** The share of its needs its markets claim first (0..ONE). */
  market: Fixed
  /** An active domestic trade route's tax bonus here, as a ratio; 0 without one. */
  domesticTax: Fixed
  /** A non-core province's tax change, as a ratio (≤ 0); 0 for a core. */
  taxNonCore: Fixed
  /** What its buildings cost to keep in a day (≥ 0): their monthly upkeep, summed, over 30 days. */
  upkeep: Fixed
  /** Its slaves' labor: the ratio added to its production (half its slave share). */
  labor: Fixed
  /** Farming, step by step: each later part is the change that step made, so they add up to `farming`. */
  farmingParts: {
    base: Fixed
    terrain: Fixed
    buildings: Fixed
    harvest: Fixed
    /** Timed farming modifiers from events, after the harvest. */
    events: Fixed
    flat: Fixed
    /** The ruler's production bonus, beside stability's modifier. */
    ruler: Fixed
    /** Its slaves' labor. */
    slaves: Fixed
    /** The owner's faction meters' production (Kush caste rigidity). */
    faction: Fixed
    /** Coal burned, or short (Seirone). */
    coal: Fixed
    /** The game's difficulty: the player's production only. */
    difficulty: Fixed
    stability: Fixed
  }
}

/** Adds a province's own luxury to a country's units by kind; a kind nobody works on stays out. */
export function addKind(kinds: Record<string, Fixed>, own: ProvinceOutput['ownLuxury']): void {
  if (own !== null && own.made > 0) kinds[own.kind] = (kinds[own.kind] ?? 0) + own.made
}

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))

/**
 * What a province makes and eats in a day, at today's state. Its owner's tax level, national stability and
 * last month's luxuries apply; unowned land works at base stability and the start tax level.
 */
export function provinceOutput(state: GameState, rules: GameRules, key: string): ProvinceOutput {
  const province = rules.provinces.find((p) => p.key === key)
  const here = state.provinces[key]
  if (!province || !here) throw new Error(`no land province "${key}"`)
  const { economy, government } = rules
  const level = here.infrastructure
  const ownerId = here.owner
  const owner = ownerId === null ? undefined : state.countries[ownerId]
  const taxLevel = taxLevelOf(government, owner?.taxLevel ?? government.startTaxLevel)
  const mod = stabilityModifier(rules, owner?.stability ?? government.stability.base)
  const ruler =
    ownerId === null ? { corruption: 0, production: 0 } : rulerEffects(state, rules, ownerId)
  const labor = mul(rules.factions.slaves.labor, slaveShare(here))
  // The player's faction meters: production beside the ruler's, tax beside the buildings'.
  // The country's meters, and those reaching this province alone (the bond on a colony).
  const factionProduction =
    factionBonus(state, rules, ownerId, 'production') +
    provinceFactionBonus(state, rules, key, 'production')
  const factionLuxuries = provinceFactionBonus(state, rules, key, 'luxuries')
  const factionTax = factionBonus(state, rules, ownerId, 'tax')
  const coal = coalProduction(state, rules, ownerId)
  const difficulty = difficultyProduction(state, rules, ownerId)
  /** Production x (1 + stability's modifier + the ruler's bonus + the faction's + coal), the last step. */
  const throughput = (amount: Fixed) =>
    mul(amount, ONE + mod + ruler.production + factionProduction + coal)
  /** What it makes: the throughput, with the difficulty's change for the player. */
  const worked = (amount: Fixed) =>
    mul(amount, ONE + mod + ruler.production + factionProduction + coal + difficulty)
  /**
   * What it makes of its base output (what it makes with no building's help): `worked`, and its slaves' labor
   * on top. Slaves in its buildings are their staff, so labor raises only this.
   */
  const workedBase = (amount: Fixed) => worked(amount) + mul(amount, labor)

  // Building effects, each overlaid with its terrain's replacements, summed by kind.
  let taxBonus = 0
  let foodBonus = 0
  let foodPerDay = 0
  let mineralsBonus = 0
  let mineralsPerDay = 0
  let coalPerDay = 0
  let luxuries = 0
  let own: Fixed | null = null
  let workshops = 0
  let guilds = 0
  let upkeepPerMonth = 0
  const workshop = { minerals: 0, goods: 0, equipment: 0 }
  const guild = { minerals: 0, luxuries: 0 }
  const cuts: Fixed[] = []
  for (const id of here.buildings) {
    upkeepPerMonth += rules.buildings.find((b) => b.id === id)?.upkeepPerMonth ?? 0
  }
  for (const { building, staffing } of workingBuildings(state, rules, key)) {
    const makesOwn = province.luxury !== null && own === null && building.effects.luxuriesPerDay > 0
    const effects = makesOwn
      ? effectsIn(state, rules, building, province, { luxuriesPerDay: rules.luxuries.guildPerDay })
      : effectsIn(state, rules, building, province)
    const e: BuildingEffects = staffedEffects(effects, staffing)
    if (makesOwn) own = e.luxuriesPerDay
    taxBonus += e.taxBonus
    foodBonus += e.foodBonus
    foodPerDay += e.foodPerDay
    mineralsBonus += e.mineralsBonus
    mineralsPerDay += e.mineralsPerDay
    coalPerDay += e.coalPerDay
    luxuries += e.luxuriesPerDay
    if (e.guild) {
      guilds++
      guild.minerals += e.guild.mineralsPerDay
      guild.luxuries += e.guild.luxuriesPerDay
    }
    if (e.workshop) {
      workshops++
      workshop.minerals += e.workshop.mineralsPerDay
      workshop.goods += e.workshop.goodsPerDay
      workshop.equipment += e.workshop.equipmentPerDay
    }
    if (e.corruptionCut !== 0) cuts.push(e.corruptionCut)
  }

  const monthlyTax = classTax(rules, here)
  const needs = classNeeds(rules, here)
  const luxuriesBonus = owner
    ? varietyTaxBonus(rules, owner.lastMonth) + happyTaxBonus(state, rules, key, monthlyTax)
    : 0
  const domesticTax = state.trade.routes.some(
    (r) =>
      r.kind === 'domestic' &&
      r.province === key &&
      r.owner === ownerId &&
      isActive(state, rules, r),
  )
    ? rules.trade.domestic.tax
    : 0
  const advisors = owner ? advisorEffects(rules, owner) : { tax: 0, corruptionCut: 0 }
  /** The owner's modifiers of a kind: the country's and this province's own. */
  const modifier = (kind: Parameters<typeof modifierTotal>[1]) =>
    owner ? modifierTotal(owner, kind, null) + modifierTotal(owner, kind, key) : 0
  const taxNonCore = isCore(state, key) ? 0 : rules.military.war.cores.tax
  const tax = mul(
    mul(
      mul(
        mul(
          roundDiv(monthlyTax, 30),
          ONE +
            taxBonus +
            luxuriesBonus +
            domesticTax +
            advisors.tax +
            modifier('tax') +
            factionTax,
        ),
        ONE + taxLevel.tax,
      ),
      ONE + mod,
    ),
    ONE + taxNonCore,
  )

  let rate = economy.corruption.base
  for (const cut of cuts) rate = mul(rate, ONE - cut)
  rate = mul(rate, ONE - advisors.corruptionCut)
  rate = mul(rate, Math.max(0, ONE - economy.corruption.cutPerInfrastructure * (level - 1)))
  rate = mul(rate, ONE - mod)
  rate += modifier('corruption') + ruler.corruption
  const corruptionRate = clamp(rate, 0, economy.corruption.max)
  const corruption = -mul(tax, corruptionRate)

  const terrainMod = clamp(
    [province.terrain, ...province.features].reduce((sum, id) => sum + (rules.farming[id] ?? 0), 0),
    -ONE,
    ONE,
  )
  const harvestId = ownerId === null ? null : state.countries[ownerId]?.harvest
  const harvestBonus = economy.harvests.find((h) => h.id === harvestId)?.bonus ?? 0
  const base = economy.food.base + economy.food.perInfrastructure * level
  const afterTerrain = mul(base, ONE + terrainMod)
  const afterBuildings = mul(afterTerrain, ONE + foodBonus)
  const afterHarvest = mul(afterBuildings, ONE + harvestBonus)
  const afterEvents = mul(afterHarvest, ONE + modifier('farming'))
  // Farming with no building's bonus or food: the base output slaves' labor raises.
  const baseFarming = mul(mul(afterTerrain, ONE + harvestBonus), ONE + modifier('farming'))
  const slaveFarming = mul(baseFarming, labor)
  const farming = worked(afterEvents + foodPerDay) + slaveFarming
  const rulerFarming = mul(afterEvents + foodPerDay, ruler.production)
  const factionFarming = mul(afterEvents + foodPerDay, factionProduction)
  const coalFarming = mul(afterEvents + foodPerDay, coal)
  const difficultyFarming = mul(afterEvents + foodPerDay, difficulty)

  const baseMinerals = economy.minerals.perInfrastructure * level
  const minerals = province.features.includes('minerals')
    ? worked(mul(baseMinerals, ONE + mineralsBonus) + mineralsPerDay) + mul(baseMinerals, labor)
    : 0

  return {
    tax,
    corruption,
    corruptionRate,
    farming,
    eaten: eatenBy(here.population, rules),
    minerals,
    coal: province.features.includes('coal') ? worked(coalPerDay) : 0,
    goods: workedBase(economy.goods.perInfrastructure * level),
    workshops,
    workshop: {
      // What the workshops use: difficulty changes what they make, not what they need.
      minerals: throughput(workshop.minerals),
      goods: worked(workshop.goods),
      equipment: worked(workshop.equipment),
    },
    guilds,
    guild: {
      minerals: throughput(guild.minerals),
      luxuries: mul(worked(guild.luxuries), ONE + factionLuxuries),
    },
    luxuries: mul(worked(luxuries), ONE + factionLuxuries),
    ownLuxury:
      province.luxury === null || own === null
        ? null
        : { kind: province.luxury, made: mul(worked(own), ONE + factionLuxuries) },
    luxuriesWanted: needs.luxuries,
    goodsWanted: needs.goods,
    market: marketShare(state, rules, key),
    domesticTax,
    taxNonCore,
    upkeep: roundDiv(upkeepPerMonth, 30),
    labor,
    farmingParts: {
      base,
      terrain: afterTerrain - base,
      buildings: afterBuildings - afterTerrain,
      harvest: afterHarvest - afterBuildings,
      events: afterEvents - afterHarvest,
      flat: foodPerDay,
      ruler: rulerFarming,
      slaves: slaveFarming,
      faction: factionFarming,
      coal: coalFarming,
      difficulty: difficultyFarming,
      stability:
        farming -
        afterEvents -
        foodPerDay -
        rulerFarming -
        slaveFarming -
        factionFarming -
        coalFarming -
        difficultyFarming,
    },
  }
}
