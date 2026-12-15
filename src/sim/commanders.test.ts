import { expect, test } from 'vitest'
import { daysInYear } from './calendar'
import { applyCommand, type Command } from './commands'
import { commanderSalary } from './commanders'
import { ageOf } from './dynasty'
import { nextFloat, seedDice, type DiceState } from './dice'
import { fixed, roundDiv } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { armiesOf, maxMorale, type Army, type Commander } from './military'
import { onNextFirst, runDays, setStock, testRules, withEast, withRules } from './test-rules'

const rules = testRules()
const game = (r: GameRules = rules) => newGame(r, 1, 'north')
const north = (s: GameState) => s.countries.north!
const year = daysInYear(rules.calendar)

const ok = (state: GameState, command: Command, country = 'north', r: GameRules = rules) => {
  const result = applyCommand(state, r, country, command)
  if (!result.ok) throw new Error(`refused: ${result.refusal.reason}`)
  return result.state
}
const refusal = (state: GameState, command: Command, country = 'north', r: GameRules = rules) => {
  const result = applyCommand(state, r, country, command)
  return result.ok ? null : result.refusal
}
/** The sellsword on a pirate's terms: six months, never extended. */
const withRules6Months = () =>
  withRules((r) => {
    r.military.units.find((u) => u.id === 'sellsword')!.mercenary = { days: 180, maxDays: 180 }
  })
const commander = (id: string, offense: number, defense: number, born: number): Commander => ({
  id,
  given: 'aldo',
  family: 'venn',
  offense,
  defense,
  born,
})
const withCommanders = (state: GameState, list: Commander[]): GameState => ({
  ...state,
  military: { ...state.military, commanders: { ...state.military.commanders, north: list } },
})
const withArmy = (state: GameState, id: string, units: string[], extra: Partial<Army> = {}) => {
  const base: Army = {
    id,
    country: 'north',
    number: Number(id.replace(/\D/g, '')),
    province: 'a',
    regiments: units.map((unit, i) => ({
      id: `${id}-r${i}`,
      unit,
      soldiers: fixed(1000),
      mercenary: null,
    })),
    commander: null,
    morale: 0,
    path: [],
    progress: 0,
    retreating: false,
    ...extra,
  }
  const army = { ...base, morale: maxMorale(rules, base) }
  return {
    ...state,
    military: {
      ...state.military,
      armies: { ...state.military.armies, [id]: army },
      nextId: Math.max(state.military.nextId, 100),
    },
  }
}
const armyIn = (s: GameState, id: string) => s.military.armies[id]

test("three candidates roll on the start date and each 1 January: the player's", () => {
  const g = game()
  expect(g.military.candidates.north!).toHaveLength(3)
  for (const c of g.military.candidates.north!) {
    expect(c.offense).toBeGreaterThanOrEqual(1)
    expect(c.offense).toBeLessThanOrEqual(6)
    expect(c.defense).toBeGreaterThanOrEqual(1)
    expect(c.defense).toBeLessThanOrEqual(6)
    expect(['aldo', 'mira', 'teodor']).toContain(c.given)
    expect(['venn', 'harrow', 'pell']).toContain(c.family)
    expect(ageOf(rules, c, g.day)).toBeGreaterThanOrEqual(20)
    expect(ageOf(rules, c, g.day)).toBeLessThanOrEqual(35)
  }
  // The next 1 January: three new ones.
  const eve = { ...g, day: g.day + year - 1 }
  const next = runDays(eve, 1)
  expect(next.military.candidates.north!).toHaveLength(3)
  expect(next.military.candidates.north!.map((c) => c.id)).not.toEqual(
    g.military.candidates.north!.map((c) => c.id),
  )
  // Any other 1st: the same ones.
  const february = onNextFirst(g, rules)
  expect(runDays({ ...february, day: february.day - 1 }, 1).military.candidates.north!).toEqual(
    g.military.candidates.north!,
  )
})

test('every country with land rolls candidates on the start date and each 1 January, the player first', () => {
  const r = withEast() // east holds no land
  const g = newGame(r, 1, 'south')
  expect(Object.keys(g.military.candidates)).toEqual(['south', 'north'])
  expect(g.military.candidates.north).toHaveLength(3)
  expect(Object.keys(newGame(r, 1).military.candidates)).toEqual(['north', 'south'])
  // The player's roll keeps its place, so its candidates on a seed are as when it alone rolled.
  expect(game().military.candidates.north).toEqual([
    { id: 'commander-1', given: 'teodor', family: 'venn', offense: 4, defense: 4, born: 42498 },
    { id: 'commander-2', given: 'aldo', family: 'venn', offense: 2, defense: 3, born: 42816 },
    { id: 'commander-3', given: 'mira', family: 'pell', offense: 2, defense: 4, born: 43025 },
  ])
  const next = runDays({ ...g, day: g.day + year - 1 }, 1)
  expect(next.military.candidates.north!.map((c) => c.id)).not.toEqual(
    g.military.candidates.north!.map((c) => c.id),
  )
})

test("a country that is not the player may hire its own candidate, not another's", () => {
  const g = game()
  const own = g.military.candidates.south![0]!
  const s = ok(g, { type: 'hireCommander', candidate: own.id }, 'south')
  expect(s.military.commanders.south!.map((c) => c.id)).toEqual([own.id])
  expect(s.military.candidates.south!.map((c) => c.id)).not.toContain(own.id)
  const theirs = g.military.candidates.north![0]!.id
  expect(refusal(g, { type: 'hireCommander', candidate: theirs }, 'south')?.reason).toBe(
    'ui.military.refusal.noCandidate',
  )
})

test('hiring, assigning, swapping, unassigning and dismissing a commander', () => {
  const g = withArmy(withArmy(game(), 'army-1', ['levy']), 'army-2', ['levy'])
  const [first, second] = g.military.candidates.north!
  let s = ok(g, { type: 'hireCommander', candidate: first!.id })
  s = ok(s, { type: 'hireCommander', candidate: second!.id })
  expect(s.military.commanders.north!.map((c) => c.id)).toEqual([first!.id, second!.id])
  expect(s.military.candidates.north!).toHaveLength(1)
  expect(refusal(s, { type: 'hireCommander', candidate: first!.id })?.reason).toBe(
    'ui.military.refusal.noCandidate',
  )
  s = ok(s, { type: 'assignCommander', commander: first!.id, army: 'army-1' })
  expect(armyIn(s, 'army-1')!.commander).toBe(first!.id)
  // Assigning the second to army 1 swaps: the first goes where the second was (nowhere).
  s = ok(s, { type: 'assignCommander', commander: second!.id, army: 'army-1' })
  expect(armyIn(s, 'army-1')!.commander).toBe(second!.id)
  // Assigning the first to army 2, then the second to army 2: they trade armies.
  s = ok(s, { type: 'assignCommander', commander: first!.id, army: 'army-2' })
  s = ok(s, { type: 'assignCommander', commander: second!.id, army: 'army-2' })
  expect(armyIn(s, 'army-2')!.commander).toBe(second!.id)
  expect(armyIn(s, 'army-1')!.commander).toBe(first!.id)
  s = ok(s, { type: 'unassignCommander', commander: first!.id })
  expect(armyIn(s, 'army-1')!.commander).toBeNull()
  expect(refusal(s, { type: 'unassignCommander', commander: first!.id })?.reason).toBe(
    'ui.military.refusal.notAssigned',
  )
  s = ok(s, { type: 'dismissCommander', commander: second!.id })
  expect(armyIn(s, 'army-2')!.commander).toBeNull()
  expect(s.military.commanders.north!.map((c) => c.id)).toEqual([first!.id])
  expect(refusal(s, { type: 'dismissCommander', commander: second!.id })?.reason).toBe(
    'ui.military.refusal.noCommander',
  )
  expect(
    refusal(s, { type: 'assignCommander', commander: first!.id, army: 'army-1' }, 'south')?.reason,
  ).toBe('ui.military.refusal.noCommander')
})

test('salaries are paid daily as the gold line Commanders', () => {
  const c = commander('commander-x', 4, 2, 0)
  expect(commanderSalary(rules, c)).toBe(fixed(3))
  const s = runDays(withCommanders(game(), [c]), 1)
  expect(north(s).month.gold.commanders).toBe(-roundDiv(fixed(3), 30))
})

/** The first seed whose dice give a first roll and a second roll that pass `want`. */
const diceWhere = (want: (first: number, second: number) => boolean): DiceState => {
  for (let seed = 1; ; seed++) {
    const dice = seedDice(seed)
    const [a, d1] = nextFloat(dice)
    const [b] = nextFloat(d1)
    if (want(a, b)) return dice
  }
}

test('a commander may die or retire on their birthday, with a notice', () => {
  const g = withArmy(game(), 'army-1', ['levy'], { commander: 'commander-x' })
  // Sixty today: death 2% + 10 × 1% = 12%, then retirement 10%.
  const old = commander('commander-x', 3, 3, g.day - 60 * year)
  const birthday = withCommanders(g, [old])
  const retires = runDays({ ...birthday, dice: diceWhere((a, b) => a >= 0.12 && b < 0.1) }, 1)
  expect(retires.military.commanders.north).toEqual([])
  expect(armyIn(retires, 'army-1')!.commander).toBeNull()
  expect(north(retires).pending.at(-1)).toMatchObject({
    kind: 'notice',
    notice: 'commanderGone',
    country: 'north',
    commander: old,
    how: 'retired',
  })
  const dies = runDays({ ...birthday, dice: diceWhere((a) => a < 0.12) }, 1)
  expect(north(dies).pending.at(-1)).toMatchObject({ notice: 'commanderGone', how: 'died' })
  const stays = runDays({ ...birthday, dice: diceWhere((a, b) => a >= 0.12 && b >= 0.1) }, 1)
  expect(stays.military.commanders.north).toEqual([old])
  // Not the birthday: no roll at all.
  const notToday = withCommanders(g, [{ ...old, born: old.born + 1 }])
  const dice = diceWhere((a) => a < 0.12)
  expect(runDays({ ...notToday, dice }, 1).military.commanders.north).toHaveLength(1)
  // Thirty: 2% to die, never retires.
  const young = withCommanders(g, [commander('commander-x', 3, 3, g.day - 30 * year)])
  const lives = runDays({ ...young, dice: diceWhere((a, b) => a >= 0.02 && b < 0.1) }, 1)
  expect(lives.military.commanders.north).toHaveLength(1)
})

const hire = (unit = 'sellsword'): Command => ({ type: 'hireMercenary', unit })
const rich = (s: GameState = game()) => setStock(s, 'north', 'gold', fixed(1000))

test('a mercenary is hired at 1.5x for gold alone, ready at once', () => {
  const g = rich()
  const s = ok(g, hire())
  expect(north(s).stock.gold).toBe(north(g).stock.gold - fixed(30))
  // The spec's own gold line, Mercenaries, not Recruiting.
  expect(north(s).month.gold.mercenaries).toBe(-fixed(30))
  expect(north(s).month.gold.recruiting).toBe(0)
  expect(north(s).manpowerPool).toBe(north(g).manpowerPool)
  expect(north(s).stock.equipment).toBe(north(g).stock.equipment)
  const [army] = armiesOf(s, 'north')
  expect(army).toMatchObject({ province: 'a', number: 1 })
  expect(army!.regiments).toEqual([
    {
      id: expect.any(String),
      unit: 'sellsword',
      soldiers: fixed(1000),
      mercenary: { ends: g.day + 360, totalDays: 360 },
    },
  ])
  expect(refusal(g, hire('levy'))?.reason).toBe('ui.military.refusal.notMercenary')
  expect(refusal(g, hire('siege'))?.reason).toBe('ui.military.refusal.notInRoster')
  expect(refusal(setStock(g, 'north', 'gold', fixed(30) - 1), hire())?.reason).toBe(
    'ui.military.refusal.gold',
  )
  // Recruiting it is refused: it is hired.
  expect(refusal(g, { type: 'recruit', province: 'a', unit: 'sellsword' })?.reason).toBe(
    'ui.military.refusal.mercenary',
  )
})

test("a contract extends a year at a time up to three; a pirate's never", () => {
  const g = ok(rich(), hire())
  const regiment = armiesOf(g, 'north')[0]!.regiments[0]!
  const extend: Command = { type: 'extendContract', regiment: regiment.id }
  const once = ok(g, extend)
  const contract = (s: GameState) => armiesOf(s, 'north')[0]!.regiments[0]!.mercenary
  expect(contract(once)).toEqual({ ends: g.day + 720, totalDays: 720 })
  expect(north(once).stock.gold).toBe(north(g).stock.gold - fixed(30))
  expect(north(once).month.gold.mercenaries).toBe(-fixed(60))
  const twice = ok(once, extend)
  expect(contract(twice)).toEqual({ ends: g.day + 1080, totalDays: 1080 })
  expect(refusal(twice, extend)?.reason).toBe('ui.military.refusal.contractMax')
  const pirate = withRules6Months()
  const p = ok(rich(newGame(pirate, 1, 'north')), hire(), 'north', pirate)
  const pirateRegiment = armiesOf(p, 'north')[0]!.regiments[0]!
  expect(
    refusal(p, { type: 'extendContract', regiment: pirateRegiment.id }, 'north', pirate)?.reason,
  ).toBe('ui.military.refusal.contractMax')
  expect(refusal(g, { type: 'extendContract', regiment: 'regiment-zz' })?.reason).toBe(
    'ui.military.refusal.notMercenaryRegiment',
  )
})

test('a notice comes a month before a contract ends', () => {
  const g = ok(rich(), hire())
  const army = armiesOf(g, 'north')[0]!
  const ends = g.day + 360
  const before = runDays(g, 329)
  const ending = (state: GameState) =>
    north(state).pending.filter((p) => p.kind === 'notice' && p.notice === 'contractEnding')
  expect(ending(before)).toEqual([])
  const noticed = runDays(before, 1)
  expect(ending(noticed)).toHaveLength(1)
  expect(ending(noticed)[0]).toMatchObject({
    notice: 'contractEnding',
    country: 'north',
    unit: 'sellsword',
    army: army.id,
    ends,
  })
})

test("a contract's end takes only its regiment, and an emptied army is gone", () => {
  const g = ok(withArmy(rich(), 'army-1', ['levy']), hire())
  expect(armyIn(g, 'army-1')!.regiments.map((r) => r.unit)).toEqual(['levy', 'sellsword'])
  const solo = ok(rich(), hire())
  const soloId = armiesOf(solo, 'north')[0]!.id
  const dayBefore = 359
  expect(armyIn(runDays(g, dayBefore), 'army-1')!.regiments).toHaveLength(2)
  expect(armyIn(runDays(g, 360), 'army-1')!.regiments.map((r) => r.unit)).toEqual(['levy'])
  expect(armyIn(runDays(solo, 360), soloId)).toBeUndefined()
  // Disbanding gives back only recruited soldiers: a mercenary's never came from the pool.
  const max = fixed(north(g).manpower)
  const low = { ...g, countries: { ...g.countries, north: { ...north(g), manpowerPool: 0 } } }
  const disbanded = ok(low, { type: 'disbandArmy', army: 'army-1' })
  expect(north(disbanded).manpowerPool).toBe(Math.min(max, fixed(1000)))
})

test('mercenaries never refill', () => {
  const g = ok(rich(), hire())
  const army = armiesOf(g, 'north')[0]!
  const hurt: Army = {
    ...army,
    regiments: army.regiments.map((r) => ({ ...r, soldiers: fixed(500) })),
  }
  const s = { ...g, military: { ...g.military, armies: { [army.id]: hurt } } }
  expect(armyIn(runDays(s, 5), army.id)!.regiments[0]!.soldiers).toBe(fixed(500))
})
