import { expect, test } from 'vitest'
import {
  cedeProvince,
  declareWar,
  fixed,
  percent,
  hasClaim,
  hasTreaty,
  monthsToDays,
  newGame,
  PIRATES,
  relationOf,
  wholePoints,
} from '../sim'
import {
  addFleet,
  runDays,
  setStock,
  testRules,
  withColonies,
  withEast,
  withJobs,
  withSeaLane,
  withShipyard,
  withRules,
} from '../sim/test-rules'
import { advanceDay, applyCommand } from '../sim'
import {
  aiAtStart,
  e2eRules,
  withAi,
  inRevolt,
  installE2EGameHook,
  installE2EHook,
  type E2EGameHook,
  type E2EHook,
  withBattlePoints,
  withClaimOn,
  withRelationTo,
  withShipsDue,
  withSiteDue,
  withBrokenAway,
  withStock,
  withResearchPool,
  withProjectFinished,
  withBuilding,
  withWarOn,
  withAllianceTo,
  withDeclared,
  withProposal,
  withoutOthersIn,
  routeZonesTo,
  withPirates,
  withoutLand,
  atYearEnd,
  integrableNow,
  integrationDue,
} from './e2e-hook'

const camera = () => ({ zoom: 1, centerX: 2, centerY: 3 })
const hoveredProvince = () => null
const counterAt = () => null
const provinceCentre = () => null

test('the hook is installed in e2e builds and removed by the returned function', () => {
  const remove = installE2EHook({ camera, hoveredProvince, counterAt, provinceCentre }, 'e2e')
  expect((globalThis as { __e2e?: E2EHook }).__e2e?.camera()).toEqual({
    zoom: 1,
    centerX: 2,
    centerY: 3,
  })
  remove()
  expect('__e2e' in globalThis).toBe(false)
})

test('the hook is never installed in production builds', () => {
  const remove = installE2EHook(
    { camera, hoveredProvince, counterAt, provinceCentre },
    'production',
  )
  expect('__e2e' in globalThis).toBe(false)
  remove()
})

test('the hook is not installed in unit tests by default', () => {
  installE2EHook({ camera, hoveredProvince, counterAt, provinceCentre })
  expect('__e2e' in globalThis).toBe(false)
})

test('the game hook is installed in e2e builds only', () => {
  const fired: [string, string | null][] = []
  const hook = {
    fireEvent: (event: string, province: string | null) => fired.push([event, province]),
    revolt: (province: string) => fired.push(['revolt', province]),
    relation: () => {},
    claim: () => {},
    battlePoints: () => {},
    finishShips: () => {},
    stock: () => {},
    pirates: () => {},
    clearZone: () => {},
    routeZones: () => [],
    war: () => {},
    researchPool: () => {},
    finishResearch: () => {},
    building: () => {},
    finishSite: () => {},
    setAi: () => {},
    alliance: () => {},
    declare: () => {},
    propose: () => {},
    fall: () => {},
    yearEnd: () => {},
    cede: () => {},
    breakAway: () => {},
    integrableNow: () => {},
    finishIntegration: () => {},
  }
  const remove = installE2EGameHook(hook, 'e2e')
  ;(globalThis as { __e2eGame?: E2EGameHook }).__e2eGame!.fireEvent('famine', 'kivela')
  ;(globalThis as { __e2eGame?: E2EGameHook }).__e2eGame!.revolt('kivela')
  expect(fired).toEqual([
    ['famine', 'kivela'],
    ['revolt', 'kivela'],
  ])
  remove()
  expect('__e2eGame' in globalThis).toBe(false)
  installE2EGameHook(hook, 'production')
  expect('__e2eGame' in globalThis).toBe(false)
})

test('a new game has the AI on, but in e2e builds, where a test turns it on through the hook', () => {
  expect(aiAtStart('production')).toBe(true)
  expect(aiAtStart('e2e')).toBe(false)
  expect(aiAtStart()).toBe(true)
  const off = newGame(testRules(), 1, 'north')
  expect(withAi(off, true).ai).toBe(true)
  expect(withAi(withAi(off, true), false).ai).toBe(false)
})

test('e2e builds roll no events of their own, so a test meets only the events it fires', () => {
  const rules = testRules()
  expect(e2eRules(rules, 'e2e').events.oneInDays).toBeGreaterThanOrEqual(1e15)
  expect(e2eRules(rules, 'e2e').events.events).toEqual(rules.events.events)
  expect(e2eRules(rules, 'production')).toBe(rules)
  expect(e2eRules(rules)).toBe(rules)
})

test('e2e rules silence every named roll', () => {
  const rules = withRules((r) => {
    r.events.rolls = { club: { oneInDays: 100 }, guild: { oneInDays: 50 } }
  })
  const rolls = e2eRules(rules, 'e2e').events.rolls
  expect(Object.keys(rolls)).toEqual(['club', 'guild'])
  for (const roll of Object.values(rolls)) expect(roll.oneInDays).toBeGreaterThanOrEqual(1e15)
})

test('e2e builds schedule no yearly events: the Council never holds a test that runs the clock', () => {
  const base = testRules()
  const event = base.events.events[0]!
  const rules = {
    ...base,
    events: { ...base.events, events: [{ ...event, yearly: true as const, weight: 0 }] },
  }
  const e2e = e2eRules(rules, 'e2e')
  // The event is still there for a test to fire through the hook; it is just never scheduled.
  expect(e2e.events.events.map((e) => e.id)).toEqual([event.id])
  expect(e2e.events.events.some((e) => e.yearly)).toBe(false)
  expect(newGame(e2e, 1, 'north').countries.north!.yearly).toEqual({})
  expect(Object.keys(newGame(rules, 1, 'north').countries.north!.yearly)).toEqual([event.id])
  expect(e2eRules(rules, 'production').events.events[0]!.yearly).toBe(true)
})

test('e2e rules have no deaths or births', () => {
  const rules = e2eRules(testRules(), 'e2e')
  expect(rules.dynasty.death.every((band) => band.chance === 0)).toBe(true)
  expect(rules.dynasty.death.map((band) => band.from)).toEqual(
    testRules().dynasty.death.map((band) => band.from),
  )
  expect(rules.dynasty.childDeath).toBe(0)
  expect(rules.dynasty.birth.chance).toBe(0)
  // Production rules keep them.
  expect(e2eRules(testRules(), 'production').dynasty.birth.chance).toBe(
    testRules().dynasty.birth.chance,
  )
})

test("the revolt hook puts one of the player's provinces in revolt, held as an event's revolt is", () => {
  const rules = testRules()
  const g = newGame(rules, 1, 'north')
  const key = rules.provinces.find((p) => rules.start.owners[p.key] === 'north')!.key
  const after = inRevolt(g, rules, key, 'test_province')
  expect(after.provinces[key]!.revolt).toBe(true)
  expect(g.provinces[key]!.revolt).toBe(false)
  expect(after.countries.north!.modifiers).toContainEqual(
    expect.objectContaining({ province: key, holdsRevolt: true }),
  )
  // The event's hold keeps it in revolt past the next 1st, whatever the province's stability.
  expect(runDays(after, 40, rules).provinces[key]!.revolt).toBe(true)
  expect(inRevolt(g, rules, 'nowhere', 'test_province')).toBe(g)
})

test('the war hooks set a relationship, grant a claim and add battle points', () => {
  const rules = testRules()
  const g = newGame(rules, 1, 'north')
  const related = withRelationTo(g, 'north', 'south', 10)
  expect(wholePoints(relationOf(related, 'north', 'south'))).toBe(10)
  const claimed = withClaimOn(g, rules, 'north', 'south')
  expect(hasClaim(claimed, rules, 'north', 'south')).toBe(true)
  expect(claimed.war.claims.at(-1)!.until).toBe(g.day + monthsToDays(rules, 5 * 12))
  const war = declareWar(g, rules, 'north', 'south')
  expect(withBattlePoints(war, 60).war.wars[0]!.battles).toBe(fixed(60))
  // At peace there are no battle points to set.
  expect(withBattlePoints(g, 60)).toBe(g)
})

test('the war hook puts the player at war with a country, once', () => {
  const rules = testRules()
  const g = newGame(rules, 1, 'north')
  const war = withWarOn(g, rules, 'north', 'south')
  expect(war.war.wars[0]?.sides.attackers).toContain('north')
  expect(war.war.wars[0]?.sides.defenders).toContain('south')
  expect(withWarOn(war, rules, 'north', 'south')).toBe(war)
})

test("an ally's declaration asks the player to join; the hooks sign the alliance and declare", () => {
  // North allied with south; south declares on east.
  const rules = withEast((x) => (x.start.owners.e = 'east'))
  const g = withAllianceTo(newGame(rules, 1, 'north'), rules, 'north', 'south')
  expect(hasTreaty(g, rules, 'alliance', 'north', 'south')).toBe(true)
  const war = withDeclared(g, rules, 'south', 'east')
  expect(war.war.wars[0]?.sides.attackers).toEqual(['south'])
  expect(war.countries.north!.pending.at(-1)).toMatchObject({
    kind: 'ask',
    ask: { kind: 'callToArms', caller: 'south' },
  })
  expect(withDeclared(war, rules, 'south', 'east')).toBe(war)
})

test('the proposal hook has a country propose a treaty to the player, its embassy signed first', () => {
  const rules = testRules()
  const g = withRelationTo(newGame(rules, 1, 'north'), 'north', 'south', 100)
  const asked = withProposal(g, rules, 'north', 'south', 'nonAggression')
  expect(asked.countries.north!.pending.at(-1)).toMatchObject({
    kind: 'ask',
    ask: { kind: 'treaty', from: 'south', treaty: 'nonAggression' },
  })
  expect(hasTreaty(asked, rules, 'embassy', 'south', 'north')).toBe(true)
})

test("the ships hook makes every one of the player's ship orders due tomorrow", () => {
  const rules = testRules()
  const s = setStock(
    setStock(withShipyard(newGame(rules, 1, 'north'), 'e'), 'north', 'gold', fixed(500)),
    'north',
    'goods',
    fixed(500),
  )
  const placed = applyCommand(s, rules, 'north', {
    type: 'buildShip',
    province: 'e',
    ship: 'caravel',
  })
  if (!placed.ok) throw new Error(placed.refusal.reason)
  const due = withShipsDue(placed.state, 'north')
  expect(due.navy.orders.map((o) => o.daysLeft)).toEqual([1])
})

test("withStock sets one of the player's stocks", () => {
  const state = newGame(testRules(), 1, 'north')
  const stocked = withStock(state, 'north', 'equipment', 40)
  expect(stocked.countries.north!.stock.equipment).toBe(fixed(40))
  expect(stocked.countries.north!.stock.gold).toBe(state.countries.north!.stock.gold)
})

test('e2e builds spawn no pirates of their own', () => {
  const rules = testRules()
  expect(e2eRules(rules, 'e2e').navy.pirates.spawnChance).toBe(0)
  expect(e2eRules(rules, 'e2e').navy.pirates.sizes).toBe(rules.navy.pirates.sizes)
  expect(e2eRules(rules, 'production').navy.pirates.spawnChance).toBe(
    rules.navy.pirates.spawnChance,
  )
})

test('the pirates hook places a pirate fleet, and the route hook names the sea zones', () => {
  const rules = withSeaLane()
  const s = newGame(rules, 1, 'north')
  const placed = withPirates(s, rules, 'north_deep', 3)
  const pirates = Object.values(placed.navy.fleets).filter((f) => f.country === PIRATES)
  expect(pirates.map((f) => [f.place, f.ships.length])).toEqual([['north_deep', 3]])
  // An unknown zone places nothing.
  expect(withPirates(s, rules, 'nowhere', 3)).toBe(s)
  expect(routeZonesTo(s, rules, 'north', 'south')).toEqual(['north_sea', 'north_deep', 'south_sea'])
  // Without the sea lane the route goes by land: no zones.
  const land = testRules()
  expect(routeZonesTo(newGame(land, 1, 'north'), land, 'north', 'south')).toEqual([])
})

test("clearing a zone takes other countries' fleets out of it, the player's stay", () => {
  const rules = withSeaLane()
  let s = newGame(rules, 1, 'north')
  s = addFleet(s, rules, 'fleet-8', 'south', 'north_deep', ['caravel'])
  s = addFleet(s, rules, 'fleet-9', 'north', 'north_deep', ['caravel'])
  s = addFleet(s, rules, 'fleet-10', 'south', 'south_sea', ['caravel'])
  const cleared = withoutOthersIn(s, 'north_deep', 'north')
  expect(Object.keys(cleared.navy.fleets).sort()).toEqual(
    Object.keys(s.navy.fleets)
      .filter((id) => id !== 'fleet-8')
      .sort(),
  )
})

test("withResearchPool sets the player's research pool", () => {
  const state = newGame(testRules(), 1, 'north')
  expect(withResearchPool(state, 'north', 6000).research.north!.pool).toBe(fixed(6000))
  expect(withResearchPool(state, 'nobody', 6000)).toBe(state)
})

test('withBuilding adds a finished building to a province', () => {
  const state = newGame(testRules(), 1, 'north')
  const built = withBuilding(state, 'b', 'university')
  expect(built.provinces.b!.buildings).toEqual([...state.provinces.b!.buildings, 'university'])
  expect(withBuilding(state, 'nowhere', 'university')).toBe(state)
})

test('building(..., true) adds it fully staffed', () => {
  const rules = withJobs({ university: { elites: 2000 } })
  const state = newGame(rules, 1, 'north')
  const built = withBuilding(state, 'b', 'university', rules)
  expect(built.provinces.b!.staff.at(-1)).toEqual({
    lowWage: 0,
    middle: 0,
    elites: 2000,
    slaves: 0,
  })
  // Without rules it is built empty, to hire from the 1st.
  expect(withBuilding(state, 'b', 'university').provinces.b!.staff.at(-1)).toEqual({
    lowWage: 0,
    middle: 0,
    elites: 0,
    slaves: 0,
  })
})

test('withProjectFinished adds the project and its bonuses', () => {
  const rules = testRules()
  const state = newGame(rules, 1, 'north')
  const done = withProjectFinished(state, rules, 'north', 'crop_rotation_1')
  expect(done.research.north!.finished).toContain('crop_rotation_1')
  expect(done.research.north!.bonuses['building.farm.efficiency']).toBe(percent(10))
  // Once is enough: finishing it again changes nothing.
  expect(withProjectFinished(done, rules, 'north', 'crop_rotation_1')).toBe(done)
  expect(withProjectFinished(state, rules, 'north', 'no_such_project')).toBe(state)
  expect(withProjectFinished(state, rules, 'nobody', 'crop_rotation_1')).toBe(state)
})

test('breakAway leaves the province unowned, remembering its owner', () => {
  const rules = testRules()
  const game = withBrokenAway(newGame(rules, 1, 'north'), rules, 'b')
  expect(game.provinces.b!.owner).toBeNull()
  expect(game.provinces.b!.conquest?.from).toBe('north')
})

test("withSiteDue answers an exploration at once, and brings a settling's day to tomorrow", () => {
  const rules = withColonies((r) => {
    r.factions.colonization = {
      factions: ['leon'],
      regions: ['wilds'],
      explore: { gold: fixed(30), food: fixed(10), months: 4 },
      settle: { gold: fixed(50), food: fixed(20), months: 12, manpower: 1_000 },
      harder: { terrains: [], percent: 0 },
      responses: [
        { id: 'welcome', chance: percent(50), settleTime: percent(50) },
        { id: 'resist', chance: percent(50) },
      ],
      natives: { peoplePerRegiment: 20_000 },
    }
  })
  const start = newGame(rules, 1, 'north')
  const explore = applyCommand(start, rules, 'north', { type: 'explore', province: 'g' })
  if (!explore.ok) throw new Error(explore.refusal.reason)
  const answered = withSiteDue(explore.state, rules, 'north', 'g', 'welcome')
  expect(answered.colonization.g).toMatchObject({ stage: 'explored', response: 'welcome' })
  const settle = applyCommand(answered, rules, 'north', { type: 'settle', province: 'g' })
  if (!settle.ok) throw new Error(settle.refusal.reason)
  const due = withSiteDue(settle.state, rules, 'north', 'g', null)
  expect(due.colonization.g!.until).toBe(settle.state.day + 1)
  expect(advanceDay(due, rules).provinces.g!.owner).toBe('north')
  // Another country's site, or none: unchanged.
  expect(withSiteDue(start, rules, 'north', 'g', 'trade')).toEqual(start)
})

test("the fall hook gives away all the player's land, and the realm falls at the day's end", () => {
  const rules = testRules()
  const g = newGame(rules, 1, 'north')
  const bare = withoutLand(g, rules, 'north')
  expect(Object.values(bare.provinces).some((p) => p.owner === 'north')).toBe(false)
  expect(bare.records.north!.provinces.lost).toBeGreaterThan(0)
  expect(advanceDay(bare, rules).campaign.fallen).toBe(true)
})

test('the year-end hook sets the day to 31 December 499, and the next day asks', () => {
  const rules = testRules()
  const eve = atYearEnd(newGame(rules, 1, 'north'), rules)
  expect(advanceDay(eve, rules).campaign.yearEnd).toBe('asking')
})

test('the integration hooks make a ceded province integrable today, and a running one due tomorrow', () => {
  const rules = testRules()
  const taken = cedeProvince(newGame(rules, 1, 'north'), rules, 'c', 'north')
  const now = integrableNow(taken, 'c')
  expect(now.provinces.c!.conquest!.integrateOn).toBe(taken.day)
  expect(integrableNow(taken, 'a')).toEqual(taken)
  const result = applyCommand(setStock(now, 'north', 'gold', fixed(500)), rules, 'north', {
    type: 'integrateProvince',
    province: 'c',
  })
  if (!result.ok) throw new Error(result.refusal.reason)
  const due = integrationDue(result.state, rules, 'c')
  expect(due.provinces.c!.conquest).not.toBeNull()
  expect(advanceDay(due, rules).provinces.c!.conquest).toBeNull()
  expect(integrationDue(taken, rules, 'c')).toEqual(taken)
})
