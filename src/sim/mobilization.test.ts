import { expect, test } from 'vitest'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { maxMorale, moraleShare, REBELS } from './military'
import { applyMilitaryCommand } from './military-commands'
import { demobilizeDay } from './mobilization'
import {
  addArmy,
  addBattle,
  addCommander,
  onlyArmies,
  setStock,
  testRules,
  withProvince,
  withRules,
  withWar,
} from './test-rules'
import { withoutWar } from './war'

// Base regiments go home on the first day their country fights no war and faces no great revolt.

const rules = testRules()
const north = (s: GameState) => s.countries.north!

/** North played, with no armies and plenty of gold, its pool `room` below its maximum. */
function start(r: GameRules = rules, room = 10_000): GameState {
  const s = setStock(onlyArmies(newGame(r, 1, 'north'), []), 'north', 'gold', fixed(1000))
  const here = north(s)
  return {
    ...s,
    countries: { ...s.countries, north: { ...here, manpowerPool: fixed(here.manpower - room) } },
  }
}

/** `s` at war (north against south), counted as called up, then at peace again. */
function afterPeace(s: GameState, r: GameRules = rules): GameState {
  const atWar = demobilizeDay(withWar(s, ['north'], ['south']), r)
  expect(atWar.military.mobilized).toContain('north')
  return withoutWar(atWar, atWar.war.wars[0]!.id)
}

test('at peace base regiments go home and their manpower returns', () => {
  let s = addCommander(start(), 'north', 'c1', 2, 2)
  s = addArmy(s, rules, 'army-1', 'north', 'a', ['levy', 'levy', 'spear'], { commander: 'c1' })
  // Half its morale gone: the kept army keeps that share.
  const army = s.military.armies['army-1']!
  s = withArmyMorale(s, 'army-1', maxMorale(rules, army) / 2)
  const peace = afterPeace(s)
  const after = demobilizeDay(peace, rules)
  const kept = after.military.armies['army-1']!
  expect(kept.regiments.map((r) => r.unit)).toEqual(['spear'])
  expect(kept.commander).toBe('c1')
  expect(moraleShare(rules, kept)).toBe(moraleShare(rules, peace.military.armies['army-1']!))
  expect(north(after).manpowerPool - north(peace).manpowerPool).toBe(fixed(2000))
  expect(after.military.mobilized).not.toContain('north')
})

test('manpower comes back only up to the pool maximum', () => {
  const s = addArmy(start(rules, 1500), rules, 'army-1', 'north', 'a', ['levy', 'levy'])
  const after = demobilizeDay(afterPeace(s), rules)
  expect(north(after).manpowerPool).toBe(fixed(north(after).manpower))
})

test('an army of base regiments alone is removed and its commander unassigned', () => {
  let s = addCommander(start(), 'north', 'c1', 2, 2)
  s = addArmy(s, rules, 'army-1', 'north', 'a', ['levy', 'levy'], { commander: 'c1' })
  const after = demobilizeDay(afterPeace(s), rules)
  expect(after.military.armies['army-1']).toBeUndefined()
  expect(after.military.commanders.north!.map((c) => c.id)).toContain('c1')
})

test("base training is cancelled with Cancel's refund", () => {
  const atWar = withWar(start(), ['north'], ['south'])
  const ordered = applyMilitaryCommand(atWar, rules, 'north', {
    type: 'recruit',
    province: 'a',
    unit: 'levy',
  })
  const called = demobilizeDay(ordered, rules)
  const peace = withoutWar(called, called.war.wars[0]!.id)
  const after = demobilizeDay(peace, rules)
  expect(after.military.training).toEqual([])
  expect(north(after).stock.gold - north(peace).stock.gold).toBe(fixed(10))
  expect(north(after).manpowerPool - north(peace).manpowerPool).toBe(fixed(1000))
})

test('slave infantry go home without manpower or slaves; a base mercenary stays', () => {
  const r = withRules((x) => {
    x.military.units.push({ ...x.military.units[0]!, id: 'thrall', fromSlaves: true })
    x.military.rosters.test = [...x.military.rosters.test!, 'thrall']
  })
  let s = withProvince(start(r), 'a', { slaves: 5000 })
  s = addArmy(s, r, 'army-1', 'north', 'a', ['thrall', 'levy'])
  const army = s.military.armies['army-1']!
  const hired = { ...army.regiments[1]!, mercenary: { ends: 999_999, totalDays: 360 } }
  s = {
    ...s,
    military: {
      ...s.military,
      armies: {
        ...s.military.armies,
        'army-1': { ...army, regiments: [army.regiments[0]!, hired] },
      },
    },
  }
  const peace = afterPeace(s, r)
  const after = demobilizeDay(peace, r)
  expect(after.military.armies['army-1']!.regiments.map((x) => x.id)).toEqual([hired.id])
  expect(north(after).manpowerPool).toBe(north(peace).manpowerPool)
  expect(after.provinces.a!.slaves).toBe(5000)
})

test('a base regiment in a battle or at sea waits until it is free', () => {
  let s = addArmy(start(), rules, 'army-1', 'north', 'a', ['levy'])
  s = addArmy(s, rules, 'army-2', REBELS, 'a', ['rebels'])
  const peace = addBattle(afterPeace(s), ['army-2'], ['army-1'])
  const waiting = demobilizeDay(peace, rules)
  expect(waiting.military.armies['army-1']!.regiments).toHaveLength(1)
  expect(waiting.military.mobilized).toContain('north')
  const free = { ...waiting, military: { ...waiting.military, battles: {} } }
  const after = demobilizeDay(free, rules)
  expect(after.military.armies['army-1']).toBeUndefined()
  expect(after.military.mobilized).not.toContain('north')
})

test('when a great revolt ends, base regiments go home', () => {
  const revolt = { cause: 'x', country: 'north', provinces: ['b'], since: 0, waiting: [] }
  const s = addArmy(start(), rules, 'army-1', 'north', 'a', ['levy'])
  const called = demobilizeDay({ ...s, greatRevolts: [revolt] }, rules)
  expect(called.military.mobilized).toContain('north')
  const after = demobilizeDay({ ...called, greatRevolts: [] }, rules)
  expect(after.military.armies['army-1']).toBeUndefined()
})

test('still at war, or facing a great revolt, nothing goes home', () => {
  const s = addArmy(start(), rules, 'army-1', 'north', 'a', ['levy'])
  const twice = demobilizeDay(withWar(withWar(s, ['north'], ['south']), ['north'], ['east']), rules)
  const oneLeft = demobilizeDay(withoutWar(twice, twice.war.wars[0]!.id), rules)
  expect(oneLeft.military.armies['army-1']).toBeDefined()
  const revolt = { cause: 'x', country: 'north', provinces: ['b'], since: 0, waiting: [] }
  const rising = demobilizeDay({ ...afterPeace(s), greatRevolts: [revolt] }, rules)
  expect(rising.military.armies['army-1']).toBeDefined()
  // Levies raised without a war (a scenario's, say) were never called up: they stay.
  expect(demobilizeDay(s, rules).military.armies['army-1']).toBeDefined()
})

test('levies raised in a war that ends before the next day still go home', () => {
  // At war while paused: recruit a levy, then make peace, with no military step in between.
  const atWar = withWar(start(), ['north'], ['south'])
  const raised = applyMilitaryCommand(atWar, rules, 'north', {
    type: 'recruit',
    province: 'a',
    unit: 'levy',
  })
  const peace = withoutWar(raised, raised.war.wars[0]!.id)
  const home = demobilizeDay(peace, rules)
  expect(home.military.training.filter((t) => t.country === 'north')).toEqual([])
  expect(home.military.mobilized).not.toContain('north')
})

test('the player hears how many regiments went home; the AI does not', () => {
  const atWar = withWar(start(), ['north'], ['south'])
  let s = addArmy(atWar, rules, 'army-1', 'north', 'a', ['levy', 'levy'])
  s = applyMilitaryCommand(s, rules, 'north', { type: 'recruit', province: 'a', unit: 'levy' })
  const called = demobilizeDay(s, rules)
  const peace = withoutWar(called, called.war.wars[0]!.id)
  const notices = (state: GameState) => north(state).pending.filter((p) => p.kind === 'notice')
  const heard = demobilizeDay(peace, rules)
  expect(notices(heard).slice(notices(peace).length)).toMatchObject([
    { notice: 'wentHome', country: 'north', regiments: 3 },
  ])
  const ai = demobilizeDay({ ...peace, player: 'south' }, rules)
  expect(ai.countries.south!.pending).toEqual(peace.countries.south!.pending)
})

/** `s` with army `id`'s morale set to `morale`. */
function withArmyMorale(s: GameState, id: string, morale: number): GameState {
  const army = s.military.armies[id]!
  return {
    ...s,
    military: { ...s.military, armies: { ...s.military.armies, [id]: { ...army, morale } } },
  }
}
