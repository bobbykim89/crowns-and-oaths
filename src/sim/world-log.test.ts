import { expect, test } from 'vitest'
import { newGame, type GameState } from './game'
import { makePeace, separatePeace } from './peace'
import { treaty, withHarbour, withTreaty, withWar } from './test-rules'
import { declareWar } from './war-sides'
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
