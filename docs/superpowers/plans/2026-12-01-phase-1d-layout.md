# Phase 1d: Screen Layout, Panels, Game Menu and End-to-End Tests Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The full Phase 1 build: the main screen layout (top bar, bottom bar, side panels, province panel,
game menu) with tooltips on every button, wired to the one action system, plus the end-to-end tests that
check it.

**Architecture:** A pure reducer (`src/ui/ui-state.ts`) owns all UI state and is the single place actions
change it; key presses and button clicks both arrive as `ActionId`s. React components render that state.
The input controller gains a blocked mode for the modal game menu. A small preload bridge lets the renderer
ask the main process to toggle real window fullscreen and to quit. End-to-end tests read the camera through
a hook that exists only in an `e2e` build, which replaces the 1b-1c debug overlay.

**Tech Stack:** As 1c, plus `@testing-library/react` 16.3.3, `@testing-library/dom` 10.4.2 and `jsdom`
31.0.1 for component tests.

**Spec:** `docs/superpowers/specs/2026-12-01-phase-1-app-frame-design.md` (sections Main window, Screen
layout, Input and key bindings, Testing, CI, Completion criteria; this plan covers PR **1d**). Builds on
merged 1a-1c.

## Global Constraints

- Branch `phase-1/1d-layout`, created from `master` (1c merged).
- New exact devDependencies: `@testing-library/react` **16.3.3**, `@testing-library/dom` **10.4.2**,
  `jsdom` **31.0.1**. No others.
- Component tests start with the docblock `// @vitest-environment jsdom` and call `afterEach(cleanup)`.
- Every UI change of state goes through `uiReducer`. Buttons dispatch the same `ActionId` their hotkey does.
- **Every button's tooltip** (the native `title`) is its name plus its hotkey from the bindings table, e.g.
  `Economy (E)`. A button with no binding shows its name only. Disabled buttons add ` — <note>`, e.g.
  `Save (Ctrl+S) — Coming in Phase 14`. Disabled buttons use `aria-disabled="true"` (not `disabled`, which
  hides native tooltips in some engines) and do nothing when clicked.
- Buttons don't take focus on mouse down, so Space and Enter after a click never re-press a button.
- Date fixed at **1 January 149**. Placeholder values: every resource `0 (+0)`, Stability `50`, faction meter
  `Faction meter: placeholder 50`. Game starts **paused at speed 1**.
- Side panels open on the **right**, one at a time; the province panel opens on the **left**. Each side panel
  shows its title and `Coming in Phase N`:

  | Action | Title | Phase |
  |---|---|---|
  | `panel.economy` | Economy | 5 |
  | `panel.government` | Government | 6 |
  | `panel.diplomacy` | Diplomacy | 8 |
  | `panel.trade` | Trade | 8 |
  | `panel.military` | Military | 9 |
  | `panel.navy` | Navy | 10 |
  | `panel.research` | Research | 11 |
  | `panel.decisions` | Decisions | 7 |
  | `panel.wiki` | Wiki | 2 |

- Map-mode buttons, F1-F6: Political, Terrain, Trade routes, Naval dominance, Relationship, Stability. F3-F6
  are disabled with the note `Coming in a later phase`.
- Game menu: Resume, Save, Load, Settings, Exit Game. Save, Load and Settings are disabled with the note
  `Coming in Phase 14`. The menu is modal and dims the map.
- **Esc order:** close the game menu if open, else the side panel, else the province panel (clearing the
  selection), else open the game menu.
- Clicking outside the map **rectangle** (empty background) clears the selection. Clicks on UI (bars,
  panels) never reach the map and never change the selection.
- Electron security baseline stays: `contextIsolation`, `sandbox`, no `nodeIntegration`. The preload uses
  only `contextBridge` and `ipcRenderer`.

## Review Focus

1. **After clicking a bar button, Space or Enter presses that button again** (focused buttons activate on
   Space/Enter). Expected: Space only toggles pause, once. Task 5's `GameButton` prevents focus on mouse
   down; Task 7 has an e2e test (click Economy, press Space: Economy stays open, pause toggles once).
2. **Hovering or clicking over an open panel affects the province under it.** Expected: panels shield the
   map. Clicks already can't reach the map host; Task 7 stops hover when the pointer leaves the map host and
   has an e2e test that a click inside the side panel leaves the selection unchanged.
3. **The menu opens while a pan key is held or mid-drag, and the map keeps moving behind it.** Expected: the
   map stops. Task 2's `setBlocked(true)` clears held keys and cancels drags and pending clicks; unit tests.
4. **Esc in fullscreen leaves fullscreen instead of opening the menu**, which happens with browser
   (HTML) fullscreen. Expected: Esc opens the menu. Task 3 toggles the window's own fullscreen through the
   main process; Task 7 checks F11 in e2e and lists a real-keyboard Esc check by hand (Playwright's key
   events skip Electron's fullscreen key handling, so only a hand check proves it).
5. **At the minimum window size (1280 x 720) the bars overflow or wrap off-screen.** Expected: every bar
   button stays on screen. Task 7 has an e2e test that resizes the window to 1280 x 720 and checks every
   button's box is inside the viewport.

---

### Task 1: UI state reducer

**Files:**
- Create: `src/ui/ui-state.ts`
- Test: `src/ui/ui-state.test.ts`

**Interfaces:**
- Consumes: `ActionId` (`src/data/key-bindings.ts`), `MapModeId` (`src/render/map-modes.ts`).
- Produces, in `src/ui/ui-state.ts`:
  - `type PanelId = 'economy' | 'government' | 'diplomacy' | 'trade' | 'military' | 'navy' | 'research' | 'decisions' | 'wiki'`
  - `type Speed = 1 | 2 | 3 | 4 | 5`
  - `interface UiState { openPanel: PanelId | null; selectedProvinceId: number | null; menuOpen: boolean; mapMode: MapModeId; paused: boolean; speed: Speed }`
  - `const initialUiState: UiState` (no panel, nothing selected, menu closed, `political`, paused, speed 1)
  - `type UiEvent = { type: 'action'; action: ActionId } | { type: 'select'; provinceId: number | null }`
  - `uiReducer(state: UiState, event: UiEvent): UiState`: returns the **same object** when nothing changes
  - `const PANELS: readonly { id: PanelId; action: ActionId; title: string; phase: number }[]` (the Global
    Constraints table, in that order)

- [ ] **Step 1: Write the failing tests**

```ts
const act = (s: UiState, action: ActionId) => uiReducer(s, { type: 'action', action })
const run = (...actions: ActionId[]) => actions.reduce(act, initialUiState)

test('a panel key opens its panel, again closes it, another replaces it', () => {
  expect(run('panel.economy').openPanel).toBe('economy')
  expect(run('panel.economy', 'panel.economy').openPanel).toBeNull()
  expect(run('panel.economy', 'panel.trade').openPanel).toBe('trade')
})
test('selecting sets and clears the province', () => {
  const s = uiReducer(initialUiState, { type: 'select', provinceId: 16 })
  expect(s.selectedProvinceId).toBe(16)
  expect(uiReducer(s, { type: 'select', provinceId: null }).selectedProvinceId).toBeNull()
})
test('Esc closes the menu, then the side panel, then the province panel, then opens the menu', () => {
  let s = uiReducer(run('panel.economy'), { type: 'select', provinceId: 16 })
  s = act(s, 'menu.escape'); expect([s.openPanel, s.selectedProvinceId, s.menuOpen]).toEqual([null, 16, false])
  s = act(s, 'menu.escape'); expect([s.openPanel, s.selectedProvinceId, s.menuOpen]).toEqual([null, null, false])
  s = act(s, 'menu.escape'); expect(s.menuOpen).toBe(true)
  s = act(s, 'menu.escape'); expect(s.menuOpen).toBe(false)
})
test('Esc with the menu open closes only the menu', () => {
  const s: UiState = { ...run('panel.economy'), selectedProvinceId: 16, menuOpen: true }
  expect(act(s, 'menu.escape')).toEqual({ ...s, menuOpen: false })
})
test('while the menu is open, every other action and every selection is ignored', () => {
  const open = run('menu.escape')
  for (const a of ['panel.economy', 'speed.pause', 'speed.set3', 'mapMode.terrain'] as ActionId[]) {
    expect(act(open, a)).toBe(open)
  }
  expect(uiReducer(open, { type: 'select', provinceId: 16 })).toBe(open)
})
test('F1 and F2 set the map mode; F3-F6 change nothing', () => {
  expect(run('mapMode.terrain').mapMode).toBe('terrain')
  expect(run('mapMode.terrain', 'mapMode.political').mapMode).toBe('political')
  const s = run('mapMode.terrain')
  for (const a of ['mapMode.tradeRoutes', 'mapMode.navalDominance', 'mapMode.relationship', 'mapMode.stability'] as ActionId[]) {
    expect(act(s, a)).toBe(s)
  }
})
test('Space toggles pause; 1-5 set the speed without unpausing', () => {
  expect(initialUiState).toMatchObject({ paused: true, speed: 1 })
  expect(run('speed.pause').paused).toBe(false)
  expect(run('speed.set4')).toMatchObject({ paused: true, speed: 4 })
})
test('speed up and down stay within 1-5', () => {
  expect(run('speed.down').speed).toBe(1)
  expect(run('speed.set5', 'speed.up').speed).toBe(5)
  expect(run('speed.set2', 'speed.up', 'speed.up').speed).toBe(4)
  expect(run('speed.set3', 'speed.down').speed).toBe(2)
})
test('camera, save and fullscreen actions leave UI state alone', () => {
  for (const a of ['pan.up', 'zoom.in', 'camera.home', 'game.quickSave', 'window.fullscreen'] as ActionId[]) {
    expect(act(initialUiState, a)).toBe(initialUiState)
  }
})
test('PANELS lists the nine panels with their phases', () => {
  expect(PANELS.map((p) => [p.title, p.phase])).toEqual([
    ['Economy', 5], ['Government', 6], ['Diplomacy', 8], ['Trade', 8], ['Military', 9],
    ['Navy', 10], ['Research', 11], ['Decisions', 7], ['Wiki', 2],
  ])
})
```

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm exec vitest run src/ui/ui-state.test.ts`
Expected: FAIL, `./ui-state` doesn't exist.

- [ ] **Step 3: Implement `src/ui/ui-state.ts`**

- [ ] **Step 4: Run to verify they pass**

Run: `pnpm exec vitest run src/ui/ui-state.test.ts && pnpm typecheck && pnpm lint`
Expected: PASS.

- [ ] **Step 5: Commit** `feat: add the UI state reducer`

### Task 2: Blocked input for the modal menu, and chorded left releases

**Files:**
- Modify: `src/input/controller.ts`, `src/input/pointer.ts`
- Test: `src/input/controller.test.ts`, `src/input/pointer.test.ts`

**Interfaces:**
- Produces:
  - On `InputController`: `setBlocked(blocked: boolean): void` and `get blocked(): boolean`. While blocked:
    only `menu.escape` reaches action listeners (other matched keys still return `true` so the DOM side
    prevents their defaults); hold keys aren't recorded; `pointerDown` and `wheel` do nothing; there is no
    edge-scrolling; no clicks are reported. Blocking clears held keys and cancels any drag and pending click.
  - `ClickTracker.move(buttons: number): void`: cancels a pending press when the left bit (`1`) is clear,
    because pointer events are chorded and a left release while another button is held arrives as a move.
    The controller's `pointerMove` calls it.

- [ ] **Step 1: Write the failing tests**

```ts
// controller.test.ts
test('while blocked, only Esc reaches action listeners', () => {
  const c = make(); const seen: ActionId[] = []; c.onAction((a) => seen.push(a)); c.setBlocked(true)
  expect(c.keyDown(k({ key: 'e', code: 'KeyE' }))).toBe(true)
  c.keyDown(k({ key: 'Escape', code: 'Escape' }))
  expect(seen).toEqual(['menu.escape'])
})
test('blocking stops a held pan key, and held keys pressed while blocked do nothing', () => {
  const c = make(); c.keyDown(k({ key: 'd', code: 'KeyD' })); c.setBlocked(true)
  const before = c.camera; c.update(0.1); expect(c.camera).toEqual(before)
  c.keyDown(k({ key: 'a', code: 'KeyA' })); c.update(0.1); expect(c.camera).toEqual(before)
})
test('blocking cancels a drag in progress', () => {
  const c = make(); c.pointerDown(2, 800, 450); c.pointerMove(700, 450, 2)
  c.setBlocked(true); const before = c.camera
  c.pointerMove(600, 450, 2); expect(c.camera).toEqual(before)
})
test('while blocked, the wheel, presses, clicks and edge-scrolling do nothing', () => {
  const c = make(); const clicks: number[][] = []; c.onClick((x, y) => clicks.push([x, y]))
  c.setBlocked(true); const before = c.camera
  c.wheel(-100, 0, 800, 450); c.pointerDown(2, 800, 450); c.pointerMove(700, 450, 2)
  c.pointerDown(0, 300, 200); c.pointerUp(0, 300, 200)
  c.pointerMove(1599, 450, 0); c.update(0.1)
  expect(c.camera).toEqual(before); expect(clicks).toEqual([])
})
test('unblocking restores input', () => {
  const c = make(); c.setBlocked(true); c.setBlocked(false)
  const seen: ActionId[] = []; c.onAction((a) => seen.push(a))
  c.keyDown(k({ key: 'e', code: 'KeyE' })); expect(seen).toEqual(['panel.economy'])
})
test('a left press released by a chorded move is not a click later', () => {
  const c = make(); const clicks: number[][] = []; c.onClick((x, y) => clicks.push([x, y]))
  c.pointerDown(0, 300, 200); c.pointerMove(300, 200, 3) // right pressed too
  c.pointerMove(300, 200, 2) // left released while right held: no pointerup
  c.pointerUp(2, 300, 200); c.pointerUp(0, 300, 200) // a stray left release at the same spot
  expect(clicks).toEqual([])
})

// pointer.test.ts
test('a move with the left bit clear cancels a pending press', () => {
  const t = new ClickTracker(); t.down(0, 10, 10); t.move(2)
  expect(t.up(0, 10, 10)).toBe(false)
})
test('a move with the left bit set keeps the press', () => {
  const t = new ClickTracker(); t.down(0, 10, 10); t.move(1)
  expect(t.up(0, 10, 10)).toBe(true)
})
```

(`k` and `make` are the existing helpers in `controller.test.ts`; check `k`'s field names there.)

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm exec vitest run src/input`
Expected: FAIL on the new tests (`setBlocked` and `ClickTracker.move` don't exist).

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run to verify they pass**

Run: `pnpm exec vitest run src/input && pnpm typecheck`
Expected: PASS.

- [ ] **Step 5: Commit** `feat: block map input behind the game menu and drop chorded left presses`

### Task 3: Window commands through a preload bridge

**Files:**
- Create: `src/app/window-api.ts`, `src/app/preload/index.ts`, `src/app/main/window-commands.ts`
- Modify: `src/app/main/index.ts`, `src/app/main/window-options.ts`, `electron.vite.config.ts`,
  `src/app/renderer/env.d.ts`
- Test: `src/app/main/window-commands.test.ts`, `src/app/main/window-options.test.ts`

**Interfaces:**
- Produces:
  - `src/app/window-api.ts`: `interface GameWindowApi { toggleFullscreen(): void; quit(): void }` and
    `const WINDOW_CHANNELS = { toggleFullscreen: 'window:toggle-fullscreen', quit: 'window:quit' } as const`
  - `src/app/main/window-commands.ts`: `interface CommandTarget { isFullScreen(): boolean; setFullScreen(flag: boolean): void; close(): void }`
    and `handleWindowCommand(channel: string, target: CommandTarget): void` (toggle flips fullscreen; quit
    closes the window, and `window-all-closed` quits the app; unknown channels do nothing)
  - `mainWindowOptions(preloadPath: string)`: adds `webPreferences.preload`
  - The preload exposes `window.gameWindow: GameWindowApi` through `contextBridge`, sending on the channels
    with `ipcRenderer.send`. `env.d.ts` declares `interface Window { gameWindow?: GameWindowApi }`.

Why the main process: browser (HTML) fullscreen exits on Esc, and Esc is the game-menu key.

- [ ] **Step 1: Write the failing tests**

```ts
// window-commands.test.ts
function target(full = false) {
  const t = { full, closed: false, isFullScreen: () => t.full,
    setFullScreen: (f: boolean) => { t.full = f }, close: () => { t.closed = true } }
  return t
}
test('toggle-fullscreen flips the window fullscreen state', () => {
  const t = target(); handleWindowCommand(WINDOW_CHANNELS.toggleFullscreen, t); expect(t.full).toBe(true)
  handleWindowCommand(WINDOW_CHANNELS.toggleFullscreen, t); expect(t.full).toBe(false)
})
test('quit closes the window', () => {
  const t = target(); handleWindowCommand(WINDOW_CHANNELS.quit, t); expect(t.closed).toBe(true)
})
test('unknown channels do nothing', () => {
  const t = target(); handleWindowCommand('window:explode', t); expect(t).toMatchObject({ full: false, closed: false })
})

// window-options.test.ts (add; update the existing calls to pass a path)
test('main window loads the preload and keeps the sandbox', () => {
  const o = mainWindowOptions('/app/out/preload/index.cjs')
  expect(o.webPreferences).toMatchObject({ preload: '/app/out/preload/index.cjs', sandbox: true, contextIsolation: true, nodeIntegration: false })
})
```

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm exec vitest run src/app`
Expected: FAIL (`./window-commands` missing; `preload` not set).

- [ ] **Step 3: Implement**

- `electron.vite.config.ts` gains a `preload` section: input `src/app/preload/index.ts`, output **CommonJS**
  named `index.cjs` (`format: 'cjs'`, `entryFileNames: '[name].cjs'`), because sandboxed preloads can't be
  ES modules.
- `index.ts` passes `join(import.meta.dirname, '../preload/index.cjs')`, and registers
  `ipcMain.on(channel, (event) => ...)` for both channels, ignoring any sender that isn't this window's
  `webContents`, then calling `handleWindowCommand(channel, win)`.

- [ ] **Step 4: Run to verify they pass, and that the preload builds**

Run: `pnpm exec vitest run src/app && pnpm typecheck && pnpm lint && pnpm build && ls out/preload/index.cjs && pnpm test:e2e`
Expected: PASS; the file exists; the existing e2e tests still pass (the sandbox test in particular).

- [ ] **Step 5: Commit** `feat: toggle fullscreen and quit through a preload bridge`

### Task 4: E2E build with a camera hook

**Files:**
- Create: `src/ui/e2e-hook.ts`
- Modify: `src/ui/MapView.tsx`, `package.json` (script `build:e2e`), `.github/workflows/ci.yml`,
  `tests/e2e/launch-app.ts`, `tests/e2e/navigation.spec.ts`, `tests/e2e/map.spec.ts`, `README.md`
- Test: `src/ui/e2e-hook.test.ts`

**Interfaces:**
- Produces:
  - `interface E2EHook { camera(): { zoom: number; centerX: number; centerY: number } }`
  - `installE2EHook(hook: E2EHook, mode: string = import.meta.env.MODE): () => void`: sets
    `globalThis.__e2e = hook` only when `mode === 'e2e'`; returns a function that removes it
  - `pnpm build:e2e` = `electron-vite build --mode e2e`
  - In `tests/e2e/launch-app.ts`: `waitForMap(page: Page): Promise<void>` (waits until `__e2e` exists) and
    `readCamera(page: Page): Promise<{ zoom: number; centerX: number; centerY: number }>`

- [ ] **Step 1: Write the failing tests**

```ts
test('the hook is installed in e2e builds and removed by the returned function', () => {
  const remove = installE2EHook({ camera: () => ({ zoom: 1, centerX: 2, centerY: 3 }) }, 'e2e')
  expect((globalThis as { __e2e?: E2EHook }).__e2e?.camera()).toEqual({ zoom: 1, centerX: 2, centerY: 3 })
  remove(); expect('__e2e' in globalThis).toBe(false)
})
test('the hook is never installed in production builds', () => {
  installE2EHook({ camera: () => ({ zoom: 1, centerX: 0, centerY: 0 }) }, 'production')
  expect('__e2e' in globalThis).toBe(false)
})
```

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm exec vitest run src/ui/e2e-hook.test.ts`
Expected: FAIL, module missing.

- [ ] **Step 3: Implement and switch the e2e tests to the hook**

`MapView` installs the hook after creating the controller and removes it in teardown. `navigation.spec.ts`
and `map.spec.ts` replace the `camera-readout` waits and parsing with `waitForMap` and `readCamera`; nothing
else about them changes yet. CI's `check` job runs `pnpm build` (the production bundle must still build),
then `pnpm build:e2e`, then the e2e tests. README: `pnpm test:e2e` now says "run `pnpm build:e2e` first",
and the table gains `pnpm build:e2e`.

- [ ] **Step 4: Run to verify they pass**

Run: `pnpm exec vitest run src/ui && pnpm typecheck && pnpm lint && pnpm build:e2e && pnpm test:e2e && pnpm build && ! grep -q __e2e out/renderer/assets/*.js`
Expected: PASS, 11 e2e tests; the production bundle has no `__e2e`.

- [ ] **Step 5: Commit** `test: read the camera through an e2e-only hook`

### Task 5: Top bar, bottom bar and tooltips

**Files:**
- Create: `src/ui/hotkey-label.ts`, `src/ui/GameButton.tsx`, `src/ui/TopBar.tsx`, `src/ui/BottomBar.tsx`
- Modify: `package.json`, `pnpm-lock.yaml` (Testing Library, jsdom)
- Test: `src/ui/hotkey-label.test.ts`, `src/ui/TopBar.test.tsx`, `src/ui/BottomBar.test.tsx`

**Interfaces:**
- Consumes: `UiState`, `PANELS` (Task 1); `KeyChord`, `KeyBindings`, `defaultKeyBindings`, `ActionId`.
- Produces:
  - `chordLabel(chord: KeyChord): string`: `{ key }` → upper-cased if a letter, else as is; `{ code }` →
    `Space`, `Escape`→`Esc`, `KeyX`→`X`, `DigitN`→`N`, `PageUp`→`Page Up`, `PageDown`→`Page Down`, anything
    else unchanged; `ctrl` adds `Ctrl+`
  - `hotkeyLabel(action: ActionId, bindings: KeyBindings = defaultKeyBindings): string | null` (the first
    chord's label; null when unbound)
  - `buttonTooltip(name: string, action: ActionId | null, note?: string): string`
  - `GameButton({ label, tooltip, onPress, disabled?, pressed?, testId? })`: a `<button type="button">` with
    `title={tooltip}`, `aria-disabled` when disabled (clicks ignored), `aria-pressed` when `pressed` is
    given, and `onMouseDown` preventing default so it never takes focus
  - `TopBar({ state, onAction }: { state: UiState; onAction: (a: ActionId) => void })`
  - `BottomBar({ state, onAction })` with the nine panel buttons (from `PANELS`) and six map-mode buttons;
    the open panel's and current map mode's buttons are `pressed`

- [ ] **Step 1: Add the dependencies and write the failing tests**

`pnpm add --save-dev --save-exact @testing-library/react@16.3.3 @testing-library/dom@10.4.2 jsdom@31.0.1`

```ts
// hotkey-label.test.ts
test.each([
  [{ key: 'e' }, 'E'], [{ key: '>' }, '>'], [{ code: 'Space' }, 'Space'], [{ code: 'Escape' }, 'Esc'],
  [{ code: 'KeyW' }, 'W'], [{ code: 'Digit3' }, '3'], [{ code: 'PageUp' }, 'Page Up'], [{ code: 'F11' }, 'F11'],
  [{ key: 's', ctrl: true }, 'Ctrl+S'],
])('chordLabel(%o) is %s', (chord, label) => expect(chordLabel(chord as KeyChord)).toBe(label))
test('tooltips are the name and the hotkey from the table', () => {
  expect(buttonTooltip('Economy', 'panel.economy')).toBe('Economy (E)')
  expect(buttonTooltip('Pause', 'speed.pause')).toBe('Pause (Space)')
  expect(buttonTooltip('Exit Game', null)).toBe('Exit Game')
  expect(buttonTooltip('Save', 'game.quickSave', 'Coming in Phase 14')).toBe('Save (Ctrl+S) — Coming in Phase 14')
})

// TopBar.test.tsx
test('shows every resource, stability, the faction meter and the date', () => {
  render(<TopBar state={initialUiState} onAction={() => {}} />)
  for (const name of ['Gold', 'Food', 'Minerals', 'Equipment', 'Goods', 'Luxuries', 'Manpower']) {
    expect(screen.getByText(`${name} 0 (+0)`)).toBeTruthy()
  }
  expect(screen.getByText('Stability 50')).toBeTruthy()
  expect(screen.getByText('Faction meter: placeholder 50')).toBeTruthy()
  expect(screen.getByTestId('date').textContent).toBe('1 January 149')
})
test('the speed display shows pause and speed', () => {
  const { rerender } = render(<TopBar state={initialUiState} onAction={() => {}} />)
  expect(screen.getByTestId('speed-display').textContent).toBe('Paused · x1')
  rerender(<TopBar state={{ ...initialUiState, paused: false, speed: 3 }} onAction={() => {}} />)
  expect(screen.getByTestId('speed-display').textContent).toBe('x3')
})
test('speed buttons dispatch their actions and show their hotkeys', () => {
  const seen: ActionId[] = []
  render(<TopBar state={initialUiState} onAction={(a) => seen.push(a)} />)
  fireEvent.click(screen.getByTitle('Pause (Space)'))
  fireEvent.click(screen.getByTitle('Speed up (>)'))
  fireEvent.click(screen.getByTitle('Slow down (<)'))
  expect(seen).toEqual(['speed.pause', 'speed.up', 'speed.down'])
})

// BottomBar.test.tsx
test('every panel button shows its hotkey and toggles its panel', () => {
  const seen: ActionId[] = []
  render(<BottomBar state={initialUiState} onAction={(a) => seen.push(a)} />)
  for (const [name, key] of [['Economy', 'E'], ['Government', 'G'], ['Diplomacy', 'F'], ['Trade', 'T'],
    ['Military', 'M'], ['Navy', 'N'], ['Research', 'R'], ['Decisions', 'C'], ['Wiki', 'H']]) {
    fireEvent.click(screen.getByTitle(`${name} (${key})`))
  }
  expect(seen).toEqual(PANELS.map((p) => p.action))
})
test('the open panel and current map mode are pressed', () => {
  render(<BottomBar state={{ ...initialUiState, openPanel: 'trade', mapMode: 'terrain' }} onAction={() => {}} />)
  expect(screen.getByTitle('Trade (T)').getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByTitle('Terrain (F2)').getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByTitle('Political (F1)').getAttribute('aria-pressed')).toBe('false')
})
test('F3-F6 buttons are disabled with a note and do nothing', () => {
  const seen: ActionId[] = []
  render(<BottomBar state={initialUiState} onAction={(a) => seen.push(a)} />)
  for (const [name, key] of [['Trade routes', 'F3'], ['Naval dominance', 'F4'], ['Relationship', 'F5'], ['Stability', 'F6']]) {
    const b = screen.getByTitle(`${name} (${key}) — Coming in a later phase`)
    expect(b.getAttribute('aria-disabled')).toBe('true'); fireEvent.click(b)
  }
  expect(seen).toEqual([])
})
test('pressing a button with the mouse does not focus it', () => {
  render(<BottomBar state={initialUiState} onAction={() => {}} />)
  const b = screen.getByTitle('Economy (E)')
  expect(fireEvent.mouseDown(b)).toBe(false) // default prevented
})
```

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm exec vitest run src/ui`
Expected: FAIL, modules missing.

- [ ] **Step 3: Implement the label helpers, `GameButton`, `TopBar` and `BottomBar`**

Top bar, left to right: resources, stability, faction meter; then the date, the pause button (label `Play`
when paused, `Pause` when running; tooltip name always `Pause`), the speed display, and `<` (`Slow down`) and
`>` (`Speed up`) buttons. Bottom bar: panel buttons on the left, `Map modes:` and the six map-mode buttons on
the right. Plain CSS in `global.css`: system font, neutral greys, 1 px borders.

- [ ] **Step 4: Run to verify they pass**

Run: `pnpm exec vitest run src/ui && pnpm typecheck && pnpm lint && pnpm format:check`
Expected: PASS.

- [ ] **Step 5: Commit** `feat: add the top bar and bottom bar with hotkey tooltips`

### Task 6: Side panel, province panel and game menu

**Files:**
- Create: `src/ui/SidePanel.tsx`, `src/ui/ProvincePanel.tsx`, `src/ui/GameMenu.tsx`
- Test: `src/ui/SidePanel.test.tsx`, `src/ui/ProvincePanel.test.tsx`, `src/ui/GameMenu.test.tsx`

**Interfaces:**
- Consumes: `PanelId`, `PANELS` (Task 1); `GameButton`, `buttonTooltip` (Task 5); `Province`, `Realm`.
- Produces:
  - `SidePanel({ panel, onAction }: { panel: PanelId; onAction })`: `<aside data-testid="side-panel">` with
    an `h2` title, `Coming in Phase N`, and a close button (label `×`, tooltip `Close (Esc)`) that dispatches
    `menu.escape`
  - `ProvincePanel({ province, realms, onAction })`: `<aside data-testid="province-panel">` with the name as
    `h2`, `ID <id>`, `Terrain: <Terrain>` (capitalized), and `Owner: <realm name>`, `Sea zone` for sea, or
    `Owner: Unowned`; same close button
  - `GameMenu({ onAction, onExit })`: a full-window backdrop holding `<div role="dialog" aria-modal="true"
    aria-label="Game menu">` with the five buttons. Resume (tooltip `Resume (Esc)`) dispatches `menu.escape`;
    Exit Game calls `onExit`; Save (`Save (Ctrl+S) — Coming in Phase 14`), Load and Settings are disabled

- [ ] **Step 1: Write the failing tests**

```ts
test('a side panel shows its title and phase, and its close button sends Esc', () => {
  const seen: ActionId[] = []
  render(<SidePanel panel="economy" onAction={(a) => seen.push(a)} />)
  expect(screen.getByRole('heading', { name: 'Economy' })).toBeTruthy()
  expect(screen.getByText('Coming in Phase 5')).toBeTruthy()
  fireEvent.click(screen.getByTitle('Close (Esc)')); expect(seen).toEqual(['menu.escape'])
})
test.each(PANELS.map((p) => [p.id, p.title, p.phase] as const))('panel %s says Coming in Phase %i', (id, title, phase) => {
  render(<SidePanel panel={id} onAction={() => {}} />)
  expect(screen.getByRole('heading', { name: title })).toBeTruthy()
  expect(screen.getByText(`Coming in Phase ${phase}`)).toBeTruthy()
})
test('the province panel shows name, ID, terrain and owner', () => {
  render(<ProvincePanel province={land} realms={realms} onAction={() => {}} />) // land: id 16, 'Lisco', plains, owner A
  expect(screen.getByRole('heading', { name: 'Lisco' })).toBeTruthy()
  expect(screen.getByText('ID 16')).toBeTruthy()
  expect(screen.getByText('Terrain: Plains')).toBeTruthy()
  expect(screen.getByText('Owner: Test Realm A')).toBeTruthy()
})
test('a sea zone says Sea zone; unowned land says Unowned', () => { /* sea → 'Sea zone'; owner null land → 'Owner: Unowned' */ })
test('the game menu: Resume sends Esc, Exit Game exits, the rest are disabled for Phase 14', () => {
  const seen: ActionId[] = []; let exited = 0
  render(<GameMenu onAction={(a) => seen.push(a)} onExit={() => exited++} />)
  expect(screen.getByRole('dialog', { name: 'Game menu' }).getAttribute('aria-modal')).toBe('true')
  fireEvent.click(screen.getByTitle('Resume (Esc)'))
  fireEvent.click(screen.getByTitle('Exit Game'))
  for (const t of ['Save (Ctrl+S) — Coming in Phase 14', 'Load — Coming in Phase 14', 'Settings — Coming in Phase 14']) {
    const b = screen.getByTitle(t); expect(b.getAttribute('aria-disabled')).toBe('true'); fireEvent.click(b)
  }
  expect(seen).toEqual(['menu.escape']); expect(exited).toBe(1)
})
```

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm exec vitest run src/ui`
Expected: FAIL, modules missing.

- [ ] **Step 3: Implement the three components and their CSS**

Province panel: absolute, left, 280 px wide; side panel: absolute, right, 360 px wide; both span the map area's
height. Game menu backdrop: `position: fixed; inset: 0; background: rgb(0 0 0 / 55%)`, frame centered.

- [ ] **Step 4: Run to verify they pass**

Run: `pnpm exec vitest run src/ui && pnpm typecheck && pnpm lint && pnpm format:check`
Expected: PASS.

- [ ] **Step 5: Commit** `feat: add the side panels, province panel and game menu`

### Task 7: Wire the screen together, end-to-end tests and docs

**Files:**
- Modify: `src/ui/App.tsx`, `src/ui/MapView.tsx`, `src/ui/global.css`, `src/app/renderer/main.tsx`,
  `tests/e2e/launch.spec.ts`, `tests/e2e/navigation.spec.ts`, `tests/e2e/map.spec.ts`,
  `docs/design/17-ui-controls.md`, `docs/design/18-tech-workflow.md`
- Delete: `src/ui/DebugOverlay.tsx`
- Create: `tests/e2e/layout.spec.ts`
- Test: `src/ui/App.test.tsx`

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `MapViewProps { map: GameMap; mapMode: MapModeId; selectedProvinceId: number | null; inputBlocked: boolean; onAction(a: ActionId): void; onProvinceClick(id: number | null): void }`
    (exported from `MapView.tsx`; `onCamera`, `onSelect` and `onMapMode` go away). MapView follows the props:
    `renderer.setMapMode`, `renderer.setSelection`, `controller.setBlocked`; no hover while blocked or while the
    pointer is outside the map host (`pointerleave` on the host, which also fires when the pointer moves onto a
    panel above it).
  - `App({ windowApi, map = placeholderMap, MapComponent = MapView }: { windowApi: GameWindowApi; map?: GameMap; MapComponent?: ComponentType<MapViewProps> })`:
    `useReducer(uiReducer, initialUiState)`; one `handleAction(action)` used by MapView and every button: it
    dispatches, and calls `windowApi.toggleFullscreen()` for `window.fullscreen` when the menu is closed.
    Exit Game calls `windowApi.quit()`. `main.tsx` passes `window.gameWindow`, throwing if it's missing.
  - Layout: CSS grid with rows `auto 1fr auto`: top bar, map area, bottom bar. The map area is
    `position: relative` and holds the map host (`inset: 0`), the province panel and the side panel.

- [ ] **Step 1: Write the failing component tests** (`App.test.tsx`, with a stub map that records its props)

```ts
let mapProps: MapViewProps
const StubMap = (p: MapViewProps) => { mapProps = p; return <div data-testid="map" /> }
const windowApi = () => { const calls: string[] = []; return { calls, toggleFullscreen: () => calls.push('fullscreen'), quit: () => calls.push('quit') } }
const renderApp = (api = windowApi()) => { render(<App windowApi={api} MapComponent={StubMap} />); return api }
const press = (a: ActionId) => act(() => mapProps.onAction(a))

test('E opens Economy, E again closes it, G replaces it', ...)        // via press(); check side-panel heading
test('the Economy button opens the Economy panel', ...)                 // click title 'Economy (E)'
test('clicking a province opens the province panel and outlines it', ...) // act(() => mapProps.onProvinceClick(16)); panel shows name; mapProps.selectedProvinceId === 16
test('clicking outside the map closes the province panel', ...)          // onProvinceClick(null)
test('Esc closes the side panel, then the province panel, then opens the menu', ...)
test('the menu blocks the map and every other action', ...)           // after Esc: mapProps.inputBlocked; press('panel.economy') → no side panel; click 'Economy (E)' → none; press('menu.escape') closes
test('Resume closes the menu; Exit Game quits', ...)                    // api.calls toEqual(['quit'])
test('F11 toggles fullscreen, but not while the menu is open', ...)    // calls ['fullscreen'] once
test('F2 switches the map to terrain and presses the Terrain button', ...) // mapProps.mapMode; aria-pressed
test('Space changes the speed display', ...)                            // 'Paused · x1' → 'x1'
```

- [ ] **Step 2: Write the failing e2e tests**

Keep the 1a launch tests (the "placeholder heading" check becomes: the top bar shows `1 January 149`), the 1b
wheel and hold-D tests, and the 1c capital and F2/F1 tests, reading the province panel and the map-mode
buttons' `aria-pressed` instead of the overlay. Replace the 1b "letter hotkey" test with "E opens and closes
the Economy panel". The 1c "click outside" test checks the province panel closes. New `layout.spec.ts`:

```ts
test('Esc opens the game menu and Resume closes it', ...)
test('the game menu blocks hotkeys: E does nothing until it closes', ...)
test('Exit Game quits the app', ...)                // resolve on app.on('close') within 5 s
test('F11 toggles window fullscreen', ...)           // expect.poll(BrowserWindow.isFullScreen()) true, then false
test('after clicking a bar button, Space only toggles pause', async () => {
  await page.getByTitle('Economy (E)').click()
  await page.keyboard.press('Space')
  await expect(page.getByTestId('speed-display')).toHaveText('x1')
  await expect(page.getByTestId('side-panel')).toBeVisible()
})
test('a click inside the side panel does not change the selection', ...) // select capital, open Economy, click the panel's middle: province panel still shows the capital
test('at 1280 x 720 every bar button is on screen', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1280, 720))
  // wait for innerWidth to change; for every button in the top and bottom bars, its boundingBox lies inside the viewport
})
```

- [ ] **Step 3: Run them to verify they fail**

Run: `pnpm exec vitest run src/ui/App.test.tsx; pnpm build:e2e && pnpm test:e2e`
Expected: unit FAIL (App has no `windowApi` / `MapComponent` props); e2e FAIL on the new and rewritten tests.

- [ ] **Step 4: Implement**

Rewrite `App` and `MapView` per the Interfaces, delete `DebugOverlay.tsx`, and replace the overlay CSS with
the layout.

- [ ] **Step 5: Update the docs**

- `docs/design/17-ui-controls.md`, Main map view: add the side-panel and province-panel placement, the Esc order,
  the modal game menu, and that every tooltip shows the button's hotkey (all as built in Phase 1).
- `docs/design/18-tech-workflow.md`: e2e tests run against an `e2e` build (`pnpm build:e2e`) that exposes the camera
  through a test-only hook; the production build has none.

- [ ] **Step 6: Verify**

Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`
Expected: all pass; about 20 e2e tests.

Check by hand in `pnpm dev` (scripted through Playwright with screenshots where possible), and record each in
the ledger:
- The layout matches the spec sketch: resources across the top, date and speed on the right, panel buttons
  and map modes along the bottom.
- Tooltips appear on hover, including on disabled buttons.
- The map is dimmed behind the game menu.
- At 1280 x 720 nothing overlaps or wraps badly.
- For the developer, with a real keyboard: in fullscreen (F11), Esc opens the game menu and the window stays
  fullscreen.

- [ ] **Step 7: Commit** `feat: lay out the main screen with panels and the game menu`

- [ ] **Step 8: Ask the developer, then push and open the PR**

Ask before pushing. On yes: push `phase-1/1d-layout` and open a PR to `master` titled `Phase 1d: screen
layout, panels, game menu and end-to-end tests`. The body says what to try, ends with the Claude Code
attribution line. Expected: `check` passes.

---

## Self-review notes

- **Spec coverage (1d row, Screen layout, Testing UI and App rows, Completion criteria 5, 7, 9):**
  - Top bar, bottom bar, tooltips with hotkeys: Task 5. Side panels, province panel, game menu: Task 6.
    Wiring, Esc order, modal blocking, clicks outside the map: Tasks 1, 2, 7.
  - F11 fullscreen and Exit Game: Task 3 (main side), Task 7 (wiring and e2e).
  - The test-only camera hook "enabled only in test builds": Task 4.
  - Spec e2e list (launch, E opens/closes Economy, Esc opens the menu, wheel zoom, clicking a province shows
    its name): Task 7. UI unit tests (panel open/close/replace, Esc order, menu blocks input, speed limits,
    tooltips): Tasks 1, 5, 6, 7.
  - Docs matching what was built (criterion 9): Task 7 Step 5.
- **My calls:** the game starts paused at speed 1, and 1-5 don't unpause (Phase 3 makes speed real); the pause
  button reads Play/Pause; `aria-disabled` instead of `disabled` so tooltips show; window fullscreen through a
  preload instead of browser fullscreen (Esc); the e2e build mode for the hook; Testing Library without
  `user-event` (`fireEvent` is enough here).
- **From the 1c review:** the stale left press after a chorded release (Task 2) and hover through panels
  (Task 7) are fixed here.
