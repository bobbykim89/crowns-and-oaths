// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { animationFrames } from './use-game-clock'

let pending = new Map<number, FrameRequestCallback>()
let nextId = 1

/** Runs the scheduled animation frame at timestamp `now` (milliseconds). */
function frameAt(now: number) {
  const due = [...pending.entries()]
  pending = new Map()
  for (const [, callback] of due) callback(now)
}

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  pending = new Map()
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    pending.set(nextId, cb)
    return nextId++
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => pending.delete(id))
})

afterEach(() => {
  vi.unstubAllGlobals()
  setVisibility('visible')
})

test('reports the first frame as 0 seconds, then the time between frames', () => {
  const seen: number[] = []
  const stop = animationFrames((s) => seen.push(s))
  frameAt(1000)
  frameAt(1016)
  frameAt(1050)
  stop()
  expect(seen.map((s) => Math.round(s * 1000))).toEqual([0, 16, 34])
})

test('stopping cancels the next frame', () => {
  const seen: number[] = []
  const stop = animationFrames((s) => seen.push(s))
  frameAt(1000)
  stop()
  frameAt(1016)
  expect(seen).toEqual([0])
})

test('time spent hidden is never reported when the page comes back', () => {
  const seen: number[] = []
  const stop = animationFrames((s) => seen.push(s))
  frameAt(1000)
  setVisibility('hidden') // the browser stops sending frames
  setVisibility('visible')
  frameAt(61_000) // a minute later
  frameAt(61_016)
  stop()
  expect(seen.map((s) => Math.round(s * 1000))).toEqual([0, 0, 16])
})

test('a frame that throws does not end the loop', () => {
  const seen: number[] = []
  const stop = animationFrames((s) => {
    seen.push(s)
    if (seen.length === 1) throw new Error('a broken day')
  })
  expect(() => frameAt(1000)).toThrow('a broken day')
  frameAt(1016)
  stop()
  expect(seen.map((s) => Math.round(s * 1000))).toEqual([0, 16])
})
