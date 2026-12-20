import type { ClassId, JobClass } from './economy-rules'
import type { ProvinceState } from './economy-state'
import { ONE, ratio, roundDiv, type Fixed } from './fixed'
import type { GameRules } from './game'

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

/** `building`'s every job filled: its low-wage jobs by up to `slavesFree` slaves first, then free people. */
export function fullStaff(rules: GameRules, building: string, slavesFree: number): Staff {
  const jobs = jobsOf(rules, building)
  const slaves = Math.min(jobs.lowWage, Math.max(0, slavesFree))
  return { lowWage: jobs.lowWage - slaves, middle: jobs.middle, elites: jobs.elites, slaves }
}

/** The share of the building at `index`'s jobs filled, 0..ONE; ONE for a building with no jobs. */
export function staffingOf(rules: GameRules, here: ProvinceState, index: number): Fixed {
  const id = here.buildings[index]
  if (id === undefined) return 0
  const jobs = jobsOf(rules, id)
  const total = jobs.lowWage + jobs.middle + jobs.elites
  if (total === 0) return ONE
  const s = staffAt(here, index)
  return ratio(Math.min(total, s.lowWage + s.slaves + s.middle + s.elites), total)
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
