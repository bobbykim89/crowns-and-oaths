# Phase 3: Simulation Clock and Game Data (Design)

Date: 2026-12-02. Status: draft, awaiting the developer's approval.
Roadmap: [Phase 3](../../design/roadmap.md). Source doc: [Overview: Campaign shape](../../design/00-overview.md#campaign-shape).
Builds on the merged Phase 1 app frame and Phase 2 wiki.

## Intent

Time starts to move. Until now the date has been fixed at 1 January 149 and the speed controls only
changed a label. After this phase the date advances one day per tick, and pause and speeds 1-5 really
control it. The developer judges the phase by playing: unpause, change speeds, watch the date, and decide
whether each speed feels right.

Behind the scenes the phase starts the game rules (`src/sim/`, empty until now) in the shape every later
system will use: one game state made of plain data, advanced one day at a time, with seeded dice inside
it so a game replays exactly. It also sets the pattern for game data: data files checked by a schema
before the game uses them.

## Goals

- **The date advances** one day per tick while the game runs, shown in the top bar.
- **Speeds 1-5 run at fixed rates** (developer's decision): the same on every computer.

  | Speed | Days per second | Feel |
  |---|---|---|
  | x1 | 0.5 (2 seconds per day) | a month in about a minute |
  | x2 | 1 | |
  | x3 | 2 | a year in about 3 minutes |
  | x4 | 5 | |
  | x5 | 10 | 149 to 500 in about 3.6 hours |

  x1, x3 and x5 were agreed with the developer; x2 and x4 are Claude's fill-ins between them. All five are
  tuning values in a data file.
- **Pause and speed controls work for real**: Space, 1-5, > and <, and the top-bar buttons, exactly as
  Phase 1 wired them.
- **A calendar**: 12 months, 365 days, no leap years. Month names and lengths live in a data file, so
  naming the Second Age months later (an open question, needed by Phase 7) is a data change.
- **Seeded dice** inside the game state: the same seed gives the same rolls, and saving the state later
  (Phase 14) will resume the same sequence.
- **Game data from checked files**: the calendar and the speed table load from JSON files checked by Zod
  schemas, the same way the map already does.
- **The wiki** describes how time works in this build, with the speed table shown from the data file.

## Non-goals

- **Player commands.** The roadmap lists them under Phase 3, but nothing in this phase changes the game
  state on the player's behalf: pause and speed control the clock, not the game rules. The command path
  arrives in Phase 5 with its first real command (building), so it is designed around a real case.
  *(Claude's proposal; moves one roadmap item.)*
- **Anything that happens on a new day or month.** No economy, events or AI yet. The day loop has the
  place where they will plug in, and nothing else.
- **Saving and loading** (Phase 14), though the game state is plain data so it can be saved later.
- **Year 500 and game over** (Phase 14).
- **Month names for the Second Age.** Real month names stay until the developer names them.
- **A background thread for the game rules** (see Approaches).

## Anti-goals

- **Speeds that drift** with frame rate or computer speed. x5 is 10 days per second on a slow laptop and
  a fast desktop alike.
- **A burst of days after a stall.** If the window freezes for a second (or the computer sleeps), the game
  must not race through the missed days when it wakes.
- **Time passing while the player can't see or act**: behind the game menu, or while the window is hidden
  (minimised, or switched away from on the desktop).
- **Game rules that depend on the window.** `src/sim/` stays free of the DOM, React, PixiJS and Electron,
  so every rule can be tested without a window.
- **Randomness the game can't reproduce.** No `Math.random()` in game rules.

## Constraints

- Everything in the Phase 1 and 2 specs still holds: the stack, the protected `master`, the Electron
  security baseline, the Content Security Policy (no `eval`; Zod through `src/data/zod.ts`).
- The ESLint boundary rule and `src/sim/tsconfig.json` (no DOM types) already fence `src/sim/`.
- `UiState.paused` and `UiState.speed` already exist and are changed only by `uiReducer`. Opening the
  wiki already sets `paused`.

## Approaches considered

Where the game rules run (developer's choice: in the window):

| Approach | Trade-off | Chosen? |
|---|---|---|
| **In the window, beside the map** | Each frame, the clock turns elapsed real time into whole days and runs them. Simplest to build, review and test. If days ever become slow (AI, battles), the map could stutter at x5. Because the rules sit behind one small interface, moving them to a background thread later only touches the interface. | **Yes** |
| **In a Web Worker from the start** | The map stays smooth however heavy a day gets, but every read of the state becomes an asynchronous message, which complicates the UI and the tests now, for a slowdown that may never come. | No |
| **In Electron's main process** | Adds messages between processes, and slow rules would freeze the whole window. | No |

Speed model (developer's choice: fixed rates). The EU4-style alternative, where the top speed runs as fast
as the machine allows, gets hard to control once days become expensive, and plays differently on every
computer.

## Design

### The game state *(src/sim/, plain TypeScript)*

- **`GameState`** is plain, serializable data: the current date as a **day number** (days since 1 January
  of year 1), and the **dice state**. Later phases add their systems' data to it.
- **`newGame(seed)`** returns the state at the start date, 1 January 149, with the dice seeded.
- **`advanceDay(state, rules)`** returns the state one day later. It is where later systems plug in their
  daily and monthly work; in Phase 3 it only moves the date. It never mutates its input.
- **`rules`** is the game data the simulation needs (here: the calendar). The simulation receives it as an
  argument and never imports data files itself, so tests can pass small, hand-made rules.

### The calendar *(src/sim/)*

- Months and their lengths come from the calendar data: 12 months summing to 365 days, no leap years.
- Pure functions convert between a day number and `{ year, month, day }`, find the first day of a month,
  and format a date for display ("1 January 149").
- A day number counts from 1 January of year 1, so dates before year 149 (lore, events) can be expressed.

### Seeded dice *(src/sim/)*

- A small, well-known pseudo-random generator written in our own code (for example sfc32 or
  xoshiro128\*\*, the builder's choice), about 20 lines, with its whole state held as numbers inside
  `GameState`.
- Calls such as "roll a d6" or "a number between 0 and 1" return the result and the next dice state.
- **Same seed, same rolls**, on every run and every computer. A test pins the first rolls for a fixed seed,
  so a change to the generator can't slip through unnoticed.
- The seed for a new game comes from outside the rules (the app picks one at startup); tests use fixed
  seeds. Nothing in `src/sim/` calls `Math.random()`; a lint rule enforces it.

### Game data files *(src/data/)*

- **`src/data/game/calendar.json`**: the start date and the months (name and days). The schema checks
  that there are 12 months, each with a name and 28-31 days, summing to 365, and that the start date
  exists in that calendar.
- **`src/data/game/speeds.json`**: days per second for speeds 1-5. The schema checks five positive
  numbers in increasing order.
- A loader parses both with Zod at startup, and a test checks the bundled files. Errors name the file and
  the field, like the map's.
- Both are bundled at build time; nothing is read from disk at runtime.

### The clock *(outside the rules)*

- A **clock** turns real time into game days. Each frame it receives the real seconds since the last frame,
  adds `seconds × days per second` to an accumulator, and runs the whole days due. The remainder carries
  over, so x1's 2 seconds per day are exact over time, not rounded per frame.
- **Time runs only when** the game is unpaused, the game menu is closed, and the window is **visible**
  (the page's visibility state, `document.visibilityState`). A window that is visible but not focused,
  say while the player types in a terminal beside it, keeps running. The clock holds time in the other
  cases without changing the paused flag, so closing the menu or showing the window again carries on as
  before. *(Developer's decision, 2026-12-02: stop only when hidden, not on every loss of focus.)*
- **No bursts after a stall:** real time per frame is capped (a quarter of a second). A frozen or sleeping
  window loses the time instead of racing through it.
- The clock is plain TypeScript and unit-tested with fake time. A small piece of React drives it from the
  browser's animation frames and gives the top bar the current date.
- Changing speed mid-day keeps the fraction of a day already accumulated.

### The top bar

- The date shows the game state's current date, formatted by the calendar ("14 March 149").
- Pause and speed displays are unchanged from Phase 1.

### The wiki

- **Game speed and pausing** is rewritten for this build: what each speed means, with a live table of days
  per second from `speeds.json` through a new placeholder, `{table:speeds}`; that time stops behind the
  menu and while the window is hidden; that opening the wiki pauses.
- A short **Calendar** article: 12 months, 365 days, no leap years, the start date. Its facts come from
  placeholders where the data knows them (the start date, `{date:start}`), so they can't go stale.
- New placeholder kinds are added to the article checks, so a bad one still fails the article test.

## Testing

**Unit (Vitest):**

- Calendar: day number ↔ date both ways for the start date, month ends, 31 December → 1 January of the next
  year, and a round trip over several years; formatting; the 365-day year.
- Dice: same seed, same sequence; different seeds differ; the pinned first rolls for a fixed seed; a d6
  only gives 1-6 and every face appears over many rolls; the state round-trips through JSON.
- Game: `newGame` starts on 1 January 149; `advanceDay` moves one day and leaves its input untouched; a
  year of `advanceDay` from the start lands on 1 January 150.
- Data: the bundled calendar and speeds pass; each rule (13 months, a 32-day month, a 364-day year, a start
  date that doesn't exist, speeds out of order, a zero speed) fails with a message naming the field.
- Clock: x1 runs 1 day in 2 seconds of 60 fps frames; x5 runs 10 days in 1 second; nothing runs while
  paused, while the menu is open, or while the window is hidden; a 5-second frame runs at most a quarter-second's
  worth; changing speed keeps the partial day.
- Lint: a rule test proves `Math.random` in `src/sim/` is an error.
- Wiki: the new placeholders render from the data, and unknown ones still fail.
- App: the top bar shows the clock's date; with a fake clock, advancing a day changes it.

**End-to-end (Playwright):**

- Paused at start: the date stays on 1 January 149 for a second.
- Unpause at x5: within two seconds the date has moved on; pause, and it stays put for a second.
- Open the game menu while running: the date stays put until the menu closes.

## Docs to update

- [Overview: Campaign shape](../../design/00-overview.md#campaign-shape): the calendar (12 months, 365 days,
  no leap years) and the speed table.
- [UI and Controls](../../design/17-ui-controls.md): time stops behind the menu and while the window is
  hidden; the speed table.
- [Tech and Workflow](../../design/18-tech-workflow.md): the game state, the clock, dice and game data
  files.
- [Roadmap](../../design/roadmap.md): player commands move from Phase 3 to Phase 5.
- [Open Questions](../../design/open-questions.md): the calendar's structure is settled; month names stay
  open.
- `AGENTS.md`: game rules take their data as arguments; no `Math.random` in `src/sim/`.

## Delivery

One PR, `phase-3/clock`.

## Completion criteria

- Every goal above works in the built app, and every test under Testing exists and passes in CI.
- The docs above are updated, and the wiki has the updated and new articles.
- The developer has play-tested the speeds on Linux and merged the PR.

## Left to the builder

- Which small generator to use for the dice, held to the tests above.
- File names inside `src/sim/` and how the clock is wired into React.
- Article wording.
