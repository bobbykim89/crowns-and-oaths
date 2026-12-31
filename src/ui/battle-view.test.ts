import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  armiesOf,
  fixed,
  newGame,
  ONE,
  percent,
  REBELS,
  type BattleDay,
  type Commander,
  type GameState,
  type PowerBreakdown,
} from '../sim'
import { addArmy, addBattle, addCommander, onlyArmies } from '../sim/test-rules'
import { battleTooltip, battleView } from './battle-view'

// The base game as Leon: Army 1 (15 regiments, 15,000 soldiers) in Leon, facing two regiments of rebels.
const { rules, text } = await loadBaseContent()
const player = 'leon'

const power = (extra: Partial<PowerBreakdown> = {}): PowerBreakdown => ({
  units: fixed(4),
  terrain: 0,
  matchups: 0,
  morale: 0,
  landing: 0,
  archers: 0,
  trait: 0,
  research: 0,
  faction: 0,
  heritage: 0,
  fortress: 0,
  food: 0,
  equipment: 0,
  coalShort: false,
  commander: ONE,
  dice: ONE,
  total: fixed(4),
  ...extra,
})
const day = (extra: Partial<PowerBreakdown> = {}): BattleDay => ({
  roll: 4,
  power: power(extra),
  lost: fixed(600),
  moraleLost: fixed(0.5),
  moraleExtra: 0,
})

/** Leon's Army 1 and two regiments of rebels in Leon, alone in the world. */
function facing(): { g: GameState; mine: string } {
  let g = newGame(rules, 1, player)
  const mine = armiesOf(g, player)[0]!.id
  g = addArmy(g, rules, 'army-90', REBELS, 'leon', ['rebels', 'rebels'])
  g = onlyArmies(g, [mine, 'army-90'])
  return { g, mine }
}

test("a battle shows both sides' soldiers, morale, dice and power", () => {
  const { g: before, mine } = facing()
  let g = addBattle(before, [mine], ['army-90'])
  const fresh = battleView(g, rules, 'battle-1', text)!
  expect(fresh.title).toBe('Battle of Leon')
  expect(fresh.province).toBe('leon')
  expect(fresh.dayText).toBe('Day 0')
  expect(fresh.attacker.diceText).toBeNull()
  expect(fresh.attacker.powerText).toBeNull()
  expect(fresh.attacker.powerLines).toEqual([])

  const battle = g.military.battles['battle-1']!
  g = {
    ...g,
    military: {
      ...g.military,
      battles: {
        'battle-1': {
          ...battle,
          day: 1,
          attacker: { ...battle.attacker, lost: fixed(1200) },
          last: { attacker: day(), defender: day({ total: fixed(2.5), dice: fixed(0.85) }) },
        },
      },
    },
  }
  const view = battleView(g, rules, 'battle-1', text)!
  expect(view.dayText).toBe('Day 1')
  expect(view.attacker).toMatchObject({
    name: 'Leon',
    roleText: 'Attacking',
    armies: [{ id: mine, title: 'Army 1 of Leon' }],
    soldiersText: '15,000',
    lostText: 'Lost 600 today, 1,200 in all',
    diceText: 'Rolled 4: ×1',
    powerText: 'Power 4',
    commanderText: 'No commander',
  })
  expect(view.attacker.morale.share).toBe(1)
  expect(view.defender.roleText).toBe('Defending')
  expect(view.defender.powerText).toBe('Power 2.5')
  expect(view.defender.diceText).toBe('Rolled 4: ×0.85')
  expect(battleView(g, rules, 'battle-9', text)).toBeNull()
})

test("the side's best commander for the stat it fights with leads it", () => {
  const { g: before, mine } = facing()
  let g = addCommander(before, player, 'commander-1', 3, 1)
  g = addCommander(g, player, 'commander-2', 1, 4)
  const named = (c: Commander): Commander => ({ ...c, given: 'aldo' })
  g = {
    ...g,
    military: {
      ...g.military,
      commanders: { [player]: g.military.commanders[player]!.map(named) },
      armies: {
        ...g.military.armies,
        [mine]: { ...g.military.armies[mine]!, commander: 'commander-1' },
      },
    },
  }
  const attacking = battleView(addBattle(g, [mine], ['army-90']), rules, 'battle-1', text)!
  expect(attacking.attacker.commanderText).toMatch(/^Aldo Venn, \d+ · Offense 3 · Defense 1$/)
  expect(attacking.defender.commanderText).toBe('No commander')
})

test("the power lines lists each cause that isn't zero, ending in the total", () => {
  const { g: before, mine } = facing()
  const g = addBattle(before, [mine], ['army-90'], {
    day: 1,
    last: {
      attacker: day({
        units: fixed(70),
        terrain: percent(-15),
        commander: fixed(1.3),
        dice: fixed(1.15),
        total: fixed(84.2),
      }),
      defender: day({ food: percent(-20), trait: percent(5), coalShort: true }),
    },
  })
  const view = battleView(g, rules, 'battle-1', text)!
  expect(view.attacker.powerLines).toEqual([
    'Units 70',
    'Terrain -15%',
    'Commander ×1.3',
    'Dice ×1.15',
    '= 84.2',
  ])
  expect(view.attacker.powerText).toBe('Power 84.2')
  expect(view.defender.powerLines).toEqual([
    'Units 4',
    "Ruler's traits +5%",
    'Food shortage -20%',
    'Coal shortage: Battle Engines at half attack',
    '= 4',
  ])
})

test('the breakdown names an equipment shortage, and a battle saved before it shows none', () => {
  const { g: before, mine } = facing()
  const g = addBattle(before, [mine], ['army-90'], {
    day: 1,
    last: { attacker: day({ equipment: percent(-25) }), defender: day() },
  })
  const view = battleView(g, rules, 'battle-1', text)!
  expect(view.attacker.powerLines).toContain('Equipment shortage -25%')
  // A side recorded before Phase 18h has no equipment field.
  const older = { ...day().power } as Partial<PowerBreakdown>
  delete older.equipment
  const saved = addBattle(before, [mine], ['army-90'], {
    day: 1,
    last: { attacker: { ...day(), power: older as PowerBreakdown }, defender: day() },
  })
  const lines = battleView(saved, rules, 'battle-1', text)!.attacker.powerLines
  expect(lines.some((l) => l.includes('NaN') || l.includes('Equipment'))).toBe(false)
})

test('the rebels are named "Rebels"', () => {
  const { g: before, mine } = facing()
  const view = battleView(addBattle(before, ['army-90'], [mine]), rules, 'battle-1', text)!
  expect(view.attacker.name).toBe('Rebels')
  expect(view.attacker.armies).toEqual([{ id: 'army-90', title: 'Rebels in Leon' }])
  expect(view.attacker.soldiersText).toBe('2,000')
  expect(view.defender.name).toBe('Leon')
})

test("the marker's tooltip names the battle, its day and both sides", () => {
  const { g: before, mine } = facing()
  const g = addBattle(before, [mine], ['army-90'], { day: 3 })
  expect(battleTooltip(g, rules, 'battle-1', text)).toEqual([
    'Battle of Leon',
    'Day 3',
    'Leon: 15,000 soldiers · morale 100%',
    'Rebels: 2,000 soldiers · morale 100%',
  ])
  expect(battleTooltip(g, rules, 'battle-9', text)).toBeNull()
})

test('the morale lost today shows what it came from', () => {
  const { g: before, mine } = facing()
  const fresh = battleView(addBattle(before, [mine], ['army-90']), rules, 'battle-1', text)!
  expect(fresh.attacker.moraleLostText).toBeNull()
  expect(fresh.attacker.moraleTooltip).toEqual([])
  const g = addBattle(before, [mine], ['army-90'], {
    day: 1,
    last: {
      attacker: { ...day(), moraleLost: fixed(0.4), moraleExtra: 0 },
      defender: { ...day(), moraleLost: fixed(2.3), moraleExtra: fixed(0.9) },
    },
  })
  const view = battleView(g, rules, 'battle-1', text)!
  expect(view.attacker.moraleLostText).toBe('Lost 0.4 morale today')
  expect(view.attacker.moraleTooltip).toEqual(["The enemy's power ÷ ours: 0.4"])
  expect(view.defender.moraleLostText).toBe('Lost 2.3 morale today')
  expect(view.defender.moraleTooltip).toEqual([
    "The enemy's power ÷ ours: 1.4",
    'Enemy artillery, battlemages and shock: 0.9',
  ])
})

test("a fortress shows in the defender's power lines", () => {
  const { g: before, mine } = facing()
  const g = addBattle(before, [mine], ['army-90'], {
    day: 1,
    last: { attacker: day(), defender: day({ fortress: percent(20) }) },
  })
  expect(battleView(g, rules, 'battle-1', text)!.defender.powerLines).toEqual([
    'Units 4',
    'Fortress +20%',
    '= 4',
  ])
})

test('the power lines shows the landing penalty', () => {
  const { g: before, mine } = facing()
  const g = addBattle(before, [mine], ['army-90'], {
    day: 1,
    last: { attacker: day({ matchups: percent(10), landing: percent(-50) }), defender: day() },
  })
  expect(battleView(g, rules, 'battle-1', text)!.attacker.powerLines).toEqual([
    'Units 4',
    'Matchups +10%',
    'Landing -50%',
    '= 4',
  ])
})

test('the power lines has a Research line', () => {
  const { g: before, mine } = facing()
  const g = addBattle(before, [mine], ['army-90'], {
    day: 1,
    last: { attacker: day({ trait: percent(5), research: percent(10) }), defender: day() },
  })
  expect(battleView(g, rules, 'battle-1', text)!.attacker.powerLines).toEqual([
    'Units 4',
    "Ruler's traits +5%",
    'Research +10%',
    '= 4',
  ])
})

test("the power lines names the faction's meter beside research", () => {
  let g = newGame(rules, 1, 'muberk')
  const mine = armiesOf(g, 'muberk')[0]!
  g = addArmy(g, rules, 'army-90', REBELS, mine.province, ['rebels', 'rebels'])
  g = onlyArmies(g, [mine.id, 'army-90'])
  g = addBattle(g, [mine.id], ['army-90'], {
    day: 1,
    last: { attacker: day({ research: percent(10), faction: percent(10) }), defender: day() },
  })
  expect(battleView(g, rules, 'battle-1', text)!.attacker.powerLines).toEqual([
    'Units 4',
    'Research +10%',
    'Balance of Power +10%',
    '= 4',
  ])
})

test('the power lines has a Heritage line', () => {
  const { g: before, mine } = facing()
  const g = addBattle(before, [mine], ['army-90'], {
    day: 1,
    last: { attacker: day({ heritage: percent(10) }), defender: day() },
  })
  expect(battleView(g, rules, 'battle-1', text)!.attacker.powerLines).toEqual([
    'Units 4',
    'Heritage +10%',
    '= 4',
  ])
})

test("each side's faction line is named by its own country, not the player's", () => {
  // Leon plays; Muberk's army attacks Leon's.
  let g = newGame(rules, 1, player)
  const mine = armiesOf(g, player)[0]!
  g = addArmy(g, rules, 'army-91', 'muberk', mine.province, ['pikemen'])
  g = onlyArmies(g, [mine.id, 'army-91'])
  g = addBattle(g, ['army-91'], [mine.id], {
    day: 1,
    last: { attacker: day({ faction: percent(5) }), defender: day() },
  })
  expect(battleView(g, rules, 'battle-1', text)!.attacker.powerLines).toContain(
    'Balance of Power +5%',
  )
})
