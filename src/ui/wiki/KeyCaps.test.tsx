// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { loadBaseContent } from '../../../tests/support/base-content'
import type { Text } from '../../data/localization'
import { ContentProvider } from '../content-context'
import { UI_TEXT } from '../text-keys'
import { KeyCaps } from './KeyCaps'

afterEach(cleanup)

const content = await loadBaseContent()

/** The base English, with the word between key caps replaced. */
const withKeyOr = (or: string): Text => ({
  ...content.text,
  t: (key, params) => (key === UI_TEXT.wikiKeyOr ? or : content.text.t(key, params)),
})

test('key caps are joined by the English "or"', () => {
  const { container } = render(
    <ContentProvider content={content}>
      <KeyCaps labels={['Up', 'W']} />
    </ContentProvider>,
  )
  expect(container.textContent).toBe('Up or W')
})

test('the word between key caps comes from the localization files', () => {
  const { container } = render(
    <ContentProvider content={{ ...content, text: withKeyOr(' / ') }}>
      <KeyCaps labels={['Up', 'W']} />
    </ContentProvider>,
  )
  expect(container.textContent).toBe('Up / W')
})
