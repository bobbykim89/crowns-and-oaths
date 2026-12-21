import { expect, test } from 'vitest'
import { defaultKeyBindings, type ActionId, type KeyChord } from '../data/key-bindings'
import { clampCamera, createCamera, screenToWorld, worldToScreen, type Camera } from './camera'
import { InputController } from './controller'
import type { KeyInput } from './keys'

const map = { width: 4096, height: 2048 }
const view = { width: 1600, height: 900 }

function make(zoom = 1): InputController {
  const c = new InputController({
    bindings: defaultKeyBindings,
    camera: clampCamera({ ...createCamera(map, view), zoom }),
    home: { x: 1024, y: 512 },
  })
  c.windowResize(1600, 900)
  return c
}

const k = (p: Partial<KeyInput>): KeyInput => ({
  code: '',
  key: '',
  ctrl: false,
  alt: false,
  repeat: false,
  inTextField: false,
  ...p,
})

/** How far world point (2048, 1024) has moved on screen since `before`. */
function shift(c: InputController, before: Camera) {
  const now = worldToScreen(c.camera, 2048, 1024)
  const then = worldToScreen(before, 2048, 1024)
  return { x: now.x - then.x, y: now.y - then.y }
}

test.each([
  [1, 60],
  [2, 60],
  [1, 30],
  [3, 144],
])('holding D pans 900 screen px per second (zoom %d, %d fps)', (zoom, fps) => {
  const c = make(zoom)
  const before = c.camera
  c.keyDown(k({ code: 'KeyD', key: 'd' }))
  for (let i = 0; i < fps; i++) c.update(1 / fps)
  expect(shift(c, before).x).toBeCloseTo(-900, 3)
})

test('two pan keys pan diagonally at the same speed', () => {
  const c = make()
  const before = c.camera
  c.keyDown(k({ code: 'KeyW', key: 'w' }))
  c.keyDown(k({ code: 'KeyD', key: 'd' }))
  c.update(0.1)
  const s = shift(c, before)
  expect(Math.hypot(s.x, s.y)).toBeCloseTo(90)
  expect(s.x).toBeCloseTo(-s.y)
})

test('keyup releases by physical key even if the key value changed', () => {
  const c = make()
  c.keyDown(k({ code: 'KeyD', key: 'D' }))
  c.keyUp(k({ code: 'KeyD', key: 'd' }))
  const before = c.camera
  c.update(0.1)
  expect(c.camera).toEqual(before)
})

test('losing focus releases held keys', () => {
  const c = make()
  c.keyDown(k({ code: 'KeyD', key: 'd' }))
  c.blur()
  c.focus()
  const before = c.camera
  c.update(0.1)
  expect(c.camera).toEqual(before)
})

test('a long frame is capped so a stall does not jump the map', () => {
  const c = make()
  const before = c.camera
  c.keyDown(k({ code: 'KeyD', key: 'd' }))
  c.update(5)
  expect(shift(c, before).x).toBeCloseTo(-90)
})

test('a zoom key tap zooms one step toward the screen center', () => {
  const c = make()
  c.keyDown(k({ code: 'Equal', key: '=' }))
  c.update(0.1)
  c.keyUp(k({ code: 'Equal', key: '=' }))
  expect(c.camera.zoom).toBeCloseTo(1.15)
  expect([c.camera.centerX, c.camera.centerY]).toEqual([expect.closeTo(2048), expect.closeTo(1024)])
})

test('holding a zoom key past 250 ms keeps zooming at 2x per second', () => {
  const c = make()
  c.keyDown(k({ code: 'PageUp', key: 'PageUp' }))
  for (let i = 0; i < 5; i++) c.update(0.05) // 250 ms: still one step
  expect(c.camera.zoom).toBeCloseTo(1.15)
  for (let i = 0; i < 10; i++) c.update(0.05) // 500 ms more
  expect(c.camera.zoom).toBeCloseTo(1.15 * Math.SQRT2)
})

test('press actions reach listeners once; repeats and unbound keys do not', () => {
  const c = make()
  const seen: ActionId[] = []
  c.onAction((a) => seen.push(a))
  expect(c.keyDown(k({ code: 'KeyE', key: 'e' }))).toBe(true)
  expect(c.keyDown(k({ code: 'KeyE', key: 'e', repeat: true }))).toBe(true)
  expect(c.keyDown(k({ code: 'KeyQ', key: 'q' }))).toBe(false)
  expect(seen).toEqual(['panel.economy'])
})

test('an unsubscribed listener hears nothing more', () => {
  const c = make()
  const seen: ActionId[] = []
  const off = c.onAction((a) => seen.push(a))
  off()
  c.keyDown(k({ code: 'KeyE', key: 'e' }))
  expect(seen).toEqual([])
})

const physicalChords = Object.values(defaultKeyBindings)
  .flat()
  .filter((ch): ch is Extract<KeyChord, { code: string }> => 'code' in ch)

test.each(physicalChords)('every bound physical key is reported as handled: %j', (chord) => {
  expect(make().keyDown(k({ code: chord.code, ctrl: chord.ctrl ?? false }))).toBe(true)
})

test('in a text field, every bound key but Esc fires nothing and moves nothing', () => {
  const c = make()
  const seen: ActionId[] = []
  c.onAction((a) => seen.push(a))
  expect(c.keyDown(k({ code: 'KeyE', key: 'e', inTextField: true }))).toBe(false)
  expect(c.keyDown(k({ code: 'Space', key: ' ', inTextField: true }))).toBe(false)
  expect(c.keyDown(k({ code: 'KeyW', key: 'w', inTextField: true }))).toBe(false)
  const before = c.camera
  c.update(1)
  expect(seen).toEqual([])
  expect(c.camera).toEqual(before)
})

test('in a text field, Esc still fires menu.escape', () => {
  const c = make()
  const seen: ActionId[] = []
  c.onAction((a) => seen.push(a))
  expect(c.keyDown(k({ code: 'Escape', key: 'Escape', inTextField: true }))).toBe(true)
  expect(seen).toEqual(['menu.escape'])
})

test('Home centers on the home point and keeps the zoom', () => {
  const c = make(2)
  c.keyDown(k({ code: 'Home', key: 'Home' }))
  expect(c.camera).toMatchObject({ zoom: 2, centerX: 1024, centerY: 512 })
})

test('the cursor at a window edge scrolls; leaving the window or losing focus stops it', () => {
  const c = make()
  let before = c.camera
  c.pointerMove(1595, 450, 0)
  c.update(0.1)
  expect(shift(c, before).x).toBeCloseTo(-90)

  c.pointerLeave()
  before = c.camera
  c.update(0.1)
  expect(c.camera).toEqual(before)

  c.pointerMove(1595, 450, 0)
  c.blur()
  before = c.camera
  c.update(0.1)
  expect(c.camera).toEqual(before)

  c.focus()
  c.update(0.1)
  expect(shift(c, before).x).toBeCloseTo(-90)
})

test('keyboard pan and edge-scroll in the same direction do not add up', () => {
  const c = make()
  const before = c.camera
  c.keyDown(k({ code: 'KeyD', key: 'd' }))
  c.pointerMove(1595, 450, 0)
  c.update(0.1)
  expect(shift(c, before).x).toBeCloseTo(-90)
})

test('dragging moves the map 1:1 with the cursor, and edge-scroll is off meanwhile', () => {
  const c = make()
  const grabbed = screenToWorld(c.camera, 800, 450)
  c.pointerDown(2, 800, 450)
  c.pointerMove(700, 400, 2)
  const now = worldToScreen(c.camera, grabbed.x, grabbed.y)
  expect([now.x, now.y]).toEqual([expect.closeTo(700), expect.closeTo(400)])

  c.pointerMove(1595, 400, 2)
  const before = c.camera
  c.update(0.1)
  expect(c.camera).toEqual(before)
})

test('the wheel zooms toward the cursor', () => {
  const c = make()
  const under = screenToWorld(c.camera, 400, 300)
  c.wheel(-100, 0, 400, 300)
  expect(c.camera.zoom).toBeCloseTo(1.15)
  const after = screenToWorld(c.camera, 400, 300)
  expect(after.x).toBeCloseTo(under.x)
  expect(after.y).toBeCloseTo(under.y)
})

test('viewResize keeps center and zoom, then re-applies the limits', () => {
  const c = make()
  c.viewResize(1280, 720)
  expect(c.camera).toMatchObject({ zoom: 1, centerX: 2048, centerY: 1024, viewWidth: 1280 })
})

// Pointer events are chorded: only the first button down fires pointerdown and only the last button
// up fires pointerup. Other presses and releases arrive as pointermove with a new `buttons` mask.
test('releasing the drag button while another button is held ends the drag', () => {
  const c = make()
  c.pointerDown(2, 800, 450) // right down: buttons 2
  c.pointerMove(700, 400, 2) // dragging
  c.pointerMove(700, 400, 3) // left down too
  c.pointerMove(700, 400, 1) // right up, left still down
  c.pointerUp(0, 700, 400) // left up: pointerup reports button 0
  const before = c.camera
  c.pointerMove(500, 300, 0)
  expect(c.camera).toEqual(before)
})

test('a cancelled pointer ends the drag', () => {
  const c = make()
  c.pointerDown(1, 800, 450)
  c.pointerMove(700, 400, 4)
  c.pointerCancel()
  const before = c.camera
  c.pointerMove(600, 300, 4)
  expect(c.camera).toEqual(before)
})

test.each([
  [1700, 450],
  [-5, 450],
  [800, 950],
])('a cursor reported outside the window (%i, %i) does not edge-scroll', (x, y) => {
  const c = make()
  c.pointerMove(x, y, 0)
  const before = c.camera
  c.update(0.1)
  expect(c.camera).toEqual(before)
})

test('a left click reaches click listeners in window coordinates', () => {
  const c = make()
  const clicks: number[][] = []
  c.onClick((x, y) => clicks.push([x, y]))
  c.pointerDown(0, 300, 200)
  c.pointerUp(0, 301, 200)
  expect(clicks).toEqual([[301, 200]])
})

test('a left press that moves away is not a click', () => {
  const c = make()
  const clicks: number[][] = []
  c.onClick((x, y) => clicks.push([x, y]))
  c.pointerDown(0, 300, 200)
  c.pointerMove(340, 200, 1)
  c.pointerUp(0, 340, 200)
  expect(clicks).toEqual([])
})

test('a right-drag release is not a click', () => {
  const c = make()
  const clicks: number[][] = []
  c.onClick((x, y) => clicks.push([x, y]))
  c.pointerDown(2, 300, 200)
  c.pointerMove(350, 200, 2)
  c.pointerUp(2, 350, 200)
  expect(clicks).toEqual([])
})

test('a right press released in place is a right click; a right drag is not', () => {
  const c = make()
  const clicks: number[][] = []
  const rights: number[][] = []
  c.onClick((x, y) => clicks.push([x, y]))
  c.onRightClick((x, y) => rights.push([x, y]))
  c.pointerDown(2, 300, 200)
  c.pointerMove(302, 200, 2)
  c.pointerUp(2, 302, 200)
  expect(rights).toEqual([[302, 200]])
  expect(clicks).toEqual([])
  c.pointerDown(2, 300, 200)
  c.pointerMove(350, 200, 2)
  c.pointerMove(301, 200, 2)
  c.pointerUp(2, 301, 200)
  expect(rights).toEqual([[302, 200]])
  // A left click is not a right click.
  c.pointerDown(0, 300, 200)
  c.pointerUp(0, 300, 200)
  expect(rights).toHaveLength(1)
})

test('a right click passes whether Shift was held', () => {
  const c = make()
  const rights: [number, number, boolean][] = []
  c.onRightClick((x, y, shift) => rights.push([x, y, shift]))
  c.pointerDown(2, 300, 200)
  c.pointerUp(2, 300, 200, true)
  c.pointerDown(2, 300, 200)
  c.pointerUp(2, 300, 200)
  expect(rights).toEqual([
    [300, 200, true],
    [300, 200, false],
  ])
})

test('while blocked, a right click does nothing', () => {
  const c = make()
  const rights: number[][] = []
  c.onRightClick((x, y) => rights.push([x, y]))
  c.setBlocked(true)
  c.pointerDown(2, 300, 200)
  c.pointerUp(2, 300, 200)
  expect(rights).toEqual([])
})

test('a cancelled left press is not a click', () => {
  const c = make()
  const clicks: number[][] = []
  c.onClick((x, y) => clicks.push([x, y]))
  c.pointerDown(0, 300, 200)
  c.pointerCancel()
  c.pointerUp(0, 300, 200)
  expect(clicks).toEqual([])
})

test('an unsubscribed click listener hears nothing', () => {
  const c = make()
  const clicks: number[][] = []
  const off = c.onClick((x, y) => clicks.push([x, y]))
  off()
  c.pointerDown(0, 300, 200)
  c.pointerUp(0, 300, 200)
  expect(clicks).toEqual([])
})

test('the cursor is reported inside the window and null outside it', () => {
  const c = make()
  expect(c.cursor).toBeNull()
  c.pointerMove(300, 200, 0)
  expect(c.cursor).toEqual({ x: 300, y: 200 })
  c.pointerMove(1700, 200, 0)
  expect(c.cursor).toBeNull()
  c.pointerMove(300, 200, 0)
  c.pointerLeave()
  expect(c.cursor).toBeNull()
})

test('while blocked, only Esc reaches action listeners', () => {
  const c = make()
  const seen: ActionId[] = []
  c.onAction((a) => seen.push(a))
  c.setBlocked(true)
  expect(c.blocked).toBe(true)
  expect(c.keyDown(k({ key: 'e', code: 'KeyE' }))).toBe(true)
  expect(c.keyDown(k({ key: 'Home', code: 'Home' }))).toBe(true)
  c.keyDown(k({ key: 'Escape', code: 'Escape' }))
  expect(seen).toEqual(['menu.escape'])
})

test('while blocked, Home does not move the camera', () => {
  const c = make()
  c.setBlocked(true)
  const before = c.camera
  c.keyDown(k({ key: 'Home', code: 'Home' }))
  expect(c.camera).toEqual(before)
})

test('blocking stops a held pan key, and pan keys pressed while blocked do nothing', () => {
  const c = make()
  c.keyDown(k({ key: 'd', code: 'KeyD' }))
  c.setBlocked(true)
  const before = c.camera
  c.update(0.1)
  expect(c.camera).toEqual(before)
  c.keyDown(k({ key: 'a', code: 'KeyA' }))
  c.keyDown(k({ key: '+', code: 'Equal' }))
  c.update(0.1)
  expect(c.camera).toEqual(before)
})

test('blocking cancels a drag in progress', () => {
  const c = make()
  c.pointerDown(2, 800, 450)
  c.pointerMove(700, 450, 2)
  c.setBlocked(true)
  const before = c.camera
  c.pointerMove(600, 450, 2)
  expect(c.camera).toEqual(before)
})

test('while blocked, the wheel, presses, clicks and edge-scrolling do nothing', () => {
  const c = make()
  const clicks: number[][] = []
  c.onClick((x, y) => clicks.push([x, y]))
  c.setBlocked(true)
  const before = c.camera
  c.wheel(-100, 0, 800, 450)
  c.pointerDown(2, 800, 450)
  c.pointerMove(700, 450, 2)
  c.pointerDown(0, 300, 200)
  c.pointerUp(0, 300, 200)
  c.pointerMove(1599, 450, 0)
  c.update(0.1)
  expect(c.camera).toEqual(before)
  expect(clicks).toEqual([])
})

test('blocking drops a pending left press', () => {
  const c = make()
  const clicks: number[][] = []
  c.onClick((x, y) => clicks.push([x, y]))
  c.pointerDown(0, 300, 200)
  c.setBlocked(true)
  c.setBlocked(false)
  c.pointerUp(0, 300, 200)
  expect(clicks).toEqual([])
})

test('unblocking restores input', () => {
  const c = make()
  c.setBlocked(true)
  c.setBlocked(false)
  expect(c.blocked).toBe(false)
  const seen: ActionId[] = []
  c.onAction((a) => seen.push(a))
  c.keyDown(k({ key: 'e', code: 'KeyE' }))
  expect(seen).toEqual(['panel.economy'])
})

test('a left press released by a chorded move is not a click later', () => {
  const c = make()
  const clicks: number[][] = []
  c.onClick((x, y) => clicks.push([x, y]))
  c.pointerDown(0, 300, 200)
  c.pointerMove(300, 200, 3) // right pressed too
  c.pointerMove(300, 200, 2) // left released while right held: no pointerup
  c.pointerUp(2, 300, 200)
  c.pointerUp(0, 300, 200) // a stray left release at the same spot
  expect(clicks).toEqual([])
})

test('opening a left panel over a revealed point slides it 48 px clear of the panel in 0.2 s', () => {
  const c = make(1)
  const p = screenToWorld(c.camera, 100, 450)
  c.setCover(280, 0, p)
  expect(worldToScreen(c.camera, p.x, p.y).x).toBeCloseTo(100) // no jump
  c.update(0.1)
  const mid = worldToScreen(c.camera, p.x, p.y).x
  expect(mid).toBeGreaterThan(100)
  expect(mid).toBeLessThan(328)
  c.update(0.1)
  expect(worldToScreen(c.camera, p.x, p.y).x).toBeCloseTo(328)
  expect(c.camera.coverLeft).toBe(280)
})

test('a revealed point already clear of the panel does not move the map', () => {
  const c = make(1)
  const before = c.camera
  c.setCover(280, 0, screenToWorld(before, 600, 450))
  c.update(0.3)
  expect(c.camera.centerX).toBe(before.centerX)
})

/** Holds a pan key for 6 s, which reaches the map's edge at zoom 1. */
function panToEdge(c: InputController, code: 'KeyA' | 'KeyD') {
  c.keyDown(k({ code, key: code.slice(3).toLowerCase() }))
  for (let i = 0; i < 60; i++) c.update(0.1)
  c.keyUp(k({ code, key: code.slice(3).toLowerCase() }))
}

test('opening a panel without a reveal point never moves the map, even at the map edge', () => {
  const c = make(1)
  panToEdge(c, 'KeyD')
  const before = c.camera.centerX
  c.setCover(0, 760, null)
  c.update(0.3)
  expect(c.camera.centerX).toBe(before)
})

test('closing a panel slides the map back to fill the view', () => {
  const c = make(1)
  c.setCover(280, 0, null)
  panToEdge(c, 'KeyA')
  expect(c.camera.centerX).toBe(520)
  c.setCover(0, 0, null)
  expect(c.camera.centerX).toBe(520)
  c.update(0.1) // frames are capped at 0.1 s
  c.update(0.1)
  expect(c.camera.centerX).toBeCloseTo(800)
})

test('narrowing a cover slides back only as far as needed', () => {
  const c = make(1)
  c.setCover(0, 760, null)
  panToEdge(c, 'KeyD')
  c.setCover(0, 360, null)
  c.update(0.1)
  c.update(0.1)
  expect(c.camera.centerX).toBeCloseTo(4096 - (800 - 360))
})

test('a point at the map edge is revealed as far as the limits allow', () => {
  const c = make(1)
  panToEdge(c, 'KeyA')
  c.setCover(280, 0, { x: 5, y: 1024 })
  c.update(0.1)
  c.update(0.1)
  expect(worldToScreen(c.camera, 5, 1024).x).toBeCloseTo(285) // the map's edge at the panel's edge
})

test.each([
  ['the wheel', (c: InputController) => c.wheel(-100, 0, 800, 450)],
  ['Home', (c: InputController) => void c.keyDown(k({ code: 'Home', key: 'Home' }))],
])('%s during a slide takes over from it', (_, input) => {
  const c = make(1)
  c.setCover(280, 0, screenToWorld(c.camera, 100, 450))
  c.update(0.05)
  input(c)
  const after = c.camera
  c.update(0.5)
  expect(c.camera.centerX).toBe(after.centerX)
})

test('a drag during a slide moves the slide with it instead of cutting it short', () => {
  const c = make(1)
  const p = screenToWorld(c.camera, 100, 450)
  c.setCover(280, 0, p)
  c.update(0.05)
  c.pointerDown(1, 800, 450)
  c.pointerMove(700, 450, 4) // the map follows the cursor 100 px left
  c.update(0.1)
  c.update(0.1)
  expect(worldToScreen(c.camera, p.x, p.y).x).toBeCloseTo(328 - 100)
})

test('closing a panel while panning slides back instead of jumping', () => {
  const c = make(1)
  c.setCover(280, 0, null)
  panToEdge(c, 'KeyA')
  c.keyDown(k({ code: 'KeyA', key: 'a' }))
  c.setCover(0, 0, null)
  c.update(1 / 60)
  expect(c.camera.centerX).toBeLessThan(700) // one frame in: well short of the 280 px it must travel
  for (let i = 0; i < 20; i++) c.update(1 / 60)
  expect(c.camera.centerX).toBeCloseTo(800)
})

test('a cover change during a reveal slide keeps the reveal', () => {
  const c = make(1)
  const p = screenToWorld(c.camera, 100, 450)
  c.setCover(280, 0, p)
  c.update(0.05)
  c.setCover(280, 360, null) // a side panel opens mid-slide
  c.update(0.1)
  c.update(0.1)
  expect(worldToScreen(c.camera, p.x, p.y).x).toBeCloseTo(328)
})

test('a vertical drag during a slide keeps the map inside its top and bottom edges', () => {
  const c = make(0) // all the way out: the map fills the view's height exactly
  c.setCover(280, 0, screenToWorld(c.camera, 100, 450))
  c.update(0.05)
  c.pointerDown(1, 800, 450)
  c.pointerMove(800, 750, 4) // drag 300 px down
  for (let i = 0; i < 3; i++) {
    c.update(1 / 60)
    expect(c.camera.centerY).toBeCloseTo(1024)
  }
})

test('a horizontal drag during a reveal keeps the map inside the view and the panel edge', () => {
  const c = make(0) // all the way out: the map is barely wider than the view
  c.setCover(280, 0, screenToWorld(c.camera, 100, 450))
  c.update(0.025)
  c.pointerDown(1, 800, 450)
  c.pointerMove(500, 450, 4) // drag 300 px left, toward the map's right edge
  for (let i = 0; i < 15; i++) {
    c.update(1 / 60)
    expect(worldToScreen(c.camera, 4096, 0).x).toBeGreaterThanOrEqual(1600 - 1e-6) // no gap on the right
    expect(worldToScreen(c.camera, 0, 0).x).toBeLessThanOrEqual(280 + 1e-6) // none beside the panel
  }
})

test('a slide waits while the game menu is open and finishes once it closes', () => {
  const c = make(1)
  c.setCover(280, 0, null)
  panToEdge(c, 'KeyA')
  c.setCover(0, 0, null) // Esc closes the panel...
  c.setBlocked(true) // ...and Esc again opens the menu, mid-slide
  for (let i = 0; i < 3; i++) c.update(0.1)
  expect(c.camera.centerX).toBe(520)
  c.setBlocked(false)
  c.update(0.1)
  c.update(0.1)
  expect(c.camera.centerX).toBeCloseTo(800)
})

test('setBindings takes effect on the next key', () => {
  const c = make()
  const heard: ActionId[] = []
  c.onAction((a) => heard.push(a))
  c.setBindings({ ...defaultKeyBindings, 'panel.economy': [{ key: 'k' }] })
  c.keyDown(k({ code: 'KeyE', key: 'e' }))
  c.keyDown(k({ code: 'KeyK', key: 'k' }))
  expect(heard).toEqual(['panel.economy'])
})

test('focusOn slides a point to the middle of the uncovered view', () => {
  const c = make(1)
  c.setCover(400, 0, null)
  for (let i = 0; i < 60; i++) c.update(1 / 30)
  const p = { x: 2600, y: 1200 }
  c.focusOn(p)
  // Not there at once: it slides.
  expect(Math.abs(worldToScreen(c.camera, p.x, p.y).x - 1000)).toBeGreaterThan(1)
  for (let i = 0; i < 60; i++) c.update(1 / 30)
  const at = worldToScreen(c.camera, p.x, p.y)
  expect(Math.abs(at.x - (400 + view.width) / 2)).toBeLessThan(1)
  expect(Math.abs(at.y - view.height / 2)).toBeLessThan(1)
})
