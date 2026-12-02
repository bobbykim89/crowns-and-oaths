# Phase 1a: App Setup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `crowns-and-oaths` Electron app that opens a placeholder window on Linux, Windows and Mac, with lint
(including the `src/sim/` import boundary), unit tests, an end-to-end smoke test, CI and packaging in place.

**Architecture:** electron-vite builds three things: the Electron main process (`src/app/main/`), and the
renderer (`src/app/renderer/` entry, React components in `src/ui/`). There is no preload yet; it arrives with
the first IPC need in PR 1d. Pure decisions (window options, navigation guard) live in small functions with
unit tests; Electron wiring stays thin. A separate `src/sim/tsconfig.json` without DOM types plus ESLint
rules keep game-rule code free of rendering, UI, Electron and DOM.

**Tech Stack:** Node 24, pnpm 11, TypeScript 6.0.3 (strict), Electron 45, electron-vite 6, Vite 8, React 19,
Vitest 5, Playwright 1.65 (Electron mode), ESLint 10 + typescript-eslint 8, Prettier 3, electron-builder 26,
GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-01-phase-1-app-frame-design.md` (this plan covers PR **1a** only;
1b-1d get their own plans).

## Global Constraints

- Work on branch `phase-1/1a-app-setup`, created from `master` **after docs PR #1 is merged**. `master` is
  protected: changes reach it only through a PR.
- Package name `crowns-and-oaths`, version `0.1.0`, `"private": true`, `"type": "module"`,
  `"license": "UNLICENSED"` (no license chosen yet).
- App display name and window title: `Crowns and Oaths`.
- Exact versions, no `^` or `~`, lockfile committed:

  | Package | Version | | Package | Version |
  |---|---|---|---|---|
  | electron | 45.5.0 | | vitest | 5.1.2 |
  | electron-vite | 6.0.0 | | @playwright/test | 1.65.1 |
  | electron-builder | 26.18.0 | | eslint | 10.16.0 |
  | vite | 8.4.0 | | @eslint/js | 10.0.1 |
  | @vitejs/plugin-react | 6.3.0 | | typescript-eslint | 8.74.0 |
  | react, react-dom | 19.3.1 | | prettier | 3.10.1 |
  | typescript | **6.0.3** (typescript-eslint requires < 6.1) | | @types/node | 24.19.4 |
  | @types/react | 19.3.3 | | @types/react-dom | 19.3.0 |

- **Everything is a devDependency.** Vite bundles React into the renderer, so `dependencies` stays empty and
  the packaged app doesn't carry `node_modules`. This also sidesteps electron-builder's trouble collecting
  runtime dependencies from pnpm's symlinked `node_modules`.
- **pnpm 11.22.0** (the version on the developer's machine), pinned with `"packageManager": "pnpm@11.22.0"`.
  Lockfile `pnpm-lock.yaml` committed. Never use npm or `package-lock.json`.
- pnpm 11 doesn't run dependency build scripts unless approved. **Electron's install script must be
  approved**, because it downloads the Electron binary. Approve exactly the packages `pnpm install` reports
  as needing builds, with `pnpm approve-builds <pkg> ...`, and commit the config it writes.
- Node **24** (`.nvmrc` contains `24`; `"engines": { "node": ">=24" }`).
- Electron security: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`; no remote content;
  all new windows denied; navigation denied except to the dev server's origin in dev.
- Window: 1600 x 900, resizable, minimum 1280 x 720.
- Unit tests are colocated as `*.test.ts(x)`; cross-cutting unit tests go in `tests/<area>/`; Playwright tests
  are `tests/e2e/*.spec.ts`. Vitest must not pick up `tests/e2e/`.
- No path aliases: relative imports only.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **The packaged Linux AppImage fails to start on the developer's machine.** Common causes are Chromium's
   sandbox under AppArmor user-namespace limits and a missing FUSE 2 library. Expected behavior: it opens the
   window. Task 4 runs the real AppImage on this machine.
2. **The packaged or built app shows a blank page** because the renderer path only resolves in dev. Expected:
   the built app shows the placeholder screen. Task 3's end-to-end test runs against the **built** output, not
   the dev server.
3. **The boundary rule misses an import spelling**, such as `../render/x`, `../../src/ui`, or a bare `electron`.
   Expected: every spelling is rejected. Task 2 tests each one.
4. **A navigation-guard origin check done by string prefix**, so `http://localhost:5173.evil.com` passes.
   Expected: rejected. Task 1 tests it.
5. **CI e2e fails on GitHub's Ubuntu runner** because of the Chromium sandbox and the lack of a display.
   Expected: green. Task 5's workflow sets the AppArmor sysctl and runs under `xvfb-run` with a 1920x1080
   screen.

---

### Task 1: Project scaffold and the Electron window

**Files:**
- Create: `package.json`, `pnpm-lock.yaml` and pnpm's build-approval config (both generated), `.gitignore`, `.nvmrc`, `.prettierrc.json`,
  `.prettierignore`, `tsconfig.json`, `src/sim/tsconfig.json`, `src/sim/index.ts`, `electron.vite.config.ts`,
  `vitest.config.ts`, `README.md` (repo root)
- Create: `src/app/main/window-options.ts`, `src/app/main/navigation.ts`, `src/app/main/index.ts`
- Create: `src/app/renderer/index.html`, `src/app/renderer/main.tsx`, `src/ui/App.tsx`, `src/ui/global.css`
- Test: `src/app/main/window-options.test.ts`, `src/app/main/navigation.test.ts`

**Interfaces:**
- Produces: `mainWindowOptions(): BrowserWindowConstructorOptions` in `src/app/main/window-options.ts`
- Produces: `isAllowedNavigation(url: string, devServerUrl: string | undefined): boolean` in
  `src/app/main/navigation.ts`
- Produces: package scripts `dev`, `build`, `typecheck`, `lint`, `format`, `format:check`, `test`, `test:e2e`,
  `package:linux`, `package:win`, `package:mac` (the scripts later tasks fill in are listed in their tasks)
- Produces: build output `out/main/index.js` and `out/renderer/index.html`; `package.json` `"main"` is
  `out/main/index.js`
- Produces: the renderer shows an `<h1>` with the text `Crowns and Oaths` (Task 3 checks it)

- [ ] **Step 1: Scaffold config files**

`package.json` with the Global Constraints fields and these scripts:

| Script | Command |
|---|---|
| `dev` | `electron-vite dev` |
| `build` | `electron-vite build` |
| `typecheck` | `tsc --noEmit -p tsconfig.json && tsc --noEmit -p src/sim/tsconfig.json` |
| `test` | `vitest run` |
| `format` / `format:check` | `prettier --write .` / `prettier --check .` |

Then `pnpm add --save-dev --save-exact` every package in the version table, and approve Electron's build
script (see Global Constraints). Verify with `pnpm exec electron --version`, which should print `v45.5.0`.

- `tsconfig.json`: `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `isolatedModules`,
  `skipLibCheck`, `target` and `lib` `ES2024` plus `DOM` and `DOM.Iterable`, `module` `ESNext`,
  `moduleResolution` `bundler`, `jsx` `react-jsx`, `types` `["node"]`; includes `src/**`, `tests/**` and
  `*.config.ts`, and **excludes `src/sim/**`**.
- `src/sim/tsconfig.json`: same strictness, `lib` `["ES2024"]` only (no DOM), `types: []`, includes `./**/*.ts`.
- `src/sim/index.ts`: a comment stating the rule ("Game rules only. No imports from render/, ui/, input/ or
  app/, and no DOM or Electron APIs. Enforced by eslint.config.js and src/sim/tsconfig.json.") and `export {}`.
- `electron.vite.config.ts`: main entry `src/app/main/index.ts`; renderer root `src/app/renderer` with input
  `src/app/renderer/index.html` and `@vitejs/plugin-react`; no preload section.
- `vitest.config.ts`: `include` `src/**/*.test.{ts,tsx}` and `tests/**/*.test.ts`; `exclude` `tests/e2e/**`;
  environment `node`; no globals.
- `.gitignore`: `node_modules/`, `out/`, `dist/`, `test-results/`, `playwright-report/`, `.superpowers/`.
- `.prettierrc.json`: `{ "printWidth": 100 }`. `.prettierignore`: `out`, `dist`, `docs`, `pnpm-lock.yaml`.
- `README.md`: one paragraph on the project with a link to `docs/design/README.md`, then the prerequisites
  (Node 24, pnpm 11) and the commands `pnpm install`, `pnpm dev`, `pnpm test`, `pnpm lint`, `pnpm test:e2e`
  (needs `pnpm build` first) and `pnpm package:linux`.

- [ ] **Step 2: Write the failing tests**

```ts
// src/app/main/window-options.test.ts
import { expect, test } from 'vitest'
import { mainWindowOptions } from './window-options'

test('main window matches the Phase 1 size and title', () => {
  expect(mainWindowOptions()).toMatchObject({
    width: 1600, height: 900, minWidth: 1280, minHeight: 720,
    resizable: true, title: 'Crowns and Oaths', show: false,
  })
})

test('main window uses the Electron security baseline', () => {
  expect(mainWindowOptions().webPreferences).toMatchObject({
    contextIsolation: true, nodeIntegration: false, sandbox: true,
  })
})
```

```ts
// src/app/main/navigation.test.ts
import { expect, test } from 'vitest'
import { isAllowedNavigation } from './navigation'

const dev = 'http://localhost:5173'

test('allows the dev server origin in dev', () => {
  expect(isAllowedNavigation('http://localhost:5173/index.html', dev)).toBe(true)
})
test('rejects other origins', () => {
  expect(isAllowedNavigation('https://example.com/', dev)).toBe(false)
  expect(isAllowedNavigation('http://localhost:5174/', dev)).toBe(false)
})
test('rejects look-alike hosts that share a prefix', () => {
  expect(isAllowedNavigation('http://localhost:5173.evil.com/', dev)).toBe(false)
})
test('rejects everything when there is no dev server (packaged app)', () => {
  expect(isAllowedNavigation('http://localhost:5173/', undefined)).toBe(false)
  expect(isAllowedNavigation('file:///etc/passwd', undefined)).toBe(false)
})
test('rejects unparseable URLs', () => {
  expect(isAllowedNavigation('not a url', dev)).toBe(false)
})
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `pnpm test`
Expected: FAIL, both files fail to import (`window-options` and `navigation` don't exist).

- [ ] **Step 4: Implement `mainWindowOptions()` and `isAllowedNavigation()`**

`isAllowedNavigation` compares `new URL(url).origin === new URL(devServerUrl).origin` inside a try/catch that
returns `false`; it returns `false` when `devServerUrl` is undefined. `mainWindowOptions` returns the values
the test pins, plus `backgroundColor: '#1b1d22'` so no white flash shows before React paints.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm test`
Expected: PASS, 7 tests.

- [ ] **Step 6: Wire the main process and renderer**

`src/app/main/index.ts`:
- `Menu.setApplicationMenu(null)`.
- On `app.whenReady()`, create a `BrowserWindow(mainWindowOptions())` and show it on `ready-to-show`.
- Load `process.env.ELECTRON_RENDERER_URL` when set; otherwise load
  `join(import.meta.dirname, '../renderer/index.html')`.
- `webContents.setWindowOpenHandler(() => ({ action: 'deny' }))`.
- On `will-navigate`, call `event.preventDefault()` unless
  `isAllowedNavigation(url, process.env.ELECTRON_RENDERER_URL)`.
- When `!app.isPackaged`, F12 toggles DevTools through `before-input-event`.
- Quit on `window-all-closed` on every platform, including Mac (it's a game, not a document app).

`src/app/renderer/index.html`:
- `<title>Crowns and Oaths</title>` and `<div id="root">`, loading `./main.tsx` as a module.
- CSP meta: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:;
  connect-src 'self' ws://localhost:*`.

`main.tsx` mounts `<App />` from `src/ui/App.tsx` and imports `src/ui/global.css`.

`App` renders `<main>` with `<h1>Crowns and Oaths</h1>` and `<p>Phase 1a: the app frame arrives in PR 1d.</p>`.

`global.css`: `margin: 0` on body, background `#1b1d22`, text `#e6e6e6`, system font stack, full-height root.

- [ ] **Step 7: Verify build, typecheck and dev**

Run: `pnpm typecheck && pnpm build && ls out/main/index.js out/renderer/index.html`
Expected: no type errors; both files listed.
Run: `pnpm dev` (stop it after checking)
Expected: a 1600x900 window titled "Crowns and Oaths" with no menu bar shows the heading on a dark background,
and the terminal shows no CSP or security warnings. If you can't see the screen, check the terminal output and
rely on Task 3's end-to-end test for what's shown.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "chore: scaffold Electron app with window and navigation guard"
```

### Task 2: Lint, formatting and the `src/sim/` import boundary

**Files:**
- Create: `eslint.config.js`
- Modify: `package.json` (add script `lint`: `eslint .`)
- Test: `tests/lint/sim-boundary.test.ts`

**Interfaces:**
- Consumes: the scaffold from Task 1.
- Produces: `pnpm lint`; the boundary rules that PRs 1b-1d rely on.

- [ ] **Step 1: Write the failing test**

Uses ESLint's Node API: `new ESLint({ cwd: <repo root> })` and `lintText(code, { filePath })`, with
`filePath` set to a path that doesn't need to exist, such as `src/sim/fixture.ts`. The helper
`errorsFor(code, filePath)` returns the rule IDs of the messages.

```ts
// tests/lint/sim-boundary.test.ts
import { expect, test } from 'vitest'
// errorsFor(code: string, filePath: string): Promise<string[]> — local helper in this file

const simFile = 'src/sim/fixture.ts'
const forbiddenImports = [
  "import { x } from '../render/map'",
  "import { x } from '../ui/App'",
  "import { x } from '../input/camera'",
  "import { x } from '../app/main/index'",
  "import { x } from '../../src/ui/App'",
  "import { x } from '../render'",
  "import { app } from 'electron'",
  "import * as PIXI from 'pixi.js'",
  "import React from 'react'",
  "import { createRoot } from 'react-dom/client'",
]

test.each(forbiddenImports)('src/sim rejects: %s', async (line) => {
  expect(await errorsFor(`${line}\nexport const y = x`, simFile)).toContain('no-restricted-imports')
})

test.each(['window', 'document', 'navigator', 'localStorage'])('src/sim rejects the DOM global %s', async (g) => {
  expect(await errorsFor(`export const y = ${g}`, simFile)).toContain('no-restricted-globals')
})

test('src/sim may import its own modules and src/data', async () => {
  expect(await errorsFor("import { a } from './other'\nimport { b } from '../data/schema'\nexport const y = [a, b]", simFile)).toEqual([])
})

test('the rule only applies inside src/sim', async () => {
  expect(await errorsFor("import { x } from '../render/map'\nexport const y = x", 'src/ui/fixture.ts')).toEqual([])
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run tests/lint`
Expected: FAIL. With no `eslint.config.js`, ESLint errors on the missing config, or the forbidden imports
produce no errors.

- [ ] **Step 3: Write `eslint.config.js`**

Flat config:
- ignores `out/`, `dist/`, `node_modules/`, `test-results/`, `playwright-report/`, `docs/`
- `@eslint/js` recommended plus `typescript-eslint` **recommended**. Not type-checked rules: they would need
  every linted file in a tsconfig, which breaks `lintText` on fixture paths.
- an override for `src/sim/**` with:
  - `no-restricted-imports`, `patterns` groups covering `**/render`, `**/render/**`, `**/ui`, `**/ui/**`,
    `**/input`, `**/input/**`, `**/app`, `**/app/**`, `electron`, `electron/*`, `pixi.js`, `react`,
    `react/*`, `react-dom`, `react-dom/*`, with the message "src/sim must not depend on rendering, UI,
    input or Electron (see docs/design/18-tech-workflow.md)"
  - `no-restricted-globals` for `window`, `document`, `navigator`, `localStorage`, `sessionStorage`,
    `requestAnimationFrame`, with the same message

- [ ] **Step 4: Run the tests and lint to verify they pass**

Run: `pnpm exec vitest run tests/lint && pnpm lint && pnpm format:check`
Expected: all boundary tests PASS; lint reports 0 problems; Prettier reports all files formatted. Run
`pnpm format` first if needed and include the result.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: add ESLint, Prettier and the src/sim import boundary"
```

### Task 3: End-to-end smoke test against the built app

**Files:**
- Create: `playwright.config.ts`, `tests/e2e/launch.spec.ts`
- Modify: `package.json` (script `test:e2e`: `playwright test`)

**Interfaces:**
- Consumes: built output from Task 1 (`pnpm build` must run first); the `<h1>Crowns and Oaths</h1>`.
- Produces: `pnpm test:e2e`, plus the launch helper pattern 1d extends.

- [ ] **Step 1: Write the test**

`playwright.config.ts`: `testDir: 'tests/e2e'`, `timeout: 30_000`, `workers: 1`, no browser projects,
`reporter` `list` locally and `github` in CI.

```ts
// tests/e2e/launch.spec.ts
import { _electron as electron, expect, test } from '@playwright/test'

test('the built app opens one window with the title and placeholder heading', async () => {
  const app = await electron.launch({ args: ['.'] })   // package.json "main" → out/main/index.js
  const page = await app.firstWindow()
  await expect(page).toHaveTitle('Crowns and Oaths')
  await expect(page.getByRole('heading', { name: 'Crowns and Oaths' })).toBeVisible()
  expect(app.windows()).toHaveLength(1)
  const minSize = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.getMinimumSize())
  expect(minSize).toEqual([1280, 720])
  await app.close()
})

test('the window refuses to open new windows', async () => {
  const app = await electron.launch({ args: ['.'] })
  const page = await app.firstWindow()
  await page.evaluate(() => window.open('https://example.com'))   // runs in the renderer
  await page.waitForTimeout(500)
  expect(app.windows()).toHaveLength(1)
  await app.close()
})
```

- [ ] **Step 2: Run it against a fresh build**

Run: `rm -rf out && pnpm test:e2e`
Expected: FAIL, because Electron can't find `out/main/index.js`. This proves the test uses the built output.

Run: `pnpm build && pnpm test:e2e`
Expected: PASS, 2 tests.

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "test: add Electron end-to-end smoke test"
```

### Task 4: Packaging, with the Linux AppImage verified on this machine

**Files:**
- Create: `electron-builder.yml`
- Modify: `package.json` (scripts `package:linux`, `package:win`, `package:mac`, each
  `electron-vite build && electron-builder --publish never --linux` / `--win` / `--mac`)

**Interfaces:**
- Consumes: built output from Task 1.
- Produces: `pnpm package:linux`, `pnpm package:win` and `pnpm package:mac`, writing to `dist/` as
  `crowns-and-oaths-<version>-<os>-<arch>.<ext>`. Task 5's CI uploads these.

- [ ] **Step 1: Write `electron-builder.yml`**

| Key | Value |
|---|---|
| `appId` | `io.github.bobbykim89.crownsandoaths` |
| `productName` | `Crowns and Oaths` |
| `directories.output` | `dist` |
| `files` | `out/**/*`, `package.json` |
| `asar` | `true` |
| `artifactName` | `crowns-and-oaths-${version}-${os}-${arch}.${ext}` |
| `linux` | target `AppImage`, category `Game` |
| `win` | target `portable` |
| `mac` | target `zip`, `identity: null` (unsigned), category `public.app-category.strategy-games` |

No icons yet; electron-builder's default-icon warning is expected.

- [ ] **Step 2: Build the Linux package**

Run: `pnpm package:linux`
Expected: `dist/crowns-and-oaths-0.1.0-linux-x86_64.AppImage` exists (the arch suffix may read `x64`
depending on electron-builder's naming; accept either and note which in the README).

- [ ] **Step 3: Run the AppImage on this machine**

Run: `chmod +x dist/*.AppImage && ./dist/crowns-and-oaths-*.AppImage`
Expected: the same window as `pnpm dev`: title "Crowns and Oaths", dark background, heading.

If it fails, find the cause before changing anything:
- **FUSE error** (`dlopen(): error loading libfuse.so.2`): don't change the app. Document running with
  `--appimage-extract-and-run` or installing the FUSE 2 package in the README's packaging section.
- **Sandbox error** (`The SUID sandbox helper binary was found, but is not configured correctly` or a
  user-namespace error): don't disable the sandbox in code. Record the error and the distro's AppArmor
  setting in the ledger, and ask the developer how they want to proceed.

Then ask the developer to launch it themselves and confirm it opens.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "build: package with electron-builder (AppImage, portable exe, mac zip)"
```

### Task 5: CI workflow, PR, and required checks

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: scripts `format:check`, `lint`, `typecheck`, `test`, `build`, `test:e2e` and `package:*`.
- Produces: a status check named **`check`**, which becomes the required check on `master`.

- [ ] **Step 1: Write the workflow**

```yaml
name: CI
on:
  pull_request:
  push:
    branches: [master]
  workflow_dispatch:

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: pnpm/action-setup@v6          # reads "packageManager" from package.json
      - uses: actions/setup-node@v7
        with: { node-version-file: .nvmrc, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm format:check
      - run: pnpm lint
      - run: pnpm typecheck
      - run: pnpm test
      - run: pnpm build
      # Ubuntu 24.04 runners restrict unprivileged user namespaces, which Chromium's sandbox needs.
      - run: sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
      - run: xvfb-run --auto-servernum --server-args="-screen 0 1920x1080x24" pnpm test:e2e

  package:
    needs: check
    if: github.event_name != 'pull_request'
    strategy:
      fail-fast: false
      matrix:
        include:
          - { os: ubuntu-latest, target: linux }
          - { os: windows-latest, target: win }
          - { os: macos-latest, target: mac }
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v7
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with: { node-version-file: .nvmrc, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm package:${{ matrix.target }}
      - uses: actions/upload-artifact@v7
        with:
          name: crowns-and-oaths-${{ runner.os }}
          path: |
            dist/*.AppImage
            dist/*.exe
            dist/*.zip
          if-no-files-found: error
```

- [ ] **Step 2: Verify the workflow locally as far as possible**

Run: `pnpm install --frozen-lockfile && pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm test:e2e`
Expected: every command succeeds. This is the `check` job's sequence apart from the CI-only sysctl and
xvfb steps.

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "ci: add check and packaging workflow"
```

- [ ] **Step 4: Ask the developer, then push and open the PR**

Ask the developer before pushing. On yes: `git push -u origin phase-1/1a-app-setup`, then
`gh pr create --base master` with title `Phase 1a: app setup, lint boundary, tests, CI, packaging`. The body
lists what the developer can try (`pnpm dev`, the Linux AppImage) and ends with the Claude Code
attribution line.

Expected: the PR's `check` job passes. If it fails, read the job log (`gh run view --log-failed`), fix the
cause on the branch, and push again.

- [ ] **Step 5: Make `check` a required status check (ask first)**

After `check` has passed once on the PR, ask the developer. On yes, add `check` as a required status check
on `master`, keeping every other protection setting:

```bash
gh api -X PATCH repos/bobbykim89/crowns-and-oaths/branches/master/protection/required_status_checks \
  -f strict=false -f 'contexts[]=check'
```

If that returns 404 because no status-check section exists yet, re-PUT the full protection with
`required_status_checks: { strict: false, contexts: ["check"] }`. Keep `enforce_admins: true`, PR reviews
with 0 required approvals, and no force-pushes or deletions.

Expected: `gh api repos/bobbykim89/crowns-and-oaths/branches/master/protection --jq '.required_status_checks.contexts'`
prints `["check"]`.

---

## Self-review notes

- **Spec coverage (1a row):** `pnpm dev` opens a window (Task 1); CI works (Task 5); the Linux build works
  (Task 4); the lint boundary rule is in place and tested (Task 2); completion criterion 3's packaging job
  covers all three systems (Task 5); the checks become required after the first pass (Task 5, Step 5).
- **Deferred to later PRs per the spec:** camera, input and bindings (1b); map data, renderer and picking (1c);
  layout, panels, menu, F11, preload and IPC, the test hook, and the remaining e2e tests (1d).
