import { useEffect, useRef, useState } from 'react'
import { formatGameDate } from '../data/localization'
import { fromDayNumber, type GameState } from '../sim'
import { useContent } from './content-context'
import { newsEntries, tickCards, withNewCards, type NewsCard } from './news-cards'
import { UI_TEXT } from './text-keys'
import type { FrameSource } from './use-game-clock'
import { useDrag } from './use-drag'
import { logLine } from './world-log-view'

interface NewsCardsProps {
  /** Newest first. */
  cards: readonly NewsCard[]
  game: GameState
  /** The card was clicked: open the World log. */
  onOpen: (id: number) => void
  onClose: (id: number) => void
  /** The pointer came over the stack (true) or left it (false): its cards wait meanwhile. */
  onHover: (over: boolean) => void
}

/**
 * News from abroad at the lower right: one card per entry, newest on top. The stack drags as one, from anywhere
 * on it (a press that didn't drag still clicks), and stays where it was dragged, hidden while empty.
 */
export function NewsCards({ cards, game, onOpen, onClose, onHover }: NewsCardsProps) {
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
          onClick={() => onOpen(card.id)}
        >
          <div className="news-card-head">
            <span className="news-card-date">
              {formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, card.entry.day))}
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
          <p className="news-card-line">{logLine(game, text, card.entry)}</p>
        </div>
      ))}
    </section>
  )
}

interface NewsStackProps {
  game: GameState
  /** What ticks the cards: real seconds, as for the clock. */
  frames: FrameSource
  /** Whether the cards' time runs: not while the player has paused or the game menu is open. */
  running: boolean
  /** A card was clicked: show the World log. */
  onOpenLog: () => void
}

/**
 * The news cards and their time: each entry new to the log that touches the player without naming them shows
 * for `CARD_SECONDS` of real time while `running` and the pointer is off the stack. The log the stack first
 * saw is never news, so a game started or loaded shows none. Its own state, so a tick redraws only the stack.
 */
export function NewsStack({ game, frames, running, onOpenLog }: NewsStackProps) {
  const { rules } = useContent()
  const [cards, setCards] = useState<NewsCard[]>([])
  const [hover, setHover] = useState(false)
  const seen = useRef(game.log)
  const nextId = useRef(1)
  useEffect(() => {
    if (game.log === seen.current) return
    const entries = newsEntries(game, rules, seen.current)
    seen.current = game.log
    if (entries.length === 0) return
    const id = nextId.current
    nextId.current += entries.length
    setCards((c) => withNewCards(c, entries, id))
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
      onClose={close}
      onHover={setHover}
    />
  )
}
