import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import {
  eatenBy,
  fireEvent,
  monthOfTax,
  mostRestless,
  newGame,
  toNumber,
  type GameState,
  type PendingEvent,
} from '../sim'
import { setStock } from '../sim/test-rules'
import { eventPopupView } from './event-view'

const { rules, text, defaultCountry: player } = await loadBaseContent()
const name = (key: string) => text.t(`province.${key}.name`)
const home = rules.provinces.find((p) => p.owner === player)!.key
const start = () => newGame(rules, 1, player)
/** A whole amount as an effect line shows it: "-52", "+3". */
const signed = (fixed: number) => text.number(toNumber(fixed), { decimals: 0, signed: true })
const tax = (g: GameState) => monthOfTax(rules, g.countries[player]!)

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
  expect(quarantine.lines).toEqual([`Gold ${signed(-tax(g))}`, `${name(home)}: population -2%`])

  const famine = fireEvent(start(), rules, player, 'famine', home)
  const granaries = eventPopupView(famine, rules, player, text, name)!.options[0]!
  const food = eatenBy(famine.provinces[home]!.population, rules) * 90
  expect(granaries.lines).toEqual([`Food ${signed(-food)}`])
  const fend = eventPopupView(famine, rules, player, text, name)!.options[1]!
  expect(fend.lines).toEqual([`${name(home)}: population -3%`, 'Stability -5 on the 1st'])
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
  expect(crush.lines).toEqual([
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
  expect(lower.lines).toEqual(['Tax -20% for 12 months', 'Stability target +10 for 12 months'])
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
      targets: { province: restless, building: null, advisorType: null },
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
      targets: { province: null, building: null, advisorType: null },
    },
  ])
  expect(eventPopupView(g, rules, player, text, name)!.body).toBe('The unrest came to nothing.')
})
