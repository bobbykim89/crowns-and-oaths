import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { formatGameDate } from '../data/localization'
import { fromDayNumber, newGame, touchesPlayer, type GameState, type LogEntry } from '../sim'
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
      sides: { attackers: ['mercia'], defenders: ['eccitia'] },
      winner: 'mercia',
      provinces: [],
    },
    {
      day: g.day + 2,
      kind: 'peace',
      war: { attacker: 'mercia', defender: 'eccitia' },
      sides: { attackers: ['mercia'], defenders: ['eccitia'] },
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

test("the toggle keeps a peace whose leaders are far off when the player's neighbour fought in it", () => {
  const g = newGame(rules, 1, player)
  const near = rules.countries.find((c) => c !== player && touchesPlayer(g, rules, [c]))!
  const far = rules.countries.filter((c) => c !== near && !touchesPlayer(g, rules, [c]))
  const [attacker, defender] = far as [string, string]
  const peace: LogEntry = {
    day: g.day,
    kind: 'peace',
    war: { attacker, defender },
    sides: { attackers: [attacker, near], defenders: [defender] },
    winner: null,
    provinces: [],
  }
  const rows = worldLogView({ ...g, log: [peace] }, rules, text, player, true).rows
  expect(rows.map((r) => [r.touches, r.country])).toEqual([[true, attacker]])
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
        sides: { attackers: ['mercia'], defenders: ['eccitia'] },
        winner: 'eccitia',
        provinces: ['hengara'],
      },
    ],
  }
  expect(worldLogView(s, rules, text, player, false).rows[0]!.text).toBe(
    `${name('eccitia')} won the war on ${name('mercia')}, taking ${text.t('province.hengara.name')}`,
  )
})

test('treaties signed and broken have their lines, and the toggle counts both countries', () => {
  const g = newGame(rules, 1, player)
  const log: LogEntry[] = [
    { day: g.day, kind: 'treatySigned', treaty: 'alliance', a: 'leon', b: 'muberk' },
    {
      day: g.day,
      kind: 'treatyBroken',
      treaty: 'nonAggression',
      breaker: 'mercia',
      partner: player,
    },
  ]
  const rows = worldLogView({ ...g, log }, rules, text, player, false).rows
  expect(rows.map((r) => r.text)).toEqual([
    `${name('mercia')} broke its treaty with ${name(player)}: Non-aggression pact`,
    `${name('leon')} and ${name('muberk')} signed a treaty: Alliance`,
  ])
  expect(rows[0]!.touches).toBe(true)
  expect(rows[0]!.country).toBe('mercia')
})

test('a member leaving reads "<member> left the federation"', () => {
  const g = newGame(rules, 1, player)
  const s: GameState = { ...g, log: [{ day: g.day, kind: 'leftFederation', member: 'sarga' }] }
  const rows = worldLogView(s, rules, text, player, false).rows
  expect(rows.map((r) => [r.text, r.country])).toEqual([
    [`${name('sarga')} left the federation`, 'sarga'],
  ])
})

test('a great revolt and a colony settled read as news', () => {
  const g = newGame(rules, 1, player)
  const log: LogEntry[] = [
    {
      day: g.day,
      kind: 'greatRevolt',
      country: 'aidmir',
      cause: 'aidmir_aravell_rising',
      stage: 'rose',
    },
    {
      day: g.day,
      kind: 'greatRevolt',
      country: 'aidmir',
      cause: 'aidmir_aravell_rising',
      stage: 'beaten',
    },
    {
      day: g.day,
      kind: 'greatRevolt',
      country: 'aidmir',
      cause: 'aidmir_aravell_rising',
      stage: 'brokeAway',
    },
    { day: g.day, kind: 'colonySettled', country: 'leon', province: 'ombrasi' },
  ]
  const cause = text.t('greatRevolt.aidmir_aravell_rising.name')
  const rows = worldLogView({ ...g, log }, rules, text, player, false).rows
  expect(rows.map((r) => r.text)).toEqual([
    `${name('leon')} settled ${text.t('province.ombrasi.name')}`,
    `${cause} broke away from ${name('aidmir')}`,
    `${cause} was put down in ${name('aidmir')}`,
    `${cause} rose in ${name('aidmir')}`,
  ])
})

test('a committing decision reads "<country> decided: <decision>"', () => {
  const g = newGame(rules, 1, player)
  const log: LogEntry[] = [
    { day: g.day, kind: 'decision', country: 'himesh', decision: 'claim_kush_throne' },
  ]
  const rows = worldLogView({ ...g, log }, rules, text, player, false).rows
  expect(rows.map((r) => r.text)).toEqual([
    `${name('himesh')} decided: ${text.t('decision.claim_kush_throne.name')}`,
  ])
})

test('a raid reads "Mercia raided the shores of Muberk off <zone>"', () => {
  const g = newGame(rules, 1, player)
  const log: LogEntry[] = [
    { day: g.day, kind: 'raid', raider: 'mercia', victim: 'muberk', zone: 'saltmere' },
  ]
  const rows = worldLogView({ ...g, log }, rules, text, player, false).rows
  expect(rows.map((r) => [r.text, r.country])).toEqual([
    [`${name('mercia')} raided the shores of ${name('muberk')} off Saltmere`, 'mercia'],
  ])
})

test('a stage change reads "<country> sets new aims: <stage>"', () => {
  const g = newGame(rules, 1, player)
  const s: GameState = {
    ...g,
    log: [
      {
        day: g.day,
        kind: 'stageChanged',
        country: 'muberk',
        profile: 'muberk',
        from: 'repair',
        to: 'expand',
      },
    ],
  }
  const rows = worldLogView(s, rules, text, player, false).rows
  expect(rows.map((r) => [r.text, r.country])).toEqual([
    [`${name('muberk')} sets new aims: Expanding`, 'muberk'],
  ])
})
