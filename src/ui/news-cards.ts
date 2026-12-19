import {
  entryCountries,
  touchesPlayer,
  type GameRules,
  type GameState,
  type LogEntry,
} from '../sim'

// News cards: world news that touches the player without naming them (a neighbour's war, an ally's treaty)
// shows at the lower right for a while instead of as a pop-up, and never holds the clock. Cards live in the
// interface only: a save keeps none.

/** How long a card shows, in real seconds. */
export const CARD_SECONDS = 10
/** How many cards show at once; older ones close early to make room. */
export const MAX_CARDS = 4

export interface NewsCard {
  id: number
  entry: LogEntry
  /** Real seconds left before it closes. */
  left: number
}

/**
 * The entries of `game.log` that weren't in `before` (the same objects: an entry already logged is never news
 * again) and that touch the player without naming them, oldest first. Those the player already hears of as a
 * pop-up are left out.
 */
export function newsEntries(
  game: GameState,
  rules: GameRules,
  before: readonly LogEntry[],
): LogEntry[] {
  const player = game.player
  if (player === null) return []
  const seen = new Set(before)
  const popUps = new Set(
    (game.countries[player]?.pending ?? []).flatMap((p) =>
      p.kind === 'notice' && p.notice === 'world' ? [p.entry] : [],
    ),
  )
  return game.log.filter((entry) => {
    if (seen.has(entry) || popUps.has(entry)) return false
    const countries = entryCountries(entry)
    return !countries.includes(player) && touchesPlayer(game, rules, countries)
  })
}

/** `entries` (oldest first) as cards on top of `cards`, newest first, at most `MAX_CARDS`; ids from `nextId`. */
export function withNewCards(
  cards: readonly NewsCard[],
  entries: readonly LogEntry[],
  nextId: number,
): NewsCard[] {
  const added = entries.map((entry, i) => ({ id: nextId + i, entry, left: CARD_SECONDS }))
  return [...added.reverse(), ...cards].slice(0, MAX_CARDS)
}

/** `cards` after `seconds` of real time: the time left drops, and those out of time close. */
export function tickCards(cards: readonly NewsCard[], seconds: number): NewsCard[] {
  return cards.map((c) => ({ ...c, left: c.left - seconds })).filter((c) => c.left > 0)
}
