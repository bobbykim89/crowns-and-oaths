# Phase 1: App Frame and Map Navigation (Design)

Date: 2026-12-01. Status: approved 2026-12-01.
Roadmap: [Phase 1](../../design/roadmap.md). Source docs: [UI and Controls](../../design/17-ui-controls.md),
[Tech and Workflow](../../design/18-tech-workflow.md).

## Intent

The developer wants the first playable build to answer two questions before any game rules exist:

1. **Where does everything sit?** The main screen's layout: top bar, map, bottom panel bar, side panels,
   and which hotkey opens what. Plain placeholder styling is fine; the point is placement, not looks.
2. **Does moving around the map feel right?** Edge-scrolling, dragging, keyboard panning and zooming on a
   placeholder map.

The developer reviews every PR and judges each phase by playing it, so the build must run as a real desktop
app, and the code must stay small and readable.

This phase also lays the foundation every later phase builds on: the repository, CI, packaging, the
project layout, the input and hotkey system, and the province data format.

## Goals

- An Electron app that runs on **Windows, Mac and Linux** and opens straight into the main map view.
- The **main map view layout** from [UI and Controls](../../design/17-ui-controls.md#main-map-view), with
  placeholder values.
- A **placeholder map** in the real province data format.
- **Map navigation**: edge-scrolling, drag, arrow keys and W A S D, wheel zoom, keyboard zoom.
- **Province selection** by left click.
- **Every hotkey** from the controls doc bound through one bindings table. Every button shows its hotkey in a
  tooltip.
- **Repository foundation**: tooling, lint rules, tests, CI, packaging builds for all three systems.

## Non-goals

- No game rules: no simulation, no clock ticking, no resources changing. The date and speed controls show
  state only.
- No real art, real map, sound or music.
- No saving, loading, settings screen, key-rebinding screen, title screen or faction select (Phase 14).
- No in-game wiki (Phase 2). The Wiki button exists and opens an empty panel frame.
- No localization. English only.
- No code signing, auto-update or Steam.
- No special handling for touch screens. Trackpads work through ordinary wheel and drag events only (see
  [Known limitations](#known-limitations)).

## Anti-goals

These would make the phase a failure even if every checkbox were ticked:

- **Navigation that feels sluggish, jumpy or unpredictable**: zoom that drifts away from the cursor,
  scrolling speed that changes with zoom level or frame rate, a map that can be lost off-screen.
- **Hotkeys that fire while typing** in a text field (the wiki search box arrives in Phase 2).
- **Game-rule code that depends on rendering, React or Electron.** The rule boundary must hold from day one,
  even though this phase has almost no rule code.
- **Code that is hard to review**: large generated blobs, clever abstractions, or untested camera maths.

## Constraints

- Stack (decided): TypeScript, PixiJS for the map, React for the UI, Electron for packaging, Vitest for unit
  tests, Playwright for end-to-end tests. See [Tech and Workflow](../../design/18-tech-workflow.md).
- Repository: `github.com/bobbykim89/crowns-and-oaths`, default branch `master`, protected (PRs required, no
  force-push). Code name `crowns-and-oaths`.
- The developer is a TypeScript and Python engineer who reviews every PR.
- Electron security baseline: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, no remote
  content loaded.

## Approaches considered

| Approach | Trade-off | Chosen? |
|---|---|---|
| **A. pixi-viewport** add-on for the camera | Drag, wheel zoom, edge limits and edge-scrolling built in. But the camera lives in a library our tests can't see into, its options are fiddly to tune together, and it ties us to its PixiJS release schedule. | No |
| **B. Our own camera module** | A few hundred lines to write. In return: pure maths fully unit-tested, every line reviewable, tuning is a one-line change. | **Yes** (developer's choice) |

## Design

### Project layout

```
crowns-and-oaths/
  src/
    sim/        game rules: plain TypeScript, no imports from render/, ui/, app/ or any DOM/Electron API
    render/     PixiJS map renderer
    ui/         React components (top bar, bottom bar, panels, menus)
    input/      camera, input handling, key bindings (plain TypeScript, unit-tested)
    data/       data schemas and data files (placeholder map, key bindings)
    app/        Electron main and preload processes
  tests/e2e/    Playwright tests against the built Electron app
  scripts/      one-off scripts (placeholder map generator)
  docs/         design docs (already exists)
```

- An **ESLint import-boundary rule** enforces that `src/sim/` imports nothing from `render/`, `ui/`, `input/`
  or `app/`, and nothing DOM or Electron. A lint test proves the rule fires.
- `src/input/` holds the camera and input logic as plain TypeScript with no PixiJS or React imports, so it can
  be unit-tested without a window.

### Tooling *(Claude's call, accepted 2026-12-01)*

- **electron-vite** for development and builds, **electron-builder** for packaging.
- **pnpm** as the package manager (developer's preference, changed from npm 2026-12-01), Node **24 LTS**,
  TypeScript in strict mode.
- **PixiJS v8**, **React 19**, the current stable **Electron**. Exact versions are pinned when planning.
- **Zod** for data schemas.
- **ESLint** and **Prettier**.

### Main window

- Opens at **1600 x 900**, resizable, minimum **1280 x 720**. **F11** toggles fullscreen.
- The window title is "Crowns and Oaths".
- Opens straight into the main map view, with no title screen yet.

### Screen layout

```
+----------------------------------------------------------------------------------------+
| Gold 0 (+0) | Food 0 (+0) | Minerals 0 | Equip 0 | Goods 0 | Lux 0 | Manpower 0 | Stab 50 |
| [Faction meter: placeholder 50]                         1 Jan 149  [||] [>] x1 ...   |
+------------------+---------------------------------------------------+-----------------+
| Province panel   |                                                   |  Side panel     |
| (left, when a    |                     MAP                           |  (right, when   |
|  province is     |                                                   |   one is open)  |
|  selected)       |                                                   |                 |
+------------------+---------------------------------------------------+-----------------+
| [E]conomy [G]overnment [F]oreign [T]rade [M]ilitary [N]avy [R]esearch [C]ecisions [H]Wiki |
|                                       Map modes: [F1] [F2] [F3] [F4] [F5] [F6]          |
+----------------------------------------------------------------------------------------+
```

- **Top bar**: every resource from the controls doc with a placeholder value and monthly change, stability,
  a placeholder faction meter, the date (fixed at **1 January 149**), and the speed controls: a pause
  button, a speed display, and speed-up and slow-down buttons.
- **Bottom bar**: one button per panel (Economy, Government, Diplomacy, Trade, Military, Navy, Research,
  Decisions, Wiki) and the six map-mode buttons.
- **Side panels** open on the **right**, over the map. Only one is open at a time. Each shows its title and
  "Coming in Phase N" (the phase from the [Roadmap](../../design/roadmap.md)). Pressing its key or button again
  closes it; opening another replaces it.
- **Province panel** opens on the **left** when a province or sea zone is selected. It shows the name, ID,
  terrain and placeholder owner ("Sea zone" for sea). Clicking outside the map or pressing Esc closes it.
- **Game menu** (Esc when nothing is open): a centered frame with Resume, Save, Load, Settings and Exit Game.
  Resume closes it and Exit Game quits the app. The others are visible but disabled with a "Coming in
  Phase 14" tooltip. The menu is **modal** *(Claude's call)*: while it's open, map movement, edge-scrolling,
  zoom, map clicks and every hotkey except Esc are blocked, and the map is dimmed behind it.
- **Esc order** *(Claude's call)*: each press closes one thing, in this order: the game menu if open, else the
  side panel, else the province panel, else it opens the game menu.
- **Tooltips**: every button shows its name and hotkey, for example "Economy (E)".
- The UI is plain: system fonts, neutral colors, simple borders. No art.

### Placeholder map

- Uses the **real province data format** so the real map later is a data swap, not a code change.
- About **40 land provinces and 12 sea zones** on a map of **4096 x 2048** world units, with two or three land
  masses so sea and coastlines exist. **Sea zones together cover all water** inside the map rectangle, so every
  point on the map belongs to exactly one province or sea zone *(Claude's call)*.
- Owned by five placeholder realms named **Test Realm A to E**, each with a color. Real faction names are
  not used, so nobody mistakes the placeholder for the real map.
- Produced once by `scripts/generate-placeholder-map.ts` (seeded, so it is reproducible) and committed as a
  JSON data file. The game loads the JSON, not the script.

**Province data format** (validated by a Zod schema at load and in a test):

| Field | Type | Meaning |
|---|---|---|
| `id` | integer | Unique ID |
| `name` | string | Display name |
| `kind` | `"land"` or `"sea"` | Land province or sea zone |
| `terrain` | string | Terrain type (placeholder values: plains, forest, hills, mountains, sea) |
| `owner` | string or null | Realm ID; `null` for sea and unowned land |
| `polygon` | array of `[x, y]` | Outline in world units, as a closed polygon |
| `neighbors` | array of integers | IDs of bordering provinces and sea zones |

The map file also has `width`, `height` and a `capitalProvinceId` used by the Home key.

Validation rules, each with a test: IDs are unique, every neighbor ID exists, neighbors are symmetric (if A
lists B, B lists A), every polygon has at least three points, and sea zones have no owner.

### Rendering

- PixiJS draws each province as a filled polygon with a border line. The map-mode decides the fill color.
- **Map modes**: **F1 Political** colors by owner (sea in blue). **F2 Terrain** colors by terrain. **F3-F6**
  (trade routes, naval dominance, relationship, stability) appear as disabled buttons with a "Coming in a
  later phase" tooltip, and their hotkeys do nothing.
- **Hover** brightens the province under the cursor. **Selection** draws a thick highlight outline.
- The renderer reads the camera every frame and applies it as one transform; it holds no camera state of its
  own.

### Camera *(src/input/, plain TypeScript)*

The camera has a **center** (world units) and a **zoom** (screen pixels per world unit). All movement is
**frame-rate independent** (scaled by elapsed time) and **constant in screen space** (the map moves the same
number of screen pixels per second at every zoom level).

| Behavior | Rule (all numbers are tuning values) |
|---|---|
| Zoom limits | Minimum zoom: the whole map fits in the view. Maximum zoom: 4 screen pixels per world unit. |
| Wheel zoom | Each wheel notch multiplies zoom by 1.15. Zooms **toward the cursor**: the world point under the cursor stays under the cursor. Wheel delta is scaled, so smooth-scrolling devices zoom smoothly. |
| Keyboard zoom | + / - and Page Up / Page Down zoom toward the **screen center**. A **tap** zooms one step (1.15x, the same as a wheel notch). **Holding** the key for more than 250 ms then continues smoothly at 2x per second *(Claude's call)*. |
| Keyboard pan | Arrows and W A S D pan at 900 screen pixels per second. Two keys at once pan diagonally at the same speed (the direction is normalized). |
| Edge-scrolling | When the cursor is within **12 screen pixels** of a window edge, pan toward that edge at 900 screen pixels per second; corners pan diagonally. Only while the window has focus and the cursor is inside it. Off while dragging. |
| Drag | Holding the **middle or right** button and moving pans the map 1:1 with the cursor. Left button never drags. A right-button press that moves less than 4 pixels is not a drag; it's reserved for future context actions and does nothing yet. |
| Map limits | The view can't move past the map's edges. When zoomed out so the map is smaller than the view along an axis, the map is centered on that axis. |
| Home | Centers the camera on the placeholder capital, keeping the current zoom. |
| Window resize | Keeps the same center and zoom, then re-applies the limits. |

### Input and key bindings *(src/input/)*

- **One bindings table** (a data file) maps each **action ID** to its keys. Input handlers dispatch actions;
  UI and camera react to actions. Nothing else reads raw keys. Phase 14 adds a rebinding screen on top of
  this table.
- Two kinds of action: **press** actions fire once (open a panel, pause) and **hold** actions run while held
  (pan). Keyboard zoom is both: one step on press, continuous after 250 ms of holding.
- **Map movement keys match the physical key position** (`KeyboardEvent.code`), so W A S D sits under the
  same fingers on any keyboard layout. **Menu shortcuts match the letter** (`KeyboardEvent.key`), so E
  stays "Economy" on any layout. **Digits 1-5 match the physical key** (`Digit1`-`Digit5`), so AZERTY doesn't
  need Shift.
- **One keystroke triggers at most one action** *(Claude's call)*. If a keystroke matches a physical-position
  binding (movement, digits), that wins and letter matching is skipped. So on Dvorak, the key under the
  left-hand "D" position pans right and doesn't also open Economy.
- `+` also accepts `=` and the numpad `+`; `-` also accepts the numpad `-`. `>` and `<` also accept `.` and
  `,` without Shift.
- **No hotkeys fire while a text field has focus.** Phase 1 has no text fields, but the rule and its test exist
  now for the wiki search box.
- A test checks that **no key is bound to two actions** in the default (QWERTY) table, which catches clashes
  like the old D conflict. A dispatcher test checks the one-action-per-keystroke priority rule with a
  non-QWERTY example.
- Held keys are released when the window loses focus, so the map never keeps scrolling after Alt+Tab.

Bindings in Phase 1 (from [UI and Controls](../../design/17-ui-controls.md#hotkeys)):

| Action | Keys | Phase 1 effect |
|---|---|---|
| Pan | Arrows, W A S D | Moves the map |
| Zoom in / out | + / -, Page Up / Page Down | Zooms the map |
| Pause | Space | Toggles the pause display |
| Set speed | 1-5 | Sets the speed display |
| Speed up / down | > / < | Changes the speed display, within 1-5 |
| Panels | E, G, F, T, M, N, R, C, H | Opens or closes the empty panel frame |
| Map modes | F1-F6 | F1 and F2 switch modes; F3-F6 do nothing |
| Close / menu | Esc | Closes the open panel or province panel; if none, toggles the game menu |
| Quick save | Ctrl+S | Bound, no effect yet |
| Jump to capital | Home | Centers on the placeholder capital |
| Fullscreen | F11 | Toggles fullscreen |

### Province picking

- Picking is done in plain TypeScript, not with PixiJS events: convert the cursor to world coordinates
  through the camera, then run a point-in-polygon test, using a bounding-box check first.
- Left click selects the province or sea zone under the cursor; the panel shows "Sea zone" for sea. Clicking
  outside the map rectangle clears the selection.

### Testing

| Layer | Tool | What is tested |
|---|---|---|
| Camera | Vitest | Zoom limits; zoom-toward-point keeps the point fixed; pan speed is the same at different zooms and frame rates; map limits and centering; resize; Home |
| Input | Vitest | Keys map to the right actions; tap vs hold zoom; physical vs letter matching; alternate keys (=, numpad, . and ,); no duplicate bindings; no hotkeys while a text field has focus; held keys release on blur; edge-scroll direction from cursor position; drag threshold |
| Map data | Vitest | Schema validation and every validation rule above, against the placeholder map file |
| Picking | Vitest | Point-in-polygon including edges and concave shapes; picking through a zoomed and panned camera |
| UI | Vitest + Testing Library | Panel open, close and replace; Esc order as listed; the game menu blocks other input; speed display and its limits; tooltips show hotkeys |
| Boundary | Vitest running ESLint | A file in `src/sim/` importing from `src/render/` fails the lint rule |
| App | Playwright (Electron) | The app launches into the main view; E opens and closes the Economy panel; Esc opens the game menu; the wheel changes zoom; clicking a province shows its name |

The camera's center and zoom are exposed through a test-only hook (enabled only in test builds), so
end-to-end tests can check navigation without reading pixels.

### CI *(GitHub Actions)*

- **On every PR and push to master** (Linux): install, lint, type-check, unit tests, build, then Playwright
  end-to-end tests under a virtual display.
- **Packaging** (Windows, Mac and Linux in a matrix) on pushes to master and on manual trigger: electron-builder
  makes **unsigned** builds and uploads them as workflow artifacts. The repository is public, so CI time on all
  three systems is free.
  - **Linux (AppImage)** is the primary build: the developer play-tests on Linux.
  - **Windows (portable .exe)** and **Mac (.zip)** are built so packaging can't silently break, but aren't
    play-tested in Phase 1. Signing and installers come in Phase 15.
- After the first CI run succeeds, the PR checks become **required** in master's branch protection.

### Performance target

- A steady **60 frames per second** while panning and zooming the placeholder map on a typical laptop.
- The renderer must not rebuild province shapes every frame. Shapes are built once and only recolored when the
  map mode or hover changes, so the real ~300-province map won't need a rewrite.

### Known limitations

- **Mac trackpads**: a two-finger swipe arrives as wheel events, so it **zooms** instead of panning. Telling a
  trackpad from a mouse wheel is unreliable, so this is left for later tuning. Dragging with a two-finger
  click works.
- The edge-scroll zone covers the top and bottom bars, so pushing the cursor to the very edge while aiming for
  a button scrolls the map. That's standard in strategy games; a settings toggle comes in Phase 14.

## Delivery: four PRs

Phase 1 ships as **four PRs, reviewed and merged in order** (developer's choice). Each has green CI and leaves
the app in a working state. The docs PR with this spec and the roadmap merges first.

| PR | Contents | What the developer can try |
|---|---|---|
| 1a | Project setup, Electron window, lint and the import-boundary rule, Vitest, CI, packaging | `pnpm dev` opens an empty window; CI and the Linux build work |
| 1b | Camera, input, key bindings (plain TypeScript, unit-tested) | Mostly tests; a debug square on a canvas can be panned and zoomed |
| 1c | Map data format, placeholder map generator and file, renderer, map modes, province picking | Move around, zoom and click the placeholder map |
| 1d | Screen layout, panels, province panel, game menu, tooltips, end-to-end tests | The full Phase 1 build |

PR checks become required in branch protection after PR 1a's CI first passes.

## Completion criteria

1. `pnpm dev` opens the app on the developer's machine into the main map view.
2. CI is green on each of the four PRs: lint, type-check, unit tests, build, and end-to-end tests from 1d.
3. The packaging job produces Linux, Windows and Mac builds as downloadable artifacts, and the Linux AppImage
   runs on the developer's machine.
4. Every behavior in the camera table works and has a unit test.
5. Every binding in the bindings table works as listed, and every button's tooltip shows its hotkey.
6. The placeholder map loads from JSON, passes validation, and shows two working map modes.
7. Clicking a province shows its details in the province panel.
8. The import-boundary rule is in place and tested.
9. [UI and Controls](../../design/17-ui-controls.md) and [Tech and Workflow](../../design/18-tech-workflow.md) match what was
   built.
10. The developer has play-tested navigation and layout on Linux and merged all four PRs.

## Left to the builder

- Exact component structure, file names inside each folder, and styling details.
- How the placeholder map generator shapes provinces (for example, Voronoi cells clipped to land masses), as
  long as the output passes validation and looks like plausible provinces.
- Exact package versions, pinned at planning time.
- Whether React state uses a small store library or plain React state, as long as the action dispatch stays
  the single entry point for input.
