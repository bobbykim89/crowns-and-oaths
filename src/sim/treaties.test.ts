import { expect, test } from 'vitest'
import { daysInYear } from './calendar'
import { applyCommand, type Command } from './commands'
import { baselineOf, hasTreaty, relationOf, withRelationChange } from './diplomacy'
import { diplomacyDay } from './diplomacy-day'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { crown } from './succession'
import { monthsToDays } from './modifiers'
import { acceptance, signTreaty } from './treaties'
import {
  withWar,
  withRelation,
  onNextFirst,
  testRules,
  treaty,
  withEast,
  withPower,
  withRulerTrait,
  withRules,
  withTreaty,
} from './test-rules'

// North (the player, queen anna, made Pious) and south (no ruler) are neutral at 50. In withEast, east is an
// empire ruled by Emperor Gus: hostile to north (20), friendly to south (70).
const rules = testRules()
const east = withEast()
const YEAR = daysInYear(rules.calendar)
const game = (r: GameRules = rules) => withRulerTrait(newGame(r, 1, 'north'), 'north', 'pious')

function act(state: GameState, command: Command, r: GameRules = rules, who = 'north'): GameState {
  const result = applyCommand(state, r, who, command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

function refusal(state: GameState, command: Command, r: GameRules = rules) {
  const result = applyCommand(state, r, 'north', command)
  if (result.ok) throw new Error('expected a refusal')
  return result.refusal
}

const propose = (
  target: string,
  kind: Extract<Command, { type: 'propose' }>['treaty'],
): Command => ({
  type: 'propose',
  target,
  treaty: kind,
})

test('the acceptance total adds up its factors', () => {
  const g = game(east)
  // South proposes an alliance to the empire: 70 − 80, friendly +10, an empire −50.
  expect(acceptance(g, east, 'south', 'east', 'alliance')).toEqual({
    factors: [
      { factor: 'relationship', value: -10 },
      { factor: 'attitude', value: 10 },
      { factor: 'empireAlliance', value: -50 },
    ],
    total: -50,
    accepts: false,
  })
  const embassies = withTreaty(
    withTreaty(g, treaty('embassy', 'south', 'east', g.day)),
    treaty('embassy', 'east', 'south', g.day),
  )
  const allied = withTreaty(embassies, treaty('alliance', 'north', 'east', g.day))
  expect(acceptance(allied, east, 'south', 'east', 'alliance').factors).toEqual([
    { factor: 'relationship', value: -10 },
    { factor: 'attitude', value: 10 },
    { factor: 'proposerEmbassy', value: 5 },
    { factor: 'targetEmbassy', value: 5 },
    { factor: 'empireAlliance', value: -50 },
    { factor: 'alliances', value: -10 },
  ])
  // A defensive pact with the empire is no alliance: no empire factor.
  expect(acceptance(g, east, 'south', 'east', 'defensivePact')).toMatchObject({
    total: 20,
    accepts: true,
  })
  // An embargo by the proposer, and Federation membership.
  const r = withRules((x) => {
    x.start.relations.federation = ['north', 'south']
  })
  expect(acceptance(game(r), r, 'north', 'south', 'alliance').factors).toEqual([
    { factor: 'relationship', value: -30 },
    { factor: 'proposerEmbassy', value: 5 },
    { factor: 'targetEmbassy', value: 5 },
    { factor: 'federation', value: 20 },
  ])
  const embargoed = withTreaty(game(), treaty('embargo', 'north', 'south', g.day))
  expect(acceptance(embargoed, rules, 'north', 'south', 'embassy').factors).toContainEqual({
    factor: 'embargoed',
    value: -100,
  })
})

test('acceptance counts whole points', () => {
  const g = withRelationChange(game(), 'north', 'south', fixed(29.75))
  expect(acceptance(g, rules, 'north', 'south', 'alliance').factors[0]).toEqual({
    factor: 'relationship',
    value: -1,
  })
})

test('an accepted proposal pays its cost, 25% less with an embassy', () => {
  const g = game()
  const embassy = act(g, propose('south', 'embassy'))
  expect(embassy.countries.north!.diplomaticPower).toBe(fixed(20))
  expect(hasTreaty(embassy, rules, 'embassy', 'north', 'south')).toBe(true)
  expect(hasTreaty(embassy, rules, 'embassy', 'south', 'north')).toBe(false)
  const pact = act(embassy, propose('south', 'nonAggression'))
  expect(pact.countries.north!.diplomaticPower).toBe(fixed(5))
  expect(pact.diplomacy.treaties.at(-1)).toEqual({
    kind: 'nonAggression',
    from: 'north',
    to: 'south',
    since: g.day,
    until: g.day + 4 * YEAR,
    rulers: null,
  })
  expect(hasTreaty(pact, rules, 'nonAggression', 'south', 'north')).toBe(true)
})

test('a royal marriage is signed with both rulers and raises the baseline while it lasts', () => {
  const g = withTreaty(
    withRelationChange(game(east), 'north', 'east', fixed(60)),
    treaty('embassy', 'north', 'east', game(east).day),
  )
  // 80 − 60, hostile −20, embassy +5.
  expect(acceptance(g, east, 'north', 'east', 'royalMarriage').total).toBe(5)
  const wed = act(g, propose('east', 'royalMarriage'), east)
  const marriage = wed.diplomacy.treaties.find((t) => t.kind === 'royalMarriage')!
  expect(marriage.rulers).toEqual([
    g.countries.north!.dynasty!.ruler.id,
    g.countries.east!.dynasty!.ruler.id,
  ])
  expect(wed.countries.north!.diplomaticPower).toBe(fixed(35))
  expect(baselineOf(wed, east, 'north', 'east')).toBe(fixed(35))
  expect(baselineOf(wed, east, 'east', 'north')).toBe(fixed(35))
})

test('every odd proposal is refused with its reason', () => {
  const g = game()
  const r = (reason: string, params: Record<string, string> = {}) => ({ reason, params })
  expect(refusal(g, propose('north', 'embassy'))).toEqual(r('ui.diplomacy.self'))
  expect(refusal(g, propose('nowhere', 'embassy'))).toEqual(r('ui.diplomacy.unknownCountry'))
  const embassy = act(g, propose('south', 'embassy'))
  expect(refusal(embassy, propose('south', 'embassy'))).toEqual(r('ui.diplomacy.already'))
  expect(refusal(g, propose('south', 'nonAggression'))).toEqual(r('ui.diplomacy.noEmbassy'))
  // South has no ruler; an order's Grand Master doesn't marry.
  expect(refusal(embassy, propose('south', 'royalMarriage'))).toEqual(r('ui.diplomacy.noDynasty'))
  const order = withEast((x) => {
    x.dynasty.realms.east = { government: 'order', culture: 'test' }
  })
  const toOrder = withTreaty(game(order), treaty('embassy', 'north', 'east', g.day))
  expect(refusal(toOrder, propose('east', 'royalMarriage'), order)).toEqual(
    r('ui.diplomacy.noDynasty'),
  )
  const federation = withRules((x) => {
    x.start.relations.federation = ['north', 'south']
  })
  expect(refusal(game(federation), propose('south', 'defensivePact'), federation)).toEqual(
    r('ui.diplomacy.federation'),
  )
  expect(
    refusal(
      game(federation),
      { type: 'breakTreaty', target: 'south', treaty: 'customsUnion' },
      federation,
    ),
  ).toEqual(r('ui.diplomacy.federation'))
  expect(refusal(g, { type: 'breakTreaty', target: 'south', treaty: 'alliance' })).toEqual(
    r('ui.diplomacy.noTreaty'),
  )
  expect(refusal(withPower(g, 'north', 10), propose('south', 'embassy'))).toEqual(
    r('ui.diplomacy.notEnoughPower'),
  )
  // 50 − 80 with an embassy: −25. Won't accept is the lasting reason, before power.
  expect(refusal(withPower(embassy, 'north', 0), propose('south', 'alliance'))).toEqual(
    r('ui.diplomacy.wontAccept', { total: '-25' }),
  )
})

test("a country with its own breaking cost (Mercia's) costs its partner 15, everyone else 5", () => {
  const cheap: GameRules = {
    ...east,
    diplomacy: {
      ...east.diplomacy,
      breaking: { ...east.diplomacy.breaking, byCountry: { north: { partner: fixed(-15) } } },
    },
  }
  const g = withTreaty(game(cheap), treaty('alliance', 'south', 'north', game(cheap).day))
  const broken = act(g, { type: 'breakTreaty', target: 'south', treaty: 'alliance' }, cheap)
  expect(relationOf(broken, 'north', 'south')).toBe(relationOf(g, 'north', 'south') - fixed(15))
  expect(relationOf(broken, 'north', 'east')).toBe(relationOf(g, 'north', 'east') - fixed(5))
  // South breaking it pays the usual 30.
  const theirs = act(
    g,
    { type: 'breakTreaty', target: 'north', treaty: 'alliance' },
    cheap,
    'south',
  )
  expect(relationOf(theirs, 'north', 'south')).toBe(relationOf(g, 'north', 'south') - fixed(30))
})

test('breaking a treaty costs 30 with the partner and 5 with everyone, clamped at 0', () => {
  const g = withRelationChange(
    withTreaty(game(east), treaty('alliance', 'south', 'north', game(east).day)),
    'north',
    'south',
    fixed(-40),
  )
  const broken = act(g, { type: 'breakTreaty', target: 'south', treaty: 'alliance' }, east)
  expect(hasTreaty(broken, east, 'alliance', 'north', 'south')).toBe(false)
  expect(relationOf(broken, 'north', 'south')).toBe(0)
  expect(relationOf(broken, 'north', 'east')).toBe(fixed(15))
  expect(relationOf(broken, 'south', 'east')).toBe(fixed(70))
  // Closing an embassy is free and changes no relationship.
  const withEmbassy = withTreaty(game(east), treaty('embassy', 'north', 'east', g.day))
  const closed = act(withEmbassy, { type: 'breakTreaty', target: 'east', treaty: 'embassy' }, east)
  expect(closed.diplomacy.treaties).toEqual([])
  expect(closed.diplomacy.relations).toEqual(withEmbassy.diplomacy.relations)
})

test('a non-aggression pact ends after 4 years, with a notice', () => {
  const pact = act(act(game(), propose('south', 'embassy')), propose('south', 'nonAggression'))
  const until = pact.diplomacy.treaties.at(-1)!.until!
  const before = diplomacyDay({ ...pact, day: until - 1 }, rules)
  expect(hasTreaty(before, rules, 'nonAggression', 'north', 'south')).toBe(true)
  const ended = diplomacyDay({ ...pact, day: until }, rules)
  expect(hasTreaty(ended, rules, 'nonAggression', 'north', 'south')).toBe(false)
  expect(ended.countries.north!.pending).toEqual([
    expect.objectContaining({
      kind: 'notice',
      notice: 'treatyEnded',
      treaty: 'nonAggression',
      with: 'south',
    }),
  ])
  // It can be renewed.
  expect(
    applyCommand(withPower(ended, 'north', 50), rules, 'north', propose('south', 'nonAggression'))
      .ok,
  ).toBe(true)
})

test('a customs union breaks below 50 on the 1st, with a notice', () => {
  const g = withTreaty(game(), treaty('customsUnion', 'north', 'south', game().day))
  const holds = diplomacyDay(onNextFirst(g), rules)
  expect(hasTreaty(holds, rules, 'customsUnion', 'north', 'south')).toBe(true)
  const low = withRelationChange(g, 'north', 'south', fixed(-0.01))
  // Not before the 1st.
  expect(
    hasTreaty(
      diplomacyDay({ ...low, day: g.day + 3 }, rules),
      rules,
      'customsUnion',
      'north',
      'south',
    ),
  ).toBe(true)
  const broken = diplomacyDay(onNextFirst(low), rules)
  expect(hasTreaty(broken, rules, 'customsUnion', 'north', 'south')).toBe(false)
  expect(broken.countries.north!.pending).toEqual([
    expect.objectContaining({ notice: 'treatyEnded', treaty: 'customsUnion', with: 'south' }),
  ])
})

test('a royal marriage ends when either crown passes', () => {
  const g = game(east)
  const north = g.countries.north!.dynasty!.ruler.id
  const emperor = g.countries.east!.dynasty!.ruler.id
  const wed = withTreaty(g, {
    ...treaty('royalMarriage', 'north', 'east', g.day),
    rulers: [north, emperor],
  })
  const still = diplomacyDay({ ...wed, day: g.day + 1 }, east)
  expect(hasTreaty(still, east, 'royalMarriage', 'north', 'east')).toBe(true)
  for (const who of ['north', 'east']) {
    const crowned = crown(wed, east, who, 'died')
    const ended = diplomacyDay({ ...crowned, day: g.day + 1 }, east)
    expect(hasTreaty(ended, east, 'royalMarriage', 'north', 'east')).toBe(false)
    expect(baselineOf(ended, east, 'north', 'east')).toBe(fixed(20))
    expect(ended.countries.north!.pending.at(-1)).toMatchObject({
      notice: 'treatyEnded',
      treaty: 'royalMarriage',
      with: 'east',
    })
  }
})

test('an embargo needs a relationship below 30 and can be lifted for free', () => {
  const g = game()
  const on: Command = { type: 'embargo', target: 'south', on: true }
  const off: Command = { type: 'embargo', target: 'south', on: false }
  expect(refusal(g, on)).toEqual({
    reason: 'ui.diplomacy.embargoNeedsLow',
    params: { below: '30' },
  })
  const low = withRelationChange(g, 'north', 'south', fixed(-25))
  const embargoed = act(low, on)
  expect(hasTreaty(embargoed, rules, 'embargo', 'north', 'south')).toBe(true)
  expect(hasTreaty(embargoed, rules, 'embargo', 'south', 'north')).toBe(false)
  expect(embargoed.countries.north!.diplomaticPower).toBe(fixed(40))
  expect(refusal(embargoed, on).reason).toBe('ui.diplomacy.already')
  const lifted = act(embargoed, off)
  expect(lifted.diplomacy.treaties).toEqual([])
  expect(lifted.countries.north!.diplomaticPower).toBe(fixed(40))
  expect(refusal(lifted, off).reason).toBe('ui.diplomacy.noTreaty')
})

test('a customs union is refused below the 50 it would break at, however well they like us', () => {
  const friendly = withRules((x) => {
    x.start.relations.attitude['north|south'] = 'friendly'
  })
  const g = withTreaty(game(friendly), treaty('embassy', 'north', 'south', game(friendly).day))
  // 45 − 60, friendly +10, embassy +5: the factors alone would accept.
  const low = withRelationChange(g, 'north', 'south', fixed(-5))
  expect(acceptance(low, friendly, 'north', 'south', 'customsUnion').total).toBe(0)
  expect(refusal(low, propose('south', 'customsUnion'), friendly)).toEqual({
    reason: 'ui.diplomacy.unionNeedsHigh',
    params: { value: '50' },
  })
  expect(applyCommand(g, friendly, 'north', propose('south', 'customsUnion')).ok).toBe(true)
})

test('a royal marriage ends the moment a crown passes, before the next day', () => {
  const g = game(east)
  const wed = withTreaty(g, {
    ...treaty('royalMarriage', 'north', 'east', g.day),
    rulers: [g.countries.north!.dynasty!.ruler.id, g.countries.east!.dynasty!.ruler.id],
  })
  const crowned = crown(wed, east, 'east', 'died')
  expect(hasTreaty(crowned, east, 'royalMarriage', 'north', 'east')).toBe(false)
  expect(crowned.countries.north!.pending.at(-1)).toMatchObject({
    notice: 'treatyEnded',
    treaty: 'royalMarriage',
    with: 'east',
  })
  // The day after, no second notice.
  const next = diplomacyDay({ ...crowned, day: g.day + 1 }, east)
  expect(next.countries.north!.pending).toEqual(crowned.countries.north!.pending)
})

test('proposals and relationship actions across the sides are refused "At war"', () => {
  const s = withWar(withPower(newGame(rules, 1, 'north'), 'north', 100), ['north'], ['south'])
  const reason = (command: Command) => {
    const result = applyCommand(s, rules, 'north', command)
    return result.ok ? null : result.refusal.reason
  }
  expect(reason({ type: 'propose', target: 'south', treaty: 'embassy' })).toBe('ui.diplomacy.atWar')
  expect(reason({ type: 'propose', target: 'south', treaty: 'nonAggression' })).toBe(
    'ui.diplomacy.atWar',
  )
  expect(reason({ type: 'relationAction', target: 'south', action: 'improve' })).toBe(
    'ui.diplomacy.atWar',
  )
  // An embargo may still be set.
  const low = withRelation(s, 'north', 'south', 0)
  expect(applyCommand(low, rules, 'north', { type: 'embargo', target: 'south', on: true }).ok).toBe(
    true,
  )
})

/** South, with an embassy to north (the player), a relationship of 100 and full power, ready to propose. */
function proposer(r: GameRules = rules): GameState {
  let s = withTreaty(game(r), treaty('embassy', 'south', 'north', 0))
  s = withRelation(s, 'south', 'north', 100)
  return withPower(s, 'south', 100)
}

const pendingAsks = (s: GameState) =>
  s.countries.north!.pending.flatMap((p) => (p.kind === 'ask' ? [p] : []))

function answer(s: GameState, accept: boolean): GameState {
  const ask = pendingAsks(s)[0]!
  return act(s, { type: 'answerAsk', instance: ask.instance, accept })
}

test('an AI proposing to the player asks, and pays nothing until the player signs', () => {
  const s = proposer()
  const asked = act(s, propose('north', 'nonAggression'), rules, 'south')
  expect(hasTreaty(asked, rules, 'nonAggression', 'south', 'north')).toBe(false)
  expect(pendingAsks(asked).map((p) => p.ask)).toEqual([
    { kind: 'treaty', from: 'south', treaty: 'nonAggression' },
  ])
  expect(asked.countries.south!.diplomaticPower).toBe(s.countries.south!.diplomaticPower)
})

test('a second proposal of the same kind within 12 months is refused, even unanswered; another kind is not', () => {
  const asked = act(proposer(), propose('north', 'nonAggression'), rules, 'south')
  const again = applyCommand(asked, rules, 'south', propose('north', 'nonAggression'))
  expect(again.ok ? null : again.refusal).toEqual({
    reason: 'ui.diplomacy.askedRecently',
    params: {},
  })
  const later = { ...asked, day: asked.day + monthsToDays(rules, 12) }
  expect(applyCommand(later, rules, 'south', propose('north', 'nonAggression')).ok).toBe(true)
  const other = applyCommand(asked, rules, 'south', propose('north', 'customsUnion'))
  expect(other.ok ? null : other.refusal.reason).not.toBe('ui.diplomacy.askedRecently')
})

test('signing the asked treaty signs it and the proposer pays; declining costs nothing', () => {
  const s = proposer()
  const asked = act(s, propose('north', 'nonAggression'), rules, 'south')
  const signed = answer(asked, true)
  expect(hasTreaty(signed, rules, 'nonAggression', 'south', 'north')).toBe(true)
  const paid = signTreaty(s, rules, 'south', 'north', 'nonAggression')
  expect(signed.countries.south!.diplomaticPower).toBe(paid.countries.south!.diplomaticPower)
  expect(pendingAsks(signed)).toEqual([])
  const declined = answer(asked, false)
  expect(hasTreaty(declined, rules, 'nonAggression', 'south', 'north')).toBe(false)
  expect(pendingAsks(declined)).toEqual([])
  expect(declined.diplomacy.relations).toEqual(asked.diplomacy.relations)
  expect(declined.countries.north!.diplomaticPower).toBe(asked.countries.north!.diplomaticPower)
  expect(declined.countries.north!.stability).toBe(asked.countries.north!.stability)
})

test("a stale proposal can't be signed: accept is refused with the reason, and declining still clears it", () => {
  const asked = act(proposer(), propose('north', 'nonAggression'), rules, 'south')
  const instance = pendingAsks(asked)[0]!.instance
  const accept = { type: 'answerAsk', instance, accept: true } as const
  const poor = withPower(asked, 'south', 0)
  const refused = applyCommand(poor, rules, 'north', accept)
  expect(refused.ok ? null : refused.refusal.reason).toBe('ui.diplomacy.notEnoughPower')
  expect(pendingAsks(answer(poor, false))).toEqual([])
  const war = withWar(asked, ['south'], ['north'])
  const atWar = applyCommand(war, rules, 'north', accept)
  expect(atWar.ok ? null : atWar.refusal.reason).toBe('ui.diplomacy.atWar')
  expect(pendingAsks(answer(war, false))).toEqual([])
})
