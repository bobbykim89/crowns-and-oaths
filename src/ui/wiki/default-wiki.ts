import { defaultKeyBindings } from '../../data/key-bindings'
import { articleSources } from '../../data/wiki/articles'
import { WIKI_TOPICS } from '../../data/wiki/topics'
import { buildLibrary } from '../../wiki/library'
import { createWiki, type Wiki } from '../../wiki/search'

/** The game's wiki: the bundled articles, parsed and indexed once at startup. */
export const defaultWiki: Wiki = createWiki(
  buildLibrary(articleSources, WIKI_TOPICS),
  defaultKeyBindings,
)
