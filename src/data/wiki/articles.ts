import type { ArticleSource } from '../../wiki/library'

// Every Markdown file in articles/, bundled into the app at build time, so nothing is read from disk while
// the game runs. Adding an article is adding a file.
const files = import.meta.glob<string>('./articles/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** The raw article files, by id (the file name without `.md`), sorted by id. */
export const articleSources: readonly ArticleSource[] = Object.entries(files)
  .map(([path, source]) => ({ id: path.slice(path.lastIndexOf('/') + 1, -'.md'.length), source }))
  .sort((a, b) => a.id.localeCompare(b.id))
