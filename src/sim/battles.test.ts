import { expect, test } from 'vitest'
import {
  armyPower,
  battleOf,
  hostile,
  lossRatio,
  moraleExtra,
  moraleLoss,
  sidePower,
  takeLosses,
} from './battles'
import { emptyLedger } from './economy-state'
import { fixed, mul, ONE, percent } from './fixed'
import { newGame, type GameRules, type GameState } from './game'
import { REBELS, type Battle } from './military'
import { withMeter, BALANCE_METER, withFaction, seironeRules, withHeritage } from './test-rules'
import {
  withBuildings,
  addArmy,
  addBattle,
  addCommander,
  onlyArmies,
  testRules,
  withRulerTrait,
  withRules,
  withResearchBonuses,
  withWar,
} from './test-rules'

const rules = testRules()
const empty = (r: GameRules = rules) => onlyArmies(newGame(r, 1, 'north'), [])

/** North's army-1 attacking rebels' army-2 in a (plains), both full. */
function fight(
  attackers: string[],
  defenders: string[],
  r: GameRules = rules,
  edit: (s: GameState) => GameState = (s) => s,
): GameState {
  let s = empty(r)
  s = addArmy(s, r, 'army-1', 'north', 'a', attackers)
  s = addArmy(s, r, 'army-2', REBELS, 'a', defenders)
  return addBattle(edit(s), ['army-1'], ['army-2'], { day: 1 })
}
const battle = (s: GameState): Battle => s.military.battles['battle-1']!

test('the rebels are hostile to everyone, and the sides of a war to each other', () => {
  const peace = newGame(rules, 1, 'north')
  expect(hostile(peace, 'north', REBELS)).toBe(true)
  expect(hostile(peace, REBELS, 'south')).toBe(true)
  expect(hostile(peace, 'north', 'south')).toBe(false)
  expect(hostile(peace, REBELS, REBELS)).toBe(false)
  expect(hostile(withWar(peace, ['north'], ['south']), 'south', 'north')).toBe(true)
  const s = fight(['levy'], ['rebels'])
  expect(battleOf(s, 'army-1')?.id).toBe('battle-1')
  expect(battleOf(s, 'army-2')?.id).toBe('battle-1')
  expect(battleOf(s, 'army-9')).toBeNull()
})

test('power is stat × soldiers ÷ 1,000 at full morale on plains', () => {
  const s = fight(['levy', 'levy'], ['rebels'])
  const power = sidePower(s, rules, battle(s), 'attacker', 3)
  expect(power.units).toBe(fixed(4))
  expect(power.commander).toBe(ONE)
  expect(power.dice).toBe(ONE)
  expect(power.total).toBe(fixed(4))
  expect(sidePower(s, rules, battle(s), 'defender', 3).total).toBe(fixed(2))
})

/** `s` with army-1 landing in battle-1 at `penalty`. */
const landing = (s: GameState, penalty: number): GameState => ({
  ...s,
  military: {
    ...s.military,
    battles: { 'battle-1': { ...battle(s), landing: { 'army-1': penalty } } },
  },
})

test('a landing army fights at -50% attack and defense', () => {
  const s = landing(fight(['levy', 'levy'], ['rebels']), -percent(50))
  const power = sidePower(s, rules, battle(s), 'attacker', 3)
  expect(power.landing).toBe(-percent(50))
  expect(power.total).toBe(fixed(2))
  expect(sidePower(s, rules, battle(s), 'defender', 3).landing).toBe(0)
})

test('regiments that land freely take no landing penalty', () => {
  // A sellsword lands freely: the levy's 2 is halved, the sellsword's 6 is not.
  const s = landing(fight(['levy', 'sellsword'], ['rebels']), -percent(50))
  const power = sidePower(s, rules, battle(s), 'attacker', 3)
  expect(power.total).toBe(fixed(7))
  expect(power.landing).toBe(-percent(12.5))
})

test("the die multiplies a side's power by the table", () => {
  const s = fight(['levy', 'levy'], ['rebels'])
  expect(sidePower(s, rules, battle(s), 'attacker', 1).total).toBe(fixed(3))
  expect(sidePower(s, rules, battle(s), 'attacker', 2).total).toBe(fixed(3.4))
  expect(sidePower(s, rules, battle(s), 'attacker', 6).total).toBe(fixed(5))
})

test('terrain, matchups and the morale penalty add up inside each regiment', () => {
  // A spear (strong against cavalry) attacking knights: +25%.
  let s = empty()
  s = addArmy(s, rules, 'army-1', 'north', 'a', ['spear'])
  s = addArmy(s, rules, 'army-2', REBELS, 'a', ['knight'])
  s = addBattle(s, ['army-1'], ['army-2'], { day: 1 })
  const full = sidePower(s, rules, battle(s), 'attacker', 3)
  expect(full.matchups).toBe(percent(25))
  expect(full.total).toBe(fixed(7.5))
  // At half morale: −25%.
  const half = {
    ...s,
    military: {
      ...s.military,
      armies: {
        ...s.military.armies,
        'army-1': { ...s.military.armies['army-1']!, morale: fixed(10) },
      },
    },
  }
  expect(sidePower(half, rules, battle(half), 'attacker', 3).morale).toBe(-percent(25))
  expect(sidePower(half, rules, battle(half), 'attacker', 3).total).toBe(fixed(6))
  // A plains rule of −15% for spears.
  const r = withRules((x) => {
    const spear = x.military.units.find((u) => u.id === 'spear')!
    spear.terrain = { plains: { attack: percent(-15), defense: percent(-15), mobility: 0 } }
  })
  const plains = sidePower(s, r, battle(s), 'attacker', 3)
  expect(plains.terrain).toBe(-percent(15))
  expect(plains.total).toBe(fixed(6.6))
})

test('a weak-against matchup lowers the stat it fights with, scaled by the enemy share', () => {
  const r = withRules((x) => {
    x.military.units.find((u) => u.id === 'rebels')!.weakAgainst = ['cavalry']
  })
  let s = empty(r)
  s = addArmy(s, r, 'army-1', 'north', 'a', ['knight', 'levy'])
  s = addArmy(s, r, 'army-2', REBELS, 'a', ['rebels'])
  s = addBattle(s, ['army-1'], ['army-2'], { day: 1 })
  // Half the attacker's regiments are cavalry: 2 defense × (1 − 25% × ½).
  const power = sidePower(s, r, battle(s), 'defender', 3)
  expect(power.matchups).toBe(-percent(12.5))
  expect(power.total).toBe(fixed(1.75))
})

test("the best commander, archers on attack, the ruler's trait and food shortage multiply", () => {
  const r = withRules((x) => {
    x.dynasty.traits.push({
      ...x.dynasty.traits[0]!,
      id: 'conqueror',
      chance: 0,
      stability: 0,
      attack: percent(10),
      defense: percent(10),
    })
  })
  const lastMonth = {
    ...emptyLedger(),
    food: { ...emptyLedger().food, eaten: -fixed(80) },
    foodUnmet: fixed(20),
  }
  const s = fight(['spear', 'spear', 'archer', 'archer'], ['rebels'], r, (g) => {
    const led = addCommander(withRulerTrait(g, 'north', 'conqueror'), 'north', 'cmd-1', 3, 1)
    const army = led.military.armies['army-1']!
    return {
      ...led,
      countries: { ...led.countries, north: { ...led.countries.north!, lastMonth } },
      military: {
        ...led.military,
        armies: { ...led.military.armies, 'army-1': { ...army, commander: 'cmd-1' } },
      },
    }
  })
  const attack = sidePower(s, r, battle(s), 'attacker', 3)
  expect(attack.units).toBe(fixed(16))
  expect(attack.commander).toBe(fixed(1.3))
  expect(attack.archers).toBe(percent(10))
  expect(attack.trait).toBe(percent(10))
  expect(attack.food).toBe(-percent(10))
  // 16 × (1 + 10% + 10%) × 0.9 × 1.3
  expect(attack.total).toBe(fixed(22.464))
  // Defending, the same army: no archers; 12 × 1.1 × 0.9 × 1.1.
  const swapped = addBattle(s, ['army-2'], ['army-1'], { day: 1 })
  const defense = sidePower(swapped, r, battle(swapped), 'defender', 3)
  expect(defense.archers).toBe(0)
  expect(defense.commander).toBe(fixed(1.1))
  expect(defense.total).toBe(fixed(13.068))
})

test("a regiment's factor never goes below 0", () => {
  const r = withRules((x) => {
    const rebels = x.military.units.find((u) => u.id === 'rebels')!
    rebels.weakAgainst = ['cavalry']
    rebels.terrain = { plains: { attack: percent(-90), defense: percent(-90), mobility: 0 } }
  })
  let s = empty(r)
  s = addArmy(s, r, 'army-1', 'north', 'a', ['knight'])
  s = addArmy(s, r, 'army-2', REBELS, 'a', ['rebels'], { morale: 0 })
  s = addBattle(s, ['army-1'], ['army-2'], { day: 1 })
  expect(sidePower(s, r, battle(s), 'defender', 6).total).toBe(0)
})

test('a side with no power loses all its morale and the ratio stays within 1/3..3', () => {
  let s = empty()
  s = addArmy(s, rules, 'army-1', 'north', 'a', ['levy'])
  s = addArmy(s, rules, 'army-2', REBELS, 'a', ['rebels'])
  const beaten = s.military.armies['army-2']!
  s = {
    ...s,
    military: {
      ...s.military,
      armies: {
        ...s.military.armies,
        'army-2': { ...beaten, regiments: beaten.regiments.map((g) => ({ ...g, soldiers: 0 })) },
      },
    },
  }
  s = addBattle(s, ['army-1'], ['army-2'], { day: 1 })
  expect(sidePower(s, rules, battle(s), 'defender', 6).total).toBe(0)
  const morale = s.military.armies['army-2']!.morale
  expect(moraleLoss(s, rules, battle(s), 'defender', 0, fixed(2))).toBeGreaterThanOrEqual(morale)
  expect(lossRatio(rules, fixed(2), 0)).toBe(fixed(3))
  expect(lossRatio(rules, 0, fixed(2))).toBe(333_333)
  expect(lossRatio(rules, 0, 0)).toBe(ONE)
  expect(lossRatio(rules, fixed(10), fixed(1))).toBe(fixed(3))
  expect(lossRatio(rules, fixed(1), fixed(10))).toBe(333_333)
  expect(lossRatio(rules, fixed(3), fixed(2))).toBe(fixed(1.5))
})

test('losses follow the ratio, elite lose 20% fewer', () => {
  const s = fight(['levy', 'knight'], ['rebels'])
  const army = s.military.armies['army-1']!
  // Ratio 2: the defender's rate, 3% a day.
  const hit = takeLosses(rules, [army], mul(rules.military.battle.loss, fixed(2)))
  expect(hit.armies[0]!.regiments[0]!.soldiers).toBe(fixed(970))
  expect(hit.armies[0]!.regiments[1]!.soldiers).toBe(fixed(976))
  expect(hit.lost).toBe(fixed(54))
  // The attacker's rate at ratio 2: 0.75%.
  const light = takeLosses(rules, [army], rules.military.battle.loss / 2)
  expect(light.armies[0]!.regiments[0]!.soldiers).toBe(fixed(992.5))
})

test("morale drain is the power ratio plus the enemy's artillery, battlemages and early shock", () => {
  const extras = ['siege', 'siege', 'mage', 'knight']
  const day = (n: number, own: string[]) => {
    let s = empty()
    s = addArmy(s, rules, 'army-1', 'north', 'a', extras)
    s = addArmy(s, rules, 'army-2', REBELS, 'a', own)
    s = addBattle(s, ['army-1'], ['army-2'], { day: n })
    return moraleLoss(s, rules, battle(s), 'defender', fixed(10), fixed(20))
  }
  // 1 × 20 ÷ 10, + 0.5 × 2 artillery + 0.3 battlemage + 1 shock in the first 3 days.
  expect(day(1, ['spear'])).toBe(fixed(4.3))
  expect(day(3, ['spear'])).toBe(fixed(4.3))
  expect(day(4, ['spear'])).toBe(fixed(3.3))
  // A side all base takes the extras double; all elite, half.
  expect(day(1, ['rebels'])).toBe(fixed(2 + 4.6))
  expect(day(1, ['knight'])).toBe(fixed(2 + 1.15))
})

test('the morale drain holds the power ratio within 1/3..3, as losses do', () => {
  const s = fight(['knight'], ['rebels'])
  const extra = moraleExtra(s, rules, battle(s), 'defender')
  const drain = (own: number, enemy: number) =>
    moraleLoss(s, rules, battle(s), 'defender', fixed(own), fixed(enemy)) - extra
  // 37 against 4: a ratio of 9.25 drains 3, not 9.25.
  expect(drain(4, 37)).toBe(fixed(3))
  // A lopsided ratio far past the limit drains 3 too, without throwing.
  expect(drain(1, 5_000)).toBe(fixed(3))
  // The stronger side loses at least a third.
  expect(drain(37, 4)).toBe(333_333)
  // Within the limits the ratio counts as it is.
  expect(drain(10, 20)).toBe(fixed(2))
})

test('the extra morale drain is the part from the enemy artillery, battlemages and early shock', () => {
  const extra = (n: number, own: string[]) => {
    let s = empty()
    s = addArmy(s, rules, 'army-1', 'north', 'a', ['siege', 'siege', 'mage', 'knight'])
    s = addArmy(s, rules, 'army-2', REBELS, 'a', own)
    s = addBattle(s, ['army-1'], ['army-2'], { day: n })
    return {
      extra: moraleExtra(s, rules, battle(s), 'defender'),
      none: moraleExtra(s, rules, battle(s), 'attacker'),
    }
  }
  expect(extra(1, ['spear'])).toEqual({ extra: fixed(2.3), none: 0 })
  expect(extra(4, ['spear']).extra).toBe(fixed(1.3))
  expect(extra(1, ['rebels']).extra).toBe(fixed(4.6))
  expect(extra(1, ['knight']).extra).toBe(fixed(1.15))
})

test('the breakdown multiplies back to the total', () => {
  const r = withRules((x) => {
    const spear = x.military.units.find((u) => u.id === 'spear')!
    spear.terrain = { plains: { attack: percent(-15), defense: percent(-15), mobility: 0 } }
  })
  let s = empty(r)
  s = addArmy(s, r, 'army-1', 'north', 'a', ['spear', 'spear', 'archer'])
  s = addArmy(s, r, 'army-2', REBELS, 'a', ['knight', 'rebels'])
  s = addCommander(s, 'north', 'cmd-1', 2, 2)
  s = {
    ...s,
    military: {
      ...s.military,
      armies: {
        ...s.military.armies,
        'army-1': { ...s.military.armies['army-1']!, commander: 'cmd-1' },
      },
    },
  }
  s = addBattle(s, ['army-1'], ['army-2'], { day: 1 })
  const p = sidePower(s, r, battle(s), 'attacker', 5)
  const back = mul(
    mul(
      mul(mul(p.units, ONE + p.terrain + p.matchups + p.morale), ONE + p.archers + p.trait),
      ONE + p.food,
    ),
    mul(p.commander, p.dice),
  )
  // Each weighted part is rounded to a millionth: the product drifts by a few.
  expect(Math.abs(back - p.total)).toBeLessThanOrEqual(100)
})

test("a huge side's power stays exact: 400 knights in two armies, archers, a 6/6 commander and a 6", () => {
  // Knights attack 10: 4,000 power before any bonus, past what a plain product of two fixed numbers holds
  // once the archers, the commander and the die multiply it.
  const knights = Array(200).fill('knight')
  let s = empty()
  s = addArmy(s, rules, 'army-1', 'north', 'a', [...knights, ...Array(5).fill('archer')], {
    commander: 'cmd-1',
  })
  s = addArmy(s, rules, 'army-3', 'north', 'a', [...knights, ...Array(5).fill('archer')])
  s = addCommander(s, 'north', 'cmd-1', 6, 6)
  s = addArmy(s, rules, 'army-2', REBELS, 'a', Array(10).fill('rebels'))
  s = addBattle(s, ['army-1', 'army-3'], ['army-2'], { day: 1 })
  const battle = s.military.battles['battle-1']!
  const power = sidePower(s, rules, battle, 'attacker', 6)
  expect(power.commander).toBe(fixed(1.6))
  expect(power.dice).toBe(fixed(1.25))
  // Each army: (2,000 knights' + 10 archers' power) × (1 + archers' bonus), then × 1.6 × 1.25.
  const archers = power.archers
  expect(archers).toBeGreaterThan(0)
  const perArmy = power.units / 2
  const expected = Math.round(2 * ((perArmy * (ONE + archers)) / ONE) * 1.6 * 1.25)
  expect(Math.abs(power.total - expected)).toBeLessThanOrEqual(10)
  expect(Number.isSafeInteger(power.total)).toBe(true)
  // The defender's morale loss and the loss ratio take that power without throwing.
  expect(() => moraleLoss(s, rules, battle, 'defender', fixed(1), power.total)).not.toThrow()
  expect(lossRatio(rules, power.total, fixed(1))).toBe(rules.military.battle.ratioLimit)
})

test("a fortress gives its holder's side +20% defense when defending, and nothing when attacking", () => {
  const defending = (fortress: boolean) => {
    let s = empty()
    if (fortress) s = withBuildings(s, 'a', ['royal_palace', 'fortress'])
    s = addArmy(s, rules, 'army-1', 'north', 'a', ['levy', 'levy'])
    s = addArmy(s, rules, 'army-2', REBELS, 'a', ['rebels'])
    return addBattle(s, ['army-2'], ['army-1'], { day: 1 })
  }
  const walls = sidePower(defending(true), rules, battle(defending(true)), 'defender', 3)
  const open = sidePower(defending(false), rules, battle(defending(false)), 'defender', 3)
  expect(walls.fortress).toBe(percent(20))
  expect(open.fortress).toBe(0)
  expect(walls.total).toBe(mul(open.total, ONE + percent(20)))
  // The rebels attacking get nothing from it.
  expect(sidePower(defending(true), rules, battle(defending(true)), 'attacker', 3).fortress).toBe(0)
  // North attacking out of its own fortress gets nothing either.
  const sally = fight(['levy'], ['rebels'], rules, (s) =>
    withBuildings(s, 'a', ['royal_palace', 'fortress']),
  )
  expect(sidePower(sally, rules, battle(sally), 'attacker', 3).fortress).toBe(0)
})

test("Drill raises an army's attack in the bracket with the trait", () => {
  const without = fight(['levy', 'levy'], ['rebels'])
  const s = withResearchBonuses(without, 'north', { 'army.attack': percent(10) })
  const before = sidePower(without, rules, battle(without), 'attacker', 3)
  const power = sidePower(s, rules, battle(s), 'attacker', 3)
  expect(before.research).toBe(0)
  expect(power.research).toBe(percent(10))
  expect(power.total).toBe(mul(before.total, ONE + percent(10)))
})

test('defense research counts when defending', () => {
  const plain = addBattle(fight(['levy', 'levy'], ['rebels']), ['army-2'], ['army-1'], { day: 1 })
  const s = withResearchBonuses(plain, 'north', { 'army.defense': percent(10) })
  const before = sidePower(plain, rules, battle(plain), 'defender', 3)
  const power = sidePower(s, rules, battle(s), 'defender', 3)
  expect(power.research).toBe(percent(10))
  expect(power.total).toBe(mul(before.total, ONE + percent(10)))
  // Attack research does nothing for a defender.
  const attackOnly = withResearchBonuses(plain, 'north', { 'army.attack': percent(10) })
  expect(sidePower(attackOnly, rules, battle(attackOnly), 'defender', 3).research).toBe(0)
})

test('a cap holds attack at +25%', () => {
  const r = withRules((x) => {
    x.research.caps = { ...x.research.caps, 'army.attack': percent(25) }
  })
  const s = withResearchBonuses(fight(['levy'], ['rebels'], r), 'north', {
    'army.attack': percent(40),
  })
  expect(sidePower(s, r, battle(s), 'attacker', 3).research).toBe(percent(25))
})

test('rebels take no research', () => {
  const s = fight(['levy'], ['rebels'])
  const withRebelResearch: GameState = {
    ...s,
    research: {
      ...s.research,
      [REBELS]: { ...s.research.north!, bonuses: { 'army.defense': percent(10) } },
    },
  }
  expect(sidePower(withRebelResearch, rules, battle(s), 'defender', 3).research).toBe(0)
})

test("each allied army takes its own country's research", () => {
  let s = empty()
  s = addArmy(s, rules, 'army-1', 'north', 'a', ['levy', 'levy'])
  s = addArmy(s, rules, 'army-3', 'south', 'a', ['levy', 'levy'])
  s = addArmy(s, rules, 'army-2', REBELS, 'a', ['rebels'])
  s = addBattle(s, ['army-1', 'army-3'], ['army-2'], { day: 1 })
  s = withResearchBonuses(s, 'north', { 'army.attack': percent(10) })
  const power = sidePower(s, rules, battle(s), 'attacker', 3)
  expect(power.research).toBe(percent(5))
  // North's half × 1.1 and south's half × 1: the whole × 1.05.
  const without = withResearchBonuses(s, 'north', {})
  expect(power.total).toBe(
    mul(sidePower(without, rules, battle(s), 'attacker', 3).total, ONE + percent(5)),
  )
})

test("a defended fortress gives its controller's Fortification", () => {
  let s = withBuildings(empty(), 'a', ['royal_palace', 'fortress'])
  s = addArmy(s, rules, 'army-1', 'north', 'a', ['levy', 'levy'])
  s = addArmy(s, rules, 'army-2', REBELS, 'a', ['rebels'])
  s = addBattle(s, ['army-2'], ['army-1'], { day: 1 })
  s = withResearchBonuses(s, 'north', { 'building.fortress.efficiency': percent(15) })
  expect(sidePower(s, rules, battle(s), 'defender', 3).fortress).toBe(percent(23))
})

test("the faction's attack joins research in the battle bracket", () => {
  const muberk = withFaction(rules, 'north', 'muberk', [BALANCE_METER])
  const plain = fight(['levy', 'levy'], ['rebels'])
  const before = sidePower(plain, rules, battle(plain), 'attacker', 3)
  const at50 = fight(['levy', 'levy'], ['rebels'], muberk)
  const power = sidePower(at50, muberk, battle(at50), 'attacker', 3)
  expect(before.faction).toBe(0)
  expect(power.faction).toBe(50_000)
  expect(power.research).toBe(before.research)
  expect(power.total).toBe(mul(before.total, ONE + percent(5)))
  const at72 = withMeter(at50, 'north', 'balanceOfPower', fixed(72.5))
  expect(sidePower(at72, muberk, battle(at72), 'attacker', 3).faction).toBe(100_000)
  // Beside Drill's 10%, the bracket adds them.
  const drilled = withResearchBonuses(at50, 'north', { 'army.attack': percent(10) })
  expect(sidePower(drilled, muberk, battle(drilled), 'attacker', 3).total).toBe(
    mul(before.total, ONE + percent(15)),
  )
})

test('Battle Engines fight at half attack in a coal shortage', () => {
  const seirone = seironeRules()
  /** North's last month: `burned` of 1 coal. */
  const coal =
    (burned: number) =>
    (s: GameState): GameState => {
      const north = s.countries.north!
      const ledger = emptyLedger()
      const lastMonth = {
        ...ledger,
        coal: { ...ledger.coal, burned: -fixed(burned) },
        coalWanted: fixed(1),
      }
      return { ...s, countries: { ...s.countries, north: { ...north, lastMonth } } }
    }
  const met = fight(['levy', 'engineer'], ['rebels'], seirone, coal(1))
  const short = fight(['levy', 'engineer'], ['rebels'], seirone, coal(0.4))
  const full = sidePower(met, seirone, battle(met), 'attacker', 3)
  const half = sidePower(short, seirone, battle(short), 'attacker', 3)
  expect(full.coalShort).toBe(false)
  expect(half.coalShort).toBe(true)
  // The engineer's 2 attack halves to 1; the levy's 2 stands.
  expect(half.units).toBe(full.units - fixed(1))
  // Defending, the engines' defense stands.
  const defending = sidePower(short, seirone, battle(short), 'defender', 3)
  expect(defending.coalShort).toBe(false)
})

/** North's last month: `taken` of 1 equipment upkeep. */
const equipped =
  (taken: number) =>
  (s: GameState): GameState => {
    const north = s.countries.north!
    const ledger = emptyLedger()
    const lastMonth = {
      ...(north.lastMonth ?? ledger),
      equipment: { ...ledger.equipment, upkeep: -fixed(taken) },
      equipmentWanted: fixed(1),
    }
    return { ...s, countries: { ...s.countries, north: { ...north, lastMonth } } }
  }

test("an equipment shortage weakens equipped regiments' attack and defense, not levies or mercenaries", () => {
  const met = fight(['knight', 'levy'], ['rebels'], rules, equipped(1))
  const none = fight(['knight', 'levy'], ['rebels'], rules, equipped(0))
  const full = sidePower(met, rules, battle(met), 'attacker', 3)
  const short = sidePower(none, rules, battle(none), 'attacker', 3)
  expect(full.equipment).toBe(0)
  // The knight's 10 attack falls to 5; the levy's 2 stands: 12 becomes 7.
  expect(full.units).toBe(fixed(12))
  expect(short.units).toBe(fixed(7))
  expect(short.equipment).toBe(-Math.round((fixed(5) * 1e6) / fixed(12)))
  // Defending, the knight's 7 defense falls to 3.5 as well.
  const defend = (s: GameState) => {
    const d = addBattle(s, ['army-2'], ['army-1'], { day: 1 })
    return sidePower(d, rules, d.military.battles['battle-2'] ?? battle(d), 'defender', 3)
  }
  expect(defend(none).units).toBe(defend(met).units - fixed(3.5))
  // A mercenary knight brings its own gear.
  const hired = (s: GameState): GameState => {
    const army = s.military.armies['army-1']!
    const regiments = army.regiments.map((r) => ({
      ...r,
      mercenary: { ends: 999_999, totalDays: 0 },
    }))
    return {
      ...s,
      military: {
        ...s.military,
        armies: { ...s.military.armies, 'army-1': { ...army, regiments } },
      },
    }
  }
  const mercenary = fight(['knight'], ['rebels'], rules, (s) => hired(equipped(0)(s)))
  expect(sidePower(mercenary, rules, battle(mercenary), 'attacker', 3).units).toBe(fixed(10))
})

test('a Battle Engine short of coal and of equipment attacks at a quarter', () => {
  const seirone = seironeRules()
  const coal = (s: GameState): GameState => {
    const north = s.countries.north!
    const lastMonth = {
      ...(north.lastMonth ?? emptyLedger()),
      coal: { ...emptyLedger().coal, burned: 0 },
      coalWanted: fixed(1),
    }
    return { ...s, countries: { ...s.countries, north: { ...north, lastMonth } } }
  }
  const s = fight(['engineer'], ['rebels'], seirone, (x) => equipped(0)(coal(x)))
  const power = sidePower(s, seirone, battle(s), 'attacker', 3)
  expect(power.coalShort).toBe(true)
  // The engineer's 2 attack: halved by coal, then halved again by the equipment.
  expect(power.units).toBe(fixed(0.5))
})

// The army heritages.

const effect = (stat: string, amount: number) => ({ stat, amount, regions: null })

/** Rebels' army-1 attacking north's army-2 of `units` in d (plains, no one's fortress). */
function defend(units: string[], r: GameRules): GameState {
  let s = empty(r)
  s = addArmy(s, r, 'army-1', REBELS, 'd', ['rebels'])
  s = addArmy(s, r, 'army-2', 'north', 'd', units)
  return addBattle(s, ['army-1'], ['army-2'], { day: 1 })
}

test('Knightly State and Nomadic Tribes: their cavalry fights 10% harder', () => {
  const knightly = withHeritage(rules, 'north', [
    effect('units.heavy_cavalry.attack', percent(10)),
    effect('units.heavy_cavalry.defense', percent(10)),
  ])
  const attack = (r: GameRules, units: string[]) => {
    const s = fight(units, ['rebels'], r)
    return sidePower(s, r, battle(s), 'attacker', 3)
  }
  expect(attack(rules, ['knight']).total).toBe(fixed(10))
  expect(attack(knightly, ['knight']).total).toBe(fixed(11))
  expect(attack(knightly, ['knight']).heritage).toBe(percent(10))
  // Infantry gets nothing.
  expect(attack(knightly, ['levy']).heritage).toBe(0)
  expect(attack(knightly, ['levy']).total).toBe(fixed(2))
  // Defending likewise: a knight's 7 is 7.7.
  const held = (r: GameRules) =>
    sidePower(defend(['knight'], r), r, battle(defend(['knight'], r)), 'defender', 3)
  expect(held(rules).total).toBe(fixed(7))
  expect(held(knightly).total).toBe(fixed(7.7))
  expect(held(knightly).heritage).toBe(percent(10))
  // Light cavalry, here a levy so tagged, under Nomadic Tribes.
  const tagged = withRules((x) => {
    x.military.units.find((u) => u.id === 'levy')!.tags.push('light_cavalry')
  })
  const nomads = withHeritage(tagged, 'north', [
    effect('units.light_cavalry.attack', percent(10)),
    effect('units.light_cavalry.defense', percent(10)),
  ])
  expect(attack(nomads, ['levy']).total).toBe(fixed(2.2))
  expect(held(nomads).heritage).toBe(0)
  expect(
    sidePower(defend(['levy'], nomads), nomads, battle(defend(['levy'], nomads)), 'defender', 3)
      .total,
  ).toBe(fixed(2.2))
})

test('Forest Folk: every unit +10% in forest, nowhere else', () => {
  const forest = withRules((x) => {
    x.provinces.find((p) => p.key === 'a')!.terrain = 'forest'
  })
  const folk = (r: GameRules) =>
    withHeritage(r, 'north', [
      effect('army.attack.forest', percent(10)),
      effect('army.defense.forest', percent(10)),
    ])
  const attack = (r: GameRules) => {
    const s = fight(['levy', 'levy'], ['rebels'], r)
    return sidePower(s, r, battle(s), 'attacker', 3)
  }
  expect(attack(folk(forest)).heritage).toBe(percent(10))
  expect(attack(folk(forest)).total).toBe(fixed(4.4))
  expect(attack(folk(rules)).heritage).toBe(0)
  expect(attack(folk(rules)).total).toBe(fixed(4))
  // Rebels in the forest have no heritage.
  const s = fight(['levy'], ['rebels'], folk(forest))
  expect(sidePower(s, folk(forest), battle(s), 'defender', 3).heritage).toBe(0)
})

test('Explorers: terrain penalties are 10% smaller, bonuses unchanged', () => {
  const ground = (terrain: string) =>
    withRules((x) => {
      x.provinces.find((p) => p.key === 'a')!.terrain = terrain
      x.military.units.find((u) => u.id === 'levy')!.terrain = {
        hills: { attack: percent(-20), defense: percent(-20), mobility: 0 },
        forest: { attack: percent(25), defense: percent(25), mobility: 0 },
      }
    })
  const explorers = (r: GameRules) =>
    withHeritage(r, 'north', [effect('army.terrainPenalty', percent(-10))])
  const attack = (r: GameRules) => {
    const s = fight(['levy'], ['rebels'], r)
    return sidePower(s, r, battle(s), 'attacker', 3)
  }
  expect(attack(ground('hills')).terrain).toBe(-percent(20))
  expect(attack(explorers(ground('hills'))).terrain).toBe(-percent(18))
  expect(attack(explorers(ground('hills'))).total).toBe(fixed(1.64))
  expect(attack(explorers(ground('forest'))).terrain).toBe(percent(25))
})

/** The commander test's fight: north's spears and archers led by a 3/1 commander, a conqueror ruler, 10% short of food. */
function ledFight(): { s: GameState; r: GameRules } {
  const r = withRules((x) => {
    x.dynasty.traits.push({
      ...x.dynasty.traits[0]!,
      id: 'conqueror',
      chance: 0,
      stability: 0,
      attack: percent(10),
      defense: percent(10),
    })
  })
  const lastMonth = {
    ...emptyLedger(),
    food: { ...emptyLedger().food, eaten: -fixed(80) },
    foodUnmet: fixed(20),
  }
  const s = fight(['spear', 'spear', 'archer', 'archer'], ['rebels'], r, (g) => {
    const led = addCommander(withRulerTrait(g, 'north', 'conqueror'), 'north', 'cmd-1', 3, 1)
    const army = led.military.armies['army-1']!
    return {
      ...led,
      countries: { ...led.countries, north: { ...led.countries.north!, lastMonth } },
      military: {
        ...led.military,
        armies: { ...led.military.armies, 'army-1': { ...army, commander: 'cmd-1' } },
      },
    }
  })
  return { s, r }
}

test("an army's power is its regiments' stat × soldiers, its standing bonuses and its commander", () => {
  const { s, r } = ledFight()
  const army = s.military.armies['army-1']!
  const attack = armyPower(s, r, army, 'attack')
  expect(attack.units).toBe(fixed(16))
  expect(attack.archers).toBe(percent(10))
  expect(attack.trait).toBe(percent(10))
  expect(attack.food).toBe(-percent(10))
  expect(attack.commander).toBe(fixed(1.3))
  expect(attack.total).toBe(fixed(22.464))
  const defense = armyPower(s, r, army, 'defense')
  expect(defense.archers).toBe(0)
  expect(defense.commander).toBe(fixed(1.1))
  expect(defense.total).toBe(fixed(13.068))
})

test('an army alone in a battle with no terrain, full morale and nothing to match against has the power the panel shows', () => {
  const { s, r } = ledFight()
  const army = s.military.armies['army-1']!
  // Roll 3 is the die's ×1.
  expect(sidePower(s, r, battle(s), 'attacker', 3).total).toBe(
    armyPower(s, r, army, 'attack').total,
  )
  const swapped = addBattle(s, ['army-2'], ['army-1'], { day: 1 })
  expect(sidePower(swapped, r, battle(swapped), 'defender', 3).total).toBe(
    armyPower(swapped, r, army, 'defense').total,
  )
})

test('a rebel army has no trait, research or faction, and an army with no soldiers has power 0', () => {
  const s = fight(['levy', 'levy'], ['rebels'])
  const rebels = armyPower(s, rules, s.military.armies['army-2']!, 'attack')
  expect([rebels.trait, rebels.research, rebels.faction, rebels.food]).toEqual([0, 0, 0, 0])
  expect(rebels.total).toBe(rebels.units)
  const army = s.military.armies['army-1']!
  const wiped = { ...army, regiments: army.regiments.map((x) => ({ ...x, soldiers: 0 })) }
  const none = armyPower(s, rules, wiped, 'attack')
  expect([none.units, none.total]).toEqual([0, 0])
})

test('an army without a commander, or one with 0 in the stat, counts ×1', () => {
  const s = fight(['levy', 'levy'], ['rebels'])
  const army = s.military.armies['army-1']!
  expect(armyPower(s, rules, army, 'attack').commander).toBe(ONE)
  const led = addCommander(s, 'north', 'cmd-1', 0, 2)
  const withZero = { ...army, commander: 'cmd-1' }
  expect(armyPower(led, rules, withZero, 'attack').commander).toBe(ONE)
  expect(armyPower(led, rules, withZero, 'defense').commander).toBe(fixed(1.2))
})
