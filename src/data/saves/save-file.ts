// What a save means: its header, whether this build may load it, and the game state it holds. The main
// process stores the files (src/app/main/save-store.ts); this side decides what they say.
import {
  bonusesOf,
  mul,
  STARTING_IMPORTS,
  type Fixed,
  type GameRules,
  type GameState,
  type Ledger,
} from '../../sim'
import { z } from '../zod'

/** A named save, the one quick save, or one of the yearly autosaves. */
export type SaveKind = 'manual' | 'quick' | 'auto'

/** What a save must match to load: the game version, the base pack's version and the build. */
export interface SaveStamp {
  game: string
  pack: string
  build: string
}

/** A save's first line: read alone, so the save list opens without reading any state. */
export interface SaveHeader extends SaveStamp {
  format: 1
  name: string
  kind: SaveKind
  /** The player's country ID. */
  country: string
  /** The in-game day. */
  day: number
  difficulty: string
  /** When it was saved, in real milliseconds since 1970. */
  savedAt: number
}

/** Why a save can't load. */
export type SaveRefusal =
  | { kind: 'version'; saved: string; current: string }
  | { kind: 'pack'; saved: string; current: string }
  | { kind: 'build' }
  | { kind: 'damaged' }

/** The latest time a JavaScript date can hold, in milliseconds since 1970. */
const MAX_DATE_MS = 8.64e15

const headerSchema = z
  .object({
    format: z.literal(1),
    game: z.string(),
    pack: z.string(),
    build: z.string(),
    name: z.string(),
    kind: z.enum(['manual', 'quick', 'auto']),
    country: z.string(),
    // Days from the calendar's start, exact as an integer, so the date can be shown.
    day: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    difficulty: z.string(),
    // The range a JavaScript date can show.
    savedAt: z.number().int().min(0).max(MAX_DATE_MS),
  })
  .strict()

// The build ID already says the code that wrote the state is the code reading it, so only the top level is
// checked: enough to tell a damaged file from a game.
const stateSchema = z
  .object({
    day: z.number().int(),
    player: z.string(),
    // Objects, so filling in fields added since (withFieldsAdded) can read them.
    countries: z.record(z.string(), z.object({}).passthrough()),
    records: z.record(z.string(), z.unknown()),
    campaign: z.object({}).passthrough(),
    diplomacy: z.object({}).passthrough(),
    // Its finished projects, which withResearchCounted adds up.
    research: z.record(z.string(), z.object({ finished: z.array(z.string()) }).passthrough()),
  })
  .passthrough()

/** The header for saving `game` now (`savedAt`, real milliseconds) as a `kind` save named `name`. */
export function newSaveHeader(
  game: GameState,
  stamp: SaveStamp,
  kind: SaveKind,
  name: string,
  savedAt: number,
): SaveHeader {
  return {
    format: 1,
    game: stamp.game,
    pack: stamp.pack,
    build: stamp.build,
    name,
    kind,
    country: game.player ?? '',
    day: game.day,
    difficulty: game.difficulty,
    savedAt,
  }
}

/** The game state as a save holds it: JSON, which keeps all of it, the dice included. */
export function encodeState(game: GameState): string {
  return JSON.stringify(game)
}

/** `header` as a save header, or null when it isn't one. */
export function readHeader(header: unknown): SaveHeader | null {
  const parsed = headerSchema.safeParse(header)
  return parsed.success ? parsed.data : null
}

/** Why a save with `header` can't load in this build (`stamp`), or null when it can. */
export function saveRefusal(header: unknown, stamp: SaveStamp): SaveRefusal | null {
  const read = readHeader(header)
  if (read === null) return { kind: 'damaged' }
  if (read.game !== stamp.game) return { kind: 'version', saved: read.game, current: stamp.game }
  if (read.pack !== stamp.pack) return { kind: 'pack', saved: read.pack, current: stamp.pack }
  if (read.build !== stamp.build) return { kind: 'build' }
  return null
}

/** The game a save holds, ready to play by `rules`, or why it can't load. Never throws. */
export function decodeSave(
  header: unknown,
  state: string,
  stamp: SaveStamp,
  rules: GameRules,
): { ok: true; game: GameState } | { ok: false; refusal: SaveRefusal } {
  const refusal = saveRefusal(header, stamp)
  if (refusal !== null) return { ok: false, refusal }
  const damaged = { ok: false as const, refusal: { kind: 'damaged' as const } }
  let parsed: unknown
  try {
    parsed = JSON.parse(state)
  } catch {
    return damaged
  }
  const checked = stateSchema.safeParse(parsed)
  if (!checked.success || checked.data.player !== readHeader(header)!.country) return damaged
  return { ok: true, game: withResearchCounted(withFieldsAdded(parsed as GameState), rules) }
}

/**
 * `game` with each country's research totals and unlocks added up again from its finished projects. The state
 * keeps them added up, so a dev build's save from before a project's effects changed would hold the old ones
 * until the country's next project finished (Phase 20a changed Trade Contracts).
 */
function withResearchCounted(game: GameState, rules: GameRules): GameState {
  const research = Object.fromEntries(
    Object.entries(game.research).map(([id, r]) => [id, { ...r, ...bonusesOf(rules, r.finished) }]),
  )
  return { ...game, research }
}

/**
 * `game` with the fields added since it was saved filled in empty. Only dev builds load saves from another
 * build (they all stamp "test"), so this is what keeps a play-test's saves playing across phases.
 */
function withFieldsAdded(game: GameState): GameState {
  let g = game
  // Phase 18a gave every country its headlines (provinces taken); a day that takes one fails without them.
  if (!Object.values(g.countries).every((c) => Array.isArray(c.headlines))) {
    const countries = Object.fromEntries(
      Object.entries(g.countries).map(([id, c]) => [
        id,
        Array.isArray(c.headlines) ? c : { ...c, headlines: [] },
      ]),
    )
    g = { ...g, countries }
  }
  // Phase 18g added insults.
  if (!Array.isArray(g.diplomacy.insults)) g = { ...g, diplomacy: { ...g.diplomacy, insults: [] } }
  // Phase 20a added each day's flows and each month's prices: the next day fills them.
  if (!Object.values(g.countries).every((c) => c.flows !== undefined && c.prices !== undefined)) {
    const countries = Object.fromEntries(
      Object.entries(g.countries).map(([id, c]) => [
        id,
        { ...c, flows: c.flows ?? null, prices: c.prices ?? null },
      ]),
    )
    g = { ...g, countries }
  }
  // Phase 20b added large countries' terms: the next 1st sets them.
  if (!Object.values(g.countries).every((c) => c.largeFriends !== undefined)) {
    const countries = Object.fromEntries(
      Object.entries(g.countries).map(([id, c]) => [
        id,
        { ...c, largeFriends: c.largeFriends ?? null },
      ]),
    )
    g = { ...g, countries }
  }
  // Phase 22 added the AI's savings: each country's next think splits its treasury.
  if (!Object.values(g.countries).every((c) => c.savings !== undefined)) {
    const countries = Object.fromEntries(
      Object.entries(g.countries).map(([id, c]) => [id, { ...c, savings: c.savings ?? null }]),
    )
    g = { ...g, countries }
  }
  // It also added to the ledgers what a country's own routes paid for imports.
  if (!Object.values(g.countries).every((c) => typeof c.month.imports === 'number')) {
    const upgraded = <L extends Ledger | null>(l: L): L => l && { ...l, imports: l.imports ?? 0 }
    const countries = Object.fromEntries(
      Object.entries(g.countries).map(([id, c]) => [
        id,
        { ...c, month: upgraded(c.month), lastMonth: upgraded(c.lastMonth) },
      ]),
    )
    g = { ...g, countries }
  }
  // Phase 20a added the player's import switches.
  if (g.trade.imports === undefined) g = { ...g, trade: { ...g.trade, imports: STARTING_IMPORTS } }
  // Phase 18h added equipment upkeep and guilds' minerals to the ledgers, and the guilds' share.
  const current = (c: GameState['countries'][string]) =>
    typeof c.month.equipmentWanted === 'number' &&
    typeof c.month.minerals.guilds === 'number' &&
    typeof c.guildShare === 'number'
  if (!Object.values(g.countries).every(current)) {
    const upgraded = <L extends Ledger | null>(l: L): L =>
      l === null
        ? l
        : {
            ...l,
            minerals: { ...l.minerals, guilds: l.minerals.guilds ?? 0 },
            equipment: { ...l.equipment, upkeep: l.equipment.upkeep ?? 0 },
            equipmentWanted: l.equipmentWanted ?? 0,
          }
    const countries = Object.fromEntries(
      Object.entries(g.countries).map(([id, c]) => [
        id,
        {
          ...c,
          month: upgraded(c.month),
          lastMonth: upgraded(c.lastMonth),
          guildShare: c.guildShare ?? 1_000_000,
        },
      ]),
    )
    g = { ...g, countries }
  }
  // Phase 20b gave provinces luxuries of their own: the next day counts their kinds. Until then every foreign
  // luxury counted 1.5 times, and variety counted the countries bought from.
  const { luxuriesToday: day } = Object.values(g.countries)[0] ?? {}
  if (day && (day.kinds === undefined || day.worth === undefined)) {
    const old = (bought: Fixed) => mul(bought, 1_500_000)
    const upgraded = <L extends Ledger | null>(l: L): L => {
      if (l === null) return l
      const next: L & { luxuriesFrom?: unknown } = {
        ...l,
        luxuriesOwn: l.luxuriesOwn ?? 0,
        luxuriesWorth: l.luxuriesWorth ?? old(l.luxuriesBought),
        luxuryKinds: l.luxuryKinds ?? [],
      }
      delete next.luxuriesFrom
      return next
    }
    const countries = Object.fromEntries(
      Object.entries(g.countries).map(([id, c]) => [
        id,
        {
          ...c,
          month: upgraded(c.month),
          lastMonth: upgraded(c.lastMonth),
          luxuriesToday: {
            ...c.luxuriesToday,
            worth: c.luxuriesToday.worth ?? old(c.luxuriesToday.bought),
            kinds: c.luxuriesToday.kinds ?? {},
          },
        },
      ]),
    )
    g = { ...g, countries }
  }
  return g
}
