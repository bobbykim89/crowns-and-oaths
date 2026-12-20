import { expect, test } from 'vitest'
import {
  addBuilding,
  classesOf,
  EMPTY_STAFF,
  fitStaff,
  fullStaff,
  removeBuilding,
  staffingOf,
  type Staff,
} from './classes'
import type { ProvinceState } from './economy-state'
import { ONE, percent, ratio } from './fixed'
import { newGame, type GameRules } from './game'
import { cedeProvince } from './ownership'
import { advanceConstruction } from './construction'
import { normal, setConstruction, withRules } from './test-rules'

/** The test world with the base game's jobs on its mine, workshop and palace. */
function rules(): GameRules {
  return withRules((r) => {
    r.buildings = r.buildings.map((b) =>
      b.id === 'mine'
        ? { ...b, jobs: { lowWage: 10_000, middle: 0, elites: 0 } }
        : b.id === 'workshop'
          ? { ...b, jobs: { lowWage: 0, middle: 5000, elites: 0 } }
          : b.id === 'royal_palace'
            ? { ...b, jobs: { lowWage: 0, middle: 2000, elites: 1000 } }
            : b,
    )
  })
}

const staff = (s: Partial<Staff>): Staff => ({ ...EMPTY_STAFF, ...s })

/** Province b of the test world with `population` people, `slaves` of them slaves, and these buildings. */
function province(
  population: number,
  slaves = 0,
  buildings: readonly string[] = [],
  staffs: readonly Staff[] = buildings.map(() => EMPTY_STAFF),
): ProvinceState {
  return {
    ...normal(newGame(rules(), 1)).provinces.b!,
    population,
    slaves,
    buildings,
    staff: staffs,
  }
}

test('a province of 100,000 free people with no buildings is 3,000 nobles and 97,000 serfs', () => {
  expect(classesOf(rules(), province(100_000))).toEqual({
    slaves: 0,
    serfs: 97_000,
    lowWage: 0,
    middle: 0,
    elites: 0,
    nobles: 3000,
  })
})

test('a staffed mine and palace make low-wage, middle and elite people out of serfs', () => {
  const r = rules()
  const here = province(
    100_000,
    0,
    ['mine', 'royal_palace'],
    [fullStaff(r, 'mine', 0), fullStaff(r, 'royal_palace', 0)],
  )
  const classes = classesOf(r, here)
  expect(classes).toEqual({
    slaves: 0,
    serfs: 84_000,
    lowWage: 10_000,
    middle: 2000,
    elites: 1000,
    nobles: 3000,
  })
  expect(Object.values(classes).reduce((a, b) => a + b, 0)).toBe(100_000)
})

test("in a slave country a mine's low-wage jobs take slaves first", () => {
  expect(fullStaff(rules(), 'mine', 6000)).toEqual(staff({ lowWage: 4000, slaves: 6000 }))
  expect(fullStaff(rules(), 'mine', 20_000)).toEqual(staff({ slaves: 10_000 }))
  // Middle and elite jobs never take slaves.
  expect(fullStaff(rules(), 'royal_palace', 20_000)).toEqual(staff({ middle: 2000, elites: 1000 }))
})

test('staffing is the share of its jobs filled; a building with no jobs is always fully staffed', () => {
  const r = rules()
  const here = province(
    100_000,
    0,
    ['mine', 'farm', 'royal_palace'],
    [staff({ lowWage: 2500 }), EMPTY_STAFF, staff({ middle: 2000 })],
  )
  expect(staffingOf(r, here, 0)).toBe(percent(25))
  expect(staffingOf(r, here, 1)).toBe(ONE)
  expect(staffingOf(r, here, 2)).toBe(ratio(2000, 3000))
})

test('a finished construction adds an empty staff', () => {
  const r = rules()
  const s = setConstruction(normal(newGame(r, 1)), 'b', {
    kind: 'building',
    building: 'mine',
    progress: ONE - 1,
  })
  const after = advanceConstruction(s, r).provinces.b!
  expect(after.buildings.at(-1)).toBe('mine')
  expect(after.staff.length).toBe(after.buildings.length)
  expect(after.staff.at(-1)).toEqual(EMPTY_STAFF)
})

test('removing a building returns its workers to serfs', () => {
  const r = rules()
  const here = province(
    100_000,
    0,
    ['mine', 'workshop'],
    [fullStaff(r, 'mine', 0), staff({ middle: 5000 })],
  )
  const after = removeBuilding(here, 0)
  expect(after.buildings).toEqual(['workshop'])
  expect(after.staff).toEqual([staff({ middle: 5000 })])
  expect(classesOf(r, after).serfs).toBe(classesOf(r, here).serfs + 10_000)
})

test('adding a building adds its staff beside it', () => {
  const here = addBuilding(province(100_000), 'mine')
  expect(here.buildings).toEqual(['mine'])
  expect(here.staff).toEqual([EMPTY_STAFF])
  expect(addBuilding(here, 'workshop', staff({ middle: 10 })).staff).toEqual([
    EMPTY_STAFF,
    staff({ middle: 10 }),
  ])
})

test('a province ceded mid-month keeps its buildings with no staff', () => {
  const r = rules()
  let s = normal(newGame(r, 1))
  const b = s.provinces.b!
  s = {
    ...s,
    provinces: {
      ...s.provinces,
      b: { ...b, buildings: ['mine'], staff: [fullStaff(r, 'mine', 0)] },
    },
  }
  const after = cedeProvince(s, r, 'b', null).provinces.b!
  expect(after.buildings).toEqual(['mine'])
  expect(after.staff).toEqual([EMPTY_STAFF])
})

test('fitStaff trims the last-built building first', () => {
  const r = rules()
  // 12,000 people: 360 nobles leave 11,640 for 15,000 jobs' staff.
  const here = province(
    12_000,
    0,
    ['mine', 'workshop'],
    [staff({ lowWage: 10_000 }), staff({ middle: 5000 })],
  )
  const fitted = fitStaff(r, here)
  expect(fitted.staff).toEqual([staff({ lowWage: 10_000 }), staff({ middle: 1640 })])
  expect(classesOf(r, fitted).serfs).toBe(0)
  // Staffed slaves never outnumber the slaves.
  const slaves = fitStaff(r, province(12_000, 3000, ['mine'], [staff({ slaves: 5000 })]))
  expect(slaves.staff).toEqual([staff({ slaves: 3000 })])
})
