// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import type { Country, Province } from '../data/content/game-map'
import { ProvincePanel } from './ProvincePanel'

afterEach(cleanup)

const countries: Country[] = [{ id: 'A', name: 'Test Realm A', color: '#c0504d', playable: true }]
const land: Province = {
  id: 16,
  key: 'lisco',
  name: 'Lisco',
  kind: 'land',
  terrain: 'plains',
  owner: 'A',
  polygon: [],
  neighbors: [],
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
