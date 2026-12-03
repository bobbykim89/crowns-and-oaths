import { walkTokens, type Token } from 'marked'
import type { KeyBindings } from '../data/key-bindings'
import { parseArticle, type WikiArticle } from './article'
import { placeholderProblem, soleTablePlaceholder, splitPlaceholders } from './placeholders'

/** A group of wiki articles, shown as a heading in the wiki's article list. */
export interface WikiTopic {
  id: string
  title: string
}

/** An article file before parsing: its id (the file name) and its text. */
export interface ArticleSource {
  id: string
  source: string
}

/** Every article that loaded, by id, and the topics that have articles, each with its articles in order. */
export interface WikiLibrary {
  articles: ReadonlyMap<string, WikiArticle>
  topics: readonly { topic: WikiTopic; articles: readonly WikiArticle[] }[]
}

/** The Markdown pieces articles may use. Anything else is reported by validateWiki. */
const ALLOWED_TOKENS = new Set([
  'space',
  'heading',
  'paragraph',
  'text',
  'strong',
  'em',
  'link',
  'list',
  'list_item',
  'table',
  'escape',
  'br',
])

/** Something that starts like a placeholder but isn't one the article can use, e.g. `{key: pan.up}`. */
const MALFORMED_PLACEHOLDER = /\{\s*[A-Za-z]+\s*:/

/** Calls `visit` on every token of the article, nested ones included (list items, table cells). */
export function walkArticle(article: WikiArticle, visit: (token: Token) => void): void {
  walkTokens(article.tokens, visit)
}

/**
 * Builds the library the game shows. It never throws: an article that fails to parse or names an unknown
 * topic is left out and logged. The article test (validateWiki) is what keeps such articles from shipping.
 */
export function buildLibrary(
  sources: readonly ArticleSource[],
  topics: readonly WikiTopic[],
): WikiLibrary {
  const topicIds = new Set(topics.map((t) => t.id))
  const articles = new Map<string, WikiArticle>()
  for (const { id, source } of sources) {
    try {
      const article = parseArticle(id, source)
      if (!topicIds.has(article.topic)) throw new Error(`unknown topic "${article.topic}"`)
      if (!articles.has(id)) articles.set(id, article)
    } catch (e) {
      console.error(`Wiki article ${id} left out: ${(e as Error).message}`)
    }
  }
  return {
    articles,
    topics: topics
      .map((topic) => ({
        topic,
        articles: [...articles.values()]
          .filter((a) => a.topic === topic.id)
          .sort((a, b) => a.order - b.order),
      }))
      .filter((t) => t.articles.length > 0),
  }
}

/** Every problem with the articles, one "<id>: <problem>" line each. Empty when the wiki is sound. */
export function validateWiki(
  sources: readonly ArticleSource[],
  topics: readonly WikiTopic[],
  bindings: KeyBindings,
  startId: string,
): string[] {
  const problems: string[] = []
  const topicIds = new Set(topics.map((t) => t.id))
  const ids = new Set(sources.map((s) => s.id))
  const seen = new Set<string>()
  const orders = new Map<string, string>() // "topic/order" → article id

  for (const { id, source } of sources) {
    const report = (problem: string) => problems.push(`${id}: ${problem}`)
    if (seen.has(id)) {
      report('duplicate article id')
      continue
    }
    seen.add(id)

    let article: WikiArticle
    try {
      article = parseArticle(id, source)
    } catch (e) {
      report((e as Error).message)
      continue
    }

    if (!topicIds.has(article.topic)) report(`unknown topic "${article.topic}"`)
    const orderKey = `${article.topic}/${article.order}`
    const holder = orders.get(orderKey)
    if (holder) report(`order ${article.order} is already used by ${holder} in ${article.topic}`)
    else orders.set(orderKey, id)

    // A {table:…} placeholder is only drawn when it fills a paragraph on its own; its text is fine there.
    const tableParagraphText = new Set<Token>()
    walkArticle(article, (token) => {
      if (soleTablePlaceholder(token) !== null && 'tokens' in token && token.tokens) {
        for (const child of token.tokens) tableParagraphText.add(child)
      }
      if (!ALLOWED_TOKENS.has(token.type)) report(`unsupported Markdown: ${token.type}`)
      if (token.type === 'heading' && token.depth < 2) {
        report('top-level heading: article headings start at ## (the title is the # heading)')
      }
      if (token.type === 'link') {
        const href: string = token.href
        if (!href.startsWith('wiki:')) report(`link to ${href}: only wiki: links are allowed`)
        else if (!ids.has(href.slice(5))) report(`link to ${href}: no such article`)
      }
      // Only leaf text: a list item's text token repeats its children's text.
      if (token.type === 'text' && !('tokens' in token && token.tokens)) {
        for (const part of splitPlaceholders(token.text)) {
          if (typeof part === 'string') {
            const bad = MALFORMED_PLACEHOLDER.exec(part)
            if (bad)
              report(
                `malformed placeholder starting "${bad[0]}": write {kind:arg}, lower-case kind`,
              )
            continue
          }
          const problem = placeholderProblem(part.kind, part.arg, bindings)
          if (problem) report(problem)
          else if (part.kind === 'table' && !tableParagraphText.has(token)) {
            report(`${part.raw} must be alone in its own paragraph`)
          }
        }
      }
    })
  }

  if (!ids.has(startId)) problems.push(`${startId}: the start article is missing`)
  return problems
}
