import { expect, test } from 'vitest'
import {
  addBuilding,
  classesOf,
  classTax,
  classTaxParts,
  EMPTY_STAFF,
  fitStaff,
  fullStaff,
  hireMonth,
  hiredIn,
  removeBuilding,
  staffingOf,
  type Staff,
} from './classes'
import type { ProvinceState } from './economy-state'
import { fixed, ONE, percent, ratio, roundDiv } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import type { BuildingRules } from './economy-rules'
import { cedeProvince } from './ownership'
import { advanceConstruction } from './construction'
import { addSlaves, enslave, freeSlaves, withPopulation } from './slaves'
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

/** `base` with each building passed through `edit`. */
function withJobs(base: GameRules, edit: (b: BuildingRules) => BuildingRules): GameRules {
  return { ...base, buildings: base.buildings.map(edit) }
}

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

/** The test world's state with province b as given. */
function stateWith(here: ProvinceState): GameState {
  const s = normal(newGame(rules(), 1))
  return { ...s, provinces: { ...s.provinces, b: here } }
}

test('growth adds serfs and nobles, keeping staff', () => {
  const r = rules()
  const here = province(100_000, 0, ['mine'], [fullStaff(r, 'mine', 0)])
  const grown = withPopulation(r, here, 110_000)
  expect(grown.staff).toEqual([staff({ lowWage: 10_000 })])
  expect(classesOf(r, grown)).toMatchObject({ nobles: 3300, lowWage: 10_000, serfs: 96_700 })
})

test('a loss takes from every class in proportion', () => {
  const r = rules()
  const here = province(100_000, 0, ['mine'], [fullStaff(r, 'mine', 0)])
  const halved = classesOf(r, withPopulation(r, here, 50_000))
  expect(halved).toEqual({
    slaves: 0,
    serfs: 43_500,
    lowWage: 5000,
    middle: 0,
    elites: 0,
    nobles: 1500,
  })
})

test('a province shrunk below its staff keeps every class at zero or above', () => {
  const r = rules()
  const here = province(
    20_000,
    5000,
    ['mine', 'workshop'],
    [staff({ lowWage: 5000, slaves: 5000 }), staff({ middle: 5000 })],
  )
  const shrunk = withPopulation(r, here, 1000)
  for (const [id, n] of Object.entries(classesOf(r, shrunk))) {
    expect(n, id).toBeGreaterThanOrEqual(0)
  }
  for (const s of shrunk.staff)
    for (const n of Object.values(s)) expect(n).toBeGreaterThanOrEqual(0)
  expect(Object.values(classesOf(r, shrunk)).reduce((a, b) => a + b, 0)).toBe(1000)
})

test('conquest enslaves serfs first, then low-wage workers', () => {
  const r = rules()
  // 100,000 free: 3,000 nobles, 10,000 miners, 5,000 craftsmen, 82,000 serfs.
  const here = province(
    100_000,
    0,
    ['mine', 'workshop'],
    [fullStaff(r, 'mine', 0), staff({ middle: 5000 })],
  )
  const some = enslave(stateWith(here), r, 'b', percent(50)).provinces.b!
  expect(some.slaves).toBe(50_000)
  expect(some.staff).toEqual([staff({ lowWage: 10_000 }), staff({ middle: 5000 })])
  // 90% of the free: past the serfs, the miners become slaves and keep working.
  const most = enslave(stateWith(here), r, 'b', percent(90)).provinces.b!
  expect(most.slaves).toBe(90_000)
  const mine = most.staff[0]!
  expect(mine.slaves).toBeGreaterThan(0)
  expect(mine.lowWage + mine.slaves).toBe(10_000)
  expect(most.staff[1]).toEqual(staff({ middle: 5000 }))
  for (const n of Object.values(classesOf(r, most))) expect(n).toBeGreaterThanOrEqual(0)
})

test('freed slaves become serfs and leave their jobs', () => {
  const here = province(100_000, 20_000, ['mine'], [staff({ slaves: 10_000 })])
  const freed = freeSlaves(stateWith(here), 'b', percent(50)).provinces.b!
  expect(freed.slaves).toBe(10_000)
  expect(freed.staff).toEqual([staff({ slaves: 5000 })])
})

test('recruits drawn from slaves leave staffed slaves no more than the slaves', () => {
  const here = province(100_000, 10_000, ['mine'], [staff({ slaves: 10_000 })])
  const after = addSlaves(stateWith(here), 'b', -4000).provinces.b!
  expect(after.slaves).toBe(6000)
  expect(after.staff).toEqual([staff({ slaves: 6000 })])
})

/** Province b with `population` people, `slaves` slaves and these empty buildings, owned by north. */
function hiring(population: number, slaves: number, buildings: readonly string[], r = rules()) {
  return hireMonth(stateWith(province(population, slaves, buildings)), r).provinces.b!
}

test('an empty mine hires a quarter of its jobs a month', () => {
  const r = rules()
  let s = stateWith(province(100_000, 0, ['mine']))
  s = hireMonth(s, r)
  expect(s.provinces.b!.staff).toEqual([staff({ lowWage: 2500 })])
  for (let i = 0; i < 3; i++) s = hireMonth(s, r)
  expect(s.provinces.b!.staff).toEqual([staff({ lowWage: 10_000 })])
  // A full building hires no more.
  expect(hireMonth(s, r).provinces.b!.staff).toEqual([staff({ lowWage: 10_000 })])
})

test('an empty workshop hires a tenth of its jobs, a university a twentieth', () => {
  const r = withJobs(rules(), (b) =>
    b.id === 'university' ? { ...b, jobs: { lowWage: 0, middle: 0, elites: 2000 } } : b,
  )
  expect(hiring(100_000, 0, ['workshop', 'university'], r).staff).toEqual([
    staff({ middle: 500 }),
    staff({ elites: 100 }),
  ])
})

test("a school doubles its province's hiring", () => {
  const office = rules().buildings.find((b) => b.id === 'tax_office')!
  const school = { ...office, id: 'school', effects: { ...office.effects, hiringBonus: ONE } }
  const r = { ...rules(), buildings: [...rules().buildings, school] }
  expect(hiring(100_000, 0, ['school', 'mine'], r).staff[1]).toEqual(staff({ lowWage: 5000 }))
})

test("hiredIn at a factor of 2 hires what a full school's province hires", () => {
  const s = stateWith(province(100_000, 0, ['mine']))
  expect(hiredIn(s, rules(), 'b', 2 * ONE).staff).toEqual([staff({ lowWage: 5000 })])
  expect(hiredIn(s, rules(), 'b').staff).toEqual([staff({ lowWage: 2500 })])
})

test('a school speeds hiring in proportion to its own staff', () => {
  const office = rules().buildings.find((b) => b.id === 'tax_office')!
  const school = {
    ...office,
    id: 'school',
    jobs: { lowWage: 0, middle: 1000, elites: 0 },
    effects: { ...office.effects, hiringBonus: ONE },
  }
  const r = { ...rules(), buildings: [...rules().buildings, school] }
  const mine = (schoolStaff: Staff) =>
    hireMonth(stateWith(province(100_000, 0, ['school', 'mine'], [schoolStaff, EMPTY_STAFF])), r)
      .provinces.b!.staff[1]
  // Staffing as the 1st begins: an empty school adds nothing, a half-staffed one half, a full one doubles.
  expect(mine(EMPTY_STAFF)).toEqual(staff({ lowWage: 2500 }))
  expect(mine(staff({ middle: 500 }))).toEqual(staff({ lowWage: 3750 }))
  expect(mine(staff({ middle: 1000 }))).toEqual(staff({ lowWage: 5000 }))
})

test('buildings hire in the order they were built', () => {
  // 12,371 free people: 371 nobles and 12,000 serfs, plenty for two mines' first month.
  expect(hiring(12_371, 0, ['mine', 'mine']).staff).toEqual([
    staff({ lowWage: 2500 }),
    staff({ lowWage: 2500 }),
  ])
  // 3,093 free people: 93 nobles and 3,000 serfs; the first mine takes 2,500, the second the rest.
  expect(hiring(3093, 0, ['mine', 'mine']).staff).toEqual([
    staff({ lowWage: 2500 }),
    staff({ lowWage: 500 }),
  ])
})

test('low-wage jobs hire slaves first in a slave country, never middle jobs', () => {
  const here = hiring(100_000, 1000, ['mine', 'workshop'])
  expect(here.staff).toEqual([staff({ lowWage: 1500, slaves: 1000 }), staff({ middle: 500 })])
})

test('unowned land and a province in revolt hire nobody', () => {
  const r = rules()
  const empty = province(100_000, 0, ['mine'])
  const unowned = hireMonth(stateWith({ ...empty, owner: null }), r).provinces.b!
  expect(unowned.staff).toEqual([EMPTY_STAFF])
  const revolt = hireMonth(stateWith({ ...empty, revolt: true }), r).provinces.b!
  expect(revolt.staff).toEqual([EMPTY_STAFF])
})

test('a palace outside the capital lets its staff go on the 1st and hires nobody', () => {
  const r = withClassTax(rules())
  // Province b isn't north's capital: its palace doesn't work there.
  const staffed = stateWith(
    province(100_000, 0, ['mine', 'royal_palace'], [EMPTY_STAFF, fullStaff(r, 'royal_palace', 0)]),
  )
  const before = classTax(r, staffed.provinces.b!)
  const after = hireMonth(staffed, r).provinces.b!
  // The mine still hires its quarter; the palace's 2,000 middle and 1,000 elites become serfs.
  expect(after.staff).toEqual([staff({ lowWage: 2500 }), EMPTY_STAFF])
  expect(classesOf(r, after)).toMatchObject({ middle: 0, elites: 0 })
  expect(classTax(r, after)).toBeLessThan(before)
  // An idle palace there stays empty.
  expect(
    hireMonth(stateWith(province(100_000, 0, ['royal_palace'])), r).provinces.b!.staff,
  ).toEqual([EMPTY_STAFF])
})

/** `base` with the base game's class tax rates (and Aidmir-style −25% slave tax for north if `cut`). */
function withClassTax(base: GameRules, cut = false): GameRules {
  return {
    ...base,
    economy: {
      ...base.economy,
      classes: {
        ...base.economy.classes,
        tax: {
          slaves: fixed(0.008),
          serfs: fixed(0.01),
          lowWage: fixed(0.025),
          middle: fixed(0.1),
          elites: fixed(0.3),
          nobles: fixed(0.3),
        },
      },
    },
    heritage: cut
      ? {
          of: {
            north: {
              id: 'slave_economy',
              effects: [{ stat: 'tax.slaves', amount: percent(-25), regions: null }],
            },
          },
        }
      : base.heritage,
  }
}

test("a province's tax is its classes' tax", () => {
  // 3,000 nobles at 0.3 and 97,000 serfs at 0.01 a month for each 1,000.
  expect(classTax(withClassTax(rules()), province(100_000))).toBe(fixed(1.87))
})

test('a middle-class worker pays ten times a serf', () => {
  const r = withClassTax(rules())
  const serfs = classTax(r, province(100_000, 0, ['workshop'], [EMPTY_STAFF]))
  const crafted = classTax(r, province(100_000, 0, ['workshop'], [staff({ middle: 5000 })]))
  // 5,000 serfs (0.05 gold) become craftsmen (0.5 gold).
  expect(crafted - serfs).toBe(fixed(0.45))
})

test("Aidmir's slaves pay a quarter less than another slave country's", () => {
  const here = province(100_000, 20_000)
  const full = classTax(withClassTax(rules()), here)
  const cut = classTax(withClassTax(rules(), true), here)
  // 20,000 slaves pay 0.16 gold; a quarter less is 0.12.
  expect(full - cut).toBe(fixed(0.04))
})

test("a province's tax is its classes' parts summed, slaves and heritage included", () => {
  const r = withClassTax(rules(), true)
  const here = province(
    100_000,
    25_000,
    ['mine', 'workshop'],
    [staff({ lowWage: 4000, slaves: 6000 }), staff({ middle: 5000 })],
  )
  const parts = classTaxParts(r, here)
  const sum = Object.values(parts).reduce((a, b) => a + b, 0)
  expect(classTax(r, here)).toBe(roundDiv(sum, r.economy.classes.perPopulation))
})

test('a province of a million slaves pays their tax', () => {
  // 1,000,000 slaves at 0.008 a month for each 1,000: 8 gold, 6 with Slave Economy's quarter off.
  const here = province(1_000_000, 1_000_000)
  expect(classTax(withClassTax(rules()), here)).toBe(fixed(8))
  expect(classTax(withClassTax(rules(), true), here)).toBe(fixed(6))
  expect(classTaxParts(withClassTax(rules()), here).slaves).toBe(1_000_000 * fixed(0.008))
})
