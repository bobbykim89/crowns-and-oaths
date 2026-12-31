import { expect, test } from 'vitest'
import type { AiProfile } from './ai-rules'
import { aiDay } from './ai'
import { peaceMoves, readyForWar, warMoves, warTarget } from './ai-war'
import { fromDayNumber } from './calendar'
import { hasTreaty } from './diplomacy'
import { pairKey } from './diplomacy-rules'
import { applyCommand, type Command } from './commands'
import { fixed } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { warsOf } from './war'
import {
  addArmy,
  onlyArmies,
  setStability,
  setStock,
  testProfile,
  testRules,
  TEST_AI_RULES,
  treaty,
  CONTENT,
  mastersAiRules,
  withClaim,
  withRegionValue,
  withEast,
  withHarbour,
  withPower,
  withFaction,
  withProvince,
  withRelation,
  withTemperament,
  withTreaty,
  withRules,
  withWar,
} from './test-rules'

const rules = testRules()

/**
 * South (the `southern` profile: rival north, attacks rivals and neighbours) with three knights in c against
 * one levy of north's in a, rich, steady and with power to spend; no player.
 */
function ready(r: GameRules = rules): GameState {
  let s = onlyArmies(newGame(r, 1, null), [])
  s = addArmy(s, r, 'army-1', 'south', 'c', ['knight', 'knight', 'knight'])
  s = addArmy(s, r, 'army-2', 'north', 'a', ['levy'])
  s = setStock(s, 'south', 'gold', fixed(1000))
  s = setStability(s, 'south', fixed(50))
  return withPower(s, 'south', 50)
}

/** South's war moves with its relationship to north at `points`, holding a claim on it or not. */
function movesAt(points: number, { claim = false } = {}, s: GameState = ready()) {
  let state = withRelation(s, 'south', 'north', points)
  if (claim) state = withClaim(state, 'south', 'north', state.day + 1000)
  return warMoves(state, rules, 'south')
}

/** `base` with these AI profiles added (replacing any of the same id) and these countries' profiles set. */
function aiWith(
  base: GameRules,
  profiles: readonly AiProfile[],
  countries: Record<string, string> = {},
): GameRules {
  const ids = new Set(profiles.map((p) => p.id))
  const kept = TEST_AI_RULES.profiles.filter((p) => !ids.has(p.id))
  return {
    ...base,
    ai: {
      ...TEST_AI_RULES,
      profiles: [...kept, ...profiles],
      countries: { ...TEST_AI_RULES.countries, ...countries },
    },
  }
}

const declares = (moves: readonly { type: string }[]) => moves.some((m) => m.type === 'declareWar')

test('the AI sours relations with its target until it can justify a claim, then declares when strong enough', () => {
  expect(warTarget(ready(), rules, 'south')).toBe('north')
  expect(movesAt(50)).toContainEqual({ type: 'relationAction', target: 'north', action: 'damage' })
  expect(movesAt(25, { claim: false })).toContainEqual({ type: 'justifyClaim', target: 'north' })
  expect(movesAt(25, { claim: true })).toContainEqual({ type: 'declareWar', target: 'north' })
  expect(declares(movesAt(25, { claim: false }))).toBe(false)
})

test('the AI does not declare when the target side is too strong, in debt, unsteady, short of manpower, losing a war, or under truce', () => {
  const strong = addArmy(ready(), rules, 'army-3', 'north', 'a', ['knight', 'knight', 'knight'])
  expect(readyForWar(strong, rules, 'south', 'north')).toBe(false)
  expect(declares(movesAt(25, { claim: true }, strong))).toBe(false)

  expect(readyForWar(ready(), rules, 'south', 'north')).toBe(true)
  const poor = setStock(ready(), 'south', 'gold', -fixed(10))
  expect(readyForWar(poor, rules, 'south', 'north')).toBe(false)
  const unsteady = setStability(ready(), 'south', fixed(29))
  expect(readyForWar(unsteady, rules, 'south', 'north')).toBe(false)
  // Its manpower pool must hold half its maximum.
  const pooled = (share: number) => {
    const s = ready()
    const south = s.countries.south!
    const pool = Math.floor(fixed(south.manpower) * share)
    return { ...s, countries: { ...s.countries, south: { ...south, manpowerPool: pool } } }
  }
  expect(readyForWar(pooled(0.49), rules, 'south', 'north')).toBe(false)
  expect(readyForWar(pooled(0.5), rules, 'south', 'north')).toBe(true)

  const r = withEast()
  let losing = withWar(ready(r), ['east'], ['south'])
  losing = {
    ...losing,
    provinces: { ...losing.provinces, c: { ...losing.provinces.c!, occupier: 'east' } },
  }
  expect(readyForWar(losing, r, 'south', 'north')).toBe(false)

  const truce = ready()
  const under = {
    ...truce,
    war: { ...truce.war, truces: [{ a: 'north', b: 'south', until: truce.day + 100 }] },
  }
  expect(warTarget(under, rules, 'south')).toBeNull()
  expect(declares(movesAt(25, { claim: true }, under))).toBe(false)
})

test("the AI's strength check counts a player ally the joining rule says would come", () => {
  // East, the player, is north's ally with three knights in d.
  const r = withEast()
  let s: GameState = { ...ready(r), player: 'east' }
  s = withTreaty(s, treaty('alliance', 'north', 'east', s.day))
  s = addArmy(s, r, 'army-3', 'east', 'd', ['knight', 'knight', 'knight'])
  // At 90 east would join north (90 − 50 ≥ 0): the sides are about even, short of south's 1.3 ratio.
  expect(readyForWar(withRelation(s, 'east', 'north', 90), r, 'south', 'north')).toBe(false)
  // At 10 it would refuse (10 − 50 < 0): south faces north's levy alone.
  expect(readyForWar(withRelation(s, 'east', 'north', 10), r, 'south', 'north')).toBe(true)
})

test('a defensive profile never declares', () => {
  const r = aiWith(rules, [], { south: 'defensive' })
  const s = withClaim(withRelation(ready(r), 'south', 'north', 0), 'south', 'north', 1_000_000)
  expect(warTarget(s, r, 'south')).toBeNull()
  const moves = warMoves(s, r, 'south')
  expect(moves.filter((m) => m.type !== 'relationAction')).toEqual([])
})

test('a target with no land path is skipped', () => {
  // North's rival east holds only f, an island.
  const r = aiWith(
    withHarbour(),
    [testProfile('northern', { rivals: ['east'], attacks: 'rivals' })],
    {
      north: 'northern',
    },
  )
  expect(warTarget(newGame(r, 1, null), r, 'north')).toBeNull()
})

test('a bordering rival counts double: it outscores a neighbour holding as much land along the border', () => {
  // North (a, b) borders east at d and south at e, each one plain province: the rival's doubled border wins
  // on every seed, where a tie would go to the dice.
  const map = withEast((x) => {
    x.start.owners.d = 'east'
    x.start.owners.e = 'south'
  })
  const northern = testProfile('northern', { rivals: ['east'], attacks: 'rivalsAndNeighbours' })
  const r = aiWith(map, [northern], { north: 'northern' })
  for (let seed = 1; seed <= 12; seed++) {
    // Armies enough to put both within reach.
    const s = addArmy(onlyArmies(newGame(r, seed, null), []), r, 'army-9', 'north', 'a', ['knight'])
    expect(warTarget(s, r, 'north')).toBe('east')
  }
})

test('the AI improves its lowest friend below 70 while no damage runs', () => {
  const southern = testProfile('southern', {
    rivals: ['north'],
    friends: ['east'],
    attacks: 'rivalsAndNeighbours',
  })
  const r = aiWith(withEast(), [southern])
  let s = withRelation(withRelation(ready(r), 'south', 'east', 60), 'south', 'north', 20)
  expect(warMoves(s, r, 'south')).toContainEqual({
    type: 'relationAction',
    target: 'east',
    action: 'improve',
  })
  s = withRelation(s, 'south', 'east', 70)
  expect(warMoves(s, r, 'south').some((m) => m.type === 'relationAction')).toBe(false)
  // North at 50 needs souring: the damage goes first and no improve starts beside it.
  s = withRelation(withRelation(s, 'south', 'east', 60), 'south', 'north', 50)
  const moves = warMoves(s, r, 'south')
  expect(moves).toContainEqual({ type: 'relationAction', target: 'north', action: 'damage' })
  expect(moves).not.toContainEqual({ type: 'relationAction', target: 'east', action: 'improve' })
})

/** `s` with each of `provinces` occupied by `by`. */
function occupied(s: GameState, by: string, provinces: readonly string[]): GameState {
  const all = { ...s.provinces }
  for (const p of provinces) all[p] = { ...all[p]!, occupier: by }
  return { ...s, provinces: all }
}

const withSupport = (s: GameState, country: string, value: number): GameState => ({
  ...s,
  countries: {
    ...s.countries,
    [country]: {
      ...s.countries[country]!,
      support: { ...s.countries[country]!.support, value: fixed(value) },
    },
  },
})

const offers = (moves: readonly Command[]) =>
  moves.filter((m): m is Extract<Command, { type: 'offerPeace' }> => m.type === 'offerPeace')

test('a winning AI leader demands the provinces it holds, the weightiest first, and the enemy signs', () => {
  // South holds north's capital a (weight 7.75) and b (1.25): 9 of north's 10.3125, 87 points.
  const s = occupied(
    withWar(onlyArmies(newGame(rules, 1, null), []), ['south'], ['north']),
    'south',
    ['a', 'b'],
  )
  // At twice their value, the capital (75 points, so 150) is out of reach; b (12, so 24) is not.
  expect(offers(peaceMoves(s, rules, 'south'))[0]?.provinces).toEqual(['b'])
  // At their value, the weightiest comes first.
  const once = withRules((x) => (x.military.war.peace.provinceCostTimes = 1))
  const [offer] = offers(peaceMoves(s, once, 'south'))
  expect(offer?.provinces[0]).toBe('a')
  const signed = applyCommand(s, once, 'south', offer!)
  expect(signed.ok).toBe(true)
  if (signed.ok) expect(signed.state.provinces.a!.owner).toBe('south')
  // A trader asks for reparations and guaranteed trade first.
  const r = aiWith(once, [testProfile('southern', { rivals: ['north'], prefers: 'trade' })])
  const [trade] = offers(peaceMoves(s, r, 'south'))
  // Reparations (15) and trade (10) first leave room for b (12) but not for a (75).
  expect(trade).toMatchObject({ provinces: ['b'], terms: ['reparations', 'guaranteedTrade'] })
  // A leader that only demands at 90 waits at 87.
  const patient = {
    ...rules,
    ai: { ...rules.ai, peace: { ...rules.ai.peace, demandAt: fixed(90) } },
  }
  expect(offers(peaceMoves(s, patient, 'south'))).toEqual([])
  // Short of 50 points, no demand.
  const little = occupied(
    withWar(onlyArmies(newGame(rules, 1, null), []), ['south'], ['north']),
    'south',
    ['b'],
  )
  expect(offers(peaceMoves(little, rules, 'south'))).toEqual([])
})

test('a beaten or unsteady AI leader offers white peace, and low support lets the winner accept', () => {
  // North holds c, south's only province: −100 for south.
  const s = occupied(
    withWar(onlyArmies(newGame(rules, 1, null), []), ['south'], ['north']),
    'north',
    ['c'],
  )
  const white = { type: 'offerPeace', war: warsOf(s, 'south')[0]!.id, provinces: [], terms: [] }
  expect(peaceMoves(s, rules, 'south')).toContainEqual(white)
  expect(applyCommand(s, rules, 'south', white as Command).ok).toBe(false)
  // Even, but unsteady.
  const even = withWar(onlyArmies(newGame(rules, 1, null), []), ['south'], ['north'])
  expect(peaceMoves(even, rules, 'south')).toEqual([])
  expect(peaceMoves(setStability(even, 'south', fixed(19)), rules, 'south')).toContainEqual(white)
  // At −10, with no armies standing (−10): north at 100 support refuses; at 20 (+20) it accepts.
  const behind = {
    ...even,
    war: { ...even.war, wars: [{ ...warsOf(even, 'south')[0]!, battles: -fixed(10) }] },
  }
  expect(applyCommand(behind, rules, 'south', white as Command).ok).toBe(false)
  const tired = withSupport(behind, 'north', 20)
  const signed = applyCommand(tired, rules, 'south', white as Command)
  expect(signed.ok && warsOf(signed.state, 'south')).toEqual([])
})

test('a leader whose side capitulated makes no peace move: the winner sends the terms', () => {
  // South, beaten (−100), would offer white peace; once it has capitulated, the war is the winner's to end.
  const s = occupied(
    withWar(onlyArmies(newGame(rules, 1, null), []), ['south'], ['north']),
    'north',
    ['c'],
  )
  const capitulated = {
    ...s,
    war: { ...s.war, wars: [{ ...warsOf(s, 'south')[0]!, capitulated: 'attackers' as const }] },
  }
  expect(peaceMoves(capitulated, rules, 'south')).toEqual([])
})

test('the AI no longer offers white peace just because the war is 5 years old', () => {
  const even = withWar(onlyArmies(newGame(rules, 1, null), []), ['south'], ['north'])
  const e = warsOf(even, 'south')[0]!
  const long = {
    ...even,
    war: { ...even.war, wars: [{ ...e, since: even.day - 6 * monthsToDays(rules, 12) }] },
  }
  expect(peaceMoves(long, rules, 'south')).toEqual([])
})

test("the AI leader demands when the enemy leader's support is 50 or lower", () => {
  // South holds b (12 points) and has 18 from battles: 30, short of 50.
  let s = occupied(
    withWar(onlyArmies(newGame(rules, 1, null), []), ['south'], ['north']),
    'south',
    ['b'],
  )
  s = { ...s, war: { ...s.war, wars: [{ ...s.war.wars[0]!, battles: fixed(18) }] } }
  expect(offers(peaceMoves(s, rules, 'south'))).toEqual([])
  // With north's support at 40, b (24 at twice its value) fits in 30.
  const [demand] = offers(peaceMoves(withSupport(s, 'north', 40), rules, 'south'))
  expect(demand?.provinces).toEqual(['b'])
})

test('an AI ally on a losing side asks for a separate peace when it does not border the enemy leader', () => {
  // East (on f, an island) fights beside south; north holds c, south's capital.
  const r = withHarbour()
  const s = occupied(
    withWar(onlyArmies(newGame(r, 1, null), []), ['south', 'east'], ['north']),
    'north',
    ['c'],
  )
  const id = warsOf(s, 'east')[0]!.id
  expect(peaceMoves(s, r, 'east')).toEqual([{ type: 'separatePeace', war: id }])
  const left = applyCommand(s, r, 'east', { type: 'separatePeace', war: id })
  expect(left.ok && warsOf(left.state, 'east')).toEqual([])
  // Its own land held: the leader would hold out, so it doesn't ask.
  expect(peaceMoves(occupied(s, 'north', ['f']), r, 'east')).toEqual([])
  // Bordering north (e touches b), it stays in.
  const near = withHarbour((x) => (x.start.owners.e = 'east'))
  const t = occupied(
    withWar(onlyArmies(newGame(near, 1, null), []), ['south', 'east'], ['north']),
    'north',
    ['c'],
  )
  expect(peaceMoves(t, near, 'east')).toEqual([])
  // Its side winning: it stays.
  const winning = occupied(
    withWar(onlyArmies(newGame(r, 1, null), []), ['south', 'east'], ['north']),
    'south',
    ['b'],
  )
  expect(peaceMoves(winning, r, 'east')).toEqual([])
})

test('the AI demands of the player what its points pay for, and after a refusal waits 6 months', () => {
  let s = withWar(onlyArmies(newGame(rules, 1, 'north'), []), ['south'], ['north'])
  s = occupied(s, 'south', ['a', 'b'])
  // 87 points pay for b at twice its 12, not the capital at twice its 75.
  const [offer] = offers(peaceMoves(s, rules, 'south'))
  expect(offer?.provinces).toEqual(['b'])
  const asked = applyCommand(s, rules, 'south', offer!)
  if (!asked.ok) throw new Error('not asked')
  const ask = asked.state.countries.north!.pending.find((p) => p.kind === 'ask')!
  const refused = applyCommand(asked.state, rules, 'north', {
    type: 'answerAsk',
    instance: ask.instance,
    accept: false,
  })
  if (!refused.ok) throw new Error('not refused')
  expect(offers(peaceMoves(refused.state, rules, 'south'))).toEqual([])
  const later = { ...refused.state, day: refused.state.day + monthsToDays(rules, 6) }
  expect(offers(peaceMoves(later, rules, 'south'))).not.toEqual([])
})

test('an AI improves its relationship with a partner it wants a treaty with when the acceptance falls short', () => {
  // East (a kingdom holding d, neutral to south) and south both count north a rival; east is south's friend.
  // At 75 the alliance falls short (75 − 80 = −5), so south improves the relationship past the old line of 70.
  const r = aiWith(
    withEast((x) => {
      x.dynasty.realms.east = { government: 'kingdom', culture: 'test' }
      x.start.owners.d = 'east'
      x.start.relations.attitude[pairKey('south', 'east')] = 'neutral'
    }),
    [
      testProfile('southern', { friends: ['east'], rivals: ['north'], attacks: 'never' }),
      testProfile('eastern', { rivals: ['north'] }),
    ],
    { east: 'eastern' },
  )
  const s = withRelation(ready(r), 'south', 'east', 75)
  expect(warMoves(s, r, 'south')).toContainEqual({
    type: 'relationAction',
    target: 'east',
    action: 'improve',
  })
  // Once the alliance would be accepted, the improve stops.
  const running = {
    ...withRelation(s, 'south', 'east', 85),
    diplomacy: {
      ...withRelation(s, 'south', 'east', 85).diplomacy,
      actions: [{ from: 'south', to: 'east', kind: 'improve' as const }],
    },
  }
  expect(warMoves(running, r, 'south')).toContainEqual({
    type: 'relationAction',
    target: 'east',
    action: 'stop',
  })
})

test('it breaks a non-aggression pact only to declare war on a rival, in the same think', () => {
  let s = withTreaty(ready(), treaty('nonAggression', 'north', 'south', 0))
  s = withClaim(withRelation(s, 'south', 'north', 25), 'south', 'north', s.day + 1000)
  expect(warTarget(s, rules, 'south')).toBe('north')
  expect(warMoves(s, rules, 'south').filter((m) => m.type !== 'relationAction')).toEqual([
    { type: 'breakTreaty', target: 'north', treaty: 'nonAggression' },
    { type: 'declareWar', target: 'north' },
  ])
  let day = s.day + 1
  while (fromDayNumber(rules.calendar, day).day !== 2) day++
  const after = aiDay({ ...s, ai: true, day }, rules)
  expect(hasTreaty(after, rules, 'nonAggression', 'south', 'north')).toBe(false)
  expect(warsOf(after, 'south').length).toBe(1)
})

/** `s` on south's next think day (day 2 of a month), the AI on. */
function onThinkDay(s: GameState): GameState {
  let day = s.day + 1
  while (fromDayNumber(rules.calendar, day).day !== 2) day++
  return { ...s, ai: true, day }
}

/** Ready, holding a pact with north and a claim on it at 25 points: a break and a declaration away. */
function pactReady(r: GameRules = rules): GameState {
  const s = withTreaty(ready(r), treaty('nonAggression', 'north', 'south', 0))
  return withClaim(withRelation(s, 'south', 'north', 25), 'south', 'north', s.day + 1000)
}

test('without the power to declare, the AI keeps its non-aggression pact', () => {
  // 5 points, below the 20 a declaration needs.
  const s = withPower(pactReady(), 'south', 5)
  expect(warMoves(s, rules, 'south').some((m) => m.type === 'breakTreaty')).toBe(false)
  const after = aiDay(onThinkDay(s), rules)
  expect(hasTreaty(after, rules, 'nonAggression', 'south', 'north')).toBe(true)
  expect(warsOf(after, 'south')).toEqual([])
})

test('the AI breaks a pact only with an action left to declare in the same think', () => {
  const moves = warMoves(pactReady(), rules, 'south')
  // The break the last action the think has: the declaration would be cut off, so neither is issued.
  const last = moves.findIndex((m) => m.type === 'breakTreaty') + 1
  const r = aiWith(rules, [
    testProfile('southern', {
      rivals: ['north'],
      attacks: 'rivalsAndNeighbours',
      actionsPerMonth: last,
    }),
  ])
  const after = aiDay(onThinkDay(pactReady(r)), r)
  expect(hasTreaty(after, r, 'nonAggression', 'south', 'north')).toBe(true)
  expect(warsOf(after, 'south')).toEqual([])
})

test('the AI breaks a pact only when it is still ready for war once the break has cost it allies', () => {
  // South's three knights alone can't face north's three and a levy; with east's three, allied, they can.
  // East joins at 50 or more with south (offset −50); a break costs south 5 with everyone.
  const r = aiWith(
    withEast((x) => (x.start.owners.d = 'east')),
    [testProfile('southern', { rivals: ['north'], attacks: 'rivalsAndNeighbours' })],
  )
  const at = (points: number) => {
    let s = withTreaty(pactReady(r), treaty('alliance', 'south', 'east', 0))
    s = addArmy(s, r, 'army-3', 'north', 'b', ['knight', 'knight', 'knight'])
    s = addArmy(s, r, 'army-4', 'east', 'd', ['knight', 'knight', 'knight'])
    return withRelation(s, 'south', 'east', points)
  }
  const pairOf = (s: GameState) =>
    warMoves(s, r, 'south').filter((m) => m.type !== 'relationAction')
  expect(readyForWar(at(50), r, 'south', 'north')).toBe(true)
  expect(pairOf(at(50))).toEqual([])
  expect(pairOf(at(55))).toEqual([
    { type: 'breakTreaty', target: 'north', treaty: 'nonAggression' },
    { type: 'declareWar', target: 'north' },
  ])
})

test('it never breaks an alliance or a defensive pact, nor a pact with a non-rival', () => {
  for (const kind of ['alliance', 'defensivePact'] as const) {
    const s = withTreaty(ready(), treaty(kind, 'north', 'south', 0))
    expect(warTarget(s, rules, 'south')).toBeNull()
  }
  // North only a neighbour of a profile that attacks neighbours: its pact holds.
  const r = aiWith(
    withEast((x) => (x.start.owners.d = 'east')),
    [testProfile('southern', { attacks: 'rivalsAndNeighbours' })],
  )
  let s = withTreaty(ready(r), treaty('nonAggression', 'east', 'south', 0))
  s = withClaim(s, 'south', 'east', s.day + 1000)
  expect(warTarget(s, r, 'south')).toBeNull()
})

test('a content kingdom attacks only its rivals', () => {
  // South of the faction `k`, whose coalitions it joins; its profile attacks its neighbours too.
  const base = aiWith(withFaction(rules, 'south', 'k', []), [
    testProfile('southern', {
      rivals: [],
      attacks: 'rivalsAndNeighbours',
      habits: { temperament: { kinds: [CONTENT] } },
    }),
  ])
  const r: GameRules = {
    ...base,
    factions: {
      ...base.factions,
      coalition: { faction: 'k', growth: fixed(10), relation: fixed(-50), outsiderProvinces: 3 },
    },
  }
  // North holds d, on south's border: a weak neighbour.
  const bordering = withProvince(ready(r), 'd', { owner: 'north' })
  expect(warTarget(bordering, r, 'south')).toBe('north')
  const content = withTemperament(bordering, 'south', 'content')
  expect(warTarget(content, r, 'south')).toBeNull()
  const formed = {
    ...content,
    factions: { ...content.factions, north: { ...content.factions.north!, coalition: true } },
  }
  expect(warTarget(formed, r, 'south')).toBe('north')
})

test("Aidmir declares no war below its legitimacy's warFrom", () => {
  // North (the masters: no war while grip is below 40 anywhere) with three knights against south's levy.
  const r = mastersAiRules()
  let s = onlyArmies(newGame(r, 1, null), [])
  s = addArmy(s, r, 'army-1', 'north', 'a', ['knight', 'knight', 'knight'])
  s = addArmy(s, r, 'army-2', 'south', 'c', ['levy'])
  s = setStability(setStock(s, 'north', 'gold', fixed(1000)), 'north', fixed(50))
  expect(
    readyForWar(withRegionValue(s, 'north', 'grip', 'r1', fixed(45)), r, 'north', 'south'),
  ).toBe(true)
  expect(
    readyForWar(withRegionValue(s, 'north', 'grip', 'r1', fixed(35)), r, 'north', 'south'),
  ).toBe(false)
})

/** `s` with `from`'s insult of `to` made `monthsAgo` months back. */
const insulted = (s: GameState, from: string, to: string, monthsAgo: number): GameState => ({
  ...s,
  diplomacy: {
    ...s.diplomacy,
    insults: [...s.diplomacy.insults, { from, to, day: s.day - monthsToDays(rules, monthsAgo) }],
  },
})

test('a souring AI insults its war target, then damages it', () => {
  const moves = movesAt(50)
  const insult = moves.findIndex((m) => m.type === 'insult' && m.target === 'north')
  const damage = moves.findIndex(
    (m) => m.type === 'relationAction' && m.target === 'north' && m.action === 'damage',
  )
  expect(insult).toBeGreaterThanOrEqual(0)
  expect(damage).toBeGreaterThan(insult)
  // Not souring: no insult.
  expect(movesAt(25).some((m) => m.type === 'insult')).toBe(false)
})

test("a souring AI doesn't insult within 12 months of its last insult", () => {
  const moves = movesAt(50, {}, insulted(ready(), 'south', 'north', 7))
  expect(moves.some((m) => m.type === 'insult')).toBe(false)
  expect(moves).toContainEqual({ type: 'relationAction', target: 'north', action: 'damage' })
})

test('a souring AI without the power for an insult still damages', () => {
  const moves = movesAt(50, {}, withPower(ready(), 'south', 15))
  expect(moves.some((m) => m.type === 'insult')).toBe(false)
  expect(moves).toContainEqual({ type: 'relationAction', target: 'north', action: 'damage' })
})

/** `s` with `from` running `kind` toward `to`. */
const running = (
  s: GameState,
  from: string,
  to: string,
  kind: 'improve' | 'damage',
): GameState => ({
  ...s,
  diplomacy: { ...s.diplomacy, actions: [...s.diplomacy.actions, { from, to, kind }] },
})

test('a souring AI saves for its insult while the target improves back, stopping its damage', () => {
  // North improves back: south's damage only cancels it, and burns the power the insult needs.
  const s = running(
    running(withPower(ready(), 'south', 15), 'north', 'south', 'improve'),
    'south',
    'north',
    'damage',
  )
  const moves = movesAt(50, {}, s)
  expect(moves.some((m) => m.type === 'insult')).toBe(false)
  expect(moves).toContainEqual({ type: 'relationAction', target: 'north', action: 'stop' })
  // Not yet damaging: it doesn't start.
  const idle = movesAt(
    50,
    {},
    running(withPower(ready(), 'south', 15), 'north', 'south', 'improve'),
  )
  expect(idle.some((m) => m.type === 'relationAction' && m.action === 'damage')).toBe(false)
  // Waiting out the 12 months since its last insult, power isn't what holds it back: it damages on.
  const waiting = insulted(
    running(withPower(ready(), 'south', 15), 'north', 'south', 'improve'),
    'south',
    'north',
    7,
  )
  expect(movesAt(50, {}, waiting)).toContainEqual({
    type: 'relationAction',
    target: 'north',
    action: 'damage',
  })
})

test('an AI blocked by an insult improves someone else', () => {
  // The friend below 70 insulted it: no improve.
  const southern = testProfile('southern', {
    rivals: ['north'],
    friends: ['east'],
    attacks: 'rivalsAndNeighbours',
  })
  const r = aiWith(withEast(), [southern])
  const s = withRelation(withRelation(ready(r), 'south', 'east', 60), 'south', 'north', 20)
  const blocked = insulted(s, 'east', 'south', 1)
  expect(warMoves(blocked, r, 'south').some((m) => m.type === 'relationAction')).toBe(false)
  // Past the 6 months' block it improves again.
  expect(warMoves(insulted(s, 'east', 'south', 7), r, 'south')).toContainEqual({
    type: 'relationAction',
    target: 'east',
    action: 'improve',
  })
  // The partner of a wanted treaty that insulted it is skipped too.
  const wants = aiWith(
    withEast((x) => {
      x.dynasty.realms.east = { government: 'kingdom', culture: 'test' }
      x.start.owners.d = 'east'
      x.start.relations.attitude[pairKey('south', 'east')] = 'neutral'
    }),
    [
      testProfile('southern', { friends: ['east'], rivals: ['north'], attacks: 'never' }),
      testProfile('eastern', { rivals: ['north'] }),
    ],
    { east: 'eastern' },
  )
  const w = insulted(withRelation(ready(wants), 'south', 'east', 75), 'east', 'south', 1)
  expect(
    warMoves(w, wants, 'south').some((m) => m.type === 'relationAction' && m.target === 'east'),
  ).toBe(false)
})
