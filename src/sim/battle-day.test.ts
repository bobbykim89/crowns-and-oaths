import { expect, test } from 'vitest'
import { battleDay } from './battle-day'
import { militaryDay } from './military-day'
import { battleOf } from './battles'
import { fixed } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { armySoldiers, REBELS, type Army, type Battle } from './military'
import {
  withEast,
  withWar,
  addArmy,
  addBattle,
  addCommander,
  onlyArmies,
  runDays,
  setRevolt,
  testRules,
  withProvince,
  withRules,
} from './test-rules'

const rules = testRules()
/** North with no armies, and a (its capital) in revolt with few people. */
const start = (r: GameRules = rules) =>
  setRevolt(withProvince(onlyArmies(newGame(r, 1, 'north'), []), 'a', { population: 20_000 }), 'a')
const army = (s: GameState, id: string): Army | undefined => s.military.armies[id]
const theBattle = (s: GameState): Battle | undefined => Object.values(s.military.battles)[0]
const notices = (s: GameState) =>
  s.countries.north!.pending.filter((p) => p.kind === 'notice') as unknown as Record<
    string,
    unknown
  >[]
const edit = (s: GameState, id: string, change: Partial<Army>): GameState => ({
  ...s,
  military: {
    ...s.military,
    armies: { ...s.military.armies, [id]: { ...s.military.armies[id]!, ...change } },
  },
})
/** North's 2 levies and 2 rebels in a, evenly matched, fought `day` days. */
const even = (day = 1) => {
  let s = addArmy(start(), rules, 'army-1', 'north', 'a', ['levy', 'levy'])
  s = addArmy(s, rules, 'army-2', REBELS, 'a', ['rebels', 'rebels'])
  return addBattle(s, ['army-1'], ['army-2'], { day })
}

test('marching onto rebels starts a battle: the arriving army attacks', () => {
  let s = addArmy(start(), rules, 'army-1', 'north', 'b', ['levy', 'levy'], {
    path: ['a'],
    progress: 999,
  })
  s = addArmy(s, rules, 'army-2', REBELS, 'a', ['rebels', 'rebels'])
  const next = advanceDay(s, rules)
  const battle = theBattle(next)!
  expect(battle.province).toBe('a')
  expect(battle.attacker.armies).toEqual(['army-1'])
  expect(battle.defender.armies).toEqual(['army-2'])
  expect(battle.day).toBe(1)
  expect(battle.attacker.start).toBe(fixed(2000))
  expect(army(next, 'army-1')!.path).toEqual([])
})

test("rebels rising where the player's army stands attack it", () => {
  const s = addArmy(start(), rules, 'army-1', 'north', 'a', ['levy', 'levy'])
  const next = advanceDay(s, rules)
  const battle = theBattle(next)!
  expect(battle.defender.armies).toEqual(['army-1'])
  expect(army(next, battle.attacker.armies[0]!)!.country).toBe(REBELS)
})

test("a battle fights a day each day with the game's dice, the same seed giving the same battle", () => {
  const s = even()
  const once = advanceDay(s, rules)
  const battle = theBattle(once)!
  expect(battle.day).toBe(2)
  const { attacker, defender } = battle.last!
  for (const side of [attacker, defender]) {
    expect(side.roll).toBeGreaterThanOrEqual(1)
    expect(side.roll).toBeLessThanOrEqual(6)
    expect(side.power.total).toBeGreaterThan(0)
    expect(side.lost).toBeGreaterThan(0)
    expect(side.moraleLost).toBeGreaterThan(0)
  }
  expect(battle.attacker.lost).toBe(attacker.lost)
  expect(armySoldiers(army(once, 'army-1')!)).toBe(fixed(2000) - attacker.lost)
  expect(once.dice).not.toEqual(s.dice)
  expect(runDays(s, 3, rules).military).toEqual(runDays(s, 3, rules).military)
})

test('a reinforcement arriving during a battle joins the next day', () => {
  const s = addArmy(even(), rules, 'army-3', 'north', 'b', ['levy'], {
    path: ['a'],
    progress: 999,
  })
  const arrived = advanceDay(s, rules)
  expect(theBattle(arrived)!.joining).toEqual([{ army: 'army-3', side: 'attacker' }])
  expect(theBattle(arrived)!.attacker.armies).toEqual(['army-1'])
  expect(battleOf(arrived, 'army-3')?.id).toBe('battle-1')
  const joined = advanceDay(arrived, rules)
  expect(theBattle(joined)!.attacker.armies).toEqual(['army-1', 'army-3'])
  expect(theBattle(joined)!.joining).toEqual([])
  expect(theBattle(joined)!.attacker.start).toBe(fixed(3000))
})

test('a side beaten in the first 2 days is annihilated and its commander killed', () => {
  // At 2 morale it breaks on day 1 under the most the drain takes (3 a day).
  let s = addArmy(start(), rules, 'army-1', 'north', 'a', ['levy'], {
    commander: 'cmd-1',
    morale: fixed(2),
  })
  s = addCommander(s, 'north', 'cmd-1', 1, 1)
  s = addArmy(s, rules, 'army-2', REBELS, 'a', Array(10).fill('rebels'))
  s = addBattle(s, ['army-2'], ['army-1'])
  const next = advanceDay(s, rules)
  expect(army(next, 'army-1')).toBeUndefined()
  expect(next.military.commanders.north).toEqual([])
  expect(theBattle(next)).toBeUndefined()
  expect(notices(next)).toEqual([
    expect.objectContaining({ notice: 'commanderGone', how: 'killed' }),
    expect.objectContaining({
      notice: 'battle',
      province: 'a',
      won: false,
      enemy: REBELS,
      loserFate: 'annihilated',
    }),
  ])
})

test('a side beaten later retreats to the nearest friendly province at 0 morale, unorderable until it arrives', () => {
  const s = edit(even(5), 'army-1', { morale: fixed(0.01) })
  const next = advanceDay(s, rules)
  const beaten = army(next, 'army-1')!
  expect(theBattle(next)).toBeUndefined()
  expect(beaten).toMatchObject({ province: 'a', retreating: true, morale: 0, path: ['b'] })
  expect(notices(next)).toEqual([
    expect.objectContaining({ notice: 'battle', won: false, loserFate: 'retreated' }),
  ])
  const home = runDays(next, 40, rules)
  expect(army(home, 'army-1')).toMatchObject({ province: 'b', retreating: false, path: [] })
  // Back in a battle-free province, morale recovers.
  expect(army(home, 'army-1')!.morale).toBeGreaterThan(0)
  expect(theBattle(home)).toBeUndefined()
})

test('a retreating army starts at 0 morale and recovers on the way, from the next day', () => {
  const s = edit(even(5), 'army-1', { morale: fixed(0.01) })
  const beaten = advanceDay(s, rules)
  expect(army(beaten, 'army-1')).toMatchObject({ retreating: true, morale: 0 })
  const onTheWay = advanceDay(beaten, rules)
  expect(army(onTheWay, 'army-1')!.retreating).toBe(true)
  expect(army(onTheWay, 'army-1')!.morale).toBeGreaterThan(0)
})

test('a side under 10% of its starting soldiers is annihilated', () => {
  let s = even(5)
  const thin = army(s, 'army-1')!
  s = edit(s, 'army-1', {
    morale: fixed(0.01),
    regiments: thin.regiments.map((r) => ({ ...r, soldiers: fixed(50) })),
  })
  const next = advanceDay(s, rules)
  expect(army(next, 'army-1')).toBeUndefined()
  expect(notices(next)).toEqual([expect.objectContaining({ loserFate: 'annihilated' })])
})

test('an army with nowhere friendly to go is annihilated', () => {
  const r = withRules((x) => {
    x.start.owners.b = 'south'
    x.start.owners.e = 'south'
  })
  let s = addArmy(start(r), r, 'army-1', 'north', 'a', ['levy', 'levy'], { morale: fixed(0.01) })
  s = addArmy(s, r, 'army-2', REBELS, 'a', ['rebels', 'rebels'])
  s = addBattle(s, ['army-1'], ['army-2'], { day: 5 })
  expect(army(advanceDay(s, r), 'army-1')).toBeUndefined()
})

test('beaten rebels are annihilated and the revolt ends', () => {
  const s = edit(even(5), 'army-2', { morale: fixed(0.01) })
  const next = advanceDay(s, rules)
  expect(army(next, 'army-2')).toBeUndefined()
  expect(next.provinces.a!.revolt).toBe(false)
  expect(next.countries.north!.modifiers.some((m) => m.source === 'rebelsBeaten')).toBe(true)
  // No rebels rise again where the revolt is over.
  expect(Object.values(advanceDay(next, rules).military.armies).map((a) => a.id)).toEqual([
    'army-1',
  ])
})

test("the player hears each battle's result", () => {
  const s = edit(even(5), 'army-2', { morale: fixed(0.01) })
  const next = advanceDay(s, rules)
  const [notice] = notices(next)
  expect(notice).toMatchObject({
    notice: 'battle',
    country: 'north',
    province: 'a',
    won: true,
    enemy: REBELS,
    loserFate: 'annihilated',
  })
  // The battle alone, before the day's refill puts soldiers back.
  const fought = battleDay(s, rules, new Set())
  expect(notice!.lost).toBe(fixed(2000) - armySoldiers(army(fought, 'army-1')!))
  expect(notice!.enemyLost).toBeGreaterThan(0)
})

test("an annihilated side's reported losses are its whole army; a retreating side's, its battle losses", () => {
  let s = addArmy(start(), rules, 'army-1', 'north', 'a', ['levy'], { morale: fixed(2) })
  s = addArmy(s, rules, 'army-2', REBELS, 'a', Array(10).fill('rebels'))
  s = addBattle(s, ['army-2'], ['army-1'])
  const whole = armySoldiers(army(s, 'army-1')!)
  const crushed = notices(advanceDay(s, rules)).find((n) => n.notice === 'battle')!
  expect(crushed).toMatchObject({ won: false, loserFate: 'annihilated', lost: whole })

  const before = edit(even(5), 'army-1', { morale: fixed(0.01) })
  const fought = battleDay(before, rules, new Set())
  const [retreat] = notices(fought)
  expect(retreat).toMatchObject({ won: false, loserFate: 'retreated' })
  expect(retreat!.lost).toBe(fixed(2000) - armySoldiers(army(fought, 'army-1')!))
})

test('both sides breaking the same day beat the attacker', () => {
  let s = edit(even(5), 'army-1', { morale: fixed(0.01) })
  s = edit(s, 'army-2', { morale: fixed(0.01) })
  const next = advanceDay(s, rules)
  expect(army(next, 'army-1')!.retreating).toBe(true)
  expect(army(next, 'army-2')).toBeDefined()
  expect(next.provinces.a!.revolt).toBe(true)
  expect(notices(next)).toEqual([expect.objectContaining({ notice: 'battle', won: false })])
})

test('an army gone mid-battle leaves it; an empty side ends it with no result', () => {
  // A mercenary company whose contract ends tomorrow.
  let s = addArmy(start(), rules, 'army-1', 'north', 'a', ['sellsword'])
  const merc = army(s, 'army-1')!
  s = edit(s, 'army-1', {
    regiments: merc.regiments.map((r) => ({
      ...r,
      mercenary: { ends: s.day + 1, totalDays: 360 },
    })),
  })
  s = addArmy(s, rules, 'army-2', REBELS, 'a', ['rebels', 'rebels'])
  s = addBattle(s, ['army-1'], ['army-2'], { day: 1 })
  const gone = advanceDay(s, rules)
  expect(army(gone, 'army-1')).toBeUndefined()
  expect(theBattle(gone)).toBeUndefined()
  expect(notices(gone).some((n) => n.notice === 'battle')).toBe(false)
  // Rebels disbanded because the revolt ended by itself.
  const calm = setRevolt(even(), 'a', false)
  const over = advanceDay(calm, rules)
  expect(army(over, 'army-2')).toBeUndefined()
  expect(theBattle(over)).toBeUndefined()
  expect(notices(over)).toEqual([])
})

test('huge sides fight to the end without overflow: 400 knights in two armies against 150 rebels', () => {
  const side = [...Array(200).fill('knight'), ...Array(5).fill('archer')]
  let s = addArmy(start(), rules, 'army-1', 'north', 'a', side)
  s = addArmy(s, rules, 'army-3', 'north', 'a', side)
  s = addCommander(s, 'north', 'cmd-1', 6, 6)
  s = edit(s, 'army-1', { commander: 'cmd-1' })
  s = addArmy(s, rules, 'army-2', REBELS, 'a', Array(150).fill('rebels'))
  s = addBattle(s, ['army-1', 'army-3'], ['army-2'])
  const after = runDays(s, 30, rules)
  expect(theBattle(after)).toBeUndefined()
  const rebelsGone = army(after, 'army-2') === undefined
  const northBeaten = army(after, 'army-1')?.retreating !== false
  expect(rebelsGone || northBeaten).toBe(true)
})

test("each day records the extra morale drain from the enemy's artillery", () => {
  let s = addArmy(start(), rules, 'army-1', 'north', 'a', [
    'siege',
    'siege',
    ...Array(8).fill('levy'),
  ])
  s = addArmy(s, rules, 'army-2', REBELS, 'a', Array(8).fill('rebels'))
  s = addBattle(s, ['army-1'], ['army-2'], { day: 1 })
  const last = theBattle(advanceDay(s, rules))!.last!
  // 0.5 for each of 2 artillery regiments, doubled for an all-base side.
  expect(last.defender.moraleExtra).toBe(fixed(2))
  expect(last.defender.moraleLost).toBeGreaterThan(fixed(2))
  expect(last.attacker.moraleExtra).toBe(0)
})

test('armies in battle neither recover morale nor refill; rebels take no attrition or upkeep', () => {
  // North's 8 worn levies at half morale in their capital, against 8 rebels: over a's supply for anyone
  // but its owner, so a country's army would lose soldiers to attrition there.
  let s = addArmy(start(), rules, 'army-1', 'north', 'a', Array(8).fill('levy'))
  const worn = army(s, 'army-1')!
  s = edit(s, 'army-1', {
    morale: fixed(5),
    regiments: worn.regiments.map((r) => ({ ...r, soldiers: fixed(900) })),
  })
  s = addArmy(s, rules, 'army-2', REBELS, 'a', Array(8).fill('rebels'))
  s = addBattle(s, ['army-1'], ['army-2'], { day: 1 })
  const next = advanceDay(s, rules)
  const last = theBattle(next)!.last!
  const north = army(next, 'army-1')!
  expect(armySoldiers(north)).toBe(fixed(7200) - last.attacker.lost)
  expect(north.morale).toBe(fixed(5) - last.attacker.moraleLost)
  expect(armySoldiers(army(next, 'army-2')!)).toBe(fixed(8000) - last.defender.lost)
  expect(next.countries.rebels).toBeUndefined()
})

test('a trained regiment never joins an army in battle: it forms a new army, queued that day, that fights the next', () => {
  let s = even()
  s = {
    ...s,
    military: {
      ...s.military,
      training: [{ id: 'training-1', country: 'north', province: 'a', unit: 'levy', daysLeft: 1 }],
    },
  }
  const trained = advanceDay(s, rules)
  expect(army(trained, 'army-1')!.regiments).toHaveLength(2)
  const formed = Object.values(trained.military.armies).find(
    (a) => a.country === 'north' && a.id !== 'army-1',
  )!
  expect(formed.province).toBe('a')
  // It goes on the battle's list the day it forms, so it can't be ordered, and fights the next day.
  expect(battleOf(trained, formed.id)?.id).toBe('battle-1')
  expect(battleOf(trained, formed.id)!.joining).toEqual([{ army: formed.id, side: 'attacker' }])
  const next = advanceDay(trained, rules)
  expect(next.military.battles['battle-1']!.attacker.armies).toContain(formed.id)
})

test('armies of the two sides fight on sight', () => {
  let s = addArmy(setRevolt(start(), 'a', false), rules, 'army-1', 'north', 'd', ['levy'])
  s = addArmy(s, rules, 'army-2', 'south', 'd', ['levy'])
  expect(Object.keys(battleDay(s, rules, new Set()).military.battles)).toEqual([])
  const fought = battleDay(withWar(s, ['north'], ['south']), rules, new Set())
  expect(theBattle(fought)?.province).toBe('d')
})

/** Armies of `countries` in d at full heart, `army-<n>` for each [n, country], on `s`'s wars. */
const armiesInD = (s: GameState, armies: readonly (readonly [number, string])[]) =>
  armies.reduce(
    (g, [n, country]) =>
      addArmy(g, rules, `army-${n}`, country, 'd', ['levy'], { morale: fixed(5) }),
    setRevolt(s, 'a', false),
  )
const sidesOf = (battle: Battle | undefined) => [battle?.attacker.armies, battle?.defender.armies]

test('in a three-way war a battle takes two of the enemies, never two that are at war on one side', () => {
  let s = withWar(
    withWar(withWar(start(), ['north'], ['south']), ['north'], ['east']),
    ['south'],
    ['east'],
  )
  s = armiesInD(s, [
    [1, 'north'],
    [2, 'south'],
    [3, 'east'],
  ])
  const fought = battleDay(s, rules, new Set())
  expect(sidesOf(theBattle(fought))).toEqual([['army-1'], ['army-2']])
  // East, at war with both sides, joins neither: it waits for the battle to end.
  const next = battleDay(fought, rules, new Set())
  expect(battleOf(next, 'army-3')).toBeNull()
})

test('an army at war with neither side stays out of the battle, wherever it sorts', () => {
  for (const neutral of [0, 3]) {
    const s = armiesInD(withWar(start(), ['north'], ['south']), [
      [neutral, 'east'],
      [1, 'north'],
      [2, 'south'],
    ])
    const fought = battleDay(s, rules, new Set())
    expect(sidesOf(theBattle(fought)), `army-${neutral}`).toEqual([['army-1'], ['army-2']])
  }
})

test('an army joins a battle only on a side where it is at war with every enemy and with no friend', () => {
  // North fights south and east together in d; west, at war with north and south, fits neither side.
  let s = withWar(start(), ['north'], ['south', 'east'])
  s = armiesInD(s, [
    [1, 'north'],
    [2, 'south'],
    [3, 'east'],
    [4, 'west'],
  ])
  s = addBattle(s, ['army-1'], ['army-2', 'army-3'])
  const torn = withWar(s, ['west'], ['north', 'south'])
  expect(battleOf(battleDay(torn, rules, new Set()), 'army-4')).toBeNull()
  // At war with north alone, it joins south and east.
  const ally = battleDay(withWar(s, ['west'], ['north']), rules, new Set())
  expect(theBattle(ally)?.joining).toEqual([{ army: 'army-4', side: 'defender' }])
})

test('a commander of an army annihilated in war is captured or killed on the dice', () => {
  /** North's army with a commander annihilated by south's in d, on `seed`'s dice. */
  const lose = (seed: number) => {
    let s = withWar(onlyArmies(newGame(rules, seed, 'north'), []), ['north'], ['south'])
    s = addArmy(s, rules, 'army-1', 'north', 'd', ['levy'], { commander: 'cmd-1', morale: 1 })
    s = addCommander(s, 'north', 'cmd-1', 2, 3)
    s = addArmy(s, rules, 'army-2', 'south', 'd', Array(10).fill('levy'))
    return advanceDay(addBattle(s, ['army-2'], ['army-1']), rules)
  }
  const outcomes = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(lose)
  const captured = outcomes.filter((s) => s.war.wars[0]!.captives.length > 0)
  const killed = outcomes.filter((s) => s.war.wars[0]!.captives.length === 0)
  expect(captured.length).toBeGreaterThan(0)
  expect(killed.length).toBeGreaterThan(0)
  for (const s of outcomes) {
    expect(army(s, 'army-1')).toBeUndefined()
    expect(s.military.commanders.north).toEqual([])
  }
  const taken = captured[0]!
  expect(taken.war.wars[0]!.captives).toEqual([
    expect.objectContaining({ id: 'cmd-1', offense: 2, defense: 3 }),
  ])
  expect(notices(taken)).toContainEqual(
    expect.objectContaining({ notice: 'commanderGone', how: 'captured' }),
  )
  expect(notices(killed[0]!)).toContainEqual(
    expect.objectContaining({ notice: 'commanderGone', how: 'killed' }),
  )
})

test("a commander captured in a battle shared across wars goes to his own country's war", () => {
  // North (war-1) and east (war-2) each fight south, and lose one battle together in d.
  const r = withEast()
  const lose = (seed: number) => {
    let s = onlyArmies(newGame(r, seed, 'north'), [])
    s = withWar(withWar(s, ['north'], ['south']), ['east'], ['south'])
    s = addArmy(s, r, 'army-1', 'north', 'd', ['levy'], { morale: 1 })
    s = addArmy(s, r, 'army-3', 'east', 'd', ['levy'], { commander: 'cmd-3', morale: 1 })
    s = addCommander(s, 'east', 'cmd-3', 2, 3)
    s = addArmy(s, r, 'army-2', 'south', 'd', Array(10).fill('levy'))
    return advanceDay(addBattle(s, ['army-2'], ['army-1', 'army-3']), r)
  }
  const outcomes = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(lose)
  const captives = (s: GameState, id: string) => s.war.wars.find((w) => w.id === id)!.captives
  for (const s of outcomes) expect(captives(s, 'war-1')).toEqual([])
  expect(outcomes.some((s) => captives(s, 'war-2').some((c) => c.id === 'cmd-3'))).toBe(true)
})

test('a battle shared across wars counts in each of them', () => {
  // North (war-1) and east (war-2) each fight south, and both their armies are annihilated in d.
  const r = withEast()
  let s = onlyArmies(newGame(r, 1, 'north'), [])
  s = withWar(withWar(s, ['north'], ['south']), ['east'], ['south'])
  s = addArmy(s, r, 'army-1', 'north', 'd', ['levy'], { morale: 1 })
  s = addArmy(s, r, 'army-3', 'east', 'd', ['levy'], { morale: 1 })
  s = addArmy(s, r, 'army-2', 'south', 'd', Array(10).fill('levy'))
  const after = advanceDay(addBattle(s, ['army-2'], ['army-1', 'army-3']), r)
  expect(after.military.armies['army-1']).toBeUndefined()
  expect(after.military.armies['army-3']).toBeUndefined()
  const lost = -r.military.war.battlePoints.annihilated
  expect(after.war.wars.map((w) => [w.id, w.battles])).toEqual([
    ['war-1', lost],
    ['war-2', lost],
  ])
})

test('battles against rebels give no war points and capture no one', () => {
  let s = withWar(start(), ['north'], ['south'])
  s = addArmy(s, rules, 'army-1', 'north', 'a', ['levy'], { commander: 'cmd-1', morale: fixed(2) })
  s = addCommander(s, 'north', 'cmd-1', 1, 1)
  s = addArmy(s, rules, 'army-2', REBELS, 'a', Array(10).fill('rebels'))
  const lost = advanceDay(addBattle(s, ['army-2'], ['army-1']), rules)
  expect(lost.war.wars[0]!.captives).toEqual([])
  expect(lost.war.wars[0]!.battles).toBe(0)
  expect(notices(lost)).toContainEqual(
    expect.objectContaining({ notice: 'commanderGone', how: 'killed' }),
  )
  let w = withWar(start(), ['north'], ['south'])
  w = addArmy(w, rules, 'army-1', 'north', 'a', Array(10).fill('levy'))
  w = addArmy(w, rules, 'army-2', REBELS, 'a', ['rebels'])
  expect(advanceDay(addBattle(w, ['army-1'], ['army-2']), rules).war.wars[0]!.battles).toBe(0)
})

// The campaign record.

test("a battle day: each country's own losses, and the enemy's split by the men each brought", () => {
  const r = withEast((x) => {
    x.start.owners.d = 'east'
  })
  let s = onlyArmies(withWar(newGame(r, 1, 'north'), ['north', 'east'], ['south']), [])
  s = addArmy(s, r, 'army-1', 'north', 'c', ['levy', 'levy', 'levy'])
  s = addArmy(s, r, 'army-2', 'east', 'c', ['levy'])
  s = addArmy(s, r, 'army-3', 'south', 'c', ['levy', 'levy', 'levy', 'levy'])
  s = addBattle(s, ['army-1', 'army-2'], ['army-3'], { day: 1 })
  const before = (id: string) => armySoldiers(s.military.armies[id]!)
  const next = battleDay(s, r, new Set())
  const lost = (id: string) => before(id) - armySoldiers(next.military.armies[id]!)
  expect(next.records.north!.soldiers.lostInBattle).toBe(lost('army-1'))
  expect(next.records.east!.soldiers.lostInBattle).toBe(lost('army-2'))
  expect(next.records.south!.soldiers.lostInBattle).toBe(lost('army-3'))
  const killed = next.records.north!.soldiers.killed + next.records.east!.soldiers.killed
  expect(killed).toBe(lost('army-3'))
  expect(next.records.north!.soldiers.killed).toBeCloseTo(lost('army-3') * 0.75, -1)
  expect(next.records.south!.soldiers.killed).toBe(lost('army-1') + lost('army-2'))
})

test("a battle records the men each country brought, and each reinforcement's as it joins", () => {
  let s = addArmy(start(), rules, 'army-1', 'north', 'b', ['levy', 'levy'], {
    path: ['a'],
    progress: 999,
  })
  s = addArmy(s, rules, 'army-2', REBELS, 'a', ['rebels', 'rebels'])
  const begun = advanceDay(s, rules)
  expect(theBattle(begun)!.attacker.brought).toEqual({ north: fixed(2000) })
  const joining = addArmy(begun, rules, 'army-3', 'north', 'b', ['levy'], {
    path: ['a'],
    progress: 999,
  })
  const joined = advanceDay(advanceDay(joining, rules), rules)
  expect(theBattle(joined)!.attacker.armies).toEqual(['army-1', 'army-3'])
  expect(theBattle(joined)!.attacker.brought).toEqual({ north: fixed(3000) })
})

/** North (3 levies) and east (1) against south's 4 levies in c, as if east had brought 3 of the 4 men. */
function alliesWithShiftedStrength(southMorale?: number): { s: GameState; r: GameRules } {
  const r = withEast((x) => {
    x.start.owners.d = 'east'
  })
  let s = onlyArmies(withWar(newGame(r, 1, 'north'), ['north', 'east'], ['south']), [])
  s = addArmy(s, r, 'army-1', 'north', 'c', ['levy', 'levy', 'levy'])
  s = addArmy(s, r, 'army-2', 'east', 'c', ['levy'])
  s = addArmy(s, r, 'army-3', 'south', 'c', ['levy', 'levy', 'levy', 'levy'], {
    ...(southMorale === undefined ? {} : { morale: southMorale }),
  })
  s = addBattle(s, ['army-1', 'army-2'], ['army-3'], { day: 1 })
  const battle = theBattle(s)!
  s = addBattle(s, ['army-1', 'army-2'], ['army-3'], {
    day: 1,
    attacker: { ...battle.attacker, brought: { north: fixed(1000), east: fixed(3000) } },
  })
  return { s, r }
}

test("a day's kills go to each ally by the men it brought, not the men it has left", () => {
  const { s, r } = alliesWithShiftedStrength()
  const next = battleDay(s, r, new Set())
  const southLost =
    armySoldiers(s.military.armies['army-3']!) - armySoldiers(next.military.armies['army-3']!)
  expect(southLost).toBeGreaterThan(0)
  expect(next.records.north!.soldiers.killed).toBeCloseTo(southLost * 0.25, -1)
  expect(next.records.east!.soldiers.killed).toBeCloseTo(southLost * 0.75, -1)
})

test("an annihilated side's men go to the winners by the men each brought", () => {
  const { s, r } = alliesWithShiftedStrength(fixed(0.01))
  const next = battleDay(s, r, new Set())
  expect(next.military.armies['army-3']).toBeUndefined()
  const southAll = armySoldiers(s.military.armies['army-3']!)
  expect(next.records.north!.soldiers.killed).toBeCloseTo(southAll * 0.25, -1)
  expect(next.records.east!.soldiers.killed).toBeCloseTo(southAll * 0.75, -1)
})

test('a battle won counts for the winners, its size the losers at the start; lost for the losers', () => {
  const s = even(1)
  const start = theBattle(s)!.defender.start
  let after = s
  for (let i = 0; i < 60 && theBattle(after); i++) after = battleDay(after, rules, new Set())
  expect(theBattle(after)).toBeUndefined()
  const north = after.records.north!.battles
  // North fights the rebels: whichever won, north's record has the battle, and rebels keep none.
  expect(north.won + north.lost).toBe(1)
  if (north.won === 1) expect(north.largestWon).toBe(start)
  expect(after.records[REBELS]).toBeUndefined()
  expect(after.records.north!.soldiers.lostInBattle).toBeGreaterThan(0)
})

test('attrition counts as lost outside battle', () => {
  // c is desert: a north army there loses soldiers to attrition each day; with no manpower it can't refill.
  // At war with south, so the army may stand in its land.
  const g = withWar(onlyArmies(newGame(rules, 1, 'north'), []), ['north'], ['south'])
  const dry = {
    ...g,
    countries: { ...g.countries, north: { ...g.countries.north!, manpowerPool: 0 } },
  }
  const s = addArmy(dry, rules, 'army-1', 'north', 'c', ['levy', 'levy'])
  const next = militaryDay(s, rules)
  const lost =
    armySoldiers(s.military.armies['army-1']!) - armySoldiers(next.military.armies['army-1']!)
  expect(lost).toBeGreaterThan(0)
  expect(next.records.north!.soldiers.lostOutside).toBe(lost)
})
