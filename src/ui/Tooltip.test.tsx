// @vitest-environment jsdom
import { act, cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { Tooltip, TOOLTIP_DELAY_MS, TOOLTIP_GRACE_MS } from './Tooltip'
import { WikiLink, WikiLinksProvider } from './wiki-link'

const content = await loadBaseContent()
const render = (ui: ReactElement) =>
  renderBare(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ContentProvider content={content}>{children}</ContentProvider>
    ),
  })

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))

const links = { title: () => 'Gold and tax', open: vi.fn() }

function renderTooltip() {
  render(
    <WikiLinksProvider value={links}>
      <Tooltip content={<WikiLink article="gold-and-tax" />}>
        <span>Gold</span>
      </Tooltip>
    </WikiLinksProvider>,
  )
  return screen.getByText('Gold')
}

test('the timings are 300 ms to show and 150 ms of grace', () => {
  expect([TOOLTIP_DELAY_MS, TOOLTIP_GRACE_MS]).toEqual([300, 150])
})

test('the tooltip shows after the delay, not before', () => {
  const trigger = renderTooltip()
  fireEvent.pointerEnter(trigger)
  advance(299)
  expect(screen.queryByTestId('tooltip')).toBeNull()
  advance(1)
  expect(screen.getByTestId('tooltip').getAttribute('role')).toBe('tooltip')
})

test('leaving before the delay never shows it', () => {
  const trigger = renderTooltip()
  fireEvent.pointerEnter(trigger)
  advance(200)
  fireEvent.pointerLeave(trigger)
  advance(1000)
  expect(screen.queryByTestId('tooltip')).toBeNull()
})

test('the tooltip stays open while the mouse crosses into it', () => {
  const trigger = renderTooltip()
  fireEvent.pointerEnter(trigger)
  advance(300)
  fireEvent.pointerLeave(trigger)
  advance(100)
  fireEvent.pointerEnter(screen.getByTestId('tooltip'))
  advance(1000)
  expect(screen.queryByTestId('tooltip')).not.toBeNull()
})

test('the tooltip closes after the grace period once the mouse leaves both', () => {
  const trigger = renderTooltip()
  fireEvent.pointerEnter(trigger)
  advance(300)
  fireEvent.pointerLeave(trigger)
  fireEvent.pointerEnter(screen.getByTestId('tooltip'))
  fireEvent.pointerLeave(screen.getByTestId('tooltip'))
  advance(149)
  expect(screen.queryByTestId('tooltip')).not.toBeNull()
  advance(1)
  expect(screen.queryByTestId('tooltip')).toBeNull()
})

test('clicking a link in the tooltip opens the article and closes the tooltip', () => {
  const trigger = renderTooltip()
  fireEvent.pointerEnter(trigger)
  advance(300)
  fireEvent.click(screen.getByRole('button', { name: 'See Gold and tax' }))
  expect(links.open).toHaveBeenCalledWith('gold-and-tax')
  expect(screen.queryByTestId('tooltip')).toBeNull()
})

test('a wiki link shows the article title and opens it', () => {
  const open = vi.fn()
  render(
    <WikiLinksProvider value={{ title: () => 'Gold and tax', open }}>
      <WikiLink article="gold-and-tax" />
    </WikiLinksProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'See Gold and tax' }))
  expect(open).toHaveBeenCalledWith('gold-and-tax')
})
