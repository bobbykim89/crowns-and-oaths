import { createContext, useContext } from 'react'
import { useText } from './content-context'
import { UI_TEXT } from './text-keys'

// Links from tooltips and panels into the wiki. The app provides how titles are found and articles opened.

export interface WikiLinks {
  title(articleId: string): string
  open(articleId: string): void
}

const WikiLinksContext = createContext<WikiLinks | null>(null)

export const WikiLinksProvider = WikiLinksContext.Provider

/** A link to a wiki article, labelled with its title. */
export function WikiLink({ article }: { article: string }) {
  const links = useContext(WikiLinksContext)
  const text = useText()
  if (!links) throw new Error('WikiLink outside a WikiLinksProvider')
  return (
    <button
      type="button"
      className="wiki-link"
      // Like every game button, a mouse press never takes focus; Tab still reaches it.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => links.open(article)}
    >
      {text.t(UI_TEXT.tooltipSee, { article: links.title(article) })}
    </button>
  )
}
