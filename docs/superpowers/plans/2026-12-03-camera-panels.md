# The Map Fills the Window; Panels Don't Hide Provinces — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The furthest zoom fills the map view, and open panels no longer hide provinces: the camera's limits
follow the panels, a click under the opening province panel slides clear of it, and closing a panel slides
the map back.

**Architecture:** The pure camera (`src/input/camera.ts`) learns two covered widths, `coverLeft` and
`coverRight`, and fills the view at its minimum zoom. The input controller gets `setCover(left, right,
reveal)` and runs short eased slides in `update()`. The UI measures the panels marked `data-map-cover` and
passes the widths to `MapView`, which hands them to the controller with the last clicked world point when
the left cover grows.

**Tech Stack:** TypeScript, React 19, PixiJS, Vitest + Testing Library (jsdom), Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-03-camera-panels-design.md`

## Global Constraints

- pnpm only. TDD: each test is written and watched failing before its code.
- Tuning values live in `src/input/tuning.ts`: `SLIDE_SECONDS = 0.2`, `REVEAL_MARGIN = 48` (screen px).
- Minimum zoom: `max(viewWidth / mapWidth, viewHeight / mapHeight)`; panels never change it.
- Covers are left and right only, measured from the panels as drawn, never hard-coded widths.
- Visible text goes through localization (wiki text in `content/base/wiki/en/`); no new UI strings.
- The ready bar: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`.

## Review Focus

1. The window is resized while a panel is open: the covers stay on the camera and the limits re-apply with
   them (Task 1 test "resizeView keeps the covers").
2. Switching from the wiki (760 px) to Economy (360 px) while the map's right edge shows behind the wiki:
   the map slides back only as far as the narrower panel needs (Task 2 test "narrowing a cover slides back
   only as far as needed").
3. A click at the map's very edge (world x near 0) under the opening panel: the point lands as far right as
   the limits allow, never under the panel (Task 2 test "a point at the map's edge is revealed as far as
   the limits allow").
4. A window so narrow that the panels cover all of it (wiki 760 + province 280 in a 900 px view): the
   camera ignores the covers instead of producing an inverted limit (Task 1 test "covers that leave no
   room are ignored").
5. Clicking another province while the province panel is already open: the left cover doesn't change, so
   nothing slides (Task 3 e2e test, second click).

---

### Task 1: The camera fills the view and knows what panels cover

**Files:**
- Modify: `src/input/camera.ts`
- Test: `src/input/camera.test.ts`

**Interfaces:**
- Produces:
  - `Camera` gains `readonly coverLeft: number` and `readonly coverRight: number`: screen pixels covered
    by panels at the view's left and right. `createCamera` sets both to 0; every other function keeps them.
  - `minZoom(c: Camera): number` returns `Math.max(c.viewWidth / c.mapWidth, c.viewHeight / c.mapHeight)`.
  - `setCover(c: Camera, left: number, right: number): Camera`: the camera with those covers, clamped.
  - `clampCamera` on the x axis keeps the uncovered strip `[coverLeft, viewWidth - coverRight]` inside the
    map: `centerX` within `[(viewWidth / 2 - coverLeft) / zoom, mapWidth - (viewWidth / 2 - coverRight) / zoom]`.
    When `coverLeft + coverRight >= viewWidth`, it clamps as if both were 0. The y axis is unchanged apart
    from the new minimum zoom. The "map smaller than the view stays centered" branch can't happen any more
    and goes.

- [ ] **Step 1: Update and add the failing tests** in `camera.test.ts` (map 4096×2048, view 1600×900, so
  the fill zoom is `900 / 2048`):

```ts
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
```

  Delete "an axis where the map is smaller than the view stays centered". Keep the rest; "resizeView keeps
  center and zoom" stays valid (8000×4000 fills both axes at `8000 / 4096`).

- [ ] **Step 2: Run them and watch them fail**
  Run: `pnpm exec vitest run src/input/camera.test.ts`
  Expected: FAIL (`setCover` not exported; zoom `1600 / 4096` instead of `900 / 2048`).

- [ ] **Step 3: Implement** the Interfaces above in `camera.ts`.

- [ ] **Step 4: Run the camera tests, then the whole unit suite**
  Run: `pnpm exec vitest run src/input/camera.test.ts && pnpm test`
  Expected: PASS. If a controller or picking test relied on the old fit zoom, fix its expectation to the
  fill zoom and ledger it.

- [ ] **Step 5: Commit** `feat: the furthest zoom fills the view; the camera knows what panels cover`

### Task 2: The controller slides for covers

**Files:**
- Modify: `src/input/controller.ts`, `src/input/tuning.ts`
- Test: `src/input/controller.test.ts`

**Interfaces:**
- Consumes: `setCover`, `panByScreen`, `worldToScreen` from Task 1.
- Produces: `InputController.setCover(left: number, right: number, reveal: Point | null): void`, where
  `reveal` is a world point. It sets the covers at once and computes a target:
  - the camera clamped with the new covers (`setCover`), then
  - if `reveal` is given and its screen x is `< left`, panned (`panByScreen`) so that point lands at
    `left + REVEAL_MARGIN`, clamped.
  If the target's center differs from the current one, it starts a slide: over `SLIDE_SECONDS` the center
  eases (ease-out) from the current center to the target, advanced in `update(dt)` and ending exactly on
  it. The camera is not clamped mid-slide. Any pan (held key, edge-scroll, drag), zoom (wheel or key),
  Home or `viewResize` cancels the slide and applies normally from the current camera.

- [ ] **Step 1: Write the failing tests** in `controller.test.ts` (`make(1)`: view 1600×900, zoom 1,
  center 2048×1024):

```ts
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

test('opening a panel without a reveal point never moves the map, even at the map edge', () => {
  const c = make(1)
  c.keyDown(k({ code: 'KeyD', key: 'd' }))
  for (let i = 0; i < 60; i++) c.update(0.1) // 6 s at 900 px/s reaches the right edge
  c.keyUp(k({ code: 'KeyD', key: 'd' }))
  const before = c.camera.centerX
  c.setCover(0, 760, null)
  c.update(0.3)
  expect(c.camera.centerX).toBe(before)
})

test('closing a panel slides the map back to fill the view', () => {
  const c = make(1)
  c.setCover(280, 0, null)
  c.keyDown(k({ code: 'KeyA', key: 'a' }))
  for (let i = 0; i < 60; i++) c.update(0.1)
  c.keyUp(k({ code: 'KeyA', key: 'a' }))
  expect(c.camera.centerX).toBe(520)
  c.setCover(0, 0, null)
  expect(c.camera.centerX).toBe(520)
  c.update(0.2)
  expect(c.camera.centerX).toBeCloseTo(800)
})

test('narrowing a cover slides back only as far as needed', () => {
  const c = make(1)
  c.setCover(0, 760, null)
  c.keyDown(k({ code: 'KeyD', key: 'd' }))
  for (let i = 0; i < 60; i++) c.update(0.1)
  c.keyUp(k({ code: 'KeyD', key: 'd' }))
  c.setCover(0, 360, null)
  c.update(0.2)
  expect(c.camera.centerX).toBeCloseTo(4096 - (800 - 360))
})

test('a point at the map edge is revealed as far as the limits allow', () => {
  const c = make(1)
  c.keyDown(k({ code: 'KeyA', key: 'a' }))
  for (let i = 0; i < 60; i++) c.update(0.1)
  c.keyUp(k({ code: 'KeyA', key: 'a' }))
  c.setCover(280, 0, { x: 5, y: 1024 })
  c.update(0.2)
  expect(worldToScreen(c.camera, 5, 1024).x).toBeCloseTo(285) // map edge at the panel edge
})

test.each([
  ['the wheel', (c: InputController) => c.wheel(-100, 0, 800, 450)],
  ['Home', (c: InputController) => c.keyDown(k({ code: 'Home', key: 'Home' }))],
  ['a drag', (c: InputController) => (c.pointerDown(1, 800, 450), c.pointerMove(700, 450, 4))],
])('%s during a slide takes over from it', (_, input) => {
  const c = make(1)
  c.setCover(280, 0, screenToWorld(c.camera, 100, 450))
  c.update(0.05)
  input(c)
  const after = c.camera
  c.update(0.5)
  expect(c.camera.centerX).toBe(after.centerX)
})
```

  Check the existing tests' key names (`Home`, the drag's button mask) against `defaultKeyBindings` and the
  drag tests above in the file, and match them.

- [ ] **Step 2: Run them and watch them fail**
  Run: `pnpm exec vitest run src/input/controller.test.ts`
  Expected: FAIL (`setCover` is not a function).

- [ ] **Step 3: Add `SLIDE_SECONDS` and `REVEAL_MARGIN` to `tuning.ts`** (documented like their
  neighbors) **and implement `setCover`** and the slide as the Interfaces say.

- [ ] **Step 4: Run them, then the whole suite**
  Run: `pnpm exec vitest run src/input/controller.test.ts && pnpm test`
  Expected: PASS.

- [ ] **Step 5: Commit** `feat: the map slides clear of an opening panel and back when it closes`

### Task 3: The panels report what they cover; docs and e2e

**Files:**
- Create: `src/ui/map-cover.ts`, `src/ui/map-cover.test.ts`, `tests/e2e/panels.spec.ts`
- Modify: `src/ui/App.tsx`, `src/ui/MapView.tsx`, `src/ui/ProvincePanel.tsx`, `src/ui/SidePanel.tsx`,
  `src/ui/wiki/WikiPanel.tsx`, `src/ui/App.test.tsx`, `tests/e2e/map.spec.ts`, `tests/e2e/map-helpers.ts`,
  `docs/design/17-ui-controls.md`, `content/base/wiki/en/moving-the-map.md`,
  `content/base/wiki/en/panels-and-menu.md`
- Test: `src/ui/map-cover.test.ts`, `src/ui/App.test.tsx`, `tests/e2e/panels.spec.ts`

**Interfaces:**
- Consumes: `InputController.setCover(left, right, reveal)` (Task 2), `screenToWorld` (Task 1).
- Produces:
  - `src/ui/map-cover.ts`: `export interface MapCover { left: number; right: number }`,
    `export const NO_COVER: MapCover`, and `measureCover(area: Element): MapCover`. It reads the area's
    descendants marked `data-map-cover="left"` and `data-map-cover="right"`: left = the largest
    `rect.right - area.left`, right = the largest `area.right - rect.left`, each at least 0.
  - Panel roots carry the marker: `ProvincePanel` `data-map-cover="left"`; `SidePanel` and `WikiPanel`
    `data-map-cover="right"`.
  - `MapViewProps.cover: MapCover`. `App` holds the cover in state, re-measures `main.map-area` in a
    `useLayoutEffect` after every render and on window `resize`, sets state only when a value changed, and
    passes it to `MapComponent`.
  - `MapView` remembers the world point of the last click that hit a province (`screenToWorld` of the view
    point). It calls `controller.setCover(cover.left, cover.right, reveal)` once the controller starts and
    whenever the cover changes, with `reveal` = that point when `cover.left` grew, else `null`.

- [ ] **Step 1: Write the failing unit tests.** In `map-cover.test.ts`, stub `getBoundingClientRect` on
  the elements:

```ts
test('no marked panels cover nothing', () => {
  expect(measureCover(area(0, 1600))).toEqual({ left: 0, right: 0 })
})

test('a left panel covers to its right edge, a right panel from its left edge', () => {
  const a = area(0, 1600, [['left', 0, 281], ['right', 840, 1600]])
  expect(measureCover(a)).toEqual({ left: 281, right: 760 })
})

test('measures relative to the area, which need not start at the window edge', () => {
  expect(measureCover(area(100, 1700, [['left', 100, 381]]))).toEqual({ left: 281, right: 0 })
})
```

  (`area(left, right, panels)` builds a `main` with child `aside`s carrying `data-map-cover` and stubbed
  rects.) In `App.test.tsx`, stub `Element.prototype.getBoundingClientRect` so `[data-map-cover="left"]`
  ends at x 281, `[data-map-cover="right"]` starts at x 840, and anything else spans 0-1600:

```ts
test('the map is told what the open panels cover', () => {
  renderApp()
  expect(mapProps.cover).toEqual({ left: 0, right: 0 })
  clickProvince(1)
  expect(mapProps.cover).toEqual({ left: 281, right: 0 })
  press('panel.economy')
  expect(mapProps.cover).toEqual({ left: 281, right: 760 })
  press('menu.escape') // closes the side panel first
  clickProvince(null)
  expect(mapProps.cover).toEqual({ left: 0, right: 0 })
})
```

- [ ] **Step 2: Run them and watch them fail**
  Run: `pnpm exec vitest run src/ui/map-cover.test.ts src/ui/App.test.tsx`
  Expected: FAIL (no `map-cover` module; `mapProps.cover` undefined).

- [ ] **Step 3: Implement** `map-cover.ts`, the panel markers, App's measuring and the `MapView` prop and
  reveal, as the Interfaces say.

- [ ] **Step 4: Run them, then the whole suite**
  Run: `pnpm exec vitest run src/ui && pnpm test`
  Expected: PASS.

- [ ] **Step 5: Replace the e2e test that clicks outside the map.** Delete "clicking outside the map closes
  the province panel" from `map.spec.ts` and `emptyMapSpot` from `map-helpers.ts`. Create
  `tests/e2e/panels.spec.ts` with the same `beforeEach`/`afterEach` as `map.spec.ts`, using `readCamera`,
  `mapViewBox` and `mapSize`. Screen x of world x is `box.width / 2 + (wx - centerX) * zoom`.
  - "zoomed all the way out, the map fills the map view": 40 × PageDown; `zoom * mapSize.width` and
    `zoom * mapSize.height` are both ≥ the box's width and height minus 0.5, and one is within 0.5.
  - "a province clicked where the province panel opens slides clear of it": click at view (100, height/2);
    with `expect.poll`, the clicked world x reaches the panel's right edge (from
    `getByTestId('province-panel').boundingBox()`, relative to the box) + 48, within 2 px. Then click at view
    (width/2, height/2): the camera's centerX is unchanged after 300 ms.
  - "with the province panel open, the map edge scrolls out from under it; closing it slides back": after
    selecting, hold `KeyA` until `centerX` stops changing; the map's left edge on screen equals the panel's
    right edge (within 2 px). Press Escape; poll until the map's left edge is at 0 (within 1 px).
  Run: `pnpm build:e2e && pnpm test:e2e`
  Expected: PASS, the new file's 3 tests included.

- [ ] **Step 6: Update the docs and the wiki** (spec "Docs to update"):
  - `17-ui-controls.md`, Moving around the map: replace "The map can't be moved or zoomed out past its
    edges." with "Zoomed all the way out, the map fills the window. It can't be moved past its edges, except
    that while a panel is open its edge can be scrolled out from under the panel. A province clicked where
    the province panel then opens slides just clear of it, and closing a panel slides the map back to fill
    the window (decided 2026-12-03)."
  - `17-ui-controls.md`, Province panel: replace "Clicking empty space outside the map closes it." with
    "Its close button or Esc closes it."
  - `moving-the-map.md`: replace "The map stops at its edges, so you can't lose it off screen." with
    "Zoomed all the way out, the map fills the window. It stops at its edges, so you can't lose it off
    screen, but while a panel is open you can scroll the map out from under it."
  - `panels-and-menu.md`: replace "Click outside the map to close it." with "Click its close button or
    press {key:menu.escape} to close it."
  Run: `pnpm exec vitest run src/data/content/base-pack.test.ts`
  Expected: PASS (links and placeholders checked).

- [ ] **Step 7: Run the whole check**
  Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`
  Expected: all PASS.

- [ ] **Step 8: Commit** `feat: panels report what they cover, so no province hides under one` and
  `docs: the map fills the window; panels and the camera`

Then the final whole-branch review (executing-plans), the fix pass, and finishing-a-development-branch.
Ask before pushing.
