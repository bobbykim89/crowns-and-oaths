# Crowns and Oaths

A single-player grand strategy game (an "EU4-lite" fantasy sandbox) built as an Electron desktop app with
TypeScript, PixiJS and React. The human developer reviews every PR and play-tests on Linux.

## Where things are

- **Design docs:** `docs/design/`, indexed in `docs/design/README.md`. Read the doc for a system before
  changing it. Unmarked text is decided; text marked `(Proposed)` still awaits the developer's approval.
- **Game content:** `content/base/`, the base game's content pack: data (`common/`, `map/`), the 149
  scenario (`scenarios/149/`), English text (`localization/en/*.yaml`) and the wiki (`wiki/en/*.md`, one
  article per file). The main process reads it at startup; `src/data/content/` checks it with Zod and
  assembles it. A phase that adds a system adds its wiki articles; the base-pack test checks every link and
  placeholder.
- **Phase specs and plans:** `docs/superpowers/specs/` and `docs/superpowers/plans/`. Work follows
  `docs/design/roadmap.md`, one phase at a time.
- **Architecture, project layout and tooling decisions:** `docs/design/18-tech-workflow.md`.

## Commands

Use pnpm; scripts are in `package.json`. CI's required `check` job runs `format:check`, `lint`,
`typecheck`, `test`, `build`, `build:e2e` and `test:e2e`, so a change is ready when all of them pass.
`pnpm test:e2e` runs against `out/` as built by `pnpm build:e2e`; build that first.
On Linux, `pnpm test:e2e:hidden` runs the same tests on a virtual screen (needs `xvfb`), so their windows don't open
over the developer's work: use it for every local run.

## Rules

- **Git:** `master` is protected. Every change reaches it through a PR with a green `check`. Work on a
  branch named for the work (`phase-2/<slug>`, `docs/<slug>`). Ask the developer before pushing, opening a
  PR or changing repository settings.
- **TDD:** write the failing test first and watch it fail, then make it pass. A bug fix starts with a test
  that reproduces the bug.
- **Game rules stay headless:** `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/` or
  `src/app/` (a lint rule enforces this). Game rules take the data they need as arguments and never call
  `Math.random`; use the dice in `src/sim/dice.ts`. Player actions will reach the simulation as commands
  (from Phase 5).
- **Data is JSON checked by Zod schemas** in `src/data/content/`, so content changes need no code changes.
- **Visible text goes through localization keys:** never write a string the player reads into code or data.
  Add it to `content/base/localization/en/` and name its key in `src/ui/text-keys.ts`; a test checks that
  English has every key the code asks for. The exceptions are key names (from the keyboard layout) and the
  loading and error screens, which show before the text loads.

## Gotchas

- Zod runs with `z.config({ jitless: true })`, set in `src/data/zod.ts`; import `z` from there, never from `zod`: the renderer's Content Security
  Policy forbids `eval`, which Zod's JIT probes for.
- The map is edited by hand. Its JSON files in `content/base/` (`map/provinces.json`, `map/regions.json`,
  `common/countries.json`, `scenarios/149/scenario.json`) keep one entry per line and are kept out of
  Prettier, so diffs show what moved. To add a province: paint its shape in `map/provinces.png` in a new
  exact color, add its entry (id, color, kind, terrain, features, region, and optionally its `luxury`) to `map/provinces.json`, its owner
  under `owners` in `scenarios/149/scenario.json` (land only; leave it out for unowned land), its population
  under `population` in the same file (land only, required), and its name under `province.<id>.name` in
  `localization/en/provinces.yaml`. `src/data/content/base-pack.test.ts`
  pins the world's counts, owners and named places.
- Province shapes are the pixels of `map/provinces.png`: each province one exact color, listed in
  `map/provinces.json`. Edit it in a paint program with anti-aliasing and smoothing off and save as 8-bit
  RGB (or indexed) PNG; a stray blended pixel is reported on the error screen with its coordinates.
- The window can't read the disk. Content reaches it through the preload bridge `window.gameContent`, saves
  through `window.gameSaves` and `settings.json` through `window.gameSettings`; e2e builds read
  `CROWNS_CONTENT_DIR` instead of `content/` when it's set, so a test can load a broken copy.
- Test-only code (the `globalThis.__e2e` hook) sits behind `import.meta.env.MODE === 'e2e'` so production
  builds drop it.
- Fullscreen and quit go through the preload bridge `window.gameWindow`, so Esc stays free to open the game
  menu. The window is fullscreen's source of truth: set it there, and the main process records it in the
  settings.
- On Linux under Wayland, Electron logs `'--ozone-platform=wayland' is not compatible with Vulkan` at
  startup. It's harmless: WebGL still runs on the GPU through OpenGL, and no Chromium flag silences it.

## Review guidelines

When reviewing a PR, check it against its phase spec and plan in `docs/superpowers/` and the design docs,
then against the rules above. Report bugs, unmet spec requirements and broken rules, each with the input
that triggers it. Formatting and lint are already enforced by CI.
