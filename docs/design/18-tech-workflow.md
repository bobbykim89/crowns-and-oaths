# Tech and Workflow

## Platform

- **Targets:** Windows, Mac and Linux desktop. A Steam release is wanted if possible.
- **Stack (decided 2026-11-30):** a TypeScript desktop app, chosen over Godot 4 so the human developer can
  review every PR in a language they read fluently.

| Part | Technology | Role |
|---|---|---|
| Language | **TypeScript** | All game code |
| Game rules | Plain TypeScript, no rendering | Daily tick simulation: economy, war, diplomacy, AI. Seeded dice so a game replays exactly. |
| Map | **PixiJS** | 2D map: clickable provinces, borders, zoom and pan, unit markers |
| UI | **React** | Panels, tables, tooltips, menus |
| Desktop shell | **Electron** | Packages the game for Windows, Mac and Linux. Bundles Chromium, so rendering is the same everywhere. |
| Steam | **steamworks.js** | Steam achievements, overlay and cloud saves, if the game is released there |
| Unit tests | **Vitest** | Game-rule tests, run headless in CI |
| End-to-end tests | **Playwright** | A few click-through tests of the packaged app |

End-to-end tests run against an **e2e build** (`pnpm build:e2e`), which exposes the camera's center and zoom
through a test-only hook so tests can check navigation without reading pixels. The production build has no
such hook.

```mermaid
flowchart LR
    Data[Content data files] --> Sim[Game rules: simulation core]
    Sim -->|game state| Map[PixiJS map]
    Sim -->|game state| UI[React UI]
    Map -->|player clicks| Cmd[Player commands]
    UI -->|player actions| Cmd
    Cmd --> Sim
    Shell[Electron shell] --- Map
    Shell --- UI
```

- **The game rules never import the map, UI or Electron code.** Everything the player does reaches the
  simulation as a command, so the rules can be tested without a window.
- **Project layout** (accepted 2026-12-01): `src/sim/` (game rules), `src/render/` (PixiJS map),
  `src/ui/` (React), `src/input/` (camera, input, key bindings), `src/data/` (schemas and data files),
  `src/app/` (Electron). A lint rule stops `src/sim/` from importing the others.
- **Tooling** (accepted 2026-12-01): electron-vite for builds, electron-builder for packaging, **pnpm** (the developer's preference, 2026-12-01), Node 24
  LTS, TypeScript strict mode, Zod for data schemas, ESLint and Prettier.
- **Wiki** (Phase 2, 2026-12-01): MiniSearch for search and `marked` to read article Markdown, which our
  own code turns into React elements. Articles live in `content/base/wiki/en/` (moved there in Phase 4a).
- **Map camera:** written in-house as plain, unit-tested TypeScript rather than using the pixi-viewport
  add-on, so every behavior is reviewable and tested (decided 2026-12-01).
- **Electron vs Tauri:** Tauri gives smaller downloads but uses each system's own web engine, which can render
  WebGL inconsistently on Linux, and its Steam support is less mature. Electron's cost is a download of
  about 100 MB.
- **Game state and time** (Phase 3, 2026-12-02): `src/sim/` holds the game state as plain data (today's
  day number and the dice state), advanced by `advanceDay` one day at a time. The dice are a seeded sfc32
  generator kept in the state, so a game replays exactly; `Math.random` is banned in `src/sim/` by lint.
  The rules take their data as arguments. Game data such as the calendar and speeds are JSON files, checked by
  Zod; since Phase 4a they live in `content/base/common/`. A clock outside the rules (`src/ui/game-clock.ts`) turns real time into
  whole days at fixed speeds.
- **Making the game rules faster, if they get slow** (Proposed, 2026-12-02). The rules run in the game
  window, beside the map, and are fast enough for now. If days become slow (AI, battles), the steps are, in
  order, each only after measuring:
  1. **Do less work per day:** spread AI thinking across days, cache paths, and run some work monthly.
  2. **Move the rules to a background thread** (a Web Worker), so the map stays smooth however long a day
     takes. Several workers can think for different AI countries at once. The Phase 3 design keeps the
     rules behind one small interface so this touches only that interface.
  3. **Rust compiled to WebAssembly for the measured hot spots only**, such as pathfinding, battles or trade
     flow, not a port of the whole simulation. Passing object-rich state between TypeScript and WebAssembly
     is slow, so this pays off only for work on flat number arrays. It also adds a second language to
     review, so it needs the developer's agreement first.

  Two cheap choices keep step 3 open: the rules work with **numbers for IDs** (see
  [IDs](19-modding-content-localization.md#ids-proposed)), and game quantities such as gold are kept as
  **fixed-point whole numbers** (for example thousandths) rather than fractions, so results are identical in
  TypeScript and Rust, replays and saves stay exact, and displayed numbers don't drift. Fixed-point is for
  the Phase 5 economy spec to settle.
- **Modular design:** more factions and content will be added in later updates, so game data (factions,
  units, buildings, events, research) should be data-driven and separate from engine code wherever possible.
- **Single player** only. No multiplayer is planned.
- **Code style:** object-oriented style is encouraged where it helps the code base scale, without forcing it
  where it doesn't fit.

## Agentic development workflow

```mermaid
flowchart TD
    Docs[Design docs in docs/design/] --> Phases[Split the work into phases with completion criteria]
    Phases --> Spec[Claude Code writes the spec for the phase]
    Spec --> Plan[Claude Code writes the implementation plan]
    Plan --> TDD[Implement with TDD]
    TDD --> NeedAsset{Graphic asset needed?}
    NeedAsset -- yes --> Gen[Ping asset generator with a description]
    Gen --> Verify{Claude Code checks the result}
    Verify -- not good enough --> Gen
    Verify -- good --> TDD
    NeedAsset -- no --> Ask{Ask human: open PR?}
    Ask -- yes --> PR[Open PR]
    PR --> CI[CI: tests, lint, code quality]
    PR --> Review[Codex reviews the PR]
    Review --> Triage[Claude Code triages comments: fix or discard]
    CI --> Merge[Merge to master through the PR]
    Triage --> Merge
```

- **Agent rules:** `AGENTS.md` at the repository root holds the rules and conventions every coding agent
  follows, Claude Code and Codex alike. `CLAUDE.md` imports it and adds what only Claude Code needs.
- **Phases:** development is split into phases, each with documented criteria. Phases are completed one at
  a time.
- **TDD:** implementation is test-driven.
- **Claude Code** writes the code base. For each phase it writes a spec and an implementation plan, then
  implements them.
- **AI provider for assets and reviews:** OpenAI (decided 2026-12-01; the developer already has a Codex
  subscription).
- **Asset generator:** image assets are made by OpenAI's GPT Image model. Claude Code sends instructions
  describing the asset. The generator returns a file path, and Claude Code decides whether to accept it or
  ask for another attempt. Simple flat art (flags, icons, UI frames) can instead be SVG written in code.
  How Claude Code reaches the generator (an MCP server or a script using an API key) is decided in the
  first phase that needs assets.
- **PR review:** OpenAI Codex reviews each PR automatically when it is opened (turned on 2026-12-02), and
  again when someone comments `@codex review`, and leaves suggestions. It follows the
  "Review guidelines" section of `AGENTS.md`. Claude Code checks each suggestion against the code, then
  fixes it or replies on the PR with the reason it declines.
- **Human gate:** before opening a PR, the AI asks the human developer whether to go ahead.

## Repository rules

- CI runs tests, linting and code-quality checks.
- **Branch protection** on `master`: nobody, human or AI, can force-push to it. Every change reaches master
  through a PR.

Game data is JSON checked by Zod schemas, so new content needs no code changes and bad data fails a test.
Since Phase 4a (2026-12-02) it lives in the base game's content pack, `content/base/`, which ships beside
the app rather than inside it. At startup the main process reads the pack's text files and hands them to the
window through the preload bridge (the window can't read the disk). Plain TypeScript in
`src/data/content/` checks every file, checks the rules that span files, and assembles the game's data; any
problem stops the game at an error screen listing each one as `file: field: message`. Visible text comes
from English YAML through localization keys. See
[Modding, Content and Localization](19-modding-content-localization.md).

Saves (Phase 14b) live in `saves/` in Electron's user-data folder, kept by the main process
(`src/app/main/save-store.ts`). The window reaches them through the preload bridge `window.gameSaves`
(list, write, read and remove, by file name only), and `src/data/saves/` checks a save's header with Zod and
decodes its state. Each renderer build is stamped with the game version from `package.json` and a build ID: the
first 12 characters of the git commit in production builds (or `CROWNS_BUILD_ID` when set), and `test` in
development, test and e2e builds. A save records both and the base pack's version, and loads only in a game that
matches all three. e2e launches point the user-data folder at a new temporary folder through
`CROWNS_USER_DATA_DIR`. Because development builds all stamp `test`, a play-test's saves load across phases, so
loading fills in any field added to the state since the save was made, and adds up each country's research
bonuses and unlocks again from its finished projects, so a project whose effects have changed gives its new ones
at once.

Should a day ever throw while playing (a bug), the clock stops on that day, logs the error to the console and
shows it with its stack in a dialog. Closing the dialog leaves the game paused, and it can still be saved;
unpausing tries the day again.

Settings (Phase 14c) live in `settings.json` in the same user-data folder, kept by the main process
(`src/app/main/settings-store.ts`). The window reaches the file through the preload bridge
`window.gameSettings`: `read` gives the file as it is, and `change` merges a patch over it, written to a `.tmp`
file and renamed, one write at a time. `src/data/settings/` checks it field by field with Zod, so a damaged
field takes its default and the rest are kept, and a missing or damaged file means the defaults. The player's
keys are stored as their changes over the bindings table. The window is fullscreen's one source of truth: the
main process opens the window fullscreen when the file says so, and on every enter or leave of fullscreen
(F11, the Settings toggle or the window manager) records it in the file and tells the window through
`window.gameWindow.onFullscreenChange`. The keyboard layout comes from Chromium's
`navigator.keyboard.getLayoutMap()`, read once at startup; without it, key names are QWERTY's.

The map's shapes come from a painted image, `map/provinces.png` (Phase 4b). The loader decodes it with
exact colors (fast-png, no color management), gives each pixel its province, and traces each border once,
simplified and shared by both neighbors, so the PixiJS renderer draws outlines that always meet. Clicking a
province reads the pixel grid, so it's exact whatever the drawn outline.

## Steam release (optional)

> **Proposed:** a Steam release needs a Steamworks partner account, a one-time fee of US$100 per game, a
> store page, and Valve's review of the build and the store page before launch. steamworks.js connects the
> Electron app to Steam. None of this blocks development; it can be added in a late phase.
