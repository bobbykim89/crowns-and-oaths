# Phase 14b: Saving and Loading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The player can save a game under a name, quick save with Ctrl+S, and find an autosave from each 1 January. They can load any save from the title screen or the game menu, and use Continue. A loaded game plays on exactly as if it had never been saved.

**Architecture:**
- **A save is a snapshot:** the `GameState` as JSON, with a header. The window can't touch the disk, so a new preload bridge, `window.gameSaves`, asks the main process to list, write, read and delete saves.
- **The main process owns the files.** `src/app/main/save-store.ts` picks each file's name from the save's kind (and, for a named save, a hash of the name), so no name can reach outside `saves/`. It gzips the header line and the state line together, writes atomically, rotates the autosaves, and can read a header alone.
- **The renderer owns the meaning.** `src/data/saves/save-file.ts` builds headers, checks a header against this build (game version, base pack version, build ID), and decodes a state.
- **The UI:**
  - a Load screen, used from the title and from the game menu;
  - a Save dialog in the game menu;
  - a `useSaving` hook in `App` for the quick save and the autosave;
  - the Shell's Continue and Load.

**Tech Stack:** TypeScript, React, Electron (main, sandboxed preload, IPC), Node `zlib` and `fs/promises`, Vitest, Playwright, Zod (via `src/data/zod.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-17-phase-14-game-flow-design.md`. The sections that apply:
- Delivery (14b);
- Decided with the developer (older saves refused; a save is a snapshot);
- Approaches;
- Goals 14b;
- "Rules: saves (14b)", all of it;
- UI;
- Data (the "Saving and loading" wiki article);
- Non-goals and Anti-goals;
- Testing (the save items);
- Docs to update (UI and Controls' Saving, Modding, Tech and Workflow).

**Design sources:** `docs/design/17-ui-controls.md` (Saving, Screens) and `docs/design/19-modding-content-localization.md` (saves store text IDs).

## Global Constraints

- **Headless rules:** nothing in this plan changes `src/sim/`, which still imports nothing from the other layers.
- **Visible text:** every string the player reads is a key in `content/base/localization/en/ui.yaml`, named in `src/ui/text-keys.ts`. That includes the refusal reasons, the kind markers and the notices.
- **Zod and TDD:** use `import { z } from '../zod'` (or the right relative path). Each step's test is written and seen to fail before the code.
- **The window can't read the disk (AGENTS.md):** saves go through the preload bridge only. The preload uses only `contextBridge` and `ipcRenderer`. Every main-process handler checks `event.sender === win.webContents`.
- **Only inside `saves/` (spec):** read and delete take a file name, which must match `^(quick|autosave-[1-3]|save-[0-9a-f]{16})\.crowns$`. Anything else is refused without touching the disk. Write never takes a path.
- **Nothing crashes on a bad file (spec):** every read is guarded. A damaged file is listed as damaged, never thrown to the window.
- **e2e never touches the developer's saves:** every e2e launch gets its own temporary user-data folder.

## Decisions this plan makes (for the developer to check)

1. **The extension** is `.crowns`, the spec's open name. The file is gzip holding two lines: the header as JSON, a newline, then the state as JSON. The list reads only the first line, unzipping as a stream until the newline.
2. **File names:**
   - the quick save is `quick.crowns`;
   - the autosaves are `autosave-1.crowns` to `autosave-3.crowns`;
   - a named save is `save-` plus the first 16 hex digits of the SHA-256 of its name, then `.crowns`.

   The same name is always the same file, so "save over it?" is asked by name, and any name, such as `../x`, is safe.
3. **The build ID:**
   - production builds stamp the first 12 characters of the git commit, overridden by `CROWNS_BUILD_ID` when set;
   - dev, e2e and unit-test builds stamp `test`;
   - a production build where git can't be read stamps `unknown`.
4. **Shape-checking a same-build save** checks only the top level: `day`, `player`, `countries`, `records` and `campaign`. It also checks that the header's country is the state's player. The build ID already guarantees the code that wrote it is the code reading it.
5. **Continue** loads the newest save this build can load. A refused or damaged save is skipped. Continue is greyed when no save can load.
6. **The autosave** is written when the day crosses into a new year, not only on a day that is exactly 1 January, so a fast clock that jumps over 1 January still saves. It isn't written for the day a game starts or loads on.
7. **Every save's name** is "{country}, {date}" at first. The quick save and the autosaves keep that name, and the list marks them "Quick save" and "Autosave". The Save dialog's name box trims spaces and takes at most 60 characters; an empty name greys Save.
8. **"When it was saved"** shows the real date and time in the language's format (`Intl.DateTimeFormat`, through a new `Text.dateTime`).
9. **A failed write** shows the notice "The game couldn't be saved", so a save is never lost silently.
10. **Esc on Save and Load:**
    - in a game, Esc goes back from the Save or Load screen to the game menu (a new `UiState.menuScreen`);
    - on the title screen's Load, Esc goes back to the title.

## Review Focus

1. **Speed 5 jumps over 1 January.** When one frame advances several days, from 30 December to 2 January, the autosave must still be written, once. Test in Task 7.
2. **Event pop-ups.** A save made while an event pop-up waits for an answer loads with the pop-up waiting again, and the clock held. Test in Task 2.
3. **A crash leaves junk in `saves/`.** A leftover `.tmp` file, a zero-byte `.crowns` file and a stray `notes.txt`: the list must show the zero-byte file as damaged and ignore the other two. Test in Task 3.
4. **Continue when the newest save is refused.** Continue loads the newest save that can load, and is greyed when none can. Test in Task 5.
5. **Two names that differ only in case** ("Leon" and "leon") are two saves, while the same name asks before writing over it. Tests in Tasks 3 and 6.

---

### Task 1: The build stamp

**Files:**
- Create: `scripts/build-stamp.ts`, `scripts/build-stamp.test.ts`, `src/ui/build-info.ts`
- Modify: `electron.vite.config.ts` (renderer `define`), `vitest.config.ts` (`define`), `src/app/renderer/env.d.ts` (declare the two globals)

**Interfaces:**
- Produces:
  - `buildId(mode: string, env: Record<string, string | undefined>, gitCommit: () => string): string` in `scripts/build-stamp.ts`;
  - the globals `__GAME_VERSION__` and `__BUILD_ID__` (strings);
  - `GAME_VERSION` and `BUILD_ID` exported from `src/ui/build-info.ts`.

- [ ] **Step 1: Write the failing test** `scripts/build-stamp.test.ts`:

```ts
test('a production build stamps its commit; dev and e2e stamp "test"', () => {
  expect(buildId('production', {}, () => '1b99ec286c0a7f00')).toBe('1b99ec286c0a')
  expect(buildId('e2e', {}, () => 'abc')).toBe('test')
  expect(buildId('development', {}, () => 'abc')).toBe('test')
})
test('CROWNS_BUILD_ID overrides the commit, and an unreadable git gives "unknown"', () => {
  expect(buildId('production', { CROWNS_BUILD_ID: 'r1' }, () => 'abc')).toBe('r1')
  expect(buildId('production', {}, () => { throw new Error('no git') })).toBe('unknown')
})
test('unit tests see the test stamp and the package version', () => {
  expect(__BUILD_ID__).toBe('test')
  expect(__GAME_VERSION__).toBe(packageJson.version)
})
```

- [ ] **Step 2: Run it.** Run `pnpm vitest run scripts/build-stamp.test.ts`. Expected: FAIL (the module is missing).
- [ ] **Step 3: Implement.**
  - Write `buildId`.
  - In `electron.vite.config.ts`, use the config's function form to read `mode`. The renderer's `define` gets `__GAME_VERSION__` (from `package.json`) and `__BUILD_ID__` (from `buildId(mode, process.env, () => execSync('git rev-parse HEAD').toString().trim())`), both `JSON.stringify`'d.
  - In `vitest.config.ts`, `define` the same two globals, with `'test'` as the build.
  - `src/ui/build-info.ts` re-exports them as `GAME_VERSION` and `BUILD_ID`.
- [ ] **Step 4: Run it.** Expected: PASS. Then run `pnpm typecheck && pnpm build`. Expected: both pass, and `out/renderer` holds the commit.
- [ ] **Step 5: Commit:** `feat(app): stamp the game version and build ID into the renderer`.

### Task 2: The save file's meaning

**Files:**
- Create: `src/data/saves/save-file.ts`, `src/data/saves/save-file.test.ts`

**Interfaces:**
- Consumes: `GAME_VERSION` and `BUILD_ID` (callers pass them in; this module stays pure).
- Produces:

```ts
export type SaveKind = 'manual' | 'quick' | 'auto'
export interface SaveStamp { game: string; pack: string; build: string }
export interface SaveHeader extends SaveStamp {
  format: 1; name: string; kind: SaveKind; country: string; day: number; difficulty: string; savedAt: number
}
export type SaveRefusal =
  | { kind: 'version'; saved: string; current: string }
  | { kind: 'pack'; saved: string; current: string }
  | { kind: 'build' }
  | { kind: 'damaged' }
export function newSaveHeader(game: GameState, stamp: SaveStamp, kind: SaveKind, name: string, savedAt: number): SaveHeader
export function encodeState(game: GameState): string
export function readHeader(header: unknown): SaveHeader | null          // Zod; null when malformed
export function saveRefusal(header: unknown, stamp: SaveStamp): SaveRefusal | null
export function decodeSave(header: unknown, state: string, stamp: SaveStamp):
  { ok: true; game: GameState } | { ok: false; refusal: SaveRefusal }
```

A refusal is checked in order: a malformed header means damaged; then the game version, then the pack, then the build.

- [ ] **Step 1: Write the failing tests** (base content through `tests/support/base-content`):
  - `'a state survives encoding and decoding, as the same JSON'`. Compare `JSON.stringify(decoded)` with `JSON.stringify(game)`. JSON keeps no `-0` and no `undefined` properties, and neither changes play.
  - `'a game played a year, saved, loaded and played another year equals one played two years straight'`. Use `newGame(rules, 7, 'seirone', { ai: true })` and `advanceDay` 365 times. Compare `JSON.stringify` of the two end states. Give the test a 120 s timeout.
  - `'a save made while an event waits loads with it waiting'`. Put an event in the player's `pending` with the rules' `fireEvent`, as the e2e hook does. Encode and decode, and check that the decoded player's `pending` is non-empty and equal to the original's. The clock's hold is read from `pending`, so it holds again.
  - `'another game version, pack version or build is refused with its reason'`:
    - `{ kind: 'version', saved: '0.0.9', current: '0.1.0' }`;
    - the pack equivalent;
    - `{ kind: 'build' }`.
  - `'a damaged header or state is reported, not thrown'`:
    - `null`, `{}`, and a header missing `day` give `damaged`;
    - a state of `'{"day":'` gives `damaged`;
    - a state whose player isn't the header's country gives `damaged`.
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/data/saves`. Expected: FAIL (the module is missing).
- [ ] **Step 3: Implement** `save-file.ts`. Write `headerSchema` with `z.object({...}).strict()` over the header's fields, and `stateSchema` as `z.object({ day: z.number().int(), player: z.string(), countries: z.record(z.string(), z.unknown()), records: z.record(z.string(), z.unknown()), campaign: z.object({}).passthrough() }).passthrough()`.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(data): save headers, refusals and decoding`.

### Task 3: The main process's save store, and the bridge

**Files:**
- Create: `src/app/save-api.ts`, `src/app/main/save-store.ts`, `src/app/main/save-store.test.ts`
- Modify: `src/app/main/index.ts`, `src/app/preload/index.ts`, `src/app/renderer/env.d.ts`, `tests/e2e/launch-app.ts`

**Interfaces:**
- Consumes: `SaveHeader` and `SaveKind` (types only) from Task 2.
- Produces:

```ts
// src/app/save-api.ts
export interface RawSaveEntry { file: string; header: unknown | null }   // null: unreadable
export interface GameSavesApi {
  list(): Promise<RawSaveEntry[]>
  write(header: SaveHeader, state: string): Promise<string>              // resolves to the file written
  read(file: string): Promise<{ header: unknown; state: string } | null>
  remove(file: string): Promise<void>
}
export const SAVE_CHANNELS = { list: 'saves:list', write: 'saves:write', read: 'saves:read', remove: 'saves:remove' } as const

// src/app/main/save-store.ts
export const SAVE_FILE: RegExp            // the file-name pattern in Global Constraints
export function saveFileFor(header: Pick<SaveHeader, 'kind' | 'name'>, autos: readonly { file: string; savedAt: number | null }[]): string
export function encodeSaveFile(header: SaveHeader, state: string): Buffer   // gzip of header + '\n' + state
export function saveStore(dir: string): GameSavesApi
```

For an autosave, `saveFileFor` picks the first missing `autosave-N`. When all three exist, it picks the one with the oldest `savedAt`; an unreadable one counts as oldest.

- [ ] **Step 1: Write the failing tests** in `save-store.test.ts`. Use a fresh `mkdtemp` folder per test.
  - `'a save written is listed by its header and read back whole'`.
  - `'names can't escape saves/'`:
    - `read` and `remove` of `'../x.crowns'`, `'a/b.crowns'`, `'..\\x.crowns'`, `'notes.txt'` and `'save-XYZ.crowns'` resolve to `null` or do nothing;
    - a file planted one folder up survives `remove('../planted.crowns')`;
    - writing a save named `'../../evil'` creates exactly one file, inside the folder.
  - `'the same name is the same file; names differing in case are two'`. Check `saveFileFor` for "Leon" twice and for "leon".
  - `'the write is atomic: a failed write leaves the old save whole'`:
    - first, after a write, no `.tmp` file is left;
    - then write a save, make the folder read-only (`chmod 0o500`), and check that a second write of the same name rejects;
    - finally `read` still returns the first save. Restore the mode in `finally`.
  - `'the autosave rotation keeps 3, overwriting the oldest'`. After 5 autosaves with rising `savedAt`, the list holds 3 autosaves with the 3 newest `savedAt`.
  - `'junk in the folder: a .tmp and a stray file are ignored, a zero-byte save is damaged'`.
  - `'the header is read without unzipping the whole state'`. Write a save with a 5 MB state, and check that `list()` returns its header.
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/app/main/save-store.test.ts`. Expected: FAIL (the module is missing).
- [ ] **Step 3: Implement.**
  - **The store.** Create the folder on first use. `write` writes to `<file>.tmp`, then `rename`s. The header is read with `createReadStream` piped through `createGunzip`, collecting until the first `\n`, then destroying the stream. Every read sits in a `try`, and a failure gives `header: null` or `null`.
  - **`index.ts`.** `ipcMain.handle` each of the four channels with the sender check, on `saveStore(join(app.getPath('userData'), 'saves'))`. In e2e builds, when `CROWNS_USER_DATA_DIR` is set, call `app.setPath('userData', …)` before `whenReady`.
  - **The preload** exposes `gameSaves`.
  - **`env.d.ts`** declares `gameSaves?: GameSavesApi`.
  - **`launchApp`** still returns the `ElectronApplication`, so no call site changes. It takes a new option, `userData?: string`, and sets `CROWNS_USER_DATA_DIR` to it, or to a fresh folder from a new export, `newUserData(): Promise<string>` (an `mkdtemp` under the OS temp folder).
- [ ] **Step 4: Run them.** Expected: PASS. Then run `pnpm typecheck && pnpm build:e2e && pnpm test:e2e`. Expected: all pass, with every launch now using its own folder.
- [ ] **Step 5: Commit:** `feat(app): the save store and the gameSaves bridge`.

### Task 4: The save list's text

**Files:**
- Create: `src/ui/save-list-view.ts`, `src/ui/save-list-view.test.ts`, `tests/support/memory-saves.ts`
- Modify: `src/data/localization.ts` (`Text.dateTime`), `src/data/localization.test.ts`, `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts`

**Interfaces:**
- Consumes: `readHeader`, `saveRefusal`, `SaveStamp` (Task 2); `RawSaveEntry` and `GameSavesApi` (Task 3).
- Produces:

```ts
// Text gains:
dateTime(ms: number): string    // Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })

export interface SaveRow {
  file: string
  name: string                  // the header's name, or "Unreadable save"
  country: string | null        // the country's name
  date: string | null           // the in-game date
  savedAt: string | null        // "Saved {when}"
  kind: string | null           // "Quick save", "Autosave", or null for a named save
  refusal: string | null        // the reason, or null when it loads
  newest: number                // savedAt in ms, for sorting; unreadable rows sort last
}
export function saveRows(entries: readonly RawSaveEntry[], content: GameContent, stamp: SaveStamp): SaveRow[]  // newest first
export function defaultSaveName(game: GameState, content: GameContent): string                                  // "{country}, {date}"
export function memorySaves(): GameSavesApi & { files: Map<string, { header: SaveHeader; state: string }> }    // test support
```

`memorySaves` names its files with Task 3's `saveFileFor`, so tests see the real naming.

- [ ] **Step 1: Write the failing tests:**
  - `'dateTime formats a real moment in the language'`. `createText(table).dateTime(Date.UTC(2026, 11, 17, 12))` contains `2026` and `Dec`.
  - `'rows come newest first, marked by kind, with the country and date'`. Use a quick save, an autosave and a named save with different `savedAt`.
  - `'a refused save shows its reason, and a damaged one sorts last as "Unreadable save"'`. The reasons are exactly:
    - "Made with version 0.0.9; this is 0.1.0";
    - "Made with base pack version 0.0.9; this is 0.1.0";
    - "Made with another build of the game";
    - "This file is damaged".
  - `'the default name is the country and the date'`. Seirone on day 1 gives "Seirone, 1 January 149".
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/ui/save-list-view.test.ts src/data/localization.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Add these keys under `ui.saves` in `ui.yaml`, and name each in `UI_TEXT`:
  - `title: Load`
  - `saveTitle: Save`
  - `name: Name`
  - `save: Save`
  - `load: Load`
  - `delete: Delete`
  - `back: Back`
  - `none: No saves yet`
  - `quick: Quick save`
  - `auto: Autosave`
  - `savedAt: 'Saved {when}'`
  - `unreadable: Unreadable save`
  - `defaultName: '{country}, {date}'`
  - `refused.version: 'Made with version {saved}; this is {current}'`
  - `refused.pack: 'Made with base pack version {saved}; this is {current}'`
  - `refused.build: Made with another build of the game`
  - `refused.damaged: This file is damaged`
  - `overwriteAsk: 'A save named {name} already exists. Save over it?'`
  - `overwrite: Save over it`
  - `cancel: Cancel`
  - `deleteAsk: "Delete {name}? It can't be undone."`
  - `loadAsk: 'Load {name}? Progress since your last save is lost.'`
  - `saved: Game saved`
  - `failed: "The game couldn't be saved"`
- [ ] **Step 4: Run them.** Expected: PASS, and the localization key test passes.
- [ ] **Step 5: Commit:** `feat(ui): the save list's rows and text`.

### Task 5: The Load screen, and Continue and Load on the title

**Files:**
- Create: `src/ui/LoadScreen.tsx`, `src/ui/LoadScreen.test.tsx`
- Modify: `src/ui/TitleScreen.tsx` and its test, `src/ui/Shell.tsx` and its test, `src/ui/Root.tsx` and its tests, `src/app/renderer/main.tsx`, `src/ui/global.css`

**Interfaces:**
- Consumes:
  - `saveRows`, `memorySaves` (Task 4);
  - `decodeSave` (Task 2);
  - `GAME_VERSION` and `BUILD_ID` (Task 1);
  - `GameSavesApi` (Task 3).
- Produces:

```ts
// LoadScreen
interface LoadScreenProps {
  saves: GameSavesApi
  stamp: SaveStamp
  onLoad: (game: GameState) => void
  onBack: () => void
  askFirst: boolean        // true in a game: "Load {name}? …" before loading
  escapeKey: boolean       // true on the title: the screen's own Esc listener backs out
}
// Shell: ShellProps gains `saves: GameSavesApi`; Screen gains { kind: 'load' }
// Root: RootProps gains `savesApi: GameSavesApi`, passed to Shell
// TitleScreen: props gain onContinue?: () => void (absent: greyed) and onLoad: () => void
export function currentStamp(content: GameContent): SaveStamp   // in src/ui/build-info.ts
```

- [ ] **Step 1: Write the failing tests:**
  - `LoadScreen`:
    - `'lists saves newest first, loads one, and deletes one after asking'`;
    - `'a refused save is greyed with its reason and can still be deleted'`;
    - `'in a game, loading asks first'`;
    - `'Esc backs out when it has its own key'`;
    - `'a save that turns out damaged when read is marked so, not thrown'`. The fake's `read` returns `null`.
  - `Shell`:
    - `'Continue loads the newest save that can load'`. Use a refused save newer than a good one; the game shown is the good one's day.
    - `'Continue is greyed with no loadable save'`.
    - `'Load opens the list; Back returns to the title'`.
    - `'a loaded game opens paused on its own date and country'`.
  - `TitleScreen`: Continue presses when given `onContinue`, Load presses, and Settings stays greyed with the Phase 14 note.
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/ui/LoadScreen.test.tsx src/ui/Shell.test.tsx src/ui/TitleScreen.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The Shell lists the saves each time the title shows, to decide Continue.
  - Load and Continue go through `decodeSave` and then `play(game)`. A load the decoder refuses re-lists, showing the reason.
  - `main.tsx` passes `window.gameSaves` and throws, as it does for the other bridges, when it is missing.
  - The Load screen's rows are buttons in the game menu's panel style: name, country and date, "Saved …", the kind marker, a Delete button, and the reason in place of Load when refused.
- [ ] **Step 4: Run them.** Expected: PASS. Then run `pnpm typecheck`.
- [ ] **Step 5: Commit:** `feat(ui): the Load screen, Continue and Load on the title`.

### Task 6: Save and Load in the game menu

**Files:**
- Create: `src/ui/SaveDialog.tsx`, `src/ui/SaveDialog.test.tsx`
- Modify:
  - `src/ui/ui-state.ts` and its test;
  - `src/ui/GameMenu.tsx` and its test;
  - `src/ui/App.tsx` and its test (`renderApp` passes `memorySaves()`);
  - `src/ui/Shell.tsx`;
  - `content/base/localization/en/ui.yaml` (`menu.leaveAsk`).

**Interfaces:**
- Consumes: `LoadScreen` (Task 5), `defaultSaveName`, `saveRows` (Task 4), `newSaveHeader`, `encodeState` (Task 2).
- Produces:
  - `UiState.menuScreen: 'main' | 'save' | 'load'` and the `UiEvent` `{ type: 'menuScreen'; screen: 'main' | 'save' | 'load' }`;
  - `AppProps` gain `saves: GameSavesApi` and `onLoad: (game: GameState) => void`;
  - `GameMenu` props gain `onOpenSave` and `onOpenLoad`;
  - the `SaveDialog` props are `{ saves, defaultName, onSave(name: string): Promise<boolean>, onBack }`.

- [ ] **Step 1: Write the failing tests:**
  - `ui-state`:
    - `'Esc on the Save or Load screen goes back to the game menu'` (`menuScreen` becomes `'main'` and `menuOpen` stays true);
    - `'opening the menu shows its main screen'`.
  - `SaveDialog`:
    - `'it lists the saves already made, newest first'`;
    - `'the name starts as the country and date, and Save writes it'`;
    - `'an existing name asks before saving over it; a name differing in case does not'`;
    - `'an empty name greys Save; names are trimmed and cut at 60'`.
  - `GameMenu`: Save and Load are enabled and open their screens; Settings stays greyed.
  - `App`:
    - `'saving from the menu writes the game as it stands, and says so'` (the "Game saved" notice);
    - `'loading from the menu asks, then hands the game to the Shell'`;
    - `'a failed write says the game couldn't be saved'`. The fake's `write` rejects.
  - `'Exit to title asks "Leave this game? Progress since your last save is lost."'`.
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/ui/ui-state.test.ts src/ui/SaveDialog.test.tsx src/ui/GameMenu.test.tsx src/ui/App.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The App renders the Save dialog or the Load screen (with `askFirst` and no `escapeKey`) inside the menu's backdrop when `menuScreen` isn't `'main'`.
  - The Shell passes `onLoad={play}`.
  - Saving uses `newSaveHeader(gameRef.current, currentStamp(content), 'manual', name, Date.now())` and `encodeState(gameRef.current)`.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(ui): Save and Load in the game menu`.

### Task 7: The quick save and the autosave

**Files:**
- Create: `src/ui/use-saving.ts`
- Modify: `src/ui/App.tsx` and its test, `src/ui/action-info.ts` and its test

**Interfaces:**
- Consumes: Task 6's save path (move it into the hook), `defaultSaveName`.
- Produces:

```ts
export function useSaving(options: {
  saves: GameSavesApi; content: GameContent; game: GameState; gameRef: { current: GameState }
  showNotice: (text: string) => void
}): { save(kind: SaveKind, name: string): Promise<boolean> }
```

The hook writes the autosave when `game.day`'s year is greater than the year of the day it last saw. It starts from the day it mounted on, and only while the campaign isn't over.

- [ ] **Step 1: Write the failing tests:**
  - `action-info`: `comingNote('game.quickSave')` is `null`.
  - `App`:
    - `'Ctrl+S quick saves with no question, and says "Game saved"'`. The fake holds `quick.crowns` with kind `quick`.
    - `'the year's turn writes an autosave, once'`. Start on 31 December 150 through `startGame` with the day set, step the frames into the new year, and check that one autosave exists. Step on to 2 January and check there is still one.
    - `'a fast clock that jumps over 1 January still autosaves'`. Run at speed 5 with one large frame from 30 December to 2 January.
    - `'no autosave on the day a game starts or loads'`. Start on 1 January 151, and check the fake is empty after mount.
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/ui/App.test.tsx src/ui/action-info.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `handleAction` handles `'game.quickSave'` by calling `save('quick', defaultSaveName(...))` and returns.
  - Remove `game.quickSave` from `COMING`. The Save button's tooltip then shows Ctrl+S with no note.
- [ ] **Step 4: Run them.** Expected: PASS. Then run `pnpm test`.
- [ ] **Step 5: Commit:** `feat(ui): quick save on Ctrl+S, and a yearly autosave keeping 3`.

### Task 8: e2e

**Files:**
- Create: `tests/e2e/saves.spec.ts`
- Modify: `tests/e2e/launch-app.ts` (add `writeSaveFile(userData: string, header: SaveHeader, state: string)`, using `encodeSaveFile` and `saveFileFor` from Task 3, into `<userData>/saves/`)

**Interfaces:**
- Consumes: `launchApp`'s temporary user-data folder (Task 3), `startNewGame` (14a).

- [ ] **Step 1: Write the failing tests** in `saves.spec.ts`:
  - `'save, exit to title, Continue: the same date and country'`:
    - start as Leon and let a few days pass;
    - in the menu, Save, then Save, and see "Game saved";
    - Exit to title, then Leave;
    - Continue: the `date` test ID matches, and `stat-faction` contains "Bond".
  - `'Ctrl+S quick saves, and Load lists it marked "Quick save"'`.
  - `'a save from another version is refused with its reason, and can be deleted'`. Take a folder from `newUserData()`, `writeSaveFile` a header with `game: '0.0.9'` into it, `launchApp({ userData })`, open Load on the title, see "Made with version 0.0.9; this is 0.1.0", then Delete and confirm. The list then reads "No saves yet".
- [ ] **Step 2: Run them.** Run `pnpm build:e2e && pnpm exec playwright test tests/e2e/saves.spec.ts`. Expected: FAIL at the first missing step if any task left a gap; otherwise PASS. Record which in the ledger.
- [ ] **Step 3: Fix any gap it shows**, test-first in the owning unit test.
- [ ] **Step 4: Run the whole of `pnpm test:e2e`.** Expected: PASS.
- [ ] **Step 5: Commit:** `test(e2e): save, Continue, quick save and a refused save`.

### Task 9: The wiki and the docs

**Files:**
- Create: `content/base/wiki/en/saving-and-loading.md`
- Modify:
  - `src/data/content/base-pack.test.ts` (the pinned article list);
  - `content/base/wiki/en/hotkeys.md` or `panels-and-menu.md` (link it);
  - `docs/design/17-ui-controls.md` (Saving: "Built (14b)", with the file names, the rotation and the refusals);
  - `docs/design/19-modding-content-localization.md` (saves store text IDs, and refuse other versions and builds);
  - `docs/design/18-tech-workflow.md` (where saves live, the bridge, the build ID).

- [ ] **Step 1: Write the failing test.** Add `'saving-and-loading'` to the pinned list in its topic. Run `pnpm vitest run src/data/content/base-pack.test.ts`. Expected: FAIL.
- [ ] **Step 2: Write the article.** It covers:
  - named saves, the quick save (Ctrl+S) and the autosave;
  - Load and Continue;
  - why a save from another version or build is refused;
  - where the files are (`saves/` in the user-data folder).

  Link it from the menu article.
- [ ] **Step 3: Run it.** Expected: PASS, with every link and placeholder checked.
- [ ] **Step 4: Update the three design docs**, then run `pnpm format:check`.
- [ ] **Step 5: Commit:** `docs: Phase 14b's saving and loading`.

### Finish

Run the full ready check: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`, and `pnpm test:soak`. Then do the final whole-branch review and one fix pass, as the workflow says.
