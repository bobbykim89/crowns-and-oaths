# Phase 1b: Camera, Input and Key Bindings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The camera, the input controller and the bindings table, all as plain unit-tested TypeScript, plus a
debug PixiJS map that can be panned and zoomed with every input the spec lists.

**Architecture:** `src/input/camera.ts` is pure camera maths (immutable `Camera` values). `src/data/key-bindings.ts`
is the one bindings table. `src/input/keys.ts` turns a keystroke into at most one action, and
`src/input/pointer.ts` holds the edge-scroll, wheel and drag rules. `src/input/controller.ts` combines them into
an `InputController` that owns the camera and advances it each frame from elapsed time. It takes plain
event-shaped data, so all of it is tested without a window. A thin DOM adapter (`src/input/attach-dom.ts`) feeds it
real events, and `src/render/map-renderer.ts` draws a debug grid with PixiJS and applies the camera as one
transform. A temporary debug overlay shows the camera and the last action; PR 1d replaces it with the real
layout.

**Tech Stack:** As 1a, plus PixiJS 8.23.0.

**Spec:** `docs/superpowers/specs/2026-12-01-phase-1-app-frame-design.md` (sections Camera, Input and key
bindings, Rendering, Testing; this plan covers PR **1b** only). Builds on the merged 1a code.

## Global Constraints

- Branch `phase-1/1b-camera-input`, created from `master` (1a merged).
- New dependency: `pixi.js` **8.23.0**, added as an exact devDependency (`pnpm add --save-dev --save-exact`). No
  other new packages.
- `src/input/` imports nothing from PixiJS, React, Electron, `src/render`, `src/ui` or `src/app` (Task 1 enforces
  this). Only `src/input/attach-dom.ts` touches DOM APIs.
- **Tuning values live in one file**, `src/input/tuning.ts`, named exactly:
  `MAX_ZOOM = 4`, `ZOOM_STEP = 1.15`, `PAN_SPEED = 900` (screen px/s), `EDGE_MARGIN = 12` (px),
  `ZOOM_HOLD_DELAY = 0.25` (s), `ZOOM_HOLD_RATE = 2` (zoom multiplier per second), `DRAG_THRESHOLD = 4` (px),
  `WHEEL_PIXELS_PER_NOTCH = 100`, `MAX_FRAME_SECONDS = 0.1`.
- Placeholder map size for 1b: **4096 x 2048** world units. The debug home point is **(1024, 512)**; 1c
  replaces it with the capital province.
- Time is passed in as `dtSeconds`; nothing in `src/input/` reads a clock.
- Code style is 1a's: Prettier (`semi: false`, `singleQuote: true`, `printWidth: 100`), relative imports, tests
  colocated as `*.test.ts`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **React StrictMode mounts the map twice in `pnpm dev`.** If the effect's cleanup doesn't detach listeners and
   destroy the Pixi app, there are two canvases and panning runs at double speed in dev only. Expected: one
   canvas, normal speed. Task 6's e2e test asserts exactly one canvas, and Step 6 checks the same in `pnpm dev`.
2. **The cursor leaves the window while edge-scrolling** (fast exit, or Alt+Tab) and the map keeps scrolling.
   Expected: it stops. Task 5 tests `pointerLeave()` and `blur()`; Task 6 wires `mouseleave` on the document
   element and `blur` on the window, and Step 6 checks it by hand.
3. **PixiJS is blocked by the CSP, or WebGL is missing under xvfb in CI**, leaving a blank map. Expected: the
   map draws. Task 6's e2e test fails on any console error or page error during launch.
4. **Browser defaults leak through**: Space or arrows scroll the page, right-click opens a context menu,
   middle-click starts autoscroll, Ctrl+wheel zooms the whole page. Expected: none of these happen. Task 5
   tests that `keyDown` returns `true` for every bound key (the adapter's cue to `preventDefault`); Task 6's
   adapter prevents the rest, and Step 6 checks them by hand.
5. **A held key gets stuck** because its keyup arrives with a different `key` (Shift released first) or
   while another window has focus. Expected: release by physical key, and release everything on blur.
   Task 5 tests a keyup whose `key` differs from the keydown.

---

### Task 1: Lint boundary for `src/input/`

**Files:**
- Modify: `eslint.config.js`
- Test: `tests/lint/input-boundary.test.ts`; Modify: `tests/lint/sim-boundary.test.ts`

**Interfaces:**
- Produces: lint rules PRs 1c-1d rely on: `src/input/**` may not import PixiJS, React, Electron, `render`, `ui`
  or `app`.

- [ ] **Step 1: Write the failing tests**

`tests/lint/input-boundary.test.ts` reuses the `errorsFor` helper shape from `sim-boundary.test.ts` (copy it; two
small test files don't justify a shared helper yet). Fixture path `src/input/fixture.ts`.

```ts
const forbidden = [
  "import { x } from '../render/map'",
  "import { x } from '../ui/App'",
  "import { x } from '../app/main/index'",
  "import { app as x } from 'electron'",
  "import * as x from 'pixi.js'",
  "import { x } from '@pixi/sound'",
  "import x from 'react'",
]
test.each(forbidden)('src/input rejects: %s', async (line) => {
  expect(await errorsFor(`${line}\nexport const y = x`, 'src/input/fixture.ts')).toContain(
    'no-restricted-imports',
  )
})
test('src/input may import src/data and its own modules', async () => {
  expect(
    await errorsFor(
      "import { a } from './camera'\nimport { b } from '../data/key-bindings'\nexport const y = [a, b]",
      'src/input/fixture.ts',
    ),
  ).toEqual([])
})
test('src/input may use DOM globals (the DOM adapter lives here)', async () => {
  expect(await errorsFor('export const y = window', 'src/input/fixture.ts')).toEqual([])
})
```

In `sim-boundary.test.ts`, add `"import { x } from '@pixi/sound'"` to `forbiddenImports` (deferred minor from
1a's review).

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm exec vitest run tests/lint`
Expected: FAIL, the 7 `src/input rejects` cases and the sim `@pixi/sound` case.

- [ ] **Step 3: Add the `src/input/**` override and `@pixi/*` to the sim group**

`no-restricted-imports` with one `patterns` group: `**/render`, `**/render/**`, `**/ui`, `**/ui/**`, `**/app`,
`**/app/**`, `electron`, `electron/*`, `pixi.js`, `@pixi/*`, `react`, `react/*`, `react-dom`, `react-dom/*`.
Message: "src/input must stay plain TypeScript: no rendering, UI or Electron (see the Phase 1 spec)". Add
`@pixi/*` to the sim group too.

- [ ] **Step 4: Run to verify they pass**

Run: `pnpm exec vitest run tests/lint && pnpm lint`
Expected: PASS; lint clean.

- [ ] **Step 5: Commit** `chore: add the src/input import boundary`

### Task 2: Camera maths

**Files:**
- Create: `src/input/tuning.ts` (all constants from Global Constraints), `src/input/camera.ts`
- Test: `src/input/camera.test.ts`

**Interfaces:**
- Produces, in `src/input/camera.ts`:
  - `interface Camera { readonly centerX: number; readonly centerY: number; readonly zoom: number; readonly viewWidth: number; readonly viewHeight: number; readonly mapWidth: number; readonly mapHeight: number }`
    (center in world units, zoom in screen px per world unit)
  - `interface Size { width: number; height: number }`, `interface Point { x: number; y: number }`
  - `createCamera(map: Size, view: Size): Camera`: zoomed out to fit, centered
  - `minZoom(c: Camera): number`: `min(viewWidth / mapWidth, viewHeight / mapHeight)`
  - `clampCamera(c: Camera): Camera`
  - `screenToWorld(c: Camera, sx: number, sy: number): Point`, `worldToScreen(c: Camera, wx: number, wy: number): Point`
  - `zoomAt(c: Camera, factor: number, sx: number, sy: number): Camera`
  - `panByScreen(c: Camera, dx: number, dy: number): Camera`: moves the **view** by screen pixels (positive dx
    shows more of the map's right side)
  - `centerOn(c: Camera, wx: number, wy: number): Camera`
  - `resizeView(c: Camera, width: number, height: number): Camera`

- [ ] **Step 1: Write the failing tests**

```ts
const map = { width: 4096, height: 2048 }
const view = { width: 1600, height: 900 }
const at = (zoom: number, x = 2048, y = 1024) =>
  clampCamera({ ...createCamera(map, view), zoom, centerX: x, centerY: y })

test('starts zoomed out to fit the whole map, centered', () => {
  const c = createCamera(map, view)
  expect(c.zoom).toBeCloseTo(1600 / 4096)
  expect([c.centerX, c.centerY]).toEqual([2048, 1024])
})
test('zoom stays between fit-the-map and MAX_ZOOM', () => {
  expect(zoomAt(at(1), 1000, 800, 450).zoom).toBe(MAX_ZOOM)
  expect(zoomAt(at(1), 0.001, 800, 450).zoom).toBeCloseTo(1600 / 4096)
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
test('an axis where the map is smaller than the view stays centered', () => {
  const c = createCamera(map, view) // 2048 * 0.39 = 800 px tall in a 900 px view
  expect(panByScreen(c, 0, 500).centerY).toBe(1024)
})
test('resizeView keeps center and zoom, then re-applies the limits', () => {
  expect(resizeView(at(1, 2000, 1000), 1280, 720)).toMatchObject({ zoom: 1, centerX: 2000, centerY: 1000 })
  const big = resizeView(at(1, 2000, 1000), 8000, 4000)
  expect(big.zoom).toBeCloseTo(8000 / 4096)
  expect(big.centerX).toBe(2048)
})
test('centerOn keeps the zoom and respects the limits', () => {
  expect(centerOn(at(2), 1024, 512)).toMatchObject({ zoom: 2, centerX: 1024, centerY: 512 })
  expect(centerOn(at(1), 0, 0)).toMatchObject({ centerX: 800, centerY: 450 })
})
```

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm exec vitest run src/input/camera.test.ts`
Expected: FAIL, `./camera` and `./tuning` don't exist.

- [ ] **Step 3: Implement `src/input/tuning.ts` and `src/input/camera.ts`**

`clampCamera` clamps zoom to `[minZoom, MAX_ZOOM]`, then per axis: if `mapSize * zoom <= viewSize` the center is
`mapSize / 2`, else it's clamped to `[viewSize / (2 * zoom), mapSize - viewSize / (2 * zoom)]`. `zoomAt` clamps
the target zoom first, then picks the center that keeps `screenToWorld(sx, sy)` fixed, then clamps.

- [ ] **Step 4: Run to verify they pass**

Run: `pnpm exec vitest run src/input/camera.test.ts`
Expected: PASS, 9 tests.

- [ ] **Step 5: Commit** `feat: add camera maths`

### Task 3: The bindings table and key resolution

**Files:**
- Create: `src/data/key-bindings.ts`, `src/input/keys.ts`
- Test: `src/input/keys.test.ts`

**Interfaces:**
- Produces, in `src/data/key-bindings.ts`:
  - `type ActionId` = `'pan.up' | 'pan.down' | 'pan.left' | 'pan.right' | 'zoom.in' | 'zoom.out' | 'speed.pause' | 'speed.set1' | 'speed.set2' | 'speed.set3' | 'speed.set4' | 'speed.set5' | 'speed.up' | 'speed.down' | 'panel.economy' | 'panel.government' | 'panel.diplomacy' | 'panel.trade' | 'panel.military' | 'panel.navy' | 'panel.research' | 'panel.decisions' | 'panel.wiki' | 'mapMode.political' | 'mapMode.terrain' | 'mapMode.tradeRoutes' | 'mapMode.navalDominance' | 'mapMode.relationship' | 'mapMode.stability' | 'menu.escape' | 'game.quickSave' | 'camera.home' | 'window.fullscreen'`
  - `type KeyChord = { code: string; ctrl?: boolean } | { key: string; ctrl?: boolean }` (`key` values are
    lower-case single characters)
  - `type KeyBindings = Readonly<Record<ActionId, readonly KeyChord[]>>`
  - `defaultKeyBindings: KeyBindings`
  - `holdActions: ReadonlySet<ActionId>`: the four `pan.*` and two `zoom.*` actions
- Produces, in `src/input/keys.ts`:
  - `interface KeyInput { code: string; key: string; ctrl: boolean; alt: boolean; repeat: boolean; inTextField: boolean }`
    (`ctrl` is Ctrl **or** Meta, so Cmd+S works on Mac; Shift is ignored)
  - `resolveAction(bindings: KeyBindings, e: KeyInput): ActionId | null`
  - `findDuplicateKeys(bindings: KeyBindings): string[]`
  - `isTextEntryTarget(target: { tagName?: string; type?: string; isContentEditable?: boolean } | null): boolean`

The default table, from the spec's bindings table:

| Action | Chords |
|---|---|
| `pan.up` / `pan.down` / `pan.left` / `pan.right` | code `ArrowUp`, `KeyW` / `ArrowDown`, `KeyS` / `ArrowLeft`, `KeyA` / `ArrowRight`, `KeyD` |
| `zoom.in` / `zoom.out` | key `+`, key `=`, code `NumpadAdd`, code `PageUp` / key `-`, code `NumpadSubtract`, code `PageDown` |
| `speed.pause` | code `Space` |
| `speed.set1` to `speed.set5` | code `Digit1` to `Digit5` |
| `speed.up` / `speed.down` | key `>`, key `.` / key `<`, key `,` |
| `panel.*` | key `e` economy, `g` government, `f` diplomacy, `t` trade, `m` military, `n` navy, `r` research, `c` decisions, `h` wiki |
| `mapMode.*` | code `F1` political, `F2` terrain, `F3` tradeRoutes, `F4` navalDominance, `F5` relationship, `F6` stability |
| `menu.escape`, `camera.home`, `window.fullscreen` | code `Escape`, code `Home`, code `F11` |
| `game.quickSave` | key `s` with `ctrl: true` |

- [ ] **Step 1: Write the failing tests**

```ts
const k = (p: Partial<KeyInput>): KeyInput =>
  ({ code: '', key: '', ctrl: false, alt: false, repeat: false, inTextField: false, ...p })
const resolve = (p: Partial<KeyInput>) => resolveAction(defaultKeyBindings, k(p))

test.each([
  ['KeyW', 'w', 'pan.up'], ['KeyA', 'a', 'pan.left'], ['KeyS', 's', 'pan.down'], ['KeyD', 'd', 'pan.right'],
  ['ArrowUp', 'ArrowUp', 'pan.up'], ['ArrowRight', 'ArrowRight', 'pan.right'],
  ['PageUp', 'PageUp', 'zoom.in'], ['PageDown', 'PageDown', 'zoom.out'],
  ['Space', ' ', 'speed.pause'], ['Escape', 'Escape', 'menu.escape'], ['Home', 'Home', 'camera.home'],
  ['F1', 'F1', 'mapMode.political'], ['F6', 'F6', 'mapMode.stability'], ['F11', 'F11', 'window.fullscreen'],
])('code %s resolves to %s', (code, key, action) => expect(resolve({ code, key })).toBe(action))

test.each([
  ['e', 'panel.economy'], ['g', 'panel.government'], ['f', 'panel.diplomacy'], ['t', 'panel.trade'],
  ['m', 'panel.military'], ['n', 'panel.navy'], ['r', 'panel.research'], ['c', 'panel.decisions'],
  ['h', 'panel.wiki'], ['E', 'panel.economy'],
])('letter %s resolves to %s', (key, action) =>
  expect(resolve({ code: `Key${key.toUpperCase()}`, key })).toBe(action))

test.each([
  ['Equal', '=', 'zoom.in'], ['Equal', '+', 'zoom.in'], ['NumpadAdd', '+', 'zoom.in'],
  ['Minus', '-', 'zoom.out'], ['NumpadSubtract', '-', 'zoom.out'],
  ['Period', '.', 'speed.up'], ['Period', '>', 'speed.up'], ['Comma', ',', 'speed.down'], ['Comma', '<', 'speed.down'],
])('alternate key %s / %s resolves to %s', (code, key, action) => expect(resolve({ code, key })).toBe(action))

test('digits match the physical key, so AZERTY needs no Shift', () => {
  expect(resolve({ code: 'Digit1', key: '&' })).toBe('speed.set1')
  expect(resolve({ code: 'Digit5', key: '(' })).toBe('speed.set5')
})
test('a physical-position match wins over a letter match (Dvorak: the D position types "e")', () => {
  expect(resolve({ code: 'KeyD', key: 'e' })).toBe('pan.right')
})
test('Ctrl+S and Cmd+S quick-save; plain S pans; other modifiers block plain bindings', () => {
  expect(resolve({ code: 'KeyS', key: 's', ctrl: true })).toBe('game.quickSave')
  expect(resolve({ code: 'KeyS', key: 's' })).toBe('pan.down')
  expect(resolve({ code: 'KeyE', key: 'e', ctrl: true })).toBeNull()
  expect(resolve({ code: 'KeyE', key: 'e', alt: true })).toBeNull()
})
test('unbound keys resolve to null', () => expect(resolve({ code: 'KeyQ', key: 'q' })).toBeNull())
test('no key is bound to two actions in the default (QWERTY) table', () => {
  expect(findDuplicateKeys(defaultKeyBindings)).toEqual([])
})
test('findDuplicateKeys catches a clash between a physical and a letter binding', () => {
  expect(findDuplicateKeys({ ...defaultKeyBindings, 'panel.diplomacy': [{ key: 'd' }] })).toEqual(['d'])
})
test.each([
  [{ tagName: 'INPUT', type: 'text' }, true], [{ tagName: 'INPUT', type: 'search' }, true],
  [{ tagName: 'INPUT' }, true], [{ tagName: 'TEXTAREA' }, true], [{ tagName: 'DIV', isContentEditable: true }, true],
  [{ tagName: 'INPUT', type: 'checkbox' }, false], [{ tagName: 'BUTTON' }, false], [{ tagName: 'DIV' }, false], [null, false],
])('isTextEntryTarget(%j) is %s', (target, expected) => expect(isTextEntryTarget(target)).toBe(expected))
```

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm exec vitest run src/input/keys.test.ts`
Expected: FAIL, the modules don't exist.

- [ ] **Step 3: Implement the table and `src/input/keys.ts`**

`resolveAction`: return `null` if `alt`. First pass over every chord with a `code`: match `e.code` and
`chord.ctrl ?? false` equal to `e.ctrl`. Only if nothing matched, second pass over chords with a `key`: match
`e.key.toLowerCase()`. `resolveAction` ignores `repeat` and `inTextField`; the controller handles those.
`findDuplicateKeys` maps each chord to its QWERTY character (`KeyX` → `x`, `DigitN` → `N`, other codes as-is, keys
as-is, prefixed `ctrl+` when `ctrl`) and returns those used by more than one action, sorted. `isTextEntryTarget`:
true for `TEXTAREA`, content-editable elements, and `INPUT` unless its type is one of `button`, `checkbox`,
`color`, `file`, `image`, `radio`, `range`, `reset`, `submit`.

- [ ] **Step 4: Run to verify they pass**

Run: `pnpm exec vitest run src/input/keys.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit** `feat: add the key bindings table and key resolution`

### Task 4: Pointer rules: edge-scroll, wheel, drag

**Files:**
- Create: `src/input/pointer.ts`
- Test: `src/input/pointer.test.ts`

**Interfaces:**
- Produces, in `src/input/pointer.ts`:
  - `edgeScrollDirection(x: number, y: number, width: number, height: number): Point`: each axis -1, 0 or 1
  - `wheelZoomFactor(deltaY: number, deltaMode: number): number`: `ZOOM_STEP ** -notches`, where notches is
    `deltaY / WHEEL_PIXELS_PER_NOTCH` for mode 0 (pixels), `deltaY / 3` for mode 1 (lines), `deltaY` for mode 2
    (pages)
  - `class DragTracker { down(button: number, x: number, y: number): void; move(x: number, y: number): Point | null; up(button: number): void; readonly dragging: boolean; cancel(): void }`.
    `move` returns the screen delta to apply, or `null` when not dragging.

- [ ] **Step 1: Write the failing tests**

```ts
test.each([
  [5, 450, -1, 0], [11, 450, -1, 0], [12, 450, 0, 0], [1587, 450, 0, 0], [1588, 450, 1, 0],
  [800, 0, 0, -1], [800, 899, 0, 1], [0, 0, -1, -1], [1599, 899, 1, 1], [800, 450, 0, 0],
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
  expect(d.move(100, 100)).toBeNull()
})
test.each([1, 2])('button %i drags after 4 px, without losing the first 4 px', (button) => {
  const d = new DragTracker()
  d.down(button, 10, 10)
  expect(d.move(12, 11)).toBeNull()
  expect(d.move(14, 10)).toEqual({ x: 4, y: 0 })
  expect(d.move(20, 13)).toEqual({ x: 6, y: 3 })
  d.up(button)
  expect(d.dragging).toBe(false)
  expect(d.move(30, 30)).toBeNull()
})
test('a right click that moves less than 4 px is not a drag', () => {
  const d = new DragTracker()
  d.down(2, 10, 10)
  d.move(13, 10)
  d.up(2)
  expect(d.dragging).toBe(false)
})
```

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm exec vitest run src/input/pointer.test.ts`
Expected: FAIL, `./pointer` doesn't exist.

- [ ] **Step 3: Implement `src/input/pointer.ts`**

The drag starts when the distance from the press point reaches `DRAG_THRESHOLD` (`>=`). `up(button)` ends the
drag only for the button that started it.

- [ ] **Step 4: Run to verify they pass**

Run: `pnpm exec vitest run src/input/pointer.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit** `feat: add edge-scroll, wheel and drag rules`

### Task 5: The input controller

**Files:**
- Create: `src/input/controller.ts`
- Test: `src/input/controller.test.ts`

**Interfaces:**
- Consumes: Task 2's camera functions, Task 3's `resolveAction`, `KeyInput`, `KeyBindings`, `holdActions`,
  Task 4's pointer rules.
- Produces, in `src/input/controller.ts`:

```ts
export interface InputControllerOptions { bindings: KeyBindings; camera: Camera; home: Point }
export class InputController {
  constructor(options: InputControllerOptions)
  get camera(): Camera
  onAction(listener: (action: ActionId) => void): () => void  // returns unsubscribe
  keyDown(e: KeyInput): boolean   // true when a binding matched: the adapter calls preventDefault
  keyUp(e: KeyInput): void
  blur(): void                    // releases held keys, cancels a drag, stops edge-scroll
  focus(): void
  pointerMove(x: number, y: number): void   // window coordinates
  pointerLeave(): void
  pointerDown(button: number, x: number, y: number): void
  pointerUp(button: number): void
  wheel(deltaY: number, deltaMode: number, viewX: number, viewY: number): void  // map-view coordinates
  windowResize(width: number, height: number): void
  viewResize(width: number, height: number): void
  update(dtSeconds: number): Camera
}
```

Behavior:
- `keyDown` ignores everything when `inTextField`, returning `false`. A hold action is remembered **by `code`**
  (so its keyup releases it whatever `key` says). A `repeat` keydown starts nothing new but still returns
  `true`. A non-repeat press action is sent to every listener. `zoom.in` and `zoom.out` zoom one `ZOOM_STEP` toward
  the view center on the first keydown. `camera.home` calls `centerOn(home)` and is also sent to listeners.
- `update(dt)` caps `dt` at `MAX_FRAME_SECONDS`. The pan direction is the held pan keys plus the edge-scroll
  direction (only while focused, with a known cursor, and not dragging), clamped to [-1, 1] per axis, then
  normalized. The camera moves `PAN_SPEED * dt` screen pixels along it. Each held zoom key accumulates held time,
  and only the time past `ZOOM_HOLD_DELAY` zooms, at `ZOOM_HOLD_RATE ** seconds` toward the view center. Zoom in
  and zoom out held together cancel out.
- A drag pans the camera by `(-dx, -dy)` straight away in `pointerMove`, so the map follows the cursor 1:1.
- The cursor starts unknown (no edge-scroll until the first `pointerMove`), and focus starts `true`.

- [ ] **Step 1: Write the failing tests**

Helpers: `map` and `view` as in Task 2; `make(zoom = 1)` builds a controller with `defaultKeyBindings`,
`clampCamera({ ...createCamera(map, view), zoom })` and `home: { x: 1024, y: 512 }`, and calls
`windowResize(1600, 900)`; `k()` as in Task 3; `shift(c, before)` returns how far world point (2048, 1024)
moved on screen: `worldToScreen(c.camera, 2048, 1024)` minus `worldToScreen(before, 2048, 1024)`.

```ts
test.each([[1, 60], [2, 60], [1, 30], [3, 144]])(
  'holding D pans 900 screen px per second (zoom %d, %d fps)', (zoom, fps) => {
    const c = make(zoom); const before = c.camera
    c.keyDown(k({ code: 'KeyD', key: 'd' }))
    for (let i = 0; i < fps; i++) c.update(1 / fps)
    expect(shift(c, before).x).toBeCloseTo(-900, 3)
  })
test('two pan keys pan diagonally at the same speed', () => {
  const c = make(); const before = c.camera
  c.keyDown(k({ code: 'KeyW', key: 'w' })); c.keyDown(k({ code: 'KeyD', key: 'd' }))
  c.update(0.1)
  const s = shift(c, before)
  expect(Math.hypot(s.x, s.y)).toBeCloseTo(90)
  expect(s.x).toBeCloseTo(-s.y)
})
test('keyup releases by physical key even if the key value changed', () => {
  const c = make()
  c.keyDown(k({ code: 'KeyD', key: 'D' })); c.keyUp(k({ code: 'KeyD', key: 'd' }))
  const before = c.camera; c.update(0.1)
  expect(c.camera).toEqual(before)
})
test('losing focus releases held keys', () => {
  const c = make()
  c.keyDown(k({ code: 'KeyD', key: 'd' })); c.blur()
  const before = c.camera; c.update(0.1)
  expect(c.camera).toEqual(before)
})
test('a long frame is capped so a stall does not jump the map', () => {
  const c = make(); const before = c.camera
  c.keyDown(k({ code: 'KeyD', key: 'd' })); c.update(5)
  expect(shift(c, before).x).toBeCloseTo(-90)
})
test('a zoom key tap zooms one step toward the screen center', () => {
  const c = make()
  c.keyDown(k({ code: 'Equal', key: '=' })); c.update(0.1); c.keyUp(k({ code: 'Equal', key: '=' }))
  expect(c.camera.zoom).toBeCloseTo(1.15)
  expect([c.camera.centerX, c.camera.centerY]).toEqual([expect.closeTo(2048), expect.closeTo(1024)])
})
test('holding a zoom key past 250 ms keeps zooming at 2x per second', () => {
  const c = make()
  c.keyDown(k({ code: 'PageUp', key: 'PageUp' }))
  c.update(0.05); c.update(0.05); c.update(0.05); c.update(0.05); c.update(0.05)  // 250 ms: still one step
  expect(c.camera.zoom).toBeCloseTo(1.15)
  for (let i = 0; i < 10; i++) c.update(0.05)                                        // 500 ms more
  expect(c.camera.zoom).toBeCloseTo(1.15 * Math.SQRT2)
})
test('press actions reach listeners once; repeats and unbound keys do not', () => {
  const c = make(); const seen: string[] = []
  c.onAction((a) => seen.push(a))
  expect(c.keyDown(k({ code: 'KeyE', key: 'e' }))).toBe(true)
  expect(c.keyDown(k({ code: 'KeyE', key: 'e', repeat: true }))).toBe(true)
  expect(c.keyDown(k({ code: 'KeyQ', key: 'q' }))).toBe(false)
  expect(seen).toEqual(['panel.economy'])
})
const physicalChords = Object.values(defaultKeyBindings)
  .flat()
  .filter((ch): ch is Extract<KeyChord, { code: string }> => 'code' in ch)
test.each(physicalChords)(
  'every bound physical key is reported as handled: %j', (chord) => {
    expect(make().keyDown(k({ code: chord.code, ctrl: chord.ctrl ?? false }))).toBe(true)
  })
test('nothing fires and nothing moves while a text field has focus', () => {
  const c = make(); const seen: string[] = []; c.onAction((a) => seen.push(a))
  expect(c.keyDown(k({ code: 'KeyE', key: 'e', inTextField: true }))).toBe(false)
  c.keyDown(k({ code: 'KeyD', key: 'd', inTextField: true }))
  const before = c.camera; c.update(0.1)
  expect(seen).toEqual([]); expect(c.camera).toEqual(before)
})
test('Home centers on the home point and keeps the zoom', () => {
  const c = make(2)
  c.keyDown(k({ code: 'Home', key: 'Home' }))
  expect(c.camera).toMatchObject({ zoom: 2, centerX: 1024, centerY: 512 })
})
test('the cursor at a window edge scrolls; leaving the window or losing focus stops it', () => {
  const c = make(); let before = c.camera
  c.pointerMove(1595, 450); c.update(0.1)
  expect(shift(c, before).x).toBeCloseTo(-90)
  c.pointerLeave(); before = c.camera; c.update(0.1)
  expect(c.camera).toEqual(before)
  c.pointerMove(1595, 450); c.blur(); before = c.camera; c.update(0.1)
  expect(c.camera).toEqual(before)
  c.focus(); c.update(0.1)
  expect(shift(c, before).x).toBeCloseTo(-90)
})
test('keyboard pan and edge-scroll in the same direction do not add up', () => {
  const c = make(); const before = c.camera
  c.keyDown(k({ code: 'KeyD', key: 'd' })); c.pointerMove(1595, 450); c.update(0.1)
  expect(shift(c, before).x).toBeCloseTo(-90)
})
test('dragging moves the map 1:1 with the cursor, and edge-scroll is off meanwhile', () => {
  const c = make()
  const grabbed = screenToWorld(c.camera, 800, 450)
  c.pointerDown(2, 800, 450); c.pointerMove(700, 400)
  const now = worldToScreen(c.camera, grabbed.x, grabbed.y)
  expect([now.x, now.y]).toEqual([expect.closeTo(700), expect.closeTo(400)])
  c.pointerMove(1595, 400); const before = c.camera; c.update(0.1)
  expect(c.camera).toEqual(before)
})
test('the wheel zooms toward the cursor', () => {
  const c = make()
  const under = screenToWorld(c.camera, 400, 300)
  c.wheel(-100, 0, 400, 300)
  expect(c.camera.zoom).toBeCloseTo(1.15)
  const after = screenToWorld(c.camera, 400, 300)
  expect(after.x).toBeCloseTo(under.x); expect(after.y).toBeCloseTo(under.y)
})
test('viewResize keeps center and zoom, then re-applies the limits', () => {
  const c = make(); c.viewResize(1280, 720)
  expect(c.camera).toMatchObject({ zoom: 1, centerX: 2048, centerY: 1024, viewWidth: 1280 })
})
```

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm exec vitest run src/input/controller.test.ts`
Expected: FAIL, `./controller` doesn't exist.

- [ ] **Step 3: Implement `InputController`**

- [ ] **Step 4: Run to verify they pass, then the whole suite**

Run: `pnpm exec vitest run src/input/controller.test.ts && pnpm test && pnpm typecheck && pnpm lint`
Expected: all PASS.

- [ ] **Step 5: Commit** `feat: add the input controller`

### Task 6: Debug map: PixiJS renderer, DOM adapter, overlay

**Files:**
- Create: `src/render/map-renderer.ts`, `src/input/attach-dom.ts`, `src/ui/MapView.tsx`, `src/ui/DebugOverlay.tsx`
- Modify: `src/ui/App.tsx`, `src/ui/global.css`, `package.json` and `pnpm-lock.yaml` (pixi.js)
- Test: `tests/e2e/navigation.spec.ts`; Modify: `tests/e2e/launch.spec.ts`
- Docs: `docs/design/17-ui-controls.md`

**Interfaces:**
- Consumes: Task 5's `InputController`, Task 2's `createCamera` and `Camera`, Task 3's `defaultKeyBindings` and
  `isTextEntryTarget`.
- Produces:
  - `createMapRenderer(host: HTMLElement, map: Size, home: Point): Promise<MapRenderer>` in
    `src/render/map-renderer.ts`, where
    `interface MapRenderer { viewSize(): Size; setCamera(c: Camera): void; onFrame(cb: (dtSeconds: number) => void): void; destroy(): void }`
  - `attachInput(controller: InputController, mapHost: HTMLElement): () => void` in `src/input/attach-dom.ts`,
    which returns a detach function
  - `<MapView onAction={(a: ActionId) => void} onCamera={(c: Camera) => void} />` in `src/ui/MapView.tsx`
  - DOM hooks the e2e tests use: the map `<canvas>`, `data-testid="camera-readout"` with the text
    `Zoom <zoom to 2 decimals> · Center <x rounded>, <y rounded>`, and `data-testid="last-action"` with the
    action ID (or `none`)

- [ ] **Step 1: Write the e2e tests**

Add `pixi.js@8.23.0` first, so the build has it.

In `tests/e2e/launch.spec.ts`, add:

```ts
test('the app starts with one map canvas and no console errors', async () => {
  const app = await launchApp()
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.reload()
  await expect(page.locator('canvas')).toHaveCount(1)
  await page.waitForTimeout(1000)
  expect(errors).toEqual([])
  await app.close()
})
```

`tests/e2e/navigation.spec.ts`, using `launchApp()`. `readout(page)` parses `camera-readout` into
`{ zoom, x, y }` numbers:

```ts
test('a letter hotkey reaches the action system', async () => {
  // launch, firstWindow; await expect(page.getByTestId('last-action')).toHaveText('none')
  await page.keyboard.press('e')
  await expect(page.getByTestId('last-action')).toHaveText('panel.economy')
})
test('the wheel zooms the map', async () => {
  const before = await readout(page)
  await page.mouse.move(800, 450)
  await page.mouse.wheel(0, -300)
  await expect.poll(async () => (await readout(page)).zoom).toBeGreaterThan(before.zoom)
})
test('holding D pans the map right', async () => {
  await page.keyboard.press('Equal')   // zoom in first so there is room to pan
  const before = await readout(page)
  await page.keyboard.down('d'); await page.waitForTimeout(300); await page.keyboard.up('d')
  await expect.poll(async () => (await readout(page)).x).toBeGreaterThan(before.x)
})
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm build && pnpm test:e2e`
Expected: FAIL. The new tests find no canvas and no `camera-readout`; the two 1a tests still pass.

- [ ] **Step 3: Implement the renderer**

`createMapRenderer`: `new Application()` then `await app.init({ resizeTo: host, background: '#1b1d22',
antialias: true, autoDensity: true, resolution: window.devicePixelRatio })`, and append `app.canvas` to `host`.
Build one world `Container` **once**: the map rectangle filled `#2f4f6f`, grid lines every 256 world units, a
256 x 256 square filled `#c8553d` at the map center (the spec's "debug square"), and a circle of radius 24 filled
`#e0b84a` at `home`. `setCamera` sets `world.scale` to `zoom` and `world.position` to
`(viewWidth / 2 - centerX * zoom, viewHeight / 2 - centerY * zoom)`; nothing else changes per frame. `onFrame`
wraps `app.ticker.add(t => cb(t.deltaMS / 1000))`. `viewSize()` is the host's client size.

If launching logs a CSP error mentioning `unsafe-eval`, add `import 'pixi.js/unsafe-eval'` to the renderer; never
loosen the CSP.

- [ ] **Step 4: Implement the DOM adapter**

`attachInput` registers, and the returned function removes, exactly these listeners:
- `window` `keydown` and `keyup`: build `KeyInput` from the event (`ctrl: e.ctrlKey || e.metaKey`, `alt: e.altKey`,
  `inTextField: isTextEntryTarget(document.activeElement as HTMLElement | null)`). `preventDefault()` when
  `keyDown` returns `true`.
- `window` `blur` / `focus` → `controller.blur()` / `controller.focus()`. Call `controller.focus()` or `blur()`
  once at attach, from `document.hasFocus()`.
- `window` `pointermove` → `pointerMove(clientX, clientY)`. `document.documentElement` `mouseleave` →
  `pointerLeave()`.
- `window` `resize` → `windowResize(innerWidth, innerHeight)`, also called once at attach. A `ResizeObserver` on
  `mapHost` → `viewResize(clientWidth, clientHeight)`.
- `mapHost` `pointerdown` → `pointerDown(button, clientX, clientY)`, `preventDefault()` for buttons 1 and 2 (stops
  middle-click autoscroll), and `setPointerCapture`. `window` `pointerup` → `pointerUp(button)`.
- `mapHost` `contextmenu` → `preventDefault()`.
- `mapHost` `wheel` with `{ passive: false }` → `preventDefault()` (also stops Ctrl+wheel page zoom), then
  `wheel(deltaY, deltaMode, clientX - rect.left, clientY - rect.top)`.

- [ ] **Step 5: Implement `MapView`, `DebugOverlay` and `App`**

`MapView` renders a `div` that fills its parent. In one `useEffect`, it creates the renderer (map
`4096 x 2048`, home `(1024, 512)`), an `InputController` with
`createCamera(map, renderer.viewSize())`, attaches input, and on each frame calls
`renderer.setCamera(controller.update(dt))`. It forwards `onAction`, and calls `onCamera` at most every 100 ms.
The renderer is created asynchronously, so the cleanup must handle unmounting before `init` resolves: keep a
`disposed` flag, and if it's set when `init` resolves, destroy straight away. Cleanup detaches input and destroys
the renderer, so StrictMode's double mount leaves one canvas.

`App` renders `MapView` full-window with `DebugOverlay` on top (absolutely positioned, top-left,
`pointer-events: none`). The overlay shows `<h1>Crowns and Oaths</h1>` (1a's e2e test still looks for it), the
camera readout, the last action, and the line "Debug view (Phase 1b). The real layout arrives in PR 1d." Remove
the 1a placeholder paragraph. `global.css` adds `overflow: hidden` on body.

- [ ] **Step 6: Verify**

Run: `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build && pnpm test:e2e`
Expected: all pass; e2e 7 tests.

Run `pnpm dev` and check by hand (or through Playwright with `ELECTRON_RENDERER_URL` as in 1a, if no screen is
available). Record each result in the ledger:
- `document.querySelectorAll('canvas').length === 1` in dev, where StrictMode double-mounts.
- W A S D, the arrows, the wheel toward the cursor, + / - / Page Up / Page Down, Home, and dragging with the right
  and middle buttons all move the map as the spec says.
- Edge-scrolling starts within 12 px of each edge and stops when the cursor leaves the window or the window loses
  focus.
- Space and the arrows don't scroll the page, right-click shows no menu, middle-click doesn't autoscroll, and
  Ctrl+wheel doesn't zoom the page.
- Maximizing and restoring the window keeps the map filling it, and the limits still hold.

- [ ] **Step 7: Update the docs**

In `docs/design/17-ui-controls.md`'s Hotkeys table, add `| F11 | Fullscreen |`. Below the table, add one line: "Map
movement keys and 1-5 follow the key's position, so W A S D works on any keyboard layout; letter shortcuts
follow the letter printed on the key."

- [ ] **Step 8: Commit** `feat: debug map view with camera and input wired up`

- [ ] **Step 9: Ask the developer, then push and open the PR**

Ask before pushing. On yes: push `phase-1/1b-camera-input`, then open a PR to `master` titled `Phase 1b: camera,
input and key bindings`. The body lists what to try in `pnpm dev`, and ends with the Claude Code attribution line.
Expected: `check` passes (it is now required). On failure, read `gh run view --log-failed`, fix, and push again.

---

## Self-review notes

- **Spec coverage (1b row and the Camera and Input sections):**
  - Every camera-table row has a test: limits (Task 2); wheel toward the cursor, scaled delta (Tasks 4, 5);
    keyboard zoom, tap vs hold (Task 5); pan speed, diagonal normalization, frame-rate independence (Task 5);
    edge-scroll at 12 px, corners, focus and inside-window only, off while dragging (Tasks 4, 5); drag with
    middle or right, 4 px threshold, left never drags (Tasks 4, 5); map limits and centering (Task 2); Home
    (Task 5); resize (Tasks 2, 5).
  - Every input rule has a test: one table; press vs hold; physical vs letter matching; Dvorak priority;
    alternates; no duplicate keys; no hotkeys in text fields; release on blur (Tasks 3, 5).
  - The "debug square on a canvas" is in Task 6.
- **Left for 1d per the spec:** the panels, speed display, map-mode switching, Esc order, modal menu blocking,
  F11's effect (it's bound and reaches listeners here), the test-only camera hook (the debug readout stands in for
  it in 1b), and React Testing Library.
- **Left for 1c:** province data, the real renderer content, picking, and Home's real capital.
