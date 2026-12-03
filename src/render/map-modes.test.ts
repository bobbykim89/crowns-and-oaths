import { expect, test } from 'vitest'
import type { Province } from '../data/content/game-map'
import { brighten, countryColorMap, mapColors, provinceColor } from './map-modes'

const realms = mapColors({
  countries: [{ id: 'A', name: 'Test Realm A', color: '#c0504d', playable: true, capital: null }],
  terrains: [
    { id: 'plains', color: '#9bbf6a' },
    { id: 'forest', color: '#3f7f3f' },
    { id: 'desert', color: '#d8c27a' },
    { id: 'sea', color: '#2f5f8f' },
  ],
})
const land = (p: Partial<Province>): Province => ({
  id: 1,
  key: 'x',
  name: 'X',
  kind: 'land',
  terrain: 'forest',
  features: [],
  region: 'r',
  owner: 'A',
  pieces: [],
  neighbors: [],
  center: [0, 0],
  ...p,
})

test('country colors are parsed from #rrggbb', () => {
  expect(
    countryColorMap([
      { id: 'B', name: 'Test Realm B', color: '#4F81BD', playable: true, capital: null },
    ]).get('B'),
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
  ['desert', 0xd8c27a],
  ['sea', 0x2f5f8f],
])('terrain colors come from the map data: %s', (terrain, color) => {
  expect(provinceColor(land({ terrain }), 'terrain', realms)).toBe(color)
})

test('wasteland is its own color in both modes', () => {
  const waste = land({ kind: 'wasteland', terrain: 'plains', owner: null, region: null })
  expect(provinceColor(waste, 'political', realms)).toBe(0x4a4a4a)
  expect(provinceColor(waste, 'terrain', realms)).toBe(0x4a4a4a)
})

test('brighten mixes toward white', () => {
  expect(brighten(0x000000, 0.25)).toBe(0x404040)
  expect(brighten(0xffffff, 0.25)).toBe(0xffffff)
  expect(brighten(0x804020, 0)).toBe(0x804020)
  expect(brighten(0xc0504d, 0.25)).toBe(0xd07c7a)
})

test('a country colored black is drawn black, not as unowned', () => {
  const black = mapColors({
    countries: [{ id: 'K', name: 'Test Realm K', color: '#000000', playable: true, capital: null }],
    terrains: [],
  })
  expect(provinceColor(land({ owner: 'K' }), 'political', black)).toBe(0x000000)
})
