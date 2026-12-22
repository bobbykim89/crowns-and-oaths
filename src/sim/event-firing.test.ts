import { expect, test } from 'vitest'
import { fromDayNumber } from './calendar'
import { nextFloat, seedDice } from './dice'
import { ledgerChange } from './economy-state'
import type { GameEvent } from './event-rules'
import { conditionHolds } from './event-effects'
import { defaultChoice, fireEvent, rollEvents } from './event-firing'
import { fixed, percent } from './fixed'
import { advanceDay, newGame, type GameRules, type GameState } from './game'
import { monthsToDays } from './modifiers'
import {
  normal,
  runDays,
  setRevolt,
  setStock,
  testRules,
  withAdvisor,
  withBuildings,
  withProvince,
  withRules,
  withSouthPort,
  eventOf,
  withFaction,
} from './test-rules'

// North owns a, b and e (west); south owns c (east); d is unowned.

/** Rules whose only events are `events`, rolled at 1 in `oneInDays` a day. */
function rulesWith(events: GameEvent[], oneInDays = 150): GameRules {
  return withRules((r) => {
    r.events.oneInDays = oneInDays
    r.events.events = events as never
  })
}

const base = testRules()
const countryEvent = base.events.events[0]! // test_country: free (default) or pay
const provinceEvent = base.events.events[1]! // test_province: help, or ignore (default)
const game = (rules: GameRules, seed = 1, player: string | null = null) =>
  normal(newGame(rules, seed, player))

test('each country fires about one event in oneInDays days', () => {
  const rules = rulesWith([{ ...countryEvent, cooldownMonths: 0 }])
  let fired = 0
  let days = 0
  for (const seed of [1, 2, 3, 4, 5]) {
    let s = game(rules, seed)
    for (let i = 0; i < 1500; i++) {
      const next = rollEvents(s, rules)
      for (const id of rules.countries) {
        if (next.countries[id]!.cooldowns.test_country === next.day) fired++
      }
      // Clear the record so the next fire on any day counts.
      s = {
        ...next,
        day: next.day + 1,
        countries: Object.fromEntries(
          Object.entries(next.countries).map(([id, c]) => [id, { ...c, cooldowns: {} }]),
        ),
      }
      days += rules.countries.length
    }
  }
  expect(fired / days).toBeGreaterThan((1 / 150) * 0.8)
  expect(fired / days).toBeLessThan((1 / 150) * 1.2)
})

test('an event fires only where its conditions hold and it is off cooldown', () => {
  const rules = rulesWith(
    [{ ...countryEvent, conditions: [{ kind: 'stabilityBelow', points: fixed(40) }] }],
    1,
  )
  const s = game(rules, 1, 'north')
  expect(rollEvents(s, rules).countries.north!.pending).toEqual([])
  const low = {
    ...s,
    countries: { ...s.countries, north: { ...s.countries.north!, stability: fixed(30) } },
  }
  expect(rollEvents(low, rules).countries.north!.pending).toHaveLength(1)
  const cooling = {
    ...low,
    countries: {
      ...low.countries,
      north: { ...low.countries.north!, cooldowns: { test_country: low.day + 1 } },
    },
  }
  expect(rollEvents(cooling, rules).countries.north!.pending).toEqual([])
})

test('an event fires only for the countries in its who', () => {
  const rules = rulesWith([{ ...countryEvent, who: ['south'] }], 1)
  const s = rollEvents(game(rules, 1), rules)
  expect(s.countries.north!.cooldowns.test_country).toBeUndefined()
  expect(s.countries.south!.cooldowns.test_country).toBe(s.day + monthsToDays(rules, 12))
})

test("an event's who may name a faction", () => {
  const rules = withFaction(
    rulesWith([{ ...countryEvent, who: ['testers'] }], 1),
    'north',
    'testers',
    [],
  )
  const s = rollEvents(game(rules, 1), rules)
  expect(s.countries.north!.cooldowns.test_country).toBe(s.day + monthsToDays(rules, 12))
  expect(s.countries.south!.cooldowns.test_country).toBeUndefined()
})

test('events are drawn by weight', () => {
  const rules = rulesWith(
    [
      { ...countryEvent, id: 'heavy', weight: 3, cooldownMonths: 0 },
      { ...countryEvent, id: 'light', weight: 1, cooldownMonths: 0 },
    ],
    1,
  )
  let heavy = 0
  for (let seed = 1; seed <= 2000; seed++) {
    const s = rollEvents({ ...game(rules), dice: seedDice(seed) }, rules)
    if (s.countries.north!.cooldowns.heavy !== undefined) heavy++
  }
  expect(heavy / 2000).toBeGreaterThan(0.71)
  expect(heavy / 2000).toBeLessThan(0.79)
})

test('a province event picks an eligible province, never one in revolt', () => {
  const rules = rulesWith(
    [{ ...provinceEvent, conditions: [{ kind: 'localStabilityBelow', points: fixed(40) }] }],
    1,
  )
  let s = game(rules, 1, 'north')
  s = withProvince(withProvince(s, 'a', { stability: fixed(20) }), 'e', { stability: fixed(20) })
  s = setRevolt(s, 'a')
  for (let seed = 1; seed <= 50; seed++) {
    const fired = rollEvents({ ...s, dice: seedDice(seed) }, rules).countries.north!.pending
    expect(fired.map((p) => eventOf(p).targets.province)).toEqual(['e'])
  }
})

test('a country event names its most restless province', () => {
  const rules = rulesWith([countryEvent], 1)
  const s = withProvince(game(rules, 1, 'north'), 'e', { stability: fixed(20) })
  expect(eventOf(rollEvents(s, rules).countries.north!.pending[0]).targets).toEqual({
    province: 'e',
    building: null,
    advisorType: null,
    advisor: null,
    person: null,
    subject: null,
    matches: [],
  })
})

test("an earthquake names one of the province's buildings and a retirement one hired advisor", () => {
  const quake: GameEvent = {
    ...provinceEvent,
    id: 'quake',
    conditions: [{ kind: 'hasBuilding', in: null }],
    defaultOption: 'ruins',
    options: [
      { id: 'repair', effects: [{ kind: 'gold', buildingShare: percent(-50) }] },
      { id: 'ruins', effects: [{ kind: 'loseBuilding' }] },
    ],
  }
  const retire: GameEvent = {
    ...countryEvent,
    id: 'retire',
    conditions: [{ kind: 'hasAdvisor' }],
    defaultOption: 'free',
    options: [
      { id: 'free', effects: [{ kind: 'advisorLeaves' }] },
      { id: 'pay', effects: [{ kind: 'gold', months: fixed(-2) }, { kind: 'advisorLeaves' }] },
    ],
  }
  const rules = rulesWith([quake], 1)
  const s = withBuildings(game(rules, 1, 'north'), 'b', ['farm', 'mine'])
  const p = rollEvents(s, rules).countries.north!.pending[0]!
  // a (its palace) or b (a farm and a mine): a province of north's with buildings, and one of them.
  const { province, building } = eventOf(p).targets
  expect(['a', 'b']).toContain(province)
  expect(s.provinces[province!]!.buildings).toContain(building)

  const advisorRules = rulesWith([retire], 1)
  const hired = withAdvisor(game(advisorRules, 1, 'north'), 'north', 'justice', 2)
  expect(eventOf(rollEvents(hired, advisorRules).countries.north!.pending[0]).targets.advisor).toBe(
    hired.countries.north!.advisors.justice!.id,
  )
  expect(
    eventOf(rollEvents(hired, advisorRules).countries.north!.pending[0]).targets.advisorType,
  ).toBe('justice')
})

test('another country takes the default option at once', () => {
  const rules = rulesWith([provinceEvent], 1)
  const s = game(rules, 1, 'south')
  const after = rollEvents(s, rules)
  const north = after.countries.north!
  expect(north.pending).toEqual([])
  expect(north.month.stabilityEvents).toBe(-fixed(5))
  const province = Object.keys(north.cooldowns)[0]!.split('@')[1]!
  expect(after.provinces[province]!.population).toBeLessThan(s.provinces[province]!.population)
})

test("another country that can't pay the default takes the first option it can", () => {
  const event: GameEvent = { ...countryEvent, defaultOption: 'pay' }
  const rules = rulesWith([event], 1)
  const broke = setStock(game(rules), 'north', 'gold', 0)
  expect(
    defaultChoice(broke, rules, 'north', event, {
      province: null,
      building: null,
      advisorType: null,
      advisor: null,
      person: null,
      subject: null,
      matches: [],
    }).id,
  ).toBe('free')
  const rich = game(rules)
  expect(
    defaultChoice(rich, rules, 'north', event, {
      province: null,
      building: null,
      advisorType: null,
      advisor: null,
      person: null,
      subject: null,
      matches: [],
    }).id,
  ).toBe('pay')
})

test("the player's event waits with its targets", () => {
  const rules = rulesWith([provinceEvent], 1)
  const s = game(rules, 1, 'north')
  const after = rollEvents(s, rules)
  const pending = after.countries.north!.pending
  expect(pending).toHaveLength(1)
  expect(pending[0]).toMatchObject({ kind: 'event', event: 'test_province', day: s.day })
  expect(pending[0]!.instance).toBe(`test_province-${s.day}-0`)
  // Nothing has happened yet.
  expect(after.countries.north!.month.stabilityEvents).toBe(0)
})

test('a second event waits behind the first', () => {
  const rules = rulesWith([countryEvent, provinceEvent], 1)
  let s = game(rules, 1, 'north')
  s = fireEvent(s, rules, 'north', 'test_country', null)
  s = fireEvent(s, rules, 'north', 'test_province', 'b')
  const pending = s.countries.north!.pending
  expect(pending.map((p) => eventOf(p).event)).toEqual(['test_country', 'test_province'])
  expect(new Set(pending.map((p) => p.instance)).size).toBe(2)
})

test('a spread fires a month later if the province can still get it', () => {
  const rules = rulesWith([provinceEvent], 1_000_000_000)
  const s = game(rules, 1, 'north')
  const scheduled = {
    ...s,
    countries: {
      ...s.countries,
      north: {
        ...s.countries.north!,
        spreads: [
          { event: 'test_province', province: 'a', day: s.day + 30 },
          { event: 'test_province', province: 'e', day: s.day + 30 },
        ],
      },
    },
  }
  // e rises in revolt before then: only a gets it.
  const early = rollEvents({ ...scheduled, day: s.day + 29 }, rules)
  expect(early.countries.north!.pending).toEqual([])
  const due = rollEvents(setRevolt({ ...scheduled, day: s.day + 30 }, 'e'), rules)
  expect(due.countries.north!.pending.map((p) => eventOf(p).targets.province)).toEqual(['a'])
  expect(due.countries.north!.spreads).toEqual([])
})

test('nothing fires when no event can', () => {
  const rules = rulesWith([{ ...countryEvent, conditions: [{ kind: 'months', in: [7] }] }], 1)
  const s = game(rules, 1, 'north')
  const after = rollEvents(s, rules)
  expect(after.countries.north!.pending).toEqual([])
  expect(after.countries.north!.cooldowns).toEqual({})
})

test("advanceDay rolls events after the day's economy, and after the 1st's close", () => {
  // It needs last month's record, which exists only once the 1st has closed the month.
  const rules = rulesWith(
    [{ ...countryEvent, conditions: [{ kind: 'corruptionAtLeast', share: 1 }] }],
    1,
  )
  let s = game(rules, 1, 'north')
  s = runDays(s, 30, rules)
  expect(s.countries.north!.pending).toEqual([])
  s = advanceDay(s, rules)
  expect(fromDayNumber(rules.calendar, s.day)).toMatchObject({ month: 2, day: 1 })
  expect(s.countries.north!.pending.map((p) => p.day)).toEqual([s.day])
})

test("over a year of events, every month's ledger lines add up to each stock's change", () => {
  const event: GameEvent = {
    ...provinceEvent,
    cooldownMonths: 0,
    defaultOption: 'help',
    options: [
      {
        id: 'help',
        effects: [
          { kind: 'food', days: -5, of: 'province' },
          { kind: 'gold', months: fixed(-0.5) },
        ],
      },
      { id: 'ignore', effects: [] },
    ],
  }
  const rules = rulesWith([event], 10)
  let s: GameState = game(rules, 3)
  let fired = 0
  for (let month = 0; month < 12; month++) {
    const before = s
    const length = rules.calendar.months[month]!.days
    s = runDays(s, length, rules)
    for (const id of rules.countries) {
      const last = s.countries[id]!.lastMonth!
      if (last.gold.events !== 0) fired++
      // Events on a 1st come after the close, so they are already in the new month's lines: the stock
      // at each close is today's less what this month has recorded so far.
      const atClose = (
        state: GameState,
        stock: 'gold' | 'food' | 'minerals' | 'goods' | 'equipment',
      ) => state.countries[id]!.stock[stock] - ledgerChange(state.countries[id]!.month, stock)
      for (const stock of ['gold', 'food', 'minerals', 'goods', 'equipment'] as const) {
        expect(ledgerChange(last, stock), `${id} ${stock} month ${month + 1}`).toBe(
          atClose(s, stock) - atClose(before, stock),
        )
      }
    }
  }
  expect(fired).toBeGreaterThan(3)
})

test('an event of weight 0 is never drawn at random', () => {
  const rules = withRules((r) => {
    r.events.oneInDays = 1
    r.dynasty.death = [{ from: 0, chance: 0 }]
    r.dynasty.childDeath = 0
    r.dynasty.birth.chance = 0
    r.events.events = r.events.events.filter((e) => e.weight === 0) as never
  })
  expect(rules.events.events.map((e) => e.id)).toEqual(['marriage_offer', 'nature_shows'])
  const s = runDays(game(rules, 1, 'north'), 365, rules)
  expect(s.countries.north!.pending).toEqual([])
  expect(s.countries.north!.dynasty!.spouse?.id).toBe('north-1')
})

test("the pirate invasion fires only for the player's shore provinces", () => {
  // c, south's, is a shore too; north's only shore is e.
  const events = [
    {
      ...provinceEvent,
      conditions: [{ kind: 'isPlayer' }, { kind: 'shore' }],
    },
  ] as GameEvent[]
  const rules = withSouthPort((r) => {
    r.events.oneInDays = 1
    r.events.events = events as never
  })
  const s = game(rules, 1, 'north')
  for (let seed = 1; seed <= 30; seed++) {
    const after = rollEvents({ ...s, dice: seedDice(seed) }, rules)
    expect(after.countries.north!.pending.map((p) => eventOf(p).targets.province)).toEqual(['e'])
  }
  // South's shore never qualifies: south isn't the player.
  expect(conditionHolds(s, rules, 'south', 'c', { kind: 'shore' })).toBe(true)
  expect(conditionHolds(s, rules, 'south', 'c', { kind: 'isPlayer' })).toBe(false)
  // With no player, nobody qualifies.
  const unplayed = game(rules, 1)
  expect(conditionHolds(unplayed, rules, 'north', 'e', { kind: 'isPlayer' })).toBe(false)
  expect(conditionHolds(s, rules, 'north', 'a', { kind: 'shore' })).toBe(false)
})

test('the default never takes an option whose conditions fail', () => {
  // "free" is the default, but only while stability is 90 or more.
  const event: GameEvent = {
    ...countryEvent,
    options: countryEvent.options.map((o) =>
      o.id === 'free'
        ? {
            ...o,
            conditions: [{ kind: 'stabilityAtLeast', points: fixed(90) }],
            blocked: 'ui.event.blocked',
          }
        : o,
    ),
  }
  const rules = rulesWith([event], 1)
  const none = {
    province: null,
    building: null,
    advisorType: null,
    advisor: null,
    person: null,
    subject: null,
    matches: [],
  }
  expect(defaultChoice(game(rules), rules, 'north', event, none).id).toBe('pay')
})

test('a yearly event fires once a year on its rolled day', () => {
  const council = {
    ...countryEvent,
    id: 'council',
    weight: 0,
    cooldownMonths: 0,
    yearly: true as const,
  }
  const rules = rulesWith([council], 1_000_000_000)
  let s = game(rules, 1, 'north')
  const fired: number[] = []
  const scheduled: number[] = []
  const end = s.day + monthsToDays(rules, 36)
  while (s.day < end) {
    const day = s.countries.north!.yearly.council
    if (day !== undefined && !scheduled.includes(day)) scheduled.push(day)
    s = advanceDay(s, rules)
    const pending = s.countries.north!.pending
    fired.push(...pending.filter((p) => p.kind === 'event').map((p) => p.day))
    s = { ...s, countries: { ...s.countries, north: { ...s.countries.north!, pending: [] } } }
  }
  // The start's year and two more: three firings, each on the day rolled for it, each in its own year.
  expect(fired).toHaveLength(3)
  expect(fired).toEqual(scheduled.slice(0, 3))
  const years = fired.map((d) => fromDayNumber(rules.calendar, d).year)
  expect(new Set(years).size).toBe(3)
  // Its conditions failing on the day, it is skipped that year.
  const never = rulesWith(
    [{ ...council, conditions: [{ kind: 'flag', id: 'never', is: true }] }],
    1_000_000_000,
  )
  const quiet = runDays(game(never, 1, 'north'), monthsToDays(never, 36), never)
  expect(quiet.countries.north!.pending.filter((p) => p.kind === 'event')).toEqual([])
  // No player: the computer's north has its day too, and its event fires (with its default).
  expect(game(rules).countries.north!.yearly.council).toBeDefined()
})

/** An event whose default costs 10 gold and whose other option gives 10. */
const choosing = {
  ...countryEvent,
  id: 'choosing',
  weight: 0,
  defaultOption: 'lose',
  options: [
    { id: 'lose', effects: [{ kind: 'gold' as const, amount: fixed(-10) }] },
    { id: 'gain', effects: [{ kind: 'gold' as const, amount: fixed(10) }] },
  ],
}

test("an AI's event is answered, never left waiting", () => {
  const rules = rulesWith([choosing])
  const s = normal(newGame(rules, 1, 'north', { ai: true }))
  const after = fireEvent(s, rules, 'south', 'choosing', null)
  expect(after.countries.south!.pending).toEqual([])
  expect(after.countries.south!.stock.gold).toBe(s.countries.south!.stock.gold + fixed(10))
})

test('with the AI off, others take the default', () => {
  const rules = rulesWith([choosing])
  const s = game(rules, 1, 'north')
  const after = fireEvent(s, rules, 'south', 'choosing', null)
  expect(after.countries.south!.pending).toEqual([])
  expect(after.countries.south!.stock.gold).toBe(s.countries.south!.stock.gold - fixed(10))
})

// A named roll: events that name it leave the shared roll and roll on their own, at their own odds, for the
// countries they name.

/** North's `club_event` (no conditions, 6-month cooldown) on the roll `club`; the shared roll and `club`'s odds. */
function clubRules(shared: number, club: number, conditions: GameEvent['conditions'] = []) {
  const event = {
    ...countryEvent,
    id: 'club_event',
    who: ['north'],
    weight: 4,
    cooldownMonths: 6,
    conditions,
    roll: 'club',
  }
  return withRules((r) => {
    r.events.oneInDays = shared
    r.events.rolls = { club: { oneInDays: club } }
    r.events.events = [event] as never
  })
}

/** `days` of the event roll alone, from `s`. */
function rollDays(s: GameState, rules: GameRules, days: number): GameState {
  let g = s
  for (let i = 0; i < days; i++) g = { ...rollEvents(g, rules), day: g.day + 1 }
  return g
}

test('a rolled event never comes from the shared roll', () => {
  const rules = clubRules(1, 1e15)
  const s = rollDays(game(rules), rules, 365)
  expect(s.countries.north!.cooldowns.club_event).toBeUndefined()
})

test('it comes from its own roll', () => {
  const rules = clubRules(1e15, 1)
  const s = game(rules)
  const first = rollEvents(s, rules)
  const cooldown = s.day + monthsToDays(rules, 6)
  expect(first.countries.north!.cooldowns.club_event).toBe(cooldown)
  // Not again until its cooldown ends; then at once.
  const waited = rollDays({ ...first, day: s.day + 1 }, rules, cooldown - s.day - 1)
  expect(waited.countries.north!.cooldowns.club_event).toBe(cooldown)
  const again = rollEvents({ ...waited, day: cooldown }, rules)
  expect(again.countries.north!.cooldowns.club_event).toBe(cooldown + monthsToDays(rules, 6))
})

test('a roll draws only for a country its events name', () => {
  const rules = clubRules(1e15, 1e15)
  const s = game(rules)
  // One draw for each country's shared roll, and one for north's club roll.
  let dice = s.dice
  for (let i = 0; i < rules.countries.length + 1; i++) dice = nextFloat(dice)[1]
  expect(rollEvents(s, rules).dice).toEqual(dice)
})

test('its conditions still hold it', () => {
  const rules = clubRules(1e15, 1, [{ kind: 'stabilityBelow', points: fixed(-1) }])
  const s = rollDays(game(rules), rules, 60)
  expect(s.countries.north!.cooldowns.club_event).toBeUndefined()
})
