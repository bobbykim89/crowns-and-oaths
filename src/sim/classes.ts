import {
  JOB_CLASSES,
  type BuildingEffects,
  type BuildingRules,
  type ClassId,
  type JobClass,
} from './economy-rules'
import { outsideEconomy, type ProvinceState } from './economy-state'
import { mul, mulWide, ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { heritageBonus } from './heritage-rules'
import { buildingWorks } from './ownership'
import { effectsIn } from './research'

// Social classes (Phase 17a). A province keeps its people, its slaves and each building's staff; the classes
// are worked out from them, never stored: nobles are a share of the free people, low-wage, middle and elite
// workers are the buildings' staff, and every other free person is a serf. So every change of people goes
// through the few helpers that change population, slaves or staff, and the classes always add up.

/** The people one building employs: free workers by job, and slaves filling its low-wage jobs. */
export interface Staff {
  lowWage: number
  middle: number
  elites: number
  slaves: number
}

export const EMPTY_STAFF: Staff = { lowWage: 0, middle: 0, elites: 0, slaves: 0 }

export type Classes = Readonly<Record<ClassId, number>>

const NO_JOBS: Readonly<Record<JobClass, number>> = { lowWage: 0, middle: 0, elites: 0 }

/** The jobs `building` offers; none for a building the rules don't know. */
export function jobsOf(rules: GameRules, building: string): Readonly<Record<JobClass, number>> {
  return rules.buildings.find((b) => b.id === building)?.jobs ?? NO_JOBS
}

/** The staff at `index`; empty where the list is short. */
function staffAt(here: ProvinceState, index: number): Staff {
  return here.staff[index] ?? EMPTY_STAFF
}

/** The province's nobles: `noblesShare` of its free people, rounded. */
function noblesOf(rules: GameRules, free: number): number {
  return roundDiv(free * rules.economy.classes.noblesShare, ONE)
}

/** The province's people by class; they add up to its population. */
export function classesOf(rules: GameRules, here: ProvinceState): Classes {
  const free = here.population - here.slaves
  const nobles = noblesOf(rules, free)
  let lowWage = 0
  let middle = 0
  let elites = 0
  for (const s of here.staff) {
    lowWage += s.lowWage
    middle += s.middle
    elites += s.elites
  }
  return {
    slaves: here.slaves,
    serfs: free - nobles - lowWage - middle - elites,
    lowWage,
    middle,
    elites,
    nobles,
  }
}

/**
 * `effects` at `staffing`: every amount × staffing, merchants rounded up, and a port, a shipyard or a
 * military port working at any staffing above none.
 */
export function staffedEffects(effects: BuildingEffects, staffing: Fixed): BuildingEffects {
  if (staffing >= ONE) return effects
  const s = (n: Fixed) => mul(n, staffing)
  const on = staffing > 0
  return {
    taxBonus: s(effects.taxBonus),
    corruptionCut: s(effects.corruptionCut),
    foodBonus: s(effects.foodBonus),
    foodPerDay: s(effects.foodPerDay),
    mineralsBonus: s(effects.mineralsBonus),
    mineralsPerDay: s(effects.mineralsPerDay),
    coalPerDay: s(effects.coalPerDay),
    luxuriesPerDay: s(effects.luxuriesPerDay),
    localStability: s(effects.localStability),
    researchPerDay: s(effects.researchPerDay),
    workshop: effects.workshop && {
      mineralsPerDay: s(effects.workshop.mineralsPerDay),
      goodsPerDay: s(effects.workshop.goodsPerDay),
      equipmentPerDay: s(effects.workshop.equipmentPerDay),
    },
    guild: effects.guild && {
      mineralsPerDay: s(effects.guild.mineralsPerDay),
      luxuriesPerDay: s(effects.guild.luxuriesPerDay),
    },
    // Rounded up: a port that loses a few workers keeps its merchant, and its routes stay open.
    merchants: Math.ceil((effects.merchants * Math.max(0, staffing)) / ONE),
    tariffBonus: s(effects.tariffBonus),
    growthBonus: s(effects.growthBonus),
    port: effects.port && on,
    shipyard: effects.shipyard && on,
    militaryPort: effects.militaryPort && on,
    trainingCut: {
      infantry: s(effects.trainingCut.infantry),
      cavalry: s(effects.trainingCut.cavalry),
    },
    fortress: effects.fortress && { defense: s(effects.fortress.defense) },
    hiringBonus: s(effects.hiringBonus),
    marketShare: s(effects.marketShare),
    plagueCut: s(effects.plagueCut),
    growth: s(effects.growth),
  }
}

/** One staffed effect of `province`'s working buildings, summed (research's efficiency included). */
export function provinceEffectTotal(
  state: GameState,
  rules: GameRules,
  province: string,
  pick: (effects: BuildingEffects) => Fixed,
): Fixed {
  const place = provinceByKey(rules, province)
  if (!place) return 0
  let total = 0
  for (const { building, staffing } of workingBuildings(state, rules, province)) {
    total += pick(staffedEffects(effectsIn(state, rules, building, place), staffing))
  }
  return total
}

/**
 * The buildings in `province` whose effects apply there (a capital-only one only in the capital), in build
 * order, each with its index and staffing.
 */
export function workingBuildings(
  state: GameState,
  rules: GameRules,
  province: string,
): readonly { building: BuildingRules; index: number; staffing: Fixed }[] {
  const here = state.provinces[province]
  if (!here) return []
  const byId = buildingsById(rules)
  const working: { building: BuildingRules; index: number; staffing: Fixed }[] = []
  // Read for many provinces every day: a plain loop, each building's jobs read from it once.
  for (let index = 0; index < here.buildings.length; index++) {
    const building = byId.get(here.buildings[index]!)
    if (!building || !buildingWorks(state, building, province)) continue
    const { lowWage, middle, elites } = building.jobs
    const jobs = lowWage + middle + elites
    const s = staffAt(here, index)
    const filled = Math.min(jobs, s.lowWage + s.slaves + s.middle + s.elites)
    working.push({ building, index, staffing: jobs === 0 ? ONE : ratio(filled, jobs) })
  }
  return working
}

/** Per rules, its buildings by id: the rules never change in a game. */
/** The map's provinces by key, once per map. */
const PLACES = new WeakMap<
  GameRules['provinces'],
  ReadonlyMap<string, GameRules['provinces'][number]>
>()
function provinceByKey(rules: GameRules, key: string): GameRules['provinces'][number] | undefined {
  let byKey = PLACES.get(rules.provinces)
  if (!byKey) {
    byKey = new Map(rules.provinces.map((p) => [p.key, p]))
    PLACES.set(rules.provinces, byKey)
  }
  return byKey.get(key)
}

const BY_ID = new WeakMap<GameRules, ReadonlyMap<string, BuildingRules>>()

function buildingsById(rules: GameRules): ReadonlyMap<string, BuildingRules> {
  let byId = BY_ID.get(rules)
  if (!byId) BY_ID.set(rules, (byId = new Map(rules.buildings.map((b) => [b.id, b]))))
  return byId
}

/** Whether a working building in `province` with any staff is a trading port, a shipyard or a military port. */
export function worksAs(
  state: GameState,
  rules: GameRules,
  province: string,
  effect: 'port' | 'shipyard' | 'militaryPort',
): boolean {
  // Called often by the navy: the effect first, then where it works and its staff.
  const here = state.provinces[province]
  if (!here) return false
  const byId = buildingsById(rules)
  return here.buildings.some((id, index) => {
    const building = byId.get(id)
    return (
      building?.effects[effect] === true &&
      buildingWorks(state, building, province) &&
      staffingOf(rules, here, index) > 0
    )
  })
}

/** `building`'s every job filled: its low-wage jobs by up to `slavesFree` slaves first, then free people. */
export function fullStaff(rules: GameRules, building: string, slavesFree: number): Staff {
  const jobs = jobsOf(rules, building)
  const slaves = Math.min(jobs.lowWage, Math.max(0, slavesFree))
  return { lowWage: jobs.lowWage - slaves, middle: jobs.middle, elites: jobs.elites, slaves }
}

/** The share of the building at `index`'s jobs filled, 0..ONE; ONE for a building with no jobs. */
export function staffingOf(rules: GameRules, here: ProvinceState, index: number): Fixed {
  if (here.buildings[index] === undefined) return 0
  const { filled, jobs } = jobsFilled(rules, here, index)
  return jobs === 0 ? ONE : ratio(filled, jobs)
}

/** The building at `index`'s jobs, and how many of them its staff fills (slaves included). */
export function jobsFilled(
  rules: GameRules,
  here: ProvinceState,
  index: number,
): { filled: number; jobs: number } {
  const id = here.buildings[index]
  if (id === undefined) return { filled: 0, jobs: 0 }
  const j = jobsOf(rules, id)
  const jobs = j.lowWage + j.middle + j.elites
  const s = staffAt(here, index)
  return { filled: Math.min(jobs, s.lowWage + s.slaves + s.middle + s.elites), jobs }
}

/** The province with `building` built, and its staff (empty unless given) beside it. */
export function addBuilding(
  here: ProvinceState,
  building: string,
  staff: Staff = EMPTY_STAFF,
): ProvinceState {
  return {
    ...here,
    buildings: [...here.buildings, building],
    staff: [...here.buildings.map((_, i) => staffAt(here, i)), staff],
  }
}

/**
 * `province` once the building at `index` is demolished (Phase 18d), with who of its staff moved and who didn't.
 * Its workers take the open jobs of their own kind in the province's other buildings that work where they stand,
 * oldest first: slaves before free workers in low-wage jobs. The rest are left: free workers become serfs, slaves
 * stay slaves without work.
 */
export function demolition(
  state: GameState,
  rules: GameRules,
  province: string,
  index: number,
): { here: ProvinceState; moved: Staff; idle: Staff } {
  const before = state.provinces[province]!
  if (before.buildings[index] === undefined) throw new Error(`no building at ${province}[${index}]`)
  const idle = { ...staffAt(before, index) }
  const moved: Staff = { ...EMPTY_STAFF }
  const byId = buildingsById(rules)
  const staff = before.buildings.map((id, i) => {
    const s = { ...staffAt(before, i) }
    const building = byId.get(id)
    if (i === index || !building || !buildingWorks(state, building, province)) return s
    const jobs = jobsOf(rules, id)
    const take = (job: keyof Staff, open: number) => {
      const n = Math.max(0, Math.min(idle[job], open))
      s[job] += n
      idle[job] -= n
      moved[job] += n
    }
    take('slaves', jobs.lowWage - s.lowWage - s.slaves)
    take('lowWage', jobs.lowWage - s.lowWage - s.slaves)
    take('middle', jobs.middle - s.middle)
    take('elites', jobs.elites - s.elites)
    return s
  })
  return { here: removeBuilding({ ...before, staff }, index), moved, idle }
}

/** The province without the building at `index`: its workers become serfs (its slaves stay slaves). */
export function removeBuilding(here: ProvinceState, index: number): ProvinceState {
  return {
    ...here,
    buildings: here.buildings.filter((_, i) => i !== index),
    staff: here.buildings.map((_, i) => staffAt(here, i)).filter((_, i) => i !== index),
  }
}

/**
 * The province with its staff fitted to its people: one staff per building, staffed slaves no more than its
 * slaves, and free staff no more than its free people past the nobles. What is over is trimmed from the
 * last-built building first (low-wage, then middle, then elite jobs).
 */
export function fitStaff(rules: GameRules, here: ProvinceState): ProvinceState {
  const staff = here.buildings.map((_, i) => ({ ...staffAt(here, i) }))
  let slavesOver = staff.reduce((sum, s) => sum + s.slaves, 0) - here.slaves
  const free = here.population - here.slaves
  let freeOver =
    staff.reduce((sum, s) => sum + s.lowWage + s.middle + s.elites, 0) -
    (free - noblesOf(rules, free))
  const aligned = here.staff.length === here.buildings.length
  if (slavesOver <= 0 && freeOver <= 0 && aligned) return here
  for (let i = staff.length - 1; i >= 0 && (slavesOver > 0 || freeOver > 0); i--) {
    const s = staff[i]!
    const slaves = Math.min(s.slaves, Math.max(0, slavesOver))
    s.slaves -= slaves
    slavesOver -= slaves
    for (const job of ['lowWage', 'middle', 'elites'] as const) {
      const cut = Math.min(s[job], Math.max(0, freeOver))
      s[job] -= cut
      freeOver -= cut
    }
  }
  return { ...here, staff }
}

/**
 * A province's hiring speed: 1 + its buildings' hiring bonuses, each × its building's staffing as the 1st
 * begins (a full school doubles it).
 */
export function hiringFactor(rules: GameRules, here: ProvinceState): Fixed {
  const byId = buildingsById(rules)
  let bonus = 0
  for (let i = 0; i < here.buildings.length; i++) {
    const hiringBonus = byId.get(here.buildings[i]!)?.effects.hiringBonus ?? 0
    if (hiringBonus !== 0) bonus += mul(hiringBonus, staffingOf(rules, here, i))
  }
  return ONE + bonus
}

/**
 * `key` after a 1st's hiring, at `factor` (by default its own hiring factor): each building in the order built
 * fills up to its jobs × the job's monthly share × the factor (rounded up), from the serfs left; its low-wage
 * jobs take the province's slaves not yet working first. A building that doesn't work here (a palace outside
 * the capital) lets its staff go and hires nobody. Unowned land, provinces in revolt and occupied ones hire
 * nobody. The province itself when nothing changes.
 */
export function hiredIn(
  state: GameState,
  rules: GameRules,
  key: string,
  factor?: Fixed,
): ProvinceState {
  const here = state.provinces[key]!
  if (here.owner === null || outsideEconomy(here) || here.buildings.length === 0) return here
  const { hiring } = rules.economy.classes
  const byId = buildingsById(rules)
  const works = here.buildings.map((id) => {
    const building = byId.get(id)
    return !building || buildingWorks(state, building, key)
  })
  let changed = here.buildings.some((_, i) => {
    const s = here.staff[i]
    return !works[i] && s !== undefined && s.lowWage + s.middle + s.elites + s.slaves > 0
  })
  const released: ProvinceState = changed
    ? { ...here, staff: here.buildings.map((_, i) => (works[i] ? here.staff[i]! : EMPTY_STAFF)) }
    : here
  const speed = factor ?? hiringFactor(rules, released)
  let serfs = Math.max(0, classesOf(rules, released).serfs)
  let slaves = released.slaves - released.staff.reduce((sum, s) => sum + s.slaves, 0)
  const staff = released.buildings.map((id, i) => {
    const s = { ...(released.staff[i] ?? EMPTY_STAFF) }
    if (!works[i]) return s
    const jobs = jobsOf(rules, id)
    for (const job of JOB_CLASSES) {
      const filled = job === 'lowWage' ? s.lowWage + s.slaves : s[job]
      const open = jobs[job] - filled
      if (open <= 0) continue
      let take = Math.min(open, Math.ceil((jobs[job] * mul(hiring[job], speed)) / ONE))
      if (job === 'lowWage' && slaves > 0) {
        const fromSlaves = Math.min(take, slaves)
        s.slaves += fromSlaves
        slaves -= fromSlaves
        take -= fromSlaves
        if (fromSlaves > 0) changed = true
      }
      const fromSerfs = Math.min(take, serfs)
      s[job] += fromSerfs
      serfs -= fromSerfs
      if (fromSerfs > 0) changed = true
    }
    return s
  })
  return changed ? { ...released, staff } : here
}

/** The 1st's hiring in every province (`hiredIn` at its own factor). */
export function hireMonth(state: GameState, rules: GameRules): GameState {
  let provinces: Record<string, ProvinceState> | null = null
  for (const p of rules.provinces) {
    const here = state.provinces[p.key]
    if (!here) continue
    const hired = hiredIn(state, rules, p.key)
    if (hired === here) continue
    provinces ??= { ...state.provinces }
    provinces[p.key] = hired
  }
  return provinces === null ? state : { ...state, provinces }
}

/**
 * The province's tax for a month before any modifier: each class's people × its rate ÷ `perPopulation`, its
 * slaves' part × (1 + the owner's heritage `tax.slaves`).
 */
export function classTax(rules: GameRules, here: ProvinceState): Fixed {
  // Read for every province every day: summed here without the objects classTaxParts builds.
  const { tax, perPopulation } = rules.economy.classes
  const free = here.population - here.slaves
  const nobles = noblesOf(rules, free)
  let lowWage = 0
  let middle = 0
  let elites = 0
  for (const s of here.staff) {
    lowWage += s.lowWage
    middle += s.middle
    elites += s.elites
  }
  const serfs = free - nobles - lowWage - middle - elites
  const slaves =
    here.slaves === 0
      ? 0
      : mulWide(here.slaves * tax.slaves, ONE + heritageBonus(rules, here.owner, 'tax.slaves'))
  const total =
    serfs * tax.serfs +
    lowWage * tax.lowWage +
    middle * tax.middle +
    elites * tax.elites +
    nobles * tax.nobles +
    slaves
  return roundDiv(total, perPopulation)
}

/**
 * The province's tax a month from the classes that want luxuries (those that can be happy), before any
 * modifier: each one's people × its rate ÷ `perPopulation`.
 */
export function luxuryClassTax(rules: GameRules, here: ProvinceState): Fixed {
  // Read for every province every day: summed here, as classTax does, without the classes' object.
  const { tax, perPopulation, needs } = rules.economy.classes
  const wants = needs.luxuries
  const free = here.population - here.slaves
  const nobles = noblesOf(rules, free)
  let lowWage = 0
  let middle = 0
  let elites = 0
  for (const s of here.staff) {
    lowWage += s.lowWage
    middle += s.middle
    elites += s.elites
  }
  const serfs = free - nobles - lowWage - middle - elites
  const total =
    (wants.serfs > 0 ? serfs * tax.serfs : 0) +
    (wants.lowWage > 0 ? lowWage * tax.lowWage : 0) +
    (wants.middle > 0 ? middle * tax.middle : 0) +
    (wants.elites > 0 ? elites * tax.elites : 0) +
    (wants.nobles > 0 ? nobles * tax.nobles : 0)
  return roundDiv(total, perPopulation)
}

/**
 * What each class of the province pays, before dividing by `perPopulation`: its people × its rate, the
 * slaves' × (1 + the owner's heritage `tax.slaves`). Their shares are each class's share of its tax.
 */
export function classTaxParts(
  rules: GameRules,
  here: ProvinceState,
): Readonly<Record<ClassId, number>> {
  const { tax } = rules.economy.classes
  const c = classesOf(rules, here)
  return {
    slaves: mulWide(c.slaves * tax.slaves, ONE + heritageBonus(rules, here.owner, 'tax.slaves')),
    serfs: c.serfs * tax.serfs,
    lowWage: c.lowWage * tax.lowWage,
    middle: c.middle * tax.middle,
    elites: c.elites * tax.elites,
    nobles: c.nobles * tax.nobles,
  }
}
