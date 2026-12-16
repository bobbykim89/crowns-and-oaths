// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { WikiLinksProvider } from './wiki-link'
import type { WorldLogView } from './world-log-view'
import { WorldLogPanel } from './WorldLogPanel'

afterEach(cleanup)

const content = await loadBaseContent()
const render = (ui: ReactElement) =>
  renderBare(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ContentProvider content={content}>
        <WikiLinksProvider value={{ title: (id) => id, open: () => {} }}>
          {children}
        </WikiLinksProvider>
      </ContentProvider>
    ),
  })

const near = {
  date: '2 March 149',
  text: 'Aidmir declared war on Dagoria',
  touches: true,
  country: 'aidmir',
}
const far = {
  date: '1 March 149',
  text: 'Mercia won the war on Eccitia',
  touches: false,
  country: 'mercia',
}
const view = (onlyTouching: boolean): WorldLogView => ({
  rows: onlyTouching ? [near] : [near, far],
})

test('the World log lists its rows, keeps only what touches us when asked, and a row opens Diplomacy', () => {
  const onSelectCountry = vi.fn()
  const onClose = vi.fn()
  render(<WorldLogPanel view={view} onSelectCountry={onSelectCountry} onClose={onClose} />)
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('World log')
  const rows = () => screen.getAllByTestId('world-log-row').map((r) => r.textContent)
  expect(rows()).toEqual([`${near.date}${near.text}`, `${far.date}${far.text}`])
  const toggle = screen.getByTestId('world-log-touching')
  expect(toggle.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-pressed')).toBe('true')
  expect(rows()).toEqual([`${near.date}${near.text}`])
  fireEvent.click(screen.getAllByTestId('world-log-country')[0]!)
  expect(onSelectCountry).toHaveBeenCalledWith('aidmir')
})

test('an empty log says so', () => {
  render(
    <WorldLogPanel view={() => ({ rows: [] })} onSelectCountry={() => {}} onClose={() => {}} />,
  )
  expect(screen.getByTestId('world-log-empty').textContent).toBe(
    'Nothing has happened between the nations yet.',
  )
})
