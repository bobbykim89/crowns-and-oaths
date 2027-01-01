// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import { applyCommand, fixed, newGame, type Command, type GameState } from '../sim'
import { withFinishedResearch, withMeter, withMiddleman } from '../sim/test-rules'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { TradePanel } from './TradePanel'
import { tradeView } from './trade-view'
import type { DealFilter, RouteEdit, TradeDraft } from './ui-state'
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

function renderPanel(
  game: GameState,
  draft: TradeDraft,
  edit: RouteEdit | null = null,
  filter: DealFilter = { good: null, direction: null },
) {
  const drafts: TradeDraft[] = []
  const commands: Command[] = []
  const edits: (RouteEdit | null)[] = []
  const filters: DealFilter[] = []
  let closed = 0
  render(
    <TradePanel
      view={tradeView(game, content.rules, player, content.text, draft, edit, filter)}
      onDraft={(d) => drafts.push(d)}
      onEdit={(e) => edits.push(e)}
      onFilter={(f) => filters.push(f)}
      onCommand={(command) => commands.push(command)}
      onClose={() => closed++}
    />,
  )
  return { drafts, commands, edits, filters, closed: () => closed }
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
      onEdit={() => {}}
      onFilter={() => {}}
      onCommand={() => {}}
      onClose={() => {}}
    />,
  )
  expect(screen.getByTestId('trade-faction').textContent).toBe('Merchant Council -20%')
})

/** Seirone buying luxuries from Leon. */
function withRoute(): GameState {
  const result = applyCommand(start, content.rules, player, {
    type: 'openRoute',
    partner: 'leon',
    good: 'luxuries',
    direction: 'buy',
  })
  if (!result.ok) throw new Error(result.refusal.reason)
  return result.state
}

test('Edit opens the editor; changing the good and direction sends routeEdit, and Change sends editRoute', () => {
  const g = withRoute()
  const closedEditor = renderPanel(g, buyFood)
  expect(screen.queryByTestId('trade-edit-good-route-1')).toBeNull()
  fireEvent.click(screen.getByTestId('trade-edit-route-1'))
  expect(closedEditor.edits).toEqual([{ route: 'route-1', good: 'luxuries', direction: 'buy' }])
  cleanup()
  const edit: RouteEdit = { route: 'route-1', good: 'luxuries', direction: 'buy' }
  const { edits, commands } = renderPanel(g, buyFood, edit)
  const good = screen.getByTestId('trade-edit-good-route-1') as HTMLSelectElement
  expect(good.value).toBe('luxuries')
  expect(screen.getByTestId('trade-edit-buy-route-1').getAttribute('aria-pressed')).toBe('true')
  // Unchanged: Change is greyed.
  expect(screen.getByTestId('trade-edit-apply-route-1').getAttribute('aria-disabled')).toBe('true')
  fireEvent.change(good, { target: { value: 'food' } })
  fireEvent.click(screen.getByTestId('trade-edit-sell-route-1'))
  // Edit again closes it.
  fireEvent.click(screen.getByTestId('trade-edit-route-1'))
  expect(edits).toEqual([{ ...edit, good: 'food' }, { ...edit, direction: 'sell' }, null])
  cleanup()
  const changed = renderPanel(g, buyFood, { ...edit, good: 'food', direction: 'sell' })
  fireEvent.click(screen.getByTestId('trade-edit-apply-route-1'))
  expect(changed.commands).toEqual([
    { type: 'editRoute', route: 'route-1', good: 'food', direction: 'sell' },
  ])
  expect(commands).toEqual([])
})

test('a domestic route has no Edit', () => {
  const result = applyCommand(start, content.rules, player, {
    type: 'openDomesticRoute',
    province: 'seirone',
  })
  if (!result.ok) throw new Error(result.refusal.reason)
  renderPanel(result.state, buyFood)
  expect(screen.getByTestId('trade-route-route-1')).toBeTruthy()
  expect(screen.queryByTestId('trade-edit-route-1')).toBeNull()
})

test('choosing a deal fills in the form', () => {
  const { drafts } = renderPanel(start, buyFood)
  const [first] = tradeView(start, content.rules, player, content.text, buyFood).deals
  const row = screen.getByTestId(first!.testId)
  for (const cell of [first!.partner, first!.deal, first!.price, first!.first, first!.grown])
    expect(row.textContent).toContain(cell)
  fireEvent.click(row)
  expect(drafts).toEqual([{ kind: 'international', ...first!.offer }])
})

test("the deals' filter sends the good and the direction; pressing a direction again clears it", () => {
  const all = renderPanel(start, buyFood)
  fireEvent.change(screen.getByTestId('trade-deals-good'), { target: { value: 'food' } })
  fireEvent.click(screen.getByTestId('trade-deals-sell'))
  expect(all.filters).toEqual([
    { good: 'food', direction: null },
    { good: null, direction: 'sell' },
  ])
  cleanup()
  const selling = renderPanel(start, buyFood, null, { good: 'food', direction: 'sell' })
  fireEvent.click(screen.getByTestId('trade-deals-sell'))
  fireEvent.change(screen.getByTestId('trade-deals-good'), { target: { value: '' } })
  expect(selling.filters).toEqual([
    { good: 'food', direction: null },
    { good: null, direction: 'sell' },
  ])
})

test('an import switch sends its command', () => {
  const { commands } = renderPanel(start, buyFood)
  const goods = screen.getByTestId('trade-import-goods')
  expect(goods.getAttribute('aria-pressed')).toBe('false')
  expect(screen.getByTestId('trade-import-food').getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(goods)
  expect(commands).toEqual([{ type: 'acceptImports', good: 'goods', accept: true }])
})

const carry: TradeDraft = { kind: 'middleman', seller: 'leon', buyer: 'dagoria', good: 'luxuries' }

test('the third choice swaps the partner for a seller and a buyer, and back, keeping the good', () => {
  const luxuries: TradeDraft = { ...buyFood, good: 'luxuries' } as TradeDraft
  const buying = renderPanel(start, luxuries)
  expect(screen.queryByTestId('trade-seller')).toBeNull()
  fireEvent.click(screen.getByTestId('trade-direction-middleman'))
  expect(buying.drafts).toEqual([
    { kind: 'middleman', seller: 'leon', buyer: null, good: 'luxuries' },
  ])
  cleanup()
  // A route that sells to a country starts with it as the buyer.
  const selling = renderPanel(start, { ...luxuries, direction: 'sell' } as TradeDraft)
  fireEvent.click(screen.getByTestId('trade-direction-middleman'))
  expect(selling.drafts).toEqual([
    { kind: 'middleman', seller: null, buyer: 'leon', good: 'luxuries' },
  ])
  cleanup()
  const { drafts } = renderPanel(start, carry)
  expect(screen.queryByTestId('trade-partner')).toBeNull()
  expect(screen.getByTestId('trade-direction-middleman').getAttribute('aria-pressed')).toBe('true')
  fireEvent.change(screen.getByTestId('trade-seller'), { target: { value: 'aidmir' } })
  fireEvent.change(screen.getByTestId('trade-buyer'), { target: { value: 'kanthira' } })
  fireEvent.change(screen.getByTestId('trade-good'), { target: { value: 'food' } })
  fireEvent.click(screen.getByTestId('trade-direction-buy'))
  fireEvent.click(screen.getByTestId('trade-direction-sell'))
  expect(drafts).toEqual([
    { ...carry, seller: 'aidmir' },
    { ...carry, buyer: 'kanthira' },
    { ...carry, good: 'food' },
    { kind: 'international', partner: 'leon', good: 'luxuries', direction: 'buy' },
    { kind: 'international', partner: 'dagoria', good: 'luxuries', direction: 'sell' },
  ])
})

test('a middleman deal fills in the form, and the third filter asks for them', () => {
  const only: DealFilter = { good: null, direction: 'middleman' }
  const { drafts, filters } = renderPanel(start, buyFood, null, only)
  const [first] = tradeView(start, content.rules, player, content.text, buyFood, null, only).deals
  fireEvent.click(screen.getByTestId(first!.testId))
  expect(drafts).toEqual([{ kind: 'middleman', ...first!.offer }])
  const filter = screen.getByTestId('trade-deals-middleman')
  expect(filter.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(filter)
  cleanup()
  const all = renderPanel(start, buyFood)
  fireEvent.click(screen.getByTestId('trade-deals-middleman'))
  expect([...filters, ...all.filters]).toEqual([{ good: null, direction: null }, only])
})

test('a middleman route shows a row with no Edit', () => {
  renderPanel(withMiddleman(start, [player, 'leon', 'dagoria']), buyFood)
  const row = screen.getByTestId('trade-route-route-1')
  expect(row.textContent).toContain('Leon → Dagoria')
  expect(screen.queryByTestId('trade-edit-route-1')).toBeNull()
})
