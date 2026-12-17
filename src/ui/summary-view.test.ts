import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { fixed, newGame, toDayNumber, type CountryRecord, type GameState } from '../sim'
import { summaryView } from './summary-view'

const { rules, text } = await loadBaseContent()
const day = (year: number) => toDayNumber(rules.calendar, { year, month: 1, day: 1 })

/** A game in 1 January 300 with `country`'s record set by hand. */
function played(country: string, edit: Partial<CountryRecord> = {}): GameState {
  const g = newGame(rules, 1, country)
  const record: CountryRecord = {
    ...g.records[country]!,
    rulers: 7,
    reignStart: day(290),
    longestReign: {
      given: g.countries[country]!.dynasty!.ruler.given,
      regnal: 1,
      sex: g.countries[country]!.dynasty!.ruler.sex,
      days: 365 * 40,
    },
    wars: { fought: 5, won: 3, lost: 1, drawn: 1 },
    provinces: { gained: 12, lost: 4, most: 30, mostDay: day(250) },
    soldiers: { lostInBattle: fixed(12000), killed: fixed(30000), lostOutside: fixed(5000) },
    battles: { won: 9, lost: 2, largestWon: fixed(24000) },
    ships: { lost: 6, sunk: 11, cargoLost: 3 },
    piracyStopped: 4,
    takenByPirates: 1500,
    plunderedByRaiders: fixed(250),
    plague: 8000,
    goldEarned: fixed(123456),
    largestArmy: { regiments: 40, day: day(260) },
    daysAtWar: 3650 + 183,
    coloniesFounded: 2,
    greatRevolts: { faced: 2, survived: 1 },
    start: { ...g.records[country]!.start, income: fixed(20) },
    ...edit,
  }
  return { ...g, day: day(300), records: { ...g.records, [country]: record } }
}

test("gold earned counts the unfinished month's income too", () => {
  const g = played('leon')
  const leon = g.countries.leon!
  const month = { ...leon.month, gold: { ...leon.month.gold, tax: fixed(44) }, goldIn: fixed(44) }
  const s = { ...g, countries: { ...g.countries, leon: { ...leon, month } } }
  const view = summaryView(s, rules, text, 'leon')
  const realm = view.groups.find((x) => x.title === 'Realm')!.rows
  expect(realm.find((r) => r.label === 'Gold earned')!.value).toBe('123,500')
})

const rows = (view: ReturnType<typeof summaryView>, group: string) =>
  Object.fromEntries(
    view.groups.find((g) => g.title === group)!.rows.map((r) => [r.label, r.value]),
  )

test("the summary's groups, in the spec's order", () => {
  const view = summaryView(played('leon'), rules, text, 'leon')
  expect(view.title).toBe('The campaign is over')
  expect(view.fallen).toBe(false)
  expect(view.header.country).toBe('Leon')
  expect(view.header.date).toBe('1 January 300')
  expect(view.header.difficulty).toBe('Journeyman')
  expect(view.groups.map((g) => g.title)).toEqual(['Realm', 'War', 'Sea', 'Fate'])
  expect(rows(view, 'Realm')).toMatchObject({
    Rulers: '7',
    'Provinces gained': '12',
    'Provinces lost': '4',
    'Most provinces held': '30 in 250',
    'Gold earned': '123,456',
    'Years at war': '10.5',
  })
  expect(rows(view, 'Realm')['Longest reign']).toMatch(/, 40 years$/)
  expect(rows(view, 'War')).toEqual({
    'Wars fought': '5',
    'Wars won': '3',
    'Wars lost': '1',
    'Wars drawn': '1',
    'Battles won': '9',
    'Battles lost': '2',
    'Largest battle won': '24,000 enemy soldiers',
    'Soldiers lost in battle': '12,000',
    'Enemy soldiers killed': '30,000',
    'Soldiers lost outside battle': '5,000',
    'Largest army': '40 regiments in 260',
  })
  expect(rows(view, 'Sea')).toEqual({
    'Warships lost': '6',
    'Enemy warships sunk': '11',
    'Cargo ships lost to pirates': '3',
    'Piracy stopped': '4',
    'People taken by pirates': '1,500',
    'Gold plundered by raiders': '250',
  })
  // Leon colonizes, and has faced great revolts.
  expect(rows(view, 'Fate')).toEqual({
    'People lost to plague': '8,000',
    'Colonies founded': '2',
    'Great revolts faced': '2',
    'Great revolts survived': '1',
  })
  const then = Object.fromEntries(view.thenAndNow.map((r) => [r.label, r.value]))
  expect(Object.keys(then)).toEqual(['Provinces', 'Population', 'Monthly income', 'World rank'])
  expect(then['Monthly income']).toMatch(/^20 → /)
  expect(then['World rank']).toMatch(/^\d+ of \d+$/)
})

test("a Kush kingdom's story is the throne, and a country with no revolts shows none", () => {
  const view = summaryView(
    played('tavrakand', { greatRevolts: { faced: 0, survived: 0 } }),
    rules,
    text,
    'tavrakand',
  )
  expect(rows(view, 'Fate')).toEqual({
    'People lost to plague': '8,000',
    'Claim the Kush Throne': 'Not taken',
  })
})

test('the goal line says achieved or not, and is null for a faction with no goal', () => {
  const g = played('mercia')
  expect(summaryView(g, rules, text, 'mercia').goal).toEqual({
    line: text.t('faction.mercia.goal'),
    achieved: false,
  })
  const leons = Object.entries(rules.start.owners).find(([, o]) => o === 'leon')![0]
  const took = {
    ...g,
    provinces: { ...g.provinces, [leons]: { ...g.provinces[leons]!, owner: 'mercia' } },
  }
  expect(summaryView(took, rules, text, 'mercia').goal!.achieved).toBe(true)
  expect(summaryView(newGame(rules, 1, 'dagoria'), rules, text, 'dagoria').goal).toBeNull()
})

test("a fallen realm's summary", () => {
  const g = played('mercia')
  const provinces = Object.fromEntries(
    Object.entries(g.provinces).map(([k, p]) => [
      k,
      p.owner === 'mercia' ? { ...p, owner: 'leon' } : p,
    ]),
  )
  const mercia = { ...g.countries.mercia!, dynasty: null }
  const fallen: GameState = {
    ...g,
    provinces,
    countries: { ...g.countries, mercia },
    campaign: { fallen: true, yearEnd: 'ahead' },
  }
  const view = summaryView(fallen, rules, text, 'mercia')
  expect(view.title).toBe('The realm has fallen')
  expect(view.fallen).toBe(true)
  expect(view.header.ruler).toBeNull()
  const then = Object.fromEntries(view.thenAndNow.map((r) => [r.label, r.value]))
  expect(then.Provinces).toMatch(/→ 0$/)
  expect(then['World rank']).toMatch(/^(\d+) of (\d+)$/)
  // Last of all: after every country that still holds land.
  const [rank, of] = then['World rank']!.split(' of ').map(Number)
  const landed = new Set(
    Object.values(provinces)
      .map((p) => p.owner)
      .filter((o) => o !== null),
  )
  expect(rank).toBe(landed.size + 1)
  expect(of).toBe(rank)
})

test("a fallen realm's goal has failed, even one it met before it fell", () => {
  const g = played('tavrakand')
  const kush = g.countries.tavrakand!
  const provinces = Object.fromEntries(
    Object.entries(g.provinces).map(([k, p]) => [
      k,
      p.owner === 'tavrakand' ? { ...p, owner: 'himesh' } : p,
    ]),
  )
  const fallen: GameState = {
    ...g,
    provinces,
    countries: {
      ...g.countries,
      tavrakand: { ...kush, decisions: { ...kush.decisions, claim_kush_throne: g.day } },
    },
    campaign: { fallen: true, yearEnd: 'ahead' },
  }
  expect(summaryView(fallen, rules, text, 'tavrakand').goal!.achieved).toBe(false)
})

test("the longest reign keeps its ruler's own title, whoever reigns now", () => {
  const g = played('seirone')
  const ruler = g.countries.seirone!.dynasty!.ruler
  const other = ruler.sex === 'male' ? 'female' : 'male'
  const record = g.records.seirone!
  const reigned: GameState = {
    ...g,
    records: {
      ...g.records,
      seirone: { ...record, longestReign: { ...record.longestReign!, sex: other } },
    },
  }
  const longest = rows(summaryView(reigned, rules, text, 'seirone'), 'Realm')['Longest reign']!
  const title = (sex: 'male' | 'female') =>
    text.t(`ui.title.kingdom.ruler.${sex}`, { name: '' }).trim()
  expect(longest.startsWith(title(other))).toBe(true)
})
