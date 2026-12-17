import { expect, test } from 'vitest'
import packageJson from '../package.json' with { type: 'json' }
import { buildId } from './build-stamp'

test('a production build stamps its commit; dev and e2e stamp "test"', () => {
  expect(buildId('production', {}, () => '1b99ec286c0a7f00')).toBe('1b99ec286c0a')
  expect(buildId('e2e', {}, () => 'abc')).toBe('test')
  expect(buildId('development', {}, () => 'abc')).toBe('test')
})

test('CROWNS_BUILD_ID overrides the commit, and an unreadable git gives "unknown"', () => {
  expect(buildId('production', { CROWNS_BUILD_ID: 'r1' }, () => 'abc')).toBe('r1')
  expect(
    buildId('production', {}, () => {
      throw new Error('no git')
    }),
  ).toBe('unknown')
})

test('unit tests see the test stamp and the package version', () => {
  expect(__BUILD_ID__).toBe('test')
  expect(__GAME_VERSION__).toBe(packageJson.version)
})
