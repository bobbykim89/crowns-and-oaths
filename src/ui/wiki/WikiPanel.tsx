import { useState, type KeyboardEvent, type MouseEvent } from 'react'
import type { KeyBindings } from '../../data/key-bindings'
import type { WikiNav } from '../../wiki/nav'
import type { Wiki } from '../../wiki/search'
import { CloseButton } from '../CloseButton'
import { GameButton } from '../GameButton'
import { ArticleView } from './ArticleView'

interface WikiPanelProps {
  wiki: Wiki
  nav: WikiNav
  bindings: KeyBindings
  /** Show an article: from the list, a search result or a link. */
  onOpen: (id: string) => void
  onBack: () => void
  onClose: () => void
}

/** Wiki controls never take focus from a mouse press, so the cursor stays in the search box. */
const keepFocus = (e: MouseEvent) => e.preventDefault()

/**
 * The wiki: a search box, the topic list or the search results on the left, and the open article on the
 * right. The search starts empty each time the wiki opens; the open article is kept in UI state.
 */
export function WikiPanel({ wiki, nav, bindings, onOpen, onBack, onClose }: WikiPanelProps) {
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState(0)
  const searching = query.trim() !== ''
  const hits = searching ? wiki.search(query) : []
  const article = wiki.library.articles.get(nav.current)

  const onSearchKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setHighlight((h) => Math.max(0, Math.min(hits.length - 1, h + step)))
    } else if (e.key === 'Enter') {
      const hit = hits[highlight]
      if (hit) onOpen(hit.id)
    }
  }

  return (
    <aside className="panel side-panel wiki-panel" data-testid="wiki-panel">
      <div className="panel-header">
        <h2>Wiki</h2>
        <CloseButton onClose={onClose} />
      </div>
      <input
        type="search"
        className="wiki-search"
        aria-label="Search the wiki"
        placeholder="Search…"
        autoFocus
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setHighlight(0)
        }}
        onKeyDown={onSearchKey}
      />
      <div className="wiki-body">
        <nav className="wiki-list" aria-label="Articles">
          {!searching &&
            wiki.library.topics.map(({ topic, articles }) => (
              <section key={topic.id}>
                <h3>{topic.title}</h3>
                <ul>
                  {articles.map((a) => (
                    <li key={a.id}>
                      <button
                        type="button"
                        aria-current={a.id === nav.current ? 'page' : undefined}
                        onMouseDown={keepFocus}
                        onClick={() => onOpen(a.id)}
                      >
                        {a.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          {searching && hits.length === 0 && <p>No articles match "{query.trim()}"</p>}
          {searching && hits.length > 0 && (
            <ul className="wiki-results" aria-label="Search results">
              {hits.map((hit, i) => (
                <li key={hit.id}>
                  <button
                    type="button"
                    data-result-id={hit.id}
                    className={i === highlight ? 'highlighted' : undefined}
                    aria-current={hit.id === nav.current ? 'page' : undefined}
                    onMouseDown={keepFocus}
                    onClick={() => onOpen(hit.id)}
                  >
                    <span className="result-title">{hit.title}</span>
                    <span className="result-topic">{hit.topic}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </nav>
        <div className="wiki-article-column">
          <GameButton
            label="← Back"
            tooltip="Back"
            disabled={nav.back.length === 0}
            onPress={onBack}
          />
          {/* Keyed on the article, so each one opens scrolled to the top. Back sits outside, always in view. */}
          <div className="wiki-article-scroll" key={nav.current}>
            {article ? (
              <ArticleView
                article={article}
                bindings={bindings}
                hasArticle={(id) => wiki.library.articles.has(id)}
                onOpen={onOpen}
              />
            ) : (
              <p>This article is missing.</p>
            )}
          </div>
        </div>
      </div>
    </aside>
  )
}
