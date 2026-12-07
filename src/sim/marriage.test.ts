import { expect, test } from 'vitest'
import { daysInYear } from './calendar'
import { applyCommand } from './commands'
import type { Person } from './dynasty'
import { dynastyDay } from './dynasty-day'
import { applyEffects, monthOfTax } from './event-effects'
import { fireEvent } from './event-firing'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { optionProblem } from './plots'
import { crown, leaveFamily } from './succession'
import { editDynasty, eventOf, normal, withRules } from './test-rules'

// North's queen anna (north-0) is married to bert (north-1); their children are carl 15 (north-2), dora 12
// (north-3) and emil 8 (north-4). No one dies or is born in these rules unless a test says so.
const rules = withRules((r) => {
  r.dynasty.death = [{ from: 0, chance: 0 }]
  r.dynasty.childDeath = 0
  r.dynasty.birth.chance = 0
})
const YEAR = daysInYear(rules.calendar)
const game = (player: string | null = 'north') => normal(newGame(rules, 1, player))
const dynastyOf = (s: GameState) => s.countries.north!.dynasty!
const widowed = (player: string | null = 'north') =>
  leaveFamily(game(player), rules, 'north', 'north-1', 'died', false)
const offer = (s: GameState) => fireEvent(s, rules, 'north', 'marriage_offer', null, 'north-0')
const waitingOffer = (s: GameState) => {
  const pending = s.countries.north!.pending
  return eventOf(pending.find((p) => p.kind === 'event' && p.event === 'marriage_offer'))
}
const option = (id: string) =>
  rules.events.events.find((e) => e.id === 'marriage_offer')!.options.find((o) => o.id === id)!

function aged(state: GameState, id: string, given: string, age: number): Person {
  return { id, given, sex: 'male', born: state.day - age * YEAR - 100, trait: 'reserved' }
}

test('a widowed ruler gets the marriage offer 6 months later', () => {
  const g = game()
  expect(dynastyOf(g).marriageDay).toBeNull()
  expect(dynastyOf(widowed()).marriageDay).toBe(g.day + monthsToDays(rules, 6))
})

test('a single ruler crowned at 16 or over gets it at once; a younger one on the 16th birthday', () => {
  const g = game()
  const young = dynastyOf(crown(g, rules, 'north', 'died'))
  expect(young.ruler.given).toBe('carl')
  expect(young.marriageDay).toBe(young.ruler.born + 16 * YEAR)
  const grown = editDynasty(g, 'north', (d) => ({
    ...d,
    children: [aged(g, 'north-9', 'finn', 17)],
  }))
  expect(dynastyOf(crown(grown, rules, 'north', 'died')).marriageDay).toBe(g.day)
})

test('the offer names two matches of the opposite sex aged 16-30', () => {
  const s = offer(widowed())
  const { targets } = waitingOffer(s)
  expect(targets.person).toBe('north-0')
  expect(targets.matches.map((m) => m.id)).toEqual(['north-5', 'north-6'])
  for (const m of targets.matches) {
    expect(m.sex).toBe('male')
    const age = Math.floor((s.day - m.born) / YEAR)
    expect(age).toBeGreaterThanOrEqual(16)
    expect(age).toBeLessThanOrEqual(30)
    expect(rules.dynasty.cultures.test!.male).toContain(m.given)
  }
  expect(dynastyOf(s).nextId).toBe(7)
})

test('the wealthy match weds and pays 2 months of tax; the loved match weds and gives 5 stability', () => {
  const s = offer(widowed())
  const waiting = waitingOffer(s)
  const answer = (id: string) => {
    const result = applyCommand(s, rules, 'north', {
      type: 'answerEvent',
      instance: waiting.instance,
      option: id,
    })
    if (!result.ok) throw new Error(result.refusal.reason)
    return result.state
  }
  const wealthy = answer('wealthy')
  expect(dynastyOf(wealthy).spouse).toEqual(waiting.targets.matches[0])
  expect(dynastyOf(wealthy).marriageDay).toBeNull()
  expect(wealthy.countries.north!.month.gold.events).toBe(2 * monthOfTax(s, rules, 'north'))
  const loved = answer('loved')
  expect(dynastyOf(loved).spouse).toEqual(waiting.targets.matches[1])
  expect(loved.countries.north!.month.stabilityEvents).toBe(fixed(5))
})

test('declining brings the offer back a year later', () => {
  const due = widowed()
  const day = dynastyOf(due).marriageDay!
  const offered = dynastyDay({ ...due, day }, rules)
  const waiting = waitingOffer(offered)
  expect(waiting.targets.person).toBe('north-0')
  expect(dynastyOf(offered).marriageDay).toBe(day + monthsToDays(rules, 12))
  const result = applyCommand(offered, rules, 'north', {
    type: 'answerEvent',
    instance: waiting.instance,
    option: 'not_yet',
  })
  if (!result.ok) throw new Error(result.refusal.reason)
  const declined = result.state
  expect(dynastyOf(declined).spouse).toBeNull()
  expect(declined.countries.north!.pending).toEqual([])
  // Nothing the day before; the offer again a year on.
  const back = dynastyOf(declined).marriageDay!
  expect(dynastyDay({ ...declined, day: back - 1 }, rules).countries.north!.pending).toEqual([])
  expect(waitingOffer(dynastyDay({ ...declined, day: back }, rules)).targets.person).toBe('north-0')
})

test('another country takes the wealthy match at once', () => {
  const s = widowed(null)
  const after = offer(s)
  const d = dynastyOf(after)
  expect(d.spouse).toMatchObject({ id: 'north-5', sex: 'male' })
  expect(d.marriageDay).toBeNull()
  expect(after.countries.north!.month.gold.events).toBe(2 * monthOfTax(s, rules, 'north'))
  expect(after.countries.north!.pending).toEqual([])
})

test('a match made to a ruler who has since died weds no one', () => {
  const s = crown(offer(widowed()), rules, 'north', 'died')
  const waiting = waitingOffer(s)
  expect(dynastyOf(s).ruler.given).toBe('carl')
  const wed = applyEffects(s, rules, 'north', waiting.targets, option('wealthy').effects, {
    from: 'event',
    id: 'marriage_offer',
  }).state
  expect(dynastyOf(wed).spouse).toBeNull()
  // The matches are greyed; declining still works.
  expect(optionProblem(s, rules, 'north', waiting.targets, option('wealthy').effects)).toEqual({
    reason: 'ui.family.notFound',
    params: {},
  })
  expect(optionProblem(s, rules, 'north', waiting.targets, option('not_yet').effects)).toBeNull()
})

function withOrderAndWidower(): GameRules {
  return withRules((r) => {
    r.dynasty.death = [{ from: 0, chance: 0 }]
    r.dynasty.childDeath = 0
    r.dynasty.birth.chance = 0
    r.dynasty.realms.south = { government: 'order', culture: 'test' }
    r.start.dynasties.south = {
      house: null,
      successionLaw: false,
      ruler: { given: 'gus', sex: 'male', age: 50, regnal: 1, trait: 'reserved' },
      spouse: null,
      children: [],
    }
    r.start.dynasties.north!.spouse = null
  })
}

test('an order and a starting widower: no offer for the order, the widower in 6 months', () => {
  const r = withOrderAndWidower()
  const g = newGame(r, 1, 'north')
  expect(g.countries.north!.dynasty!.marriageDay).toBe(g.day + monthsToDays(r, 6))
  expect(g.countries.south!.dynasty!.marriageDay).toBeNull()
  const elected = crown(g, r, 'south', 'died')
  expect(elected.countries.south!.dynasty!.marriageDay).toBeNull()
  // A year on, the order has had no offer; the widower has.
  let s = g
  for (let i = 0; i < YEAR; i++) s = dynastyDay({ ...s, day: s.day + 1 }, r)
  expect(s.countries.south!.dynasty!.spouse).toBeNull()
  expect(waitingOffer(s).targets.person).toBe('north-0')
})
