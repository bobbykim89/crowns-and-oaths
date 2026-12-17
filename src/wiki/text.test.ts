import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { defaultKeyBindings } from '../data/key-bindings'
import { parseArticle } from './article'
import { UI_TEXT } from '../ui/text-keys'
import { articlePlainText } from './text'

const content = await loadBaseContent()
const header = '---\ntitle: T\ntopic: controls\norder: 1\n---\n\n'

test('placeholders are resolved and markup is dropped', () => {
  const a = parseArticle('a', header + 'Press {key:speed.pause} to pause. **Bold** [link](wiki:b).')
  expect(articlePlainText(a, defaultKeyBindings, content)).toContain(
    'Press Space to pause. Bold link.',
  )
})

test('several keys are joined with "or"', () => {
  const a = parseArticle('a', header + 'Move with {key:pan.up}.')
  expect(articlePlainText(a, defaultKeyBindings, content)).toContain('Move with Up or W.')
})

test('lists and tables contribute their text once', () => {
  const a = parseArticle('a', header + '- alpha\n- beta\n\n| Col |\n|---|\n| gamma |')
  const text = articlePlainText(a, defaultKeyBindings, content)
  expect(text.match(/alpha/g)).toHaveLength(1)
  expect(text).toContain('beta')
  expect(text).toContain('gamma')
})

test('the hotkeys table contributes names, keys and notes', () => {
  const text = articlePlainText(
    parseArticle('h', header + '{table:hotkeys}'),
    defaultKeyBindings,
    content,
  )
  expect(text).toContain('Open Economy E')
  expect(text).toContain('Quick save Ctrl+S')
  expect(text).not.toContain('Coming in Phase 14')
})

test('an inherited name in a key placeholder stays as source text instead of throwing', () => {
  const a = parseArticle('a', header + 'Press {key:constructor}.')
  expect(articlePlainText(a, defaultKeyBindings, content)).toContain('Press {key:constructor}.')
})

test('time placeholders resolve in plain text', () => {
  const start = parseArticle('a', header + 'From {date:start}.')
  expect(articlePlainText(start, defaultKeyBindings, content)).toContain('From 1 January 149.')
  const speeds = parseArticle('a', header + '{table:speeds}')
  expect(articlePlainText(speeds, defaultKeyBindings, content)).toContain('x5 10 0.1 seconds')
})

test('the word between keys in plain text comes from the localization files', () => {
  const slash = {
    ...content,
    text: {
      ...content.text,
      t: (key: string, params?: Readonly<Record<string, string | number>>) =>
        key === UI_TEXT.wikiKeyOr ? ' / ' : content.text.t(key, params),
    },
  }
  const a = parseArticle('a', header + 'Move with {key:pan.up}.')
  expect(articlePlainText(a, defaultKeyBindings, slash)).toContain('Move with Up / W.')
})

test('the terrains table contributes the terrain names to the search text', () => {
  const a = parseArticle('a', header + '{table:terrains}')
  expect(articlePlainText(a, defaultKeyBindings, content)).toContain('Desert\nJungle\nMarsh')
})

test('the buildings table contributes the building names to the search text', () => {
  const a = parseArticle('a', header + '{table:buildings}')
  expect(articlePlainText(a, defaultKeyBindings, content)).toContain('Artisan guild')
})
