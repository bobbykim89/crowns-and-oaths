# Phase 4a: Content Packs, the Scenario and Localization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The game reads all its data from `content/base/` on disk at startup, the 1 January 149 start lives in
a scenario, and every visible string comes from English YAML through localization keys, with nothing new on
screen but a loading screen.

**Architecture:** The main process reads the pack folder and hands the raw file texts to the window through
the preload bridge. A pure loader in `src/data/content/` checks every file with Zod, checks the rules that
span files, and assembles one `GameContent` object that the React tree receives through a context; nothing
in the window imports data files any more. A small localization module turns keys into English text.

**Tech Stack:** TypeScript 6, Electron 45, React 19, Zod 4 (via `src/data/zod.ts`), Vitest 5, Playwright 1.65,
and one new dependency, `yaml` 2.9.1.

**Spec:** `docs/superpowers/specs/2026-12-02-phase-4-provinces-design.md` (section 4a; the anti-goals and
constraints apply to all of Phase 4).

## Global Constraints

- Branch `phase-4/content-packs`. TDD: every behavior starts as a failing test you watched fail.
- Zod is imported from `src/data/zod.ts`, never from `zod`. No `eval` (the CSP forbids it).
- `src/sim/` imports nothing from render/ui/input/app and never reads data files; it gets data as arguments.
- The window can't read the disk: only the main process reads, and only inside the pack folder, following no
  link out of it.
- Phase 4 loads exactly one pack, `base`, and exactly one scenario, `149`. No mods, no merging (Phase 14).
- Problems are reported as `file: field: message`, with `(file)` as the field for whole-file problems, and
  every problem is reported, not just the first.
- After this PR, no string the player can read is written in code or data, except: hotkey names (QWERTY,
  until Phase 14), the loading screen (the game's name only), and the error screen's title and Quit button
  (built-in English; spec 4a).
- English text stays word for word what it is today, so existing tests that find buttons by their tooltip
  (`Resume (Esc)`, `Economy (E)`, `Exit Game`) keep passing unchanged.
- The placeholder map's shapes, terrain and owners don't change; only where they are stored.
- `yaml` is pinned to exactly `2.9.1`; read with its default YAML 1.2 core schema.

## Review Focus

1. **Windows paths:** on Windows, `path.relative` gives `common\calendar.json`; the pack must still be keyed
   `common/calendar.json`. Pinned by Task 3's `toPackPath` test.
2. **A file saved with a byte-order mark** (common from Windows editors) must load, not fail as "not valid
   JSON". Pinned by Task 2's BOM test.
3. **React StrictMode runs effects twice in development:** the root must not show an error, flicker, or
   apply a stale load. Pinned by Task 4's StrictMode test.
4. **`pnpm dev` and the e2e build** must find `content/` at the repository root, the packaged app inside its
   resources. Pinned by Task 3's `contentRoot` tests and Task 6's e2e launch.
5. **A key missing at runtime** (one a test didn't cover) must show the key itself and log once, never crash
   the UI. Pinned by Task 1's missing-key test.

## File Structure

| File | Responsibility |
|---|---|
| `content/base/pack.json` | `{ "id": "base", "name": "Crowns and Oaths", "version": "0.1.0" }` |
| `content/base/common/calendar.json` | 12 months `{ id, days }` (moved from `src/data/game/`, start date removed) |
| `content/base/common/speeds.json` | Moved unchanged from `src/data/game/` |
| `content/base/common/countries.json` | `{ countries: [{ id, color, playable }] }` (generated in 4a) |
| `content/base/map/provinces.json` | `{ width, height, provinces: [{ id, kind, terrain, polygon, neighbors }] }` (generated) |
| `content/base/scenarios/149/scenario.json` | `{ startDate, defaultCountry, owners, capitals }` (generated in 4a) |
| `content/base/localization/en/*.yaml` | `calendar.yaml`, `wiki.yaml`, `ui.yaml` by hand; `placeholder-map.yaml` generated |
| `content/base/wiki/topics.json` | `{ start: "using-the-wiki", topics: [{ id: "controls" }, { id: "time" }] }` |
| `content/base/wiki/en/*.md` | The articles, moved from `src/data/wiki/articles/` |
| `src/data/localization.ts` | YAML → key table; `Text` (lookup, placeholders, plurals); `formatGameDate` |
| `src/data/content/pack-files.ts` | `PackFiles` type |
| `src/data/content/schemas.ts` | Zod schemas for every pack file |
| `src/data/content/game-map.ts` | The assembled map types the renderer and UI use |
| `src/data/content/load-content.ts` | `loadContent`: parse, cross-file checks, assemble `GameContent` |
| `src/app/content-api.ts` | `GameContentApi` and its IPC channel |
| `src/app/main/pack-reader.ts` | `readPackFiles`, `toPackPath`, `contentRoot` |
| `src/ui/Root.tsx`, `LoadingScreen.tsx`, `ErrorScreen.tsx` | Load the pack, then show the app or the problems |
| `src/ui/content-context.tsx` | `ContentProvider`, `useContent()`, `useText()` |
| `src/ui/text-keys.ts` | Every key the code uses: static keys and key builders |
| `tests/support/base-content.ts` | Loads the real base pack for unit tests |
| `tests/e2e/content.spec.ts` | Loading screen and broken-pack e2e tests |

Removed in Task 4: `src/data/game/` (all), `src/data/maps/`, `src/data/map-schema.ts` (+ test),
`src/data/placeholder-map.ts`, `src/data/wiki/articles.ts`, `src/data/wiki/topics.ts` (+ `articles.test.ts`,
replaced by `src/data/content/base-pack.test.ts`), `src/ui/wiki/default-wiki.ts`.

---

### Task 1: Localization module

**Files:**
- Create: `src/data/localization.ts`, `src/data/localization.test.ts`
- Modify: `package.json` (add `"yaml": "2.9.1"` to `dependencies`; `pnpm add yaml@2.9.1 --save-exact`)

**Interfaces:**
- Produces:
  ```ts
  export type TextTable = ReadonlyMap<string, string>
  export interface LocalizationFile { path: string; text: string } // path is pack-relative
  export function parseLocalization(files: readonly LocalizationFile[]): { table: TextTable; problems: string[] }
  export type TextParams = Readonly<Record<string, string | number>>
  export interface Text {
    t(key: string, params?: TextParams): string
    /** Looks up `${key}.${category}` (Intl.PluralRules for the language), falling back to `${key}.other`; fills {count}. */
    plural(key: string, count: number, params?: TextParams): string
    has(key: string): boolean
  }
  export function createText(table: TextTable, options?: { language?: string; onMissing?: (key: string) => void }): Text
  export function formatGameDate(text: Text, calendar: { months: readonly { id: string }[] }, date: GameDate): string
  ```
  `GameDate` is imported from `src/sim` (type only). `language` defaults to `'en'`. `onMissing` defaults to
  `console.error` once per key. A missing key returns the key itself.
- Key conventions used by every later task: nested YAML maps flatten to dotted keys; months are
  `calendar.month.<monthId>`; the date pattern is `date.format` (English: `"{day} {month} {year}"`).

- [ ] **Step 1: Write the failing tests** in `src/data/localization.test.ts`:
  - `nested YAML maps become dotted keys`: `ui:\n  menu:\n    resume: Resume` → `table.get('ui.menu.resume') === 'Resume'`.
  - `a YAML syntax error names the file and the line`: problems equal `['localization/en/ui.yaml: line 2: …']`
    (assert with `toMatch(/^localization\/en\/ui\.yaml: line 2: /)`).
  - `a value that is not text is a problem naming its key`: `count: 12` → `'localization/en/ui.yaml: count: must be text; put it in quotes'`.
  - `a file that is not a map of keys is a problem`: `- a\n- b` → `'localization/en/ui.yaml: (file): must be a map of keys'`.
  - `a key defined in two files is a problem naming both`: → `'localization/en/b.yaml: ui.x: already defined in localization/en/a.yaml'`.
  - `t fills named placeholders and leaves unknown ones`: `"{name} ({key})"` with `{ name: 'Economy' }` → `'Economy ({key})'`.
  - `a missing key returns the key and reports it once`: `t('ui.nope')` twice → `'ui.nope'` both times; `onMissing` called once.
  - `plural picks one or other for English`: keys `s.one: "{count} second"`, `s.other: "{count} seconds"` → `plural('s', 1) === '1 second'`, `plural('s', 0.5) === '0.5 seconds'`.
  - `formatGameDate follows the date.format key`: `"{day} {month} {year}"` → `'14 March 149'`; `"{month} {day}, {year}"` → `'March 14, 149'`.

- [ ] **Step 2: Run and watch them fail.** Run: `pnpm vitest run src/data/localization.test.ts`. Expected: FAIL, cannot find module `./localization`.

- [ ] **Step 3: Add `yaml` and implement** `src/data/localization.ts`. Parse each file with `parseDocument`
  from `yaml`; report `doc.errors[0].linePos[0].line` for syntax errors. Flatten maps recursively; only
  string leaves are allowed.

- [ ] **Step 4: Run the tests.** Run: `pnpm vitest run src/data/localization.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add package.json pnpm-lock.yaml src/data/localization.ts src/data/localization.test.ts
  git commit -m "feat: add the localization module"
  ```

### Task 2: The content loader

**Files:**
- Create: `src/data/content/pack-files.ts`, `schemas.ts`, `game-map.ts`, `load-content.ts`,
  `load-content.test.ts`, and `test-pack.ts` (a fixture builder used only by tests)

**Interfaces:**
- Consumes: Task 1's `parseLocalization`, `createText`, `Text`.
- Produces:
  ```ts
  // pack-files.ts
  /** A pack's text files, keyed by pack-relative POSIX path ("common/calendar.json"). */
  export type PackFiles = Readonly<Record<string, string>>

  // game-map.ts: the assembled map. Numbers are positions in provinces.json, counted from 1.
  export type Terrain = 'plains' | 'forest' | 'hills' | 'mountains' | 'sea'
  export interface Province {
    id: number; key: string; name: string; kind: 'land' | 'sea'; terrain: Terrain
    owner: string | null; polygon: readonly (readonly [number, number])[]; neighbors: readonly number[]
  }
  export interface Country { id: string; name: string; color: string; playable: boolean }
  export interface GameMap {
    width: number; height: number
    /** The default country's capital, which Home centers on. */
    capitalProvinceId: number
    countries: readonly Country[]; provinces: readonly Province[]
  }

  // load-content.ts
  export const BASE_SCENARIO = '149'
  export interface GameContent {
    pack: { id: string; name: string; version: string }
    rules: { calendar: { months: readonly { id: string; days: number }[] }; startDate: GameDate }
    speeds: SpeedTable           // readonly [number, number, number, number, number], moved here from game-data.ts
    map: GameMap
    defaultCountry: string
    text: Text
    wiki: { sources: readonly ArticleSource[]; topics: readonly WikiTopic[]; start: string }
  }
  export type ContentResult = { ok: true; content: GameContent } | { ok: false; problems: readonly string[] }
  export function loadContent(files: PackFiles, options?: { onMissingText?: (key: string) => void }): ContentResult
  ```
  `WikiTopic` keeps its shape `{ id, title }`; the loader fills `title` from `wiki.topic.<id>`. Province and
  country `name`s are filled from `province.<key>.name` and `country.<id>.name`. `ArticleSource` is
  `{ id, source }` with `id` the file name without `.md`, sorted by id.
- Files read: `pack.json`, `common/calendar.json`, `common/speeds.json`, `common/countries.json`,
  `map/provinces.json`, `scenarios/149/scenario.json`, `wiki/topics.json`, every `localization/en/*.yaml`,
  every `wiki/en/*.md`.
- Schemas (`schemas.ts`): text IDs match `/^[a-z][a-z0-9_]*$/`. Calendar: exactly 12 months, ids unique,
  28-31 days each, 365 in total. Speeds: unchanged from Phase 3. Countries: color `#rrggbb`. Map: Phase 1's
  province fields with text-ID `id` and `neighbors`, no `name` and no `owner`. Scenario: `startDate` must
  exist in the calendar (checked after both parse); `owners` and `capitals` are records of text IDs. All
  objects are strict.
- Cross-file rules, each with its message:
  - `map/provinces.json: provinces.<i>.id: duplicate province "<id>"`
  - `map/provinces.json: provinces.<i>.neighbors: unknown province "<id>"`, and `... lists "<b>" as a neighbor but "<b>" does not list "<a>"`
  - `map/provinces.json: provinces.<i>.polygon: fewer than 3 points`; `...: kind and terrain disagree`
  - `scenarios/149/scenario.json: owners.<p>: unknown province`, `...: unknown country "<c>"`, `...: a sea zone can't be owned`
  - `scenarios/149/scenario.json: capitals.<c>: unknown country`, `...: "<p>" is not a land province owned by <c>`
  - `scenarios/149/scenario.json: defaultCountry: unknown country "<c>"`, `...: <c> has no capital`
  - `localization/en: <key>: missing`, for each key the data needs: `country.<id>.name`, `province.<id>.name`,
    `calendar.month.<id>`, `date.format`, `wiki.topic.<id>`
  - `wiki/topics.json: start: no article "<id>"`

- [ ] **Step 1: Write `test-pack.ts`**: `testPack(overrides?: Record<string, string | null>): PackFiles`
  builds a tiny valid pack (2 countries `north` and `south`, 3 land provinces `a`, `b`, `c` and one sea zone
  `s`, 12 months, one topic, one article); an override replaces a file, `null` deletes it.

- [ ] **Step 2: Write the failing tests** in `load-content.test.ts`:
  - `a minimal pack loads`: province ids `[1, 2, 3, 4]`, names from YAML, `owner` from the scenario,
    neighbors as numbers, `capitalProvinceId` of the default country, `rules.startDate`, `speeds`, topic
    titles from YAML.
  - `a missing file is reported by name`: delete `common/speeds.json` → problems contain `'common/speeds.json: (file): missing'`.
  - `invalid JSON is reported with the file`: → a problem starting `'common/countries.json: (file): not valid JSON'`.
  - `a byte-order mark at the start of a file is ignored` (Review Focus 2): prefix `﻿` to `pack.json`
    and a YAML file → `ok: true`.
  - `schema errors name the file and field`: color `red` → a problem starting `'common/countries.json: countries.0.color: '`.
  - One test per cross-file rule above, asserting its exact message.
  - Ported from `src/data/game/game-data.test.ts`: 13 months, a 32-day month, a 364-day year, a start date
    not in the calendar (now `scenarios/149/scenario.json: startDate: this date is not in the calendar`),
    speeds out of order, a zero speed.
  - `every problem is reported, not just the first`: two broken files → two problem lines.
  - `a missing English key the code asks for calls onMissingText`: `content.text.t('ui.nope')` calls it.

- [ ] **Step 3: Run and watch them fail.** Run: `pnpm vitest run src/data/content`. Expected: FAIL, cannot find module `./load-content`.

- [ ] **Step 4: Implement** `pack-files.ts`, `schemas.ts`, `game-map.ts`, `load-content.ts`. Strip a leading
  `﻿` from every file before parsing. Reuse the Phase 3 issue formatter (`file: path: message`).
  Nothing else in the app uses these modules yet.

- [ ] **Step 5: Run the tests.** Run: `pnpm vitest run src/data/content && pnpm typecheck`. Expected: PASS, no type errors.

- [ ] **Step 6: Commit.** `git add src/data/content && git commit -m "feat: add the content pack loader"`

### Task 3: Reading the pack in the main process

**Files:**
- Create: `src/app/content-api.ts`, `src/app/main/pack-reader.ts`, `src/app/main/pack-reader.test.ts`,
  `src/app/electron-builder.test.ts`
- Modify: `src/app/main/index.ts`, `src/app/preload/index.ts`, `src/app/renderer/env.d.ts`,
  `electron-builder.yml`

**Interfaces:**
- Consumes: Task 2's `PackFiles` (type only).
- Produces:
  ```ts
  // content-api.ts
  export interface GameContentApi { loadBasePack(): Promise<PackFiles> }
  export const CONTENT_CHANNELS = { loadBasePack: 'content:load-base-pack' } as const

  // pack-reader.ts
  export function toPackPath(relative: string, sep: string): string
  /** Reads every .json, .yaml and .md file under packDir as UTF-8. Ignores other files and dotfiles. */
  export function readPackFiles(packDir: string): Promise<PackFiles>
  /** The folder that holds the packs. */
  export function contentRoot(app: { isPackaged: boolean; getAppPath(): string }, resourcesPath: string, override?: string): string
  ```
  `readPackFiles` rejects with `"<rel>: links are not allowed in a content pack"` for a symbolic link (file or
  folder) and `"<packDir>: content pack folder not found"` when the folder is missing. `contentRoot`: the
  override if given; packaged → `join(resourcesPath, 'content')`; otherwise → `join(app.getAppPath(), 'content')`.
- The window sees `window.gameContent: GameContentApi`. The main process passes `override` only in e2e
  builds: `import.meta.env.MODE === 'e2e' ? process.env['CROWNS_CONTENT_DIR'] : undefined`.

- [ ] **Step 1: Write the failing tests.**
  - `pack-reader.test.ts`, on a fresh `fs.mkdtemp` folder:
    - `reads nested text files keyed by POSIX path`: `pack.json` and `common/calendar.json` → those two keys, contents equal.
    - `ignores other file types and dotfiles`: `.DS_Store`, `notes.txt`, `art.png` aren't in the result.
    - `refuses a link out of the pack`: a symlink to a file outside → rejects with `'outside.json: links are not allowed in a content pack'`.
    - `a missing pack folder is an error naming it`.
    - `toPackPath turns Windows separators into slashes` (Review Focus 1): `toPackPath('common\\calendar.json', '\\') === 'common/calendar.json'`.
    - `contentRoot`: packaged → `<resources>/content`; unpackaged → `<appPath>/content` (Review Focus 4); an override wins.
  - `electron-builder.test.ts`: `packaging copies content into the app's resources`: parse
    `electron-builder.yml` with `yaml` → `extraResources` contains `{ from: 'content', to: 'content' }`.

- [ ] **Step 2: Run and watch them fail.** Run: `pnpm vitest run src/app`. Expected: FAIL, cannot find module `./pack-reader`; the builder test fails on the missing entry.

- [ ] **Step 3: Implement.** `pack-reader.ts` walks with `fs.promises.readdir(..., { withFileTypes: true })`
  and `lstat`. In `index.ts`, inside `createWindow`, register
  `ipcMain.handle(CONTENT_CHANNELS.loadBasePack, …)`. It refuses senders other than `win.webContents`, as the
  window commands do, and returns `readPackFiles(join(contentRoot(app, process.resourcesPath, override), 'base'))`.
  The preload exposes `gameContent` with `ipcRenderer.invoke`. Add `gameContent?: GameContentApi` to
  `env.d.ts`, and add the `extraResources` entry to `electron-builder.yml`.

- [ ] **Step 4: Run the tests.** Run: `pnpm vitest run src/app && pnpm typecheck && pnpm lint`. Expected: PASS, clean.

- [ ] **Step 5: Commit.** `git add src/app electron-builder.yml && git commit -m "feat: read the base content pack in the main process"`

### Task 4: Switch the game to the content pack

The cut-over: data moves into `content/base/`, the window loads it through the bridge, and every module that
imported bundled data receives `GameContent` instead. UI strings stay hard-coded until Task 5.

**Files:**
- Create: the `content/base/` files from the File Structure table (UI text excepted: `ui.yaml` comes in Task 5),
  `src/ui/Root.tsx`, `Root.test.tsx`, `LoadingScreen.tsx`, `ErrorScreen.tsx`, `content-context.tsx`,
  `tests/support/base-content.ts`, `src/data/content/base-pack.test.ts`
- Move with `git mv`: `src/data/game/calendar.json` and `speeds.json` → `content/base/common/`;
  `src/data/wiki/articles/*` → `content/base/wiki/en/`
- Modify: `src/sim/calendar.ts` (+ test), `scripts/placeholder-map/*`, `scripts/generate-placeholder-map.ts`,
  `.prettierignore`, `src/app/renderer/main.tsx`, `src/ui/App.tsx` and every importer listed below, their
  tests, `tests/e2e/map-helpers.ts`
- Delete: the files listed under File Structure

**Interfaces:**
- Consumes: Task 2's `loadContent`, `GameContent`, `GameMap`; Task 3's `GameContentApi`.
- Produces:
  ```ts
  // sim/calendar.ts: the sim no longer knows month names
  export interface Month { id: string; days: number }   // formatDate is deleted; formatGameDate replaces it
  // GameContent.rules is now typed GameRules (src/sim)

  // content-context.tsx
  export function ContentProvider(props: { content: GameContent; children: ReactNode }): JSX.Element
  export function useContent(): GameContent
  export function useText(): Text

  // Root.tsx
  export function Root(props: { windowApi: GameWindowApi; contentApi: GameContentApi; AppComponent?: ComponentType<AppProps> }): JSX.Element

  // App.tsx: content replaces the map and wiki defaults
  export interface AppProps { windowApi: GameWindowApi; content: GameContent; MapComponent?: …; seed?: number; frames?: FrameSource }

  // tests/support/base-content.ts
  export function loadBaseContent(): Promise<GameContent> // reads content/base with readPackFiles; throws listing problems; onMissingText throws
  ```
- Importers to switch, each now taking content (or the piece it needs) as an argument or from
  `useContent()`: `use-game-clock.ts` (options gain `rules: GameRules`, `speeds: SpeedTable`, `text: Text`;
  dates via `formatGameDate`), `wiki/placeholders.ts` (`valuePlaceholderText(kind, arg, content)`),
  `wiki/text.ts` (speeds as an argument), `SpeedsTable.tsx`, `wiki/nav.ts` (`initialWikiNav(start: string)`),
  `ui-state.ts` (`createInitialUiState(wikiStart: string)` replaces `initialUiState`), `render/map-modes.ts`
  (`countryColorMap(countries)` replaces `realmColorMap`), `map-renderer.ts`, `picking.ts`, `MapView.tsx`,
  `ProvincePanel.tsx` (`countries` prop; owner name from `Country.name`), and their tests.
- Generator output (into `content/base/`, byte-compared by its test): `map/provinces.json`,
  `common/countries.json`, `scenarios/149/scenario.json`, `localization/en/placeholder-map.yaml`. Country ids
  are `test_realm_a` to `test_realm_e` (names "Test Realm A" to "E"). Province ids are the generated name,
  lower-cased, with spaces as underscores (`sinvel`, `barost_sea`); names are unchanged. The scenario's
  `startDate` is `{ year: 149, month: 1, day: 1 }` and `defaultCountry` is `test_realm_a`, whose capital is
  today's `capitalProvinceId`. `.prettierignore` lists these four files instead of `src/data/maps`.
- Loading screen: the game's name, "Crowns and Oaths", and nothing else. Error screen title: "The game's data
  could not be loaded", then each problem on its own line, then a Quit button calling `windowApi.quit()`.
  All three are built-in English.

- [ ] **Step 1: Write the failing tests.**
  - `Root.test.tsx` (jsdom), with a fake `contentApi` and a stub `AppComponent`:
    - `shows the loading screen until the pack arrives`.
    - `shows the app when the pack loads`: real files from `readPackFiles('content/base')`; the stub receives
      `content` with `rules.startDate` 149-1-1.
    - `shows every problem when the pack is broken`: speeds out of order and a bad color → both lines visible.
    - `shows the error when reading the pack fails`: `loadBasePack` rejects with `Error('x: links are not allowed in a content pack')` → that text visible.
    - `Quit on the error screen quits`.
    - `under StrictMode, a double effect run shows the app once and no error` (Review Focus 3).
  - `base-pack.test.ts`:
    - `the base pack loads with no problems`;
    - `its wiki is valid`: `validateWiki(...)` returns `[]`;
    - the Phase 2 article order test, ported;
    - `the placeholder world is unchanged`: 40 land provinces and 12 sea zones, the default country's capital
      named as before, 4096 x 2048.
  - `scripts/placeholder-map/generate.test.ts`: the four generated files match the generator byte for byte.
  - `src/sim/calendar.test.ts`: months by id; `formatDate` tests are deleted (Task 1 covers formatting).

- [ ] **Step 2: Run and watch them fail.** Run: `pnpm vitest run src/ui/Root.test.tsx src/data/content/base-pack.test.ts scripts`. Expected: FAIL, missing modules and files.

- [ ] **Step 3: Create the pack and move the files.** Run `pnpm map:generate`, add `pack.json`,
  `wiki/topics.json`, `localization/en/calendar.yaml` (`date.format` and the 12 month names) and
  `localization/en/wiki.yaml` (`wiki.topic.controls: Controls`, `wiki.topic.time: Time`).

- [ ] **Step 4: Implement the switch.** `main.tsx` renders `<Root windowApi={window.gameWindow}
  contentApi={window.gameContent} />` (throwing if either is missing, as today). Root ignores a load whose
  effect was cleaned up. App builds the wiki once per content with `useMemo` and wraps the tree in
  `ContentProvider`. Switch the importers, update their tests to use `loadBaseContent()` (top-level `await`)
  or small hand-made content, then delete the old modules.

- [ ] **Step 5: Run everything.** Run: `pnpm typecheck && pnpm lint && pnpm test`. Expected: all pass.
  Then `pnpm build:e2e && pnpm test:e2e`. Expected: all existing e2e tests pass (map-helpers now reads the
  capital and map size from `content/base`).

- [ ] **Step 6: Commit.** `git add -A && git commit -m "feat: load the game from the base content pack"`

### Task 5: UI text through localization keys

**Files:**
- Create: `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts`, `src/ui/text-keys.test.ts`
- Modify: every file in `src/ui/` and `src/ui/wiki/` that shows text; `src/ui/action-info.ts`,
  `src/ui/hotkey-label.ts` (`buttonTooltip`), `src/ui/ui-state.ts` (`PANELS` loses `title`),
  `src/wiki/placeholders.ts` (`hotkeyRows`, `speedRows`), `src/wiki/search.ts`; their tests

**Interfaces:**
- Consumes: Task 4's `useText()`, `loadBaseContent()`.
- Produces:
  ```ts
  // text-keys.ts: the only place the code names keys
  export const UI_TEXT: { readonly [name: string]: string } // static keys, e.g. UI_TEXT.resume = 'ui.menu.resume'
  export const actionNameKey = (a: ActionId) => `action.${a}.name`
  export const panelTitleKey = (p: PanelId) => `panel.${p}.title`
  export const mapModeNameKey = (a: ActionId) => `mapMode.${a}.name`
  export const resourceNameKey = (r: ResourceId) => `resource.${r}.name`
  /** Every key the code can ask for, for the test. */
  export function allCodeKeys(): string[]
  export function buttonTooltip(text: Text, name: string, action: ActionId | null, note?: string): string
  // in hotkey-label.ts; the formats are keys: ui.tooltip.hotkey "{name} ({key})", ui.tooltip.note "{text} — {note}"
  ```
  `ACTION_NAMES` becomes `actionNameKey`; `comingNote(action)` returns a key or null; `PANELS` keeps
  `{ id, action, phase }`; `speedRows` takes `text` and uses the plural key `wiki.speeds.perDay`
  (`one: "{count} second"`, `other: "{count} seconds"`).
- What moves to keys: the top bar (resource names and the `{name} {value} ({change})` stat pattern,
  stability, faction meter, Play, Pause, `Paused · x{speed}`, `x{speed}`, Slow down, Speed up), the bottom
  bar (panel and map-mode names, "Map modes:", the nav labels "Panels" and "Map modes"), the game menu,
  side panels ("Coming in Phase {phase}"), the province panel ("ID {id}", "Terrain: {terrain}" with
  `terrain.<id>.name`, "Owner: {owner}", "Unowned", "Sea zone"), Close, the wiki panel (Wiki, Search the
  wiki, Search…, No articles match "{query}", ← Back, Back, This article is missing., Articles, Search
  results), the hotkeys and speeds table headers, every action name and coming note, the map view's
  accessible labels if any. English text stays word for word the same.

- [ ] **Step 1: Write the failing test** `text-keys.test.ts`:
  `every key the code uses exists in English`: for each key in `allCodeKeys()`,
  `(await loadBaseContent()).text.has(key)` is true. It covers every `ActionId`, `PanelId`, resource,
  terrain, map-mode button and `UI_TEXT` entry. Update the component tests to render with
  `loadBaseContent()`, whose `onMissingText` throws, so any missing key fails them.

- [ ] **Step 2: Run and watch it fail.** Run: `pnpm vitest run src/ui/text-keys.test.ts`. Expected: FAIL, cannot find module `./text-keys`.

- [ ] **Step 3: Implement**: write `ui.yaml` with today's English, then replace each string with
  `t(...)` through `text-keys.ts`.

- [ ] **Step 4: Run everything.** Run: `pnpm typecheck && pnpm lint && pnpm test && pnpm build:e2e && pnpm test:e2e`. Expected: all pass, e2e selectors unchanged.

- [ ] **Step 5: Check for leftovers.** Run:
  `grep -rnE "(label|tooltip|title|placeholder|aria-label)=\"[A-Z]|>[A-Z][a-z]+[^<{]*<" src/ui --include=*.tsx | grep -v test`.
  Expected: only `LoadingScreen.tsx` and `ErrorScreen.tsx` lines.

- [ ] **Step 6: Commit.** `git add -A && git commit -m "feat: show UI text through localization keys"`

### Task 6: End-to-end checks and docs

**Files:**
- Create: `tests/e2e/content.spec.ts`
- Modify: `tests/e2e/launch-app.ts` (`launchApp(options?: { env?: Record<string, string> })`), `AGENTS.md`,
  `docs/design/18-tech-workflow.md`, `docs/design/19-modding-content-localization.md`,
  `docs/design/17-ui-controls.md`, `docs/design/roadmap.md`

**Interfaces:**
- Consumes: Task 3's `CROWNS_CONTENT_DIR` override (e2e builds only), Task 4's screens.

- [ ] **Step 1: Write the failing e2e tests** in `content.spec.ts`:
  - `the app starts through the loading screen to the map`: `waitForMap`, then the date shows `1 January 149`.
  - `a broken base pack shows the error screen naming the file`: `fs.cpSync('content/base', <tmp>/base,
    { recursive: true })`, overwrite `<tmp>/base/common/speeds.json` with `{`, launch with
    `env: { CROWNS_CONTENT_DIR: <tmp> }`. The text "The game's data could not be loaded" and
    `common/speeds.json` are visible, and Quit closes the app (accept "has been closed", as the Exit Game
    test does).

- [ ] **Step 2: Run and watch the second fail.** Run: `pnpm build:e2e && pnpm exec playwright test tests/e2e/content.spec.ts`. Expected: the broken-pack test FAILS until `launchApp` passes `env`.

- [ ] **Step 3: Implement** the `env` option in `launchApp` (merged over `process.env`).

- [ ] **Step 4: Run the whole check.** Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`. Expected: all pass.

- [ ] **Step 5: Update the docs.**
  - `AGENTS.md`:
    - content lives in `content/base/` and is read by the main process;
    - the placeholder-map gotcha now names the four generated files;
    - visible text goes through localization keys and `src/ui/text-keys.ts`.
  - 18-tech-workflow: content loading through the main process.
  - 19: content packs, scenario and localization are built. They are decided as built; merging and mods stay (Proposed).
  - 17-ui-controls: the loading and error screens.
  - Roadmap: Phase 4 split into 4a-4c.

- [ ] **Step 6: Commit.** `git add -A && git commit -m "test: content pack end-to-end tests; docs: Phase 4a"`
