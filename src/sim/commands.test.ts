import { expect, test } from 'vitest'
import {
  applyCommand,
  commandCost,
  commandRefusal,
  type BuildCommand,
  type Command,
} from './commands'
import { ledgerChange } from './economy-state'
import { fireEvent } from './event-firing'
import { crown, leaveFamily } from './succession'
import { heirOf } from './dynasty'
import { monthsToDays } from './modifiers'
import { fixed, mul } from './fixed'
import { newGame, type GameState } from './game'
import { provinceOutput } from './province-output'
import {
  normal,
  runDays,
  setConstruction,
  setRevolt,
  setStock,
  testRules,
  withAdvisor,
  withBuildings,
  withRules,
  eventOf,
  editDynasty,
  withResearchBonuses,
} from './test-rules'

// North owns a (the level-5 capital with a palace), b (level-1 hills with minerals) and e (a cold shore);
// c is south's; d is unowned.
const g = () => normal(newGame(testRules(), 1))
const refusal = (s: GameState, c: Command) => commandRefusal(s, testRules(), 'north', c)
const build = (province: string, building: string): BuildCommand => ({
  type: 'build',
  province,
  building,
})
const raise = (province: string): BuildCommand => ({ type: 'raiseInfrastructure', province })

test('building pays gold and goods at once and starts the construction', () => {
  const r = applyCommand(g(), testRules(), 'north', build('a', 'farm'))
  if (!r.ok) throw new Error(r.refusal.reason)
  const north = r.state.countries.north!
  expect(north.stock.gold).toBe(fixed(50))
  expect(north.stock.goods).toBe(fixed(60))
  expect(north.month.gold.construction).toBe(-fixed(50))
  expect(north.month.goods.construction).toBe(-fixed(40))
  expect(r.state.provinces.a!.construction).toEqual({
    kind: 'building',
    building: 'farm',
    progress: 0,
  })
  expect(r.state.provinces.a!.buildings).toEqual(['royal_palace'])
})

test('raising infrastructure costs 50 gold and 20 goods times the new level', () => {
  const r = applyCommand(g(), testRules(), 'north', raise('b'))
  if (!r.ok) throw new Error(r.refusal.reason)
  expect(r.state.countries.north!.stock.gold).toBe(0) // 100 − 50 × 2
  expect(r.state.countries.north!.stock.goods).toBe(fixed(60)) // 100 − 20 × 2
  expect(r.state.provinces.b!.construction).toEqual({ kind: 'infrastructure', progress: 0 })
  expect(commandCost(g(), testRules(), raise('b'))).toEqual({
    gold: fixed(100),
    goods: fixed(40),
    days: 180,
  })
})

test('each refusal names its reason', () => {
  expect(refusal(g(), build('c', 'farm'))?.reason).toBe('ui.build.notYours')
  expect(refusal(g(), build('d', 'farm'))?.reason).toBe('ui.build.notYours')
  expect(refusal(g(), build('no_such', 'farm'))?.reason).toBe('ui.build.notYours')
  expect(refusal(g(), build('a', 'castle'))?.reason).toBe('ui.build.unknown')
  expect(refusal(g(), build('e', 'farm'))).toEqual({
    reason: 'ui.build.notFeature',
    params: { feature: 'shore' },
  })
  expect(refusal(g(), build('b', 'royal_palace'))?.reason).toBe('ui.build.needsCapital')
  expect(refusal(g(), build('a', 'royal_palace'))?.reason).toBe('ui.build.alreadyBuilt')
  const busy = setConstruction(g(), 'a', { kind: 'infrastructure', progress: 0 })
  expect(refusal(busy, build('a', 'farm'))?.reason).toBe('ui.build.busy')
  const busyB = setConstruction(g(), 'b', { kind: 'building', building: 'mine', progress: 0 })
  expect(refusal(busyB, raise('b'))?.reason).toBe('ui.build.busy')
  const full = withBuildings(g(), 'b', ['workshop', 'workshop', 'workshop', 'workshop'])
  expect(refusal(full, build('b', 'workshop'))?.reason).toBe('ui.build.noSlot')
  expect(refusal(g(), raise('a'))?.reason).toBe('ui.build.maxInfrastructure')
  expect(refusal(setStock(g(), 'north', 'goods', 0), build('a', 'farm'))?.reason).toBe(
    'ui.build.needGoods',
  )
})

test('exactly the cost is enough; a millionth less is not', () => {
  expect(refusal(setStock(g(), 'north', 'gold', fixed(50)), build('a', 'farm'))).toBeNull()
  expect(refusal(setStock(g(), 'north', 'gold', fixed(50) - 1), build('a', 'farm'))?.reason).toBe(
    'ui.build.needGold',
  )
})

test('a refused command leaves the state as it was', () => {
  const s = g()
  const r = applyCommand(s, testRules(), 'north', build('c', 'farm'))
  expect(r).toEqual({ ok: false, refusal: { reason: 'ui.build.notYours', params: {} } })
  expect(s).toEqual(g())
})

test("a build paid mid-month still adds up in the month's lines", () => {
  const start = g()
  const r = applyCommand(runDays(start, 4), testRules(), 'north', build('a', 'farm'))
  if (!r.ok) throw new Error(r.refusal.reason)
  const after = runDays(r.state, 27) // to 1 February
  const north = after.countries.north!
  for (const stock of ['gold', 'goods'] as const) {
    expect(ledgerChange(north.lastMonth!, stock)).toBe(
      north.stock[stock] - start.countries.north!.stock[stock],
    )
  }
})

test('at the highest level, Raise says so even while something is being built', () => {
  const busy = setConstruction(g(), 'a', { kind: 'building', building: 'farm', progress: 0 })
  expect(refusal(busy, raise('a'))?.reason).toBe('ui.build.maxInfrastructure')
})

test('nothing can be built or raised in a province in revolt', () => {
  const s = setRevolt(g(), 'b')
  expect(refusal(s, build('b', 'patrol_office'))?.reason).toBe('ui.build.inRevolt')
  expect(refusal(s, raise('b'))?.reason).toBe('ui.build.inRevolt')
  expect(refusal(s, build('c', 'farm'))?.reason).toBe('ui.build.notYours')
})

test('setting the tax level applies at once, and tax follows from the next day', () => {
  const s = g()
  const r = applyCommand(s, testRules(), 'north', { type: 'setTaxLevel', level: 'high' })
  if (!r.ok) throw new Error(r.refusal.reason)
  expect(r.state.countries.north!.taxLevel).toBe('high')
  expect(r.state.countries.north!.stock).toEqual(s.countries.north!.stock)
  const day = runDays(r.state, 1).countries.north!.month.gold.tax
  const moderate = ['a', 'b', 'e'].map((k) => provinceOutput(s, testRules(), k).tax)
  expect(day).toBe(moderate.reduce((sum, t) => sum + mul(t, fixed(1.2)), 0))
})

test('an unknown tax level is refused, and so is a country not in the game', () => {
  expect(refusal(g(), { type: 'setTaxLevel', level: 'crushing' })?.reason).toBe('ui.tax.unknown')
  expect(
    commandRefusal(g(), testRules(), 'nobody', { type: 'setTaxLevel', level: 'high' })?.reason,
  ).toBe('ui.build.notYours')
  expect(refusal(g(), { type: 'setTaxLevel', level: 'moderate' })).toBeNull()
})

const candidate = (s: GameState, type: string, i = 0) => s.countries.north!.candidates[type]![i]!
const hire = (id: string): Command => ({ type: 'hireAdvisor', advisor: id })
const fire = (advisorType: string): Command => ({ type: 'fireAdvisor', advisorType })
const ok = (r: ReturnType<typeof applyCommand>): GameState => {
  if (!r.ok) throw new Error(r.refusal.reason)
  return r.state
}

test('hiring takes a candidate into the empty post and off the list', () => {
  const s = g()
  const chosen = candidate(s, 'interior', 1)
  const after = ok(applyCommand(s, testRules(), 'north', hire(chosen.id)))
  expect(after.countries.north!.advisors.interior).toEqual(chosen)
  expect(after.countries.north!.candidates.interior!.map((a) => a.id)).not.toContain(chosen.id)
  expect(after.countries.north!.candidates.interior).toHaveLength(2)
})

test('hiring is refused for an unknown candidate, a filled post and a stranger', () => {
  const s = ok(applyCommand(g(), testRules(), 'north', hire(candidate(g(), 'interior').id)))
  expect(refusal(s, hire('interior-0-9'))?.reason).toBe('ui.advisor.gone')
  expect(refusal(s, hire(candidate(s, 'interior').id))?.reason).toBe('ui.advisor.postFilled')
  expect(commandRefusal(s, testRules(), 'west', hire(candidate(s, 'treasury').id))?.reason).toBe(
    'ui.build.notYours',
  )
  const refused = applyCommand(s, testRules(), 'north', hire(candidate(s, 'interior').id))
  expect(refused.ok).toBe(false)
})

test("a candidate replaced on 1 January can't be hired", () => {
  const s = g()
  const stale = candidate(s, 'justice').id
  const nextYear = runDays(s, 365)
  expect(refusal(nextYear, hire(stale))?.reason).toBe('ui.advisor.gone')
})

test('firing empties the post, and the fired advisor is gone', () => {
  const first = candidate(g(), 'treasury', 0)
  const hired = ok(applyCommand(g(), testRules(), 'north', hire(first.id)))
  const fired = ok(applyCommand(hired, testRules(), 'north', fire('treasury')))
  expect(fired.countries.north!.advisors.treasury).toBeUndefined()
  const second = candidate(fired, 'treasury', 0)
  const rehired = ok(applyCommand(fired, testRules(), 'north', hire(second.id)))
  expect(rehired.countries.north!.advisors.treasury).toEqual(second)
  const everyone = [
    ...Object.values(rehired.countries.north!.advisors),
    ...Object.values(rehired.countries.north!.candidates).flat(),
  ].map((a) => a.id)
  expect(everyone).not.toContain(first.id)
  expect(refusal(fired, fire('treasury'))?.reason).toBe('ui.advisor.postEmpty')
  expect(refusal(fired, fire('exterior'))?.reason).toBe('ui.advisor.unknownType')
})

test('hiring and firing work while paused and cost nothing', () => {
  const s = g()
  const hired = ok(applyCommand(s, testRules(), 'north', hire(candidate(s, 'justice').id)))
  expect(hired.countries.north!.stock).toEqual(s.countries.north!.stock)
  expect(hired.day).toBe(s.day)
  const fired = ok(applyCommand(hired, testRules(), 'north', fire('justice')))
  expect(fired.countries.north!.stock).toEqual(s.countries.north!.stock)
})

// Events: north is the player; test_country is free (default) or pay (gold −1 month, then 50/50 calm or
// rising); test_province is help (food −30 days) or ignore (default).
const played = () => normal(newGame(testRules(), 1, 'north'))
const answer = (instance: string, option: string): Command => ({
  type: 'answerEvent',
  instance,
  option,
})
const run = (s: GameState, c: Command) => {
  const result = applyCommand(s, testRules(), 'north', c)
  if (!result.ok) throw new Error(`refused: ${result.refusal.reason}`)
  return result.state
}

test('answering an event applies its option and removes it', () => {
  const s = fireEvent(played(), testRules(), 'north', 'test_province', 'b')
  const instance = s.countries.north!.pending[0]!.instance
  const after = run(s, answer(instance, 'ignore'))
  expect(after.countries.north!.pending).toEqual([])
  expect(after.countries.north!.month.stabilityEvents).toBe(-fixed(5))
  expect(after.provinces.b!.population).toBe(97_000)
})

test('answering with a gamble queues its result for the player', () => {
  const s = fireEvent(played(), testRules(), 'north', 'test_country', null)
  const instance = s.countries.north!.pending[0]!.instance
  const after = run(s, answer(instance, 'pay'))
  const [result] = after.countries.north!.pending
  expect(result).toMatchObject({
    kind: 'result',
    instance: `${instance}:result`,
    event: 'test_country',
    option: 'pay',
  })
  expect(['calm', 'rising']).toContain(result!.kind === 'result' ? result!.outcome : null)
  expect(after.countries.north!.month.gold.events).toBe(-fixed(10))
})

test('a result is dismissed, not answered', () => {
  let s = fireEvent(played(), testRules(), 'north', 'test_country', null)
  s = run(s, answer(s.countries.north!.pending[0]!.instance, 'pay'))
  const instance = s.countries.north!.pending[0]!.instance
  expect(refusal(s, answer(instance, 'pay'))?.reason).toBe('ui.event.gone')
  expect(run(s, { type: 'dismissEvent', instance }).countries.north!.pending).toEqual([])
  const event = fireEvent(played(), testRules(), 'north', 'test_country', null)
  const waiting = event.countries.north!.pending[0]!.instance
  expect(refusal(event, { type: 'dismissEvent', instance: waiting })?.reason).toBe('ui.event.gone')
})

test("answering an event the player can't pay is refused and changes nothing", () => {
  const s = setStock(
    fireEvent(played(), testRules(), 'north', 'test_country', null),
    'north',
    'gold',
    fixed(5),
  )
  const result = applyCommand(
    s,
    testRules(),
    'north',
    answer(s.countries.north!.pending[0]!.instance, 'pay'),
  )
  expect(result).toEqual({ ok: false, refusal: { reason: 'ui.event.needGold', params: {} } })
})

test('answering an event whose advisor is gone changes nothing else', () => {
  const rules = withRules((r) => {
    r.events.events[0]!.options[0]!.effects = [{ kind: 'advisorLeaves' }] as never
  })
  let s = withAdvisor(normal(newGame(rules, 1, 'north')), 'north', 'justice', 2)
  s = fireEvent(s, rules, 'north', 'test_country', null)
  const instance = s.countries.north!.pending[0]!.instance
  expect(eventOf(s.countries.north!.pending[0]).targets.advisorType).toBe('justice')
  const fired = applyCommand(s, rules, 'north', { type: 'fireAdvisor', advisorType: 'justice' })
  if (!fired.ok) throw new Error('fire refused')
  const answered = applyCommand(fired.state, rules, 'north', answer(instance, 'free'))
  if (!answered.ok) throw new Error('answer refused')
  expect(answered.state.countries.north!.advisors).toEqual({})
  expect(answered.state.countries.north!.pending).toEqual([])
  expect({ ...answered.state.countries.north!, pending: [] }).toEqual({
    ...fired.state.countries.north!,
    pending: [],
  })
})

test('the advisor who asked to retire is the one who leaves, not one hired since into the post', () => {
  const rules = withRules((r) => {
    r.events.events[0]!.options[0]!.effects = [{ kind: 'advisorLeaves' }] as never
  })
  let s = withAdvisor(normal(newGame(rules, 1, 'north')), 'north', 'justice', 2)
  s = fireEvent(s, rules, 'north', 'test_country', null)
  const instance = s.countries.north!.pending[0]!.instance
  s = ok(applyCommand(s, rules, 'north', fire('justice')))
  const newcomer = candidate(s, 'justice')
  s = ok(applyCommand(s, rules, 'north', hire(newcomer.id)))
  const answered = ok(applyCommand(s, rules, 'north', answer(instance, 'free')))
  expect(answered.countries.north!.advisors.justice).toEqual(newcomer)
})

test('answering an unknown event or option is refused', () => {
  const s = fireEvent(played(), testRules(), 'north', 'test_country', null)
  const instance = s.countries.north!.pending[0]!.instance
  expect(refusal(s, answer('nope', 'free'))?.reason).toBe('ui.event.gone')
  expect(refusal(s, answer(instance, 'bribe'))?.reason).toBe('ui.event.unknownOption')
})

test('taking the royal festival pays 3 months of tax and starts its modifier', () => {
  const s = played()
  const after = run(s, { type: 'takeDecision', decision: 'royal_festival' })
  const north = after.countries.north!
  expect(north.stock.gold).toBe(s.countries.north!.stock.gold - fixed(30))
  expect(north.month.gold.events).toBe(-fixed(30))
  expect(north.modifiers).toEqual([
    {
      from: 'decision',
      source: 'royal_festival',
      kind: 'stabilityTarget',
      amount: fixed(10),
      province: null,
      until: s.day + monthsToDays(testRules(), 12),
    },
  ])
  expect(north.decisions.royal_festival).toBe(s.day + monthsToDays(testRules(), 60))
})

test('a decision on cooldown is refused with the months left', () => {
  const s = run(played(), { type: 'takeDecision', decision: 'royal_festival' })
  expect(refusal(s, { type: 'takeDecision', decision: 'royal_festival' })).toEqual({
    reason: 'ui.decision.cooldown',
    params: { months: '60' },
  })
  const later = runDays(s, 400)
  expect(refusal(later, { type: 'takeDecision', decision: 'royal_festival' })?.params).toEqual({
    months: '47',
  })
})

test("a decision the country can't pay is refused", () => {
  const s = setStock(played(), 'north', 'gold', fixed(29))
  expect(refusal(s, { type: 'takeDecision', decision: 'royal_festival' })?.reason).toBe(
    'ui.event.needGold',
  )
  expect(refusal(played(), { type: 'takeDecision', decision: 'grand_hunt' })?.reason).toBe(
    'ui.decision.unknown',
  )
})

test('a decision for other countries is refused', () => {
  const rules = withRules((r) => {
    r.decisions[0]!.who = ['south']
  })
  const result = applyCommand(normal(newGame(rules, 1)), rules, 'north', {
    type: 'takeDecision',
    decision: 'royal_festival',
  })
  expect(result).toEqual({ ok: false, refusal: { reason: 'ui.decision.notYours', params: {} } })
})

test('a notice is dismissed, not answered', () => {
  const s = crown(played(), testRules(), 'north', 'died')
  const instance = s.countries.north!.pending[0]!.instance
  expect(instance).toBe(`notice-${s.day}-0`)
  expect(refusal(s, answer(instance, 'ok'))?.reason).toBe('ui.event.gone')
  expect(run(s, { type: 'dismissEvent', instance }).countries.north!.pending).toEqual([])
})

// North's children: carl 15 (north-2), dora 12 (north-3), emil 8 (north-4).
const nameHeir = (person: string): Command => ({ type: 'nameHeir', person })
const withLaw = (s: GameState) => withResearchBonuses(s, 'north', {}, ['heir.daughter'])

test('naming the eldest son is free and locks him in', () => {
  const north = run(played(), nameHeir('north-2')).countries.north!
  expect(north.month.stabilityEvents).toBe(0)
  expect(north.dynasty!.chosenHeir).toBe('north-2')
})

test('passing over the eldest son costs 10 stability', () => {
  const north = run(played(), nameHeir('north-4')).countries.north!
  expect(north.month.stabilityEvents).toBe(fixed(-10))
  expect(north.dynasty!.chosenHeir).toBe('north-4')
  expect(heirOf(north.dynasty!)?.person.given).toBe('emil')
})

test('naming a daughter while a son lives costs 15 and needs the succession law', () => {
  expect(refusal(played(), nameHeir('north-3'))).toEqual({
    reason: 'ui.family.needLaw',
    params: {},
  })
  const north = run(withLaw(played()), nameHeir('north-3')).countries.north!
  expect(north.month.stabilityEvents).toBe(fixed(-15))
  expect(north.dynasty!.chosenHeir).toBe('north-3')
  // With no sons, a daughter is the heir already, and naming her is free.
  const daughters = editDynasty(played(), 'north', (d) => ({
    ...d,
    children: d.children.filter((c) => c.sex === 'female'),
  }))
  expect(run(daughters, nameHeir('north-3')).countries.north!.month.stabilityEvents).toBe(0)
})

test('a chosen heir locks the choice', () => {
  const s = run(played(), nameHeir('north-2'))
  expect(refusal(s, nameHeir('north-4'))).toEqual({
    reason: 'ui.family.locked',
    params: { name: 'north-2' },
  })
  expect(refusal(s, nameHeir('north-2'))?.reason).toBe('ui.family.locked')
})

test('when the chosen heir dies the lock lifts', () => {
  const s = run(played(), nameHeir('north-4'))
  const gone = leaveFamily(s, testRules(), 'north', 'north-4', 'died', true)
  const dynasty = gone.countries.north!.dynasty!
  expect(dynasty.chosenHeir).toBeNull()
  expect(heirOf(dynasty)?.person.given).toBe('carl')
  expect(refusal(gone, nameHeir('north-2'))).toBeNull()
})

test('plot and nameHeir refusals say why and change nothing', () => {
  const s = played()
  const cases: [GameState, string, Command, string][] = [
    [s, 'north', { type: 'plot', plot: 'nope', person: 'north-4' }, 'ui.family.unknownPlot'],
    [s, 'north', { type: 'plot', plot: 'accident', person: 'north-77' }, 'ui.family.notFound'],
    [s, 'north', nameHeir('north-77'), 'ui.family.notFound'],
    [s, 'north', nameHeir('north-0'), 'ui.family.notFound'],
    [
      setStock(s, 'north', 'gold', 0),
      'north',
      { type: 'plot', plot: 'accident', person: 'north-4' },
      'ui.event.needGold',
    ],
    [s, 'south', nameHeir('north-2'), 'ui.family.noDynasty'],
    [s, 'south', { type: 'plot', plot: 'accident', person: 'north-4' }, 'ui.family.noDynasty'],
  ]
  for (const [state, country, command, reason] of cases) {
    const result = applyCommand(state, testRules(), country, command)
    expect(result, reason).toEqual({ ok: false, refusal: { reason, params: {} } })
  }
})

test('a plot by command runs on its person', () => {
  const north = run(played(), { type: 'plot', plot: 'monastery', person: 'north-4' }).countries
    .north!
  expect(north.dynasty!.children.map((c) => c.given)).toEqual(['carl', 'dora'])
})

test('an option whose conditions fail is refused with its reason', () => {
  const rules = withRules((r) => {
    const event = r.events.events[0]!
    ;(event as { options: unknown }).options = event.options.map((o) =>
      o.id === 'free'
        ? {
            ...o,
            conditions: [{ kind: 'stabilityAtLeast', points: fixed(90) }],
            blocked: 'ui.event.councilCantRefuse',
          }
        : o,
    )
  })
  const s = fireEvent(normal(newGame(rules, 1, 'north')), rules, 'north', 'test_country', null)
  const instance = s.countries.north!.pending[0]!.instance
  expect(commandRefusal(s, rules, 'north', answer(instance, 'free'))?.reason).toBe(
    'ui.event.councilCantRefuse',
  )
  expect(commandRefusal(s, rules, 'north', answer(instance, 'pay'))).toBeNull()
})
