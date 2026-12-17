import { createElement, type ReactNode } from 'react'
import type { Token, Tokens } from 'marked'
import type { WikiArticle } from '../../wiki/article'
import {
  isBoundAction,
  soleTablePlaceholder,
  splitPlaceholders,
  valuePlaceholderText,
  type PlaceholderData,
} from '../../wiki/placeholders'
import { useContent } from '../content-context'
import { keyLabels, type Keys } from '../hotkey-label'
import { HotkeysTable } from './HotkeysTable'
import { KeyCaps } from './KeyCaps'
import { SpeedsTable } from './SpeedsTable'
import { BuildingsTable } from './BuildingsTable'
import { CountriesTable } from './CountriesTable'
import { TerrainsTable } from './TerrainsTable'

interface ArticleViewProps {
  article: WikiArticle
  /** The player's keys, which `{key:}` and the Hotkeys table show. */
  keys: Keys
  /** Whether a link target exists; a link to a missing article shows as plain text. */
  hasArticle: (id: string) => boolean
  onOpen: (id: string) => void
}

type Context = Omit<ArticleViewProps, 'article'> & { data: PlaceholderData }

/**
 * An article, built from `marked`'s tokens as React elements. No HTML string is ever injected: anything
 * outside the supported Markdown (which the article test rejects) shows as its source text.
 */
export function ArticleView({ article, ...props }: ArticleViewProps) {
  const ctx: Context = { ...props, data: useContent() }
  return (
    <article className="wiki-article">
      <h2>{article.title}</h2>
      {blocks(article.tokens, ctx)}
    </article>
  )
}

function blocks(tokens: Token[], ctx: Context): ReactNode[] {
  return tokens.map((token, i) => block(token, ctx, i))
}

function block(token: Token, ctx: Context, key: number): ReactNode {
  const table = soleTablePlaceholder(token)
  if (table !== null) {
    if (table === 'hotkeys') return <HotkeysTable key={key} keys={ctx.keys} />
    if (table === 'speeds') return <SpeedsTable key={key} />
    if (table === 'terrains') return <TerrainsTable key={key} />
    if (table === 'countries') return <CountriesTable key={key} />
    if (table === 'buildings') return <BuildingsTable key={key} />
    return <p key={key}>{token.raw}</p>
  }
  switch (token.type) {
    case 'space':
      return null
    case 'heading':
      // The article title is the h2, so ## headings become h3.
      return createElement(`h${Math.min(token.depth + 1, 6)}`, { key }, inline(token.tokens, ctx))
    case 'paragraph':
      return <p key={key}>{inline(token.tokens, ctx)}</p>
    case 'text':
      // A tight list item's content.
      return (
        <span key={key}>
          {token.tokens ? inline(token.tokens, ctx) : withPlaceholders(token.text, ctx)}
        </span>
      )
    case 'list': {
      const items = (token as Tokens.List).items.map((item, i) => (
        <li key={i}>{blocks(item.tokens, ctx)}</li>
      ))
      return token.ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>
    }
    case 'table': {
      const t = token as Tokens.Table
      return (
        <table key={key}>
          <thead>
            <tr>
              {t.header.map((cell, i) => (
                <th key={i}>{inline(cell.tokens, ctx)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, i) => (
                  <td key={i}>{inline(cell.tokens, ctx)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )
    }
    default:
      return <p key={key}>{token.raw}</p>
  }
}

function inline(tokens: Token[] | undefined, ctx: Context): ReactNode[] {
  return (tokens ?? []).map((token, key) => {
    switch (token.type) {
      case 'text':
        return token.tokens ? (
          <span key={key}>{inline(token.tokens, ctx)}</span>
        ) : (
          withPlaceholders(token.text, ctx, key)
        )
      case 'escape':
        return token.text
      case 'strong':
        return <strong key={key}>{inline(token.tokens, ctx)}</strong>
      case 'em':
        return <em key={key}>{inline(token.tokens, ctx)}</em>
      case 'br':
        return <br key={key} />
      case 'link': {
        const id = token.href.startsWith('wiki:') ? token.href.slice(5) : null
        if (id === null || !ctx.hasArticle(id))
          return <span key={key}>{inline(token.tokens, ctx)}</span>
        return (
          <a
            key={key}
            href="#"
            className="wiki-link"
            // Like every game button, a link never takes focus: the cursor stays in the search box.
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.preventDefault()
              ctx.onOpen(id)
            }}
          >
            {inline(token.tokens, ctx)}
          </a>
        )
      }
      default:
        return token.raw
    }
  })
}

/** Text with its `{key:…}` placeholders drawn as key caps; an unknown placeholder shows its source. */
function withPlaceholders(text: string, ctx: Context, key?: number): ReactNode {
  return (
    <span key={key}>
      {splitPlaceholders(text).map((part, i) => {
        if (typeof part === 'string') return part
        if (part.kind === 'key' && isBoundAction(part.arg, ctx.keys.bindings)) {
          return <KeyCaps key={i} labels={keyLabels(part.arg, ctx.keys)} />
        }
        const value = valuePlaceholderText(part.kind, part.arg, ctx.data)
        if (value !== null) return value
        return part.raw
      })}
    </span>
  )
}
