import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { ledgerChange, newGame, toNumber, type GameState } from '../sim'
import { normal, runDays, testRules, withBuildings } from '../sim/test-rules'
import { topBarView, type StatView, type TooltipRow } from './economy-view'

const { text } = await loadBaseContent()

const fmt = (fixed: number, decimals: number) => text.number(toNumber(fixed), { decimals })
const fmtSigned = (fixed: number, decimals: number) =>
  text.number(toNumber(fixed), { decimals, signed: true })
/** The total a tooltip's title shows, to 1 decimal. */
const shown = (fixed: number) => Math.round(toNumber(fixed) * 10) / 10
/** A row's value back as a number: "+15.2" → 15.2, "−3.0" → -3. */
const sumRows = (rows: readonly TooltipRow[]) =>
  rows.reduce((sum, r) => sum + Number(r.value.replace(/,/g, '')), 0)

const stat = (g: GameState, id: StatView['id']) =>
  topBarView(g, testRules(), 'north', text).find((s) => s.id === id)!

test('before a month ends, the change is this month so far', () => {
  const g = runDays(normal(newGame(testRules(), 1)), 10)
  expect(stat(g, 'gold').breakdown!.title).toMatch(/this month so far$/)
})

test("after a month, the stat shows the stock and last month's change, and its rows add up", () => {
  const g = runDays(normal(newGame(testRules(), 1)), 31)
  const north = g.countries.north!
  const gold = stat(g, 'gold')
  const change = ledgerChange(north.lastMonth!, 'gold')
  expect(gold.text).toBe(`Gold ${fmt(north.stock.gold, 0)} ${fmtSigned(change, 1)}`)
  expect(gold.breakdown!.title).toBe(`Gold · ${fmtSigned(change, 1)} last month`)
  expect(gold.direction).toBe('up')
  expect(sumRows(gold.breakdown!.rows)).toBeCloseTo(shown(change), 10)
  expect(gold.breakdown!.rows.map((r) => r.label)).toEqual(['Tax (3 provinces)', 'Corruption'])
  expect(gold.breakdown!.notes).toEqual(['Tax comes from population.'])
  expect(gold.breakdown!.article).toBe('gold-and-tax')
})

test("food's tooltip adds up and notes the harvest and the store", () => {
  const g = runDays(normal(newGame(testRules(), 1)), 31)
  const food = stat(g, 'food')
  expect(sumRows(food.breakdown!.rows)).toBeCloseTo(
    shown(ledgerChange(g.countries.north!.lastMonth!, 'food')),
    10,
  )
  expect(food.breakdown!.rows[0]!.label).toBe('Farming (3 provinces)')
  expect(food.breakdown!.notes[0]).toBe('Harvest this year: Normal')
  expect(food.breakdown!.notes[1]).toMatch(/^Stored: [\d,]+ of [\d,]+$/)
  expect(food.breakdown!.notes.at(-1)).toBe('Running short will hurt stability (Phase 6).')
  expect(food.breakdown!.article).toBe('food')
})

test('a store that ran dry says how short it was', () => {
  const g0 = normal(newGame(testRules(), 1))
  const dry = { ...g0, countries: { ...g0.countries } }
  dry.countries.south = {
    ...dry.countries.south!,
    stock: { ...dry.countries.south!.stock, food: 0 },
  }
  const g = runDays(dry, 31)
  const food = topBarView(g, testRules(), 'south', text).find((s) => s.id === 'food')!
  expect(food.breakdown!.notes).toContain('Short 100% of what was eaten')
})

test('luxuries show the share of demand met', () => {
  const none = stat(runDays(normal(newGame(testRules(), 1)), 31), 'luxuries')
  expect(none.text).toBe('Luxuries 0%')
  expect(none.direction).toBe('none')
  const guild = withBuildings(normal(newGame(testRules(), 1)), 'a', [
    'royal_palace',
    'artisan_guild',
  ])
  const met = stat(runDays(guild, 31), 'luxuries')
  expect(met.text).toBe('Luxuries 100%')
  expect(met.breakdown!.article).toBe('luxuries')
})

test('minerals, goods and equipment link to their article', () => {
  const g = runDays(normal(newGame(testRules(), 1)), 31)
  for (const id of ['minerals', 'goods', 'equipment'] as const) {
    expect(stat(g, id).breakdown!.article).toBe('minerals-and-goods')
  }
})

test('rows that are 0 for the month are left out', () => {
  const g = runDays(normal(newGame(testRules(), 1)), 31)
  expect(stat(g, 'equipment').breakdown!.rows).toEqual([])
  expect(stat(g, 'equipment').direction).toBe('none')
})

test('manpower is a greyed placeholder', () => {
  const manpower = stat(newGame(testRules(), 1), 'manpower')
  expect(manpower).toMatchObject({ greyed: true, breakdown: null, text: 'Manpower 0' })
})

test('the stats come in the top-bar order', () => {
  expect(topBarView(newGame(testRules(), 1), testRules(), 'north', text).map((s) => s.id)).toEqual([
    'gold',
    'food',
    'minerals',
    'equipment',
    'goods',
    'luxuries',
    'manpower',
  ])
})
