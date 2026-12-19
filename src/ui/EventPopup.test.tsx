// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { act } from 'react'
import { TOOLTIP_DELAY_MS } from './Tooltip'
import type { Command } from '../sim'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import type { EventPopupView } from './event-view'
import { EventPopup } from './EventPopup'
import { WikiLinksProvider } from './wiki-link'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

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

const plague: EventPopupView = {
  instance: 'plague-3-0',
  kind: 'event',
  title: 'Plague in Kivela',
  body: 'A sickness spreads through the streets of Kivela.',
  province: 'kivela',
  options: [
    {
      id: 'run_its_course',
      label: 'Let it run its course',
      lines: [
        {
          text: 'Kivela: population -5%',
          note: "The province's people, at once.",
          article: 'population',
        },
        { text: '50% chance it spreads in the region', note: 'It may spread.', article: 'events' },
      ],
      disabled: null,
    },
    {
      id: 'quarantine',
      label: 'Quarantine the province',
      lines: [
        { text: 'Gold -52', note: 'Paid at once.', article: 'gold-and-tax' },
        {
          text: 'Kivela: population -2%',
          note: "The province's people, at once.",
          article: 'population',
        },
      ],
      disabled: 'Not enough gold',
    },
  ],
  waiting: 2,
}

const popup = (view: EventPopupView) => {
  const onCommand = vi.fn<(command: Command) => void>()
  const onSelectProvince = vi.fn<(key: string) => void>()
  render(<EventPopup view={view} onCommand={onCommand} onSelectProvince={onSelectProvince} />)
  return { onCommand, onSelectProvince }
}

test('the pop-up shows the title, text, options with their lines, and how many more wait', () => {
  popup(plague)
  const shown = screen.getByTestId('event-popup')
  expect(shown.textContent).toContain('Plague in Kivela')
  expect(shown.textContent).toContain('A sickness spreads')
  expect(shown.textContent).toContain('Gold -52')
  expect(shown.textContent).toContain('2 more waiting')
})

test('clicking an option sends answerEvent', () => {
  const { onCommand } = popup(plague)
  fireEvent.click(screen.getByTestId('event-option-run_its_course'))
  expect(onCommand).toHaveBeenCalledWith({
    type: 'answerEvent',
    instance: 'plague-3-0',
    option: 'run_its_course',
  })
})

test("a disabled option can't be clicked and its tooltip says why", () => {
  const { onCommand } = popup(plague)
  const button = screen.getByTestId('event-option-quarantine')
  expect(button.getAttribute('aria-disabled')).toBe('true')
  expect(button.title).toContain('Not enough gold')
  fireEvent.click(button)
  expect(onCommand).not.toHaveBeenCalled()
})

test("a result's button sends dismissEvent", () => {
  const { onCommand } = popup({
    instance: 'plague-3-0:result',
    kind: 'result',
    title: 'Peasant unrest',
    body: 'The unrest came to nothing.',
    province: null,
    options: [{ id: 'ok', label: 'So be it', lines: [], disabled: null }],
    waiting: 0,
  })
  expect(screen.getByTestId('event-popup').textContent).not.toContain('more waiting')
  fireEvent.click(screen.getByTestId('event-option-ok'))
  expect(onCommand).toHaveBeenCalledWith({ type: 'dismissEvent', instance: 'plague-3-0:result' })
})

test('the province in the title selects it', () => {
  const { onSelectProvince } = popup(plague)
  fireEvent.click(screen.getByTestId('event-province'))
  expect(onSelectProvince).toHaveBeenCalledWith('kivela')
})

test('a country event has no province link', () => {
  popup({ ...plague, province: null })
  expect(screen.queryByTestId('event-province')).toBeNull()
  expect(screen.getByTestId('event-popup').textContent).toContain('Plague in Kivela')
})

test("an effect line's tooltip explains it and links to the wiki", () => {
  vi.useFakeTimers()
  popup(plague)
  fireEvent.pointerEnter(screen.getByText('Gold -52'))
  act(() => vi.advanceTimersByTime(TOOLTIP_DELAY_MS))
  const tip = screen.getByTestId('tooltip')
  expect(tip.textContent).toContain('Paid at once.')
  expect(tip.textContent).toContain('See gold-and-tax')
})

test("a notice's button sends dismissEvent", () => {
  const { onCommand } = popup({
    instance: 'notice-3-0',
    kind: 'notice',
    title: 'A coronation',
    body: 'Queen Aldona II of Seirone has died. King Vilius, 19, is crowned. Trait: Conqueror.',
    province: null,
    options: [{ id: 'ok', label: 'Long live King Vilius!', lines: [], disabled: null }],
    waiting: 0,
  })
  expect(screen.getByTestId('event-option-ok').textContent).toContain('Long live King Vilius!')
  fireEvent.click(screen.getByTestId('event-option-ok'))
  expect(onCommand).toHaveBeenCalledWith({ type: 'dismissEvent', instance: 'notice-3-0' })
})

test("an ask's buttons send answerAsk, yes or no", () => {
  const { onCommand } = popup({
    instance: 'ask-3-0',
    kind: 'ask',
    title: 'A call to arms from Aidmir',
    body: 'Aidmir calls on us, its ally, to join its war: Aidmir against Mercia.',
    province: null,
    options: [
      { id: 'accept', label: 'Join the war', lines: [], disabled: null },
      { id: 'refuse', label: 'Stay out', lines: [], disabled: null },
    ],
    waiting: 0,
  })
  fireEvent.click(screen.getByTestId('event-option-accept'))
  expect(onCommand).toHaveBeenLastCalledWith({
    type: 'answerAsk',
    instance: 'ask-3-0',
    accept: true,
  })
  fireEvent.click(screen.getByTestId('event-option-refuse'))
  expect(onCommand).toHaveBeenLastCalledWith({
    type: 'answerAsk',
    instance: 'ask-3-0',
    accept: false,
  })
})

test('a pop-up drags by its title, and the next one opens centered', () => {
  const popup = (view: EventPopupView) => (
    <EventPopup key={view.instance} view={view} onCommand={() => {}} onSelectProvince={() => {}} />
  )
  const { rerender } = render(popup(plague))
  const title = screen.getByTestId('event-popup').querySelector('h2')!
  fireEvent.pointerDown(title, { button: 0, clientX: 0, clientY: 0 })
  fireEvent.pointerMove(window, { clientX: 30, clientY: 40 })
  fireEvent.pointerUp(window, { clientX: 30, clientY: 40 })
  expect(screen.getByTestId('event-popup').style.translate).toBe('30px 40px')
  rerender(popup({ ...plague, instance: 'plague-4-0' }))
  expect(screen.getByTestId('event-popup').style.translate).toMatch(/^(0px( 0px)?)?$/)
})
