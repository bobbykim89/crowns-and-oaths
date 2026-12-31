import { expect, test } from 'vitest'
import { loadBaseContent } from '../../../tests/support/base-content'
import { advanceDay, fireEvent, headline, newGame, type GameState } from '../../sim'
import {
  decodeSave,
  encodeState,
  newSaveHeader,
  readHeader,
  saveRefusal,
  type SaveStamp,
} from './save-file'

const { rules } = await loadBaseContent()
const stamp: SaveStamp = { game: '0.1.0', pack: '0.1.0', build: 'test' }

function days(state: GameState, n: number): GameState {
  let s = state
  for (let i = 0; i < n; i++) s = advanceDay(s, rules)
  return s
}

/** `game` saved and loaded again, through the header and the state text. */
function roundTrip(game: GameState): GameState {
  const header = newSaveHeader(game, stamp, 'manual', 'A save', 1_000)
  const loaded = decodeSave(JSON.parse(JSON.stringify(header)), encodeState(game), stamp)
  if (!loaded.ok) throw new Error(`refused: ${loaded.refusal.kind}`)
  return loaded.game
}

test('a state survives encoding and decoding, as the same JSON', () => {
  const game = days(newGame(rules, 3, 'seirone', { ai: true }), 40)
  expect(JSON.stringify(roundTrip(game))).toBe(JSON.stringify(game))
})

test('a game played a year, saved, loaded and played another year equals one played two years straight', () => {
  const start = newGame(rules, 7, 'seirone', { ai: true })
  const year = days(start, 365)
  const straight = days(year, 365)
  const loaded = days(roundTrip(year), 365)
  // JSON keeps no -0 and no undefined properties, and neither changes play.
  expect(JSON.stringify(loaded)).toBe(JSON.stringify(straight))
}, 120_000)

test('a save made while an event waits loads with it waiting', () => {
  const game = fireEvent(newGame(rules, 3, 'seirone'), rules, 'seirone', 'famine', 'koskenmaa')
  const pending = game.countries.seirone!.pending
  expect(pending.length).toBeGreaterThan(0)
  // The clock's hold is read from the player's pending answers, so it holds again.
  expect(roundTrip(game).countries.seirone!.pending).toEqual(pending)
})

test('the header records the versions, the name, the country, the date and the difficulty', () => {
  const game = newGame(rules, 3, 'leon', { difficulty: 'expert' })
  expect(newSaveHeader(game, stamp, 'quick', 'Leon, 1 January 149', 42)).toEqual({
    format: 1,
    game: '0.1.0',
    pack: '0.1.0',
    build: 'test',
    name: 'Leon, 1 January 149',
    kind: 'quick',
    country: 'leon',
    day: game.day,
    difficulty: 'expert',
    savedAt: 42,
  })
})

test('another game version, pack version or build is refused with its reason', () => {
  const header = newSaveHeader(newGame(rules, 3, 'seirone'), stamp, 'manual', 'x', 1)
  expect(saveRefusal(header, stamp)).toBeNull()
  expect(saveRefusal({ ...header, game: '0.0.9' }, stamp)).toEqual({
    kind: 'version',
    saved: '0.0.9',
    current: '0.1.0',
  })
  expect(saveRefusal({ ...header, pack: '0.0.9' }, stamp)).toEqual({
    kind: 'pack',
    saved: '0.0.9',
    current: '0.1.0',
  })
  expect(saveRefusal({ ...header, build: '1b99ec286c0a' }, stamp)).toEqual({ kind: 'build' })
})

test('a damaged header or state is reported, not thrown', () => {
  const game = newGame(rules, 3, 'seirone')
  const header = newSaveHeader(game, stamp, 'manual', 'x', 1)
  const noDay: Partial<typeof header> = { ...header }
  delete noDay.day
  for (const bad of [null, {}, noDay, 'text']) {
    expect(readHeader(bad)).toBeNull()
    expect(saveRefusal(bad, stamp)).toEqual({ kind: 'damaged' })
  }
  const damaged = { ok: false, refusal: { kind: 'damaged' } }
  expect(decodeSave(header, '{"day":', stamp)).toEqual(damaged)
  expect(decodeSave(header, '[]', stamp)).toEqual(damaged)
  // The state's player must be the header's country.
  expect(decodeSave({ ...header, country: 'leon' }, encodeState(game), stamp)).toEqual(damaged)
  // A country that isn't an object.
  for (const country of [null, 3, 'leon']) {
    const broken = JSON.stringify({ ...game, countries: { ...game.countries, aidmir: country } })
    expect(decodeSave(header, broken, stamp)).toEqual(damaged)
  }
})

test('a save from before headlines (Phase 18a) loads with none, and the next taken province is headlined', () => {
  const game = newGame(rules, 3, 'seirone')
  const countries = Object.fromEntries(
    Object.entries(game.countries).map(([id, c]) => {
      const older: Partial<typeof c> = { ...c }
      delete older.headlines
      return [id, older]
    }),
  )
  const header = newSaveHeader(game, stamp, 'manual', 'An old save', 1_000)
  const loaded = decodeSave(header, JSON.stringify({ ...game, countries }), stamp)
  if (!loaded.ok) throw new Error(`refused: ${loaded.refusal.kind}`)
  for (const c of Object.values(loaded.game.countries)) expect(c.headlines).toEqual([])
  const taken = headline(loaded.game, { kind: 'took', province: 'koskenmaa', by: 'seirone' })
  expect(taken.countries.seirone!.headlines).toHaveLength(1)
})

test('a save from before insults (Phase 18g) loads with none, and a day runs', () => {
  const game = newGame(rules, 3, 'seirone')
  const diplomacy: Partial<GameState['diplomacy']> = { ...game.diplomacy }
  delete diplomacy.insults
  const header = newSaveHeader(game, stamp, 'manual', 'An 18f save', 1_000)
  const loaded = decodeSave(header, JSON.stringify({ ...game, diplomacy }), stamp)
  if (!loaded.ok) throw new Error(`refused: ${loaded.refusal.kind}`)
  expect(loaded.game.diplomacy.insults).toEqual([])
  expect(advanceDay(loaded.game, rules).day).toBe(game.day + 1)
})

test('a save from before trade by need (Phase 20a) loads with no flows or prices, and its next day runs', () => {
  const game = days(newGame(rules, 3, 'seirone', { ai: true }), 40)
  const countries = Object.fromEntries(
    Object.entries(game.countries).map(([id, c]) => {
      const older: Partial<typeof c> = { ...c }
      delete older.flows
      delete older.prices
      return [id, older]
    }),
  )
  const header = newSaveHeader(game, stamp, 'manual', 'An 18h save', 1_000)
  const loaded = decodeSave(header, JSON.stringify({ ...game, countries }), stamp)
  if (!loaded.ok) throw new Error(`refused: ${loaded.refusal.kind}`)
  for (const c of Object.values(loaded.game.countries)) {
    expect(c.flows).toBeNull()
    expect(c.prices).toBeNull()
  }
  const next = advanceDay(loaded.game, rules)
  for (const c of Object.values(next.countries)) {
    expect(c.flows).not.toBeNull()
    expect(c.prices).not.toBeNull()
    for (const amount of Object.values(c.stock)) expect(Number.isFinite(amount)).toBe(true)
  }
})

test('a save from before the import switches (Phase 20a) accepts food and luxuries only', () => {
  const game = newGame(rules, 3, 'seirone')
  const trade: Partial<GameState['trade']> = { ...game.trade }
  delete trade.imports
  const header = newSaveHeader(game, stamp, 'manual', 'An 18h save', 1_000)
  const loaded = decodeSave(header, JSON.stringify({ ...game, trade }), stamp)
  if (!loaded.ok) throw new Error(`refused: ${loaded.refusal.kind}`)
  expect(loaded.game.trade.imports).toEqual(game.trade.imports)
  expect(Object.entries(game.trade.imports).flatMap(([g, on]) => (on ? [g] : []))).toEqual([
    'food',
    'luxuries',
  ])
})

test('a save state with no diplomacy is reported as damaged, not thrown', () => {
  const game = newGame(rules, 3, 'seirone')
  const broken: Partial<GameState> = { ...game }
  delete broken.diplomacy
  const header = newSaveHeader(game, stamp, 'manual', 'A broken save', 1_000)
  expect(decodeSave(header, JSON.stringify(broken), stamp)).toEqual({
    ok: false,
    refusal: { kind: 'damaged' },
  })
})

test('a save from before equipment upkeep (Phase 18h) loads with its ledger lines at 0, and a day runs', () => {
  const game = days(newGame(rules, 3, 'seirone', { ai: true }), 40)
  const older = (l: GameState['countries'][string]['month']) => {
    const copy = JSON.parse(JSON.stringify(l))
    delete copy.equipment.upkeep
    delete copy.equipmentWanted
    return copy
  }
  const countries = Object.fromEntries(
    Object.entries(game.countries).map(([id, c]) => [
      id,
      { ...c, month: older(c.month), lastMonth: c.lastMonth && older(c.lastMonth) },
    ]),
  )
  const header = newSaveHeader(game, stamp, 'manual', 'An 18g save', 1_000)
  const loaded = decodeSave(header, JSON.stringify({ ...game, countries }), stamp)
  if (!loaded.ok) throw new Error(`refused: ${loaded.refusal.kind}`)
  const next = advanceDay(loaded.game, rules)
  for (const c of Object.values(next.countries)) {
    expect(Number.isFinite(c.month.equipment.upkeep)).toBe(true)
    expect(Number.isFinite(c.month.equipmentWanted)).toBe(true)
    expect(Number.isFinite(c.stock.equipment)).toBe(true)
  }
})

test('a save from before guilds used minerals (Phase 18h) loads with guildShare ONE and a guilds line at 0', () => {
  const game = days(newGame(rules, 3, 'seirone', { ai: true }), 40)
  const older = (l: GameState['countries'][string]['month']) => {
    const copy = JSON.parse(JSON.stringify(l))
    delete copy.minerals.guilds
    return copy
  }
  const countries = Object.fromEntries(
    Object.entries(game.countries).map(([id, c]) => {
      const copy: Partial<typeof c> = {
        ...c,
        month: older(c.month),
        lastMonth: c.lastMonth && older(c.lastMonth),
      }
      delete copy.guildShare
      return [id, copy]
    }),
  )
  const header = newSaveHeader(game, stamp, 'manual', 'An 18g save', 1_000)
  const loaded = decodeSave(header, JSON.stringify({ ...game, countries }), stamp)
  if (!loaded.ok) throw new Error(`refused: ${loaded.refusal.kind}`)
  for (const c of Object.values(loaded.game.countries)) {
    expect(c.guildShare).toBe(1_000_000)
    expect(c.month.minerals.guilds).toBe(0)
  }
  const next = advanceDay(loaded.game, rules)
  for (const c of Object.values(next.countries))
    expect(Number.isFinite(c.stock.minerals)).toBe(true)
})
