import { expect, test } from 'vitest'
import { NO_TARGETS } from './decisions'
import { applyEffects, conditionHolds } from './event-effects'
import type { Effect, TaskRules } from './event-rules'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { tasksDay } from './tasks'
import { cedeProvince } from './ownership'
import { addArmy, onlyArmies, testRules, withProvince, withRules } from './test-rules'

const gold = (amount: number): Effect => ({ kind: 'gold', amount: fixed(amount) })
/** Pirate problems: dominance 75 in a sea zone by south's land within 12 months, for 100 gold or −50. */
const PIRATES: TaskRules = {
  id: 'pirate_problems',
  months: 12,
  condition: { kind: 'dominance', touching: 'south', atLeast: fixed(75) },
  success: [gold(100)],
  failure: [gold(-50)],
}
const withTasks = (...tasks: TaskRules[]): GameRules =>
  withRules((r) => {
    r.events.tasks = tasks as never
  })
const rules = withTasks(
  PIRATES,
  { ...PIRATES, id: 'serfs', condition: { kind: 'armyIn', country: 'south' } },
  { ...PIRATES, id: 'patience', condition: { kind: 'wait' } },
)
const source = { from: 'event' as const, id: 'test' }
/** North, the player, with no armies, having started `task`. */
const started = (task: string, r: GameRules = rules): GameState => {
  const g = onlyArmies(newGame(r, 1, 'north'), [])
  return applyEffects(g, r, 'north', NO_TARGETS, [{ kind: 'task', task }], source).state
}
const goldOf = (s: GameState) => s.countries.north!.stock.gold
const notices = (s: GameState) =>
  s.countries.north!.pending.filter((p) => p.kind === 'notice').map((p) => p.notice)

test('a task starts with its deadline and succeeds when met', () => {
  const g = started('pirate_problems')
  const until = g.day + monthsToDays(rules, 12)
  expect(g.countries.north!.tasks).toEqual([{ task: 'pirate_problems', until }])
  // Not met: nothing.
  expect(tasksDay(g, rules)).toEqual(g)
  // Dominance 75 in south_sea, which c (south's) touches.
  const held = { ...g, navy: { ...g.navy, dominance: { north: { south_sea: fixed(75) } } } }
  const done = tasksDay(held, rules)
  expect(done.countries.north!.tasks).toEqual([])
  expect(goldOf(done) - goldOf(held)).toBe(fixed(100))
  expect(notices(done)).toEqual(['taskDone'])
  expect(done.countries.north!.pending.at(-1)).toMatchObject({ task: 'pirate_problems' })
})

test('a task fails at its deadline', () => {
  const g = started('pirate_problems')
  const until = g.countries.north!.tasks[0]!.until
  expect(tasksDay({ ...g, day: until - 1 }, rules)).toEqual({ ...g, day: until - 1 })
  const failed = tasksDay({ ...g, day: until }, rules)
  expect(failed.countries.north!.tasks).toEqual([])
  expect(goldOf(failed) - goldOf(g)).toBe(-fixed(50))
  expect(notices(failed)).toEqual(['taskFailed'])
})

test("an army in the named country's land meets armyIn", () => {
  const g = started('serfs')
  expect(
    tasksDay(addArmy(g, rules, 'army-1', 'north', 'b', ['spear']), rules).countries.north!.tasks,
  ).toHaveLength(1)
  const there = tasksDay(addArmy(g, rules, 'army-1', 'north', 'c', ['spear']), rules)
  expect(there.countries.north!.tasks).toEqual([])
  expect(notices(there)).toEqual(['taskDone'])
})

test('wait succeeds at the deadline, not before', () => {
  const g = started('patience')
  const until = g.countries.north!.tasks[0]!.until
  expect(tasksDay({ ...g, day: until - 1 }, rules).countries.north!.tasks).toHaveLength(1)
  const done = tasksDay({ ...g, day: until }, rules)
  expect(goldOf(done) - goldOf(g)).toBe(fixed(100))
  expect(notices(done)).toEqual(['taskDone'])
})

test('a task whose country has no land fails at its deadline', () => {
  const g = started('serfs')
  const gone = { ...g, provinces: { ...g.provinces, c: { ...g.provinces.c!, owner: 'north' } } }
  const until = gone.countries.north!.tasks[0]!.until
  const failed = tasksDay(
    addArmy({ ...gone, day: until }, rules, 'army-1', 'north', 'c', []),
    rules,
  )
  expect(failed.countries.north!.tasks).toEqual([])
  expect(notices(failed)).toEqual(['taskFailed'])
})

test('flags set and test', () => {
  const r = testRules()
  const g = newGame(r, 1, 'north')
  const flag = (s: GameState, is: boolean) =>
    conditionHolds(s, r, 'north', null, { kind: 'flag', id: 'pledge', is })
  expect(flag(g, false)).toBe(true)
  const set = applyEffects(
    g,
    r,
    'north',
    NO_TARGETS,
    [{ kind: 'flag', id: 'pledge', set: true }],
    source,
  ).state
  expect(set.countries.north!.flags).toEqual(['pledge'])
  expect(flag(set, true)).toBe(true)
  // Set twice, it is there once; unset, it is gone.
  const twice = applyEffects(
    set,
    r,
    'north',
    NO_TARGETS,
    [{ kind: 'flag', id: 'pledge', set: true }],
    source,
  ).state
  expect(twice.countries.north!.flags).toEqual(['pledge'])
  const unset = applyEffects(
    set,
    r,
    'north',
    NO_TARGETS,
    [{ kind: 'flag', id: 'pledge', set: false }],
    source,
  ).state
  expect(flag(unset, false)).toBe(true)
})

/** Build a level in a province: met when the province, still the player's, rose above its level then. */
const BUILD: TaskRules = {
  id: 'build_up',
  months: 12,
  condition: { kind: 'infrastructure' },
  success: [gold(100)],
  failure: [gold(-50)],
}

test("a province event's task remembers its province and level, and is met when a level is built there", () => {
  const r = withTasks(BUILD)
  let g = onlyArmies(newGame(r, 1, 'north'), [])
  g = withProvince(g, 'a', { infrastructure: 2 })
  const targets = { ...NO_TARGETS, province: 'a' }
  g = applyEffects(g, r, 'north', targets, [{ kind: 'task', task: 'build_up' }], source).state
  const until = g.day + monthsToDays(r, 12)
  expect(g.countries.north!.tasks).toEqual([{ task: 'build_up', until, province: 'a', level: 2 }])
  expect(tasksDay(g, r)).toEqual(g)
  const built = tasksDay(withProvince(g, 'a', { infrastructure: 3 }), r)
  expect(built.countries.north!.tasks).toEqual([])
  expect(goldOf(built) - goldOf(g)).toBe(fixed(100))
  expect(notices(built)).toEqual(['taskDone'])
})

test('the infrastructure task fails when the province is lost before a level is built', () => {
  const r = withTasks(BUILD)
  let g = onlyArmies(newGame(r, 1, 'north'), [])
  const targets = { ...NO_TARGETS, province: 'a' }
  g = applyEffects(g, r, 'north', targets, [{ kind: 'task', task: 'build_up' }], source).state
  const lost = tasksDay(cedeProvince(g, r, 'a', 'south'), r)
  expect(lost.countries.north!.tasks).toEqual([])
  expect(goldOf(lost) - goldOf(g)).toBe(-fixed(50))
  expect(notices(lost)).toEqual(['taskFailed'])
  // Started with no province, it is never met before its deadline.
  const bare = applyEffects(
    onlyArmies(newGame(r, 1, 'north'), []),
    r,
    'north',
    NO_TARGETS,
    [{ kind: 'task', task: 'build_up' }],
    source,
  ).state
  expect(tasksDay(bare, r)).toEqual(bare)
})

test("an AI country's task succeeds and fails as the player's, with no notice to the player", () => {
  const ai = (task: string) => ({ ...started(task), player: 'south' })
  const held = ai('pirate_problems')
  const met = tasksDay(
    { ...held, navy: { ...held.navy, dominance: { north: { south_sea: fixed(75) } } } },
    rules,
  )
  expect(met.countries.north!.tasks).toEqual([])
  expect(goldOf(met) - goldOf(held)).toBe(fixed(100))
  const late = ai('serfs')
  const failed = tasksDay({ ...late, day: late.countries.north!.tasks[0]!.until }, rules)
  expect(goldOf(failed) - goldOf(late)).toBe(-fixed(50))
  for (const s of [met, failed]) {
    expect(s.countries.north!.pending).toEqual([])
    expect(s.countries.south!.pending).toEqual([])
  }
})

test("a task effect opens an AI country's task", () => {
  const g = onlyArmies(newGame(rules, 1, 'south'), [])
  const s = applyEffects(
    g,
    rules,
    'north',
    NO_TARGETS,
    [{ kind: 'task', task: 'patience' }],
    source,
  )
  expect(s.state.countries.north!.tasks).toHaveLength(1)
})
