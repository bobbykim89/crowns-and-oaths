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
- **Map camera:** written in-house as plain, unit-tested TypeScript rather than using the pixi-viewport
  add-on, so every behavior is reviewable and tested (decided 2026-12-01).
- **Electron vs Tauri:** Tauri gives smaller downloads but uses each system's own web engine, which can render
  WebGL inconsistently on Linux, and its Steam support is less mature. Electron's cost is a download of
  about 100 MB.
- **Modular design:** more factions and content will be added in later updates, so game data (factions,
  units, buildings, events, research) should be data-driven and separate from engine code wherever possible.
- **Single player** only. No multiplayer is planned.
- **Code style:** object-oriented style is encouraged where it helps the code base scale, without forcing it
  where it doesn't fit.

## Agentic development workflow

```mermaid
flowchart TD
    Docs[Design docs in docs/] --> Phases[Split the work into phases with completion criteria]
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
    PR --> Review[Asset generator model reviews the PR]
    Review --> Triage[Claude Code triages comments: fix or discard]
    CI --> Merge[Merge to master through the PR]
    Triage --> Merge
```

- **Overview docs:** a high-level document of rules to follow, coding styles and conventions.
- **Phases:** development is split into phases, each with documented criteria. Phases are completed one at
  a time.
- **TDD:** implementation is test-driven.
- **Claude Code** writes the code base. For each phase it writes a spec and an implementation plan, then
  implements them.
- **Asset generator:** image assets are made by an image-generation AI (GPT, Gemini, or similar). Claude
  Code sends instructions describing the asset. The generator returns a file path, and Claude Code decides
  whether to accept it or ask for another attempt.
- **PR review:** the asset generator model also reviews each PR and leaves suggestions. Claude Code reads
  them and decides whether each one needs a fix or is noise.
- **Human gate:** before opening a PR, the AI asks the human developer whether to go ahead.

## Repository rules

- CI runs tests, linting and code-quality checks.
- **Branch protection** on `master`: nobody, human or AI, can force-push to it. Every change reaches master
  through a PR.

> **Proposed:** keep game data (units, buildings, traits, events) in **JSON** files checked by a schema
> (for example Zod), so new content can be added without code changes and bad data fails a test.

Map data already works this way: `src/data/maps/placeholder-map.json` is checked by the Zod schema in
`src/data/map-schema.ts` (decided in the Phase 1 spec).

## Steam release (optional)

> **Proposed:** a Steam release needs a Steamworks partner account, a one-time fee of US$100 per game, a
> store page, and Valve's review of the build and the store page before launch. steamworks.js connects the
> Electron app to Steam. None of this blocks development; it can be added in a late phase.
