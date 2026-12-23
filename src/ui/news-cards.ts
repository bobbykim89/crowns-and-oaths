import { formatGameDate, type Text } from '../data/localization'
import {
  entryCountries,
  fromDayNumber,
  touchesPlayer,
  type GameRules,
  type GameState,
  type Headline,
  type LogEntry,
} from '../sim'
import { countryName } from './country-name'
import { textProvinceName } from './event-view'
import { UI_TEXT } from './text-keys'

// News cards: world news that touches the player without naming them (a neighbour's war, an ally's treaty),
// and the player's headlines (provinces taken by their side or from them), show at the lower right for a
// while instead of as a pop-up, and never hold the clock. Cards live in the interface only: a save keeps none.

/** How long a card shows, in real seconds. */
export const CARD_SECONDS = 10
/** How many cards show at once; older ones close early to make room. */
export const MAX_CARDS = 4

/** What a card shows: an entry of the world log, or one of the player's headlines. */
export type NewsItem = { kind: 'log'; entry: LogEntry } | { kind: 'headline'; headline: Headline }

export interface NewsCard {
  id: number
  item: NewsItem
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

/**
 * The player's headlines that weren't in `before` (the same objects: a headline already seen is never news
 * again), oldest first.
 */
export function newHeadlines(game: GameState, before: readonly Headline[]): Headline[] {
  const player = game.player
  if (player === null) return []
  const seen = new Set(before)
  return (game.countries[player]?.headlines ?? []).filter((h) => !seen.has(h))
}

/** The keys of the headlines that name a country, each with `{country}`. */
const COUNTRY_LINES = {
  claimJustified: UI_TEXT.newsClaimJustified,
  claimGained: UI_TEXT.newsClaimGained,
  justifyingOnUs: UI_TEXT.newsJustifyingOnUs,
  claimOnUs: UI_TEXT.newsClaimOnUs,
} as const

/**
 * A headline's line: "We took Valdren", "Aidmir retook Valdren" (an ally), "Valdren was taken by Aidmir";
 * "Aidmir now has a claim on us", "Aidmir insulted us: we can't improve relations until 1 March 196".
 */
export function headlineLine(game: GameState, rules: GameRules, text: Text, h: Headline): string {
  if (h.kind === 'insulted') {
    const date = formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, h.until))
    return text.t(UI_TEXT.newsInsulted, { country: countryName(game, text, h.country), date })
  }
  if ('country' in h) {
    return text.t(COUNTRY_LINES[h.kind], { country: countryName(game, text, h.country) })
  }
  const province = textProvinceName(text)(h.province)
  const country = countryName(game, text, h.by)
  if (h.kind === 'lost') return text.t(UI_TEXT.newsLost, { province, country })
  const ours = h.by === game.player
  const key =
    h.kind === 'took'
      ? ours
        ? UI_TEXT.newsTook
        : UI_TEXT.newsAllyTook
      : ours
        ? UI_TEXT.newsRetook
        : UI_TEXT.newsAllyRetook
  return text.t(key, { province, country })
}

/** `items` (oldest first) as cards on top of `cards`, newest first, at most `MAX_CARDS`; ids from `nextId`. */
export function withNewCards(
  cards: readonly NewsCard[],
  items: readonly NewsItem[],
  nextId: number,
): NewsCard[] {
  const added = items.map((item, i) => ({ id: nextId + i, item, left: CARD_SECONDS }))
  return [...added.reverse(), ...cards].slice(0, MAX_CARDS)
}

/** `cards` after `seconds` of real time: the time left drops, and those out of time close. */
export function tickCards(cards: readonly NewsCard[], seconds: number): NewsCard[] {
  return cards.map((c) => ({ ...c, left: c.left - seconds })).filter((c) => c.left > 0)
}
