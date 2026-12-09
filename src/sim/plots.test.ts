import { expect, test } from 'vitest'
import { daysInYear } from './calendar'
import { applyCommand, type Command } from './commands'
import { seedDice } from './dice'
import { NO_TARGETS } from './decisions'
import { ledgerChange, type EventTargets } from './economy-state'
import { applyEffects, monthOfTax } from './event-effects'
import { fixed } from './fixed'
import { newGame, type GameState } from './game'
import { optionProblem, plotProblem, runPlot } from './plots'
import { editDynasty, normal, runDays, setStock, testRules, withRules } from './test-rules'

// North's family: queen anna (north-0), her husband bert (north-1), and carl 15 (north-2), dora 12
// (north-3) and emil 8 (north-4). North is the player.
const rules = testRules()
const YEAR = daysInYear(rules.calendar)
const plot = (id: string) => rules.dynasty.plots.find((p) => p.id === id)!
const game = (gold = 10_000): GameState =>
  setStock(normal(newGame(rules, 1, 'north')), 'north', 'gold', fixed(gold))
const childIds = (s: GameState) => s.countries.north!.dynasty!.children.map((c) => c.id)

/** The first seed whose roll gives `plot` against `person` the outcome `wanted`. */
function seedFor(start: GameState, id: string, person: string, wanted: 'dies' | 'exposed'): number {
  for (let seed = 0; seed < 100; seed++) {
    const after = runPlot({ ...start, dice: seedDice(seed) }, rules, 'north', plot(id), person)
    const notice = after.countries.north!.pending.find((p) => p.kind === 'notice')
    if (notice?.kind === 'notice' && notice.notice === 'plot' && notice.outcome === wanted) {
      return seed
    }
  }
  throw new Error(`no seed gives ${wanted}`)
}

test('a monastery takes 3 months of tax and 5 stability, and the child leaves for good', () => {
  const s = game()
  const tax = monthOfTax(s, rules, 'north')
  const north = runPlot(s, rules, 'north', plot('monastery'), 'north-4').countries.north!
  expect(north.stock.gold).toBe(s.countries.north!.stock.gold - 3 * tax)
  expect(north.month.gold.events).toBe(-3 * tax)
  expect(north.month.stabilityEvents).toBe(fixed(-5))
  expect(childIds({ ...s, countries: { ...s.countries, north } })).toEqual(['north-2', 'north-3'])
  // No death notice, and no plot notice: nothing was rolled.
  expect(north.pending).toEqual([])
})

test('an accident kills the child 2 times in 3, and otherwise is exposed', () => {
  const s = game()
  let died = 0
  for (let seed = 0; seed < 3000; seed++) {
    const after = runPlot(
      { ...s, dice: seedDice(seed) },
      rules,
      'north',
      plot('accident'),
      'north-4',
    )
    if (!childIds(after).includes('north-4')) died++
  }
  expect(died / 3000).toBeGreaterThan(0.63)
  expect(died / 3000).toBeLessThan(0.71)

  // Exposed: the upfront month is all the treasury has, and the 3 months to quiet it go below zero.
  const tax = monthOfTax(s, rules, 'north')
  const poor = setStock(s, 'north', 'gold', tax)
  const seed = seedFor(poor, 'accident', 'north-4', 'exposed')
  const exposed = runPlot(
    { ...poor, dice: seedDice(seed) },
    rules,
    'north',
    plot('accident'),
    'north-4',
  )
  const north = exposed.countries.north!
  expect(north.month.stabilityEvents).toBe(fixed(-20))
  expect(north.stock.gold).toBe(-3 * tax)
  expect(north.month.gold.events).toBe(-4 * tax)
  expect(childIds(exposed)).toContain('north-4')
  expect(north.pending).toEqual([
    expect.objectContaining({
      kind: 'notice',
      notice: 'plot',
      plot: 'accident',
      outcome: 'exposed',
      person: expect.objectContaining({ given: 'emil', role: 'child' }),
    }),
  ])
})

test("a plot can't target the same person again within 5 years", () => {
  const s = game()
  const seed = seedFor(s, 'accident', 'north-4', 'exposed')
  const after = runPlot({ ...s, dice: seedDice(seed) }, rules, 'north', plot('accident'), 'north-4')
  expect(plotProblem(after, rules, 'north', plot('accident'), 'north-4')).toEqual({
    reason: 'ui.family.plotCooldown',
    params: { years: '5' },
  })
  // Rounded up: a year and a day short is 2 years.
  const later = (days: number): GameState => ({ ...after, day: after.day + days })
  expect(plotProblem(later(4 * YEAR - 1), rules, 'north', plot('accident'), 'north-4')).toEqual({
    reason: 'ui.family.plotCooldown',
    params: { years: '2' },
  })
  expect(plotProblem(later(5 * YEAR + 1), rules, 'north', plot('accident'), 'north-4')).toBeNull()
  // Another child is free to target.
  expect(plotProblem(after, rules, 'north', plot('accident'), 'north-3')).toBeNull()
})

test('after an exposed gamble, the sure plots with no cooldown are still open', () => {
  const s = game()
  const accident = seedFor(s, 'accident', 'north-4', 'exposed')
  const exposed = runPlot(
    { ...s, dice: seedDice(accident) },
    rules,
    'north',
    plot('accident'),
    'north-4',
  )
  expect(plotProblem(exposed, rules, 'north', plot('accident'), 'north-4')).not.toBeNull()
  expect(plotProblem(exposed, rules, 'north', plot('monastery'), 'north-4')).toBeNull()
  const illness = seedFor(s, 'illness', 'north-0', 'exposed')
  const ill = runPlot({ ...s, dice: seedDice(illness) }, rules, 'north', plot('illness'), 'north-0')
  expect(plotProblem(ill, rules, 'north', plot('illness'), 'north-0')).not.toBeNull()
  expect(plotProblem(ill, rules, 'north', plot('abdication'), 'north-0')).toBeNull()
})

test('an abdication crowns the heir; a ruler plot needs an heir', () => {
  const s = game()
  const tax = monthOfTax(s, rules, 'north')
  const after = runPlot(s, rules, 'north', plot('abdication'), 'north-0')
  const north = after.countries.north!
  expect(north.dynasty!.ruler.given).toBe('carl')
  expect(north.month.gold.events).toBe(-6 * tax)
  expect(north.month.stabilityEvents).toBe(fixed(-10))
  expect(north.pending).toEqual([
    expect.objectContaining({
      kind: 'notice',
      notice: 'coronation',
      how: 'abdicated',
      before: expect.objectContaining({ given: 'anna', role: 'ruler' }),
    }),
  ])
  const childless = editDynasty(s, 'north', (d) => ({ ...d, children: [] }))
  expect(plotProblem(childless, rules, 'north', plot('abdication'), 'north-0')).toEqual({
    reason: 'ui.family.noHeir',
    params: {},
  })
  // A ruler plot targets the ruler; a child plot a child.
  expect(plotProblem(s, rules, 'north', plot('abdication'), 'north-2')).toEqual({
    reason: 'ui.family.notFound',
    params: {},
  })
  expect(plotProblem(s, rules, 'north', plot('monastery'), 'north-0')).toEqual({
    reason: 'ui.family.notFound',
    params: {},
  })
  expect(plotProblem(s, rules, 'south', plot('monastery'), 'north-2')).toEqual({
    reason: 'ui.family.noDynasty',
    params: {},
  })
})

test('an illness that kills the ruler shows its result, then the coronation', () => {
  const s = game()
  const seed = seedFor(s, 'illness', 'north-0', 'dies')
  const after = runPlot({ ...s, dice: seedDice(seed) }, rules, 'north', plot('illness'), 'north-0')
  const north = after.countries.north!
  expect(north.dynasty!.ruler.given).toBe('carl')
  expect(north.pending).toEqual([
    expect.objectContaining({ kind: 'notice', notice: 'plot', plot: 'illness', outcome: 'dies' }),
    expect.objectContaining({ kind: 'notice', notice: 'coronation', how: 'died' }),
  ])
  const instances = north.pending.map((p) => p.instance)
  expect(new Set(instances).size).toBe(2)
})

test("a plot greys an event option it can't run, and the free option still works", () => {
  const s = game()
  const on = (person: string): EventTargets => ({ ...NO_TARGETS, person })
  const accident = [{ kind: 'plot' as const, plot: 'accident' }]
  expect(optionProblem(s, rules, 'north', on('north-4'), accident)).toBeNull()
  // Payment first.
  expect(
    optionProblem(setStock(s, 'north', 'gold', 0), rules, 'north', on('north-77'), accident),
  ).toEqual({ reason: 'ui.event.needGold', params: {} })
  // The person has gone.
  expect(optionProblem(s, rules, 'north', on('north-77'), accident)).toEqual({
    reason: 'ui.family.notFound',
    params: {},
  })
  expect(optionProblem(s, rules, 'north', NO_TARGETS, accident)).toEqual({
    reason: 'ui.family.notFound',
    params: {},
  })
  expect(optionProblem(s, rules, 'north', on('north-4'), [{ kind: 'plot', plot: 'nope' }])).toEqual(
    { reason: 'ui.family.unknownPlot', params: {} },
  )
  expect(optionProblem(s, rules, 'north', on('north-77'), [])).toBeNull()
  // A plot effect that can't run does nothing.
  const after = applyEffects(s, rules, 'north', on('north-77'), accident, {
    from: 'event',
    id: 'test',
  })
  expect(after.state).toEqual(s)
})

test("over a year with plots, every month's ledger lines add up to each stock's change", () => {
  // No cooldowns, so a plot can be tried every month.
  const r = withRules((x) => {
    for (const p of x.dynasty.plots) p.cooldownYears = 0
  })
  const commands: Extract<Command, { type: 'plot' }>[] = [
    { type: 'plot', plot: 'accident', person: 'north-4' },
    { type: 'plot', plot: 'monastery', person: 'north-3' },
    { type: 'plot', plot: 'illness', person: 'north-0' },
    { type: 'plot', plot: 'accident', person: 'north-2' },
  ]
  // Played as north, but with the dice of a game without a player: no commander candidates roll first.
  const start = { ...newGame(rules, 1), player: 'north' }
  let s: GameState = setStock(normal(start), 'north', 'gold', fixed(100_000))
  let plotted = 0
  for (let month = 0; month < 12; month++) {
    const before = s
    for (const command of commands) {
      const ruler = s.countries.north!.dynasty!.ruler.id
      const c = command.person === 'north-0' ? { ...command, person: ruler } : command
      const result = applyCommand(s, r, 'north', c)
      if (result.ok) {
        s = result.state
        plotted++
      }
    }
    s = runDays(s, r.calendar.months[month]!.days, r)
    const last = s.countries.north!.lastMonth!
    const atClose = (
      state: GameState,
      stock: 'gold' | 'food' | 'minerals' | 'goods' | 'equipment',
    ) => state.countries.north!.stock[stock] - ledgerChange(state.countries.north!.month, stock)
    for (const stock of ['gold', 'food', 'minerals', 'goods', 'equipment'] as const) {
      expect(ledgerChange(last, stock), `${stock} month ${month + 1}`).toBe(
        atClose(s, stock) - atClose(before, stock),
      )
    }
  }
  expect(plotted).toBeGreaterThan(3)
})
