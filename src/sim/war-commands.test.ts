import { expect, test } from 'vitest'
import { applyCommand, type Command } from './commands'
import { fixed } from './fixed'
import { newGame, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { relationOf, hasTreaty } from './diplomacy'
import { merchantsOf, EMPTY_MONTH, type Route } from './trade'
import {
  setStock,
  testRules,
  treaty,
  withClaim,
  withEast,
  withPower,
  withProvince,
  withRelation,
  withRules,
  withTreaty,
  withWar,
  withWorkingBuildings,
} from './test-rules'

const rules = testRules()
const justify: Command = { type: 'justifyClaim', target: 'south' }
/** North at 20 points with south, and gold to spare. */
const ready = () =>
  setStock(
    withRelation(newGame(rules, 1, 'north'), 'north', 'south', 20),
    'north',
    'gold',
    fixed(500),
  )

function refusal(state: GameState, command: Command) {
  const result = applyCommand(state, rules, 'north', command)
  if (result.ok) throw new Error('expected a refusal')
  return result.refusal
}

test('justifying a claim is refused at 30 or more, while another runs, when claimed, or without the gold', () => {
  const s = ready()
  expect(refusal(s, { type: 'justifyClaim', target: 'north' }).reason).toBe('ui.diplomacy.self')
  expect(refusal(s, { type: 'justifyClaim', target: 'nowhere' }).reason).toBe(
    'ui.diplomacy.unknownCountry',
  )
  const war = {
    ...s,
    war: {
      ...s.war,
      wars: [
        {
          id: 'war-1',
          attacker: 'north',
          defender: 'south',
          sides: { attackers: ['north'], defenders: ['south'] },
          since: s.day,
          claimed: false,
          battles: 0,
          calm: { points: 0, since: s.day },
          captives: [],
          offerAfter: {},
        },
      ],
    },
  }
  expect(refusal(war, justify).reason).toBe('ui.war.refusal.atWarWith')
  expect(refusal(withClaim(s, 'north', 'south', s.day + 10), justify).reason).toBe(
    'ui.war.refusal.claimed',
  )
  const running = {
    ...s,
    war: { ...s.war, justifying: [{ country: 'north', on: 'south', daysLeft: 3 }] },
  }
  expect(refusal(running, justify).reason).toBe('ui.war.refusal.justifying')
  expect(refusal(withRelation(s, 'north', 'south', 30), justify)).toEqual({
    reason: 'ui.war.refusal.relationship',
    params: { below: '30' },
  })
  expect(refusal(setStock(s, 'north', 'gold', fixed(60) - 1), justify).reason).toBe(
    'ui.war.refusal.gold',
  )
  expect(applyCommand(withRelation(s, 'north', 'south', 29), rules, 'north', justify).ok).toBe(true)
  // Offering peace with no war on is refused.
  expect(refusal(s, { type: 'offerPeace', war: 'war-1', provinces: [], terms: [] }).reason).toBe(
    'ui.war.refusal.noWar',
  )
})

test("a claim's gold is on the claims line", () => {
  const s = ready()
  const result = applyCommand(s, rules, 'north', justify)
  if (!result.ok) throw new Error(result.refusal.reason)
  const north = result.state.countries.north!
  expect(north.stock.gold).toBe(fixed(440))
  expect(north.month.gold.claims).toBe(-fixed(60))
  expect(result.state.war.justifying).toEqual([
    { country: 'north', on: 'south', daysLeft: monthsToDays(rules, 7) },
  ])
})

const declare: Command = { type: 'declareWar', target: 'south' }
/** North at 20 with south and 100 power. */
const armed = (r = rules) =>
  withPower(withRelation(newGame(r, 1, 'north'), 'north', 'south', 20), 'north', 100)

function refusalIn(state: GameState, r: typeof rules, command: Command) {
  const result = applyCommand(state, r, 'north', command)
  if (result.ok) throw new Error('expected a refusal')
  return result.refusal
}

test('declaring war is refused at war, on a fellow Federation member, past a treaty, at 30 or more, without the power, or on a landless country', () => {
  const s = armed()
  expect(refusal(s, { type: 'declareWar', target: 'north' }).reason).toBe('ui.diplomacy.self')
  expect(refusal(withWar(s, ['north'], ['south']), declare).reason).toBe('ui.war.refusal.atWarWith')
  const east = withEast()
  expect(
    refusalIn(withRelation(armed(east), 'north', 'east', 0), east, {
      type: 'declareWar',
      target: 'east',
    }).reason,
  ).toBe('ui.war.refusal.noLand')
  const federated = withRules((r) => {
    r.start.relations.federation = ['north', 'south']
  })
  expect(refusalIn(armed(federated), federated, declare).reason).toBe('ui.war.refusal.federation')
  for (const kind of ['nonAggression', 'defensivePact', 'alliance'] as const) {
    expect(refusal(withTreaty(s, treaty(kind, 'south', 'north', s.day)), declare)).toEqual({
      reason: 'ui.war.refusal.treaty',
      params: { treaty: kind },
    })
  }
  expect(refusal(withRelation(s, 'north', 'south', 30), declare)).toEqual({
    reason: 'ui.war.refusal.relationship',
    params: { below: '30' },
  })
  expect(refusal(withPower(s, 'north', 19.9), declare).reason).toBe('ui.war.refusal.power')
  const result = applyCommand(s, rules, 'north', declare)
  expect(result.ok).toBe(true)
  if (result.ok) expect(result.state.countries.north!.diplomaticPower).toBe(fixed(80))
})

test('war with its seller or its buyer closes a middleman route; war between the two does not', () => {
  const r = withEast((x) => {
    x.start.owners.d = 'east'
    x.start.capitals.east = 'd'
  })
  // Each with two merchants.
  const merchants = ['a', 'c', 'd'].reduce(
    (s, key) => withWorkingBuildings(s, r, key, ['royal_palace', 'merchant_guild']),
    setStock(armed(r), 'north', 'gold', fixed(500)),
  )
  const left = (owner: string, seller: string, buyer: string) => {
    const route: Route = {
      id: 'route-1',
      owner,
      merchants: 2,
      relationship: fixed(20),
      stopped: false,
      since: 0,
      month: EMPTY_MONTH,
      lastMonth: null,
      limit: null,
      kind: 'middleman',
      seller,
      buyer,
      good: 'food',
    }
    const s = merchants
    const result = applyCommand(
      { ...s, trade: { ...s.trade, routes: [route] } },
      r,
      'north',
      declare,
    )
    if (!result.ok) throw new Error(result.refusal.reason)
    return result.state.trade.routes.length
  }
  // North declares war on south.
  expect(left('north', 'south', 'east')).toBe(0)
  expect(left('north', 'east', 'south')).toBe(0)
  expect(left('south', 'east', 'north')).toBe(0)
  expect(left('east', 'north', 'south')).toBe(1)
})

test('war sets relationships across the sides to 0 and ends their embassies, treaties and routes', () => {
  const r = withEast()
  let s = withRelation(armed(r), 'north', 'east', 40)
  s = setStock(s, 'north', 'gold', fixed(500))
  for (const t of [
    treaty('embassy', 'north', 'south', s.day),
    treaty('embassy', 'south', 'north', s.day),
    treaty('customsUnion', 'north', 'south', s.day),
    treaty('embargo', 'north', 'south', s.day),
    treaty('embassy', 'north', 'east', s.day),
  ]) {
    s = withTreaty(s, t)
  }
  const route: Route = {
    id: 'route-1',
    owner: 'north',
    merchants: 1,
    relationship: fixed(20),
    stopped: false,
    since: 0,
    month: EMPTY_MONTH,
    lastMonth: null,
    limit: null,
    kind: 'international',
    partner: 'south',
    good: 'food',
    direction: 'sell',
  }
  s = { ...s, trade: { ...s.trade, routes: [route] } }
  expect(merchantsOf(s, r, 'north').working).toBe(1)
  const result = applyCommand(s, r, 'north', declare)
  if (!result.ok) throw new Error(result.refusal.reason)
  const after = result.state
  expect(relationOf(after, 'north', 'south')).toBe(0)
  for (const kind of ['embassy', 'customsUnion'] as const) {
    expect(hasTreaty(after, r, kind, 'north', 'south'), kind).toBe(false)
  }
  expect(hasTreaty(after, r, 'embassy', 'south', 'north')).toBe(false)
  expect(hasTreaty(after, r, 'embargo', 'north', 'south')).toBe(true)
  expect(hasTreaty(after, r, 'embassy', 'north', 'east')).toBe(true)
  expect(after.trade.routes).toEqual([])
  expect(merchantsOf(after, r, 'north').working).toBe(0)
  // No breaking penalty with anyone outside the war.
  expect(relationOf(after, 'north', 'east')).toBe(fixed(40))
})

test('war without a claim costs −20 stability target until peace; with one, nothing', () => {
  const s = armed()
  const result = applyCommand(s, rules, 'north', declare)
  if (!result.ok) throw new Error(result.refusal.reason)
  expect(result.state.war.wars[0]!.claimed).toBe(false)
  expect(result.state.countries.north!.modifiers).toContainEqual(
    expect.objectContaining({
      from: 'military',
      source: 'warNoClaim',
      kind: 'stabilityTarget',
      amount: -fixed(20),
      province: null,
    }),
  )
  const claimed = applyCommand(withClaim(s, 'north', 'south', s.day + 100), rules, 'north', declare)
  if (!claimed.ok) throw new Error(claimed.refusal.reason)
  expect(claimed.state.war.wars[0]!.claimed).toBe(true)
  expect(claimed.state.countries.north!.modifiers.some((m) => m.source === 'warNoClaim')).toBe(
    false,
  )
})

test('the player hears who joined and who refused', () => {
  const r = withEast()
  let s = withTreaty(armed(r), treaty('defensivePact', 'south', 'east', armed(r).day))
  const result = applyCommand(s, r, 'north', declare)
  if (!result.ok) throw new Error(result.refusal.reason)
  s = result.state
  const notice = s.countries.north!.pending.find(
    (p) => p.kind === 'notice' && p.notice === 'warDeclared',
  )
  expect(notice).toMatchObject({
    notice: 'warDeclared',
    country: 'north',
    attackers: [],
    defenders: ['south', 'east'],
    refused: [],
  })
})

test('justifying a claim on the holder of land it held at the start is refused as already claimed', () => {
  const s = withProvince(ready(), 'a', { owner: 'south' })
  expect(refusal(s, justify).reason).toBe('ui.war.refusal.claimed')
})

test('declaring on the holder of land it held at the start costs no no-claim stability', () => {
  const s = withProvince(armed(), 'a', { owner: 'south' })
  const result = applyCommand(s, rules, 'north', declare)
  if (!result.ok) throw new Error(result.refusal.reason)
  expect(result.state.war.wars[0]!.claimed).toBe(true)
  expect(result.state.countries.north!.modifiers.some((m) => m.source === 'warNoClaim')).toBe(false)
})

test('an AI starting to justify on the player makes the justifying card; the player starting makes none', () => {
  const s = setStock(withRelation(ready(), 'south', 'north', 20), 'south', 'gold', fixed(500))
  const theirs = applyCommand(s, rules, 'south', { type: 'justifyClaim', target: 'north' })
  if (!theirs.ok) throw new Error(theirs.refusal.reason)
  expect(theirs.state.countries.north!.headlines).toEqual([
    { day: s.day, kind: 'justifyingOnUs', country: 'south' },
  ])
  const ours = applyCommand(ready(), rules, 'north', justify)
  if (!ours.ok) throw new Error(ours.refusal.reason)
  expect(ours.state.countries.north!.headlines).toEqual([])
})
