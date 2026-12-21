import { holdActions, type ActionId, type KeyBindings } from '../data/key-bindings'
import {
  centerOn,
  clampCamera,
  panByScreen,
  resizeView,
  setCover,
  worldToScreen,
  zoomAt,
  type Camera,
  type Point,
  type Size,
} from './camera'
import { resolveAction, type KeyInput } from './keys'
import { ClickTracker, DragTracker, edgeScrollDirection, wheelZoomFactor } from './pointer'
import {
  MAX_FRAME_SECONDS,
  PAN_SPEED,
  REVEAL_MARGIN,
  SLIDE_SECONDS,
  ZOOM_HOLD_DELAY,
  ZOOM_HOLD_RATE,
  ZOOM_STEP,
} from './tuning'

export interface InputControllerOptions {
  bindings: KeyBindings
  camera: Camera
  /** Where Home centers the camera, in world units. */
  home: Point
}

const panVectors: Partial<Record<ActionId, Point>> = {
  'pan.up': { x: 0, y: -1 },
  'pan.down': { x: 0, y: 1 },
  'pan.left': { x: -1, y: 0 },
  'pan.right': { x: 1, y: 0 },
}

const zoomSigns: Partial<Record<ActionId, number>> = { 'zoom.in': 1, 'zoom.out': -1 }

/**
 * Turns keyboard and pointer input into camera movement and actions. It takes plain event data
 * (see attach-dom.ts for the DOM side) and advances the camera from elapsed time in update(), so
 * movement doesn't depend on frame rate.
 */
export class InputController {
  private cam: Camera
  private bindings: KeyBindings
  private readonly home: Point
  private readonly listeners = new Set<(action: ActionId) => void>()
  private readonly clickListeners = new Set<(x: number, y: number) => void>()
  private readonly rightClickListeners = new Set<(x: number, y: number, shift: boolean) => void>()
  /** Held hold-actions, keyed by physical key so a keyup releases them whatever `key` it reports. */
  private readonly held = new Map<string, { action: ActionId; seconds: number }>()
  private readonly drag = new DragTracker()
  private readonly click = new ClickTracker()
  private pointer: Point | null = null
  private windowSize: Size | null = null
  private focused = true
  private isBlocked = false
  /** A slide in progress toward `to` (a view center, in world units), `seconds` in. */
  private slide: { to: Point; seconds: number } | null = null

  constructor(options: InputControllerOptions) {
    this.cam = options.camera
    this.bindings = options.bindings
    this.home = options.home
  }

  /** Replaces the bindings; the next key pressed uses them. Keys already held finish as they began. */
  setBindings(bindings: KeyBindings): void {
    this.bindings = bindings
  }

  get camera(): Camera {
    return this.cam
  }

  /** The cursor in window coordinates, or null when it's unknown or outside the window. */
  get cursor(): Point | null {
    return this.cursorInWindow() ? { ...this.pointer! } : null
  }

  /** True while the game menu is open: see setBlocked. */
  get blocked(): boolean {
    return this.isBlocked
  }

  /**
   * Blocks the map while the modal game menu is open: only Esc reaches action listeners, and the map
   * doesn't move or take clicks. Blocking also stops held keys, drags and pending clicks, and holds a slide.
   */
  setBlocked(blocked: boolean): void {
    this.isBlocked = blocked
    if (blocked) {
      this.held.clear()
      this.drag.cancel()
      this.click.cancel()
    }
  }

  /** Subscribes to left clicks, in window coordinates. Returns a function that unsubscribes. */
  onClick(listener: (x: number, y: number) => void): () => void {
    this.clickListeners.add(listener)
    return () => this.clickListeners.delete(listener)
  }

  /**
   * Subscribes to right clicks, in window coordinates: a right release near its press that never became a
   * drag. Returns a function that unsubscribes.
   */
  onRightClick(listener: (x: number, y: number, shift: boolean) => void): () => void {
    this.rightClickListeners.add(listener)
    return () => this.rightClickListeners.delete(listener)
  }

  /** Subscribes to press actions. Returns a function that unsubscribes. */
  onAction(listener: (action: ActionId) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Returns true when the keystroke matched a binding, so the caller can preventDefault. */
  keyDown(e: KeyInput): boolean {
    const action = resolveAction(this.bindings, e)
    if (action === null) return false
    // Keys type into a text field; only Esc still reaches the hotkeys, so it can close what holds the field.
    if (e.inTextField && action !== 'menu.escape') return false
    if (this.isBlocked && action !== 'menu.escape') return true
    if (e.repeat) return true

    if (holdActions.has(action)) {
      if (this.held.has(e.code)) return true
      this.held.set(e.code, { action, seconds: 0 })
      const sign = zoomSigns[action]
      if (sign !== undefined) this.zoomAtCenter(ZOOM_STEP ** sign)
      return true
    }

    if (action === 'camera.home') {
      this.slide = null
      this.cam = centerOn(this.cam, this.home.x, this.home.y)
    }
    for (const listener of this.listeners) listener(action)
    return true
  }

  keyUp(e: KeyInput): void {
    this.held.delete(e.code)
  }

  /** The window lost focus: release held keys, cancel any drag and stop edge-scrolling. */
  blur(): void {
    this.held.clear()
    this.drag.cancel()
    this.click.cancel()
    this.focused = false
  }

  focus(): void {
    this.focused = true
  }

  /** Cursor position in window coordinates, and the PointerEvent.buttons mask. */
  pointerMove(x: number, y: number, buttons: number): void {
    this.pointer = { x, y }
    this.click.move(buttons, x, y)
    const delta = this.drag.move(x, y, buttons)
    if (delta) this.pan(-delta.x, -delta.y)
  }

  pointerLeave(): void {
    this.pointer = null
  }

  pointerDown(button: number, x: number, y: number): void {
    if (this.isBlocked) return
    this.drag.down(button, x, y)
    this.click.down(button, x, y)
  }

  /** A release at (x, y), in window coordinates; `shift` says whether Shift was held. */
  pointerUp(button: number, x: number, y: number, shift = false): void {
    this.drag.up(button)
    if (this.click.up(button, x, y)) {
      if (button === 0) for (const listener of this.clickListeners) listener(x, y)
      else for (const listener of this.rightClickListeners) listener(x, y, shift)
    }
  }

  /** The pointer was cancelled or lost capture: end any drag or pending click. */
  pointerCancel(): void {
    this.drag.cancel()
    this.click.cancel()
  }

  /** A wheel event at (viewX, viewY), in map-view coordinates. */
  wheel(deltaY: number, deltaMode: number, viewX: number, viewY: number): void {
    if (this.isBlocked) return
    this.slide = null
    this.cam = zoomAt(this.cam, wheelZoomFactor(deltaY, deltaMode), viewX, viewY)
  }

  windowResize(width: number, height: number): void {
    this.windowSize = { width, height }
  }

  viewResize(width: number, height: number): void {
    this.slide = null
    this.cam = resizeView(this.cam, width, height)
  }

  /**
   * Panels now cover `left` and `right` screen pixels of the view. The limits change at once; if the camera
   * must move (a closing panel uncovered the map's edge, or `reveal`, a world point, would be under the left
   * panel), it slides there over SLIDE_SECONDS. A revealed point lands REVEAL_MARGIN right of the panel.
   */
  setCover(left: number, right: number, reveal: Point | null): void {
    // Mid-slide, start from where the slide was heading, so a reveal still under way isn't lost.
    const base = this.slide
      ? { ...this.cam, centerX: this.slide.to.x, centerY: this.slide.to.y }
      : this.cam
    let target = setCover(base, left, right)
    if (reveal) {
      const x = worldToScreen(target, reveal.x, reveal.y).x
      if (x < left) target = panByScreen(target, x - (left + REVEAL_MARGIN), 0)
    }
    const from = { x: this.cam.centerX, y: this.cam.centerY }
    this.cam = { ...target, centerX: from.x, centerY: from.y }
    const to = { x: target.centerX, y: target.centerY }
    this.slide = to.x === from.x && to.y === from.y ? null : { to, seconds: 0 }
  }

  /**
   * Slides the camera over SLIDE_SECONDS so `point` (a world point) lands in the middle of the part of the
   * view no panel covers, as near as the limits allow.
   */
  focusOn(point: Point): void {
    const c = this.cam
    const middle = (c.coverLeft + c.viewWidth - c.coverRight) / 2
    const target = clampCamera({
      ...c,
      centerX: point.x + (c.viewWidth / 2 - middle) / c.zoom,
      centerY: point.y,
    })
    const to = { x: target.centerX, y: target.centerY }
    this.slide = to.x === c.centerX && to.y === c.centerY ? null : { to, seconds: 0 }
  }

  /** Advances held-key movement, held zoom and edge-scrolling by `dtSeconds`. */
  update(dtSeconds: number): Camera {
    const dt = Math.min(dtSeconds, MAX_FRAME_SECONDS)
    const direction = this.panDirection()
    const length = Math.hypot(direction.x, direction.y)
    if (length > 0) {
      const distance = (PAN_SPEED * dt) / length
      this.pan(direction.x * distance, direction.y * distance)
    }

    let zoomExponent = 0
    for (const entry of this.held.values()) {
      const sign = zoomSigns[entry.action]
      if (sign === undefined) continue
      const before = Math.max(0, entry.seconds - ZOOM_HOLD_DELAY)
      entry.seconds += dt
      zoomExponent += sign * (Math.max(0, entry.seconds - ZOOM_HOLD_DELAY) - before)
    }
    if (zoomExponent !== 0) this.zoomAtCenter(ZOOM_HOLD_RATE ** zoomExponent)

    if (this.slide && !this.isBlocked) this.advanceSlide(dt) // the menu holds a slide until it closes
    return this.cam
  }

  /**
   * Moves the view by (dx, dy) screen pixels. During a slide, its target moves with the view (kept within
   * the limits), so the map never jumps mid-slide. The view itself may be outside the limits mid-slide (a
   * closing panel just uncovered the map's edge): a pan can move it back inside, but never further out.
   */
  private pan(dx: number, dy: number): void {
    const within = panByScreen(this.cam, dx, dy)
    const slide = this.slide
    if (!slide) {
      this.cam = within
      return
    }
    const x = this.cam.centerX + dx / this.cam.zoom
    const centerX =
      x > within.centerX
        ? Math.max(within.centerX, Math.min(x, this.cam.centerX))
        : Math.min(within.centerX, Math.max(x, this.cam.centerX))
    this.cam = { ...this.cam, centerX, centerY: within.centerY }
    const to = panByScreen({ ...this.cam, centerX: slide.to.x, centerY: slide.to.y }, dx, dy)
    slide.to = { x: to.centerX, y: to.centerY }
  }

  /**
   * Moves the slide on by `dt` seconds, easing out (cubic) over SLIDE_SECONDS: each frame closes the share
   * of the remaining gap that the curve does, so a pan mid-slide needs no restart. It ends on its target.
   */
  private advanceSlide(dt: number): void {
    const slide = this.slide!
    const before = 1 - slide.seconds / SLIDE_SECONDS
    slide.seconds += dt
    const t = Math.min(1, slide.seconds / SLIDE_SECONDS)
    const keep = ((1 - t) / before) ** 3
    this.cam = {
      ...this.cam,
      centerX: slide.to.x + (this.cam.centerX - slide.to.x) * keep,
      centerY: slide.to.y + (this.cam.centerY - slide.to.y) * keep,
    }
    if (t === 1) this.slide = null
  }

  /** Held pan keys plus edge-scrolling, clamped to -1..1 per axis (not yet normalized). */
  private panDirection(): Point {
    let x = 0
    let y = 0
    for (const { action } of this.held.values()) {
      const v = panVectors[action]
      if (v) {
        x += v.x
        y += v.y
      }
    }
    if (this.focused && !this.isBlocked && this.cursorInWindow() && !this.drag.dragging) {
      const edge = edgeScrollDirection(
        this.pointer!.x,
        this.pointer!.y,
        this.windowSize!.width,
        this.windowSize!.height,
      )
      x += edge.x
      y += edge.y
    }
    const clamp = (n: number) => Math.max(-1, Math.min(1, n))
    return { x: clamp(x), y: clamp(y) }
  }

  /**
   * Edge-scrolling needs a cursor inside the window. A captured drag keeps reporting positions past
   * the window edge, and those must not count as "at the edge".
   */
  private cursorInWindow(): boolean {
    if (!this.pointer || !this.windowSize) return false
    const { x, y } = this.pointer
    return x >= 0 && y >= 0 && x < this.windowSize.width && y < this.windowSize.height
  }

  private zoomAtCenter(factor: number): void {
    this.slide = null
    this.cam = zoomAt(this.cam, factor, this.cam.viewWidth / 2, this.cam.viewHeight / 2)
  }
}
