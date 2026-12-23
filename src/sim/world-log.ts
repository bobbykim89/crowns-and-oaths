import { hasTreaty } from './diplomacy'
import type { TreatyKind } from './diplomacy-rules'
import { borders } from './event-effects'
import type { GameRules, GameState } from './game'
import { notify } from './succession'

// The world log: what happened between countries anywhere (wars, peaces, coalitions), newest last, the last
// `rules.world.logEntries` kept. The player hears of an entry naming them as a notice; of one that only
// touches them (a neighbour's, ally's or partner's), as a news card.

export type LogEntry =
  | { day: number; kind: 'warDeclared'; attackers: readonly string[]; defenders: readonly string[] }
  | {
      day: number
      kind: 'peace'
      war: { attacker: string; defender: string }
      /** Everyone who fought, the leaders among them: whom the news touches. */
      sides: { attackers: readonly string[]; defenders: readonly string[] }
      /** The leader who offered a peace with provinces or terms; null for a white peace. */
      winner: string | null
      provinces: readonly string[]
    }
  | { day: number; kind: 'separatePeace'; leaver: string; with: string }
  | { day: number; kind: 'coalition'; against: string }
  /** A treaty signed between `a` (who proposed) and `b`; embassies aren't logged. */
  | { day: number; kind: 'treatySigned'; treaty: TreatyKind; a: string; b: string }
  | { day: number; kind: 'treatyBroken'; treaty: TreatyKind; breaker: string; partner: string }
  /** A raid's first take from `victim`, off `zone`. */
  | { day: number; kind: 'raid'; raider: string; victim: string; zone: string }
  /** A member who left the federation. */
  | { day: number; kind: 'leftFederation'; member: string }
  /** A great revolt of `country`'s by `cause`, at its stage. */
  | {
      day: number
      kind: 'greatRevolt'
      country: string
      cause: string
      stage: 'rose' | 'beaten' | 'brokeAway'
    }
  /** A colony `country` settled. */
  | { day: number; kind: 'colonySettled'; country: string; province: string }
  /** Land that broke away `country` settled. */
  | { day: number; kind: 'landSettled'; country: string; province: string }
  /** A committing (once-only) decision `country` took. */
  | { day: number; kind: 'decision'; country: string; decision: string }
  /** An AI country that moved from one of its stages to another, of its goal profile `profile`. */
  | {
      day: number
      kind: 'stageChanged'
      country: string
      profile: string
      from: string
      to: string
    }

/** A log entry before it is dated: `withLog` dates it today. */
export type NewLogEntry = LogEntry extends infer E
  ? E extends LogEntry
    ? Omit<E, 'day'>
    : never
  : never

/** The world's own rules: how many log entries are kept. */
export interface WorldRules {
  logEntries: number
}

/** `entry` dated today and added to the log, newest last, keeping the last `logEntries`. */
export function withLog(state: GameState, rules: GameRules, entry: NewLogEntry): GameState {
  const log = [...state.log, { ...entry, day: state.day } as LogEntry]
  const keep = rules.world.logEntries
  return { ...state, log: log.length > keep ? log.slice(log.length - keep) : log }
}

/**
 * Whether news of `countries` touches the player: the player is one of them, or one is allied or pacted with
 * the player, or borders the player by land.
 */
export function touchesPlayer(
  state: GameState,
  rules: GameRules,
  countries: readonly string[],
): boolean {
  const player = state.player
  if (player === null) return false
  return countries.some(
    (c) =>
      c === player ||
      hasTreaty(state, rules, 'alliance', c, player) ||
      hasTreaty(state, rules, 'defensivePact', c, player) ||
      borders(state, rules, c, player),
  )
}

/** The countries `entry` names, its leaders first: whom its news is about. */
export function entryCountries(entry: LogEntry): readonly string[] {
  switch (entry.kind) {
    case 'warDeclared':
      return [...entry.attackers, ...entry.defenders]
    case 'peace': {
      const { attacker, defender } = entry.war
      const rest = [...entry.sides.attackers, ...entry.sides.defenders]
      return [attacker, defender, ...rest.filter((c) => c !== attacker && c !== defender)]
    }
    case 'separatePeace':
      return [entry.leaver, entry.with]
    case 'coalition':
      return [entry.against]
    case 'treatySigned':
      return [entry.a, entry.b]
    case 'treatyBroken':
      return [entry.breaker, entry.partner]
    case 'raid':
      return [entry.raider, entry.victim]
    case 'leftFederation':
      return [entry.member]
    case 'greatRevolt':
    case 'colonySettled':
    case 'landSettled':
    case 'decision':
    case 'stageChanged':
      return [entry.country]
  }
}

/**
 * `entry` logged, and told to the player as a notice (a pop-up) when it names them among `countries`. News
 * that touches the player without naming them shows as a card (the interface's), read from the log.
 */
export function withNews(
  state: GameState,
  rules: GameRules,
  entry: NewLogEntry,
  countries: readonly string[],
): GameState {
  const s = withLog(state, rules, entry)
  if (s.player === null || !countries.includes(s.player)) return s
  return notify(s, { notice: 'world', country: s.player, entry: s.log.at(-1)! })
}
