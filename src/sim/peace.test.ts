import { expect, test } from 'vitest'
import { applyCommand, type Command } from './commands'
import { hasTreaty } from './diplomacy'
import { fixed, mul, percent } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { cedeProvince, isCore } from './ownership'
import {
  endWarsWithoutLand,
  makePeace,
  offerCost,
  payReparations,
  peaceAnswer,
  provinceCost,
  takeable,
} from './peace'
import { routeBlock } from './trade'
import {
  addArmy,
  addBattle,
  addCommander,
  onlyArmies,
  onNextFirst,
  setStock,
  testRules,
  withClaim,
  withFaction,
  MOOD_METER,
  withPower,
  withHeritage,
  withProvince,
  withRelation,
  withEast,
  withRules,
  withWar,
} from './test-rules'
import { truceBetween, warById, type PeaceTermId } from './war'
import { provinceValue } from './war-points'
import { declareWar } from './war-sides'

/**
 * South holds c (its capital, weight 4) and d (weight 1): c is worth 80, d 20. The weights come from the
 * people: c 300,000 doubled as a capital, d 150,000, neither built up.
 */
const twoProvinces = (
  edit: (r: Parameters<Parameters<typeof withRules>[0]>[0]) => void = () => {},
) =>
  withRules((r) => {
    r.start.owners.d = 'south'
    r.start.population.c = 300_000
    r.start.infrastructure.c = 0
    r.start.infrastructure.d = 0
    r.start.buildings.c = []
    edit(r)
  })
const rules = twoProvinces()
/** North (the player) at war with south, declared without a claim; no armies; 500 gold. */
function atWar(r: GameRules = rules): GameState {
  let s = withPower(withRelation(newGame(r, 1, 'north'), 'north', 'south', 20), 'north', 100)
  s = setStock(onlyArmies(s, []), 'north', 'gold', fixed(500))
  return declareWar(s, r, 'north', 'south')
}
const occupy = (s: GameState, ...keys: string[]) =>
  keys.reduce((x, k) => withProvince(x, k, { occupier: 'north' }), s)
const withBattles = (s: GameState, points: number): GameState => ({
  ...s,
  war: { ...s.war, wars: [{ ...s.war.wars[0]!, battles: fixed(points) }] },
})
const stalemate = (s: GameState, r: GameRules = rules): GameState => ({
  ...s,
  war: {
    ...s.war,
    wars: [{ ...s.war.wars[0]!, calm: { points: 0, since: s.day - monthsToDays(r, 5 * 12) } }],
  },
})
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
const offer = (provinces: string[], terms: PeaceTermId[] = []) => ({
  war: 'war-1',
  provinces,
  terms,
})
const peace = (provinces: string[], terms: PeaceTermId[] = []): Command => ({
  type: 'offerPeace',
  war: 'war-1',
  provinces,
  terms,
})
function refusal(s: GameState, command: Command, r: GameRules = rules) {
  const result = applyCommand(s, r, 'north', command)
  return result.ok ? null : result.refusal
}
function signed(s: GameState, command: Command, r: GameRules = rules): GameState {
  const result = applyCommand(s, r, 'north', command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

test('peace with terms or provinces opens at 50 war points or after a stalemate; white peace at any time', () => {
  expect(refusal(newGame(rules, 1, 'north'), peace([]))?.reason).toBe('ui.war.refusal.noWar')
  const s = occupy(atWar(), 'd') // 20 points
  expect(refusal(s, peace([], ['returnCaptives']))).toEqual({
    reason: 'ui.war.refusal.notOpen',
    params: { points: '50', support: '50' },
  })
  expect(refusal(s, peace([]))).toBeNull()
  expect(refusal(withBattles(s, 30), peace([], ['reparations']))).toBeNull()
  expect(refusal(stalemate(s), peace([], ['returnCaptives']))).toBeNull()
})

test("terms also open when the enemy leader's war support is 50 or lower", () => {
  const s = occupy(atWar(), 'd') // 20 points
  expect(refusal(withSupport(s, 'south', 51), peace([], ['reparations']))).toEqual({
    reason: 'ui.war.refusal.notOpen',
    params: { points: '50', support: '50' },
  })
  expect(refusal(withSupport(s, 'south', 50), peace([], ['reparations']))).toBeNull()
})

test('their low war support adds (100 − support) ÷ 4', () => {
  const s = occupy(atWar(), 'd')
  const factor = (x: GameState) =>
    peaceAnswer(x, rules, 'north', offer([])).factors.find((f) => f.factor === 'lowSupport')
  expect(factor(withSupport(s, 'south', 20))?.value).toBe(fixed(20))
  expect(factor(s)).toBeUndefined()
  // A war of ten years at full support has no other factor for time.
  const war = s.war.wars[0]!
  const old = { ...s, war: { ...s.war, wars: [{ ...war, since: s.day - 10 * 365 }] } }
  expect(peaceAnswer(old, rules, 'north', offer([])).factors.map((f) => f.factor)).toEqual([
    'warPoints',
    'terms',
    'armiesStand',
  ])
})

test("an offer costs its provinces' values and its terms; it may not cost more than the war points held", () => {
  // One north levy against no southern soldiers: their armies don't stand, so cost is all that counts.
  const s = addArmy(occupy(atWar(), 'd'), rules, 'army-1', 'north', 'a', ['levy'])
  // d is worth 20 and costs twice that.
  expect(offerCost(s, rules, offer(['d'], ['reparations', 'humiliation']))).toBe(fixed(70))
  expect(offerCost(s, rules, offer([], ['guaranteedTrade', 'returnCaptives']))).toBe(fixed(10))
  // 20 occupied + 60 from battles = 80: d and all three terms cost exactly 80.
  const all = peace(['d'], ['reparations', 'guaranteedTrade', 'humiliation'])
  expect(refusal(withBattles(s, 60), all)).toBeNull()
  expect(refusal(withBattles(s, 59), all)?.reason).toBe('ui.war.refusal.tooDear')
})

test('taking a province costs twice its value', () => {
  const s = occupy(atWar(), 'd')
  const war = s.war.wars[0]!
  expect(provinceCost(s, rules, war, 'd')).toBe(2 * provinceValue(s, rules, war, 'd'))
  expect(offerCost(s, rules, offer(['d'], ['humiliation']))).toBe(
    2 * provinceValue(s, rules, war, 'd') + fixed(15),
  )
})

test('the enemy accepts when war points − cost + factors ≥ 0, showing each factor', () => {
  let s = occupy(atWar(), 'c') // 80 points, their capital held
  const plain = peaceAnswer(s, rules, 'north', offer([], ['reparations']))
  expect(plain.factors).toEqual([
    { factor: 'warPoints', value: fixed(80) },
    { factor: 'terms', value: -fixed(15) },
    { factor: 'armiesStand', value: -fixed(10) },
    { factor: 'capitalHeld', value: fixed(10) },
  ])
  expect(plain).toMatchObject({ total: fixed(65), accepts: true, how: 'factors' })
  // North's 4 levies against south's 1: their armies no longer stand.
  s = addArmy(
    addArmy(s, rules, 'army-1', 'north', 'a', ['levy', 'levy', 'levy', 'levy']),
    rules,
    'army-2',
    'south',
    'c',
    ['levy'],
  )
  const beaten = peaceAnswer(s, rules, 'north', offer([], ['reparations']))
  expect(beaten.factors.map((f) => f.factor)).toEqual(['warPoints', 'terms', 'capitalHeld'])
  expect(beaten.soldiers).toEqual({ ours: fixed(4000), theirs: fixed(1000) })
  // Reparations at 20: 50 from battles, nothing held, no armies on either side: 50 − 45 − 10 = −5.
  const dear = twoProvinces((x) => {
    x.military.war.terms.reparations.cost = fixed(20)
  })
  const short = withBattles(atWar(dear), 50)
  const answer = peaceAnswer(
    short,
    dear,
    'north',
    offer([], ['reparations', 'guaranteedTrade', 'humiliation']),
  )
  expect(answer).toMatchObject({ total: -fixed(5), accepts: false })
  expect(
    refusal(short, peace([], ['reparations', 'guaranteedTrade', 'humiliation']), dear),
  ).toEqual({
    reason: 'ui.war.refusal.wontAccept',
    params: { total: '-5' },
  })
})

test('at 100 war points the enemy accepts any offer up to 100', () => {
  const r = twoProvinces((x) => {
    x.military.war.terms.humiliation.cost = fixed(74)
  })
  // 100 points from battles, nothing held. Every term costs 99; 100 − 99 − 10 = −9, but they capitulate.
  const s = withBattles(atWar(r), 100)
  const terms: PeaceTermId[] = ['reparations', 'guaranteedTrade', 'humiliation']
  expect(peaceAnswer(s, r, 'north', offer([], terms))).toMatchObject({
    total: -fixed(9),
    accepts: true,
    how: 'capitulation',
  })
  expect(refusal(s, peace([], terms), r)).toBeNull()
  // At 99 they don't: 99 − 99 − 10 = −10.
  expect(refusal(withBattles(s, 99), peace([], terms), r)).toEqual({
    reason: 'ui.war.refusal.wontAccept',
    params: { total: '-10' },
  })
})

test('peace with no terms is accepted after a stalemate', () => {
  const s = stalemate(atWar())
  expect(peaceAnswer(s, rules, 'north', offer([]))).toMatchObject({
    accepts: true,
    how: 'stalemate',
  })
  expect(peaceAnswer(s, rules, 'north', offer([], ['returnCaptives']))).toMatchObject({
    accepts: true,
  })
  expect(refusal(s, peace([], ['reparations']))?.reason).toBe('ui.war.refusal.tooDear')
  expect(signed(s, peace([])).war.wars).toEqual([])
})

test("a country's last province can't be taken", () => {
  const both = occupy(atWar(), 'c', 'd')
  expect(takeable(both, rules, both.war.wars[0]!, 'attackers')).toEqual(['c', 'd'])
  expect(refusal(both, peace(['c', 'd']))).toEqual({
    reason: 'ui.war.refusal.lastProvince',
    params: { province: 'd' },
  })
  // With only c, south's one province is never takeable.
  const lone = occupy(atWar(testRules()), 'c')
  expect(takeable(lone, testRules(), lone.war.wars[0]!, 'attackers')).toEqual([])
  expect(refusal(lone, peace(['c']), testRules())).toEqual({
    reason: 'ui.war.refusal.notTakeable',
    params: { province: 'c' },
  })
  // Nor one the player's side doesn't hold.
  expect(refusal(withBattles(atWar(), 60), peace(['d']))?.params).toEqual({ province: 'd' })
})

test("taken provinces become the player's, non-core; other occupations end", () => {
  const s = signed(occupy(atWar(), 'c', 'd'), peace(['d']))
  expect(s.provinces.d!.owner).toBe('north')
  expect(isCore(s, 'd')).toBe(false)
  expect(s.provinces.c!.occupier).toBeNull()
  expect(s.provinces.c!.owner).toBe('south')
  expect(s.war.wars).toEqual([])
  expect(s.countries.north!.pending).toContainEqual(
    expect.objectContaining({ notice: 'peace', country: 'north', provinces: ['d'], terms: [] }),
  )
})

test("peace ends the sides' battles and sieges and sends the player's armies home", () => {
  let s = occupy(atWar(), 'c')
  s = addArmy(s, rules, 'army-1', 'north', 'c', ['levy'])
  s = addArmy(s, rules, 'army-2', 'north', 'd', ['levy'])
  s = addArmy(s, rules, 'army-3', 'south', 'd', ['levy'])
  s = addBattle(s, ['army-2'], ['army-3'])
  s = withProvince(s, 'd', { siege: { country: 'north', days: 3 } })
  const after = makePeace(s, rules, 'north', offer([]))
  expect(after.military.battles).toEqual({})
  expect(after.provinces.d!.siege).toBeNull()
  // c and d are south's again: north's armies go to its nearest own province, a.
  expect(after.military.armies['army-1']!.province).toBe('a')
  expect(after.military.armies['army-2']!.province).toBe('a')
  expect(after.military.armies['army-3']!.province).toBe('d')
})

test("reparations pay 10% of the payer's tax to the player each month for 4 years, on both ledgers", () => {
  const s = signed(withBattles(atWar(), 60), peace([], ['reparations']))
  const until = s.day + monthsToDays(rules, 4 * 12)
  expect(s.war.terms).toEqual([{ kind: 'reparations', from: 'south', to: 'north', until }])
  const first = advanceDay({ ...onNextFirst(s, rules), day: onNextFirst(s, rules).day - 1 }, rules)
  // Paid as the month closes, from that month's tax, so it shows on the ledger of the month it pays for.
  const tax = first.countries.south!.lastMonth!.gold.tax
  const paid = mul(tax, percent(10))
  expect(paid).toBeGreaterThan(0)
  expect(first.countries.south!.lastMonth!.gold.reparations).toBe(-paid)
  expect(first.countries.north!.lastMonth!.gold.reparations).toBe(paid)
  // Received by the payee; the payer's payment takes nothing from what it received.
  const north = first.countries.north!.lastMonth!
  expect(north.goldIn).toBe(north.gold.tax + paid)
  expect(first.countries.south!.lastMonth!.goldIn).toBe(tax)
  expect(first.countries.north!.month.gold.reparations).toBe(0)
  // After 4 years the term is gone and nothing is paid.
  const late = payReparations({ ...first, day: until }, rules)
  expect(late.war.terms).toEqual([])
  expect(late.countries.north!.stock.gold).toBe(first.countries.north!.stock.gold)
})

test("guaranteed trade lets the player's routes run whatever the relationship, for 4 years", () => {
  const s = signed(withBattles(atWar(), 60), peace([], ['guaranteedTrade']))
  // War left the relationship at 0, below what trade needs.
  expect(routeBlock(s, rules, 'north', 'south')).toBeNull()
  const after = { ...s, war: { ...s.war, terms: [] } }
  expect(routeBlock(after, rules, 'north', 'south')).toBe('refuses')
  // Only the player's routes to the beaten leader.
  expect(routeBlock(s, rules, 'south', 'north')).toBe('refuses')
})

test('humiliation is −20 stability target for 4 years; the no-claim penalty ends', () => {
  const before = withBattles(atWar(), 60)
  expect(before.countries.north!.modifiers.some((m) => m.source === 'warNoClaim')).toBe(true)
  const s = signed(before, peace([], ['humiliation']))
  expect(s.countries.north!.modifiers.some((m) => m.source === 'warNoClaim')).toBe(false)
  expect(s.countries.south!.modifiers).toContainEqual({
    from: 'military',
    source: 'humiliated',
    kind: 'stabilityTarget',
    amount: -fixed(20),
    province: null,
    until: s.day + monthsToDays(rules, 4 * 12),
  })
})

test('returning captured commanders frees them for 10 gold × their points each; captives not returned are lost', () => {
  let s = addCommander(withBattles(atWar(), 60), 'north', 'cmd-1', 2, 3)
  const commander = s.military.commanders.north!.find((c) => c.id === 'cmd-1')!
  s = {
    ...s,
    military: { ...s.military, commanders: { ...s.military.commanders, north: [] } },
    war: {
      ...s.war,
      wars: [{ ...s.war.wars[0]!, captives: [{ ...commander, country: 'north' }] }],
    },
  }
  const freed = signed(s, peace([], ['returnCaptives']))
  expect(freed.military.commanders.north).toEqual([commander])
  expect(freed.countries.north!.stock.gold).toBe(fixed(450))
  expect(freed.countries.north!.month.gold.ransom).toBe(-fixed(50))
  const lost = signed(s, peace([]))
  expect(lost.military.commanders.north).toEqual([])
  expect(
    refusal(setStock(s, 'north', 'gold', fixed(49)), peace([], ['returnCaptives']))?.reason,
  ).toBe('ui.war.refusal.gold')
})

test("the war's claims end with it", () => {
  const r = twoProvinces((x) => {
    x.countries.push('east')
  })
  let s = withBattles(atWar(r), 60)
  s = withClaim(withClaim(s, 'north', 'south', s.day + 1000), 'north', 'east', s.day + 1000)
  const after = signed(s, peace([]), r)
  expect(after.war.claims).toEqual([{ country: 'north', on: 'east', until: s.day + 1000 }])
  expect(hasTreaty(after, r, 'alliance', 'north', 'south')).toBe(false)
})

test('armies of any size weigh in the answer', () => {
  let s = addArmy(atWar(), rules, 'army-1', 'north', 'a', Array<string>(60).fill('levy'))
  s = addArmy(s, rules, 'army-2', 'south', 'c', Array<string>(40).fill('levy'))
  const answer = peaceAnswer(s, rules, 'north', offer([]))
  expect(answer.soldiers).toEqual({ ours: fixed(60_000), theirs: fixed(40_000) })
  expect(answer.factors.map((f) => f.factor)).toContain('armiesStand')
})

test('a second peace with the same terms renews them rather than adding them up', () => {
  const terms: PeaceTermId[] = ['reparations', 'guaranteedTrade', 'humiliation']
  const once = signed(withBattles(atWar(), 60), peace([], terms))
  const later = { ...once, day: once.day + 30 }
  const again = withBattles(declareWar(later, rules, 'north', 'south'), 60)
  const twice = signed(again, { ...peace([], terms), war: 'war-2' } as Command)
  const until = twice.day + monthsToDays(rules, 4 * 12)
  expect(twice.war.terms).toEqual([
    { kind: 'reparations', from: 'south', to: 'north', until },
    { kind: 'guaranteedTrade', from: 'south', to: 'north', until },
  ])
  const humiliated = twice.countries.south!.modifiers.filter((m) => m.source === 'humiliated')
  expect(humiliated).toEqual([expect.objectContaining({ until })])
})

/** North keeps slaves as `faction`, with `conquest` for its faction and a rigidity meter at 60. */
const slaveKeeping = (conquest: GameRules['factions']['slaves']['conquest']) => {
  const r = withFaction(rules, 'north', 'masters', [
    { ...MOOD_METER, id: 'rigidity', start: fixed(60) },
  ])
  return {
    ...r,
    factions: {
      ...r.factions,
      slaves: { ...r.factions.slaves, factions: ['masters'], conquest },
    },
  }
}

test("a conquering faction enslaves its share of a conquered province's free people", () => {
  const r = slaveKeeping([{ faction: 'masters', share: percent(30) }])
  const after = makePeace(occupy(atWar(r), 'd'), r, 'north', offer(['d']))
  expect(after.provinces.d).toMatchObject({ owner: 'north', population: 150_000, slaves: 45_000 })
})

test("a caste faction enslaves its rigidity's share", () => {
  const r = slaveKeeping([{ faction: 'masters', meter: 'rigidity', perPoint: percent(0.2) }])
  const after = makePeace(occupy(atWar(r), 'd'), r, 'north', offer(['d']))
  expect(after.provinces.d!.slaves).toBe(18_000)
})

test('a country whose faction keeps no slaves enslaves nobody', () => {
  const after = makePeace(occupy(atWar(), 'd'), rules, 'north', offer(['d']))
  expect(after.provinces.d!.slaves).toBe(0)
})

test('a province freed on its way out is enslaved again on its way back', () => {
  const r = slaveKeeping([{ faction: 'masters', share: percent(30) }])
  // North's d with 40,000 slaves, ceded to south: all freed.
  let s = withProvince(atWar(r), 'd', { owner: 'north', slaves: 40_000 })
  s = cedeProvince(s, r, 'd', 'south')
  expect(s.provinces.d).toMatchObject({ population: 150_000, slaves: 0 })
  const back = makePeace(occupy(s, 'd'), r, 'north', offer(['d']))
  expect(back.provinces.d!.slaves).toBe(45_000)
})

/** North (the player), south (c), east (d, its capital) and west (e, its capital); 500 gold, no armies. */
const four = withEast((r) => {
  r.start.owners.d = 'east'
  r.start.capitals.east = 'd'
  r.countries.push('west')
  r.military.countryRoster.west = 'test'
  r.dynasty.realms.west = { government: 'empire', culture: 'test' }
  r.start.dynasties.west = JSON.parse(JSON.stringify(r.start.dynasties.east)) as never
  r.start.owners.e = 'west'
  r.start.capitals.west = 'e'
})
const begin = () => setStock(onlyArmies(newGame(four, 1, 'north'), []), 'north', 'gold', fixed(500))
function refusalOf(s: GameState, r: GameRules, country: string, command: Command) {
  const result = applyCommand(s, r, country, command)
  return result.ok ? null : result.refusal
}

test('the defender may offer peace, taking what its side occupies', () => {
  // Between two AIs (no player), so the offer is answered at once rather than asked.
  const s = { ...withBattles(withProvince(atWar(), 'b', { occupier: 'south' }), -40), player: null }
  const result = applyCommand(s, rules, 'south', peace(['b']))
  if (!result.ok) throw new Error(result.refusal.reason)
  expect(result.state.provinces.b!.owner).toBe('south')
  expect(result.state.war.wars).toEqual([])
})

/** North at war with south, south ahead by 30, north's army standing so armiesStand doesn't count. */
const behind = () => addArmy(withBattles(atWar(), -30), rules, 'army-1', 'north', 'a', ['levy'])

test('white peace may always be offered, and is answered by the factors', () => {
  const s = behind()
  // Under 50 points, yet offered: south, ahead by 30, won't accept.
  expect(refusal(s, peace([]))).toEqual({
    reason: 'ui.war.refusal.wontAccept',
    params: { total: '-30' },
  })
  expect(peaceAnswer(s, rules, 'north', offer([])).accepts).toBe(false)
  // A province or a term still needs the war open.
  expect(refusal(s, peace([], ['humiliation']))?.reason).toBe('ui.war.refusal.notOpen')
})

test('a non-leader leaves with a separate peace unless the other side holds its land', () => {
  let s = withWar(begin(), ['north', 'west'], ['south', 'east'])
  s = addArmy(withProvince(s, 'c', { occupier: 'west' }), four, 'army-1', 'west', 'c', ['levy'])
  const leave: Command = { type: 'separatePeace', war: 'war-1' }
  const result = applyCommand(s, four, 'west', leave)
  if (!result.ok) throw new Error(result.refusal.reason)
  const after = result.state
  expect(after.war.wars[0]!.sides).toEqual({ attackers: ['north'], defenders: ['south', 'east'] })
  expect(after.provinces.c!.occupier).toBeNull()
  expect(after.military.armies['army-1']!.province).toBe('e')
  expect(truceBetween(after, 'west', 'south')).not.toBeNull()
  expect(truceBetween(after, 'west', 'east')).not.toBeNull()
  expect(truceBetween(after, 'west', 'north')).toBeNull()
  // East, holding none of its own land lost, may leave too; a leader may not; west may not while held.
  expect(refusalOf(s, four, 'east', leave)).toBeNull()
  expect(refusalOf(s, four, 'north', leave)?.reason).toBe('ui.war.refusal.leader')
  const held = withProvince(s, 'e', { occupier: 'east' })
  expect(refusalOf(held, four, 'west', leave)?.reason).toBe('ui.war.refusal.holdsOut')
  expect(refusalOf(s, four, 'west', { type: 'separatePeace', war: 'war-9' })?.reason).toBe(
    'ui.war.refusal.noWar',
  )
})

test('a separate peace takes the leaver out of a battle it shares with an ally still at war', () => {
  let s = withWar(begin(), ['north', 'west'], ['south', 'east'])
  s = addArmy(s, four, 'army-1', 'north', 'c', ['knight'])
  s = addArmy(s, four, 'army-2', 'west', 'c', ['levy'])
  s = addArmy(s, four, 'army-3', 'south', 'c', ['knight'])
  s = addArmy(s, four, 'army-4', 'west', 'c', ['levy'])
  s = addBattle(s, ['army-1', 'army-2'], ['army-3'], {
    joining: [{ army: 'army-4', side: 'attacker' }],
  })
  const north = s.military.armies['army-1']!.regiments[0]!.soldiers
  const result = applyCommand(s, four, 'west', { type: 'separatePeace', war: 'war-1' })
  if (!result.ok) throw new Error(result.refusal.reason)
  const battle = result.state.military.battles['battle-1']!
  // North fights on alone against south; west's armies leave the battle and go home.
  expect(battle.attacker.armies).toEqual(['army-1'])
  expect(battle.attacker.start).toBe(north)
  expect(battle.attacker.brought).toEqual({ north })
  expect(battle.joining).toEqual([])
  expect(result.state.military.armies['army-2']!.province).toBe('e')
  expect(result.state.military.armies['army-4']!.province).toBe('e')
})

test('the no-claim penalty counts once for each war declared without a claim', () => {
  const noClaim = (g: GameState) =>
    g.countries
      .north!.modifiers.filter((m) => m.source === 'warNoClaim')
      .reduce((sum, m) => sum + m.amount, 0)
  const each = four.military.war.declare.noClaimStability
  let s = withPower(withRelation(begin(), 'north', 'south', 20), 'north', 100)
  s = declareWar(s, four, 'north', 'south')
  s = declareWar(withRelation(s, 'north', 'east', 20), four, 'north', 'east')
  expect(s.war.wars).toHaveLength(2)
  expect(noClaim(s)).toBe(2 * each)
  // Peace in one leaves the other's penalty; peace in both ends it.
  const one = makePeace(s, four, 'north', { war: 'war-1', provinces: [], terms: [] })
  expect(noClaim(one)).toBe(each)
  const both = makePeace(one, four, 'north', { war: 'war-2', provinces: [], terms: [] })
  expect(noClaim(both)).toBe(0)
})

test('a country in two wars making peace in one keeps the other', () => {
  let s = withWar(withWar(begin(), ['north'], ['south']), ['north'], ['east'])
  s = withProvince(withProvince(s, 'c', { occupier: 'north' }), 'd', { occupier: 'north' })
  const after = makePeace(s, four, 'north', { war: 'war-1', provinces: [], terms: [] })
  expect(warById(after, 'war-1')).toBeNull()
  expect(warById(after, 'war-2')).not.toBeNull()
  expect(after.provinces.c!.occupier).toBeNull()
  expect(after.provinces.d!.occupier).toBe('north')
})

test('a war whose leader has no land left ends in white peace', () => {
  const s = withWar(begin(), ['north'], ['west'])
  expect(endWarsWithoutLand(s, four)).toBe(s)
  const noLand = cedeProvince(s, four, 'e', 'north')
  const after = endWarsWithoutLand(noLand, four)
  expect(after.war.wars).toEqual([])
  expect(truceBetween(after, 'north', 'west')).not.toBeNull()
  // The game does so on the 1st.
  const eve = { ...noLand, day: onNextFirst(noLand, four).day - 1 }
  expect(advanceDay(eve, four).war.wars).toEqual([])
  expect(advanceDay({ ...eve, day: eve.day - 1 }, four).war.wars).toHaveLength(1)
})

test("a country's captured commander comes home to it when ransomed", () => {
  const s0 = setStock(atWar(), 'south', 'gold', fixed(500))
  const captive = {
    id: 'commander-90',
    given: 'aldo',
    family: 'venn',
    offense: 2,
    defense: 2,
    born: 0,
  }
  const war = { ...s0.war.wars[0]!, captives: [{ ...captive, country: 'south' }] }
  const s = { ...s0, war: { ...s0.war, wars: [war] } }
  const after = makePeace(s, rules, 'south', offer([], ['returnCaptives']))
  expect(after.military.commanders.south?.map((c) => c.id)).toEqual([captive.id])
  expect(after.countries.south!.stock.gold).toBe(fixed(500) - fixed(40))
})

test('Slave Economy: a conquest pays 1 gold per 1,000 people enslaved', () => {
  const masters = slaveKeeping([{ faction: 'masters', share: percent(50) }])
  const r = withHeritage(masters, 'north', [
    { stat: 'slaves.conquestGold', amount: fixed(1), regions: null },
  ])
  const free = withProvince(occupy(atWar(r), 'd'), 'd', { population: 40_000, slaves: 0 })
  const gold = free.countries.north!.stock.gold
  const after = makePeace(free, r, 'north', offer(['d']))
  expect(after.provinces.d).toMatchObject({ population: 40_000, slaves: 20_000 })
  expect(after.countries.north!.stock.gold - gold).toBe(fixed(20))
  expect(after.countries.north!.month.gold.newSlaves).toBe(fixed(20))
  // A province already all slaves takes no new ones, and pays nothing.
  const enslaved = withProvince(occupy(atWar(r), 'd'), 'd', { population: 40_000, slaves: 40_000 })
  const none = makePeace(enslaved, r, 'north', offer(['d']))
  expect(none.countries.north!.month.gold.newSlaves).toBe(0)
  // Without the heritage the slaves come, but no gold.
  const plain = makePeace(free, masters, 'north', offer(['d']))
  expect(plain.provinces.d!.slaves).toBe(20_000)
  expect(plain.countries.north!.month.gold.newSlaves).toBe(0)
  expect(plain.countries.north!.stock.gold).toBe(gold)
})
