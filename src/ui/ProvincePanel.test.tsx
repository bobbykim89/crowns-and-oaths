// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import type { ActionId } from '../data/key-bindings'
import type { Province, Realm } from '../data/map-schema'
import { ProvincePanel } from './ProvincePanel'

afterEach(cleanup)

const realms: Realm[] = [{ id: 'A', name: 'Test Realm A', color: '#c0504d' }]
const land: Province = {
  id: 16,
  name: 'Lisco',
  kind: 'land',
  terrain: 'plains',
  owner: 'A',
  polygon: [],
  neighbors: [],
}

test('the province panel shows name, ID, terrain and owner', () => {
  render(<ProvincePanel province={land} realms={realms} onAction={() => {}} />)
  expect(screen.getByRole('heading', { name: 'Lisco' })).toBeTruthy()
  expect(screen.getByText('ID 16')).toBeTruthy()
  expect(screen.getByText('Terrain: Plains')).toBeTruthy()
  expect(screen.getByText('Owner: Test Realm A')).toBeTruthy()
})

test('a sea zone says Sea zone', () => {
  const sea: Province = {
    ...land,
    id: 41,
    name: 'Orlen Sea',
    kind: 'sea',
    terrain: 'sea',
    owner: null,
  }
  render(<ProvincePanel province={sea} realms={realms} onAction={() => {}} />)
  expect(screen.getByText('Sea zone')).toBeTruthy()
  expect(screen.queryByText(/^Owner:/)).toBeNull()
})

test('unowned land says Unowned', () => {
  render(<ProvincePanel province={{ ...land, owner: null }} realms={realms} onAction={() => {}} />)
  expect(screen.getByText('Owner: Unowned')).toBeTruthy()
})

test('the close button sends Esc', () => {
  const seen: ActionId[] = []
  render(<ProvincePanel province={land} realms={realms} onAction={(a) => seen.push(a)} />)
  fireEvent.click(screen.getByTitle('Close (Esc)'))
  expect(seen).toEqual(['menu.escape'])
})
