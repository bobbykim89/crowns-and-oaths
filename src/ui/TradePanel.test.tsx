// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import { applyCommand, fixed, newGame, type Command, type GameState } from '../sim'
import { withFinishedResearch, withMeter } from '../sim/test-rules'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { TradePanel } from './TradePanel'
import { tradeView } from './trade-view'
import type { TradeDraft } from './ui-state'
import { WikiLinksProvider } from './wiki-link'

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

const player = 'seirone'
const start = newGame(content.rules, 1, player)
const buyFood: TradeDraft = {
  kind: 'international',
  partner: 'leon',
  good: 'food',
  direction: 'buy',
}

function renderPanel(game: GameState, draft: TradeDraft) {
  const drafts: TradeDraft[] = []
  const commands: Command[] = []
  let closed = 0
  render(
    <TradePanel
      view={tradeView(game, content.rules, player, content.text, draft)}
      onDraft={(d) => drafts.push(d)}
      onCommand={(command) => commands.push(command)}
      onClose={() => closed++}
    />,
  )
  return { drafts, commands, closed: () => closed }
}

test('choosing a partner, good and direction sends the draft', () => {
  const { drafts, commands } = renderPanel(start, buyFood)
  expect(screen.getByTestId('trade-merchants').textContent).toBe('Merchants 0 of 1 working')
  fireEvent.change(screen.getByTestId('trade-partner'), { target: { value: 'aidmir' } })
  fireEvent.change(screen.getByTestId('trade-good'), { target: { value: 'luxuries' } })
  fireEvent.click(screen.getByTestId('trade-direction-sell'))
  fireEvent.change(screen.getByTestId('trade-partner'), { target: { value: 'province:seirone' } })
  expect(drafts).toEqual([
    { ...buyFood, partner: 'aidmir' },
    { ...buyFood, good: 'luxuries' },
    { ...buyFood, direction: 'sell' },
    { kind: 'domestic', province: 'seirone' },
  ])
  expect(screen.getByTestId('trade-direction-buy').getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByTestId('trade-open'))
  expect(commands).toEqual([{ type: 'openRoute', partner: 'leon', good: 'food', direction: 'buy' }])
})

test('a domestic draft hides the good and the direction', () => {
  renderPanel(start, { kind: 'domestic', province: 'seirone' })
  expect(screen.queryByTestId('trade-good')).toBeNull()
  expect(screen.queryByTestId('trade-direction-buy')).toBeNull()
  expect((screen.getByTestId('trade-partner') as HTMLSelectElement).value).toBe('province:seirone')
})

test("a route's buttons send their commands; a greyed one says why", () => {
  const result = applyCommand(start, content.rules, player, {
    type: 'openRoute',
    partner: 'leon',
    good: 'luxuries',
    direction: 'buy',
  })
  if (!result.ok) throw new Error(result.refusal.reason)
  const { commands, closed } = renderPanel(result.state, buyFood)
  const row = screen.getByTestId('trade-route-route-1')
  expect(row.textContent).toContain('Leon')
  expect(row.textContent).toContain('Buy luxuries')
  expect(row.textContent).toContain('1 merchant')
  fireEvent.click(screen.getByTestId('trade-stop-route-1'))
  fireEvent.click(screen.getByTestId('trade-close-route-1'))
  const add = screen.getByTestId('trade-add-merchant-route-1')
  expect(add.getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(add)
  expect(commands).toEqual([
    { type: 'routeAction', route: 'route-1', action: 'stop' },
    { type: 'routeAction', route: 'route-1', action: 'close' },
  ])
  // A route's greyed button says why in its tooltip; Open says it beside the button too.
  expect(add.getAttribute('title')).toContain('No free merchant')
  expect(screen.getByTestId('trade-open').getAttribute('aria-disabled')).toBe('true')
  expect(screen.getByTestId('trade-new').textContent).toContain('No free merchant')
  fireEvent.click(screen.getByText('×'))
  expect(closed()).toBe(1)
})

test('picking a partner or a good lets go of the keyboard, so a key typed next does not change it', () => {
  renderPanel(start, buyFood)
  for (const [id, value] of [
    ['trade-partner', 'aidmir'],
    ['trade-good', 'luxuries'],
  ] as const) {
    const select = screen.getByTestId(id) as HTMLSelectElement
    select.focus()
    expect(document.activeElement).toBe(select)
    fireEvent.change(select, { target: { value } })
    expect(document.activeElement).not.toBe(select)
  }
})

test('the panel and a sea route show the cargo lines', () => {
  const opened = applyCommand(start, content.rules, player, {
    type: 'openRoute',
    partner: 'dagoria',
    good: 'luxuries',
    direction: 'buy',
  })
  if (!opened.ok) throw new Error(opened.refusal.reason)
  renderPanel(opened.state, buyFood)
  expect(screen.getByTestId('trade-cargo').textContent).toMatch(
    /^Cargo 4 of \d+ needed: \d+% of sea trade moves$/,
  )
  expect(screen.getByTestId('trade-route-route-1').textContent).toMatch(/Needs \d+ cargo ships?/)
})

test("the merchants line is followed by the research in the panel's numbers", () => {
  renderPanel(start, buyFood)
  expect(screen.queryByTestId('trade-research')).toBeNull()
  cleanup()
  renderPanel(withFinishedResearch(start, content.rules, player, ['merchant_charters_1']), buyFood)
  expect(screen.getByTestId('trade-research').textContent).toBe(
    'Merchant Charters I: Merchant guild merchants +1',
  )
})

test("Mercia's panel shows the Merchant Council's hold on its income", () => {
  renderPanel(start, buyFood)
  expect(screen.queryByTestId('trade-faction')).toBeNull()
  cleanup()
  const mercia = withMeter(newGame(content.rules, 1, 'mercia'), 'mercia', 'councilPower', fixed(25))
  render(
    <TradePanel
      view={tradeView(mercia, content.rules, 'mercia', content.text, buyFood)}
      onDraft={() => {}}
      onCommand={() => {}}
      onClose={() => {}}
    />,
  )
  expect(screen.getByTestId('trade-faction').textContent).toBe('Merchant Council -20%')
})
