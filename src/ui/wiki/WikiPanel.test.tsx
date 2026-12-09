// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import { defaultKeyBindings } from '../../data/key-bindings'
import { loadBaseContent } from '../../../tests/support/base-content'
import { buildLibrary } from '../../wiki/library'
import { initialWikiNav, type WikiNav } from '../../wiki/nav'
import { createWiki } from '../../wiki/search'
import { ContentProvider } from '../content-context'
import { WikiPanel } from './WikiPanel'

afterEach(cleanup)

const content = await loadBaseContent()
const defaultWiki = createWiki(
  buildLibrary(content.wiki.sources, content.wiki.topics),
  defaultKeyBindings,
  content,
)
const withContent = (node: ReactNode) => <ContentProvider content={content}>{node}</ContentProvider>

function renderPanel(nav: WikiNav = initialWikiNav('using-the-wiki')) {
  const calls = { opened: [] as string[], back: 0, closed: 0 }
  render(
    withContent(
      <WikiPanel
        wiki={defaultWiki}
        nav={nav}
        bindings={defaultKeyBindings}
        onOpen={(id) => calls.opened.push(id)}
        onBack={() => calls.back++}
        onClose={() => calls.closed++}
      />,
    ),
  )
  return calls
}

const searchbox = () => screen.getByRole('searchbox')
const results = () => [...document.querySelectorAll<HTMLElement>('[data-result-id]')]
const resultTitles = () => results().map((r) => r.querySelector('.result-title')?.textContent)
const resultIds = () => results().map((r) => r.dataset.resultId)
const type = (value: string) => fireEvent.change(searchbox(), { target: { value } })
const key = (k: string) => fireEvent.keyDown(searchbox(), { key: k })

test('the search box has the cursor when the panel opens', () => {
  renderPanel()
  expect(document.activeElement).toBe(searchbox())
})

test('with an empty search, the topic list shows and the open article is marked', () => {
  renderPanel({ current: 'hotkeys', back: [] })
  expect(screen.getByText('Controls')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Hotkeys' }).getAttribute('aria-current')).toBe('page')
  expect(screen.getByRole('heading', { level: 2, name: 'Hotkeys' })).toBeTruthy()
})

test('clicking an article in the list opens it', () => {
  const calls = renderPanel()
  fireEvent.click(screen.getByRole('button', { name: 'Map modes' }))
  expect(calls.opened).toEqual(['map-modes'])
})

test('typing shows results with their topic; Enter opens the top one', () => {
  const calls = renderPanel()
  type('hotkys')
  expect(resultTitles()[0]).toBe('Hotkeys')
  expect(results()[0]?.textContent).toContain('Controls')
  key('Enter')
  expect(calls.opened).toEqual(['hotkeys'])
})

test('Down moves the highlight; new typing resets it to the top', () => {
  const calls = renderPanel()
  type('map')
  expect(results().length).toBeGreaterThan(1)
  key('ArrowDown')
  key('Enter')
  expect(calls.opened[0]).toBe(resultIds()[1])
  type('map m')
  key('Enter')
  expect(calls.opened[1]).toBe(resultIds()[0])
})

test('the highlight stops at the ends of the results', () => {
  const calls = renderPanel()
  type('map')
  key('ArrowUp')
  key('Enter')
  expect(calls.opened[0]).toBe(resultIds()[0])
  // More presses than there are results: the highlight stays on the last.
  const count = resultIds().length
  for (let i = 0; i < count + 5; i++) key('ArrowDown')
  key('Enter')
  expect(calls.opened[1]).toBe(resultIds().at(-1))
})

test('no match shows a message and Enter does nothing', () => {
  const calls = renderPanel()
  type('xqzvw')
  expect(screen.getByText('No articles match "xqzvw"')).toBeTruthy()
  key('Enter')
  expect(calls.opened).toEqual([])
})

test('clearing the search shows the topic list again', () => {
  renderPanel()
  type('map')
  type('')
  expect(results()).toHaveLength(0)
  expect(screen.getByText('Controls')).toBeTruthy()
})

test('Back is disabled with no history and calls onBack otherwise', () => {
  const calls = renderPanel()
  fireEvent.click(screen.getByTitle('Back'))
  expect(screen.getByTitle('Back').getAttribute('aria-disabled')).toBe('true')
  expect(calls.back).toBe(0)
  cleanup()
  const more = renderPanel({ current: 'hotkeys', back: ['using-the-wiki'] })
  fireEvent.click(screen.getByTitle('Back'))
  expect(more.back).toBe(1)
})

test('list items and results never take focus', () => {
  renderPanel()
  expect(fireEvent.mouseDown(screen.getByRole('button', { name: 'Hotkeys' }))).toBe(false)
  type('hotkeys')
  expect(fireEvent.mouseDown(results()[0]!)).toBe(false)
})

test('the close button closes the wiki', () => {
  const calls = renderPanel()
  fireEvent.click(screen.getByTitle('Close (Esc)'))
  expect(calls.closed).toBe(1)
})

test('a newly opened article starts at the top, and Back stays in view', () => {
  const panel = (nav: WikiNav) =>
    withContent(
      <WikiPanel
        wiki={defaultWiki}
        nav={nav}
        bindings={defaultKeyBindings}
        onOpen={() => {}}
        onBack={() => {}}
        onClose={() => {}}
      />,
    )
  const { rerender } = render(panel({ current: 'moving-the-map', back: [] }))
  const scroller = () => document.querySelector<HTMLElement>('.wiki-article-scroll')!
  scroller().scrollTop = 400
  rerender(panel({ current: 'hotkeys', back: ['moving-the-map'] }))
  expect(scroller().scrollTop).toBe(0)
  expect(screen.getByTitle('Back').closest('.wiki-article-scroll')).toBeNull()
})
