import { expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { allCodeKeys } from './text-keys'

test('every key the code uses exists in English', async () => {
  const { text } = await loadBaseContent()
  const missing = allCodeKeys().filter((key) => !text.has(key))
  expect(missing).toEqual([])
})

test('the code asks for keys from every area of the UI', () => {
  const keys = allCodeKeys()
  for (const key of [
    'action.panel.economy.name',
    'panel.economy.title',
    'ui.mapMode.tradeRoutes',
    'resource.gold.name',
    'terrain.hills.name',
    'ui.coming.phase14',
    'wiki.speeds.perDay.one',
    'wiki.speeds.perDay.other',
    'ui.menu.resume',
  ]) {
    expect(keys).toContain(key)
  }
})
