// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import type { Command } from '../sim'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { FactionPanel } from './FactionPanel'
import type { FactionView } from './faction-view'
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

const balance: FactionView = {
  meters: [
    {
      id: 'balanceOfPower',
      name: 'Balance of Power',
      value: '72.5',
      change: '+0.5',
      causes: ['A quarrel at court (lean) +0.5'],
      band: 'Emperor strong',
      effects: ['Stability target -2.5', 'Attack +10%'],
      scale: [
        { from: 0, name: 'Patriarch supreme', share: 0.15, current: false },
        { from: 15, name: 'Patriarch strong', share: 0.25, current: false },
        { from: 40, name: 'Balanced', share: 0.2, current: false },
        { from: 60, name: 'Emperor strong', share: 0.25, current: true },
        { from: 85, name: 'Emperor supreme', share: 0.15, current: false },
      ],
      position: 0.725,
      regions: null,
    },
  ],
  decisions: [
    {
      id: 'restore_the_empire',
      name: 'Restore the Empire',
      text: 'Declare that the lost lands are ours by right.',
      lines: ['Cost 300 gold', 'A claim on Aidmir'],
      disabled: null,
      reasons: [],
    },
  ],
  tasks: [],
  heritage: null,
}

const panel = (view: FactionView | null) => {
  const onCommand = vi.fn<(command: Command) => void>()
  const onClose = vi.fn<() => void>()
  render(<FactionPanel view={view} onCommand={onCommand} onClose={onClose} />)
  return { onCommand, onClose }
}

test('the Faction panel shows the scale with the value marked, the band, its effects and what moves it', () => {
  panel(balance)
  const el = screen.getByTestId('faction-panel')
  expect(el.querySelector('h2')?.textContent).toBe('Faction')
  const meter = screen.getByTestId('meter-balanceOfPower')
  expect(meter.textContent).toContain('Balance of Power 72.5 (+0.5)')
  expect(meter.textContent).toContain('Emperor strong')
  expect(meter.textContent).toContain('Stability target -2.5')
  expect(meter.textContent).toContain('Attack +10%')
  expect(meter.textContent).toContain('A quarrel at court (lean) +0.5')
  const segments = meter.querySelectorAll('[data-testid="meter-band"]')
  expect([...segments].map((s) => s.textContent)).toEqual([
    'Patriarch supreme',
    'Patriarch strong',
    'Balanced',
    'Emperor strong',
    'Emperor supreme',
  ])
  expect(segments[3]!.className).toContain('current')
  // Each band is as wide as its share of the range the mark is placed on.
  expect([...segments].map((s) => (s as HTMLElement).style.flexBasis)).toEqual([
    '15%',
    '25%',
    '20%',
    '25%',
    '15%',
  ])
  const mark = screen.getByTestId('meter-mark-balanceOfPower') as HTMLElement
  expect(mark.style.left).toBe('72.5%')
})

test("the Faction panel lists the faction's decisions, and Take sends takeDecision", () => {
  const { onCommand } = panel(balance)
  expect(screen.getByTestId('decision-restore_the_empire').textContent).toContain('Cost 300 gold')
  fireEvent.click(screen.getByTestId('take-restore_the_empire'))
  expect(onCommand).toHaveBeenCalledWith({ type: 'takeDecision', decision: 'restore_the_empire' })
})

test('a country with no meter sees that its faction has none yet', () => {
  panel(null)
  expect(screen.getByTestId('faction-panel').textContent).toContain('No faction meter')
})

test('a regional meter lists each region with its value, change, band and causes', () => {
  const [meter] = balance.meters
  panel({
    meters: [
      {
        ...meter!,
        id: 'legitimacy',
        name: 'Legitimacy',
        regions: [
          {
            region: 'aravell',
            name: 'Aravell',
            value: '58',
            change: '-1',
            causes: ['Drift -0.5', 'Slave share -0.5'],
            band: 'Loyal',
            note: 'Not suppressing: an army here has Slave Infantry',
          },
          {
            region: 'midland',
            name: 'Midland',
            value: '60',
            change: null,
            causes: [],
            band: 'Loyal',
            note: null,
          },
        ],
      },
    ],
    decisions: [],
    tasks: [],
    heritage: null,
  })
  const aravell = screen.getByTestId('meter-region-aravell')
  expect(aravell.textContent).toContain('Aravell 58 (-1)')
  expect(aravell.textContent).toContain('Loyal')
  expect(aravell.textContent).toContain('Slave share -0.5')
  expect(screen.getByTestId('meter-region-midland').textContent).toContain('Midland 60')
  expect(screen.getByTestId('meter-region-note-aravell').textContent).toBe(
    'Not suppressing: an army here has Slave Infantry',
  )
  expect(screen.queryByTestId('meter-region-note-midland')).toBeNull()
})

test('the Faction panel lists the open tasks', () => {
  panel({ ...balance, tasks: ['Pirate problems: 7 months left'] })
  expect(screen.getByTestId('faction-tasks').textContent).toContain('Tasks')
  expect(screen.getByTestId('faction-tasks').textContent).toContain(
    'Pirate problems: 7 months left',
  )
  // None open: no list.
  panel(balance)
  expect(screen.getAllByTestId('faction-tasks')).toHaveLength(1)
})

test("the panel shows the country's heritage: its name, description and effects", () => {
  panel({
    ...balance,
    heritage: {
      name: 'Island Nation',
      description: 'An island people raised on the sea.',
      effects: ["Ships' gold and goods -10%", 'Ship build and refit days -10%'],
    },
  })
  const section = screen.getByTestId('faction-heritage')
  expect(section.textContent).toContain('Island Nation')
  expect(section.textContent).toContain('An island people raised on the sea.')
  expect([...section.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
    "Ships' gold and goods -10%",
    'Ship build and refit days -10%',
  ])
})

test('a country without a heritage shows no heritage section', () => {
  panel(balance)
  expect(screen.queryByTestId('faction-heritage')).toBeNull()
})
