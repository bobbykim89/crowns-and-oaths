import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { formatGameDate } from '../data/localization'
import { fromDayNumber, newGame, type GameState, type LogEntry } from '../sim'
import { worldLogView } from './world-log-view'

// The base game as Seirone.
const { rules, text } = await loadBaseContent()
const player = 'seirone'
const name = (c: string) => text.t(`country.${c}.name`)
const date = (day: number) =>
  formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, day))

test('the World log lists newest first, and the toggle keeps only what touches the player', () => {
  const g = newGame(rules, 1, player)
  const log: LogEntry[] = [
    { day: g.day, kind: 'warDeclared', attackers: ['aidmir'], defenders: [player, 'dagoria'] },
    {
      day: g.day + 1,
      kind: 'peace',
      war: { attacker: 'mercia', defender: 'eccitia' },
      winner: 'mercia',
      provinces: [],
    },
    {
      day: g.day + 2,
      kind: 'peace',
      war: { attacker: 'mercia', defender: 'eccitia' },
      winner: null,
      provinces: [],
    },
    { day: g.day + 3, kind: 'separatePeace', leaver: 'dagoria', with: 'aidmir' },
    { day: g.day + 4, kind: 'coalition', against: 'aidmir' },
  ]
  const s: GameState = { ...g, log }
  const all = worldLogView(s, rules, text, player, false).rows
  expect(all.map((r) => [r.date, r.text, r.country])).toEqual([
    [date(g.day + 4), `A coalition formed against ${name('aidmir')}`, 'aidmir'],
    [date(g.day + 3), `${name('dagoria')} made a separate peace with ${name('aidmir')}`, 'dagoria'],
    [date(g.day + 2), `${name('mercia')} and ${name('eccitia')} made a white peace`, 'mercia'],
    [date(g.day + 1), `${name('mercia')} won the war on ${name('eccitia')}`, 'mercia'],
    [
      date(g.day),
      `${name('aidmir')} declared war on ${name(player)}, ${name('dagoria')}`,
      'aidmir',
    ],
  ])
  const touching = worldLogView(s, rules, text, player, true).rows
  expect(touching.every((r) => r.touches)).toBe(true)
  expect(touching.map((r) => r.date)).toContain(date(g.day))
  expect(all.length).toBeGreaterThan(touching.length)
})

test('a peace that took provinces names them', () => {
  const g = newGame(rules, 1, player)
  const s: GameState = {
    ...g,
    log: [
      {
        day: g.day,
        kind: 'peace',
        war: { attacker: 'mercia', defender: 'eccitia' },
        winner: 'eccitia',
        provinces: ['hengara'],
      },
    ],
  }
  expect(worldLogView(s, rules, text, player, false).rows[0]!.text).toBe(
    `${name('eccitia')} won the war on ${name('mercia')}, taking ${text.t('province.hengara.name')}`,
  )
})
