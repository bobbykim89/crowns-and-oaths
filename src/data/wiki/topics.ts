/** A group of wiki articles, shown as a heading in the wiki's article list. */
export interface WikiTopic {
  id: string
  title: string
}

/** Every topic, in display order. A topic with no articles is not shown. */
export const WIKI_TOPICS: readonly WikiTopic[] = [
  { id: 'controls', title: 'Controls' },
  { id: 'time', title: 'Time' },
]

/** The article the wiki shows the first time it opens. */
export const WIKI_START_ARTICLE = 'using-the-wiki'
