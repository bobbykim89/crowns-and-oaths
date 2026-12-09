import { expect, test } from 'vitest'
import { ClickTracker, DragTracker, edgeScrollDirection, wheelZoomFactor } from './pointer'

test.each([
  [5, 450, -1, 0],
  [11, 450, -1, 0],
  [12, 450, 0, 0],
  [1587, 450, 0, 0],
  [1588, 450, 1, 0],
  [800, 0, 0, -1],
  [800, 899, 0, 1],
  [0, 0, -1, -1],
  [1599, 899, 1, 1],
  [800, 450, 0, 0],
])('edgeScrollDirection(%i, %i) in 1600x900 is (%i, %i)', (x, y, dx, dy) => {
  expect(edgeScrollDirection(x, y, 1600, 900)).toEqual({ x: dx, y: dy })
})

test('one wheel notch up zooms in by ZOOM_STEP, down zooms out', () => {
  expect(wheelZoomFactor(-100, 0)).toBeCloseTo(1.15)
  expect(wheelZoomFactor(100, 0)).toBeCloseTo(1 / 1.15)
})

test('smooth-scrolling devices zoom in proportion', () => {
  expect(wheelZoomFactor(-50, 0)).toBeCloseTo(Math.sqrt(1.15))
  expect(wheelZoomFactor(0, 0)).toBe(1)
})

test('line and page wheel modes count as notches', () => {
  expect(wheelZoomFactor(-3, 1)).toBeCloseTo(1.15)
  expect(wheelZoomFactor(-1, 2)).toBeCloseTo(1.15)
})

test('the left button never drags', () => {
  const d = new DragTracker()
  d.down(0, 10, 10)
  expect(d.move(100, 100, 1)).toBeNull()
  expect(d.dragging).toBe(false)
})

test.each([
  [1, 4],
  [2, 2],
])('button %i drags after 4 px, without losing the first 4 px', (button, buttons) => {
  const d = new DragTracker()
  d.down(button, 10, 10)
  expect(d.move(12, 11, buttons)).toBeNull()
  expect(d.move(14, 10, buttons)).toEqual({ x: 4, y: 0 })
  expect(d.move(20, 13, buttons)).toEqual({ x: 6, y: 3 })
  d.up(button)
  expect(d.dragging).toBe(false)
  expect(d.move(30, 30, 0)).toBeNull()
})

test('a right click that moves less than 4 px is not a drag', () => {
  const d = new DragTracker()
  d.down(2, 10, 10)
  expect(d.move(13, 10, 2)).toBeNull()
  d.up(2)
  expect(d.dragging).toBe(false)
})

test('releasing a different button does not end the drag', () => {
  const d = new DragTracker()
  d.down(2, 10, 10)
  d.move(20, 10, 3)
  d.up(0)
  expect(d.dragging).toBe(true)
})

test("a move with the drag button's bit cleared ends the drag (chorded release)", () => {
  const d = new DragTracker()
  d.down(2, 10, 10)
  d.move(20, 10, 3)
  expect(d.move(25, 10, 1)).toBeNull()
  expect(d.dragging).toBe(false)
})

test('a left press and release in place is a click', () => {
  const t = new ClickTracker()
  t.down(0, 10, 10)
  expect(t.up(0, 12, 11)).toBe(true)
})

test('moving 4 px or more is not a click', () => {
  const t = new ClickTracker()
  t.down(0, 10, 10)
  expect(t.up(0, 14, 10)).toBe(false)
})

test('the middle button never clicks', () => {
  const t = new ClickTracker()
  t.down(1, 10, 10)
  expect(t.up(1, 10, 10)).toBe(false)
})

test('a right press released in place is a right click; a right drag is not', () => {
  const t = new ClickTracker()
  t.down(2, 10, 10)
  t.move(2, 12, 11)
  expect(t.up(2, 12, 11)).toBe(true)
  // Dragged 4 px or more, even if it comes back: a drag, not a click.
  t.down(2, 10, 10)
  t.move(2, 30, 10)
  t.move(2, 11, 10)
  expect(t.up(2, 11, 10)).toBe(false)
  // A right press doesn't cancel a pending left one, nor complete it.
  t.down(0, 10, 10)
  t.down(2, 10, 10)
  t.move(3, 10, 10)
  expect(t.up(2, 10, 10)).toBe(true)
  expect(t.up(0, 10, 10)).toBe(true)
})

test('a move with the right bit clear cancels a pending right press', () => {
  const t = new ClickTracker()
  t.down(2, 10, 10)
  t.move(0, 10, 10)
  expect(t.up(2, 10, 10)).toBe(false)
})

test('a release without a press is not a click', () => {
  expect(new ClickTracker().up(0, 10, 10)).toBe(false)
})

test('one press gives at most one click', () => {
  const t = new ClickTracker()
  t.down(0, 10, 10)
  expect(t.up(0, 10, 10)).toBe(true)
  expect(t.up(0, 10, 10)).toBe(false)
})

test('a cancelled press is not a click', () => {
  const t = new ClickTracker()
  t.down(0, 10, 10)
  t.cancel()
  expect(t.up(0, 10, 10)).toBe(false)
})

test('a move with the left bit clear cancels a pending press', () => {
  const t = new ClickTracker()
  t.down(0, 10, 10)
  t.move(2, 10, 10)
  expect(t.up(0, 10, 10)).toBe(false)
})

test('a move with the left bit set keeps the press', () => {
  const t = new ClickTracker()
  t.down(0, 10, 10)
  t.move(1, 10, 10)
  expect(t.up(0, 10, 10)).toBe(true)
})
