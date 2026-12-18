# Phase 14c: Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The player can rebind keys, turn fullscreen and the autosave on or off, and choose the language, from the title screen or the game menu. Key names follow the keyboard layout, and every setting survives a restart.

**Architecture:**
- **One file, owned by the main process.** `settings.json` in the user-data folder is read and changed only by `src/app/main/settings-store.ts`, through a new preload bridge, `window.gameSettings`. A change is a patch of top-level fields, merged and written atomically, one at a time. The main process reads `fullscreen` itself, to open the window fullscreen and to record the window's real state whenever it changes.
- **The renderer owns the meaning.** `src/data/settings/settings.ts` checks the raw file with Zod, field by field. The player's keys are stored on top of the bindings table as per-action overrides. `src/input/rebinding.ts` holds the rules for moving a key and finding clashes.
- **One context carries the settings.** `Root` reads the settings, the keyboard layout and the content, then provides them through `src/ui/settings-context.tsx`. Tooltips, the wiki's key names, the map's input controller and the Settings screen all read the player's keys from there.
- **Languages are already in the pack files.** `loadContent` parses every `localization/<id>/` folder. `contentInLanguage` swaps only the text and the wiki, so changing language mid-game keeps the game, its rules and its map.

**Tech Stack:** TypeScript, React, Electron (main, sandboxed preload, IPC), Chromium's Keyboard Map API (`navigator.keyboard.getLayoutMap()`), Vitest, Playwright, Zod (via `src/data/zod.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-17-phase-14-game-flow-design.md`. The sections that apply:
- Delivery (14c);
- Decided with the developer (languages and mods wait; there is still a Language setting);
- Goals 14c;
- "Rules: settings (14c)", all of it;
- UI;
- Data (`language.name`, the **Settings** wiki article);
- Non-goals and Anti-goals ("Keys that lock the player out");
- Testing (the Settings unit items, and the e2e "rebind a panel key, restart, and find it kept");
- Docs to update (UI and Controls' Settings, Modding's Language setting, Tech and Workflow, Roadmap).

**Design sources:** `docs/design/17-ui-controls.md` (Hotkeys, Screens) and `docs/design/19-modding-content-localization.md` (localization fallback to English).

## Global Constraints

- **Headless rules:** nothing in this plan changes `src/sim/`.
- **Visible text:** every string the player reads is a key in `content/base/localization/en/`, named in `src/ui/text-keys.ts`. Key names (Esc, Page Up, letters) stay the AGENTS.md exception for hotkey names.
- **Zod and TDD:** use `import { z } from '../zod'` (or the right relative path). Each step's test is written and seen to fail before the code.
- **The window can't read the disk (AGENTS.md):** settings go through the preload bridge only. The preload uses only `contextBridge` and `ipcRenderer`. Every main-process handler checks `event.sender === win.webContents`.
- **A missing or damaged file means the defaults, and the next change rewrites it (spec).** Nothing in a settings file can crash the game or lock a key away.
- **Esc can't be rebound (spec),** and Settings can't be closed while an action is unbound.
- **e2e never touches the developer's settings:** e2e launches already get their own user-data folder (14b), and `settings.json` lives there.

## Decisions this plan makes (for the developer to check)

1. **The file** holds `{ "keys": {...}, "fullscreen": false, "autosave": true, "language": "en" }`. `keys` maps an action ID to its full list of chords, only for actions the player changed. A field that is missing or wrong takes its default; the others are kept.
2. **Keys the file can't change:** an override for `menu.escape`, an empty list, an unknown action, and any chord on the Escape key are dropped when the file is read. No settings file can leave an action unbound or take Esc.
3. **Two slots per action.** Changing a slot keeps the first two chords and drops any more (zoom's third and fourth keys). There is no way to clear a slot (the spec has none); Reset to defaults restores everything.
4. **How a new key is stored:**
   - **by position** (`code`) for map movement and the speed digits (`pan.*`, `speed.set1` to `speed.set5`), and for any key whose `KeyboardEvent.key` isn't a single character (F2, Home, Space, the arrows);
   - **by letter** (`key`, lower case) for the rest.

   Ctrl or Cmd is kept as `ctrl`. Alt combinations, bare modifiers (Shift, Control, Alt, Meta) and Escape are never captured.
5. **A clash** means two chords with the same `ctrl` and the same identity on the player's layout. A position chord's identity is the character the layout prints on that key, or the code when it prints none. A letter chord's identity is its letter. With no layout, identities are QWERTY's (`KeyW` is `w`). So on AZERTY, a letter binding `z` clashes with `pan.up`'s `KeyW`.
6. **Key names:**
   - a position chord on a letter key (`KeyW`) shows the layout's character, upper-cased (`Z` on AZERTY);
   - digit keys keep their digit, which every layout prints;
   - named keys keep the existing labels (Esc, Page Up, Up).

   The layout is read once at startup. If it can't be read, names are QWERTY's.
7. **Groups on the Settings screen**, in table order within each:
   - **Time:** `speed.*`;
   - **Panels:** `panel.*`;
   - **The map:** `pan.*`, `zoom.*`, `mapMode.*`, `camera.home`;
   - **The game:** `menu.escape`, `game.quickSave`, `window.fullscreen`.

   `menu.escape` shows its key with its slots greyed, and its tooltip says Esc always opens the game menu.
8. **Keys are saved when Settings closes.** The screen edits a draft. Back writes the keys and is greyed while any action is unbound, with a line saying why. Fullscreen, autosave and the language take effect, and are saved, at once.
9. **Esc in Settings is the screen's own.** A capture-phase window listener takes every keystroke while a slot waits for a key, and Esc always. Esc cancels a slot that is waiting. With an action unbound, it does nothing. Otherwise it goes back where Settings was opened from. In a game, the UI reducer ignores `menu.escape` while `menuScreen` is `'settings'`, so one Esc can never close the whole menu (the 14b Save-dialog bug).
10. **Fullscreen has one source of truth: the window.** The main process opens the window fullscreen when the file says so. It records `fullscreen` in the file and tells the renderer on every `enter-full-screen` and `leave-full-screen`, so F11, the Settings toggle and the window manager all stay in step. `GameWindowApi` gains `setFullscreen(on)` and `onFullscreenChange(listener)`; F11 keeps `toggleFullscreen()`.
11. **Languages:**
    - every `localization/<id>/` folder is parsed at startup, and a folder without `language.name` is a content problem on the error screen;
    - `en` is required and listed first, the rest by ID;
    - a missing key falls back to English;
    - wiki articles come from `wiki/<id>/`, falling back to `wiki/en/` article by article;
    - a settings file naming a language the pack doesn't have shows English.
12. **Two 14b leftovers are fixed here** (the developer saw them in 14b's deferred minors):
    - the game menu's Save tooltip no longer names Ctrl+S, which is the quick save, not the Save dialog;
    - on the title's Load screen, Esc while the Delete question is open cancels the question instead of leaving the screen.

## Review Focus

1. **A hand-edited or half-written `settings.json`** (bad JSON, an unknown action, `menu.escape` rebound, an empty key list, Escape bound to a panel) gives the defaults for those parts and never locks a key away. Test in Task 1.
2. **Changing the language mid-game** keeps the game: the same day, panels and selection, with the clock still running. The top bar's date follows the new language at once. Test in Task 4.
3. **AZERTY:** binding a letter that a position key already prints (`z` while `pan.up` holds `KeyW`) is a clash. It moves the key and leaves `pan.up` unbound in red. Test in Task 2.
4. **Esc in Settings in a game** cancels a waiting slot only. With an action unbound it does nothing, and otherwise it goes back to the game menu. It never closes the menu in one press. Tests in Task 6 (App) and Task 8 (e2e).
5. **Fullscreen changed outside Settings** (F11, or the window manager) shows in the Settings toggle and is remembered at the next start. Tests in Task 3 (main) and Task 5 (Root).

---

### Task 1: The settings file's meaning

**Files:**
- Create: `src/data/settings/settings.ts`, `src/data/settings/settings.test.ts`

**Interfaces:**
- Produces:

```ts
export type KeyOverrides = Partial<Record<ActionId, readonly KeyChord[]>>
export interface Settings { keys: KeyOverrides; fullscreen: boolean; autosave: boolean; language: string }
export const defaultSettings: Settings // { keys: {}, fullscreen: false, autosave: true, language: 'en' }
export function parseSettings(raw: unknown): Settings
export function bindingsWith(keys: KeyOverrides): KeyBindings
export function overridesOf(bindings: KeyBindings): KeyOverrides // actions whose chords differ from the defaults
```

- [ ] **Step 1: Write the failing tests:**
  - `'a missing or damaged file gives the defaults'`: `null`, `'text'`, `[]`, and `{ fullscreen: 'yes' }` (a bad field), checked against the defaults field by field.
  - `'a good file is kept'`: `{ keys: { 'panel.economy': [{ key: 'k' }] }, fullscreen: true, autosave: false, language: 'xx' }`.
  - `"keys a file can't change are dropped"`: overrides for `menu.escape`, for `'no.such'`, an empty list for `panel.trade`, and `{ code: 'Escape' }` on `panel.wiki`. `bindingsWith` of the result is the default table.
  - `'the player's keys sit on top of the table, and overridesOf finds them again'`: `bindingsWith({ 'panel.economy': [{ key: 'k' }] })['panel.economy']` is `[{ key: 'k' }]`, `pan.up` is unchanged, and `overridesOf` of it returns `{ 'panel.economy': [{ key: 'k' }] }`.
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/data/settings/settings.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement `settings.ts`.** Check each field with its own schema and use the default on failure (`.catch`). Chords are `{ code: string, ctrl?: boolean }` or `{ key: string, ctrl?: boolean }`, strict.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(data): the settings file and the player's keys over the table`.

### Task 2: The rules for moving a key

**Files:**
- Create: `src/input/rebinding.ts`, `src/input/rebinding.test.ts`

**Interfaces:**
- Consumes: `KeyBindings`, `KeyChord`, `ActionId`, `defaultKeyBindings`.
- Produces:

```ts
/** What the player's layout prints on each physical key, from KeyboardEvent.code to a character. */
export type KeyboardLayout = ReadonlyMap<string, string>
export const FIXED_ACTIONS: ReadonlySet<ActionId> // menu.escape
export const ACTION_GROUPS: readonly { id: 'time' | 'panels' | 'map' | 'game'; actions: readonly ActionId[] }[]
export function chordIdentity(chord: KeyChord, layout: KeyboardLayout | null): string
export function chordFor(action: ActionId, keystroke: { code: string; key: string; ctrl: boolean; alt: boolean }): KeyChord | null
export function assignKey(bindings: KeyBindings, action: ActionId, slot: 0 | 1, chord: KeyChord, layout: KeyboardLayout | null): KeyBindings
export function unboundActions(bindings: KeyBindings): ActionId[]
```

- [ ] **Step 1: Write the failing tests:**
  - `'moving a taken key leaves the other action unbound'`: `assignKey(defaults, 'panel.trade', 0, { key: 'e' }, null)` gives `panel.trade` `[{ key: 'e' }]`, gives `panel.economy` `[]`, and `unboundActions` is `['panel.economy']`.
  - `'a slot replaces only itself, and extras go'`: assigning slot 1 of `zoom.in` to `{ code: 'KeyZ' }` leaves `[{ key: '+' }, { code: 'KeyZ' }]`. The same key in both slots is kept once.
  - `'on AZERTY a letter clashes with the position key that prints it'`: with the layout `new Map([['KeyW', 'z'], ['KeyZ', 'w']])`, assigning `{ key: 'z' }` to `panel.trade` unbinds `pan.up`. With no layout it doesn't.
  - `'map movement and the speed digits are stored by position, the rest by letter'`: `chordFor('pan.up', { code: 'KeyZ', key: 'z', ctrl: false, alt: false })` is `{ code: 'KeyZ' }`; `chordFor('panel.trade', { code: 'KeyQ', key: 'a', ... })` is `{ key: 'a' }`; `chordFor('panel.trade', { code: 'F2', key: 'F2', ... })` is `{ code: 'F2' }`; Ctrl+K gives `{ key: 'k', ctrl: true }`.
  - `"Esc can't be rebound"`: `chordFor` returns null for Escape, an Alt combination and a bare `ShiftLeft`. `FIXED_ACTIONS` holds `menu.escape`, and `assignKey` to `menu.escape` returns the bindings unchanged.
  - `'the groups hold every action once'`: the union of `ACTION_GROUPS` is every key of `defaultKeyBindings`, with no repeats.
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/input/rebinding.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `rebinding.ts`** to Decisions 3 to 5 and 7. `chordIdentity` prefixes `ctrl+` when `ctrl` is set. Its no-layout fallback matches `qwertyName` in `src/input/keys.ts`; reuse it, exporting it if needed.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(input): moving a key, clashes on the player's layout, and the action groups`.

### Task 3: The settings store, the bridge and fullscreen at start

**Files:**
- Create: `src/app/settings-api.ts`, `src/app/main/settings-store.ts`, `src/app/main/settings-store.test.ts`
- Modify:
  - `src/app/window-api.ts`, `src/app/main/window-commands.ts` and its test;
  - `src/app/main/window-options.ts` and its test;
  - `src/app/main/index.ts`, `src/app/preload/index.ts`;
  - `src/app/renderer/env.d.ts`, `src/app/renderer/main.tsx`;
  - `tests/support/` (a `memorySettings()` fake, like `memorySaves()`).

**Interfaces:**
- Produces:

```ts
// settings-api.ts
export interface GameSettingsApi {
  read(): Promise<unknown> // the file's JSON, or null when missing or damaged
  change(patch: Record<string, unknown>): Promise<void> // merges top-level fields
}
export const SETTINGS_CHANNELS: { read: 'settings:read'; change: 'settings:change' }
// settings-store.ts
export function settingsStore(file: string): GameSettingsApi
// window-api.ts: GameWindowApi gains
setFullscreen(on: boolean): void
onFullscreenChange(listener: (on: boolean) => void): () => void
// window-options.ts
export function mainWindowOptions(preloadPath: string, options?: { fullscreen?: boolean }): BrowserWindowConstructorOptions
// tests/support/memory-settings.ts
export function memorySettings(initial?: unknown): GameSettingsApi & { file: unknown }
```

- [ ] **Step 1: Write the failing tests:**
  - `settings-store`:
    - `'a missing or damaged file reads as null'`;
    - `'a change merges into the file, over a damaged one too'`;
    - `'two changes at once both land'` (`Promise.all` of `{ autosave: false }` and `{ language: 'xx' }`);
    - `'a change that fails to write leaves the old file whole'` (the folder made read-only, as in `save-store.test.ts`);
    - `'a patch that is not a plain object is refused'` (an array, null).
  - `window-options`: `'the window opens fullscreen when asked'`.
  - `window-commands`: a new `setFullscreen` channel sets the given flag. A non-boolean does nothing.
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/app`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The store writes `<file>.tmp`, then renames it, one change at a time (a promise chain, as `saveStore` does).
  - `index.ts`:
    - reads the settings before creating the window, and opens it fullscreen when `fullscreen === true`;
    - handles both channels with the sender check;
    - on the window's `enter-full-screen` and `leave-full-screen`, calls `change({ fullscreen })` and sends `window:fullscreen-changed` with the flag.
  - The preload exposes `gameSettings` and wires `onFullscreenChange` to that event, returning a function that removes the listener.
  - `main.tsx` checks `window.gameSettings` exists, as it does the others.
  - Every `GameWindowApi` fake in the tests (`grep -rn "toggleFullscreen:" src tests`) gains the two new methods.
- [ ] **Step 4: Run them.** Expected: PASS. Then run `pnpm build:e2e && pnpm exec playwright test tests/e2e/new-game.spec.ts`. Expected: PASS (the app still starts).
- [ ] **Step 5: Commit:** `feat(app): the settings store, the gameSettings bridge, and fullscreen remembered`.

### Task 4: Languages in the content

**Files:**
- Modify:
  - `src/data/content/load-content.ts` and its test;
  - `src/ui/use-game-clock.ts` and `src/ui/App.test.tsx`;
  - `content/base/localization/en/` (a new `language.yaml`: `language: { name: English }`);
  - `src/data/content/base-pack.test.ts`.

**Interfaces:**
- Produces:

```ts
// GameContent gains
language: string // the language its text is in
languages: readonly { id: string; name: string }[] // en first
// load-content.ts
export function contentInLanguage(content: GameContent, language: string): GameContent
```

- [ ] **Step 1: Write the failing tests:**
  - `load-content`:
    - `'every language folder is read, each named by its own language.name'`: the test pack plus `localization/xx/ui.yaml` holding `language: { name: Test }` and `date: { format: '{year}/{month}/{day}' }`;
    - `'a language folder without language.name is a problem'`;
    - `'another language falls back to English key by key, and article by article'`: `contentInLanguage(content, 'xx')` reads xx's `date.format` and English's other keys, and takes `wiki/xx/<id>.md` over the English article of that ID only;
    - `'an unknown language gives English'`;
    - `'the rules and the map are the same objects in every language'`.
  - `base-pack`: `'the base pack has English, named English'`.
  - `App`: `'changing the language mid-game keeps the game, and the date follows at once'`. Play a few days, rerender with `contentInLanguage(content, 'xx')`, and see the same day as `149/January/…` with the selected province still selected.
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/data/content/load-content.test.ts src/data/content/base-pack.test.ts src/ui/App.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Keep each language's table and wiki sources on `GameContent` in a field only `contentInLanguage` reads (`locales`).
  - `contentInLanguage` returns `content` itself for its own language and for an unknown ID. Otherwise it builds a new `Text` with `createText(merged, { language: id })`.
  - `useGameClock` formats `date` from the current `text` at render, not when the day was stored, so a new `text` shows at once.
- [ ] **Step 4: Run them.** Expected: PASS. Then run `pnpm test`.
- [ ] **Step 5: Commit:** `feat(data): every language folder, with English beneath, swapped without touching the game`.

### Task 5: The player's settings in the window

**Files:**
- Create: `src/ui/settings-context.tsx`, `src/ui/keyboard-layout.ts` and their tests
- Modify:
  - `src/ui/hotkey-label.ts` and its test;
  - every caller of `buttonTooltip`, `hotkeyLabel` and `keyLabels`: `TopBar`, `BottomBar`, `TitleScreen`, `CloseButton`, `PeaceDialog`, `GameMenu`, `wiki/ArticleView`, `wiki/HotkeysTable`, `wiki/WikiPanel`;
  - `src/wiki/search.ts`, `src/wiki/text.ts`, `src/wiki/placeholders.ts`;
  - `src/input/controller.ts` and its test, `src/ui/MapView.tsx`;
  - `src/ui/App.tsx`, `src/ui/use-saving.ts`, `src/ui/Root.tsx` and their tests.

**Interfaces:**
- Consumes: Tasks 1 to 4.
- Produces:

```ts
// hotkey-label.ts
export interface Keys { bindings: KeyBindings; layout: KeyboardLayout | null }
export const defaultKeys: Keys
export function chordLabel(chord: KeyChord, layout?: KeyboardLayout | null): string
export function hotkeyLabel(action: ActionId, keys?: Keys): string | null
export function keyLabels(action: ActionId, keys?: Keys): string[]
export function buttonTooltip(text: Text, keys: Keys, name: string, action: ActionId | null, note?: string): string
// settings-context.tsx
export interface PlayerSettings {
  settings: Settings
  keys: Keys
  change(patch: Partial<Pick<Settings, 'keys' | 'autosave' | 'language'>>): void
  setFullscreen(on: boolean): void
}
export function PlayerSettingsProvider(props: { value: PlayerSettings; children: ReactNode }): JSX.Element
export function usePlayerSettings(): PlayerSettings // the defaults outside a provider
export function useButtonTooltip(): (name: string, action: ActionId | null, note?: string) => string
// keyboard-layout.ts
export function readKeyboardLayout(nav?: Navigator): Promise<KeyboardLayout | null>
// controller.ts: InputController gains
setBindings(bindings: KeyBindings): void
// The wiki's createWiki, articlePlainText and hotkeyRows take `keys: Keys` where they took `bindings`; validateWiki keeps `bindings`.
// Root gains the prop settingsApi: GameSettingsApi
```

- [ ] **Step 1: Write the failing tests:**
  - `hotkey-label`:
    - `'position keys show what the layout prints'`: `chordLabel({ code: 'KeyW' }, azerty)` is `Z`, `Digit1` stays `1`, and `PageUp` stays `Page Up`;
    - `'tooltips show the player's keys'`: `buttonTooltip(text, { bindings: bindingsWith({ 'panel.economy': [{ key: 'k' }] }), layout: null }, 'Economy', 'panel.economy')` is `Economy (K)`.
  - `keyboard-layout`: a fake `navigator.keyboard.getLayoutMap()` gives its map. No `keyboard`, or a rejection, gives null.
  - `controller`: `'setBindings takes effect on the next key'`.
  - `Root`:
    - `'the settings file's keys reach the tooltips'`;
    - `'a damaged or unreadable settings file gives the defaults'`;
    - `'a fullscreen change from the window updates the settings'`;
    - `'the settings language is shown, and an unknown one is English'`.
  - `App`: `'with the autosave off, the year's turn writes none'`.
  - The wiki: `'the Hotkeys table and {key:} show the player's keys'`.
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/ui src/wiki src/input`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `Root`:
    - loads the content, `settingsApi.read()` (a rejection counts as null) and the layout together, and shows the loading screen until all three are in;
    - holds `Settings` in state and applies `parseSettings`;
    - `change` sets its state at once and calls `settingsApi.change(patch)`, ignoring a failure (the next change rewrites the file);
    - subscribes to `windowApi.onFullscreenChange`;
    - passes `contentInLanguage(content, settings.language)` to the app, memoised on both.
  - `MapView` builds its controller with `usePlayerSettings().keys.bindings` and calls `setBindings` when they change.
  - `App` builds the wiki with the player's keys. `useSaving` takes `autosave: boolean` and writes no autosave when it is off.
  - `main.tsx` passes `window.gameSettings` to `Root`.
- [ ] **Step 4: Run them.** Expected: PASS. Then run `pnpm test`.
- [ ] **Step 5: Commit:** `feat(ui): the player's keys, layout and settings reach every tooltip, the wiki and the map`.

### Task 6: The Settings screen

**Files:**
- Create: `src/ui/SettingsScreen.tsx`, `src/ui/SettingsScreen.test.tsx`
- Modify:
  - `src/ui/ui-state.ts` and its test (`MenuScreen` gains `'settings'`);
  - `src/ui/GameMenu.tsx` and its test (Settings enabled, `onOpenSettings`);
  - `src/ui/TitleScreen.tsx` and its test (Settings enabled, `onSettings`);
  - `src/ui/Shell.tsx` and its test (a `{ kind: 'settings' }` screen);
  - `src/ui/App.tsx` and its test;
  - `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts` (remove `comingPhase14` and its text once nothing uses it);
  - `src/ui/global.css`.

**Interfaces:**
- Consumes: `usePlayerSettings`, `ACTION_GROUPS`, `FIXED_ACTIONS`, `assignKey`, `chordFor`, `unboundActions`, `overridesOf`, `chordLabel`, `content.languages`.
- Produces: `SettingsScreen` props `{ onBack: () => void }`. The `ui.settings.*` keys:
  - `title: Settings`, `keys: Keys`;
  - the groups `time: Time`, `panels: Panels`, `map: The map`, `game: The game`;
  - `pressKey: 'Press a key (Esc cancels)'`, `unbound: Unbound`;
  - `bindAll: 'Every action needs a key before you leave'`, `escFixed: 'Esc always opens the game menu'`;
  - `reset: Reset to defaults`, `fullscreen: Fullscreen`, `autosave: Autosave every year`;
  - `language: Language`, `on: On`, `off: Off`, `back: Back`.

- [ ] **Step 1: Write the failing tests:**
  - `SettingsScreen`:
    - `'it lists every action by group with two slots, Esc greyed'`;
    - `'a slot takes the next key, and a taken key leaves its old action unbound in red'` (Economy's slot to T, so Trade reads Unbound);
    - `'Back is greyed while an action is unbound, then saves the keys'` (`change` is called once with `{ keys: overridesOf(...) }`);
    - `'Esc cancels a waiting slot, does nothing while an action is unbound, and otherwise goes back'`;
    - `'Reset to defaults puts every key back'`;
    - `'the fullscreen and autosave toggles, and the language list, take effect at once'`.
  - `ui-state`: `'Esc on the Settings screen is left to it'` (with `menuScreen: 'settings'`, `menu.escape` returns the same state).
  - `App`: `'Settings opens from the game menu, keeps time held, and Esc goes back to the menu'`. Fire a DOM `keydown` Escape on `window`, then `press('menu.escape')`, and see the game menu.
  - `Shell`: `'Settings opens from the title, and Back returns'`.
  - `TitleScreen`, `GameMenu`: Settings is enabled.
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/ui/SettingsScreen.test.tsx src/ui/ui-state.test.ts src/ui/App.test.tsx src/ui/Shell.test.tsx src/ui/TitleScreen.test.tsx src/ui/GameMenu.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** to Decisions 7 to 9. The keystroke listener is `window.addEventListener('keydown', fn, { capture: true })`. It calls `stopImmediatePropagation()` and `preventDefault()` on every key it takes. The language list is a column of `GameButton`s with `pressed` on the current one. The fullscreen toggle calls `setFullscreen`.
- [ ] **Step 4: Run them.** Expected: PASS. Then run `pnpm test`.
- [ ] **Step 5: Commit:** `feat(ui): the Settings screen, from the title and the game menu`.

### Task 7: Two 14b leftovers

**Files:**
- Modify: `src/ui/GameMenu.tsx`, `src/ui/LoadScreen.tsx` and their tests

- [ ] **Step 1: Write the failing tests:**
  - `GameMenu`: `"Save's tooltip names no key"` (`getByTitle('Save')`).
  - `LoadScreen`: `'Esc while the Delete question is open cancels the question'` (`escapeKey: true`; `onBack` isn't called, and the row is still listed).
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/ui/GameMenu.test.tsx src/ui/LoadScreen.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** The Save button's tooltip is its name. The Load screen's Esc listener closes `asking` when it is set, and only otherwise calls `onBack`.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit:** `fix(ui): the Save tooltip, and Esc in the Load screen's Delete question`.

### Task 8: e2e

**Files:**
- Create: `tests/e2e/settings.spec.ts`

- [ ] **Step 1: Write the tests:**
  - `'rebind a panel key, restart, and find it kept'`:
    - with one `newUserData()` folder kept across two launches, open Settings from the title;
    - set Economy's first slot to K, then Back;
    - start a new game, press K, and see the Economy panel; E opens nothing;
    - close and relaunch on the same folder, start a game, and press K again;
    - delete the folder at the end, as `saves.spec.ts` does.
  - `'Esc in Settings goes back to the game menu'`: in a game, press Esc, click Settings, press Esc, and see the game menu still open.
  - `'a taken key leaves its action unbound, and Back waits'`: set Economy's first slot to T, and see Trade's row read Unbound and Back greyed.
- [ ] **Step 2: Run them.** Run `pnpm build:e2e && pnpm exec playwright test tests/e2e/settings.spec.ts`. Expected: PASS, or FAIL at the first gap an earlier task left; record which in the ledger.
- [ ] **Step 3: Fix any gap it shows,** test-first in the owning unit test.
- [ ] **Step 4: Run all of `pnpm test:e2e`.** Expected: PASS.
- [ ] **Step 5: Commit:** `test(e2e): rebinding survives a restart, and Esc in Settings`.

### Task 9: The wiki and the docs

**Files:**
- Create: `content/base/wiki/en/settings.md`
- Modify:
  - `src/data/content/base-pack.test.ts` (the pinned article list);
  - `content/base/wiki/en/hotkeys.md` and `panels-and-menu.md` (link it; the menu line names Settings);
  - `docs/design/17-ui-controls.md` (a Settings section, "Built (14c)", and the Screens list);
  - `docs/design/19-modding-content-localization.md` (the Language setting built);
  - `docs/design/18-tech-workflow.md` (`settings.json`, the bridge, fullscreen's source of truth);
  - `docs/design/roadmap.md` (14b and 14c built 2026-12-17; Phase 14 done);
  - `AGENTS.md` (the hotkey-names exception no longer says "QWERTY until Phase 14", and the preload bridges include `window.gameSettings`).

- [ ] **Step 1: Write the failing test.** Add `'settings'` to the controls topic in the pinned list, after `'hotkeys'`. Run `pnpm vitest run src/data/content/base-pack.test.ts`. Expected: FAIL.
- [ ] **Step 2: Write the article.** It covers:
  - opening Settings;
  - the two slots, how a key moves and leaves another action unbound, and why Esc is fixed;
  - Reset to defaults;
  - key names that follow the layout;
  - fullscreen, the autosave and the language;
  - that settings are kept between sessions.

  The wiki has no code spans; use bold.
- [ ] **Step 3: Run it.** Expected: PASS, with every link and placeholder checked.
- [ ] **Step 4: Update the docs,** then run `pnpm format:check`.
- [ ] **Step 5: Commit:** `docs: Phase 14c's settings`.

### Finish

Run the full ready check: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`, and `pnpm test:soak`. Then do the final whole-branch review and one fix pass, as the workflow says.
