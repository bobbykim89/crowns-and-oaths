import { WIKI_START_ARTICLE } from '../data/wiki/topics'

/** Which article the wiki shows, and the articles Back returns to, oldest first. */
export interface WikiNav {
  current: string
  back: readonly string[]
}

export const initialWikiNav: WikiNav = { current: WIKI_START_ARTICLE, back: [] }

/** Shows an article; the one it replaces becomes a Back step. Showing the current article changes nothing. */
export function openArticle(nav: WikiNav, id: string): WikiNav {
  if (id === nav.current) return nav
  return { current: id, back: [...nav.back, nav.current] }
}

/** Returns to the previous article. With no history, changes nothing. */
export function goBack(nav: WikiNav): WikiNav {
  const previous = nav.back.at(-1)
  if (previous === undefined) return nav
  return { current: previous, back: nav.back.slice(0, -1) }
}
