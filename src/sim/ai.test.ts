import { expect, test } from 'vitest'
import { aiCountries, aiDay, think, thinksToday } from './ai'
import { baseProfileOf, isFriend, isRival } from './ai-rules'
import { fromDayNumber } from './calendar'
import { emptyLedger } from './economy-state'
import { fixed, percent } from './fixed'
import { advanceDay, newGame, type GameState } from './game'
import { monthsToDays } from './modifiers'
import { REBELS } from './military'
import { dockWarship } from './navy'
import {
  addArmy,
  addBattle,
  onlyArmies,
  setStock,
  testRules,
  withAdvisor,
  withEast,
  withPower,
  withRelation,
  withRules,
  withSouthPort,
} from './test-rules'

const rules = testRules()
/** North the player, the AI on; south thinks on day 2 of each month (index 1). */
const game = () => newGame(rules, 1, 'north', { ai: true })
const dayOfMonth = (s: GameState) => fromDayNumber(rules.calendar, s.day).day
/** `s` moved to the day before south's next think. */
/** `country`'s last month earning `tax` gold in taxes. */
function earning(s: GameState, country: string, tax: number): GameState {
  const ledger = emptyLedger()
  const here = s.countries[country]!
  const lastMonth = { ...ledger, gold: { ...ledger.gold, tax: fixed(tax) } }
  return { ...s, countries: { ...s.countries, [country]: { ...here, lastMonth } } }
}

const eveOfSouth = (s: GameState): GameState => {
  let day = s.day + 1
  while (fromDayNumber(rules.calendar, day).day !== 2) day++
  return { ...s, day: day - 1 }
}

test('a new game starts with the AI off unless asked', () => {
  expect(newGame(rules, 1, 'north').ai).toBe(false)
  expect(game().ai).toBe(true)
})

test('each AI country thinks once a month, on its own day: its place in the list, mod 28, + 1', () => {
  let s = game()
  const days: number[] = []
  for (let i = 0; i < monthsToDays(rules, 1); i++) {
    s = { ...s, day: s.day + 1 }
    if (thinksToday(s, rules, 'south')) days.push(dayOfMonth(s))
  }
  expect(days).toEqual([2])
})

test('the AI is every landed country but the player and the sleeping', () => {
  const r = withEast() // east holds nothing
  expect(aiCountries(newGame(r, 1, 'north', { ai: true }), r)).toEqual(['south'])
  expect(aiCountries(newGame(r, 1, null, { ai: true }), r)).toEqual(['north', 'south'])
})

test('with the AI off nothing thinks', () => {
  const off = eveOfSouth(setStock(newGame(rules, 1, 'north'), 'south', 'gold', -fixed(10)))
  const next = { ...off, day: off.day + 1 }
  expect(aiDay(next, rules)).toBe(next)
})

test('a think in debt disbands mercenaries first, then the weakest regiment', () => {
  let s = onlyArmies(game(), [])
  s = addArmy(s, rules, 'army-1', 'south', 'c', ['levy', 'knight'])
  s = addArmy(s, rules, 'army-2', 'south', 'c', ['sellsword'], {})
  s = {
    ...s,
    military: {
      ...s.military,
      armies: {
        ...s.military.armies,
        'army-2': {
          ...s.military.armies['army-2']!,
          regiments: s.military.armies['army-2']!.regiments.map((r) => ({
            ...r,
            mercenary: { ends: s.day + 300, totalDays: 0 },
          })),
        },
      },
    },
  }
  // Income 4.25: a 40% share of 1.7, what the levy and the knight cost, so the mercenary alone goes.
  s = setStock(earning(s, 'south', 4.25), 'south', 'gold', -fixed(10))
  const first = aiDay({ ...eveOfSouth(s), day: eveOfSouth(s).day + 1 }, rules)
  expect(first.military.armies['army-2']).toBeUndefined()
  expect(first.military.armies['army-1']!.regiments.map((r) => r.unit)).toEqual(['levy', 'knight'])
  // Still in debt at the next think on an income of 3.75 (a share of 1.5): the levy, the weaker, goes.
  const poorer = earning(first, 'south', 3.75)
  const again = aiDay({ ...eveOfSouth(poorer), day: eveOfSouth(poorer).day + 1 }, rules)
  expect(again.military.armies['army-1']!.regiments.map((r) => r.unit)).toEqual(['knight'])
})

test('a country that lost its land lets its costliest advisor go', () => {
  // 33% of 7 is 2.31: the two cost 6.
  let s = setStock(earning(onlyArmies(game(), []), 'south', 7), 'south', 'gold', fixed(30))
  s = withAdvisor(withAdvisor(s, 'south', 'treasury', 4), 'south', 'marshal', 2)
  const posts = (t: GameState) =>
    Object.entries(t.countries.south!.advisors).flatMap(([type, a]) => (a ? [type] : []))
  const first = think(s, rules, 'south')
  expect(posts(first)).toEqual(['marshal'])
  expect(posts(think(first, rules, 'south'))).toEqual(['marshal'])
  // Before a month has closed there is nothing to go by.
  const south = { ...s.countries.south!, lastMonth: null }
  const early = { ...s, countries: { ...s.countries, south } }
  expect(posts(think(early, rules, 'south'))).toHaveLength(2)
})

test('one poor month costs no advisor while the gold can carry their pay', () => {
  // 33% of 7 is 2.31, far under their 6; six months of that are 36.
  const left = (gold: number) => {
    let s = setStock(earning(onlyArmies(game(), []), 'south', 7), 'south', 'gold', fixed(gold))
    s = withAdvisor(withAdvisor(s, 'south', 'treasury', 4), 'south', 'marshal', 2)
    return Object.values(think(s, rules, 'south').countries.south!.advisors).filter(Boolean).length
  }
  expect(left(36)).toBe(2)
  expect(left(35)).toBe(1)
})

test('a beaten country rearms', () => {
  // South's one province earns about 7 a month, and its advisor takes 6. North's knights stand next door.
  const taxed = withRules((r) => {
    const { tax } = r.economy.classes
    for (const c of Object.keys(tax) as (keyof typeof tax)[]) tax[c] *= 13
  })
  let s = onlyArmies(newGame(taxed, 1, null, { ai: true }), [])
  s = addArmy(s, taxed, 'army-1', 'north', 'b', Array<string>(6).fill('knight'))
  s = withAdvisor(setStock(s, 'south', 'gold', fixed(30)), 'south', 'treasury', 6)
  // Gold is all it lacks.
  s = setStock(setStock(s, 'south', 'equipment', fixed(1000)), 'south', 'food', fixed(1_000_000))
  let rearmed = false
  for (let day = 0; day < monthsToDays(taxed, 12) && !rearmed; day++) {
    s = advanceDay(s, taxed)
    rearmed = Object.values(s.military.armies).some((a) => a.country === 'south')
  }
  expect(s.countries.south!.lastMonth!.gold.tax).toBeGreaterThan(fixed(6))
  expect(s.countries.south!.lastMonth!.gold.tax).toBeLessThan(fixed(8))
  expect(rearmed).toBe(true)
})

test('a think in debt dismisses a commander without an army before disbanding a regiment', () => {
  let s = onlyArmies(game(), [])
  s = addArmy(s, rules, 'army-1', 'south', 'c', ['levy', 'knight'])
  const base = s.military.candidates.south![0]!
  const leading = { ...base, id: 'commander-leading', offense: 3, defense: 3 }
  const idle = { ...base, id: 'commander-idle', offense: 1, defense: 1 }
  s = {
    ...s,
    military: {
      ...s.military,
      armies: {
        ...s.military.armies,
        'army-1': { ...s.military.armies['army-1']!, commander: 'commander-leading' },
      },
      commanders: { ...s.military.commanders, south: [leading, idle] },
    },
  }
  // Spending 1.7 + 3 + 1 = 5.7 a month; an income of 11.75 allows 4.7, so only the idle commander goes.
  s = setStock(earning(s, 'south', 11.75), 'south', 'gold', -fixed(10))
  const first = aiDay({ ...eveOfSouth(s), day: eveOfSouth(s).day + 1 }, rules)
  expect(first.military.commanders.south!.map((c) => c.id)).toEqual(['commander-leading'])
  expect(first.military.armies['army-1']!.regiments.map((r) => r.unit)).toEqual(['levy', 'knight'])
})

test('a think in debt dismisses every commander leading no army, though its budget would carry them', () => {
  let s = onlyArmies(game(), [])
  const idle = { ...s.military.candidates.south![0]!, id: 'commander-idle' }
  s = { ...s, military: { ...s.military, commanders: { ...s.military.commanders, south: [idle] } } }
  // An income of 20 allows 8 a month, far above one commander's salary.
  s = earning(s, 'south', 20)
  const think = (t: GameState) => aiDay({ ...eveOfSouth(t), day: eveOfSouth(t).day + 1 }, rules)
  expect(think(setStock(s, 'south', 'gold', -fixed(1))).military.commanders.south).toEqual([])
  // Out of debt, the budget decides: it keeps him.
  expect(think(setStock(s, 'south', 'gold', fixed(1))).military.commanders.south).toEqual([idle])
})

test('a think over its budget on a thin treasury sheds regiments down to its share at once', () => {
  // 3 knights and 4 levies cost 5.3 a month; an income of 10 allows 4 (40%) and 5 gold can't carry the gap.
  let s = onlyArmies(game(), [])
  s = addArmy(s, rules, 'army-1', 'south', 'c', [
    'knight',
    'knight',
    'knight',
    'levy',
    'levy',
    'levy',
    'levy',
  ])
  s = setStock(earning(s, 'south', 10), 'south', 'gold', fixed(5))
  const after = aiDay({ ...eveOfSouth(s), day: eveOfSouth(s).day + 1 }, rules)
  // The four levies, then a knight: five disbandings, past the three actions a month.
  expect(after.military.armies['army-1']!.regiments.map((r) => r.unit)).toEqual([
    'knight',
    'knight',
  ])
})

test('a think in a crisis counts only what it can disband: a regiment in battle stays, an idle one goes', () => {
  // Two levies cost 0.4 a month; an income of 0.5 allows 0.2, and there is no gold. The first is fighting.
  let s = onlyArmies(game(), [])
  s = addArmy(s, rules, 'army-1', 'south', 'd', ['levy'], { morale: fixed(5) })
  s = addArmy(s, rules, 'army-2', 'south', 'c', ['levy'])
  s = addArmy(s, rules, 'army-3', REBELS, 'd', ['rebels'], { morale: fixed(5) })
  s = addBattle(s, ['army-3'], ['army-1'])
  s = setStock(earning(s, 'south', 0.5), 'south', 'gold', 0)
  const after = aiDay({ ...eveOfSouth(s), day: eveOfSouth(s).day + 1 }, rules)
  expect(after.military.armies['army-1']!.regiments).toHaveLength(1)
  expect(after.military.armies['army-2']).toBeUndefined()
})

test('a think over its budget with gold to carry it keeps its army', () => {
  let s = onlyArmies(game(), [])
  s = addArmy(s, rules, 'army-1', 'south', 'c', ['knight', 'knight', 'knight', 'levy'])
  s = setStock(earning(s, 'south', 10), 'south', 'gold', fixed(1000))
  const after = aiDay({ ...eveOfSouth(s), day: eveOfSouth(s).day + 1 }, rules)
  expect(after.military.armies['army-1']!.regiments).toHaveLength(4)
})

test('the game day runs the AI', () => {
  let s = onlyArmies(game(), [])
  s = addArmy(s, rules, 'army-1', 'south', 'c', ['levy', 'knight'])
  s = setStock(earning(s, 'south', 3.75), 'south', 'gold', -fixed(1))
  const after = advanceDay(eveOfSouth(s), rules)
  expect(after.military.armies['army-1']!.regiments.map((r) => r.unit)).toEqual(['knight'])
})

test('a profile comes from the countries table, else a dormant country rebel_state, else its faction, else defensive', () => {
  expect(baseProfileOf(rules, 'north').id).toBe('defensive')
  expect(baseProfileOf(rules, 'south').id).toBe('southern')
  const p = baseProfileOf(rules, 'south')
  expect(isRival(rules, p, 'north')).toBe(true)
  expect(isFriend(rules, p, 'north')).toBe(false)
})

test('a think takes the war moves: south starts souring its relationship with north, its rival', () => {
  // An army of its own puts north within reach.
  const armed = addArmy(onlyArmies(game(), []), rules, 'army-9', 'south', 'c', ['knight'])
  const s = withRelation(withPower(armed, 'south', 50), 'south', 'north', 50)
  const after = aiDay({ ...eveOfSouth(s), day: eveOfSouth(s).day + 1 }, rules)
  expect(after.diplomacy.actions).toContainEqual({ from: 'south', to: 'north', kind: 'damage' })
})

test('the think sets tax and research beyond actionsPerMonth', () => {
  const idle = withRules((x) => {
    x.ai = {
      ...x.ai,
      profiles: x.ai.profiles.map((p) => (p.id === 'southern' ? { ...p, actionsPerMonth: 0 } : p)),
    }
  })
  let s = newGame(idle, 1, 'north', { ai: true })
  const south = s.countries.south!
  s = { ...s, countries: { ...s.countries, south: { ...south, stability: fixed(70) } } }
  const eve = eveOfSouth(s)
  const after = aiDay({ ...eve, day: eve.day + 1 }, idle)
  expect(after.countries.south!.taxLevel).toBe('high')
  expect(after.research.south!.active.production).toBeDefined()
})

test('in debt the think fires its costliest advisor, one a think', () => {
  let s = withAdvisor(withAdvisor(game(), 'south', 'treasury', 2), 'south', 'justice', 4)
  s = setStock(s, 'south', 'gold', -fixed(10))
  const eve = eveOfSouth(s)
  const after = aiDay({ ...eve, day: eve.day + 1 }, rules)
  expect(Object.keys(after.countries.south!.advisors)).toEqual(['treasury'])
})

test('a think runs the navy setting, then ships and admirals one each', () => {
  const r = withSouthPort()
  let s = newGame(r, 1, 'north', { ai: true })
  for (const stock of ['gold', 'goods', 'equipment'] as const)
    s = setStock(s, 'south', stock, fixed(1000))
  s = earning(s, 'south', 100)
  s = dockWarship(dockWarship(s, r, 'south', 'c', 'caravel'), r, 'south', 'c', 'caravel')
  let day = s.day + 1
  while (fromDayNumber(r.calendar, day).day !== 2) day++
  s = aiDay({ ...s, day }, r)
  // Kept its two caravels, then raised a carrack; hired an admiral.
  expect(s.navy.targets.c).toEqual({ caravel: 2, carrack: 1, galley: 0, galleon: 0 })
  expect(s.navy.admirals.south).toHaveLength(1)
})

test('a think in debt runs the navy crisis first: the warships go', () => {
  const r = withSouthPort()
  let s = newGame(r, 1, 'north', { ai: true })
  s = dockWarship(s, r, 'south', 'c', 'carrack')
  s = setStock(earning(s, 'south', 1), 'south', 'gold', -fixed(50))
  let day = s.day + 1
  while (fromDayNumber(r.calendar, day).day !== 2) day++
  s = aiDay({ ...s, day }, r)
  expect(s.navy.merchant.south).toMatchObject({ carrack: 1 })
  expect(Object.values(s.navy.fleets).filter((f) => f.country === 'south')).toEqual([])
})

test('a swap happens whole or not at all', () => {
  // South rich at peace with two spears, allowed `actions` commands a month.
  const after = (actions: number) => {
    const r = withRules((x) => {
      x.ai = {
        ...x.ai,
        idleGold: { months: 24, drawdownMonths: 60 },
        swapShare: percent(10),
        // No rival or target, so nothing else uses its actions.
        countries: {},
        profiles: x.ai.profiles.map((p) => ({ ...p, actionsPerMonth: actions })),
      }
    })
    let s = onlyArmies(newGame(r, 1, 'north', { ai: true }), [])
    s = addArmy(s, r, 'army-1', 'south', 'c', ['spear', 'spear'])
    s = setStock(
      setStock(earning(s, 'south', 100), 'south', 'gold', fixed(10_000)),
      'south',
      'equipment',
      fixed(20_000),
    )
    const eve = eveOfSouth(s)
    const { military } = aiDay({ ...eve, day: eve.day + 1 }, r)
    return [
      Object.values(military.armies).flatMap((a) => a.regiments.map((x) => x.unit)),
      military.training.map((t) => t.unit),
    ]
  }
  expect(after(2)).toEqual([['spear'], ['knight']])
  // One action isn't enough for both: it keeps its spears.
  expect(after(1)).toEqual([['spear', 'spear'], []])
})
