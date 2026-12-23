import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { formatGameDate } from '../data/localization'
import {
  fromDayNumber,
  newGame,
  notify,
  touchesPlayer,
  type GameState,
  type Headline,
  type LogEntry,
} from '../sim'
import {
  CARD_SECONDS,
  headlineLine,
  MAX_CARDS,
  newHeadlines,
  newsEntries,
  tickCards,
  withNewCards,
  type NewsItem,
} from './news-cards'

// The base game as Seirone: Aidmir borders it; Mercia and Eccitia are far off.
const { rules, text } = await loadBaseContent()
const player = 'seirone'
const g = newGame(rules, 1, player)
const war = (day: number, attacker: string, defender: string): LogEntry => ({
  day,
  kind: 'warDeclared',
  attackers: [attacker],
  defenders: [defender],
})
const logged = (...entries: LogEntry[]): NewsItem[] =>
  entries.map((entry) => ({ kind: 'log', entry }))
const dayOf = (item: NewsItem) => (item.kind === 'log' ? item.entry.day : item.headline.day)
const withEntries = (s: GameState, ...entries: LogEntry[]): GameState => ({
  ...s,
  log: [...s.log, ...entries],
})

test('new entries that touch but do not name the player become cards, newest first, at most four', () => {
  expect(touchesPlayer(g, rules, ['aidmir'])).toBe(true)
  expect(touchesPlayer(g, rules, ['mercia', 'eccitia'])).toBe(false)
  const near = [1, 2, 3, 4, 5].map((d) => war(g.day + d, 'aidmir', 'dagoria'))
  const far = war(g.day + 6, 'mercia', 'eccitia')
  const own = war(g.day + 7, 'aidmir', player)
  const s = withEntries(g, ...near, far, own)
  const entries = newsEntries(s, rules, g.log)
  expect(entries).toEqual(near)

  const cards = withNewCards([], logged(...entries), 1)
  expect(cards).toHaveLength(MAX_CARDS)
  expect(cards.map((c) => dayOf(c.item))).toEqual([5, 4, 3, 2].map((d) => g.day + d))
  expect(cards.every((c) => c.left === CARD_SECONDS)).toBe(true)
  expect(new Set(cards.map((c) => c.id)).size).toBe(MAX_CARDS)
  // A newer card pushes the oldest out.
  const later = withNewCards(cards, logged(war(g.day + 8, 'aidmir', 'dagoria')), 10)
  expect(later.map((c) => dayOf(c.item))).toEqual([8, 5, 4, 3].map((d) => g.day + d))
  expect(later[0]!.id).toBe(10)
})

test('cards tick down and close after 10 seconds', () => {
  expect(CARD_SECONDS).toBe(10)
  const cards = withNewCards([], logged(war(g.day + 1, 'aidmir', 'dagoria')), 1)
  const ticked = tickCards(cards, 4)
  expect(ticked[0]!.left).toBe(6)
  expect(tickCards(ticked, 5.9)).toHaveLength(1)
  expect(tickCards(ticked, 6)).toEqual([])
})

test('entries already logged never become cards', () => {
  const old = war(g.day + 1, 'aidmir', 'dagoria')
  const before = withEntries(g, old)
  // The log is copied, the entries kept: only the new one is news.
  const fresh = war(g.day + 2, 'aidmir', 'dagoria')
  const after = withEntries({ ...before, log: [...before.log] }, fresh)
  expect(newsEntries(after, rules, before.log)).toEqual([fresh])
  expect(newsEntries(before, rules, before.log)).toEqual([])
})

test('news the player already hears of as a pop-up is no card', () => {
  const entry = war(g.day + 1, 'aidmir', 'dagoria')
  const s = notify(withEntries(g, entry), { notice: 'world', country: player, entry })
  expect(newsEntries(s, rules, g.log)).toEqual([])
})

const withHeadlines = (s: GameState, headlines: readonly Headline[]): GameState => ({
  ...s,
  countries: { ...s.countries, [player]: { ...s.countries[player]!, headlines } },
})

test('new headlines become cards beside world news, newest first', () => {
  const old: Headline = { day: g.day, kind: 'took', province: 'koskenmaa', by: player }
  const before = withHeadlines(g, [old])
  const fresh: Headline = { day: g.day + 2, kind: 'lost', province: 'koskenmaa', by: 'aidmir' }
  const after = withHeadlines(before, [...before.countries[player]!.headlines, fresh])
  expect(newHeadlines(after, before.countries[player]!.headlines)).toEqual([fresh])
  expect(newHeadlines(before, before.countries[player]!.headlines)).toEqual([])

  const news = war(g.day + 1, 'aidmir', 'dagoria')
  const cards = withNewCards([], [...logged(news), { kind: 'headline', headline: fresh }], 1)
  expect(cards.map((c) => c.item.kind)).toEqual(['headline', 'log'])
  expect(cards.map((c) => c.id)).toEqual([2, 1])
})

test("a headline's line names the taker: we, an ally or the enemy", () => {
  const province = text.t('province.koskenmaa.name')
  const aidmir = text.t('country.aidmir.name')
  const line = (kind: 'took' | 'retook' | 'lost', by: string) =>
    headlineLine(g, rules, text, { day: g.day, kind, province: 'koskenmaa', by })
  expect(line('took', player)).toBe(`We took ${province}`)
  expect(line('retook', player)).toBe(`We retook ${province}`)
  expect(line('took', 'aidmir')).toBe(`${aidmir} took ${province}`)
  expect(line('retook', 'aidmir')).toBe(`${aidmir} retook ${province}`)
  expect(line('lost', 'aidmir')).toBe(`${province} was taken by ${aidmir}`)
})

test("a country headline's line names the country", () => {
  const aidmir = text.t('country.aidmir.name')
  const line = (h: Headline) => headlineLine(g, rules, text, h)
  const day = g.day
  expect(line({ day, kind: 'claimJustified', country: 'aidmir' })).toBe(
    `Our claim on ${aidmir} is justified`,
  )
  expect(line({ day, kind: 'claimGained', country: 'aidmir' })).toBe(
    `We gained a claim on ${aidmir}`,
  )
  expect(line({ day, kind: 'justifyingOnUs', country: 'aidmir' })).toBe(
    `${aidmir} is justifying a claim on us`,
  )
  expect(line({ day, kind: 'claimOnUs', country: 'aidmir' })).toBe(
    `${aidmir} now has a claim on us`,
  )
  const until = day + 180
  const date = formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, until))
  expect(line({ day, kind: 'insulted', country: 'aidmir', until })).toBe(
    `${aidmir} insulted us: we can't improve relations until ${date}`,
  )
})
