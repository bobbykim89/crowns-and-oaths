import { expect, test } from 'vitest'
import {
  centerOn,
  clampCamera,
  createCamera,
  panByScreen,
  resizeView,
  screenToWorld,
  setCover,
  worldToScreen,
  zoomAt,
} from './camera'
import { MAX_ZOOM, ZOOM_STEP } from './tuning'

const map = { width: 4096, height: 2048 }
const view = { width: 1600, height: 900 }
const at = (zoom: number, x = 2048, y = 1024) =>
  clampCamera({ ...createCamera(map, view), zoom, centerX: x, centerY: y })

test('starts zoomed out so the map fills the view, centered, with nothing covered', () => {
  const c = createCamera(map, view)
  expect(c.zoom).toBeCloseTo(900 / 2048)
  expect(c).toMatchObject({ centerX: 2048, centerY: 1024, coverLeft: 0, coverRight: 0 })
})

test('zoom stays between fill-the-view and MAX_ZOOM', () => {
  expect(zoomAt(at(1), 1000, 800, 450).zoom).toBe(MAX_ZOOM)
  expect(zoomAt(at(1), 0.001, 800, 450).zoom).toBeCloseTo(900 / 2048)
})

test('fully zoomed out, the map fills the view: it scrolls sideways but not up and down', () => {
  const c = createCamera(map, view)
  expect(panByScreen(c, 0, 500).centerY).toBe(1024)
  expect(panByScreen(c, 1e6, 0).centerX).toBeCloseTo(4096 - 800 / c.zoom)
})

test('an open panel lets the map edge scroll as far as the panel edge', () => {
  expect(panByScreen(setCover(at(1), 280, 0), -1e6, 0).centerX).toBe(800 - 280)
  expect(panByScreen(setCover(at(1), 0, 760), 1e6, 0).centerX).toBe(4096 - (800 - 760))
})

test('covers do not change the zoom limit', () => {
  expect(zoomAt(setCover(at(1), 280, 760), 0.001, 800, 450).zoom).toBeCloseTo(900 / 2048)
})

test('covers that leave no room are ignored', () => {
  expect(panByScreen(setCover(at(1), 1000, 700), -1e6, 0).centerX).toBe(800)
})

test('resizeView keeps the covers', () => {
  const c = resizeView(setCover(at(1), 280, 0), 1280, 720)
  expect(c).toMatchObject({ coverLeft: 280, coverRight: 0 })
  expect(panByScreen(c, -1e6, 0).centerX).toBe(640 - 280)
})

test('zoomAt keeps the world point under the cursor fixed', () => {
  const before = screenToWorld(at(1), 400, 300)
  const after = screenToWorld(zoomAt(at(1), ZOOM_STEP, 400, 300), 400, 300)
  expect(after.x).toBeCloseTo(before.x)
  expect(after.y).toBeCloseTo(before.y)
})

test('screenToWorld and worldToScreen are inverses', () => {
  const c = at(1.7, 1500, 900)
  const w = screenToWorld(c, 123, 456)
  const s = worldToScreen(c, w.x, w.y)
  expect(s.x).toBeCloseTo(123)
  expect(s.y).toBeCloseTo(456)
})

test('panByScreen moves the map the same screen distance at any zoom', () => {
  for (const zoom of [1, 2, 3.5]) {
    const c = at(zoom)
    const moved = panByScreen(c, 100, 0)
    expect(worldToScreen(moved, 2048, 1024).x - worldToScreen(c, 2048, 1024).x).toBeCloseTo(-100)
  }
})

test('the view stops at the map edges', () => {
  expect(panByScreen(at(1), 1e6, 0).centerX).toBe(4096 - 800)
  expect(panByScreen(at(1), -1e6, -1e6)).toMatchObject({ centerX: 800, centerY: 450 })
})

test('resizeView keeps center and zoom, then re-applies the limits', () => {
  expect(resizeView(at(1, 2000, 1000), 1280, 720)).toMatchObject({
    zoom: 1,
    centerX: 2000,
    centerY: 1000,
  })
  const big = resizeView(at(1, 2000, 1000), 8000, 4000)
  expect(big.zoom).toBeCloseTo(8000 / 4096)
  expect(big.centerX).toBe(2048)
})

test('centerOn keeps the zoom and respects the limits', () => {
  expect(centerOn(at(2), 1024, 512)).toMatchObject({ zoom: 2, centerX: 1024, centerY: 512 })
  expect(centerOn(at(1), 0, 0)).toMatchObject({ centerX: 800, centerY: 450 })
})
