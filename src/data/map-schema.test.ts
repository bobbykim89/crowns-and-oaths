import { expect, test } from 'vitest'
import { parseMap, validateMap, type GameMap } from './map-schema'

/** Realm A owns land provinces 1 and 2, side by side above sea zone 3. Province 1 is the capital. */
function validMap(): GameMap {
  return {
    width: 2,
    height: 2,
    capitalProvinceId: 1,
    realms: [{ id: 'A', name: 'Test Realm A', color: '#c0504d' }],
    provinces: [
      {
        id: 1,
        name: 'Valmor',
        kind: 'land',
        terrain: 'plains',
        owner: 'A',
        polygon: [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        neighbors: [2, 3],
      },
      {
        id: 2,
        name: 'Tessin',
        kind: 'land',
        terrain: 'forest',
        owner: 'A',
        polygon: [
          [1, 0],
          [2, 0],
          [2, 1],
          [1, 1],
        ],
        neighbors: [1, 3],
      },
      {
        id: 3,
        name: 'Orlen Sea',
        kind: 'sea',
        terrain: 'sea',
        owner: null,
        polygon: [
          [0, 1],
          [2, 1],
          [2, 2],
          [0, 2],
        ],
        neighbors: [1, 2],
      },
    ],
  }
}

test('the small fixture map is valid', () => {
  expect(validateMap(validMap())).toEqual([])
})

test('duplicate IDs are reported', () => {
  const m = validMap()
  m.provinces[1]!.id = 1
  expect(validateMap(m)).toContain('duplicate province id 1')
})

test('an unknown neighbor is reported', () => {
  const m = validMap()
  m.provinces[0]!.neighbors = [2, 3, 9]
  expect(validateMap(m)).toContain('province 1 lists unknown neighbor 9')
})

test('a one-sided neighbor is reported', () => {
  const m = validMap()
  m.provinces[1]!.neighbors = [3]
  expect(validateMap(m)).toContain('province 1 lists 2 as a neighbor but 2 does not list 1')
})

test('a polygon with fewer than 3 points is reported', () => {
  const m = validMap()
  m.provinces[1]!.polygon = [
    [1, 0],
    [2, 0],
  ]
  expect(validateMap(m)).toContain('province 2 polygon has fewer than 3 points')
})

test('a sea zone with an owner is reported', () => {
  const m = validMap()
  m.provinces[2]!.owner = 'A'
  expect(validateMap(m)).toContain('sea zone 3 has an owner')
})

test('a sea zone whose terrain is not sea is reported', () => {
  const m = validMap()
  m.provinces[2]!.terrain = 'plains'
  expect(validateMap(m)).toContain('province 3 kind and terrain disagree')
})

test('a land province with sea terrain is reported', () => {
  const m = validMap()
  m.provinces[0]!.terrain = 'sea'
  expect(validateMap(m)).toContain('province 1 kind and terrain disagree')
})

test('an owner that is not a listed realm is reported', () => {
  const m = validMap()
  m.provinces[1]!.owner = 'Z'
  expect(validateMap(m)).toContain('province 2 has unknown owner Z')
})

test('a missing capital is reported', () => {
  const m = validMap()
  m.capitalProvinceId = 99
  expect(validateMap(m)).toContain('capital 99 does not exist')
})

test('a capital at sea is reported', () => {
  const m = validMap()
  m.capitalProvinceId = 3
  expect(validateMap(m)).toContain('capital 3 is not a land province')
})

test('messages come out in rule order', () => {
  const m = validMap()
  m.provinces[2]!.owner = 'A'
  m.provinces[0]!.polygon = []
  expect(validateMap(m)).toEqual([
    'province 1 polygon has fewer than 3 points',
    'sea zone 3 has an owner',
  ])
})

test('parseMap returns a valid map', () => {
  expect(parseMap(validMap())).toEqual(validMap())
})

test('parseMap rejects a malformed file with the schema error', () => {
  expect(() => parseMap({ width: 4096 })).toThrow()
})

test('parseMap rejects an unknown terrain and a bad realm color', () => {
  const badTerrain: unknown = {
    ...validMap(),
    provinces: [{ ...validMap().provinces[0], terrain: 'swamp' }],
  }
  expect(() => parseMap(badTerrain)).toThrow()
  const badColor: unknown = {
    ...validMap(),
    realms: [{ id: 'A', name: 'Test Realm A', color: 'red' }],
  }
  expect(() => parseMap(badColor)).toThrow()
})

test('parseMap throws every rule problem at once', () => {
  const m = validMap()
  m.provinces[2]!.owner = 'A'
  m.capitalProvinceId = 99
  expect(() => parseMap(m)).toThrow(/sea zone 3 has an owner[\s\S]*capital 99 does not exist/)
})
