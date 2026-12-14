import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { formatGameDate } from '../data/localization'
import {
  applyCommand,
  crown,
  daysInYear,
  fromDayNumber,
  monthOfTax,
  newGame,
  type GameState,
  type Person,
} from '../sim'
import { editDynasty, setStock } from '../sim/test-rules'
import { chronicleView, familyView, personName, romanNumeral, traitBreakdown } from './family-view'

const { rules, text } = await loadBaseContent()
const YEAR = daysInYear(rules.calendar)
const start = () => newGame(rules, 1, 'seirone')
const view = (g: GameState) => familyView(g, rules, 'seirone', text)!
const signed = (n: number) => text.number(n, { decimals: 0, signed: true })
const withTraits = (g: GameState, traits: Record<string, string>) =>
  editDynasty(g, 'seirone', (d) => ({
    ...d,
    children: d.children.map((c) => ({ ...c, trait: traits[c.given] ?? c.trait })),
  }))

test('the family shows the ruler, spouse, heir and children with titles, ages and traits', () => {
  const g = withTraits(start(), { vilius: 'conqueror', rasa: 'engineer' })
  const v = view(g)
  expect(v.house).toBe('House Varena')
  expect(v.ruler.name).toBe('Queen Aldona II')
  expect(v.ruler.text).toBe('Queen Aldona II · 44 · Wise and Benevolent')
  expect(v.ruler.regency).toBeNull()
  expect(v.spouse?.text).toBe('Spouse: Prince Tadas · 46')
  expect(v.heir?.name).toBe('Prince Vilius')
  expect(v.heir?.text).toBe('Prince Vilius · 19 · Conqueror')
  expect(v.heir?.why).toBe('(eldest son)')
  expect(v.children.map((c) => c.name)).toEqual(['Princess Rasa', 'Prince Mindas'])
  expect(v.children[0]!.text).toBe('Princess Rasa · 15 · Engineer')
  // Under 13, the trait is still hidden.
  expect(v.children[1]!.trait).toBe('?')
  expect(v.children[1]!.traitTooltip).toBeNull()
  expect(v.ruler.traitTooltip?.title).toBe('Wise and Benevolent')
})

test('titles follow the government, the role and the sex', () => {
  const name = (country: string, who: Parameters<typeof personName>[4]) =>
    personName(start(), text, rules, country, who)
  const person = { given: 'kalev', sex: 'male' as const, regnal: 0, role: 'child' as const }
  expect(name('dagoria', { ...person, role: 'ruler', regnal: 1 })).toBe('Chieftain Kalev')
  expect(name('dagoria', { ...person, given: 'ilona', sex: 'female', role: 'spouse' })).toBe(
    'Ilona',
  )
  expect(name('mercia', { ...person, given: 'edmund', role: 'spouse' })).toBe('Lord Edmund')
  expect(name('mercia', { ...person, given: 'maud', sex: 'female' })).toBe('Lady Maud')
  expect(name('aidmir', { ...person, role: 'ruler', regnal: 3 })).toBe('Emperor Kalev III')
  expect(name('white_mountain', { ...person, given: 'ottokar', role: 'ruler', regnal: 1 })).toBe(
    'Grand Master Ottokar',
  )
  expect([1, 2, 4, 9, 14, 40, 1987].map(romanNumeral)).toEqual([
    'I',
    'II',
    'IV',
    'IX',
    'XIV',
    'XL',
    'MCMLXXXVII',
  ])
})

test('a ruler numbered 1 shows no numeral', () => {
  const g = newGame(rules, 1, 'tavrakand')
  expect(familyView(g, rules, 'tavrakand', text)!.ruler.name).toBe('King Harshadev')
})

test('each child has Name heir with its cost, Monastery and Accident; the ruler Abdicate and Illness', () => {
  const g = start()
  const v = view(g)
  const labels = (actions: readonly { label: string }[]) => actions.map((a) => a.label)
  expect(labels(v.ruler.actions)).toEqual(['Abdicate', 'Illness'])
  expect(labels(v.heir!.actions)).toEqual(['Name heir', 'Monastery', 'Accident'])
  // Seirone has the succession law, so a daughter may be named over her brothers.
  expect(labels(v.children[0]!.actions)).toEqual(['Name heir -15', 'Monastery', 'Accident'])
  expect(labels(v.children[1]!.actions)).toEqual(['Name heir -10', 'Monastery', 'Accident'])
  const rasa = v.children[0]!
  const mindas = g.countries.seirone!.dynasty!.children[2]!
  expect(rasa.actions.map((a) => a.testId)).toEqual([
    `name-heir-${rasa.id}`,
    `plot-monastery-${rasa.id}`,
    `plot-accident-${rasa.id}`,
  ])
  expect(v.children[1]!.actions[2]!.command).toEqual({
    type: 'plot',
    plot: 'accident',
    person: mindas.id,
  })
  const tax = monthOfTax(g, rules, 'seirone')
  expect(v.children[1]!.actions[2]!.tooltip).toBe(
    [
      `Gold ${signed(-tax / 1e6)}`,
      '2 in 3: Prince Mindas dies',
      `1 in 3: Stability -20 on the 1st, Gold ${signed((-3 * tax) / 1e6)}`,
    ].join('\n'),
  )
  expect(rasa.actions[0]!.tooltip).toBe('Stability -15 on the 1st')
  expect(v.heir!.actions[0]!.disabled).toBeNull()
  expect(v.ruler.actions[0]!.command).toEqual({
    type: 'plot',
    plot: 'abdication',
    person: g.countries.seirone!.dynasty!.ruler.id,
  })
})

test("a button that can't be used is greyed with the reason", () => {
  const poor = view(setStock(start(), 'seirone', 'gold', 0))
  expect(poor.children[0]!.actions[1]!.disabled).toBe('Not enough gold')
  expect(poor.children[0]!.actions[1]!.tooltip.split('\n').at(-1)).toBe('Not enough gold')
  // Naming an heir costs no gold.
  expect(poor.children[0]!.actions[0]!.disabled).toBeNull()
  const g = start()
  const rasa = g.countries.seirone!.dynasty!.children[1]!.id
  const named = applyCommand(g, rules, 'seirone', { type: 'nameHeir', person: rasa })
  if (!named.ok) throw new Error(named.refusal.reason)
  const v = view(named.state)
  expect(v.heir!.name).toBe('Princess Rasa')
  expect(v.heir!.why).toBe('(chosen)')
  const mindas = v.children.find((c) => c.name === 'Prince Mindas')!
  expect(mindas.actions[0]!.disabled).toBe('Princess Rasa is already the chosen heir')
})

test('a regency shows its years left', () => {
  const g = start()
  const boy: Person = {
    id: 'seirone-90',
    given: 'mindas',
    sex: 'male',
    born: g.day - 10 * YEAR - 30,
    trait: 'pious',
  }
  const young = editDynasty(g, 'seirone', (d) => ({ ...d, ruler: { ...boy, regnal: 1 } }))
  const v = view(young)
  expect(v.ruler.regency).toBe('Regency until 16: 6 years left')
  // The trait shows from 13 on, but a regent rules: no tooltip effects change, only the text.
  expect(v.ruler.trait).toBe('?')
})

test("the trait tooltip shows Engineer's research as a row in force", () => {
  const b = traitBreakdown(rules, 'engineer', text)
  expect(b.title).toBe('Engineer')
  expect(b.rows).toEqual([
    { label: 'Production', value: '+10%' },
    { label: 'Research', value: '+15%' },
  ])
  expect(b.mutedNotes).toBeUndefined()
  expect(b.article).toBe('rulers-and-traits')
  const tyrant = traitBreakdown(rules, 'tyrant', text)
  expect(tyrant.rows).toEqual([
    { label: 'Stability', value: '-10' },
    { label: 'Corruption', value: '+10' },
    { label: 'Diplomatic power', value: '-20%' },
    { label: 'Attack', value: '-10%' },
    { label: 'Defense', value: '-10%' },
  ])
})

test('the trait tooltip shows diplomacy as an effect in force', () => {
  const b = traitBreakdown(rules, 'negotiator', text)
  expect(b.rows).toEqual([{ label: 'Diplomatic power', value: '+20%' }])
  expect(b.mutedNotes).toBeUndefined()
})

test('the chronicle lists coronations newest first', () => {
  const g = start()
  const first = crown(g, rules, 'tavrakand', 'died')
  const later = { ...first, day: first.day + 40 }
  const both = crown(later, rules, 'dagoria', 'died')
  const date = (day: number) =>
    formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, day))
  expect(chronicleView(both, rules, text)).toEqual([
    `${date(later.day)} · Chieftain Jarmo of Dagoria is crowned`,
    `${date(g.day)} · King Aditya of Tavrakand is crowned`,
  ])
  expect(chronicleView(g, rules, text)).toEqual([])
})

test("the trait tooltip shows the Mercantilist's trade income as an effect in force", () => {
  const b = traitBreakdown(rules, 'mercantilist', text)
  expect(b.rows).toEqual([{ label: 'Trade income', value: '+15%' }])
  expect(b.mutedNotes).toBeUndefined()
})

test("a trait's attack and defense show as rows in force, not as later notes", () => {
  const b = traitBreakdown(rules, 'conqueror', text)
  expect(b.rows).toEqual([
    { label: 'Attack', value: '+10%' },
    { label: 'Defense', value: '+10%' },
  ])
  expect(b.mutedNotes).toBeUndefined()
})

test("the Kush Empire's ruler is Emperor of the Kush Lands", () => {
  const g = newGame(rules, 1, 'madhyavar')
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
  const ruler = { given: 'kalev', sex: 'male' as const, regnal: 1, role: 'ruler' as const }
  expect(personName(empire, text, rules, 'madhyavar', ruler)).toBe(
    'Emperor Kalev of the Kush Lands',
  )
  expect(
    personName(empire, text, rules, 'madhyavar', { ...ruler, given: 'ilona', sex: 'female' }),
  ).toBe('Empress Ilona of the Kush Lands')
  // Unstyled, a Kush kingdom's ruler is a King.
  expect(personName(g, text, rules, 'madhyavar', ruler)).toBe('King Kalev')
  // The family panel titles its ruler the same way.
  expect(familyView(empire, rules, 'madhyavar', text)!.ruler.name).toMatch(/ of the Kush Lands$/)
})
