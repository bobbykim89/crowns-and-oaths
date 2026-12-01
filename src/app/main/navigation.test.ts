import { expect, test } from 'vitest'
import { isAllowedNavigation } from './navigation'

const dev = 'http://localhost:5173'

test('allows the dev server origin in dev', () => {
  expect(isAllowedNavigation('http://localhost:5173/index.html', dev)).toBe(true)
})

test('rejects other origins', () => {
  expect(isAllowedNavigation('https://example.com/', dev)).toBe(false)
  expect(isAllowedNavigation('http://localhost:5174/', dev)).toBe(false)
})

test('rejects look-alike hosts that share a prefix', () => {
  expect(isAllowedNavigation('http://localhost:5173.evil.com/', dev)).toBe(false)
})

test('rejects everything when there is no dev server (packaged app)', () => {
  expect(isAllowedNavigation('http://localhost:5173/', undefined)).toBe(false)
  expect(isAllowedNavigation('file:///etc/passwd', undefined)).toBe(false)
})

test('rejects unparseable URLs', () => {
  expect(isAllowedNavigation('not a url', dev)).toBe(false)
})
