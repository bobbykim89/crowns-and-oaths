import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  advanceDay,
  ageOf,
  applyCommand,
  armiesOf,
  armyUpkeep,
  commanderSalary,
  daysToArrive,
  declareWar,
  siegeDays,
  fixed,
  REBELS,
  newGame,
  type Command,
  type GameState,
} from '../sim'
import {
  addArmy,
  addBattle,
  addCommander,
  onlyArmies,
  setStock,
  withPower,
  withProvince,
  withFinishedResearch,
  withRegionValue,
  withRelation,
} from '../sim/test-rules'
import {
  armyOrder,
  armyView,
  counterTooltip,
  counterViews,
  militaryPanelView,
  provinceArmies,
  recruitOptions,
} from './military-view'

// The base game as Leon: Army 1 (13 Pikemen, 2 Knights of the Realm) in Leon, Army 2 (3 Pikemen) in Santa
// Clemencia.
const { rules, text } = await loadBaseContent()
const player = 'leon'
const start = () => newGame(rules, 1, player)

function act(state: GameState, command: Command, country = player): GameState {
  const result = applyCommand(state, rules, country, command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

const first = (g: GameState) => armiesOf(g, player)[0]!
const provinceName = (key: string) => text.t(`province.${key}.name`)

/** The country (Leon unless named) with plenty of gold and equipment. */
function rich(g: GameState, country = player): GameState {
  const here = g.countries[country]!
  return {
    ...g,
    countries: {
      ...g.countries,
      [country]: {
        ...here,
        stock: { ...here.stock, gold: fixed(10_000), equipment: fixed(1_000) },
      },
    },
  }
}

test('an army view shows where it is, where it goes and in how many days', () => {
  const g = start()
  const army = first(g)
  const idle = armyView(g, rules, army.id, text, player)!
  expect(idle.title).toBe('Army 1 of Leon')
  expect(idle.whereText).toBe('In Leon')
  expect(idle.soldiersText).toBe('15,000 / 15,000')
  expect(idle.morale.share).toBe(1)
  expect(idle.commander).toBeNull()
  expect(idle.regiments).toEqual([
    {
      text: 'Pikemen ×13',
      soldiersText: '13,000',
      statsText: 'Attack 5 · Defense 5 · Mobility 5 · Morale 2',
    },
    {
      text: 'Knights of the Realm ×2',
      soldiersText: '2,000',
      statsText: 'Attack 9 · Defense 8 · Mobility 5 · Morale 3',
    },
  ])
  expect(idle.upkeepText).toMatch(/^Upkeep [\d.]+ gold a month$/)
  expect(idle.supplyText).toMatch(/^Supply: 15 of \d+ regiments$/)
  expect(idle.actions).toEqual({
    split: null,
    merge: 'No other idle army here to merge',
    stop: 'The army is not moving',
    disband: null,
  })

  const to = rules.provinces
    .find((p) => p.key === 'leon')!
    .neighbors.find((n) => rules.start.owners[n] === player)!
  let moving = act(g, { type: 'moveArmy', army: army.id, to })
  const view = armyView(moving, rules, army.id, text, player)!
  const days = Number(/, (\d+) days$/.exec(view.whereText)![1])
  expect(view.whereText).toBe(`In Leon · marching to ${provinceName(to)}, ${days} days`)
  expect(view.actions!.stop).toBeNull()
  // The days it says are the days it takes.
  for (let d = 1; d < days; d++) moving = advanceDay(moving, rules)
  expect(moving.military.armies[army.id]!.province).toBe('leon')
  expect(armyView(moving, rules, army.id, text, player)!.whereText).toMatch(/, 1 day$/)
  moving = advanceDay(moving, rules)
  expect(moving.military.armies[army.id]!.province).toBe(to)
  expect(armyView(moving, rules, army.id, text, player)!.whereText).toBe(`In ${provinceName(to)}`)
})

test("another country's army shows no buttons", () => {
  const g = start()
  const theirs = armiesOf(g, 'seirone')[0]!
  const view = armyView(g, rules, theirs.id, text, player)!
  expect(view.title).toBe(`Army ${theirs.number} of Seirone`)
  expect(view.actions).toBeNull()
})

test('a gone army has no view', () => {
  const g = start()
  const army = first(g)
  const gone = act(g, { type: 'disbandArmy', army: army.id })
  expect(armyView(gone, rules, army.id, text, player)).toBeNull()
  expect(armyView(g, rules, 'army-nope', text, player)).toBeNull()
})

test('counters show soldiers and morale; the selected one is marked', () => {
  const g = start()
  const army = first(g)
  const counters = counterViews(g, rules, text, { army: army.id, battle: null })
  expect(counters).toHaveLength(Object.keys(g.military.armies).length)
  const mine = counters.find((c) => c.id === army.id)!
  expect(mine).toEqual({
    kind: 'army',
    id: army.id,
    province: 'leon',
    country: 'leon',
    soldiersText: '15,000',
    morale: 1,
    siege: null,
    atSea: false,
    selected: true,
  })
  expect(counters.filter((c) => c.selected)).toHaveLength(1)
  expect(counterViews(g, rules, text, { army: null, battle: null }).some((c) => c.selected)).toBe(
    false,
  )
  const second = armiesOf(g, player)[1]!
  const counter = counters.find((c) => c.id === second.id)!
  expect(counter.kind === 'army' && counter.soldiersText).toBe('3,000')
})

test('the Military panel lists armies, training, commanders, candidates and costs', () => {
  let g = rich(start())
  g = act(g, { type: 'recruit', province: 'leon', unit: 'pikemen' })
  g = act(g, { type: 'recruit', province: 'leon', unit: 'pikemen' })
  const candidate = g.military.candidates[player]![0]!
  g = act(g, { type: 'hireCommander', candidate: candidate.id })
  const army = first(g)
  g = act(g, { type: 'assignCommander', commander: candidate.id, army: army.id })

  const panel = militaryPanelView(g, rules, player, text)
  expect(panel.armies.map((a) => [a.title, a.strengthText, a.whereText])).toEqual([
    ['Army 1', '15,000 · 100%', 'Leon'],
    ['Army 2', '3,000 · 100%', 'Santa Clemencia'],
  ])
  expect(panel.armies[0]!.doingText).toBe('Idle')
  expect(panel.training).toHaveLength(1)
  expect(panel.training[0]!.text).toMatch(/^Leon: Pikemen ×2, \d+ days$/)
  expect(panel.training[0]!.province).toBe('leon')

  const name = `${text.t(`advisorName.given.${candidate.given}`)} ${text.t(`advisorName.family.${candidate.family}`)}`
  expect(panel.commanders).toEqual([
    {
      id: candidate.id,
      text: `${name}, ${ageOf(rules, candidate, g.day)} · Offense ${candidate.offense} · Defense ${candidate.defense}`,
      army: army.id,
      armyText: 'Army 1',
      assignTo: [{ army: armiesOf(g, player)[1]!.id, title: 'Army 2' }],
    },
  ])
  expect(armyView(g, rules, army.id, text, player)!.commander).toEqual({
    id: candidate.id,
    text: `${name}, ${ageOf(rules, candidate, g.day)} · Offense ${candidate.offense} · Defense ${candidate.defense}`,
  })
  expect(panel.candidates.map((c) => c.id)).toEqual(g.military.candidates[player]!.map((c) => c.id))
  expect(panel.candidates[0]!.salaryText).toMatch(/^\d+(\.\d+)? gold a month$/)
  // Leon's roster has no mercenaries; Seirone's has the Dagorian Nomads.
  expect(panel.mercenaries).toBeNull()
  expect(panel.contracts).toEqual([])
  // Upkeep and every hired commander's salary, assigned or not.
  const upkeep = armiesOf(g, player).reduce((sum, a) => sum + armyUpkeep(rules, a), 0)
  const salaries = g.military.commanders[player]!.reduce(
    (sum, c) => sum + commanderSalary(rules, c),
    0,
  )
  expect(salaries).toBeGreaterThan(0)
  expect(panel.costs.upkeepText).toBe(
    `Upkeep and salaries ${text.number((upkeep + salaries) / 1_000_000, { decimals: 1 })} gold a month`,
  )
  expect(panel.costs.foodText).toMatch(/^Soldiers eat [\d,.]+ food a month$/)
  const leon = g.countries.leon!
  expect(panel.costs.manpowerText).toBe(
    `Manpower ${text.number(leon.manpowerPool / 1_000_000, { decimals: 0 })} / ${text.number(leon.manpower, { decimals: 0 })}`,
  )

  const seirone = militaryPanelView(
    rich(newGame(rules, 1, 'seirone'), 'seirone'),
    rules,
    'seirone',
    text,
  )
  expect(seirone.mercenaries!.map((m) => [m.name, m.refusal])).toEqual([['Dagorian Nomads', null]])
  expect(seirone.mercenaries![0]!.costText).toMatch(/^[\d.]+ gold · 12 months$/)
})

test('a mercenary contract shows its days left and why it cannot be extended', () => {
  let g = rich(newGame(rules, 1, 'seirone'), 'seirone')
  g = act(g, { type: 'hireMercenary', unit: 'dagorian_nomads' }, 'seirone')
  const contracts = militaryPanelView(g, rules, 'seirone', text).contracts
  expect(contracts).toHaveLength(1)
  expect(contracts[0]!.text).toMatch(/^Dagorian Nomads · Army \d+ · 360 days left$/)
  expect(contracts[0]!.extendRefusal).toBeNull()
})

test('Recruit lists the roster with costs; a greyed unit says why', () => {
  // Leon with no equipment (it starts with two years of its army's upkeep).
  const g = setStock(start(), 'leon', 'equipment', 0)
  const options = recruitOptions(g, rules, 'leon', player, text)!
  // The whole roster but its mercenaries, in roster order.
  expect(options.map((o) => o.unit)).toEqual(rules.military.rosters.leon)
  const pikemen = options.find((o) => o.unit === 'pikemen')!
  const unit = rules.military.units.find((u) => u.id === 'pikemen')!
  expect(pikemen.name).toBe('Pikemen')
  const gold = text.number(unit.gold / 1_000_000, { decimals: 0 })
  expect(pikemen.costText).toBe(
    unit.equipment > 0
      ? `${gold} gold · ${text.number(unit.equipment / 1_000_000, { decimals: 0 })} eq.`
      : `${gold} gold`,
  )
  expect(pikemen.tooltip).toContain('Strong against cavalry')
  expect(pikemen.tooltip).toMatch(
    /Attack [\d.]+ · Defense [\d.]+ · Mobility [\d.]+ · Morale [\d.]+/,
  )
  expect(pikemen.tooltip).toMatch(/Trains in \d+ days here/)
  // With no equipment, a unit that needs some is greyed and says why.
  const knights = options.find((o) => o.unit === 'knights_of_the_realm')!
  expect(knights.refusal).toBe('Not enough equipment')

  expect(recruitOptions(g, rules, 'seirone', player, text)).toBeNull()
})

test('at peace the Recruit list greys base units: only in a war or a great revolt', () => {
  const options = recruitOptions(rich(start()), rules, 'leon', player, text)!
  expect(options.find((o) => o.unit === 'levy_farmers')!.refusal).toBe(
    'Only in a war or a great revolt',
  )
  expect(options.find((o) => o.unit === 'pikemen')!.refusal).toBeNull()
})

test("a recruit option's tooltip names the unit's shape", () => {
  const options = recruitOptions(start(), rules, 'leon', player, text)!
  const lines = (unit: string) => options.find((o) => o.unit === unit)!.tooltip.split('\n')
  expect(lines('pikemen')).toContain('Defensive')
  for (const shape of ['Aggressive', 'Defensive', 'Balanced']) {
    expect(lines('levy_farmers')).not.toContain(shape)
  }
})

test('a unit that needs a trade route names the roster it needs', () => {
  // Siege Artillery needs an active route with a country of the Kush roster.
  const country = Object.keys(rules.military.countryRoster).find((c) =>
    rules.military.rosters[rules.military.countryRoster[c]!]!.includes('siege_artillery'),
  )!
  const capital = rules.start.capitals[country]!
  const g = newGame(rules, 1, country)
  const option = recruitOptions(g, rules, capital, country, text)!.find(
    (o) => o.unit === 'siege_artillery',
  )!
  expect(option.refusal).toBe('Needs an active trade route with a country of Kush')
})

test("a counter's tooltip: units, soldiers, morale, commander and what it's doing", () => {
  const g = start()
  const army = first(g)
  expect(counterTooltip(g, rules, army.id, text)).toEqual([
    'Army 1 of Leon',
    'Pikemen ×13',
    'Knights of the Realm ×2',
    'Soldiers 15,000 / 15,000',
    'Morale 21.3 / 21.3',
    'No commander',
    'In Leon',
  ])
  // Another country's army shows the same; a gone army shows nothing.
  const seirone = armiesOf(g, 'seirone')[0]!
  expect(counterTooltip(g, rules, seirone.id, text)![0]).toMatch(/^Army 1 of Seirone$/)
  expect(counterTooltip(g, rules, 'army-gone', text)).toBeNull()
})

/** Leon's Army 1 and two regiments of rebels in Leon, and Leon's Army 2 elsewhere. */
function withRebels(): { g: GameState; mine: string } {
  let g = start()
  const mine = first(g).id
  g = addArmy(g, rules, 'army-90', REBELS, 'leon', ['rebels', 'rebels'])
  g = onlyArmies(g, [mine, armiesOf(g, player)[1]!.id, 'army-90'])
  return { g, mine }
}

test('an army in battle says where and which day; a retreating one where it goes', () => {
  const { g: before, mine } = withRebels()
  const fighting = addBattle(before, [mine], ['army-90'], { day: 3 })
  const view = armyView(fighting, rules, mine, text, player)!
  expect(view.whereText).toBe('In battle at Leon, day 3')
  expect(view.battle).toBe('battle-1')
  expect(armyView(before, rules, mine, text, player)!.battle).toBeNull()
  const row = militaryPanelView(fighting, rules, player, text).armies.find((a) => a.id === mine)!
  expect(row.doingText).toBe('In battle at Leon')

  const to = rules.provinces.find((p) => p.key === 'leon')!.neighbors[0]!
  const army = before.military.armies[mine]!
  const retreating: GameState = {
    ...before,
    military: {
      ...before.military,
      armies: {
        ...before.military.armies,
        [mine]: { ...army, path: [to], retreating: true },
      },
    },
  }
  const days = daysToArrive(retreating, rules, retreating.military.armies[mine]!)
  expect(armyView(retreating, rules, mine, text, player)!.whereText).toBe(
    `In Leon · retreating to ${provinceName(to)}, ${days} days`,
  )
  const back = militaryPanelView(retreating, rules, player, text).armies.find((a) => a.id === mine)!
  expect(back.doingText).toBe(`Retreating to ${provinceName(to)}, ${days} days`)
})

test('counters lay out a battle as attackers, the marker, then defenders', () => {
  const { g: before, mine } = withRebels()
  // The rebels attack, so the order isn't the countries' sort order.
  const g = addBattle(before, ['army-90'], [mine])
  const counters = counterViews(g, rules, text, { army: null, battle: 'battle-1' })
  const here = counters.filter((c) => c.province === 'leon')
  expect(here.map((c) => [c.kind, c.id])).toEqual([
    ['army', 'army-90'],
    ['battle', 'battle-1'],
    ['army', mine],
  ])
  expect(here[1]).toEqual({ kind: 'battle', id: 'battle-1', province: 'leon', selected: true })
  expect(counters.filter((c) => c.selected)).toHaveLength(1)
  expect(counters).toHaveLength(4)
})

test('rebels are titled by their province and show no costs', () => {
  const { g } = withRebels()
  const view = armyView(g, rules, 'army-90', text, player)!
  expect(view.title).toBe('Rebels in Leon')
  expect(view.upkeepText).toBeNull()
  expect(view.supplyText).toBeNull()
  expect(view.actions).toBeNull()
  expect(counterTooltip(g, rules, 'army-90', text)![0]).toBe('Rebels in Leon')
})

test("an army besieging shows its days, and its counter the siege's share", () => {
  // Leon at war with Aidmir; Army 1 stands in Aidmir's fortified capital, Army 2 in Hengara.
  let g = declareWar(
    withPower(withRelation(start(), player, 'aidmir', 20), player, 100),
    rules,
    player,
    'aidmir',
  )
  const [one, two] = armiesOf(g, player).map((a) => a.id)
  g = {
    ...g,
    military: {
      ...g.military,
      armies: {
        ...g.military.armies,
        [one!]: { ...g.military.armies[one!]!, province: 'aidmir', path: [], progress: 0 },
        [two!]: { ...g.military.armies[two!]!, province: 'hengara', path: [], progress: 0 },
      },
    },
  }
  g = withProvince(withProvince(g, 'aidmir', { siege: { country: player, days: 12 } }), 'hengara', {
    siege: { country: player, days: 4 },
  })
  const needed = siegeDays(g, rules, 'aidmir', player)
  const panel = militaryPanelView(g, rules, player, text)
  expect(panel.armies.find((a) => a.id === one)!.doingText).toBe(`Besieging Aidmir 12/${needed}`)
  expect(panel.armies.find((a) => a.id === two)!.doingText).toBe(
    `Occupying ${provinceName('hengara')} 4/10`,
  )
  const counter = counterViews(g, rules, text, { army: null, battle: null }).find(
    (c) => c.kind === 'army' && c.id === two,
  )
  expect(counter).toMatchObject({ siege: 0.4 })
  expect(armyView(g, rules, one!, text, player)!.siege).toBe(12 / needed)
  // An army not besieging has none.
  expect(armyView(start(), rules, first(start()).id, text, player)!.siege).toBeNull()
  expect(panel.war.wars).toHaveLength(1)
  expect(militaryPanelView(start(), rules, player, text).war.wars).toEqual([])
})

// Landings, as Seirone: Army 1's first `regiments` regiments in Torvik, at war with `enemy` (Aidmir across the
// Saltmere unless named; null for peace). Aidmir's Quinara is reached by land too; Eccitia's Durnovac only by sea.
function seironeAt(
  regiments: number,
  enemy: string | null = 'aidmir',
): { g: GameState; army: string } {
  let g = newGame(rules, 1, 'seirone')
  if (enemy) g = declareWar(g, rules, 'seirone', enemy)
  const army = armiesOf(g, 'seirone')[0]!
  const moved = { ...army, province: 'torvik', regiments: army.regiments.slice(0, regiments) }
  g = { ...g, military: { ...g.military, armies: { ...g.military.armies, [army.id]: moved } } }
  return { g, army: army.id }
}

test('a right-click with no land path orders a landing', () => {
  const { g, army } = seironeAt(3, 'eccitia')
  expect(armyOrder(g, rules, 'seirone', army, 'durnovac', false)).toEqual({
    type: 'landArmy',
    army,
    to: 'durnovac',
  })
  // Quinara is reached by land: a plain right-click marches there.
  expect(armyOrder(seironeAt(3).g, rules, 'seirone', army, 'quinara', false).type).toBe('moveArmy')
})

test('Shift with a right-click orders a landing even with a land path', () => {
  const { g, army } = seironeAt(3)
  expect(armyOrder(g, rules, 'seirone', army, 'kaskimaa', false)).toEqual({
    type: 'moveArmy',
    army,
    to: 'kaskimaa',
  })
  expect(armyOrder(g, rules, 'seirone', army, 'kaskimaa', true)).toEqual({
    type: 'landArmy',
    army,
    to: 'kaskimaa',
  })
})

test('a right-click on land the army may not enter keeps the march refusal', () => {
  const { g, army } = seironeAt(3, null)
  expect(armyOrder(g, rules, 'seirone', army, 'durnovac', false)).toEqual({
    type: 'moveArmy',
    army,
    to: 'durnovac',
  })
})

test('an army at sea reads where it sails and when it lands', () => {
  const { g, army } = seironeAt(3)
  let s = act(g, { type: 'landArmy', army, to: 'quinara' }, 'seirone')
  for (let d = 0; d < 5; d++) s = advanceDay(s, rules)
  const view = armyView(s, rules, army, text, 'seirone')!
  expect(view.whereText).toBe(
    `At sea near ${provinceName('whale_road')} · landing at ${provinceName('quinara')} in 9 days`,
  )
  expect(view.actions).toEqual({
    split: 'At sea',
    merge: 'At sea',
    stop: 'At sea',
    disband: 'At sea',
  })
  const counter = counterViews(s, rules, text, { army: null, battle: null }).find(
    (c) => c.kind === 'army' && c.id === army,
  )
  expect(counter).toMatchObject({ atSea: true, province: 'whale_road' })
  const ashore = counterViews(g, rules, text, { army: null, battle: null }).find(
    (c) => c.kind === 'army' && c.id === army,
  )
  expect(ashore).toMatchObject({ atSea: false })
})

test('the Military panel says an army is landing', () => {
  const { g, army } = seironeAt(3)
  let s = act(g, { type: 'landArmy', army, to: 'quinara' }, 'seirone')
  for (let d = 0; d < 13; d++) s = advanceDay(s, rules)
  const row = militaryPanelView(s, rules, 'seirone', text).armies.find((a) => a.id === army)!
  expect(row.doingText).toBe(`Landing at ${provinceName('quinara')}, 1 day`)
  expect(row.whereText).toBe(provinceName('saltmere'))
})

test('an army at sea shows no supply line, since the sea feeds no attrition', () => {
  const { g, army } = seironeAt(3)
  expect(armyView(g, rules, army, text, 'seirone')!.supplyText).not.toBeNull()
  let s = act(g, { type: 'landArmy', army, to: 'quinara' }, 'seirone')
  for (let d = 0; d < 3; d++) s = advanceDay(s, rules)
  expect(armyView(s, rules, army, text, 'seirone')!.supplyText).toBeNull()
})

test("a recruit option's tooltip names Training Grounds", () => {
  const g = withFinishedResearch(start(), rules, player, ['training_grounds_1'])
  const option = recruitOptions(g, rules, 'leon', player, text)!.find((o) => o.unit === 'pikemen')!
  expect(option.tooltip.split('\n').at(-1)).toBe('Training Grounds I: Training time -10%')
  const plain = recruitOptions(start(), rules, 'leon', player, text)!.find(
    (o) => o.unit === 'pikemen',
  )!
  expect(plain.tooltip).not.toContain('Training Grounds')
})

test("the army's supply notes name Logistics", () => {
  const before = start()
  expect(armyView(before, rules, first(before).id, text, player)!.supplyNotes).toEqual([])
  const g = withFinishedResearch(before, rules, player, [
    'training_grounds_1',
    'training_grounds_2',
    'training_grounds_3',
    'logistics',
  ])
  expect(armyView(g, rules, first(g).id, text, player)!.supplyNotes).toEqual([
    'Logistics: Supply limit +25%',
  ])
})

test("the siege line's notes name Fortification and the Siege Rig", () => {
  // Seirone's Battle Engines besiege Aidmir's fortified capital; Aidmir has Fortification I.
  let g = declareWar(newGame(rules, 1, 'seirone'), rules, 'seirone', 'aidmir')
  g = onlyArmies(g, [])
  g = addArmy(g, rules, 'army-77', 'seirone', 'aidmir', ['battle_engines'])
  g = withProvince(g, 'aidmir', { siege: { country: 'seirone', days: 3 } })
  expect(armyView(g, rules, 'army-77', text, 'seirone')!.siegeNotes).toEqual([])
  g = withFinishedResearch(g, rules, 'aidmir', ['fortification_1'])
  g = withFinishedResearch(g, rules, 'seirone', ['battle_engine_siege_rig'])
  expect(armyView(g, rules, 'army-77', text, 'seirone')!.siegeNotes).toEqual([
    'Fortification I: Fortress efficiency +15%',
    'Battle Engine Siege Rig: Battle Engines siege cut +25%',
  ])
  // An army not besieging has none.
  expect(armyView(start(), rules, first(start()).id, text, player)!.siegeNotes).toEqual([])
})

test('Slave Infantry costs slaves, shown on its recruit row', () => {
  const g = newGame(rules, 1, 'aidmir')
  const options = recruitOptions(g, rules, 'villeas', 'aidmir', text)!
  const slaves = options.find((o) => o.unit === 'slave_infantry')!
  expect(slaves.costText).toBe('5 gold · 1,000 slaves')
})

test("the Legionaries' hire row shows why Eccitia won't send them", () => {
  const g = rich(newGame(rules, 1, 'aidmir'), 'aidmir')
  const row = (state: GameState) =>
    militaryPanelView(state, rules, 'aidmir', text).mercenaries!.find(
      (m) => m.unit === 'eccitian_legionary',
    )!
  const low = withRegionValue(g, 'aidmir', 'legitimacy', 'aidmirian_eccitia', fixed(49))
  expect(row(low).refusal).toBe("Eccitia's loyalty is too low")
  const high = withRegionValue(g, 'aidmir', 'legitimacy', 'aidmirian_eccitia', fixed(60))
  expect(row(high).refusal).toBeNull()
})

/** Leon with two commanders hired: Mira Venn (cmd-b, idle) and then cmd-a, leading Army 2. */
function withCommanders(): GameState {
  let g = addCommander(addCommander(start(), player, 'cmd-b', 1, 1), player, 'cmd-a', 3, 2)
  // Names the base game has.
  const named = g.military.commanders[player]!.map((c) => ({ ...c, given: 'mira' }))
  g = {
    ...g,
    military: { ...g.military, commanders: { ...g.military.commanders, [player]: named } },
  }
  const second = armiesOf(g, player)[1]!
  g = act(g, { type: 'assignCommander', commander: 'cmd-a', army: second.id })
  return g
}

test('the leader list: every commander with where they are, then No commander', () => {
  const g = withCommanders()
  const army = first(g)
  const second = armiesOf(g, player)[1]!
  const leaders = armyView(g, rules, army.id, text, player)!.leaders!
  expect(leaders.map((l) => [l.id, l.where, l.current, l.refusal])).toEqual([
    ['cmd-b', 'Idle', false, null],
    ['cmd-a', 'Army 2 of Leon', false, null],
    [null, '', true, null],
  ])
  expect(leaders[0]!.text).toMatch(/^Mira Venn, \d+ · Offense 1 · Defense 1$/)
  expect(leaders[0]!.command).toEqual({
    type: 'assignCommander',
    commander: 'cmd-b',
    army: army.id,
  })
  // The one leading Army 2 swaps over.
  expect(leaders[1]!.command).toEqual({
    type: 'assignCommander',
    commander: 'cmd-a',
    army: army.id,
  })
  // Army 1 has no commander: nothing to take off.
  expect(leaders[2]!.command).toBeNull()
  // Army 2's own list marks its commander, and No commander takes it off.
  const theirs = armyView(g, rules, second.id, text, player)!.leaders!
  expect(theirs[1]).toMatchObject({ id: 'cmd-a', current: true, command: null })
  expect(theirs[2]!.command).toEqual({ type: 'unassignCommander', commander: 'cmd-a' })
  // Another country's army gets no list.
  const seirone = armiesOf(g, 'seirone')[0]!
  expect(armyView(g, rules, seirone.id, text, player)!.leaders).toBeNull()
})

test('a commander whose army is in battle is greyed with the reason', () => {
  let g = withCommanders()
  const second = armiesOf(g, player)[1]!
  g = addArmy(g, rules, 'army-90', REBELS, second.province, ['rebels'])
  g = addBattle(g, ['army-90'], [second.id])
  const leaders = armyView(g, rules, first(g).id, text, player)!.leaders!
  expect(leaders.map((l) => l.refusal)).toEqual([null, 'In battle', null])
})

test("provinceArmies lists the armies there, the player's first", () => {
  let g = start()
  const own = first(g)
  g = addArmy(g, rules, 'army-90', REBELS, own.province, ['rebels'])
  g = addArmy(g, rules, 'army-91', 'seirone', own.province, ['levy_farmers'])
  const rows = provinceArmies(g, rules, own.province, text, player)
  // Leon's first, then by country: the rebels before Seirone.
  expect(rows.map((r) => r.id)).toEqual([own.id, 'army-90', 'army-91'])
  expect(rows[0]).toEqual({ id: own.id, title: 'Army 1 of Leon', soldiersText: '15,000' })
  expect(provinceArmies(g, rules, 'nowhere', text, player)).toEqual([])
})

/** `g` with Leon's first army led by a new commander of `offense` and `defense`. */
function led(g: GameState, offense: number, defense: number): GameState {
  const hired = addCommander(g, player, 'cmd-x', offense, defense)
  const army = first(hired)
  const named = hired.military.commanders[player]!.map((c) => ({ ...c, given: 'mira' }))
  return {
    ...hired,
    military: {
      ...hired.military,
      commanders: { ...hired.military.commanders, [player]: named },
      armies: { ...hired.military.armies, [army.id]: { ...army, commander: 'cmd-x' } },
    },
  }
}

test('an army shows its attack and defense with each factor, its commander last', () => {
  const g = led(start(), 3, 2)
  const view = armyView(g, rules, first(g).id, text, player)!
  const { attack, defense } = view.strength
  // 13 Pikemen at 5 and 2 Knights of the Realm at 9.
  expect(attack.lines[0]).toBe('Units 83')
  expect(attack.lines).toContain('Commander ×1.3')
  expect(defense.lines).toContain('Commander ×1.2')
  // The total line is the shown value.
  expect(attack.lines.at(-1)).toBe(`= ${attack.text.replace('Attack ', '')}`)
  expect(defense.lines.at(-1)).toBe(`= ${defense.text.replace('Defense ', '')}`)
  expect(attack.lines.at(-2)).toBe('Commander ×1.3')
})

test("without a commander the totals are the units' and no commander line shows", () => {
  const g = start()
  const { attack } = armyView(g, rules, first(g).id, text, player)!.strength
  expect(attack.lines.some((l) => l.startsWith('Commander'))).toBe(false)
  expect(attack.lines[0]).toBe('Units 83')
})

test("another country's army names its own faction's line", () => {
  // Leon plays; Muberk's Balance of Power starts at 50, +5% attack and defense.
  const g = start()
  const muberk = armiesOf(g, 'muberk')[0]!
  const view = armyView(g, rules, muberk.id, text, player)!
  expect(view.strength.attack.lines).toContain('Balance of Power +5%')
  expect(view.strength.attack.lines.every((l) => !l.startsWith(' '))).toBe(true)
})

test("a recruit option's tooltip shows its equipment upkeep", () => {
  const options = recruitOptions(start(), rules, 'leon', player, text)!
  const lines = (unit: string) => options.find((o) => o.unit === unit)!.tooltip.split('\n')
  const knights = rules.military.units.find((u) => u.id === 'knights_of_the_realm')!
  expect(knights.equipmentUpkeepPerMonth).toBe(fixed(25))
  expect(lines('knights_of_the_realm')).toContain('Upkeep 25 equipment a month')
  // Pikemen, light infantry, use none.
  expect(lines('pikemen').some((l) => l.includes('equipment a month'))).toBe(false)
})

test("the costs section shows the armies' equipment upkeep", () => {
  // Leon's two Knights of the Realm, 25 each.
  expect(militaryPanelView(start(), rules, player, text).costs.equipmentText).toBe(
    'Equipment upkeep 50 a month',
  )
})
