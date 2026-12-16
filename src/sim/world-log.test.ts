import { expect, test } from 'vitest'
import { newGame, type GameState } from './game'
import { makePeace, separatePeace } from './peace'
import { treaty, withHarbour, withTreaty, withWar } from './test-rules'
import { declareWar } from './war-sides'
import { breakTreaty, setEmbargo, signTreaty } from './treaties'
import { touchesPlayer, withLog } from './world-log'

/** North (the player); south holds c and d, d bordering north's a; east holds f, an island; west holds nothing. */
const r = withHarbour((x) => {
  x.start.owners.d = 'south'
  x.countries.push('west')
  x.military.countryRoster.west = 'test'
})
const start = () => newGame(r, 1, 'north')
const pending = (s: GameState) => s.countries.north!.pending

test('a war between two far-off AIs is logged but gives the player no notice', () => {
  const g = start()
  const s = declareWar(g, r, 'east', 'west')
  expect(s.log.at(-1)).toEqual({
    day: s.day,
    kind: 'warDeclared',
    attackers: ['east'],
    defenders: ['west'],
  })
  expect(pending(s)).toEqual(pending(g))
})

test("a war on the player's neighbour, ally or pact partner gives a notice with the log's line", () => {
  const g = start()
  expect(touchesPlayer(g, r, ['north'])).toBe(true)
  expect(touchesPlayer(g, r, ['east', 'west'])).toBe(false)
  expect(touchesPlayer(g, r, ['south'])).toBe(true)
  expect(touchesPlayer(withTreaty(g, treaty('alliance', 'north', 'east', 0)), r, ['east'])).toBe(
    true,
  )
  expect(
    touchesPlayer(withTreaty(g, treaty('defensivePact', 'east', 'north', 0)), r, ['east']),
  ).toBe(true)
  const s = declareWar(g, r, 'east', 'south')
  expect(pending(s).at(-1)).toMatchObject({
    kind: 'notice',
    notice: 'world',
    entry: { kind: 'warDeclared', attackers: ['east'], defenders: ['south'] },
  })
})

test("a war on the player gives its own notice, told from the player's side", () => {
  const s = declareWar(start(), r, 'east', 'north')
  expect(pending(s).at(-1)).toMatchObject({
    kind: 'notice',
    notice: 'warDeclared',
    ours: 'defenders',
    attackers: ['east'],
    defenders: [],
  })
  expect(s.log.at(-1)).toMatchObject({ kind: 'warDeclared', attackers: ['east'] })
})

test('peace and separate peace are logged; one far off gives no notice', () => {
  const far = withWar(start(), ['east'], ['west'])
  const p = makePeace(far, r, 'east', { war: 'war-1', provinces: [], terms: [] })
  expect(p.log.at(-1)).toEqual({
    day: p.day,
    kind: 'peace',
    war: { attacker: 'east', defender: 'west' },
    sides: { attackers: ['east'], defenders: ['west'] },
    winner: null,
    provinces: [],
  })
  expect(pending(p)).toEqual(pending(far))
  const won = makePeace(far, r, 'east', { war: 'war-1', provinces: [], terms: ['humiliation'] })
  expect(won.log.at(-1)).toMatchObject({ kind: 'peace', winner: 'east' })
  const near = withWar(start(), ['east', 'south'], ['west'])
  const left = separatePeace(near, r, 'south', 'war-1')
  expect(left.log.at(-1)).toEqual({
    day: left.day,
    kind: 'separatePeace',
    leaver: 'south',
    with: 'west',
  })
  expect(pending(left).at(-1)).toMatchObject({ notice: 'world', entry: { kind: 'separatePeace' } })
})

test('the log keeps the last 500 entries, newest last', () => {
  let s = start()
  for (let i = 0; i < 502; i++)
    s = withLog({ ...s, day: i }, r, { kind: 'coalition', against: 'east' })
  expect(s.log).toHaveLength(500)
  expect(s.log[0]!.day).toBe(2)
  expect(s.log.at(-1)!.day).toBe(501)
})

test('a treaty signed between AIs is logged; a notice only when it touches the player and the player is no party', () => {
  const g = start()
  const far = signTreaty(g, r, 'east', 'west', 'alliance')
  expect(far.log.at(-1)).toEqual({
    day: g.day,
    kind: 'treatySigned',
    treaty: 'alliance',
    a: 'east',
    b: 'west',
  })
  expect(pending(far)).toEqual(pending(g))
  // South borders north, the player: the news reaches it.
  const near = signTreaty(g, r, 'south', 'east', 'nonAggression')
  expect(pending(near).at(-1)).toMatchObject({
    kind: 'notice',
    notice: 'world',
    entry: { kind: 'treatySigned', treaty: 'nonAggression', a: 'south', b: 'east' },
  })
  // Embassies and embargoes are not logged.
  expect(signTreaty(g, r, 'east', 'west', 'embassy').log).toEqual(g.log)
  expect(setEmbargo(g, r, 'east', 'west', true).log).toEqual(g.log)
})

test('a broken treaty is logged with its breaker', () => {
  const g = withTreaty(start(), treaty('nonAggression', 'west', 'east', 0))
  const s = breakTreaty(g, r, 'east', 'west', 'nonAggression')
  expect(s.log.at(-1)).toEqual({
    day: g.day,
    kind: 'treatyBroken',
    treaty: 'nonAggression',
    breaker: 'east',
    partner: 'west',
  })
})

test("the player's own treaty is logged without a notice", () => {
  const g = start()
  const s = signTreaty(g, r, 'north', 'east', 'alliance')
  expect(s.log.at(-1)).toMatchObject({ kind: 'treatySigned', a: 'north', b: 'east' })
  expect(pending(s)).toEqual(pending(g))
  const broken = breakTreaty(s, r, 'north', 'east', 'alliance')
  expect(broken.log.at(-1)).toMatchObject({ kind: 'treatyBroken', breaker: 'north' })
  expect(pending(broken)).toEqual(pending(g))
})
