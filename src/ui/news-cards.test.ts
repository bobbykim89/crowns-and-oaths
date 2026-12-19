import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { newGame, notify, touchesPlayer, type GameState, type LogEntry } from '../sim'
import { CARD_SECONDS, MAX_CARDS, newsEntries, tickCards, withNewCards } from './news-cards'

// The base game as Seirone: Aidmir borders it; Mercia and Eccitia are far off.
const { rules } = await loadBaseContent()
const player = 'seirone'
const g = newGame(rules, 1, player)
const war = (day: number, attacker: string, defender: string): LogEntry => ({
  day,
  kind: 'warDeclared',
  attackers: [attacker],
  defenders: [defender],
})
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

  const cards = withNewCards([], entries, 1)
  expect(cards).toHaveLength(MAX_CARDS)
  expect(cards.map((c) => c.entry.day)).toEqual([5, 4, 3, 2].map((d) => g.day + d))
  expect(cards.every((c) => c.left === CARD_SECONDS)).toBe(true)
  expect(new Set(cards.map((c) => c.id)).size).toBe(MAX_CARDS)
  // A newer card pushes the oldest out.
  const later = withNewCards(cards, [war(g.day + 8, 'aidmir', 'dagoria')], 10)
  expect(later.map((c) => c.entry.day)).toEqual([8, 5, 4, 3].map((d) => g.day + d))
  expect(later[0]!.id).toBe(10)
})

test('cards tick down and close after 10 seconds', () => {
  expect(CARD_SECONDS).toBe(10)
  const cards = withNewCards([], [war(g.day + 1, 'aidmir', 'dagoria')], 1)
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
