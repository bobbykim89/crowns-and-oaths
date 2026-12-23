import { useEffect, useRef, useState } from 'react'
import { formatGameDate } from '../data/localization'
import { fromDayNumber, type GameState } from '../sim'
import { useContent } from './content-context'
import {
  headlineLine,
  newHeadlines,
  newsEntries,
  tickCards,
  withNewCards,
  type NewsCard,
  type NewsItem,
} from './news-cards'
import { UI_TEXT } from './text-keys'
import type { FrameSource } from './use-game-clock'
import { useDrag } from './use-drag'
import { logLine } from './world-log-view'

interface NewsCardsProps {
  /** Newest first. */
  cards: readonly NewsCard[]
  game: GameState
  /** A world-news card was clicked: open the World log. */
  onOpen: (id: number) => void
  /** A headline card was clicked: show its province. */
  onShowProvince: (id: number, province: string) => void
  /** A headline card naming a country (a claim, an insult) was clicked: show that country. */
  onShowCountry: (id: number, country: string) => void
  onClose: (id: number) => void
  /** The pointer came over the stack (true) or left it (false): its cards wait meanwhile. */
  onHover: (over: boolean) => void
}

/**
 * News from abroad and the player's headlines at the lower right: one card per item, newest on top. The stack drags as one, from anywhere
 * on it (a press that didn't drag still clicks), and stays where it was dragged, hidden while empty.
 */
export function NewsCards({
  cards,
  game,
  onOpen,
  onShowProvince,
  onShowCountry,
  onClose,
  onHover,
}: NewsCardsProps) {
  const { text, rules } = useContent()
  const { offset, handle } = useDrag()
  return (
    <section
      className="news-cards"
      data-testid="news-cards"
      hidden={cards.length === 0}
      style={{ translate: `${offset.x}px ${offset.y}px` }}
      onPointerEnter={() => onHover(true)}
      onPointerLeave={() => onHover(false)}
      {...handle}
    >
      {cards.map((card) => (
        <div
          key={card.id}
          className="panel news-card"
          data-testid="news-card"
          role="button"
          onClick={() => {
            if (card.item.kind === 'log') return onOpen(card.id)
            const h = card.item.headline
            if ('province' in h) onShowProvince(card.id, h.province)
            else onShowCountry(card.id, h.country)
          }}
        >
          <div className="news-card-head">
            <span className="news-card-date">
              {formatGameDate(
                text,
                rules.calendar,
                fromDayNumber(rules.calendar, dayOf(card.item)),
              )}
            </span>
            <button
              type="button"
              className="news-card-close"
              data-testid="news-card-close"
              title={text.t(UI_TEXT.newsClose)}
              aria-label={text.t(UI_TEXT.newsClose)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation()
                onClose(card.id)
              }}
            >
              ×
            </button>
          </div>
          <p className="news-card-line">
            {card.item.kind === 'headline'
              ? headlineLine(game, rules, text, card.item.headline)
              : logLine(game, text, card.item.entry)}
          </p>
        </div>
      ))}
    </section>
  )
}

const dayOf = (item: NewsItem) => (item.kind === 'log' ? item.entry.day : item.headline.day)

interface NewsStackProps {
  game: GameState
  /** What ticks the cards: real seconds, as for the clock. */
  frames: FrameSource
  /** Whether the cards' time runs: not while the player has paused or the game menu is open. */
  running: boolean
  /** A world-news card was clicked: show the World log. */
  onOpenLog: () => void
  /** A headline card was clicked: show its province. */
  onShowProvince: (province: string) => void
  /** A headline card naming a country was clicked: show that country. */
  onShowCountry: (country: string) => void
}

/**
 * The news cards and their time: each entry new to the log that touches the player without naming them, and
 * each new headline of the player's, shows for `CARD_SECONDS` of real time while `running` and the pointer is
 * off the stack. The log and headlines the stack first saw are never news, so a game started or loaded shows
 * none. Its own state, so a tick redraws only the stack.
 */
export function NewsStack({
  game,
  frames,
  running,
  onOpenLog,
  onShowProvince,
  onShowCountry,
}: NewsStackProps) {
  const { rules } = useContent()
  const [cards, setCards] = useState<NewsCard[]>([])
  const [hover, setHover] = useState(false)
  const headlines = (g: GameState) =>
    g.player === null ? [] : (g.countries[g.player]?.headlines ?? [])
  const seen = useRef(game.log)
  const seenHeadlines = useRef(headlines(game))
  const nextId = useRef(1)
  useEffect(() => {
    const now = headlines(game)
    if (game.log === seen.current && now === seenHeadlines.current) return
    const items: NewsItem[] = [
      ...(game.log === seen.current ? [] : newsEntries(game, rules, seen.current)).map((entry) => ({
        kind: 'log' as const,
        entry,
      })),
      ...(now === seenHeadlines.current ? [] : newHeadlines(game, seenHeadlines.current)).map(
        (headline) => ({ kind: 'headline' as const, headline }),
      ),
    ]
    seen.current = game.log
    seenHeadlines.current = now
    if (items.length === 0) return
    const id = nextId.current
    nextId.current += items.length
    setCards((c) => withNewCards(c, items, id))
  }, [game, rules])
  // The last card gone from under the pointer leaves no stack to leave: the next one's time runs.
  useEffect(() => {
    if (cards.length === 0) setHover(false)
  }, [cards.length])
  const ticking = useRef(false)
  ticking.current = running && !hover
  useEffect(
    () =>
      frames((seconds) => {
        if (ticking.current) setCards((c) => (c.length === 0 ? c : tickCards(c, seconds)))
      }),
    [frames],
  )
  const close = (id: number) => setCards((c) => c.filter((card) => card.id !== id))
  return (
    <NewsCards
      cards={cards}
      game={game}
      onOpen={(id) => {
        close(id)
        onOpenLog()
      }}
      onShowProvince={(id, province) => {
        close(id)
        onShowProvince(province)
      }}
      onShowCountry={(id, country) => {
        close(id)
        onShowCountry(country)
      }}
      onClose={close}
      onHover={setHover}
    />
  )
}
