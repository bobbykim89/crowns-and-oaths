// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { act } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import type { Country, Province } from '../data/content/game-map'
import { newGame } from '../sim'
import { normal, testRules } from '../sim/test-rules'
import { ProvincePanel } from './ProvincePanel'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { provinceEconomyView } from './economy-view'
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
const economyOf = (key: string) =>
  provinceEconomyView(normal(newGame(testRules(), 1)), testRules(), key, content.text, 'north')

const countries: Country[] = [
  { id: 'A', name: 'Test Realm A', color: '#c0504d', playable: true, capital: null },
]
const land: Province = {
  id: 16,
  key: 'lisco',
  name: 'Lisco',
  kind: 'land',
  terrain: 'plains',
  features: [],
  region: 'aravell',
  owner: 'A',
  pieces: [],
  neighbors: [],
  center: [0, 0],
}

test('the province panel shows name, ID, terrain and owner', () => {
  render(<ProvincePanel province={land} countries={countries} economy={null} onClose={() => {}} />)
  expect(screen.getByRole('heading', { name: 'Lisco' })).toBeTruthy()
  expect(screen.getByText('ID 16')).toBeTruthy()
  expect(screen.getByText('Terrain: Plains')).toBeTruthy()
  expect(screen.getByText('Owner: Test Realm A')).toBeTruthy()
})

test('a land province shows its region and features', () => {
  const river: Province = { ...land, features: ['river', 'shore'] }
  render(<ProvincePanel province={river} countries={countries} economy={null} onClose={() => {}} />)
  expect(screen.getByText('Region: Aravell')).toBeTruthy()
  expect(screen.getByText('Features: River, Shore')).toBeTruthy()
})

test('a land province with no features shows no features line', () => {
  render(<ProvincePanel province={land} countries={countries} economy={null} onClose={() => {}} />)
  expect(screen.queryByText(/^Features:/)).toBeNull()
})

test('wasteland shows only its name, ID and Wasteland', () => {
  const waste: Province = {
    ...land,
    kind: 'wasteland',
    terrain: 'mountains',
    owner: null,
    region: null,
  }
  const { container } = render(
    <ProvincePanel province={waste} countries={countries} economy={null} onClose={() => {}} />,
  )
  expect(screen.getByText('Wasteland')).toBeTruthy()
  expect([...container.querySelectorAll('p')].map((p) => p.textContent)).toEqual([
    'ID 16',
    'Wasteland',
  ])
})

test('a sea zone says Sea zone', () => {
  const sea: Province = {
    ...land,
    id: 41,
    key: 'orlen_sea',
    name: 'Orlen Sea',
    kind: 'sea',
    terrain: 'sea',
    owner: null,
  }
  render(<ProvincePanel province={sea} countries={countries} economy={null} onClose={() => {}} />)
  expect(screen.getByText('Sea zone')).toBeTruthy()
  expect(screen.getByText('Terrain: Sea')).toBeTruthy()
  expect(screen.queryByText(/^Owner:/)).toBeNull()
  expect(screen.queryByText(/^Region:/)).toBeNull()
})

test('unowned land says Unowned', () => {
  render(
    <ProvincePanel
      province={{ ...land, owner: null }}
      countries={countries}
      economy={null}
      onClose={() => {}}
    />,
  )
  expect(screen.getByText('Owner: Unowned')).toBeTruthy()
})

test('the close button closes the panel', () => {
  let closed = 0
  render(
    <ProvincePanel province={land} countries={countries} economy={null} onClose={() => closed++} />,
  )
  fireEvent.click(screen.getByTitle('Close (Esc)'))
  expect(closed).toBe(1)
})

test('the panel draws the three sections for a land province', () => {
  render(
    <ProvincePanel
      province={land}
      countries={countries}
      economy={economyOf('a')}
      onClose={() => {}}
    />,
  )
  for (const heading of ['Province', 'Produces per month', 'Buildings · 1 of 8 slots']) {
    expect(screen.getByRole('heading', { name: heading })).toBeTruthy()
  }
  expect(screen.getByTestId('province-population').textContent).toBe('Population 150,000')
  expect(screen.getByTestId('province-infrastructure').textContent).toBe('Infrastructure 5 / 5')
  expect(screen.getByTestId('produces-gold').textContent).toBe('Gold +3.4')
  expect(screen.getByText('Royal palace')).toBeTruthy()
})

test('unowned land has no Produces section', () => {
  render(
    <ProvincePanel
      province={{ ...land, owner: null }}
      countries={countries}
      economy={economyOf('d')}
      onClose={() => {}}
    />,
  )
  expect(screen.getByRole('heading', { name: 'Province' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Produces per month' })).toBeNull()
})

test("hovering the population shows last month's change", () => {
  vi.useFakeTimers()
  render(
    <ProvincePanel
      province={land}
      countries={countries}
      economy={economyOf('a')}
      onClose={() => {}}
    />,
  )
  fireEvent.pointerEnter(screen.getByText('150,000'))
  act(() => vi.advanceTimersByTime(300))
  expect(screen.getByTestId('tooltip').textContent).toContain('No month has ended yet.')
})
