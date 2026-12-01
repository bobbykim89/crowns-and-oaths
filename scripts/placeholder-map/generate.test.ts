import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { validateMap, type GameMap } from '../../src/data/map-schema'
import { placeholderMap } from '../../src/data/placeholder-map'
import { pointInPolygon } from '../../src/input/picking'
import { formatMapJson, generatePlaceholderMap, PLACEHOLDER_MAP_SEED } from './generate'

const map = generatePlaceholderMap(PLACEHOLDER_MAP_SEED)

function landMasses(m: GameMap): number {
  const land = new Map(m.provinces.filter((p) => p.kind === 'land').map((p) => [p.id, p]))
  const seen = new Set<number>()
  let masses = 0
  for (const id of land.keys()) {
    if (seen.has(id)) continue
    masses++
    const stack = [id]
    seen.add(id)
    while (stack.length > 0) {
      for (const n of land.get(stack.pop()!)!.neighbors) {
        if (land.has(n) && !seen.has(n)) {
          seen.add(n)
          stack.push(n)
        }
      }
    }
  }
  return masses
}

test('the generator is deterministic', () => {
  expect(generatePlaceholderMap(PLACEHOLDER_MAP_SEED)).toEqual(map)
})

test('the map passes validation', () => {
  expect(validateMap(map)).toEqual([])
})

test('40 land provinces, 12 sea zones, 4096 x 2048', () => {
  expect(map.provinces.filter((p) => p.kind === 'land').map((p) => p.id)).toEqual(
    Array.from({ length: 40 }, (_, i) => i + 1),
  )
  expect(map.provinces.filter((p) => p.kind === 'sea').map((p) => p.id)).toEqual(
    Array.from({ length: 12 }, (_, i) => i + 41),
  )
  expect([map.width, map.height]).toEqual([4096, 2048])
})

test('five placeholder realms, Test Realm A to E, each owning land', () => {
  expect(map.realms).toEqual([
    { id: 'A', name: 'Test Realm A', color: '#c0504d' },
    { id: 'B', name: 'Test Realm B', color: '#4f81bd' },
    { id: 'C', name: 'Test Realm C', color: '#9bbb59' },
    { id: 'D', name: 'Test Realm D', color: '#8064a2' },
    { id: 'E', name: 'Test Realm E', color: '#f79646' },
  ])
  for (const realm of map.realms) {
    expect(map.provinces.some((p) => p.owner === realm.id)).toBe(true)
  }
})

test('the capital belongs to Test Realm A', () => {
  const capital = map.provinces.find((p) => p.id === map.capitalProvinceId)
  expect(capital?.owner).toBe('A')
})

test('province names are unique', () => {
  const names = map.provinces.map((p) => p.name)
  expect(new Set(names).size).toBe(names.length)
})

test('the land forms 2 or 3 masses', () => {
  expect([2, 3]).toContain(landMasses(map))
})

test('every point of the map is inside exactly one province or sea zone', () => {
  for (let i = 0; i < 64; i++) {
    for (let j = 0; j < 32; j++) {
      const x = (i + 0.37) * 64
      const y = (j + 0.37) * 64
      const hits = map.provinces.filter((p) => pointInPolygon(x, y, p.polygon))
      expect(
        hits.map((p) => p.id),
        `point (${x}, ${y})`,
      ).toHaveLength(1)
    }
  }
})

test('the committed file is exactly the generator output', () => {
  expect(placeholderMap).toEqual(map)
  const text = readFileSync(
    new URL('../../src/data/maps/placeholder-map.json', import.meta.url),
    'utf8',
  )
  expect(text).toBe(formatMapJson(map))
})
