import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { generatePlaceholderMap, PLACEHOLDER_MAP_SEED, placeholderPackFiles } from './generate'

const world = generatePlaceholderMap(PLACEHOLDER_MAP_SEED)
const files = placeholderPackFiles(world)
const byKind = (kind: string) => world.provinces.filter((p) => p.kind === kind)

test('the generator is deterministic', () => {
  const again = placeholderPackFiles(generatePlaceholderMap(PLACEHOLDER_MAP_SEED))
  expect(again['map/provinces.json']).toBe(files['map/provinces.json'])
  expect(
    Buffer.from(again['map/provinces.png'] as Uint8Array).equals(
      Buffer.from(files['map/provinces.png'] as Uint8Array),
    ),
  ).toBe(true)
})

test('39 land provinces, a wasteland, 12 sea zones and a lake, 4096 x 2048', () => {
  expect(byKind('land')).toHaveLength(39)
  expect(byKind('wasteland')).toHaveLength(1)
  expect(byKind('sea')).toHaveLength(13)
  expect(world.provinces.at(-1)!.name).toMatch(/^Lake /)
  expect([world.width, world.height]).toEqual([4096, 2048])
})

test('five placeholder countries, Test Realm A to E, each owning land', () => {
  expect(world.countries.map((c) => c.id)).toEqual([
    'test_realm_a',
    'test_realm_b',
    'test_realm_c',
    'test_realm_d',
    'test_realm_e',
  ])
  for (const country of world.countries) {
    expect(world.provinces.some((p) => p.owner === country.id)).toBe(true)
  }
})

test('the capital is still Lisco, of Test Realm A', () => {
  const capital = world.provinces[world.capitalProvinceId - 1]!
  expect([capital.name, capital.owner]).toEqual(['Lisco', 'test_realm_a'])
})

test('every land province has a region; sea zones and wasteland have none', () => {
  expect(byKind('land').every((p) => p.region !== null)).toBe(true)
  expect([...byKind('sea'), ...byKind('wasteland')].every((p) => p.region === null)).toBe(true)
  expect(world.regions.length).toBeGreaterThanOrEqual(6)
})

test('every terrain and every hand-set feature appears', () => {
  const terrains = new Set(world.provinces.map((p) => p.terrain))
  for (const t of ['plains', 'hills', 'forest', 'mountains', 'desert', 'jungle', 'marsh', 'sea']) {
    expect(terrains.has(t), t).toBe(true)
  }
  const features = new Set(world.provinces.flatMap((p) => p.features))
  expect([...features].sort()).toEqual(['cold', 'river', 'tropical'])
})

test('every pixel belongs to a province, and colors are distinct', () => {
  expect(world.labels.indexOf(0)).toBe(-1)
  expect(new Set(world.provinces.map((p) => p.color)).size).toBe(world.provinces.length)
})

test('province keys are the names, lower case with underscores', () => {
  for (const p of world.provinces) expect(p.key).toBe(p.name.toLowerCase().replaceAll(' ', '_'))
})

test('the committed files are exactly the generator output', () => {
  expect(Object.keys(files).sort()).toEqual([
    'common/countries.json',
    'localization/en/placeholder-map.yaml',
    'map/provinces.json',
    'map/provinces.png',
    'map/regions.json',
    'scenarios/149/scenario.json',
  ])
  for (const [path, content] of Object.entries(files)) {
    const committed = readFileSync(new URL(`../../content/base/${path}`, import.meta.url))
    if (typeof content === 'string') expect(committed.toString('utf8'), path).toBe(content)
    else expect(committed.equals(Buffer.from(content)), path).toBe(true)
  }
})
