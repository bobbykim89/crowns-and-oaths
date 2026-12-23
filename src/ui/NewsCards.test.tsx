// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen, within } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { formatGameDate } from '../data/localization'
import { fromDayNumber, newGame, type LogEntry } from '../sim'
import { ContentProvider } from './content-context'
import { withNewCards } from './news-cards'
import { NewsCards } from './NewsCards'

afterEach(cleanup)

const content = await loadBaseContent()
const { rules, text } = content
const render = (ui: ReactElement) =>
  renderBare(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ContentProvider content={content}>{children}</ContentProvider>
    ),
  })
const game = newGame(rules, 1, 'seirone')
const entry: LogEntry = {
  day: game.day + 3,
  kind: 'warDeclared',
  attackers: ['aidmir'],
  defenders: ['dagoria'],
}

test('a card shows its news; clicking opens, × closes, hovering reports', () => {
  const onOpen = vi.fn()
  const onClose = vi.fn()
  const onHover = vi.fn()
  const cards = withNewCards([], [{ kind: 'log', entry }], 7)
  render(
    <NewsCards
      cards={cards}
      game={game}
      onOpen={onOpen}
      onShowProvince={() => {}}
      onShowCountry={() => {}}
      onClose={onClose}
      onHover={onHover}
    />,
  )
  const card = screen.getByTestId('news-card')
  const date = formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, entry.day))
  expect(card.textContent).toContain(date)
  expect(card.textContent).toContain(
    `${text.t('country.aidmir.name')} declared war on ${text.t('country.dagoria.name')}`,
  )
  const close = within(card).getByTestId('news-card-close')
  expect(close.getAttribute('title')).toBe('Close')
  fireEvent.click(close)
  expect(onClose).toHaveBeenCalledWith(7)
  expect(onOpen).not.toHaveBeenCalled()
  fireEvent.click(card)
  expect(onOpen).toHaveBeenCalledWith(7)
  const stack = screen.getByTestId('news-cards')
  fireEvent.pointerEnter(stack)
  expect(onHover).toHaveBeenLastCalledWith(true)
  fireEvent.pointerLeave(stack)
  expect(onHover).toHaveBeenLastCalledWith(false)
})

test('the stack drags as one and stays where it was dragged, hidden while empty', () => {
  const props = {
    game,
    onOpen: () => {},
    onShowProvince: () => {},
    onShowCountry: () => {},
    onClose: () => {},
    onHover: () => {},
  }
  const { rerender } = render(
    <NewsCards
      cards={withNewCards(
        [],
        [
          { kind: 'log', entry },
          { kind: 'log', entry },
        ],
        1,
      )}
      {...props}
    />,
  )
  expect(screen.getAllByTestId('news-card')).toHaveLength(2)
  const stack = screen.getByTestId('news-cards')
  expect(stack.hidden).toBe(false)
  fireEvent.pointerDown(stack, { button: 0, clientX: 300, clientY: 300 })
  fireEvent.pointerMove(window, { clientX: 250, clientY: 280 })
  fireEvent.pointerUp(window, { clientX: 250, clientY: 280 })
  expect(stack.style.translate).toBe('-50px -20px')
  rerender(<NewsCards cards={[]} {...props} />)
  expect(screen.getByTestId('news-cards').hidden).toBe(true)
  rerender(<NewsCards cards={withNewCards([], [{ kind: 'log', entry }], 5)} {...props} />)
  expect(screen.getByTestId('news-cards').style.translate).toBe('-50px -20px')
})

test('clicking a headline card shows its province; a world-news card opens the log', () => {
  const onOpen = vi.fn()
  const onShowProvince = vi.fn()
  const cards = withNewCards(
    [],
    [
      { kind: 'log', entry },
      {
        kind: 'headline',
        headline: { day: game.day, kind: 'took', province: 'koskenmaa', by: 'seirone' },
      },
    ],
    1,
  )
  render(
    <NewsCards
      cards={cards}
      game={game}
      onOpen={onOpen}
      onShowProvince={onShowProvince}
      onShowCountry={() => {}}
      onClose={() => {}}
      onHover={() => {}}
    />,
  )
  const [headline, news] = screen.getAllByTestId('news-card')
  expect(headline!.textContent).toContain(`We took ${text.t('province.koskenmaa.name')}`)
  fireEvent.click(headline!)
  expect(onShowProvince).toHaveBeenCalledWith(2, 'koskenmaa')
  expect(onOpen).not.toHaveBeenCalled()
  fireEvent.click(news!)
  expect(onOpen).toHaveBeenCalledWith(1)
})

test("clicking a country headline's card shows that country", () => {
  const onShowProvince = vi.fn()
  const onShowCountry = vi.fn()
  const cards = withNewCards(
    [],
    [{ kind: 'headline', headline: { day: game.day, kind: 'claimOnUs', country: 'aidmir' } }],
    3,
  )
  render(
    <NewsCards
      cards={cards}
      game={game}
      onOpen={() => {}}
      onShowProvince={onShowProvince}
      onShowCountry={onShowCountry}
      onClose={() => {}}
      onHover={() => {}}
    />,
  )
  const card = screen.getByTestId('news-card')
  expect(card.textContent).toContain(`${text.t('country.aidmir.name')} now has a claim on us`)
  fireEvent.click(card)
  expect(onShowCountry).toHaveBeenCalledWith(3, 'aidmir')
  expect(onShowProvince).not.toHaveBeenCalled()
})
