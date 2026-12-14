// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { act } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import type { ActionId } from '../data/key-bindings'
import { applyEffects, newGame, NO_TARGETS } from '../sim'
import { TopBar } from './TopBar'
import { createInitialUiState } from './ui-state'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { topBarView } from './economy-view'
import { diplomacyStat } from './diplomacy-view'
import { researchStat } from './research-view'
import { stabilityView } from './stability-view'
import { topBarMeter } from './faction-view'
import { WikiLinksProvider } from './wiki-link'

const initialUiState = createInitialUiState('using-the-wiki')

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const content = await loadBaseContent()
const opened: string[] = []
const links = { title: (id: string) => `Title of ${id}`, open: (id: string) => opened.push(id) }
const render = (ui: ReactElement) =>
  renderBare(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ContentProvider content={content}>
        <WikiLinksProvider value={links}>{children}</WikiLinksProvider>
      </ContentProvider>
    ),
  })
const stability = stabilityView(
  newGame(content.rules, 1),
  content.rules,
  content.defaultCountry,
  content.text,
)
const diplomacy = diplomacyStat(
  newGame(content.rules, 1),
  content.rules,
  content.defaultCountry,
  content.text,
)
const research = researchStat(
  newGame(content.rules, 1),
  content.rules,
  content.defaultCountry,
  content.text,
)
const stats = topBarView(
  newGame(content.rules, 1),
  content.rules,
  content.defaultCountry,
  content.text,
)

test('shows every resource, manpower, stability, the greyed faction meter, and the date', () => {
  render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={initialUiState}
      date="1 January 149"
      stats={stats}
      onAction={() => {}}
    />,
  )
  for (const stat of stats) {
    expect(screen.getByTestId(`stat-${stat.id}`).textContent).toBe(stat.text)
  }
  expect(screen.getByTestId('stat-gold').textContent).toBe('Gold 100 0.0')
  expect(screen.getByTestId('stat-manpower').className).not.toContain('greyed')
  // Seirone's queen is Wise and Benevolent: +5.
  expect(screen.getByTestId('stat-stability').textContent).toBe('Stability 55')
  expect(screen.getByTestId('stat-stability').className).not.toContain('greyed')
  expect(screen.getByText('Faction meter: placeholder 50').className).toContain('greyed')
  expect(screen.getByTestId('date').textContent).toBe('1 January 149')
})

test('a change is colored by its direction', () => {
  const up = { ...stats[0]!, text: 'Gold 142 +8.2', change: '+8.2', direction: 'up' as const }
  render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={initialUiState}
      date="1 January 149"
      stats={[up]}
      onAction={() => {}}
    />,
  )
  const stat = screen.getByTestId('stat-gold')
  expect(stat.className).toContain('up')
  expect(stat.querySelector('.stat-change')?.textContent).toBe('+8.2')
})

test('hovering a resource shows its breakdown and its wiki link', () => {
  vi.useFakeTimers()
  render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={initialUiState}
      date="1 January 149"
      stats={stats}
      onAction={() => {}}
    />,
  )
  fireEvent.pointerEnter(screen.getByTestId('stat-gold'))
  act(() => vi.advanceTimersByTime(300))
  const tooltip = screen.getByTestId('tooltip')
  expect(tooltip.textContent).toContain('Gold · 0.0 this month so far')
  fireEvent.click(screen.getByRole('button', { name: 'See Title of gold-and-tax' }))
  expect(opened).toEqual(['gold-and-tax'])
})

test('the date is whatever the clock says', () => {
  render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={initialUiState}
      date="14 March 149"
      stats={stats}
      onAction={() => {}}
    />,
  )
  expect(screen.getByTestId('date').textContent).toBe('14 March 149')
})

test('the speed display shows pause and speed', () => {
  const { rerender } = render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={initialUiState}
      date="1 January 149"
      stats={stats}
      onAction={() => {}}
    />,
  )
  expect(screen.getByTestId('speed-display').textContent).toBe('Paused · x1')
  rerender(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={{ ...initialUiState, paused: false, speed: 3 }}
      date="1 January 149"
      stats={stats}
      onAction={() => {}}
    />,
  )
  expect(screen.getByTestId('speed-display').textContent).toBe('x3')
})

test('the pause button reads Play when paused and Pause when running', () => {
  const { rerender } = render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={initialUiState}
      date="1 January 149"
      stats={stats}
      onAction={() => {}}
    />,
  )
  // What it reads is its name; the hidden copy that keeps its width isn't part of it.
  expect(screen.getByRole('button', { name: 'Play' }).title).toBe('Pause (Space)')
  rerender(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={{ ...initialUiState, paused: false }}
      date="1 January 149"
      stats={stats}
      onAction={() => {}}
    />,
  )
  expect(screen.getByRole('button', { name: 'Pause' }).title).toBe('Pause (Space)')
})

test('speed buttons dispatch their actions and show their hotkeys', () => {
  const seen: ActionId[] = []
  render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={initialUiState}
      date="1 January 149"
      stats={stats}
      onAction={(a) => seen.push(a)}
    />,
  )
  fireEvent.click(screen.getByTitle('Pause (Space)'))
  fireEvent.click(screen.getByTitle('Speed up (>)'))
  fireEvent.click(screen.getByTitle('Slow down (<)'))
  expect(seen).toEqual(['speed.pause', 'speed.up', 'speed.down'])
})

test('stability shows its value with a tooltip of where it is heading', () => {
  vi.useFakeTimers()
  render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={initialUiState}
      date="1 January 149"
      stats={stats}
      onAction={() => {}}
    />,
  )
  fireEvent.pointerEnter(screen.getByTestId('stat-stability'))
  act(() => vi.advanceTimersByTime(300))
  expect(screen.getByTestId('tooltip').textContent).toContain('Heading to 55')
  fireEvent.click(screen.getByRole('button', { name: 'See Title of stability' }))
  expect(opened).toContain('stability')
})

test("stability's change is colored by its direction", () => {
  const down = { ...stability, text: 'Stability 48 -2', change: '-2', direction: 'down' as const }
  render(
    <TopBar
      stability={down}
      diplomacy={diplomacy}
      research={research}
      state={initialUiState}
      date="1 January 149"
      stats={stats}
      onAction={() => {}}
    />,
  )
  const stat = screen.getByTestId('stat-stability')
  expect(stat.className).toContain('down')
  expect(stat.querySelector('.stat-change')?.textContent).toBe('-2')
})

test('a held clock shows paused and says an event is waiting', () => {
  render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={{ ...initialUiState, paused: false, speed: 3 }}
      date="1 January 149"
      stats={stats}
      held
      onAction={() => {}}
    />,
  )
  expect(screen.getByTestId('speed-display').textContent).toBe('Paused · x3')
  expect(screen.getByTitle('An event is waiting')).toBeTruthy()
})

test('the top bar shows diplomatic power after stability', () => {
  render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={initialUiState}
      date="1 January 149"
      stats={stats}
      onAction={() => {}}
    />,
  )
  const power = screen.getByTestId('stat-diplomacy')
  expect(power.textContent).toBe('Diplomacy 50/100')
  const after = screen.getByTestId('stat-stability').compareDocumentPosition(power)
  expect(after & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('research a day sits beside diplomacy, amber while no project is active', () => {
  render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={initialUiState}
      date="1 January 149"
      stats={stats}
      onAction={() => {}}
    />,
  )
  const stat = screen.getByTestId('stat-research')
  expect(stat.textContent).toBe('Research 2 a day')
  expect(stat.className).toContain('warning')
  // Right after diplomacy.
  const diplomacyStat = screen.getByTestId('stat-diplomacy')
  expect(
    diplomacyStat.compareDocumentPosition(stat) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

test("Muberk's top bar shows the Balance of Power, its change and a tooltip of causes and effects", () => {
  const g = newGame(content.rules, 1, 'muberk')
  const option = content.rules.events.events
    .find((e) => e.id === 'muberk_court_quarrel')!
    .options.find((o) => o.id === 'back_emperor')!
  const backed = applyEffects(g, content.rules, 'muberk', NO_TARGETS, option.effects, {
    from: 'event',
    id: 'muberk_court_quarrel',
  }).state
  const faction = topBarMeter(backed, content.rules, 'muberk', content.text)
  vi.useFakeTimers()
  render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      faction={faction}
      state={initialUiState}
      date="1 January 149"
      stats={stats}
      onAction={() => {}}
    />,
  )
  const meter = screen.getByTestId('stat-faction')
  expect(meter.textContent).toBe('Balance of Power 60 (+0.5)')
  expect(meter.className).not.toContain('greyed')
  expect(screen.queryByText('Faction meter: placeholder 50')).toBeNull()
  fireEvent.pointerEnter(meter)
  act(() => vi.advanceTimersByTime(300))
  const tooltip = screen.getByTestId('tooltip').textContent
  expect(tooltip).toContain('Balance of Power 60: Emperor strong')
  expect(tooltip).toContain('A quarrel at court (lean)')
})

test('clicking the faction meter opens the Faction panel', () => {
  const faction = topBarMeter(
    newGame(content.rules, 1, 'muberk'),
    content.rules,
    'muberk',
    content.text,
  )
  const seen: ActionId[] = []
  render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      faction={faction}
      state={initialUiState}
      date="1 January 149"
      stats={stats}
      onAction={(a) => seen.push(a)}
    />,
  )
  fireEvent.click(screen.getByTestId('stat-faction'))
  expect(seen).toEqual(['panel.faction'])
})

test('the date and the speed keep room for their longest text, hidden, so the speed buttons hold still', () => {
  render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={{ ...initialUiState, paused: false, speed: 3 }}
      date="1 May 149"
      widestDate="28 September 149"
      stats={stats}
      onAction={() => {}}
    />,
  )
  expect(screen.getByTestId('date').textContent).toBe('1 May 149')
  expect(screen.getByTestId('speed-display').textContent).toBe('x3')
  const sizers = ['date', 'speed-display'].map((id) =>
    screen.getByTestId(id).closest('.sized')!.querySelector('.sizer')!,
  )
  expect(sizers.map((s) => s.textContent)).toEqual(['28 September 149', 'Paused · x3'])
  for (const sizer of sizers) expect(sizer.getAttribute('aria-hidden')).toBe('true')
})

test('the pause button keeps room for the longer of Play and Pause, and is named only by its label', () => {
  render(
    <TopBar
      stability={stability}
      diplomacy={diplomacy}
      research={research}
      state={{ ...initialUiState, paused: false }}
      date="1 May 149"
      stats={stats}
      onAction={() => {}}
    />,
  )
  const button = screen.getByRole('button', { name: 'Pause' })
  const sizer = button.querySelector('.sizer')!
  expect(sizer.textContent).toBe('Pause')
  expect(sizer.getAttribute('aria-hidden')).toBe('true')
})
