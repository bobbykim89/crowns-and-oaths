import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  declareWar,
  fixed,
  fromDayNumber,
  ownedBy,
  monthsToDays,
  newGame,
  provinceCost,
  warPoints,
  wholePoints,
  type GameState,
} from '../sim'
import {
  addArmy,
  onlyArmies,
  withPower,
  withProvince,
  withRelation,
  withWar,
} from '../sim/test-rules'
import { formatGameDate } from '../data/localization'
import { peaceDialogView, warBoxView, warSectionView } from './war-view'

// The base game as Seirone, at war with Aidmir with no armies anywhere.
const { rules, text } = await loadBaseContent()
const player = 'seirone'
function atWar(battles = 0): GameState {
  let g = withPower(withRelation(newGame(rules, 1, player), player, 'aidmir', 20), player, 100)
  g = declareWar(onlyArmies(g, []), rules, player, 'aidmir')
  return { ...g, war: { ...g.war, wars: [{ ...g.war.wars[0]!, battles: fixed(battles) }] } }
}
const names = (list: readonly string[]) => list.map((c) => text.t(`country.${c}.name`)).join(', ')
const section = (g: GameState) => warSectionView(g, rules, player, text)
/** The section's first war. */
const row = (g: GameState) => section(g).wars[0]!

test('the war section names the sides and the war points with their causes', () => {
  expect(section(newGame(rules, 1, player))).toEqual({ wars: [], truces: [] })
  const g = withProvince(atWar(30), 'hengara', { occupier: player })
  const v = row(g)
  const { attackers, defenders } = g.war.wars[0]!.sides
  expect(v.sidesText).toBe(`${names(attackers)} against ${names(defenders)}`)
  expect(v.sidesText.startsWith(text.t('country.seirone.name'))).toBe(true)
  const points = warPoints(g, rules, g.war.wars[0]!)
  const held = wholePoints(points.occupied)
  const total = wholePoints(points.total)
  expect(held).toBeGreaterThan(0)
  expect(v.pointsText).toBe(`War points +${total}`)
  expect(v.pointsTooltip).toEqual([`Occupied provinces +${held}`, 'Battles +30', `Total +${total}`])
})

test('peace may be offered at any time: white peace is always possible', () => {
  expect(row(atWar(0))).toMatchObject({ action: 'peace', actionRefusal: null })
  expect(row(atWar(-60))).toMatchObject({ action: 'peace', actionRefusal: null })
})

test('the peace dialog lists takeable provinces and terms with their costs and the verdict', () => {
  let g = withProvince(atWar(50), 'hengara', { occupier: player })
  g = addArmy(g, rules, 'army-90', 'aidmir', 'aidmir', Array<string>(8).fill('rebels'))
  g = addArmy(g, rules, 'army-91', player, 'seirone', Array<string>(12).fill('rebels'))
  // What taking hengara costs: twice its value.
  const value = wholePoints(provinceCost(g, rules, g.war.wars[0]!, 'hengara'))
  const points = wholePoints(warPoints(g, rules, g.war.wars[0]!).total)
  const v = peaceDialogView(
    g,
    rules,
    player,
    { war: 'war-1', provinces: ['hengara'], terms: ['reparations'] },
    text,
  )
  expect(v.pointsText).toBe(`War points +${points}`)
  expect(v.provinces).toEqual([
    { key: 'hengara', name: text.t('province.hengara.name'), costText: `${value} war points` },
  ])
  expect(v.terms.map((t) => [t.id, t.name, t.costText, t.refusal])).toEqual([
    ['reparations', 'War reparations', '15 war points', null],
    ['guaranteedTrade', 'Guaranteed trade', '10 war points', null],
    ['humiliation', 'Humiliation', '15 war points', null],
    ['returnCaptives', 'Return captured commanders', 'Ransom 0 gold', 'No captured commanders'],
  ])
  expect(v.costText).toBe(`Cost ${value + 15} of ${points}`)
  // The verdict sums the exact points and cost, then rounds down.
  const war = g.war.wars[0]!
  const total = wholePoints(
    warPoints(g, rules, war).total - provinceCost(g, rules, war, 'hengara') - fixed(25),
  )
  expect(v.verdict).toBe(`Will accept (+${total})`)
  expect(v.verdictTooltip).toEqual([
    `War points +${points}`,
    `Terms -${value + 15}`,
    'Their armies still stand -10 (8,000 against our 12,000)',
  ])
  expect(v.refusal).toBeNull()
  // White peace is answered by the factors: ahead, they take it.
  expect(v.noTermsRefusal).toBeNull()
  const behind = peaceDialogView(
    atWar(-30),
    rules,
    player,
    { war: 'war-1', provinces: [], terms: [] },
    text,
  )
  expect(behind.noTermsRefusal).toBe("Won't accept (-40)")
  // Before peace opens, the offer's refusal says why.
  const short = peaceDialogView(
    atWar(49),
    rules,
    player,
    { war: 'war-1', provinces: [], terms: ['reparations'] },
    text,
  )
  expect(short.refusal).toBe(
    'Needs 50 war points, a stalled war, or their war support at 50 or lower',
  )
})

test("a province the offer can't take is named in the refusal", () => {
  const g = atWar(60)
  const v = peaceDialogView(
    g,
    rules,
    player,
    { war: 'war-1', provinces: ['hengara'], terms: [] },
    text,
  )
  expect(v.refusal).toBe(`${text.t('province.hengara.name')} can't be taken`)
})

test('the verdict names their held capital, and a stalemate', () => {
  const g = withProvince(atWar(100), 'aidmir', { occupier: player })
  const v = peaceDialogView(
    g,
    rules,
    player,
    { war: 'war-1', provinces: [], terms: ['reparations', 'guaranteedTrade', 'humiliation'] },
    text,
  )
  expect(v.verdictTooltip).toContain('Their capital is held +10')
  // 100 − 40 − 10 (armies stand: none on either side) + 10.
  expect(v.verdict).toBe('Will accept (+60)')
  const calm = atWar(0)
  const stalled: GameState = {
    ...calm,
    war: {
      ...calm.war,
      wars: [
        {
          ...calm.war.wars[0]!,
          calm: { points: 0, since: calm.day - monthsToDays(rules, 5 * 12) },
        },
      ],
    },
  }
  const white = peaceDialogView(
    stalled,
    rules,
    player,
    { war: 'war-1', provinces: [], terms: [] },
    text,
  )
  expect(white.verdict).toBe('Will accept (-10)')
  expect(white.verdictTooltip.at(-1)).toBe('The war has stalled: they accept peace with no terms')
  expect(white.noTermsRefusal).toBeNull()
})

test("the verdict counts the enemy leader's low war support", () => {
  const g = atWar(0)
  const aidmir = g.countries.aidmir!
  const tired: GameState = {
    ...g,
    countries: {
      ...g.countries,
      aidmir: { ...aidmir, support: { ...aidmir.support, value: fixed(20) } },
    },
  }
  const v = peaceDialogView(tired, rules, player, { war: 'war-1', provinces: [], terms: [] }, text)
  expect(v.verdictTooltip).toContain('Their war support is low +20')
})

test("the War section lists each of the player's wars with points from its side", () => {
  // Seirone attacks Aidmir; Mercia attacks Seirone and holds one of its provinces.
  let g = withWar(atWar(20), ['mercia'], [player])
  const mine = ownedBy(g, rules, player).find((p) => p.key !== g.countries[player]!.capital)!.key
  g = withProvince(g, mine, { occupier: 'mercia' })
  const { wars } = section(g)
  expect(wars.map((w) => w.war)).toEqual(g.war.wars.map((w) => w.id))
  expect(wars[0]!.pointsText).toMatch(/^War points \+/)
  expect(wars[1]!.sidesText).toBe(`${names([player])} against ${names(['mercia'])}`)
  expect(wars[1]!.pointsText).toMatch(/^War points -/)
})

test('a defending player can open the peace dialog; a non-leader sees Separate peace', () => {
  const g = withWar(newGame(rules, 1, player), ['mercia'], [player])
  expect(row(g)).toMatchObject({ action: 'peace', actionRefusal: null })
  const offer = { war: g.war.wars[0]!.id, provinces: [], terms: [] }
  expect(peaceDialogView(g, rules, player, offer, text).refusal).not.toBe(
    text.t('ui.war.refusal.notLeader'),
  )
  const ally = withWar(newGame(rules, 1, player), ['mercia', player], ['aidmir'])
  expect(row(ally)).toMatchObject({ action: 'separate', actionRefusal: null })
  const mine = ownedBy(ally, rules, player)[0]!.key
  const held = withProvince(ally, mine, { occupier: 'aidmir' })
  expect(row(held).actionRefusal).toBe(text.t('ui.war.refusal.holdsOut'))
})

test("the War section lists the player's truces with their dates", () => {
  const g = newGame(rules, 1, player)
  const until = g.day + monthsToDays(rules, 60)
  const truced = { ...g, war: { ...g.war, truces: [{ a: 'aidmir', b: player, until }] } }
  const date = formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, until))
  expect(section(truced).truces).toEqual([`Truce with ${names(['aidmir'])} until ${date}`])
})

/** `g` with `country`'s war support at `value`, and last month's change `last`. */
function withSupportOf(
  g: GameState,
  country: string,
  value: number,
  last: GameState['countries'][string]['support']['last'] = null,
): GameState {
  const here = g.countries[country]!
  return {
    ...g,
    countries: {
      ...g.countries,
      [country]: { ...here, support: { ...here.support, value: fixed(value), last } },
    },
  }
}

test("a war's row shows both leaders' support, ours first, and last month's change by cause", () => {
  let g = withSupportOf(atWar(), player, 72.4, {
    time: fixed(-0.5),
    casualties: fixed(-2),
    occupation: 0,
    battles: fixed(1),
    peace: 0,
  })
  g = withSupportOf(g, 'aidmir', 45)
  const r = row(g)
  expect(r.supportText).toBe(`War support: ${names([player])} 72 · ${names(['aidmir'])} 45`)
  expect(r.supportTooltip).toEqual(['Time -0.5', 'Casualties -2', 'Battles +1'])
  // Before the first 1st there is no change to show.
  expect(row(atWar()).supportTooltip).toEqual([])
})

test("the peace dialog shows the enemy leader's support, and is locked for a war the player is owed", () => {
  const g = withSupportOf(atWar(), 'aidmir', 45)
  const offer = { war: 'war-1', provinces: [], terms: [] }
  const v = peaceDialogView(g, rules, player, offer, text)
  expect(v.supportText).toBe('Their war support: 45')
  expect(v.locked).toBe(false)
  const owed: GameState = {
    ...g,
    war: { ...g.war, wars: [{ ...g.war.wars[0]!, capitulated: 'defenders' }] },
  }
  expect(peaceDialogView(owed, rules, player, offer, text).locked).toBe(true)
})

test('a capitulated enemy gives the peace dialog 100 points to spend, whatever the war points', () => {
  const g = atWar()
  const owed: GameState = {
    ...g,
    war: { ...g.war, wars: [{ ...g.war.wars[0]!, capitulated: 'defenders' }] },
  }
  const offer = { war: 'war-1', provinces: [], terms: [] }
  const v = peaceDialogView(owed, rules, player, offer, text)
  expect(v.pointsText).toBe('War points +100')
  expect(v.costText).toBe('Cost 0 of 100')
})

const colors = new Map([
  ['aidmir', 0xb8342f],
  ['mercia', 0x8e44ad],
  ['leon', 0xe0b830],
  ['muberk', 0x2a9d8f],
  ['tavrakand', 0xd4813a],
])
/** `g` with war `index`'s battle points set to `points` (the player attacks in each). */
const withBattlesAt = (g: GameState, index: number, points: number): GameState => ({
  ...g,
  war: {
    ...g.war,
    wars: g.war.wars.map((w, i) => (i === index ? { ...w, battles: fixed(points) } : w)),
  },
})

test("the war-points box: none at peace, a line per war with points and both leaders' support", () => {
  expect(warBoxView(newGame(rules, 1, player), rules, colors, player, text)).toBeNull()
  const g = withSupportOf(withSupportOf(atWar(34), player, 72), 'aidmir', 45)
  expect(warBoxView(g, rules, colors, player, text)).toEqual({
    lines: [
      {
        war: 'war-1',
        color: 0xb8342f,
        name: names(['aidmir']),
        pointsText: '+34',
        trend: 'up',
        supportText: 'Support 72 / 45',
        opensPeace: true,
      },
    ],
    moreText: null,
  })
  expect(warBoxView(atWar(-5), rules, colors, player, text)!.lines[0]!.trend).toBe('down')
  expect(warBoxView(atWar(0), rules, colors, player, text)!.lines[0]!.trend).toBe('even')
})

test('the box shows the three wars with the most points either way, then how many more', () => {
  let g = atWar(10)
  for (const enemy of ['mercia', 'leon', 'muberk', 'tavrakand']) g = withWar(g, [player], [enemy])
  g = withBattlesAt(g, 1, 34)
  g = withBattlesAt(g, 2, -60)
  g = withBattlesAt(g, 3, 5)
  g = withBattlesAt(g, 4, 2)
  const box = warBoxView(g, rules, colors, player, text)!
  expect(box.lines.map((l) => l.name)).toEqual(names(['leon', 'mercia', 'aidmir']).split(', '))
  expect(box.moreText).toBe('+2 more')
})

test('a line opens the peace dialog only where the player leads its side', () => {
  const g = withWar(newGame(rules, 1, player), ['mercia', player], ['aidmir'])
  expect(warBoxView(g, rules, colors, player, text)!.lines[0]!.opensPeace).toBe(false)
})
