import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  applyCommand,
  diplomacyDay,
  fixed,
  newGame,
  withRelationChange,
  type Command,
  type GameState,
} from '../sim'
import { claimCost, declareWar, fromDayNumber, monthsToDays, withTruces } from '../sim'
import { formatGameDate } from '../data/localization'
import {
  treaty,
  withClaim,
  withPower,
  withProvince,
  withRelation,
  withTreaty,
  withWar,
} from '../sim/test-rules'
import { diplomacyStat, diplomacyView, relationShades } from './diplomacy-view'

// The base game as Seirone: a Federation member (embassies with its four fellows), friendly with Leon (70),
// hostile with Aidmir, Mercia and Eccitia (20).
const { rules, text } = await loadBaseContent()
const player = 'seirone'
const start = () => newGame(rules, 1, player)

function act(state: GameState, command: Command): GameState {
  const result = applyCommand(state, rules, player, command)
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

const view = (g: GameState, selected: string | null = null) =>
  diplomacyView(g, rules, player, text, selected)

test('the rows list every other country by relationship', () => {
  const rows = view(start()).rows
  expect(rows).toHaveLength(24)
  expect(rows[0]).toEqual({
    country: 'dagoria',
    name: text.t('country.dagoria.name'),
    relation: 75,
    arrow: null,
    treaties: 'Embassy · Federation',
  })
  // Ties keep the rules' order: Leon comes before the Kush kingdoms.
  expect(rows[1]).toMatchObject({ country: 'leon', relation: 70, treaties: '' })
  expect(rows.slice(-3).map((r) => r.country)).toEqual(['aidmir', 'mercia', 'eccitia'])
  expect(rows.slice(-3).every((r) => r.relation === 20)).toBe(true)
  for (let i = 1; i < rows.length; i++) {
    expect(rows[i]!.relation).toBeLessThanOrEqual(rows[i - 1]!.relation)
  }
  const embargoed = withTreaty(
    withRelationChange(start(), player, 'mercia', fixed(-5)),
    treaty('embargo', player, 'mercia', 0),
  )
  expect(view(embargoed).rows.find((r) => r.country === 'mercia')!.treaties).toBe('Embargo')
})

test('the selected country shows its relationship, drift and actions', () => {
  const g = start()
  const leon = view(g, 'leon').selected!
  expect(leon.name).toBe(text.t('country.leon.name'))
  expect(leon.relation).toBe('Relationship 70 (baseline 70)')
  expect(leon.drift).toBe('')
  expect(leon.actions.map((a) => a.testId)).toEqual([
    'diplomacy-improve',
    'diplomacy-damage',
    'diplomacy-insult',
    'diplomacy-propose-embassy',
    'diplomacy-propose-nonAggression',
    'diplomacy-propose-defensivePact',
    'diplomacy-propose-customsUnion',
    'diplomacy-propose-alliance',
    'diplomacy-propose-royalMarriage',
    'diplomacy-embargo',
    'diplomacy-justify-claim',
    'diplomacy-declare-war',
  ])
  expect(leon.actions[3]!.label).toBe('Propose an embassy')

  let improving = act(g, { type: 'relationAction', target: 'leon', action: 'improve' })
  for (let i = 0; i < 4; i++) improving = diplomacyDay(improving, rules)
  const after = view(improving, 'leon')
  expect(after.selected!.relation).toBe('Relationship 71 (baseline 70)')
  expect(after.selected!.drift).toBe('Improving: +0.25 a day')
  expect(after.selected!.actions[0]).toMatchObject({
    testId: 'diplomacy-stop',
    label: 'Stop improving',
    disabled: null,
  })
  expect(after.selected!.actions[1]!.testId).toBe('diplomacy-insult')
  expect(after.selected!.actions[2]!.testId).toBe('diplomacy-propose-embassy')
  expect(after.rows.find((r) => r.country === 'leon')!.arrow).toBe('up')

  const above = withRelationChange(g, player, 'leon', fixed(2))
  expect(view(above, 'leon').selected!.drift).toBe('Drifting back to 70: -1 a month')

  // A fellow member: its pact and union come with the Federation; the embassy can be closed.
  expect(view(g, 'dagoria').selected!.actions.map((a) => a.testId)).toEqual([
    'diplomacy-improve',
    'diplomacy-damage',
    'diplomacy-insult',
    'diplomacy-break-embassy',
    'diplomacy-propose-nonAggression',
    'diplomacy-propose-alliance',
    'diplomacy-propose-royalMarriage',
    'diplomacy-embargo',
    'diplomacy-justify-claim',
    'diplomacy-declare-war',
  ])
  expect(view(g, 'dagoria').selected!.actions[3]!.label).toBe('Close the embassy')
  expect(view(g, null).selected).toBeNull()
})

test("a proposal's tooltip lists its factors and verdict", () => {
  const embassy = act(start(), { type: 'propose', target: 'leon', treaty: 'embassy' })
  const allied = withPower(
    withTreaty(embassy, treaty('alliance', 'leon', 'black_forest', embassy.day)),
    player,
    100,
  )
  const alliance = view(allied, 'leon').selected!.actions.find(
    (a) => a.testId === 'diplomacy-propose-alliance',
  )!
  expect(alliance.label).toBe('Propose an alliance')
  expect(alliance.verdict).toBe("Won't accept (-5)")
  expect(alliance.disabled).toBe("Won't accept (-5)")
  expect(alliance.tooltip).toBe(
    [
      'Costs 37.5 diplomatic power',
      'Relationship 70, 80 needed: -10',
      'Friendly at the start: +10',
      'Embassy open: +5',
      'Already allied with 1: -10',
      "Won't accept (-5)",
    ].join('\n'),
  )
  const pact = view(allied, 'leon').selected!.actions.find(
    (a) => a.testId === 'diplomacy-propose-defensivePact',
  )!
  expect(pact.disabled).toBeNull()
  expect(pact.tooltip.split('\n').at(-1)).toBe('Will accept (+25)')
  // Breaking says what it costs.
  const signed = act(allied, { type: 'propose', target: 'leon', treaty: 'defensivePact' })
  const breaking = view(signed, 'leon').selected!.actions.find(
    (a) => a.testId === 'diplomacy-break-defensivePact',
  )!
  expect(breaking.label).toBe('Break the defensive pact')
  expect(breaking.tooltip).toBe('Relationship with them -30, with every other country -5')
})

test('a greyed action says why', () => {
  const embargo = view(start(), 'leon').selected!.actions.find(
    (a) => a.testId === 'diplomacy-embargo',
  )!
  expect(embargo.label).toBe('Embargo')
  expect(embargo.verdict).toBeNull()
  expect(embargo.disabled).toBe('Relationship must be below 30')
  expect(embargo.tooltip).toBe('Costs 10 diplomatic power\nRelationship must be below 30')
  const poor = view(withPower(start(), player, 10), 'leon').selected!.actions
  expect(poor.find((a) => a.testId === 'diplomacy-propose-embassy')!.disabled).toBe(
    'Not enough diplomatic power',
  )
  const lift = act(withRelationChange(start(), player, 'mercia', fixed(-5)), {
    type: 'embargo',
    target: 'mercia',
    on: true,
  })
  expect(
    view(lift, 'mercia').selected!.actions.find((a) => a.testId === 'diplomacy-lift-embargo'),
  ).toMatchObject({
    testId: 'diplomacy-lift-embargo',
    label: 'Lift the embargo',
    disabled: null,
  })
})

test('the top bar shows power and its causes', () => {
  const g = start()
  const stat = diplomacyStat(g, rules, player, text)
  expect(stat.id).toBe('diplomacy')
  expect(stat.text).toBe('Diplomacy 50/100')
  expect(stat.breakdown!.title).toBe('Diplomatic power')
  expect(stat.breakdown!.rows).toContainEqual({ label: 'Base', value: '+0.5' })
  expect(stat.breakdown!.rows).toContainEqual({ label: 'Embassies (4)', value: '+0.1' })
  expect(stat.breakdown!.article).toBe('diplomacy')
  expect(view(g).power).toBe(`50/100 (${stat.change} a day)`)
  const improving = act(g, { type: 'relationAction', target: 'leon', action: 'improve' })
  expect(diplomacyStat(improving, rules, player, text).breakdown!.rows.at(-1)).toEqual({
    label: 'Improving and damaging',
    value: '-0.5',
  })
})

test('the map shades every other country by relationship', () => {
  const shades = relationShades(start(), rules, player)
  expect(shades.size).toBe(24)
  expect(shades.get('leon')).toBe(70)
  expect(shades.get('aidmir')).toBe(20)
  expect(shades.has(player)).toBe(false)
})

test("a country's page shows its claim and the Justify claim action with cost and time", () => {
  const g = start()
  const aidmir = view(g, 'aidmir').selected!
  expect(aidmir.claim).toBe('')
  const justify = aidmir.actions.find((a) => a.testId === 'diplomacy-justify-claim')!
  expect(justify.label).toBe('Justify a claim')
  expect(justify.command).toEqual({ type: 'justifyClaim', target: 'aidmir' })
  expect(justify.disabled).toBeNull()
  // Relationship 20: 20 + 2 × 20 gold, 3 + 20 ÷ 5 months.
  const { days } = claimCost(g, rules, player, 'aidmir')
  expect(days).toBe(monthsToDays(rules, 7))
  expect(justify.tooltip).toBe(
    `Costs 60 gold\nTakes ${days} days\nCosts 0.25 diplomatic power a day`,
  )
  // Leon is a friend: no claim on friends.
  expect(
    view(g, 'leon').selected!.actions.find((a) => a.testId === 'diplomacy-justify-claim')!.disabled,
  ).toBe('Needs a relationship below 30')

  const justifying = act(withPower(g, player, 100), { type: 'justifyClaim', target: 'aidmir' })
  expect(view(justifying, 'aidmir').selected!.claim).toBe('Justifying: 7 months left')
  const paused = withPower(justifying, player, 0)
  expect(view(paused, 'aidmir').selected!.claim).toBe(
    'Justifying: 7 months left (paused: no diplomatic power)',
  )
  const claimed = withClaim(g, player, 'aidmir', g.day + monthsToDays(rules, 12))
  expect(view(claimed, 'aidmir').selected!.claim).toMatch(/^Claim until \d+ \w+ \d+$/)
  // Muberk's historical claim on Aidmir, which owns Midland land.
  const muberk = diplomacyView(g, rules, 'muberk', text, 'aidmir').selected!
  expect(muberk.claim).toBe('Historical claim')
})

test("Declare war's tooltip lists who joins, who refuses, who stays out, and the claim penalty", () => {
  const g = withPower(start(), player, 100)
  const declare = view(g, 'aidmir').selected!.actions.find(
    (a) => a.testId === 'diplomacy-declare-war',
  )!
  expect(declare.label).toBe('Declare war')
  expect(declare.command).toEqual({ type: 'declareWar', target: 'aidmir' })
  expect(declare.disabled).toBeNull()
  const lines = declare.tooltip.split('\n')
  expect(lines[0]).toBe('Costs 20 diplomatic power')
  expect(lines).toContain('No claim: -20 stability target until peace')
  // No ally of Seirone's joins an offensive war uncalled-for here; the next test builds one.
  // With a claim, no penalty line.
  const claimed = withClaim(g, player, 'aidmir', g.day + 1000)
  const withIt = view(claimed, 'aidmir').selected!.actions.find(
    (a) => a.testId === 'diplomacy-declare-war',
  )!
  expect(withIt.tooltip).not.toContain('No claim')
  // A treaty partner: break the treaty first.
  const pact = withTreaty(
    withRelation(g, player, 'eccitia', 20),
    treaty('nonAggression', player, 'eccitia', 0),
  )
  expect(
    view(pact, 'eccitia').selected!.actions.find((a) => a.testId === 'diplomacy-declare-war')!
      .disabled,
  ).toBe(`Break your ${text.t('treaty.nonAggression.name')} first`)
  // Under a truce: refused until it lapses, with its date.
  const truce = withTruces(g, rules, [player], ['aidmir'])
  const until = truce.war.truces[0]!.until
  expect(
    view(truce, 'aidmir').selected!.actions.find((a) => a.testId === 'diplomacy-declare-war')!
      .disabled,
  ).toBe(
    `Truce until ${formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, until))}`,
  )
  // Fighting beside them in another war: refused.
  const beside = withWar(g, [player, 'aidmir'], ['mercia'])
  expect(
    view(beside, 'aidmir').selected!.actions.find((a) => a.testId === 'diplomacy-declare-war')!
      .disabled,
  ).toBe('Fighting beside them in another war')
  // At war with them: refused; a war elsewhere doesn't stop a new one.
  const war = declareWar(g, rules, player, 'aidmir')
  expect(
    view(war, 'aidmir').selected!.actions.find((a) => a.testId === 'diplomacy-declare-war')!
      .disabled,
  ).toBe('At war with them')
})

test("the Declare war tooltip's lists come from the war's sides", () => {
  // Seirone has a defensive pact with Mercia's enemy? Build one: Leon allied to Seirone joins.
  const g = withTreaty(withPower(start(), player, 100), treaty('alliance', player, 'leon', 0))
  const lines = view(g, 'aidmir')
    .selected!.actions.find((a) => a.testId === 'diplomacy-declare-war')!
    .tooltip.split('\n')
  const joins = lines.find((l) => l.startsWith('Joins us: '))!
  expect(joins).toContain(text.t('country.leon.name'))
})

test("an enemy's relationship shows held by the war, not drifting", () => {
  const war = declareWar(withPower(start(), player, 100), rules, player, 'aidmir')
  expect(view(war, 'aidmir').selected!.drift).toBe('Held by the war')
})

test('the diplomacy panel names a styled country by its style', () => {
  const g = start()
  const empire: GameState = {
    ...g,
    countries: {
      ...g.countries,
      madhyavar: {
        ...g.countries.madhyavar!,
        style: { name: 'kush_empire', titles: 'kushEmpire' },
      },
    },
  }
  expect(view(empire).rows.find((r) => r.country === 'madhyavar')!.name).toBe('Kush Empire')
  expect(view(empire, 'madhyavar').selected!.name).toBe('Kush Empire')
})

test("the Diplomacy panel shows a country's wars and truces", () => {
  // Mercia and Eccitia fight Aidmir; Mercia is under truce with Leon.
  let g = withWar(start(), ['mercia', 'eccitia'], ['aidmir'])
  const until = g.day + monthsToDays(rules, 60)
  g = { ...g, war: { ...g.war, truces: [{ a: 'leon', b: 'mercia', until }] } }
  const name = (c: string) => text.t(`country.${c}.name`)
  const date = formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, until))
  const mercia = view(g, 'mercia').selected!
  expect(mercia.wars).toEqual([`At war with ${name('aidmir')}, beside ${name('eccitia')}`])
  expect(mercia.truces).toEqual([`Truce with ${name('leon')} until ${date}`])
  expect(view(g, 'aidmir').selected!.wars).toEqual([
    `At war with ${name('mercia')}, ${name('eccitia')}`,
  ])
  expect(view(g, 'leon').selected!.wars).toEqual([])
})

test('the selected country lists its treaties with others', () => {
  let g = withTreaty(start(), treaty('alliance', 'leon', 'muberk', 0))
  g = withTreaty(g, treaty('embassy', 'leon', 'muberk', 0))
  g = withTreaty(g, treaty('nonAggression', player, 'leon', 0))
  const name = (c: string) => text.t(`country.${c}.name`)
  expect(view(g, 'leon').selected!.treaties).toEqual([`Alliance with ${name('muberk')}`])
  expect(view(g, 'aidmir').selected!.treaties).toEqual([])
})

test("the player's old claim reads as one, and a country's old claim on the player has its own line", () => {
  const g = start()
  const seirones = Object.entries(rules.start.owners).find(([, o]) => o === player)![0]
  const aidmirs = Object.entries(rules.start.owners).find(([, o]) => o === 'aidmir')![0]
  const taken = withProvince(g, seirones, { owner: 'aidmir' })
  expect(view(taken, 'aidmir').selected!.claim).toBe(text.t('ui.diplomacy.claim.old'))
  expect(view(taken, 'aidmir').selected!.theirClaim).toBe('')
  const ours = withProvince(g, aidmirs, { owner: player })
  expect(view(ours, 'aidmir').selected!.theirClaim).toBe(text.t('ui.diplomacy.claim.oldOnUs'))
  expect(view(g, 'aidmir').selected!.theirClaim).toBe('')
})

test("an AI country's aims show its stage, described in the tooltip", () => {
  const g = start()
  expect(view(g, 'muberk').selected!.stage).toEqual({
    name: 'Aims: Repairing',
    description: 'Muberk is mending its realm and fights only its old rivals.',
  })
  const expanding = {
    ...g,
    factions: {
      ...g.factions,
      muberk: { ...g.factions.muberk!, stage: { id: 'expand', held: [] } },
    },
  }
  expect(view(expanding, 'muberk').selected!.stage!.name).toBe('Aims: Expanding')
})

test('a country whose profile has no stages shows no aims', () => {
  expect(view(start(), 'black_forest').selected!.stage).toBeNull()
})

// Phase 18g: insults and claims on the player.
const dateOf = (day: number) =>
  formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, day))
const insultOf = (g: GameState, country: string) =>
  view(g, country).selected!.actions.find((a) => a.testId === 'diplomacy-insult')!

test('the insult action costs 20 and says what it does', () => {
  const insult = insultOf(start(), 'leon')
  expect(insult.label).toBe('Insult')
  expect(insult.disabled).toBeNull()
  expect(insult.tooltip).toBe(
    "Costs 20 diplomatic power\nRelationship -20; they can't improve with us for 6 months",
  )
  expect(insult.command).toEqual({ type: 'insult', target: 'leon' })
})

test("after an insult, it is greyed with the wait's date, and a line says how long they can't make up", () => {
  const g = start()
  expect(view(g, 'leon').selected!.insulted).toBe('')
  const s = act(g, { type: 'insult', target: 'leon' })
  const again = s.day + monthsToDays(rules, 12)
  expect(insultOf(s, 'leon').disabled).toBe(
    `We insulted them recently: again from ${dateOf(again)}`,
  )
  const until = s.day + monthsToDays(rules, 6)
  expect(view(s, 'leon').selected!.insulted).toBe(
    `Insulted: they can't make up until ${dateOf(until)}`,
  )
  expect(view({ ...s, day: until }, 'leon').selected!.insulted).toBe('')
})

test('improve is greyed with the block’s date when they insulted us', () => {
  const g = start()
  const s: GameState = {
    ...g,
    diplomacy: { ...g.diplomacy, insults: [{ from: 'leon', to: player, day: g.day }] },
  }
  const improve = view(s, 'leon').selected!.actions.find((a) => a.testId === 'diplomacy-improve')!
  const until = g.day + monthsToDays(rules, 6)
  expect(improve.disabled).toBe(`They insulted us: we can't make up until ${dateOf(until)}`)
})

test("theirClaim shows their standing claim's date, then justifying, then an old claim", () => {
  const g = start()
  const until = g.day + 1000
  const claimed: GameState = {
    ...g,
    war: { ...g.war, claims: [{ country: 'aidmir', on: player, until }] },
  }
  expect(view(claimed, 'aidmir').selected!.theirClaim).toBe(`Claim on us until ${dateOf(until)}`)
  const justifying: GameState = {
    ...g,
    war: { ...g.war, justifying: [{ country: 'aidmir', on: player, daysLeft: 40 }] },
  }
  expect(view(justifying, 'aidmir').selected!.theirClaim).toBe('Justifying a claim on us')
  const aidmirs = Object.entries(rules.start.owners).find(([, o]) => o === 'aidmir')![0]
  const old = withProvince(claimed, aidmirs, { owner: player })
  expect(view(old, 'aidmir').selected!.theirClaim).toBe(`Claim on us until ${dateOf(until)}`)
  expect(view(withProvince(g, aidmirs, { owner: player }), 'aidmir').selected!.theirClaim).toBe(
    text.t('ui.diplomacy.claim.oldOnUs'),
  )
})
