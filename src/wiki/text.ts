import type { Token } from 'marked'
import type { KeyBindings } from '../data/key-bindings'
import { keyLabels } from '../ui/hotkey-label'
import type { WikiArticle } from './article'
import { hotkeyRows, soleTablePlaceholder, splitPlaceholders } from './placeholders'

const BLOCKS = new Set(['paragraph', 'heading', 'list_item'])

/**
 * The article's text as the player reads it: markup dropped, placeholders filled in, one line per block.
 * Search indexes this, so a search for a key name finds the articles that show it.
 */
export function articlePlainText(article: WikiArticle, bindings: KeyBindings): string {
  return article.tokens.map((t) => tokenText(t, bindings)).join('')
}

function tokenText(token: Token, bindings: KeyBindings): string {
  if (soleTablePlaceholder(token) === 'hotkeys') {
    return hotkeyRows(bindings)
      .map((r) => [r.name, r.keys.join(' or '), r.note].filter(Boolean).join(' ') + '\n')
      .join('')
  }
  const all = (tokens: Token[]) => tokens.map((t) => tokenText(t, bindings)).join('')
  switch (token.type) {
    case 'list':
      return all(token.items)
    case 'table': {
      const rows = [token.header, ...token.rows] as { tokens: Token[] }[][]
      return rows.map((cells) => cells.map((c) => all(c.tokens)).join(' ') + '\n').join('')
    }
    case 'br':
      return ' '
  }
  if ('tokens' in token && token.tokens) {
    return all(token.tokens) + (BLOCKS.has(token.type) ? '\n' : '')
  }
  if (token.type === 'text' || token.type === 'escape') {
    return splitPlaceholders(token.text)
      .map((p) => (typeof p === 'string' ? p : placeholderText(p.kind, p.arg, bindings)))
      .join('')
  }
  return ''
}

function placeholderText(kind: string, arg: string, bindings: KeyBindings): string {
  if (kind === 'key' && arg in bindings) {
    return keyLabels(arg as keyof KeyBindings, bindings).join(' or ')
  }
  return `{${kind}:${arg}}`
}
