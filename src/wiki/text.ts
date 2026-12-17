import type { Token } from 'marked'
import { keyLabels, type Keys } from '../ui/hotkey-label'
import { UI_TEXT } from '../ui/text-keys'
import type { WikiArticle } from './article'
import {
  hotkeyRows,
  isBoundAction,
  soleTablePlaceholder,
  type PlaceholderData,
  speedRows,
  terrainRows,
  buildingRows,
  splitPlaceholders,
  valuePlaceholderText,
} from './placeholders'

const BLOCKS = new Set(['paragraph', 'heading', 'list_item'])

/**
 * The article's text as the player reads it: markup dropped, placeholders filled in, one line per block.
 * Search indexes this, so a search for a key name finds the articles that show it.
 */
export function articlePlainText(article: WikiArticle, keys: Keys, data: PlaceholderData): string {
  return article.tokens.map((t) => tokenText(t, keys, data)).join('')
}

function tokenText(token: Token, keys: Keys, data: PlaceholderData): string {
  if (soleTablePlaceholder(token) === 'speeds') {
    return speedRows(data.speeds, data.text)
      .map((r) => `x${r.speed} ${r.daysPerSecond} ${r.perDay}\n`)
      .join('')
  }
  if (soleTablePlaceholder(token) === 'terrains') {
    return terrainRows(data)
      .map((r) => `${r.name}\n`)
      .join('')
  }
  if (soleTablePlaceholder(token) === 'buildings') {
    return buildingRows(data)
      .map((r) => `${r.name} ${r.effect} ${r.where}\n`)
      .join('')
  }
  if (soleTablePlaceholder(token) === 'hotkeys') {
    return hotkeyRows(keys, data.text)
      .map(
        (r) =>
          [r.name, r.keys.join(data.text.t(UI_TEXT.wikiKeyOr)), r.note].filter(Boolean).join(' ') +
          '\n',
      )
      .join('')
  }
  const all = (tokens: Token[]) => tokens.map((t) => tokenText(t, keys, data)).join('')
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
      .map((p) => (typeof p === 'string' ? p : placeholderText(p.kind, p.arg, keys, data)))
      .join('')
  }
  return ''
}

function placeholderText(kind: string, arg: string, keys: Keys, data: PlaceholderData): string {
  if (kind === 'key' && isBoundAction(arg, keys.bindings)) {
    return keyLabels(arg, keys).join(data.text.t(UI_TEXT.wikiKeyOr))
  }
  const value = valuePlaceholderText(kind, arg, data)
  if (value !== null) return value
  return `{${kind}:${arg}}`
}
