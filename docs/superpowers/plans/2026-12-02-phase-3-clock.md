# Phase 3: Simulation Clock and Game Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The date advances one day per tick at fixed speeds, on top of a plain-data game state with seeded
dice, with the calendar and speeds loaded from checked data files.

**Architecture:** `src/sim/` gains the calendar, dice and game state as pure functions over plain data.
Game data (calendar, speeds) are JSON files parsed by Zod in `src/data/game/` and passed into the rules.
A plain-TypeScript `GameClock` in `src/ui/` turns real seconds into days. A React hook drives it from
animation frames while the game is unpaused, the menu is closed and the page is visible. The top bar shows
its date.

**Tech Stack:** As Phase 2. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-02-phase-3-clock-design.md`. Builds on merged Phases 1-2.

## Global Constraints

- Branch `phase-3/clock` (already created from `master`; the spec is its first commit). One PR.
- No new dependencies.
- `src/sim/` imports nothing from `src/data/`, `src/ui/`, `src/render/`, `src/input/` or `src/app/`. It
  takes data as arguments, has no DOM types (its tsconfig), and never calls `Math.random` (a lint rule).
- Calendar: 12 months, 365 days, no leap years, real month names, start date **1 January 149**. Day number
  0 is 1 January of year 1.
- Speeds (days per second): x1 **0.5**, x2 **1**, x3 **2**, x4 **5**, x5 **10**.
- The clock runs only when `!paused && !menuOpen && document.visibilityState === 'visible'`. Holding time
  never changes `paused`. Real time per frame is capped at **0.25 s**. A partial day carries over across
  frames, speed changes and holds.
- Date format: `"<day> <Month name> <year>"`, e.g. `1 January 149`, `14 March 149`.
- Zod comes from `src/data/zod.ts`. Data files are bundled; nothing is read from disk at runtime.
- Component tests start with `// @vitest-environment jsdom` and call `afterEach(cleanup)`.

## Review Focus

- **React StrictMode mounting the clock twice:** two animation-frame loops would run time at double speed.
  The App must advance exactly one day for 2 s at x1 inside `<StrictMode>`. Pinned in Task 6.
- **Pausing or holding mid-day, then resuming:** the partial day is kept; no day is skipped or doubled.
  Pinned in Task 5.
- **A hidden page that still gets frames:** no day passes while hidden, whatever frames arrive. Pinned in
  Task 6.
- **Far-future dates:** day-number round trips hold at year 500 and year 10,000, the years past the soft
  end. Pinned in Task 1.
- **Menu opened and closed while running:** time holds behind it and resumes at the same speed, unpaused.
  Pinned in Task 6.

## File Map

| File | Responsibility |
|---|---|
| `src/sim/calendar.ts` | Calendar types, day number ↔ date, formatting |
| `src/sim/dice.ts` | Seeded generator over a plain state tuple |
| `src/sim/game.ts` | `GameState`, `GameRules`, `newGame`, `advanceDay`, `currentDate` |
| `src/sim/index.ts` | Re-exports |
| `eslint.config.js`, `tests/lint/sim-boundary.test.ts` | `Math.random` banned in `src/sim/` |
| `src/data/game/calendar.json`, `speeds.json`, `game-data.ts` | Data files, schemas, `gameData` |
| `src/ui/game-clock.ts` | Real time → days |
| `src/ui/use-game-clock.ts` | Animation frames, page visibility, React state |
| `src/ui/TopBar.tsx`, `src/ui/App.tsx` | Show the clock's date; decide when time runs |
| `src/wiki/placeholders.ts`, `text.ts`, `src/ui/wiki/ArticleView.tsx`, `SpeedsTable.tsx` | `{table:speeds}`, `{date:start}` |
| `src/data/wiki/topics.ts`, `articles/game-speed.md`, `articles/calendar.md` | Articles |
| `tests/e2e/clock.spec.ts` | End-to-end clock tests |

---

### Task 1: The calendar

**Files:** Create `src/sim/calendar.ts`, `src/sim/calendar.test.ts`.

**Interfaces:**
- Produces:
  - `interface Month { name: string; days: number }`
  - `interface Calendar { months: readonly Month[] }`
  - `interface GameDate { year: number; month: number; day: number }` (month and day from 1)
  - `daysInYear(calendar: Calendar): number`
  - `toDayNumber(calendar: Calendar, date: GameDate): number` (0 = 1 January of year 1)
  - `fromDayNumber(calendar: Calendar, dayNumber: number): GameDate`
  - `formatDate(calendar: Calendar, date: GameDate): string`

- [ ] **Step 1: Write the failing tests.** A test-local `REAL` calendar has the 12 real months (31, 28,
  31, 30, 31, 30, 31, 31, 30, 31, 30, 31).

```ts
test('day 0 is 1 January of year 1', () => {
  expect(fromDayNumber(REAL, 0)).toEqual({ year: 1, month: 1, day: 1 })
})
test('the start date round-trips', () => {
  const start = { year: 149, month: 1, day: 1 }
  expect(toDayNumber(REAL, start)).toBe(148 * 365)
  expect(fromDayNumber(REAL, toDayNumber(REAL, start))).toEqual(start)
})
test('month and year ends roll over', () => {
  const d = (y: number, m: number, day: number) => toDayNumber(REAL, { year: y, month: m, day })
  expect(fromDayNumber(REAL, d(149, 1, 31) + 1)).toEqual({ year: 149, month: 2, day: 1 })
  expect(fromDayNumber(REAL, d(149, 2, 28) + 1)).toEqual({ year: 149, month: 3, day: 1 })
  expect(fromDayNumber(REAL, d(149, 12, 31) + 1)).toEqual({ year: 150, month: 1, day: 1 })
})
test('every day round-trips across several years, and far in the future', () => {
  for (let n = 148 * 365; n < 152 * 365; n++) expect(toDayNumber(REAL, fromDayNumber(REAL, n))).toBe(n)
  for (const year of [500, 10_000]) {
    const date = { year, month: 12, day: 31 }
    expect(fromDayNumber(REAL, toDayNumber(REAL, date))).toEqual(date)
  }
})
test('a year has 365 days', () => expect(daysInYear(REAL)).toBe(365))
test('formats dates', () => {
  expect(formatDate(REAL, { year: 149, month: 1, day: 1 })).toBe('1 January 149')
  expect(formatDate(REAL, { year: 149, month: 3, day: 14 })).toBe('14 March 149')
})
```

- [ ] **Step 2: Run** `pnpm test src/sim`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** in `src/sim/calendar.ts`. Integer arithmetic only: year from
  `Math.floor(n / daysInYear)`, then walk the months.
- [ ] **Step 4: Run** `pnpm test src/sim && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add the game calendar`.

### Task 2: Seeded dice, and no Math.random in the rules

**Files:** Create `src/sim/dice.ts`, `src/sim/dice.test.ts`. Modify `eslint.config.js` (the `src/sim/**`
block), `tests/lint/sim-boundary.test.ts`.

**Interfaces:**
- Produces:
  - `type DiceState = readonly [number, number, number, number]` (unsigned 32-bit integers)
  - `seedDice(seed: number): DiceState`
  - `nextFloat(dice: DiceState): [value: number, next: DiceState]` (0 ≤ value < 1)
  - `rollDie(dice: DiceState, sides: number): [value: number, next: DiceState]` (1..sides)

- [ ] **Step 1: Write the failing tests.**

```ts
const roll = (dice: DiceState, n: number) => {
  const out: number[] = []
  for (let i = 0; i < n; i++) { const [v, next] = nextFloat(dice); out.push(v); dice = next }
  return out
}
test('the same seed gives the same rolls', () => expect(roll(seedDice(7), 50)).toEqual(roll(seedDice(7), 50)))
test('different seeds give different rolls', () => expect(roll(seedDice(1), 5)).not.toEqual(roll(seedDice(2), 5)))
test('the first rolls for seed 1 are pinned', () => {
  expect(roll(seedDice(1), 3)).toEqual(PINNED) // PINNED: the three values the generator gives, see Step 3
})
test('a d6 gives 1-6 and every face appears', () => {
  let dice = seedDice(3); const seen = new Set<number>()
  for (let i = 0; i < 600; i++) { const [v, next] = rollDie(dice, 6); expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(6); seen.add(v); dice = next }
  expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6])
})
test('floats stay in [0, 1)', () => { for (const v of roll(seedDice(9), 1000)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1) } })
test('the state survives JSON and continues the same sequence', () => {
  const [, after] = nextFloat(seedDice(5))
  expect(roll(JSON.parse(JSON.stringify(after)) as DiceState, 10)).toEqual(roll(after, 10))
})
test('nextFloat never changes the state it was given', () => {
  const dice = seedDice(4); const copy = [...dice]; nextFloat(dice)
  expect([...dice]).toEqual(copy)
})
// tests/lint/sim-boundary.test.ts
test('src/sim rejects Math.random', async () => {
  expect(await errorsFor('export const r = Math.random()', simFile)).toContain('no-restricted-properties')
})
```

- [ ] **Step 2: Run** `pnpm test src/sim tests/lint`. Expected: FAIL (module missing; lint rule absent).
- [ ] **Step 3: Implement.**
  - The generator is **sfc32**. Its four words are seeded by running **splitmix32** four times from the
    seed, then discarding the first 12 outputs.
  - `nextFloat` returns `output / 2**32`. `rollDie` returns `1 + Math.floor(float * sides)`.
  - All arithmetic uses `>>> 0` and `Math.imul`, so results are the same on every engine.
  - Fill `PINNED` with the three values the finished generator gives for seed 1, and ledger them as a
    ruling.
  - In `eslint.config.js` add `'no-restricted-properties': ['error', { object: 'Math', property:
    'random', message: 'Game rules use the seeded dice in src/sim/dice.ts' }]` to the `src/sim/**` block.
- [ ] **Step 4: Run** `pnpm test src/sim tests/lint && pnpm lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add seeded dice and ban Math.random in game rules`.

### Task 3: The game state

**Files:** Create `src/sim/game.ts`, `src/sim/game.test.ts`. Modify `src/sim/index.ts` (re-export
`calendar`, `dice`, `game`).

**Interfaces:**
- Consumes: Task 1 and Task 2 exports.
- Produces:
  - `interface GameRules { calendar: Calendar; startDate: GameDate }`
  - `interface GameState { day: number; dice: DiceState }`
  - `newGame(rules: GameRules, seed: number): GameState`
  - `advanceDay(state: GameState, rules: GameRules): GameState`
  - `currentDate(state: GameState, rules: GameRules): GameDate`

- [ ] **Step 1: Write the failing tests** (a test-local `RULES` with the real calendar and start 1 January
  149):

```ts
test('a new game starts on the start date with seeded dice', () => {
  const g = newGame(RULES, 42)
  expect(currentDate(g, RULES)).toEqual({ year: 149, month: 1, day: 1 })
  expect(g.dice).toEqual(seedDice(42))
})
test('advanceDay moves one day and leaves its input alone', () => {
  const g = newGame(RULES, 1); const before = structuredClone(g)
  expect(currentDate(advanceDay(g, RULES), RULES)).toEqual({ year: 149, month: 1, day: 2 })
  expect(g).toEqual(before)
})
test('a year of days lands on 1 January 150', () => {
  let g = newGame(RULES, 1)
  for (let i = 0; i < 365; i++) g = advanceDay(g, RULES)
  expect(currentDate(g, RULES)).toEqual({ year: 150, month: 1, day: 1 })
})
test('the state is plain data', () => {
  const g = advanceDay(newGame(RULES, 3), RULES)
  expect(JSON.parse(JSON.stringify(g))).toEqual(g)
})
```

- [ ] **Step 2: Run** `pnpm test src/sim`. Expected: FAIL.
- [ ] **Step 3: Implement.** `advanceDay` returns `{ ...state, day: state.day + 1 }`. A comment marks
  where later systems' daily and monthly work plug in.
- [ ] **Step 4: Run** `pnpm test src/sim && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add the game state and the daily step`.

### Task 4: Game data files

**Files:** Create `src/data/game/calendar.json`, `src/data/game/speeds.json`, `src/data/game/game-data.ts`,
`src/data/game/game-data.test.ts`.

**Interfaces:**
- Consumes: `Calendar`, `GameDate`, `GameRules` (types from `src/sim`).
- Produces:
  - `type SpeedTable = readonly [number, number, number, number, number]` (days per second, x1..x5)
  - `interface GameData { rules: GameRules; speeds: SpeedTable }`
  - `parseGameData(calendarJson: unknown, speedsJson: unknown): GameData`, which throws an `Error` whose
    message names the file (`calendar.json` / `speeds.json`) and the field
  - `gameData: GameData` (the bundled files, parsed at import)
  - File shapes: `calendar.json` = `{ "startDate": { "year": 149, "month": 1, "day": 1 }, "months": [{
    "name": "January", "days": 31 }, …] }`; `speeds.json` = `{ "daysPerSecond": [0.5, 1, 2, 5, 10] }`

- [ ] **Step 1: Write the failing tests**

```ts
test('the bundled data parses', () => {
  expect(gameData.speeds).toEqual([0.5, 1, 2, 5, 10])
  expect(gameData.rules.startDate).toEqual({ year: 149, month: 1, day: 1 })
  expect(gameData.rules.calendar.months.map((m) => m.name)).toEqual([
    'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
    'November', 'December'])
})
// calendarJson and speedsJson are the bundled files, imported with `import … from './calendar.json'`
const cal = structuredClone(calendarJson); const spd = structuredClone(speedsJson)
test.each([
  ['13 months', { ...cal, months: [...cal.months, { name: 'Extra', days: 0 }] }, spd, /calendar\.json.*months/],
  ['a 32-day month', { ...cal, months: cal.months.map((m, i) => (i === 0 ? { ...m, days: 32 } : m)) }, spd, /calendar\.json.*days/],
  ['a 364-day year', { ...cal, months: cal.months.map((m, i) => (i === 1 ? { ...m, days: 27 } : m)) }, spd, /calendar\.json.*365/],
  ['a start date that does not exist', { ...cal, startDate: { year: 149, month: 2, day: 30 } }, spd, /calendar\.json.*startDate/],
  ['a month without a name', { ...cal, months: cal.months.map((m, i) => (i === 0 ? { ...m, name: '' } : m)) }, spd, /calendar\.json.*name/],
  ['speeds out of order', cal, { daysPerSecond: [0.5, 2, 1, 5, 10] }, /speeds\.json.*increasing/],
  ['a zero speed', cal, { daysPerSecond: [0, 1, 2, 5, 10] }, /speeds\.json.*daysPerSecond/],
  ['four speeds', cal, { daysPerSecond: [1, 2, 5, 10] }, /speeds\.json.*daysPerSecond/],
])('rejects %s', (_, c, s, message) => expect(() => parseGameData(c, s)).toThrow(message))
```

- [ ] **Step 2: Run** `pnpm test src/data/game`. Expected: FAIL.
- [ ] **Step 3: Implement.** Zod schemas, with the cross-field rules (sum 365, start date exists,
  strictly increasing) as `superRefine` checks. Error messages are `"<file>: <path>: <message>"`.
- [ ] **Step 4: Run** `pnpm test src/data && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: load the calendar and speeds from checked data files`.

### Task 5: The clock

**Files:** Create `src/ui/game-clock.ts`, `src/ui/game-clock.test.ts`.

**Interfaces:**
- Consumes: `GameState`, `GameRules`, `advanceDay`, `newGame` (Task 3); `SpeedTable` (Task 4);
  `Speed` (`src/ui/ui-state.ts`).
- Produces:
  - `MAX_FRAME_SECONDS = 0.25`
  - `class GameClock { constructor(rules: GameRules, speeds: SpeedTable, state: GameState); get state():
    GameState; tick(realSeconds: number, running: boolean, speed: Speed): number }`. `tick` returns the
    days it ran.

- [ ] **Step 1: Write the failing tests** (a helper runs `n` frames of `1/60` s)

```ts
test('x1 runs one day in two seconds of frames', () => {
  const c = clock(); expect(frames(c, 119, 1)).toBe(0); expect(frames(c, 1, 1)).toBe(1)
})
test('x5 runs ten days in one second', () => expect(frames(clock(), 60, 5)).toBe(10))
test('nothing runs while held, and the partial day is kept', () => {
  const c = clock()
  frames(c, 60, 1) // half a day
  expect(c.tick(10, false, 1)).toBe(0)
  expect(frames(c, 60, 1)).toBe(1) // the other half completes it
})
test('changing speed keeps the partial day', () => {
  const c = clock(); frames(c, 60, 1) // 1 s at x1: half a day
  expect(c.tick(0.04, true, 5)).toBe(0) // +0.4 day: 0.9
  expect(c.tick(0.02, true, 5)).toBe(1) // +0.2 day: 1.1, so one day runs
})
test('a long frame runs at most a quarter second of time', () => {
  expect(clock().tick(5, true, 5)).toBe(2) // 0.25 s × 10 days/s = 2.5 → 2 days, 0.5 carried
})
test('the clock advances its state by the days it ran', () => {
  const c = clock(); frames(c, 60, 5)
  expect(c.state.day).toBe(newGame(RULES, 1).day + 10)
})
```

  Test values sit clearly on either side of a whole day, so floating point can't make a boundary flaky.
- [ ] **Step 2: Run** `pnpm test src/ui/game-clock.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Keep an accumulator in days. When running:
  `acc += min(realSeconds, MAX_FRAME_SECONDS) × speeds[speed - 1]`, then run `Math.floor(acc + 1e-9)` days
  with `advanceDay` and subtract them. When held: do nothing.
- [ ] **Step 4: Run** `pnpm test src/ui`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add the game clock`.

### Task 6: Time in the app

**Files:** Create `src/ui/use-game-clock.ts`, `src/ui/use-game-clock.test.tsx`. Modify `src/ui/TopBar.tsx`
(+ test), `src/ui/App.tsx`, `src/ui/App.test.tsx`.

**Interfaces:**
- Consumes: `GameClock` (Task 5), `gameData` (Task 4), `newGame`, `currentDate`, `formatDate`.
- Produces:
  - `type FrameSource = (onFrame: (seconds: number) => void) => () => void` (calls `onFrame` with the
    real seconds since the previous frame; returns a stop function)
  - `animationFrames: FrameSource` (`requestAnimationFrame` and timestamps; the first frame reports 0)
  - `useGameClock(options: { seed: number; running: boolean; speed: Speed; frames?: FrameSource }):
    string`, which returns the formatted current date and re-renders only when the day changes
  - `usePageVisible(): boolean` (`document.visibilityState` plus the `visibilitychange` event)
  - `TopBar` gains the prop `date: string`
  - `App` gains the optional props `seed?: number` (default: a fresh random seed from
    `crypto.getRandomValues`, chosen once per mount) and `frames?: FrameSource` (default
    `animationFrames`)

- [ ] **Step 1: Write the failing tests.** A test helper `manualFrames()` returns `{ source:
  FrameSource; advance(seconds: number): void }`, and `advance` calls every live listener inside `act`.

```ts
// App.test.tsx
test('the top bar shows the start date, and time runs when unpaused', () => {
  const f = manualFrames(); renderApp({ frames: f.source })
  expect(date()).toBe('1 January 149')
  f.advance(2) // paused: nothing
  expect(date()).toBe('1 January 149')
  press('speed.pause'); press('speed.set5')
  f.advance(0.2); f.advance(0.2) // 2 × 0.2 s × 10 = 4 days
  expect(date()).toBe('5 January 149')
})
test('time holds behind the game menu and resumes at the same speed', () => {
  const f = manualFrames(); renderApp({ frames: f.source })
  press('speed.pause'); press('speed.set5')
  press('menu.escape'); f.advance(0.2)
  expect(date()).toBe('1 January 149')
  press('menu.escape'); f.advance(0.2)
  expect(date()).toBe('3 January 149')
  expect(screen.getByTestId('speed-display').textContent).toBe('x5')
})
test('time holds while the page is hidden, whatever frames arrive', () => {
  const f = manualFrames(); renderApp({ frames: f.source })
  press('speed.pause'); press('speed.set5')
  setVisibility('hidden'); f.advance(0.2)
  expect(date()).toBe('1 January 149')
  setVisibility('visible'); f.advance(0.2)
  expect(date()).toBe('3 January 149')
})
test('under StrictMode the clock still runs once, not twice', () => {
  const f = manualFrames(); renderApp({ frames: f.source, strict: true })
  press('speed.pause') // x1
  for (let i = 0; i < 8; i++) f.advance(0.25) // 2 s
  expect(date()).toBe('2 January 149')
})
// TopBar.test.tsx: renders the `date` prop in data-testid="date"
```

  `setVisibility` redefines `document.visibilityState` and dispatches `visibilitychange`; reset it in
  `afterEach`. `renderApp` gains options for `frames`, `seed` (default 1) and `strict` (wraps in
  `<StrictMode>`).
- [ ] **Step 2: Run** `pnpm test src/ui`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `useGameClock` keeps the `GameClock` in a ref, created once, and subscribes to `frames` in an effect
    whose cleanup stops it. StrictMode's mount, unmount, mount must leave one subscription.
  - It reads `running` and `speed` through a ref, so frame callbacks always see the latest values without
    resubscribing.
  - `App` computes `running = !state.paused && !state.menuOpen && pageVisible`.
- [ ] **Step 4: Run** `pnpm test && pnpm lint && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: run the clock in the app and show its date`.

### Task 7: Wiki: speeds, calendar and the time articles

**Files:**
- Modify `src/wiki/placeholders.ts` (+ test), `src/wiki/text.ts` (+ test), `src/ui/wiki/ArticleView.tsx`
  (+ test), `src/data/wiki/topics.ts`, `src/data/wiki/articles/game-speed.md`, `src/data/wiki/articles.test.ts`
- Create `src/ui/wiki/SpeedsTable.tsx`, `src/data/wiki/articles/calendar.md`

**Interfaces:**
- Consumes: `gameData` (Task 4), `formatDate`.
- Produces:
  - Placeholders: `{table:speeds}` (a table: Speed, Days per second, Time per day, from `gameData.speeds`)
    and `{date:start}` (`formatDate` of `gameData.rules.startDate`, i.e. `1 January 149`).
  - `placeholderProblem` accepts them and rejects other `date:` arguments.
  - A new topic `{ id: 'time', title: 'Time' }` after Controls.
  - Rows from one helper, `speedRows(speeds: SpeedTable): { speed: number; daysPerSecond: number; perDay:
    string }[]`, shared by the table and the plain text. `perDay` reads `2 seconds`, `1 second`,
    `0.5 seconds`, `0.2 seconds` or `0.1 seconds`.

- [ ] **Step 1: Write the failing tests**

```ts
// placeholders.test.ts
test('time placeholders', () => {
  expect(placeholderProblem('table', 'speeds', defaultKeyBindings)).toBeNull()
  expect(placeholderProblem('date', 'start', defaultKeyBindings)).toBeNull()
  expect(placeholderProblem('date', 'today', defaultKeyBindings)).toMatch(/today/)
})
test('speed rows come from the data', () => {
  expect(speedRows([0.5, 1, 2, 5, 10]).map((r) => [r.speed, r.daysPerSecond, r.perDay])).toEqual([
    [1, 0.5, '2 seconds'], [2, 1, '1 second'], [3, 2, '0.5 seconds'], [4, 5, '0.2 seconds'], [5, 10, '0.1 seconds']])
})
// text.test.ts
test('time placeholders resolve in plain text', () => {
  expect(articlePlainText(parseArticle('a', header + 'From {date:start}.'), defaultKeyBindings)).toContain('From 1 January 149.')
  expect(articlePlainText(parseArticle('a', header + '{table:speeds}'), defaultKeyBindings)).toContain('x5 10 0.1 seconds')
})
// ArticleView.test.tsx
test('the speeds table and start date render from the data', () => {
  render(view('{date:start}\n\n{table:speeds}'))
  expect(document.body.textContent).toContain('1 January 149')
  expect(screen.getByText('x1').closest('tr')!.textContent).toContain('2 seconds')
})
// articles.test.ts: the expected topics become
//   [['using-the-wiki', 'moving-the-map', 'hotkeys', 'panels-and-menu', 'map-modes', 'game-speed'], ['calendar']]
```

- [ ] **Step 2: Run** `pnpm test src/wiki src/ui/wiki src/data/wiki`. Expected: FAIL.
- [ ] **Step 3: Implement**, then write the articles.
  - The placeholder kinds read the bundled `gameData` directly. Unlike key bindings, game data never
    changes while the game runs.
  - Rewrite `game-speed.md`:
    - the speed keys and the `{table:speeds}` table;
    - choosing a speed doesn't unpause;
    - time stops behind the game menu and while the window is hidden, and keeps running in a visible
      window you've clicked away from;
    - opening the wiki pauses;
    - a link to [Calendar](wiki:calendar).
  - `calendar.md` (topic `time`, order 1, keywords "date, month, year, day, calendar, start"):
    - the game starts on `{date:start}`;
    - one day per tick, 12 months, 365 days, no leap years;
    - month names may change as the Second Age calendar is settled;
    - a link back to Game speed and pausing.
- [ ] **Step 4: Run** `pnpm test && pnpm format:check`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: describe game time in the wiki`.

### Task 8: End-to-end tests and docs

**Files:** Create `tests/e2e/clock.spec.ts`. Modify the docs listed below and `AGENTS.md`.

- [ ] **Step 1: Write the e2e tests** (same setup as `layout.spec.ts`; `date = () =>
  page.getByTestId('date')`)

```ts
test('paused at start, the date stays put', async () => {
  await expect(date()).toHaveText('1 January 149')
  await page.waitForTimeout(1000)
  await expect(date()).toHaveText('1 January 149')
})
test('at x5 the date moves; paused again, it stops', async () => {
  await page.keyboard.press('5'); await page.keyboard.press('Space')
  await expect(date()).not.toHaveText('1 January 149', { timeout: 2000 })
  await page.keyboard.press('Space')
  const stopped = await date().textContent()
  await page.waitForTimeout(1000)
  await expect(date()).toHaveText(stopped!)
})
test('the game menu holds time until it closes', async () => {
  await page.keyboard.press('5'); await page.keyboard.press('Space')
  await expect(date()).not.toHaveText('1 January 149', { timeout: 2000 })
  await page.keyboard.press('Escape')
  const held = await date().textContent()
  await page.waitForTimeout(1000)
  await expect(date()).toHaveText(held!)
  await page.keyboard.press('Escape')
  await expect(date()).not.toHaveText(held!, { timeout: 2000 })
})
```

- [ ] **Step 2: Run** `pnpm build:e2e && pnpm test:e2e`. Expected: all pass (26 existing + 3 new).
- [ ] **Step 3: Update the docs.**
  - **Overview, Campaign shape:** the calendar (12 months, 365 days, no leap years, real month names for
    now) and the speed table, both decided 2026-12-02.
  - **UI and Controls:** time holds behind the game menu and while the window is hidden, but not when the
    window is merely unfocused; the speed table.
  - **Tech and Workflow:** the game state is plain data advanced one day at a time; seeded sfc32 dice
    live in the state; game data are JSON files checked by Zod in `src/data/game/` and passed into the
    rules; a clock outside the rules runs whole days from real time.
  - **Roadmap:** the Phase 3 row drops "player commands", and the Phase 5 row gains "player commands (the
    first: building)".
  - **Open Questions:** the calendar's structure is resolved (2026-12-02); its month names stay open.
  - **AGENTS.md Rules:** "Game rules take the data they need as arguments and never call `Math.random`; use
    the dice in `src/sim/dice.ts`."
- [ ] **Step 4: Run** `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `test: add clock end-to-end tests` and `docs: record the Phase 3 clock decisions`.
