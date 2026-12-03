// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderBare, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import type { Country, Province } from '../data/content/game-map'
import { ProvincePanel } from './ProvincePanel'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'

afterEach(cleanup)

const content = await loadBaseContent()
const render = (ui: ReactElement) =>
  renderBare(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ContentProvider content={content}>{children}</ContentProvider>
    ),
  })

const countries: Country[] = [{ id: 'A', name: 'Test Realm A', color: '#c0504d', playable: true }]
const land: Province = {
  id: 16,
  key: 'lisco',
  name: 'Lisco',
  kind: 'land',
  terrain: 'plains',
  features: [],
  region: 'west',
  owner: 'A',
  pieces: [],
  neighbors: [],
  center: [0, 0],
}

test('the province panel shows name, ID, terrain and owner', () => {
  render(<ProvincePanel province={land} countries={countries} onClose={() => {}} />)
  expect(screen.getByRole('heading', { name: 'Lisco' })).toBeTruthy()
  expect(screen.getByText('ID 16')).toBeTruthy()
  expect(screen.getByText('Terrain: Plains')).toBeTruthy()
  expect(screen.getByText('Owner: Test Realm A')).toBeTruthy()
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
  render(<ProvincePanel province={sea} countries={countries} onClose={() => {}} />)
  expect(screen.getByText('Sea zone')).toBeTruthy()
  expect(screen.queryByText(/^Owner:/)).toBeNull()
})

test('unowned land says Unowned', () => {
  render(
    <ProvincePanel province={{ ...land, owner: null }} countries={countries} onClose={() => {}} />,
  )
  expect(screen.getByText('Owner: Unowned')).toBeTruthy()
})

test('the close button closes the panel', () => {
  let closed = 0
  render(<ProvincePanel province={land} countries={countries} onClose={() => closed++} />)
  fireEvent.click(screen.getByTitle('Close (Esc)'))
  expect(closed).toBe(1)
})
