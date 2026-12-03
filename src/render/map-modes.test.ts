import { expect, test } from 'vitest'
import type { Province, Terrain } from '../data/content/game-map'
import { brighten, countryColorMap, provinceColor } from './map-modes'

const realms = countryColorMap([
  { id: 'A', name: 'Test Realm A', color: '#c0504d', playable: true },
])
const land = (p: Partial<Province>): Province => ({
  id: 1,
  key: 'x',
  name: 'X',
  kind: 'land',
  terrain: 'forest',
  owner: 'A',
  polygon: [],
  neighbors: [],
  ...p,
})

test('country colors are parsed from #rrggbb', () => {
  expect(
    countryColorMap([{ id: 'B', name: 'Test Realm B', color: '#4F81BD', playable: true }]).get('B'),
  ).toBe(0x4f81bd)
})

test('political colors land by owner, sea blue, unowned grey', () => {
  expect(provinceColor(land({}), 'political', realms)).toBe(0xc0504d)
  expect(
    provinceColor(land({ kind: 'sea', terrain: 'sea', owner: null }), 'political', realms),
  ).toBe(0x2f5f8f)
  expect(provinceColor(land({ owner: null }), 'political', realms)).toBe(0x7f7f7f)
})

test.each([
  ['plains', 0x9bbf6a],
  ['forest', 0x3f7f3f],
  ['hills', 0xa89060],
  ['mountains', 0x8a8a8a],
  ['sea', 0x2f5f8f],
])('terrain colors %s', (terrain, color) => {
  expect(provinceColor(land({ terrain: terrain as Terrain }), 'terrain', realms)).toBe(color)
})

test('brighten mixes toward white', () => {
  expect(brighten(0x000000, 0.25)).toBe(0x404040)
  expect(brighten(0xffffff, 0.25)).toBe(0xffffff)
  expect(brighten(0x804020, 0)).toBe(0x804020)
  expect(brighten(0xc0504d, 0.25)).toBe(0xd07c7a)
})

test('a country colored black is drawn black, not as unowned', () => {
  const black = countryColorMap([
    { id: 'K', name: 'Test Realm K', color: '#000000', playable: true },
  ])
  expect(provinceColor(land({ owner: 'K' }), 'political', black)).toBe(0x000000)
})
