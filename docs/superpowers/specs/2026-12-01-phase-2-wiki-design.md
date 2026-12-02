# Phase 2: In-Game Wiki (Design)

Date: 2026-12-01. Status: draft, awaiting the developer's approval.
Roadmap: [Phase 2](../../design/roadmap.md). Source doc:
[UI and Controls: In-game wiki](../../design/17-ui-controls.md#in-game-wiki). Builds on the merged Phase 1
app frame ([spec](2026-12-01-phase-1-app-frame-design.md)).

## Intent

"Readable systems" is a design pillar: a player should always be able to look up how something works and
why it matters. The wiki is where that lives, in the spirit of Victoria 3's in-game encyclopedia. It comes
early so that every later phase can add the articles for its own system as part of being done (the
roadmap's "Done for every phase" list already requires this).

Phase 2 builds the wiki itself and fills it with articles on the controls, which are the only system that
exists so far. The developer judges it by playing: press H, search, read, follow links.

## Goals

- **H** or the bottom bar's **Wiki** button opens the wiki as a **wide panel on the right**, over the map.
- Opening the wiki **pauses the game** (sets the paused flag the top bar shows; the clock arrives in Phase 3).
- **Search as you type** across titles, keywords and article text, tolerant of small typos.
- Articles are **grouped by topic**, **link to each other**, and a **Back** button returns along followed
  links.
- Articles are **Markdown data files**. Adding or fixing one needs no code change.
- Articles can show **live values from game data** through placeholders. In Phase 2 that means hotkeys:
  an article names an action, and the wiki shows whatever key is bound to it.
- **Six articles** on the controls, listed under [Articles](#articles).

## Non-goals

- **Links from tooltips into the wiki.** No game-term tooltips exist until Phase 5; that phase wires them
  to the open-at-article entry point this phase provides.
- **Live values other than hotkeys.** Phase 3 brings game data; it adds new placeholder kinds then.
- **Images** in articles, **search-term highlighting** and **result snippets**.
- **A setting to stop the wiki pausing the game.** Settings arrive in Phase 14.
- **Localization.** English only.
- **Mouse back-button or keyboard shortcuts for Back.** The Back button only.
- **Key names that follow the player's keyboard layout.** Key labels are QWERTY names. On another layout
  the position-bound keys (W A S D, 1-5) show their QWERTY letter. Phase 14 makes labels layout-aware
  together with the key-rebinding screen, which needs the same thing (developer's decision, 2026-12-01).

## Anti-goals

These would make the phase a failure even if every goal were met:

- **Hotkeys firing while typing in the search box.** Typing "economy" must not open the Economy panel.
- **Articles that go stale.** An article that hard-codes "press E" is wrong the day keys are rebound.
  Anything the game data knows comes from a placeholder.
- **A broken link or placeholder reaching the player.** Mistakes in articles fail a test, not the game.
- **Search that lags behind typing** or ranks an obvious match below noise.
- **Content as code.** An article that needs a code change to add or edit defeats the point.

## Constraints

- Everything in the Phase 1 spec's constraints still holds: the stack, the protected `master`, the
  Electron security baseline, and the Content Security Policy (no `eval`; no remote content).
- The renderer injects no raw HTML. Articles become React elements.
- Window minimum stays 1280 x 720. With the province panel (280 px) and the wiki (760 px) both open, the
  map keeps a visible strip.

## Approaches considered

**Search** (developer's choice: MiniSearch):

| Approach | Trade-off | Chosen? |
|---|---|---|
| **Fuse.js** | Fuzzy-matches each field as one string. Good on short strings such as names; weak and noisy on paragraphs. | No |
| **MiniSearch** | A small word index over several fields, with prefix matching (finds "hotk…"), typo tolerance, and per-field weighting. No dependencies, ships TypeScript types. | **Yes** |
| **Our own search** | No dependency, but the effort goes into result ranking rather than the game. | No |

**Article format and rendering** (developer's choice: Markdown with our own renderer):

| Approach | Trade-off | Chosen? |
|---|---|---|
| **Markdown, tokenized by `marked`, rendered to React by our code** | Full Markdown parsing from a small, dependency-free library; our code decides what each piece becomes, so wiki links and placeholders are ours and no HTML is injected. | **Yes** |
| **Markdown with `react-markdown`** | Less of our code, but dozens of packages, and custom links and placeholders mean writing plugins for it. | No |
| **Articles as JSON** | Easiest to validate; awkward to write prose in. | No |

## Design

### Layout

```
┌─────────────────────────── map ─────┬──────────── Wiki ─────────────── × ┐
│                                     │ [ Search…                       ]  │
│                                     │ CONTROLS        │ Moving the map   │
│                                     │  Moving the map │                  │
│                                     │  Hotkeys        │ Hold the right   │
│                                     │  Panels & menu  │ mouse button and │
│                                     │  Map modes      │ drag… Press      │
│                                     │  Game speed     │ [Home] to jump…  │
│                                     │  Using the wiki │ ← Back           │
└─────────────────────────────────────┴─────────────────┴──────────────────┘
```

- The wiki is the existing **Wiki side panel**, made **760 px** wide. Its header has the title "Wiki" and
  the close button, like every side panel.
- Under the header, a **search box** spans the panel's width.
- Below it, two columns: on the left (about 240 px) the **topic list** with each topic's articles, or the
  **search results** while the search box has text; on the right the **open article**, with a **Back**
  button. Each column scrolls on its own.
- The open article is highlighted in the left column.

### Opening, closing and focus *(developer's decisions)*

- The wiki is one of the nine side panels, so the Phase 1 rules hold: H or the Wiki button toggles it,
  opening another panel replaces it, and Esc or × closes it.
- **Opening the wiki puts the cursor in the search box**, so the player can type at once.
- **While the cursor is in the search box, every hotkey except Esc is off.** Keys type into the box.
  Esc closes the wiki, following the Phase 1 Esc order. Clicking anywhere outside the box (the map, the
  article text) takes the cursor out, and hotkeys work again.
- Clicking an article in the list, a search result, a link or Back keeps the cursor where it was: these
  controls do not take focus, as the Phase 1 buttons don't.
- Opening the wiki sets the game to **paused**. Closing it leaves the game paused; the player unpauses.
  *(Claude's call: the player chose to stop and read; resuming on close could surprise them.)*
- The wiki **opens on the article it last showed**, with an empty search box. The first time, it opens on
  **Using the wiki**. *(Claude's call.)*
- **Back** steps back through every article change: following a link, clicking an article in the list,
  opening a search result, and `openWikiAt`. The open article and its Back history live in app state, so
  both survive closing and reopening the wiki. Opening the article already shown adds no step. *(Claude's
  call: one rule for every way of moving is easier to predict, and Phase 5's tooltip links then get Back
  for free.)*

### Search

- **MiniSearch** indexes each article's **title** (weight 3), **keywords** (weight 2) and **text** (weight
  1). The text is the article as the player sees it: placeholders resolved, so searching "Space" finds the
  Game speed article, and the Hotkeys table's action names and keys included.
- Queries use **prefix matching** and **typo tolerance** (MiniSearch's `fuzzy` around 0.2, so short words
  stay exact). Multiple words narrow the results. *(Exact tuning is the builder's, held to the tests
  below.)*
- Results show each article's title and topic, best match first. **Up/Down** move a highlight through the
  results, **Enter** opens the highlighted one (the top result by default). No match shows "No articles
  match "…"". Clearing the box shows the topic list again.
- The index is built once, when the wiki first opens or at startup, from the bundled articles.

### Articles

**Files.** One Markdown file per article in `src/data/wiki/articles/`, named `<article-id>.md`. The id is
the file name. Articles are bundled into the app at build time (`import.meta.glob` with `?raw`); nothing is
read from disk at runtime.

**Header.** Each file starts with a header block, checked by a Zod schema:

```markdown
---
title: Moving the map
topic: controls
order: 1
keywords: camera, scroll, pan, zoom, drag
---
```

`order` sorts articles within a topic. The header is simple `key: value` lines parsed by our code; no YAML
library.

**Topics** live in one small data file (`src/data/wiki/topics.ts` or JSON) with an id, a title and an
order. Phase 2 has one topic, **Controls**. A topic with no articles is not shown.

**Markdown supported.** Headings (level 2 and below; the title comes from the header), paragraphs,
**bold**, *italic*, bulleted and numbered lists, tables, and links. Anything else (images, raw HTML, code
blocks, block quotes) fails the article test and renders as plain text if it ever reaches the game.

**Links.** `[text](wiki:article-id)` links to another article. Any other link target fails the article
test; there are no links to the web.

**Placeholders.** `{kind:argument}` in article text is replaced when the article is shown:

| Placeholder | Shows | Example |
|---|---|---|
| `{key:<action id>}` | Every key bound to that action, styled as key caps and joined by "or" | `{key:pan.up}` shows **W** or **Up** |
| `{table:hotkeys}` (alone in a paragraph) | A table of every action and all its keys, from the bindings table | the Hotkeys article |

The Hotkeys table lists **every** action, including those that do nothing yet; those carry the same "Coming
in Phase N" note their buttons' tooltips show. It is the full reference, and matches what the bottom bar
already shows. *(Claude's call.)*

Later phases add placeholder kinds for game data (for example a building's cost). An unknown kind or
argument fails the article test.

**Action names.** The Hotkeys table needs a player-facing name for every action ("Move the map up", "Open
Economy") and, for actions that do nothing yet, the phase they arrive in. These live in one table keyed by
action id, typed so that every action must have a name. Phase numbers reuse what Phase 1 already records
(the `PANELS` list, the disabled map-mode and save buttons) rather than repeating them.
Key labels extend Phase 1's `chordLabel` where it shows raw codes (arrow keys, numpad).

**Phase 2's six articles**, all under Controls:

| Id | Title | Covers |
|---|---|---|
| `using-the-wiki` | Using the wiki | Opening it, searching, links, Back; the first article shown |
| `moving-the-map` | Moving the map | Edge-scrolling, dragging, keys, zoom, jumping to the capital |
| `hotkeys` | Hotkeys | The live hotkeys table |
| `panels-and-menu` | Panels and the game menu | Side panels, the province panel, the game menu, the Esc order |
| `map-modes` | Map modes | Political and terrain today; the others arrive with their systems |
| `game-speed` | Game speed and pausing | Pause, speeds 1-5, speed up and down; time starts moving in Phase 3 |

Articles describe the game as it plays in this build. Later phases update them when behavior changes.

### Article validation

One test loads every bundled article and fails, naming the file and the problem, when:

- the header is missing or fails the schema, or names an unknown topic;
- two articles share an id, or an `order` within a topic;
- a link points at no article, or at anything but `wiki:`;
- a placeholder has an unknown kind or argument;
- the article uses unsupported Markdown.

At runtime the wiki never crashes on a bad article: a broken link shows as plain text, an unknown
placeholder shows its source text.

### Code layout *(Claude's call)*

- `src/data/wiki/`: article files, topics, the header schema, action names.
- `src/wiki/` (new, plain TypeScript, no React): parsing articles, validation, plain-text extraction for
  the index, the search wrapper, and a small navigation reducer (current article, Back history).
- `src/ui/wiki/`: the React panel, search box, list and the token-to-React renderer.
- App state gains the open article so later phases can open the wiki at an article from elsewhere
  (`openWikiAt(articleId)`), without building those callers now.

### Keyboard handling change

Phase 1 already ignores every key press made while a text field has focus (`inTextField` in
`src/input/attach-dom.ts`, checked first in `InputController.keyDown`), Esc included. Phase 2 changes one
thing: **Esc from a text field reaches the hotkey handler**, so it closes the wiki. Every other key still
types. Key releases already go through, so a held movement key is never stuck. The rule covers every
future text field, not only the wiki's.

### Testing

**Unit (Vitest):**

- Header parsing and the schema: good headers, each missing or bad field.
- Validation: one failing case per rule above, and the real articles all pass.
- Rendering: each supported Markdown piece, links, both placeholder kinds, and the fallbacks for broken
  links and unknown placeholders. No raw HTML in the output.
- Search: exact title match ranks first; "hotk" finds Hotkeys; "hotkys" finds Hotkeys; "esc" finds Panels
  and the game menu; a nonsense query finds nothing; title matches outrank body matches.
- Navigation: links, list clicks, search results and `openWikiAt` each add a Back step; opening the
  article already shown adds none; Back walks the history; Back is disabled when empty.
- Input layer: from a text field, Esc fires `menu.escape` and every other key fires nothing.
- App: H opens the wiki and focuses the search box; opening it pauses; opening Economy replaces it; Esc
  closes it; it reopens on the last article.

**End-to-end (Playwright, e2e build):**

- Press H: the wiki opens with the cursor in the search box and the game paused.
- Type "economy": results appear and the Economy panel does not open.
- Type a typo ("hotkys"), press Enter: the Hotkeys article opens, and its table shows E for Economy.
- Follow a link, then Back: the first article returns.
- Esc closes the wiki.

## Docs to update

- [UI and Controls: In-game wiki](../../design/17-ui-controls.md#in-game-wiki): the wide panel, focus and
  hotkey behavior, pause-on-open, article format and placeholders, as decided here.
- [Tech and Workflow](../../design/18-tech-workflow.md): MiniSearch and `marked` in the tooling list, and
  the article location.
- [Roadmap](../../design/roadmap.md): Phase 14 also makes key labels follow the keyboard layout.
- `AGENTS.md`: a line saying where articles live and that a phase adding a system adds its articles.

## Delivery

One PR, `phase-2/wiki`. The phase is smaller than Phase 1 and its parts only make sense together.

## Completion criteria

- Every goal above works in the built app, and every test listed under Testing exists and passes in CI.
- The six articles exist and pass validation.
- The docs listed above are updated.
- The developer has play-tested it on Linux and merged the PR.

## Left to the builder

- Exact package versions of `minisearch` and `marked`, pinned at planning time.
- MiniSearch tuning within the search tests.
- Article wording, within the table above.
- Styling details: fonts, spacing, how key caps look, within the existing placeholder style.
