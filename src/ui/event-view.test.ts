import { expect, test } from 'vitest'
import { withFatigueModifiers } from '../sim/war-fatigue'
import { loadBaseContent } from '../../tests/support/base-content'
import { formatGameDate } from '../data/localization'
import {
  applyCommand,
  fromDayNumber,
  eatenBy,
  fireEvent,
  crown,
  fixed,
  leaveFamily,
  notify,
  snapshot,
  NO_TARGETS,
  percent,
  type Effect,
  monthOfTax,
  monthsToDays,
  mostRestless,
  newGame,
  toNumber,
  type GameRules,
  type GameState,
  type PendingEvent,
} from '../sim'
import { endRevolt } from '../sim/rebels'
import type { PeaceTermId } from '../sim/war'
import {
  editDynasty,
  REGIONAL_METER,
  setStock,
  treaty,
  withFaction,
  withModifier,
  withPower,
  withTreaty,
  withWar,
} from '../sim/test-rules'
import {
  effectLines,
  eventPopupView,
  modifierNotes,
  refusalText,
  type EventOptionView,
} from './event-view'

const { rules, text, defaultCountry: player } = await loadBaseContent()
const name = (key: string) => text.t(`province.${key}.name`)
const home = rules.provinces.find((p) => rules.start.owners[p.key] === player)!.key
const start = () => newGame(rules, 1, player)
/** A whole amount as an effect line shows it: "-52", "+3". */
const signed = (fixed: number) => text.number(toNumber(fixed), { decimals: 0, signed: true })
/** An option's effect lines as the player reads them. */
const texts = (o: EventOptionView) => o.lines.map((l) => l.text)
const tax = (g: GameState) => monthOfTax(g, rules, player)

const withPending = (g: GameState, pending: PendingEvent[]): GameState => ({
  ...g,
  countries: { ...g.countries, [player]: { ...g.countries[player]!, pending } },
})

test('the pop-up shows the oldest waiting event with its province named', () => {
  let g = fireEvent(start(), rules, player, 'famine', home)
  g = fireEvent(g, rules, player, 'plague', home)
  const v = eventPopupView(g, rules, player, text, name)!
  expect(v.kind).toBe('event')
  expect(v.instance).toBe(g.countries[player]!.pending[0]!.instance)
  expect(v.title).toBe(`Famine in ${name(home)}`)
  expect(v.body).toContain(name(home))
  expect(v.province).toBe(home)
  expect(v.waiting).toBe(1)
  expect(v.options.map((o) => o.label)).toEqual([
    'Open the granaries',
    'Let them fend for themselves',
  ])
})

test('nothing waiting shows no pop-up', () => {
  expect(eventPopupView(start(), rules, player, text, name)).toBeNull()
})

test('each option lists its effects with real amounts', () => {
  const g = fireEvent(start(), rules, player, 'plague', home)
  const quarantine = eventPopupView(g, rules, player, text, name)!.options.find(
    (o) => o.id === 'quarantine',
  )!
  expect(texts(quarantine)).toEqual([`Gold ${signed(-tax(g))}`, `${name(home)}: population -2%`])

  const famine = fireEvent(start(), rules, player, 'famine', home)
  const granaries = eventPopupView(famine, rules, player, text, name)!.options[0]!
  const food = eatenBy(famine.provinces[home]!.population, rules) * 90
  expect(texts(granaries)).toEqual([`Food ${signed(-food)}`])
  const fend = eventPopupView(famine, rules, player, text, name)!.options[1]!
  expect(texts(fend)).toEqual([`${name(home)}: population -3%`, 'Stability -5 on the 1st'])
})

test('a greyed option says why', () => {
  const g = fireEvent(setStock(start(), player, 'gold', 0), rules, player, 'plague', home)
  const v = eventPopupView(g, rules, player, text, name)!
  expect(v.options.find((o) => o.id === 'quarantine')!.disabled).toBe('Not enough gold')
  expect(v.options.find((o) => o.id === 'run_its_course')!.disabled).toBeNull()
})

test('a gamble lists its odds and outcomes', () => {
  const g = fireEvent(start(), rules, player, 'peasant_unrest', null)
  const restless = mostRestless(g, rules, player)!
  const crush = eventPopupView(g, rules, player, text, name)!.options.find((o) => o.id === 'crush')!
  expect(texts(crush)).toEqual([
    `Gold ${signed(-tax(g))}`,
    '3 in 5: Stability +3 on the 1st',
    `2 in 5: ${name(restless)} rises in revolt`,
  ])
})

test('a timed modifier and a step down the tax level read as what they do', () => {
  const g = fireEvent(start(), rules, player, 'peasant_unrest', null)
  const lower = eventPopupView(g, rules, player, text, name)!.options.find(
    (o) => o.id === 'lower_taxes',
  )!
  expect(texts(lower)).toEqual(['Tax -20% for 12 months', 'Stability target +10 for 12 months'])
})

test('a result shows what happened with one button', () => {
  const restless = mostRestless(start(), rules, player)!
  const g = withPending(start(), [
    {
      kind: 'result',
      instance: 'peasant_unrest-0-0:result',
      event: 'peasant_unrest',
      option: 'crush',
      outcome: 'rising',
      day: 0,
      targets: {
        province: restless,
        building: null,
        advisorType: null,
        advisor: null,
        person: null,
        subject: null,
        matches: [],
      },
    },
  ])
  const v = eventPopupView(g, rules, player, text, name)!
  expect(v.kind).toBe('result')
  expect(v.title).toBe('Peasant unrest')
  expect(v.body).toBe(
    `The crackdown only fanned the flames. ${name(restless)} has risen in revolt.`,
  )
  expect(v.options).toEqual([{ id: 'ok', label: 'So be it', lines: [], disabled: null }])
})

test('a result whose revolt found no province says the unrest came to nothing', () => {
  const g = withPending(start(), [
    {
      kind: 'result',
      instance: 'peasant_unrest-0-0:result',
      event: 'peasant_unrest',
      option: 'crush',
      outcome: 'rising',
      day: 0,
      targets: {
        province: null,
        building: null,
        advisorType: null,
        advisor: null,
        person: null,
        subject: null,
        matches: [],
      },
    },
  ])
  expect(eventPopupView(g, rules, player, text, name)!.body).toBe('The unrest came to nothing.')
})

test('a retirement names the advisor who asked, and says nothing leaves once they have gone', () => {
  const hire = (g: GameState, index: number) => {
    const id = g.countries[player]!.candidates.interior![index]!.id
    const r = applyCommand(g, rules, player, { type: 'hireAdvisor', advisor: id })
    if (!r.ok) throw new Error(r.refusal.reason)
    return r.state
  }
  const named = (g: GameState) => {
    const a = g.countries[player]!.advisors.interior!
    return `${text.t(`advisorName.given.${a.given}`)} ${text.t(`advisorName.family.${a.family}`)}`
  }
  let g = fireEvent(hire(start(), 0), rules, player, 'advisor_retires', null)
  const first = named(g)
  const asked = eventPopupView(g, rules, player, text, name)!
  expect(asked.body).toContain(first)
  expect(texts(asked.options[0]!)).toEqual([`${first} leaves`])

  const fired = applyCommand(g, rules, player, { type: 'fireAdvisor', advisorType: 'interior' })
  if (!fired.ok) throw new Error(fired.refusal.reason)
  g = hire(fired.state, 0)
  const later = eventPopupView(g, rules, player, text, name)!
  expect(named(g)).not.toBe(first)
  expect(later.body).not.toContain(named(g))
  expect(texts(later.options[0]!)).toEqual(['Nothing happens'])
})

test('each effect line explains itself and links to its wiki article', () => {
  const g = fireEvent(start(), rules, player, 'peasant_unrest', null)
  const options = eventPopupView(g, rules, player, text, name)!.options
  const crush = options.find((o) => o.id === 'crush')!
  expect(crush.lines.map((l) => l.article)).toEqual(['gold-and-tax', 'events', 'events'])
  expect(crush.lines[1]!.note).toBe(
    'A gamble: one of its outcomes happens, by these odds. You see which once you choose.',
  )
  const lower = options.find((o) => o.id === 'lower_taxes')!
  expect(lower.lines.map((l) => l.article)).toEqual(['events', 'events'])
  const fend = eventPopupView(
    fireEvent(start(), rules, player, 'famine', home),
    rules,
    player,
    text,
    name,
  )!.options[1]!
  expect(fend.lines.map((l) => [l.article, l.note])).toEqual([
    ['population', "The province's people, at once."],
    ['stability', "On the next 1st, with the month's other sudden changes."],
  ])
})

test('a revolt line says how long it lasts, from the rules', () => {
  const targets = {
    province: home,
    building: null,
    advisorType: null,
    advisor: null,
    person: null,
    subject: null,
    matches: [],
  }
  expect(effectLines(start(), rules, player, targets, [{ kind: 'revolt' }], text, name)).toEqual([
    {
      text: `${name(home)} rises in revolt`,
      note: 'It rises at once, and its local stability takes -20 for 6 months, however settled it is.',
      article: 'revolts',
    },
  ])
})

const gambleOf = (a: number, b: number): Effect => ({
  kind: 'gamble',
  outcomes: [
    { id: 'x', chance: percent(a), effects: [{ kind: 'stability', points: fixed(1) }] },
    { id: 'y', chance: percent(b), effects: [] },
  ],
})

test('a 67/33 gamble reads as 2 in 3 and 1 in 3', () => {
  const lines = (e: Effect) =>
    effectLines(start(), rules, player, NO_TARGETS, [e], text, name).map((l) => l.text)
  expect(lines(gambleOf(67, 33))).toEqual([
    '2 in 3: Stability +1 on the 1st',
    '1 in 3: Nothing happens',
  ])
  expect(lines(gambleOf(60, 40))).toEqual([
    '3 in 5: Stability +1 on the 1st',
    '2 in 5: Nothing happens',
  ])
  expect(lines(gambleOf(50, 50))[0]).toBe('1 in 2: Stability +1 on the 1st')
  // No simple fraction near 3%: hundredths.
  expect(lines(gambleOf(3, 97))).toEqual([
    '3 in 100: Stability +1 on the 1st',
    '97 in 100: Nothing happens',
  ])
})

test('person effects read with the person named', () => {
  const g = start()
  const mindas = g.countries[player]!.dynasty!.children.find((c) => c.given === 'mindas')!
  const on = { ...NO_TARGETS, person: mindas.id }
  const lines = (effects: Effect[], targets = on) =>
    effectLines(g, rules, player, targets, effects, text, name).map((l) => l.text)
  expect(lines([{ kind: 'leaveFamily' }, { kind: 'dies' }])).toEqual([
    'Prince Mindas leaves the family for good',
    'Prince Mindas dies',
  ])
  // A plot reads as its own lines.
  expect(lines([{ kind: 'plot', plot: 'monastery' }])).toEqual([
    `Gold ${signed(-3 * tax(g))}`,
    'Stability -5 on the 1st',
    'Prince Mindas leaves the family for good',
  ])
  const accident = effectLines(
    g,
    rules,
    player,
    on,
    [{ kind: 'plot', plot: 'accident' }],
    text,
    name,
  )
  expect(accident.map((l) => l.text)).toEqual([
    `Gold ${signed(-tax(g))}`,
    '2 in 3: Prince Mindas dies',
    `1 in 3: Stability -20 on the 1st, Gold ${signed(-3 * tax(g))}`,
  ])
  expect(accident[1]!.article).toBe('events')
  const monastery = effectLines(g, rules, player, on, [{ kind: 'leaveFamily' }], text, name)
  expect(monastery[0]!.article).toBe('plots')
  // Someone no longer in the family: no line.
  expect(lines([{ kind: 'dies' }], { ...NO_TARGETS, person: 'seirone-99' })).toEqual([])
})

test("a plot's cooldown reads in years", () => {
  const years = (n: string) =>
    refusalText(text, { reason: 'ui.family.plotCooldown', params: { years: n } })
  expect(years('1')).toBe('Targeted too recently: 1 year left')
  expect(years('5')).toBe('Targeted too recently: 5 years left')
  expect(refusalText(text, { reason: 'ui.family.locked', params: { name: 'Vilius' } })).toBe(
    'Vilius is already the chosen heir',
  )
})

test('a marriage offer names its matches with their ages, and its text names the ruler', () => {
  const g = start()
  const spouse = g.countries[player]!.dynasty!.spouse!.id
  const single = leaveFamily(g, rules, player, spouse, 'died', false)
  const ruler = single.countries[player]!.dynasty!.ruler
  const s = fireEvent(single, rules, player, 'marriage_offer', null, ruler.id)
  const v = eventPopupView(s, rules, player, text, name)!
  expect(v.body).toContain(text.t(`name.given.${ruler.given}`))
  const waiting = s.countries[player]!.pending[0]!
  if (waiting.kind !== 'event') throw new Error('expected an event')
  const [first] = waiting.targets.matches
  const age = Math.floor((s.day - first!.born) / 365)
  expect(texts(v.options[0]!)[0]).toBe(`Marry ${text.t(`name.given.${first!.given}`)}, ${age}`)
  expect(v.options[0]!.lines[0]!.article).toBe('rulers-and-traits')
  expect(texts(v.options[2]!)).toEqual(['Nothing happens'])
})

const noticeView = (g: GameState) => {
  const v = eventPopupView(g, rules, player, text, name)!
  expect(v.kind).toBe('notice')
  expect(v.options).toHaveLength(1)
  expect(v.options[0]!.id).toBe('ok')
  return v
}

test('a coronation notice names both rulers and one button', () => {
  const v = noticeView(crown(start(), rules, player, 'died'))
  expect(v.title).toBe('A coronation')
  expect(v.body).toContain('Queen Aldona II')
  expect(v.body).toContain('King Vilius, 19, is crowned')
  expect(v.options[0]!.label).toBe('Long live King Vilius!')
  expect(v.province).toBeNull()
  // An abdication says so.
  expect(noticeView(crown(start(), rules, player, 'abdicated')).body).toContain('abdicated')
})

test('a crisis, a birth, a death and a plot result read as notices', () => {
  const g = start()
  const childless = editDynasty(g, player, (d) => ({ ...d, children: [] }))
  const crisis = noticeView(crown(childless, rules, player, 'died'))
  expect(crisis.title).toBe('A succession crisis')
  expect(crisis.body).toContain('Queen Aldona II')
  expect(crisis.options[0]!.label).toMatch(/^Long live /)

  const dynasty = g.countries[player]!.dynasty!
  const mindas = dynasty.children[2]!
  const born = notify(g, {
    notice: 'birth',
    country: player,
    person: snapshot(rules, dynasty, mindas, g.day),
  })
  const birth = noticeView(born)
  expect(birth.title).toBe('A child is born')
  expect(birth.body).toContain('Prince Mindas')
  expect(birth.options[0]!.label).toBe('Very well')

  const death = noticeView(leaveFamily(g, rules, player, mindas.id, 'died', true))
  expect(death.title).toBe('A death in the family')
  expect(death.body).toContain('Prince Mindas')
  expect(death.body).toContain('8')

  const plotted = notify(g, {
    notice: 'plot',
    country: player,
    plot: 'accident',
    outcome: 'exposed',
    person: snapshot(rules, dynasty, mindas, g.day),
  })
  const plot = noticeView(plotted)
  expect(plot.title).toBe('Arrange an accident')
  expect(plot.body).toBe(text.t('plot.accident.outcome.exposed', { person: 'Prince Mindas' }))
})

test('a broken customs union, an ended pact and an ended marriage read as notices', () => {
  const ended = (treaty: 'nonAggression' | 'customsUnion' | 'royalMarriage') =>
    noticeView(notify(start(), { notice: 'treatyEnded', country: player, treaty, with: 'leon' }))
  const union = ended('customsUnion')
  expect(union.title).toBe('Customs union broken')
  expect(union.body).toBe('Our customs union with Leon has broken: relations fell below 50.')
  expect(union.options[0]!.label).toBe('Very well')
  expect(ended('nonAggression').title).toBe('Non-aggression pact ended')
  expect(ended('nonAggression').body).toBe(
    'Our non-aggression pact with Leon has ended after 4 years. It can be renewed.',
  )
  expect(ended('royalMarriage').title).toBe('Royal marriage ended')
  expect(ended('royalMarriage').body).toBe(
    'The royal marriage with Leon has ended with the passing of the crown.',
  )
})

test("an admiral's death, retirement, fall or capture reads as a notice", () => {
  const g = start()
  const admiral = {
    id: 'admiral-1',
    given: 'aldo',
    family: 'venn',
    offense: 3,
    defense: 2,
    born: g.day - 60 * 365,
  }
  const gone = (how: 'died' | 'retired' | 'killed' | 'captured') =>
    noticeView(notify(g, { notice: 'admiralGone', country: player, admiral, how }))
  const name = text.t('ui.advisor.name', {
    given: text.t('advisorName.given.aldo'),
    family: text.t('advisorName.family.venn'),
  })
  expect(gone('died').title).toBe('An admiral is gone')
  expect(gone('died').body).toBe(`Our admiral ${name}, 60, has died of sickness.`)
  expect(gone('retired').body).toBe(`Our admiral ${name}, 60, has retired from the sea.`)
  expect(gone('killed').body).toBe(`Our admiral ${name}, 60, went down with the fleet.`)
  expect(gone('captured').body).toBe(`Our admiral ${name}, 60, was taken captive.`)
})

test("a commander's death or retirement and a contract's coming end read as notices", () => {
  const g = start()
  const commander = {
    id: 'commander-1',
    given: 'aldo',
    family: 'venn',
    offense: 3,
    defense: 2,
    born: g.day - 60 * 365,
  }
  const gone = (how: 'died' | 'retired') =>
    noticeView(notify(g, { notice: 'commanderGone', country: player, commander, how }))
  const given = text.t('advisorName.given.aldo')
  const family = text.t('advisorName.family.venn')
  const name = text.t('ui.advisor.name', { given, family })
  expect(gone('died').title).toBe('A commander is gone')
  expect(gone('died').body).toBe(`Our commander ${name}, 60, has died of sickness.`)
  expect(gone('retired').body).toBe(`Our commander ${name}, 60, has retired from the field.`)
  const ending = noticeView(
    notify(g, {
      notice: 'contractEnding',
      country: player,
      unit: 'dagorian_nomads',
      army: 'army-1',
      ends: g.day + 30,
    }),
  )
  expect(ending.title).toBe('A mercenary contract ends soon')
  expect(ending.body).toBe(
    'Our Dagorian Nomads leave our service on 31 January 149 unless their contract is extended.',
  )
})

test('a commander killed in battle says so', () => {
  const g = start()
  const commander = {
    id: 'commander-1',
    given: 'aldo',
    family: 'venn',
    offense: 3,
    defense: 2,
    born: g.day - 60 * 365,
  }
  const v = noticeView(
    notify(g, { notice: 'commanderGone', country: player, commander, how: 'killed' }),
  )
  const name = text.t('ui.advisor.name', {
    given: text.t('advisorName.given.aldo'),
    family: text.t('advisorName.family.venn'),
  })
  expect(v.title).toBe('A commander is gone')
  expect(v.body).toBe(`Our commander ${name}, 60, fell in battle.`)
  const taken = noticeView(
    notify(g, { notice: 'commanderGone', country: player, commander, how: 'captured' }),
  )
  expect(taken.body).toBe(`Our commander ${name}, 60, was taken captive.`)
})

/** The notice's pop-up, with the test cause `uprising` named. */
const causeNoticeView = (g: GameState) => {
  const named = {
    ...text,
    t: (key: string, vars?: Record<string, string | number>) =>
      key === 'greatRevolt.uprising.name' ? 'The Uprising' : text.t(key, vars),
  }
  return eventPopupView(g, rules, player, named, name)!
}

test('a member leaving the federation is told', () => {
  const view = eventPopupView(
    notify(start(), { notice: 'memberLeft', country: player, member: 'sarga' }),
    rules,
    player,
    text,
    name,
  )!
  expect(view.title).toBe('Sarga has left the federation')
  expect(view.body).toBe(
    'Sarga no longer counts our federation its own: no pact, customs union, access or docking with it any more.',
  )
})

test('the great revolt notices name the cause, its provinces and its rebels', () => {
  const g = start()
  const both = `Koskenmaa, ${name(home)}`
  const rose = causeNoticeView(
    notify(g, {
      notice: 'greatRevoltRose',
      country: player,
      cause: 'uprising',
      provinces: ['koskenmaa', home],
      regiments: 12,
      months: 6,
    }),
  )
  expect(rose.title).toBe('The Uprising')
  expect(rose.body).toBe(
    `12 regiments of rebels rise together in ${both}. Beat every one of them within 6 months, or these provinces break away.`,
  )
  const beaten = causeNoticeView(
    notify(g, { notice: 'greatRevoltBeaten', country: player, cause: 'uprising' }),
  )
  expect(beaten.title).toBe('The Uprising is beaten')
  expect(beaten.body).toBe('The last of its rebels are beaten, and its provinces are ours again.')
  const broke = (to: string | null) =>
    causeNoticeView(
      notify(g, {
        notice: 'greatRevoltBrokeAway',
        country: player,
        cause: 'uprising',
        provinces: ['koskenmaa', home],
        to,
      }),
    )
  expect(broke('muberk_loyalists').title).toBe('The Uprising: provinces break away')
  expect(broke('muberk_loyalists').body).toBe(
    `${both} break away together as ${text.t('country.muberk_loyalists.name')}.`,
  )
  expect(broke(null).body).toBe(`${both} break away together. They are unowned land now.`)
})

test('a rebels notice names the province and its regiments', () => {
  const g = start()
  const risen = (regiments: number) =>
    noticeView(
      notify(g, { notice: 'rebelsRose', country: player, province: 'koskenmaa', regiments }),
    )
  expect(risen(3).title).toBe('Rebels rise in Koskenmaa')
  expect(risen(3).body).toBe(
    '3 regiments of rebels rise in Koskenmaa. Beat them to end the revolt.',
  )
  expect(risen(1).body).toBe(
    '1 regiment of rebels rises in Koskenmaa. Beat them to end the revolt.',
  )
  expect(risen(1).province).toBe('koskenmaa')
})

test('a ship notice names the ship and the shipyard', () => {
  const g = start()
  const v = noticeView(
    notify(g, { notice: 'shipFinished', country: player, province: 'koskenmaa', ship: 'galley' }),
  )
  expect(v.title).toBe('Galley finished')
  expect(v.body).toBe('A galley was launched at Koskenmaa.')
  expect(v.province).toBe('koskenmaa')
})

test('the integration notice names the province', () => {
  const v = noticeView(
    notify(start(), { notice: 'integrated', country: player, province: 'koskenmaa' }),
  )
  expect(v.title).toBe('Integration complete')
  expect(v.body).toBe('Integration of Koskenmaa is complete: it is a core now.')
  expect(v.province).toBe('koskenmaa')
})

test('a war notice names who joins each side and who refused, from our side', () => {
  const g = start()
  const war = (
    attackers: string[],
    defenders: string[],
    refused: string[],
    ours: 'attackers' | 'defenders' = 'attackers',
  ) =>
    noticeView(
      notify(g, { notice: 'warDeclared', country: player, ours, attackers, defenders, refused }),
    )
  const v = war(['leon'], ['muberk', 'aidmir'], ['seirone'])
  expect(v.title).toBe('War with Muberk')
  expect(v.body).toBe(
    'Joining us: Leon. Against us: Muberk, Aidmir. Refused and broke their alliance: Seirone.',
  )
  expect(war([], ['muberk'], []).body).toBe('Against us: Muberk.')
  // Declared on us: the attackers are the enemy.
  const on = war(['aidmir', 'mercia'], ['dagoria'], [], 'defenders')
  expect(on.title).toBe('War with Aidmir')
  expect(on.body).toBe('Joining us: Dagoria. Against us: Aidmir, Mercia.')
})

test("news from the world log that touches us shows the log's line", () => {
  const g = start()
  const v = noticeView(
    notify(g, {
      notice: 'world',
      country: player,
      entry: { day: g.day, kind: 'warDeclared', attackers: ['aidmir'], defenders: ['dagoria'] },
    }),
  )
  expect(v.title).toBe('News from abroad')
  expect(v.body).toBe('Aidmir declared war on Dagoria')
})

test('a peace notice names the enemy, the provinces taken and the terms', () => {
  const g = start()
  const peace = (provinces: string[], terms: PeaceTermId[]) =>
    noticeView(notify(g, { notice: 'peace', country: player, with: 'muberk', provinces, terms }))
  const v = peace(['koskenmaa'], ['reparations', 'humiliation'])
  expect(v.title).toBe('Peace with Muberk')
  expect(v.body).toBe('We take Koskenmaa. Terms: War reparations, Humiliation.')
  expect(peace([], []).body).toBe('A white peace: nothing changes hands.')
  expect(peace([], ['returnCaptives']).body).toBe('Terms: Return captured commanders.')
})

test('a capitulation is named in the peace notice, and the side that gave the land says so', () => {
  const g = start()
  const lost = noticeView(
    notify(g, {
      notice: 'peace',
      country: player,
      with: 'muberk',
      provinces: ['koskenmaa'],
      terms: [],
      lost: true,
      capitulated: 'us',
    }),
  )
  expect(lost.title).toBe('You capitulated to Muberk')
  expect(lost.body).toBe('They take Koskenmaa.')
  expect(lost.options.map((o) => o.label)).toEqual(['Accept'])
  const won = noticeView(
    notify(g, {
      notice: 'peace',
      country: player,
      with: 'muberk',
      provinces: ['koskenmaa'],
      terms: [],
      capitulated: 'them',
    }),
  )
  expect(won.title).toBe('Muberk capitulated')
  expect(won.body).toBe('We take Koskenmaa.')
  // A peace the player lost without capitulating still says who took what.
  const gave = noticeView(
    notify(g, {
      notice: 'peace',
      country: player,
      with: 'muberk',
      provinces: ['koskenmaa'],
      terms: [],
      lost: true,
    }),
  )
  expect(gave.title).toBe('Peace with Muberk')
  expect(gave.body).toBe('They take Koskenmaa.')
})

test('a breakaway notice names the province and where it went', () => {
  const g = start()
  const gone = (to: string | null) =>
    noticeView(notify(g, { notice: 'brokeAway', country: player, province: 'koskenmaa', to }))
  expect(gone(null).title).toBe('Koskenmaa breaks away')
  expect(gone(null).body).toBe(
    'Rebels left unbeaten for 6 months took Koskenmaa. It is unowned land now.',
  )
  expect(gone('muberk').body).toBe(
    'Rebels left unbeaten for 6 months took Koskenmaa. It returns to Muberk.',
  )
  expect(gone(null).province).toBe('koskenmaa')
})

test("a battle notice says who won, the losses and the loser's fate", () => {
  const g = start()
  const battle = (won: boolean, enemy: string, loserFate: 'retreated' | 'annihilated') =>
    noticeView(
      notify(g, {
        notice: 'battle',
        country: player,
        province: 'koskenmaa',
        won,
        enemy,
        lost: fixed(1200),
        enemyLost: fixed(4000.4),
        loserFate,
      }),
    )
  const victory = battle(true, 'rebels', 'annihilated')
  expect(victory.title).toBe('Victory at Koskenmaa')
  expect(victory.body).toBe(
    'We lost 1,200 soldiers and the rebels lost 4,000. The rebels were annihilated.',
  )
  expect(victory.province).toBe('koskenmaa')
  const defeat = battle(false, 'leon', 'retreated')
  expect(defeat.title).toBe('Defeat at Koskenmaa')
  expect(defeat.body).toBe('We lost 1,200 soldiers and Leon lost 4,000. Our armies retreated.')
  expect(battle(false, 'rebels', 'annihilated').body).toBe(
    'We lost 1,200 soldiers and the rebels lost 4,000. Our armies were annihilated.',
  )
  expect(battle(true, 'leon', 'retreated').body).toBe(
    'We lost 1,200 soldiers and Leon lost 4,000. Leon retreated.',
  )
})

test("a naval battle notice says who won, the ships sunk on both sides and the loser's fate", () => {
  const g = start()
  const fought = (won: boolean, sunk: number, enemySunk: number, loserFate: 'retreated' | 'sunk') =>
    noticeView(
      notify(g, {
        notice: 'navalBattle',
        country: player,
        zone: 'grey_reach',
        won,
        enemy: 'leon',
        sunk,
        enemySunk,
        loserFate,
      }),
    )
  const victory = fought(true, 1, 4, 'sunk')
  expect(victory.title).toBe('Naval victory at Grey Reach')
  expect(victory.body).toBe('We lost 1 ship and Leon lost 4 ships. The beaten fleets were sunk.')
  expect(victory.province).toBe('grey_reach')
  const defeat = fought(false, 3, 0, 'retreated')
  expect(defeat.title).toBe('Naval defeat at Grey Reach')
  expect(defeat.body).toBe('We lost 3 ships and Leon lost 0 ships. The beaten fleets fled to port.')
})

test('nature shows and the marriage offer name the person, the trait and the matches', () => {
  const g = editDynasty(start(), player, (d) => ({
    ...d,
    // Nature shows comes on the 13th birthday.
    children: d.children.map((c) =>
      c.given === 'mindas' ? { ...c, trait: 'tyrant', born: start().day - 13 * 365 } : c,
    ),
  }))
  const mindas = g.countries[player]!.dynasty!.children[2]!
  const shows = eventPopupView(
    fireEvent(g, rules, player, 'nature_shows', null, mindas.id),
    rules,
    player,
    text,
    name,
  )!
  expect(shows.body).toContain('Prince Mindas')
  expect(shows.body).toContain('Tyrant')
  const spouse = g.countries[player]!.dynasty!.spouse!.id
  const single = leaveFamily(g, rules, player, spouse, 'died', false)
  const ruler = single.countries[player]!.dynasty!.ruler.id
  const offer = eventPopupView(
    fireEvent(single, rules, player, 'marriage_offer', null, ruler),
    rules,
    player,
    text,
    name,
  )!
  expect(offer.body).toContain('Queen Aldona II')
  expect(offer.options[0]!.lines[0]!.text).toMatch(/^Marry \S+, \d+$/)
})

test('a family pop-up whose person has gone still names them as they were', () => {
  const g = editDynasty(start(), player, (d) => ({
    ...d,
    children: d.children.map((c) =>
      c.given === 'mindas' ? { ...c, trait: 'tyrant', born: start().day - 13 * 365 } : c,
    ),
  }))
  const mindas = g.countries[player]!.dynasty!.children[2]!
  const fired = fireEvent(g, rules, player, 'nature_shows', null, mindas.id)
  const gone = leaveFamily(fired, rules, player, mindas.id, 'died', false)
  const shows = eventPopupView(gone, rules, player, text, name)!
  expect(shows.title).toBe("The heir's nature shows")
  expect(shows.body).toBe(
    text.t('event.nature_shows.text', { person: 'Prince Mindas', trait: 'Tyrant' }),
  )
  // The marriage offer names the ruler it was made for, after the crown has passed.
  const spouse = g.countries[player]!.dynasty!.spouse!.id
  const single = leaveFamily(g, rules, player, spouse, 'died', false)
  const ruler = single.countries[player]!.dynasty!.ruler.id
  const offered = fireEvent(single, rules, player, 'marriage_offer', null, ruler)
  const passed = crown(offered, rules, player, 'abdicated')
  const offer = eventPopupView(passed, rules, player, text, name)!
  expect(offer.title).toBe('A royal match')
  expect(offer.body).toContain('Queen Aldona II rules alone')
})

test('the rebels-beaten modifier is named for its province', () => {
  const g = endRevolt(start(), rules, home)
  expect(modifierNotes(g, rules, player, ['localStability'], [home], text, name)).toEqual([
    `Rebels beaten in ${name(home)} +5 · 12 months left`,
  ])
})

test("the war's modifiers are named in the stability tooltip", () => {
  const g = withModifier(
    withModifier(start(), player, {
      from: 'military',
      source: 'warNoClaim',
      kind: 'stabilityTarget',
      amount: fixed(-20),
      province: null,
      until: Number.MAX_SAFE_INTEGER,
    }),
    player,
    {
      from: 'military',
      source: 'humiliated',
      kind: 'stabilityTarget',
      amount: fixed(-20),
      province: null,
      until: start().day + monthsToDays(rules, 48),
    },
  )
  expect(modifierNotes(g, rules, player, ['stabilityTarget'], [null], text, name)).toEqual([
    'War without a claim -20 · until the peace',
    'Humiliated in a peace -20 · 48 months left',
  ])
})

test('war fatigue is named in the stability and tax tooltips, with the months it takes to fade', () => {
  const s = start()
  const here = s.countries[player]!
  const tired = withFatigueModifiers(
    { ...here, support: { ...here.support, fatigue: fixed(40) } },
    rules,
    s.day,
  )
  const g = { ...s, countries: { ...s.countries, [player]: tired } }
  expect(modifierNotes(g, rules, player, ['stabilityTarget'], [null], text, name)).toEqual([
    'War fatigue -8 · 8 months left',
  ])
  expect(modifierNotes(g, rules, player, ['tax'], [null], text, name)).toEqual([
    'War fatigue -8% · 8 months left',
  ])
})

test("a peace taking a country's last province says so", () => {
  expect(
    refusalText(text, { reason: 'ui.war.refusal.lastProvince', params: { province: 'villeas' } }),
  ).toBe(`${text.t('province.villeas.name')} is their last province`)
})

test("the pirate invasion's odds count the province's protections", () => {
  const shore = rules.provinces.find(
    (p) => rules.start.owners[p.key] === player && p.features.includes('shore'),
  )!.key
  const g = fireEvent(start(), rules, player, 'pirate_invasion', shore)
  const event = rules.events.events.find((e) => e.id === 'pirate_invasion')!
  const repel = event.options[0]!.effects[0]!
  if (repel.kind !== 'repel') throw new Error('expected a repel')
  const targets = { ...NO_TARGETS, province: shore }
  const raid = effectLines(g, rules, player, targets, repel.raided.effects, text, name).map(
    (l) => l.text,
  )
  const defend = (game: GameState) =>
    eventPopupView(game, rules, player, text, name)!.options.find((o) => o.id === 'defend')!
  // Unprotected: the raid is certain, so it reads as plain lines.
  expect(texts(defend(g))).toEqual(raid)
  // A fortress: 3 in 10 to repel them.
  const fortress = rules.buildings.find((b) => b.effects.fortress)!.id
  const walled: GameState = {
    ...g,
    provinces: {
      ...g.provinces,
      [shore]: { ...g.provinces[shore]!, buildings: [...g.provinces[shore]!.buildings, fortress] },
    },
  }
  const lines = defend(walled).lines
  expect(lines.map((l) => l.text)).toEqual([
    '3 in 10: Nothing happens',
    `7 in 10: ${raid.join(', ')}`,
  ])
  expect(lines[0]!.article).toBe('pirates')
  expect(lines[0]!.note).toContain('30%')
})

test('a repelled invasion shows its outcome text', () => {
  const shore = rules.provinces.find(
    (p) => rules.start.owners[p.key] === player && p.features.includes('shore'),
  )!.key
  const g = withPending(start(), [
    {
      kind: 'result',
      instance: 'pirate_invasion-0-0:result',
      event: 'pirate_invasion',
      option: 'defend',
      outcome: 'repulsed',
      day: 0,
      targets: { ...NO_TARGETS, province: shore },
    },
  ])
  expect(eventPopupView(g, rules, player, text, name)!.body).toBe('We repulsed the pirates!')
})

test("Estrangement's lines name its targets, its odds and what success brings", () => {
  const event = rules.events.events.find((e) => e.id === 'mercia_estrangement')!
  const send = event.options.find((o) => o.id === 'send')!.effects
  const strike = send[0]!
  if (strike.kind !== 'estrangement') throw new Error('expected an estrangement')
  const success = effectLines(
    start(),
    rules,
    player,
    NO_TARGETS,
    strike.success.effects,
    text,
    name,
  )
  const lines = effectLines(start(), rules, player, NO_TARGETS, send, text, name)
  expect(lines.map((l) => l.text)).toEqual([
    "Pirates dressed as one of Aidmir, Leon, Muberk, Seirone strike another's cargo: 60% to succeed, 10% against a convoy",
    `If they succeed: ${success.map((l) => l.text).join(', ')}`,
  ])
  expect(lines.map((l) => l.article)).toEqual(['merchant-council', 'merchant-council'])
  expect(lines[0]!.note).toContain('-25')
  expect(lines[0]!.note).toContain('-20')
  expect(lines[0]!.note).toContain('30')
})

test('the Raiders and Estrangement tell the player what was done to them', () => {
  const popup = (n: Parameters<typeof notify>[1]) => noticeView(notify(start(), n))
  const at = name(home)
  const took = popup({
    notice: 'raided',
    country: player,
    by: 'mercia',
    province: home,
    took: true,
  })
  expect(took.title).toBe(`Pirates raided ${at}`)
  expect(took.body).toBe(
    `Pirates came ashore at ${at} and carried off its tax. No one knows who sent them.`,
  )
  const beaten = popup({
    notice: 'raided',
    country: player,
    by: 'mercia',
    province: home,
    took: false,
  })
  expect(beaten.title).toBe(`Pirates beaten off at ${at}`)
  expect(beaten.body).toBe(
    `Pirates struck at ${at} and were driven off. Those taken confessed that Mercia sent them.`,
  )
  const estranged = popup({ notice: 'estranged', country: player, by: 'leon' })
  expect(estranged.title).toBe('Leon attacked our cargo')
  expect(estranged.body).toBe(
    "Ships flying Leon's colors attacked our cargo ships at sea. Our relations with Leon have suffered.",
  )
  const framed = popup({ notice: 'framed', country: player, victim: 'leon' })
  expect(framed.title).toBe('Leon blames us')
  expect(framed.body).toBe(
    "Pirates dressed as our sailors attacked Leon's cargo ships, and Leon blames us for it.",
  )
  const victim = popup({ notice: 'estrangementExposed', country: player, by: 'mercia', as: 'leon' })
  expect(victim.title).toBe("Mercia's pirates unmasked")
  expect(victim.body).toBe(
    "Pirates dressed as Leon's sailors attacked our cargo ships and were caught. They confessed that Mercia sent them.",
  )
  const disguise = popup({
    notice: 'estrangementExposed',
    country: player,
    by: 'mercia',
    as: player,
  })
  expect(disguise.body).toBe(
    "Pirates dressed as our sailors attacked a neighbor's cargo ships and were caught. They confessed that Mercia sent them.",
  )
})

test("the pirates' notices read as the spec writes them", () => {
  const zone = rules.seas[0]!.key
  const popup = (n: Parameters<typeof notify>[1]) =>
    eventPopupView(notify(start(), n), rules, player, text, name)!
  const sank = popup({ notice: 'piratesSank', country: player, zone, ships: 2 })
  expect(sank.body).toContain(`Pirates sank 2 cargo ships near ${name(zone)}`)
  const appeared = popup({ notice: 'piratesAppeared', country: player, zone, ships: 3 })
  expect(appeared.body).toContain(`Pirates have appeared near ${name(zone)}`)
  // A naval battle with pirates names them as the enemy.
  const battle = popup({
    notice: 'navalBattle',
    country: player,
    zone,
    won: true,
    enemy: 'pirates',
    sunk: 0,
    enemySunk: 2,
    loserFate: 'sunk',
  })
  expect(battle.body).toContain('the pirates lost 2 ships')
})

test('a landing notice reads where the army landed', () => {
  const s = start()
  const province = rules.provinces[0]!.key
  const view = eventPopupView(
    notify(s, { notice: 'landed', country: player, army: 'army-1', number: 2, province }),
    rules,
    player,
    text,
    name,
  )!
  expect(view.title).toBe('Army 2 landed')
  expect(view.body).toContain(`Army 2 landed at ${name(province)}.`)
})

test('a notice reads where a stranded army went home from, and to', () => {
  const [from, province] = [rules.provinces[0]!.key, rules.provinces[1]!.key]
  const view = eventPopupView(
    notify(start(), {
      notice: 'broughtHome',
      country: player,
      army: 'army-1',
      number: 2,
      from,
      province,
    }),
    rules,
    player,
    text,
    name,
  )!
  expect(view.title).toBe('Army 2 went home')
  expect(view.body).toContain(
    `Army 2 had no way home from ${name(from)} by land or sea, so it went straight to ${name(province)}.`,
  )
})

test('the landing notices read what sank and who was lost', () => {
  const zone = rules.seas[0]!.key
  const popup = (n: Parameters<typeof notify>[1]) =>
    eventPopupView(notify(start(), n), rules, player, text, name)!
  const sunk = popup({
    notice: 'transportsSunk',
    country: player,
    zone,
    ships: 2,
    soldiers: fixed(2000),
  })
  expect(sunk.title).toBe(`Transports lost near ${name(zone)}`)
  expect(sunk.body).toBe(`2 transports sunk near ${name(zone)}: 2,000 soldiers lost.`)
  const lost = popup({ notice: 'lostAtSea', country: player, number: 3, zone })
  expect(lost.title).toBe('Army 3 lost at sea')
  expect(lost.body).toBe(`Army 3 was lost at sea near ${name(zone)}.`)
})

test('a finished project reads its effects and what comes next', () => {
  const finished = (next: string | null) =>
    noticeView(
      notify(start(), {
        notice: 'researchFinished',
        country: player,
        project: 'crop_rotation_2',
        next,
      }),
    )
  expect(finished('crop_rotation_3').title).toBe('Crop Rotation II finished')
  expect(finished('crop_rotation_3').body).toBe('Farm efficiency +10%. Next: Crop Rotation III.')
  expect(finished(null).body).toBe('Farm efficiency +10%. Production has no project now.')
})

test('the boost switching off says why', () => {
  const v = noticeView(notify(start(), { notice: 'researchBoostOff', country: player }))
  expect(v.title).toBe('Research boost stopped')
  expect(v.body).toBe("The treasury can't pay for today's boost, so it has switched off.")
})

test('each of the faction tools has its line, with what it means', () => {
  const g = newGame(rules, 1, 'muberk')
  const lines = (effects: Effect[]) =>
    effectLines(g, rules, 'muberk', NO_TARGETS, effects, text, name)
  const one = (effect: Effect) => lines([effect]).map((l) => l.text)
  expect(one({ kind: 'meter', meter: 'balanceOfPower', amount: fixed(10) })).toEqual([
    'Balance of Power +10',
  ])
  expect(
    one({
      kind: 'meter',
      meter: 'balanceOfPower',
      amount: fixed(5),
      lean: { perMonth: fixed(0.5), months: 24 },
    }),
  ).toEqual(['Balance of Power +5, then +0.5 a month for 24 months'])
  expect(one({ kind: 'relation', with: 'leon', amount: fixed(-15) })).toEqual([
    'Relations with Leon -15',
  ])
  expect(one({ kind: 'relation', with: 'kush', amount: fixed(10) })).toEqual([
    'Relations with The Kush kingdoms +10',
  ])
  expect(one({ kind: 'claim', on: 'aidmir' })).toEqual(['A claim on Aidmir'])
  expect(one({ kind: 'declareWar', on: 'leon' })).toEqual(['Declares war on Leon'])
  expect(one({ kind: 'forcedPeace' })).toEqual(['Ends the war'])
  expect(one({ kind: 'embargo', on: 'aidmir' })).toEqual(['Embargo on Aidmir'])
  expect(one({ kind: 'gold', amount: fixed(-300) })).toEqual(['Gold -300'])
  expect(one({ kind: 'bonus', stat: 'army.attack', amount: percent(10) })).toEqual([
    'Army attack +10% for good',
  ])
  expect(one({ kind: 'routeRelationship', partner: 'leon', amount: fixed(10) })).toEqual([
    'Trade relationship with Leon +10',
  ])
  expect(one({ kind: 'routeRelationship', partner: null, amount: fixed(-5) })).toEqual([
    'Trade relationship of every route -5',
  ])
  // Each says what it means and where to read more.
  const all = lines([
    { kind: 'meter', meter: 'balanceOfPower', amount: fixed(10) },
    { kind: 'relation', with: 'leon', amount: fixed(-15) },
    { kind: 'claim', on: 'aidmir' },
    { kind: 'declareWar', on: 'leon' },
    { kind: 'forcedPeace' },
    { kind: 'embargo', on: 'aidmir' },
    { kind: 'bonus', stat: 'army.attack', amount: percent(10) },
    { kind: 'routeRelationship', partner: 'leon', amount: fixed(10) },
  ])
  for (const line of all) {
    expect(line.note, line.text).not.toBe('')
    expect(line.article, line.text).not.toBe('')
  }
})

test('a blocked option shows greyed with its reason', () => {
  const event = rules.events.events.find((e) => e.id === 'plague')!
  const blocked = {
    ...rules,
    events: {
      ...rules.events,
      events: rules.events.events.map((e) =>
        e.id === 'plague'
          ? {
              ...event,
              options: event.options.map((o, i) =>
                i === 0
                  ? {
                      ...o,
                      conditions: [{ kind: 'stabilityAtLeast' as const, points: fixed(101) }],
                      blocked: 'ui.event.blocked',
                    }
                  : o,
              ),
            }
          : e,
      ),
    },
  }
  const g = fireEvent(start(), blocked, player, 'plague', home)
  const v = eventPopupView(g, blocked, player, text, name)!
  expect(v.options[0]!.disabled).toBe('Not possible now')
  expect(v.options[1]!.disabled).toBeNull()
})

test('the slave and regional tools have their lines', () => {
  const legit = withFaction(rules, 'aidmir', 'aidmir', [
    {
      ...REGIONAL_METER,
      id: 'legitimacy',
      regional: { except: ['aidmir'], starts: {}, regained: fixed(30) },
    },
  ])
  const g = newGame(legit, 1, 'aidmir')
  const one = (effect: Effect, targets = NO_TARGETS) =>
    effectLines(g, legit, 'aidmir', targets, [effect], text, name).map((l) => l.text)
  expect(one({ kind: 'meter', meter: 'legitimacy', amount: fixed(-5), region: 'aravell' })).toEqual(
    ['Legitimacy in Aravell -5'],
  )
  // A province event's move falls on its province's region.
  expect(
    one(
      { kind: 'meter', meter: 'legitimacy', amount: fixed(5) },
      { ...NO_TARGETS, province: 'villeas' },
    ),
  ).toEqual(['Legitimacy in Aravell +5'])
  expect(one({ kind: 'slaves', share: percent(-10) })).toEqual(['Frees 10% of the slaves'])
  expect(one({ kind: 'slaves', share: percent(10) })).toEqual(['10% more slaves'])
  // Its tooltip links the Slaves article.
  const [freed] = effectLines(
    g,
    legit,
    'aidmir',
    NO_TARGETS,
    [{ kind: 'slaves', share: percent(-10) }],
    text,
    name,
  )
  expect(freed!.article).toBe('slaves')
  expect(one({ kind: 'claim', on: 'kush' })).toEqual([
    'The Kush kingdoms: a claim on each that borders us',
  ])
})

test('a task effect names the task and its months; a flag says nothing', () => {
  const task = {
    id: 'pirate_problems',
    months: 12,
    condition: { kind: 'wait' as const },
    success: [],
    failure: [],
  }
  const withTask: GameRules = { ...rules, events: { ...rules.events, tasks: [task] } }
  const named = {
    ...text,
    t: (key: string, vars?: Record<string, string | number>) =>
      key === 'task.pirate_problems.name' ? 'Pirate problems' : text.t(key, vars),
  }
  const g = newGame(withTask, 1, player)
  const lines = effectLines(
    g,
    withTask,
    player,
    NO_TARGETS,
    [
      { kind: 'task', task: 'pirate_problems' },
      { kind: 'flag', id: 'pledge', set: true },
    ],
    named,
    name,
  )
  expect(lines.map((l) => l.text)).toEqual(['Starts a task: Pirate problems (12 months)'])
  expect(lines[0]!.article).toBe('events')
  // Its notices name it.
  const done = eventPopupView(
    notify(g, { notice: 'taskDone', country: player, task: 'pirate_problems' }),
    withTask,
    player,
    named,
    name,
  )!
  expect(done.title).toBe('Task done: Pirate problems')
  const failed = eventPopupView(
    notify(g, { notice: 'taskFailed', country: player, task: 'pirate_problems' }),
    withTask,
    player,
    named,
    name,
  )!
  expect(failed.title).toBe('Task failed: Pirate problems')
})

test("the Council's lines: relations and a treaty among the federation", () => {
  const lines = effectLines(
    start(),
    rules,
    player,
    NO_TARGETS,
    [
      { kind: 'relation', among: 'federation', amount: fixed(10) },
      { kind: 'treaty', treaty: 'customsUnion', among: 'federation' },
    ],
    text,
    name,
  )
  expect(lines.map((l) => l.text)).toEqual([
    'Relations among the federation +10',
    'Customs union among the federation',
  ])
  expect(lines[1]!.article).toBe('federation')
})

test('a goods effect reads as its amount; too few goods refuse the option', () => {
  const lines = effectLines(
    start(),
    rules,
    player,
    NO_TARGETS,
    [{ kind: 'goods', amount: -fixed(20) }],
    text,
    name,
  )
  expect(lines.map((l) => l.text)).toEqual(['Goods -20'])
  expect(lines[0]!.article).toBe('minerals-and-goods')
  expect(text.t('ui.event.needGoods')).toBe('Not enough goods')
})

test("Reclaim Aravell's lines: a region's modifier, core times, cores, drift and leaving", () => {
  const lines = effectLines(
    start(),
    rules,
    player,
    NO_TARGETS,
    [
      {
        kind: 'regionModifier',
        country: 'aidmir',
        region: 'aravell',
        modifier: 'localStability',
        amount: -fixed(15),
        months: 60,
      },
      { kind: 'coreTime', region: 'aravell', years: 5 },
      { kind: 'cores', region: 'aravell' },
      { kind: 'notice', id: 'reclaimedAravell' },
      { kind: 'meterDrift', meter: 'federationDominance', percent: percent(50) },
      { kind: 'leaveFederation' },
    ],
    text,
    name,
  )
  expect(lines.map((l) => l.text)).toEqual([
    "Aidmir's provinces in Aravell: Local stability -15 for 60 months",
    'Our conquests in Aravell can start integrating in 5 years',
    'Our provinces in Aravell become cores at once',
    'Federation Dominance drifts at 50% from now on',
    'Leaves the federation',
  ])
})

test('the region wait reads as when integration can start, at once for 0', () => {
  const line = (years: number) =>
    effectLines(
      start(),
      rules,
      player,
      NO_TARGETS,
      [{ kind: 'coreTime', region: 'aravell', years }],
      text,
      name,
    )[0]!.text
  expect(line(3)).toBe('Our conquests in Aravell can start integrating in 3 years')
  expect(line(0)).toBe('Our conquests in Aravell can start integrating at once')
})

test("an event's own notice shows its text", () => {
  const g = notify(start(), { notice: 'message', country: player, id: 'reclaimedAravell' })
  const popup = eventPopupView(g, rules, player, text, name)!
  expect(popup.title).toBe('Seirone has reclaimed its homeland')
})

test("the Kush lines: a claim on every kingdom, the coalition and the Empire's style", () => {
  const lines = effectLines(
    start(),
    rules,
    player,
    NO_TARGETS,
    [
      { kind: 'claim', on: 'kush', every: true },
      { kind: 'coalition' },
      { kind: 'style', name: 'kush_empire', titles: 'kushEmpire' },
    ],
    text,
    name,
  )
  expect(lines.map((l) => l.text)).toEqual([
    'The Kush kingdoms: a claim on each of them',
    'The Kush kingdoms unite against us',
    'We become the Kush Empire',
  ])
})

test('the coalition notice names the faction', () => {
  const g = notify(start(), { notice: 'coalition', country: player, faction: 'kush' })
  const popup = eventPopupView(g, rules, player, text, name)!
  expect(popup.title).toBe('The Kush kingdoms unite against you')
})

test('an option that starts a task says what it asks and what it pays or costs', () => {
  const g = newGame(rules, 1, 'seirone')
  const help = (event: string) =>
    rules.events.events.find((e) => e.id === event)!.options.find((o) => o.id === 'help')!.effects
  const lines = (event: string) =>
    effectLines(g, rules, 'seirone', NO_TARGETS, help(event), text, (k) => k).map((l) => l.text)
  // Helping counts at once, before the task.
  expect(lines('federation_pirate_problems')).toEqual([
    'Federation Dominance +5',
    "Starts a task: Patrol Sarga's shores (12 months)",
    'To do: naval dominance 75% in a sea zone off Sarga',
    'If met: Federation Dominance +5, Relations with Sarga +15',
    'If failed: Federation Dominance -5, Relations with Sarga -15',
  ])
  // An army in another's land; a task of waiting asks nothing and costs nothing if failed.
  expect(lines('federation_serf_rebellion')[2]).toBe(
    "To do: an army in Order of the White Mountain's land",
  )
  const winter = lines('federation_harsh_winter')
  const start = winter.findIndex((l) => l.startsWith('Starts a task'))
  expect(winter[start + 1]).toMatch(/^If met: /)
  expect(winter.slice(start + 1).some((l) => l.startsWith('If failed'))).toBe(false)
})

test("the year's emigrants are told", () => {
  const view = eventPopupView(
    notify(start(), { notice: 'emigrated', country: player, people: 12_340 }),
    rules,
    player,
    text,
    name,
  )!
  expect(view.title).toBe('Settlers leave for the colonies')
  expect(view.body).toBe('12,340 people left the mainland for the colonies this year.')
})

test('colonization notices name the province and the natives’ answer', () => {
  const g = start()
  const told = (response: 'welcome' | 'trade' | 'resist') =>
    noticeView(notify(g, { notice: 'explored', country: player, province: 'ombrasi', response }))
  expect(told('welcome').title).toBe('Ombrasi explored')
  expect(told('welcome').body).toBe(
    'The natives of Ombrasi welcome us. Settlers will take half the time there.',
  )
  expect(told('trade').body).toBe('The natives of Ombrasi trade with us: we gained 25 gold.')
  expect(told('resist').body).toBe(
    'The natives of Ombrasi resist. Beat their warriors before we can settle there.',
  )
  expect(told('resist').province).toBe('ombrasi')
  const settled = noticeView(notify(g, { notice: 'settled', country: player, province: 'ombrasi' }))
  expect(settled.title).toBe('Ombrasi settled')
  expect(settled.body).toBe('Ombrasi is our newest colony.')
  const lost = noticeView(notify(g, { notice: 'siteLost', country: player, province: 'ombrasi' }))
  expect(lost.title).toBe('Ombrasi lost')
  expect(lost.body).toBe(
    'Our colony at Ombrasi is lost: the land was taken, or none of our colonies borders it now.',
  )
})

test('an equipment effect shows its amount, and a shortfall says so', () => {
  const lines = effectLines(
    start(),
    rules,
    player,
    NO_TARGETS,
    [{ kind: 'equipment', amount: -fixed(10) }],
    text,
    name,
  )
  expect(lines.map((l) => l.text)).toEqual(['Equipment -10'])
  expect(lines[0]!.article).toBe('minerals-and-goods')
  expect(text.t('ui.event.needEquipment')).toBe('Not enough equipment')
})

test("each option of Leon's events shows its effects in its tooltip", () => {
  const g = newGame(rules, 1, 'leon')
  const events = rules.events.events.filter((e) => e.who?.includes('leon'))
  expect(events).toHaveLength(8)
  const quiet = new Set(['leon_expedition.stay', 'leon_colonial_fair.decline'])
  for (const e of events) {
    const targets = { ...NO_TARGETS, province: e.scope === 'province' ? 'costa_serena' : null }
    for (const o of e.options) {
      const lines = effectLines(g, rules, 'leon', targets, o.effects, text, name)
      if (quiet.has(`${e.id}.${o.id}`)) expect(lines).toEqual([])
      else expect(lines.length, `${e.id}.${o.id}`).toBeGreaterThan(0)
    }
  }
})

test("a task's gamble tells its outcome in the task's notice", () => {
  const g = notify(newGame(rules, 1, 'leon'), {
    notice: 'taskDone',
    country: 'leon',
    task: 'expedition',
    outcome: 'worst',
  })
  const view = eventPopupView(g, rules, 'leon', text, name)!
  expect(view.title).toBe(text.t('ui.notice.task.done.title', { task: 'The expedition returns' }))
  expect(view.body).toBe(
    'The expedition is lost with every hand. The colonies blame the crown that sent it.',
  )
})

const asking = (g: GameState, ask: Extract<PendingEvent, { kind: 'ask' }>['ask']) =>
  withPending(g, [{ kind: 'ask', instance: 'ask-1', day: g.day, ask }])
const lineTexts = (v: { options: readonly EventOptionView[] }) => v.options.map(texts)

test("a call to arms asks the player to join its ally, or stay out at the alliance's cost", () => {
  const g = asking(withWar(start(), ['aidmir'], ['mercia']), {
    kind: 'callToArms',
    war: 'war-1',
    caller: 'aidmir',
  })
  const v = eventPopupView(g, rules, player, text, name)!
  expect(v.kind).toBe('ask')
  expect(v.title).toBe('A call to arms from Aidmir')
  expect(v.body).toBe('Aidmir calls on us, its ally, to join its war: Aidmir against Mercia.')
  expect(v.options.map((o) => [o.id, o.label, o.disabled])).toEqual([
    ['accept', 'Join the war', null],
    ['refuse', 'Stay out', null],
  ])
  expect(lineTexts(v)).toEqual([[], ['Our alliance with Aidmir ends: relationship -30']])
  // Joining would set us against a country we fight beside elsewhere: greyed, and staying out is free.
  const bound = withWar(g, [player, 'mercia'], ['eccitia'])
  const greyed = eventPopupView(bound, rules, player, text, name)!
  expect(greyed.options[0]!.disabled).toBe('Fighting beside them in another war')
  expect(lineTexts(greyed)[1]).toEqual([])
})

test('a peace offer lists what it gives, and a separate peace asks to let the leaver go', () => {
  const g = withWar(start(), [player, 'leon'], ['mercia', 'aidmir'])
  const v = eventPopupView(
    asking(g, {
      kind: 'peace',
      war: 'war-1',
      from: 'mercia',
      provinces: [home],
      terms: ['reparations'],
    }),
    rules,
    player,
    text,
    name,
  )!
  expect(v.title).toBe('Mercia offers peace')
  expect(v.options.map((o) => o.label)).toEqual(['Accept peace', 'Refuse'])
  expect(lineTexts(v)).toEqual([
    [`They take ${name(home)}`, 'War reparations'],
    ['They wait 6 months before offering again'],
  ])
  const white = eventPopupView(
    asking(g, { kind: 'peace', war: 'war-1', from: 'mercia', provinces: [], terms: [] }),
    rules,
    player,
    text,
    name,
  )!
  expect(lineTexts(white)[0]).toEqual(['Peace with no terms'])
  const leave = eventPopupView(
    asking(g, { kind: 'separatePeace', war: 'war-1', from: 'aidmir' }),
    rules,
    player,
    text,
    name,
  )!
  expect(leave.title).toBe('Aidmir asks for a separate peace')
  expect(leave.body).toBe(
    'Aidmir asks to leave the war on its own, leaving Mercia to fight on. A truce of 5 years would follow.',
  )
  expect(leave.options.map((o) => o.label)).toEqual(['Let them go', 'Hold them to the war'])
})

test('a treaty proposal shows who proposes what, with Sign and Decline', () => {
  let g = withTreaty(start(), treaty('embassy', 'leon', player, 0))
  g = withPower(g, 'leon', 100)
  const v = eventPopupView(
    asking(g, { kind: 'treaty', from: 'leon', treaty: 'nonAggression' }),
    rules,
    player,
    text,
    name,
  )!
  expect(v.kind).toBe('ask')
  expect(v.title).toBe('Leon proposes: Non-aggression pact')
  expect(v.body).toBe('Leon offers to sign a treaty with us: Non-aggression pact.')
  expect(v.options.map((o) => [o.id, o.label, o.disabled])).toEqual([
    ['accept', 'Sign', null],
    ['refuse', 'Decline', null],
  ])
  expect(lineTexts(v)).toEqual([[], ['Declining costs nothing.']])
})

test('the going-home notice counts the levy regiments sent home', () => {
  const popup = (regiments: number) =>
    eventPopupView(
      notify(start(), { notice: 'wentHome', country: player, regiments }),
      rules,
      player,
      text,
      name,
    )!
  expect(popup(12).title).toBe('Our levies go home')
  expect(popup(12).body).toBe('12 levy regiments went home: we have no war left to fight.')
  expect(popup(1).body).toBe('1 levy regiment went home: we have no war left to fight.')
})

test("a diplomacy refusal's date reads as a game date", () => {
  const day = 54_000
  const date = formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, day))
  expect(
    refusalText(
      text,
      { reason: 'ui.diplomacy.insultedUs', params: { date: String(day) } },
      rules.calendar,
    ),
  ).toBe(`They insulted us: we can't make up until ${date}`)
})
