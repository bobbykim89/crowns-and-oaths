import type { Point } from './camera'
import { DRAG_THRESHOLD, EDGE_MARGIN, WHEEL_PIXELS_PER_NOTCH, ZOOM_STEP } from './tuning'

/** Which way to edge-scroll for a cursor at (x, y) in a window of the given size: -1, 0 or 1 per axis. */
export function edgeScrollDirection(x: number, y: number, width: number, height: number): Point {
  const axis = (pos: number, size: number) =>
    pos < EDGE_MARGIN ? -1 : pos >= size - EDGE_MARGIN ? 1 : 0
  return { x: axis(x, width), y: axis(y, height) }
}

const DOM_DELTA_LINE = 1
const DOM_DELTA_PAGE = 2
const LINES_PER_NOTCH = 3

/**
 * The zoom multiplier for a wheel event. Scrolling up (negative deltaY) zooms in. Partial notches
 * from smooth-scrolling devices zoom by a matching fraction of a step.
 */
export function wheelZoomFactor(deltaY: number, deltaMode: number): number {
  const notches =
    deltaMode === DOM_DELTA_LINE
      ? deltaY / LINES_PER_NOTCH
      : deltaMode === DOM_DELTA_PAGE
        ? deltaY
        : deltaY / WHEEL_PIXELS_PER_NOTCH
  return notches === 0 ? 1 : ZOOM_STEP ** -notches
}

const MIDDLE_BUTTON = 1
const RIGHT_BUTTON = 2
/** Bit in PointerEvent.buttons for each draggable PointerEvent.button. */
const BUTTON_BITS: Record<number, number> = { [MIDDLE_BUTTON]: 4, [RIGHT_BUTTON]: 2 }

/**
 * Tracks a middle- or right-button drag. A press only becomes a drag once the cursor has moved
 * DRAG_THRESHOLD pixels; the left button never drags.
 */
export class DragTracker {
  private button: number | null = null
  private start: Point = { x: 0, y: 0 }
  private last: Point = { x: 0, y: 0 }
  private active = false

  get dragging(): boolean {
    return this.active
  }

  down(button: number, x: number, y: number): void {
    if (this.button !== null) return
    if (button !== MIDDLE_BUTTON && button !== RIGHT_BUTTON) return
    this.button = button
    this.start = { x, y }
    this.last = { x, y }
    this.active = false
  }

  /**
   * The screen delta to pan by, or null when not dragging. `buttons` is the PointerEvent.buttons
   * mask: pointer events are chorded, so releasing the drag button while another is held arrives as
   * a move with the drag button's bit cleared, not as a pointerup.
   */
  move(x: number, y: number, buttons: number): Point | null {
    if (this.button === null) return null
    if ((buttons & BUTTON_BITS[this.button]!) === 0) {
      this.cancel()
      return null
    }
    if (!this.active) {
      if (Math.hypot(x - this.start.x, y - this.start.y) < DRAG_THRESHOLD) return null
      this.active = true
    }
    const delta = { x: x - this.last.x, y: y - this.last.y }
    this.last = { x, y }
    return delta
  }

  up(button: number): void {
    if (button === this.button) this.cancel()
  }

  cancel(): void {
    this.button = null
    this.active = false
  }
}

const LEFT_BUTTON = 0
/** Bit in PointerEvent.buttons for each clickable PointerEvent.button. */
const CLICK_BITS: Record<number, number> = { [LEFT_BUTTON]: 1, [RIGHT_BUTTON]: 2 }

/**
 * Tracks left and right clicks: a press released less than DRAG_THRESHOLD pixels from where it started. A
 * right press that ever moved DRAG_THRESHOLD away became a drag (it pans the map) and never clicks.
 */
export class ClickTracker {
  private readonly starts = new Map<number, Point>()

  down(button: number, x: number, y: number): void {
    if (button in CLICK_BITS) this.starts.set(button, { x, y })
  }

  /**
   * Pointer events are chorded: a release while another button is held arrives as a move with that
   * button's bit of `buttons` clear, not as a pointerup. That press can never become a click.
   */
  move(buttons: number, x: number, y: number): void {
    for (const [button, start] of this.starts) {
      const released = (buttons & CLICK_BITS[button]!) === 0
      const dragged =
        button === RIGHT_BUTTON && Math.hypot(x - start.x, y - start.y) >= DRAG_THRESHOLD
      if (released || dragged) this.starts.delete(button)
    }
  }

  /** True when this release of `button` completes a click. */
  up(button: number, x: number, y: number): boolean {
    const start = this.starts.get(button)
    if (start === undefined) return false
    this.starts.delete(button)
    return Math.hypot(x - start.x, y - start.y) < DRAG_THRESHOLD
  }

  cancel(): void {
    this.starts.clear()
  }
}
