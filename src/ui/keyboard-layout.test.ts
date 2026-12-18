import { expect, test, vi } from 'vitest'
import { readKeyboardLayout } from './keyboard-layout'

const withKeyboard = (keyboard: unknown) => ({ keyboard }) as unknown as Navigator

test("the browser's layout map is the layout", async () => {
  const map = new Map([['KeyW', 'z']])
  const layout = await readKeyboardLayout(
    withKeyboard({ getLayoutMap: () => Promise.resolve(map) }),
  )
  expect(layout?.get('KeyW')).toBe('z')
})

test('no keyboard API, or a refusal, gives no layout', async () => {
  expect(await readKeyboardLayout(withKeyboard(undefined))).toBeNull()
  expect(
    await readKeyboardLayout(withKeyboard({ getLayoutMap: () => Promise.reject(new Error('no')) })),
  ).toBeNull()
})

test('a layout read that never answers gives no layout after a second, so the game still starts', async () => {
  vi.useFakeTimers()
  try {
    const read = readKeyboardLayout(withKeyboard({ getLayoutMap: () => new Promise(() => {}) }))
    await vi.advanceTimersByTimeAsync(1000)
    expect(await read).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})
