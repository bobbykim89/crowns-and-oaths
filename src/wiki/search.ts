import MiniSearch from 'minisearch'
import type { KeyBindings } from '../data/key-bindings'
import type { WikiLibrary } from './library'
import type { PlaceholderData } from './placeholders'
import { articlePlainText } from './text'

/** One search result: the article's id and title, and its topic's title. */
export interface SearchHit {
  id: string
  title: string
  topic: string
}

/** The wiki the panel shows: its articles, and search over them. */
export interface Wiki {
  library: WikiLibrary
  /** Matching articles, best first. A blank query finds nothing. */
  search(query: string): SearchHit[]
}

/** Indexes every article in the library once. */
export function createWiki(
  library: WikiLibrary,
  bindings: KeyBindings,
  data: PlaceholderData,
): Wiki {
  const index = new MiniSearch<SearchHit & { keywords: string; text: string }>({
    fields: ['title', 'keywords', 'text'],
    storeFields: ['title', 'topic'],
    searchOptions: {
      boost: { title: 3, keywords: 2 },
      prefix: true,
      fuzzy: 0.2,
      combineWith: 'AND',
    },
  })
  index.addAll(
    library.topics.flatMap(({ topic, articles }) =>
      articles.map((a) => ({
        id: a.id,
        title: a.title,
        topic: topic.title,
        keywords: a.keywords.join(' '),
        text: articlePlainText(a, bindings, data),
      })),
    ),
  )
  return {
    library,
    search(query) {
      if (query.trim() === '') return []
      return index.search(query).map((r) => ({
        id: r.id as string,
        title: r.title as string,
        topic: r.topic as string,
      }))
    },
  }
}
