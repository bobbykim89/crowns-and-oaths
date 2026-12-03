# Phase 4: Content Packs, the Province Map and the Real World (Design)

Date: 2026-12-02. Status: draft, builder-checked, awaiting the developer's approval.
Roadmap: [Phase 4](../../design/roadmap.md). Source docs:
[Modding, Content and Localization](../../design/19-modding-content-localization.md),
[Map and Provinces](../../design/03-map-and-provinces.md), [Factions](../../design/02-factions.md).
Builds on the merged Phases 1-3.

## Intent

The roadmap's Phase 4 is "click provinces to see owner, terrain and region; switch between political and
terrain map modes; the real map replaces the placeholder." Phase 1 already built the clicking, the province
panel and both map modes on a placeholder. What this phase really delivers is **the developer's own world
in the game**, built so that it can grow:

- The world is drawn from the developer's sketch (three photos in
  [`docs/design/map-sketch/`](../../design/map-sketch/)), with its real countries, regions and capitals.
- It is stored the way [doc 19](../../design/19-modding-content-localization.md) set out (developer's
  decision, 2026-12-02): the base game is a **content pack** loaded from disk, the start date is a
  **scenario**, all visible text goes through **localization keys**, and province shapes live in a
  **province image** that anyone can edit in a paint program.

The developer judges the phase by playing: open the game on their own world, move around it, click
provinces in every land, switch map modes, and check the map against the sketch.

## Delivery: three PRs

| PR | Branch | What it delivers | What the developer sees |
|---|---|---|---|
| **4a** | `phase-4/content-packs` | Content packs, the scenario, localization | Nothing new on screen except a brief loading screen. The placeholder map now loads from `content/base/`. |
| **4b** | `phase-4/province-map` | The province image format, regions, the full terrain list | The placeholder, regenerated as an image, with regions and the new terrains in the panel and the terrain mode |
| **4c** | `phase-4/world` | The real world from the sketch | Their world, with real countries, regions, capitals and province names |

Each PR goes through the usual workflow (plan, approval, build, review, PR). This spec covers all three;
each PR gets its own plan. The sketch tracing for 4c (see [4c](#4c-the-world)) can be reviewed by the
developer while 4a and 4b are being built.

## Goals

- **4a:** the game reads its data from `content/base/` at startup, not from files built into the app; the
  1 January 149 start lives in a scenario; every visible string in the UI and the data is a localization key
  with English text in YAML.
- **4b:** province shapes come from `map/provinces.png` and everything else about a province from
  `map/provinces.json`; regions exist; terrain follows the design (plains, hills, forest, mountains, desert,
  jungle, marsh) with features (river, shore, cold, tropical); the province panel shows region and features.
- **4c:** the developer's world replaces the placeholder: every land and sea on the three sheets, the
  countries of [Factions](../../design/02-factions.md) plus the Steppe people, the five Kush regions and
  the other regions, the capitals marked on the sketch, and about 300 land provinces and 40-60 sea zones.

## Non-goals

- **Loading mods or expansions.** Only the base pack loads. The mods folder, load order, merging packs by
  ID and the mod manager are Phase 14 (decided 2026-12-02). Files are shaped so merging can be added then:
  every entry has a text ID.
- **Images in packs** (flags, portraits, unit sprites) and the `pack://` address that would serve them.
  Nothing in this phase shows pack art; the address comes with the first phase that does.
- **A second language.** English only. Choosing a language is Phase 14.
- **Province data beyond the map:** population, infrastructure, resources, cores and buildings arrive with
  the phases that use them (Phase 5 onward). Leon's colonies are owned by Leon but not yet marked colonial.
- **Map labels** (country or region names drawn on the map), painted terrain art and rivers drawn as
  lines. Rivers exist as a province feature only.
- **New map modes.** Political and terrain only; F3-F6 stay disabled.
- **Faction select.** The scenario names one default country for the Home key (see 4a).
- **Sea crossings and straits** beyond what touching pixels give.

## Anti-goals

- **Two sources of truth for the world.** Once the developer approves the 4c map, the province image and
  JSON are the source. No generator output may silently overwrite hand edits.
- **Colors that drift.** A province is identified by its exact pixel color. Nothing between the PNG file and
  the tracing (color management, premultiplied alpha, resampling) may change a pixel.
- **Gaps or overlaps between provinces.** Two neighbors share exactly the same border line; no slivers, at
  any zoom.
- **A broken file that crashes the game.** A bad base pack stops at an error screen that names the file,
  the field (or the pixel), and what is wrong. A stray anti-aliased pixel in the image is an error with its
  coordinates, not a mystery province.
- **Visible text outside the localization files.** After 4a, a string the player can read is never written
  into code or data, except the hotkey names, which stay QWERTY names until Phase 14, and the error screen
  (see 4a).
- **A slow start.** The loading screen shows for no more than about 2 seconds on the developer's machine
  with the real map.

## Constraints

- Everything in the Phase 1-3 specs still holds: the stack, the protected `master`, the Electron security
  baseline (sandbox, context isolation, no Node in the window), the Content Security Policy (no `eval`; Zod
  through `src/data/zod.ts`), the headless `src/sim/`.
- The window can't read the disk. Only the main process can, and it passes data through the preload
  bridge, as `window.gameWindow` already does for fullscreen and quit.
- Game rules keep taking their data as arguments: the calendar reaches `src/sim/` from the loaded pack, as
  it does now from the bundled file.
- The design doc's decisions on content packs, data-only mods, JSON for data, YAML for localization and
  Markdown for the wiki (doc 19, 2026-12-02).

## Approaches considered

**How shapes are stored** (developer's decision, 2026-12-02):

| Approach | Trade-off | Chosen? |
|---|---|---|
| **Shapes in a province image, everything else in JSON** | Anyone can move a border or add land in a paint program. The game must turn pixels into outlines. | **Yes** |
| Shapes as outline coordinates in JSON (as the placeholder does today) | No conversion, but nobody can edit the map by hand; expanding it would need a map-editor tool. | No |

**How the game draws from the image** (developer's choice, 2026-12-02):

| Approach | Trade-off | Chosen? |
|---|---|---|
| **A: trace the image into outlines at load** | The Phase 1 renderer and click detection keep working on outlines. Smooth borders at every zoom. Costs some startup time. | **Yes** |
| B: draw the image directly on the GPU, Paradox-style | Scales to effects-heavy map modes, but rewrites the renderer and picking with custom shaders, and borders show pixel steps up close. | No; the data format is the same, so it stays possible later |

**How the sketch becomes the map** (developer's decision, 2026-12-02): Claude traces the photos into a clean
digital map for the developer to check, then divides regions into provinces. Redrawing the sketch with an
image generator was rejected: it invents coastlines and misspells names. GPT Image is for art (Phase 15).

## Design

### 4a: content packs, the scenario and localization

**The base pack.** A folder `content/base/` at the repository root:

```
content/base/
  pack.json                       { "id": "base", "name": ..., "version": ... }
  common/calendar.json            months (name keys and lengths)
  common/speeds.json              days per second, x1 to x5
  common/countries.json           id, color, playable; names come from localization
  map/...                         in 4a: today's placeholder shapes, moved here unchanged
  scenarios/149/scenario.json     start date, default country, province owners, capitals
  localization/en/*.yaml          English text
  wiki/en/*.md                    the wiki articles, moved from src/data/wiki/articles/
```

- `pack.json` has a schema like every other file. Phase 4 loads exactly one pack; the loader takes a list
  so Phase 14 can add more.
- `src/data/` keeps the Zod schemas and the code that checks and assembles the pack. The JSON files move
  out of `src/data/`.
- **Definitions vs scenario.** Countries and the map are definitions. `scenario.json` holds the start date
  (moved out of the calendar), the owner of each province, each country's capital province, and the
  **default country**, whose capital the Home key centers on until faction select exists (Phase 14). The
  default is Seirone in 4c *(Claude's call: the first major in the faction list)*.
- **Text IDs.** Countries, provinces and regions are named by text IDs in files (`seirone`,
  `aravell`). At load each gets a number for the game to use; the UI state keeps numbers as it does now.

**Loading.**

- The **main process** finds the pack folder (inside the app's resources when packaged, the repository's
  `content/` in development and the e2e build), reads every file in it, and returns their contents through
  the preload bridge on request. It reads only inside the pack folder and follows no link out of it.
- electron-builder copies `content/` into the packaged app's resources.
- The **window** shows a loading screen, asks for the pack, checks every file with its schema, checks the
  rules that span files (an owner must be a country, a key must exist in English, and so on), and
  assembles the game data. All of this is plain TypeScript taking file contents as arguments, so it is
  unit-tested without Electron or a disk.
- **Errors** stop at an error screen listing every problem as `file: field: message`, with a Quit button.
  The same format as today's data errors. The error screen's own few words (its title and Quit) are
  **built-in English**, the one exception to localization, because the error may be that the English
  files themselves can't be read *(Claude's call)*. The problem lines are the loader's messages, also
  English, as data errors are today.

**Localization.**

- English text lives in `content/base/localization/en/*.yaml`, grouped by area (ui, map, wiki topics...).
  YAML is read with the `yaml` package, YAML 1.2 rules *(Claude's call)*.
- Keys are dotted names: `ui.menu.resume`, `country.seirone.name`, `province.villeas.name`,
  `calendar.month.1`. Values may hold named placeholders, `{year}`.
- A small module of our own looks keys up, fills placeholders, and formats dates *(Claude's call; no i18n
  library)*. The date format itself is a key, so a translation can reorder day, month and year.
- **Moved to keys in 4a:** every string in `src/ui/` (bars, buttons and tooltips, menu, panels, province
  panel labels, loading and error screens, wiki chrome such as Back and the search box), `ACTION_NAMES`
  and the "coming in a later phase" notes, wiki topic titles, month names, and country and province names.
  Wiki articles stay Markdown, in `wiki/en/`.
- **Checks:** every key the data uses must exist in English (a load error). Every key the code uses must
  exist too, checked by a test; the mechanism is the builder's.

**Placeholder map in 4a.** The placeholder keeps its shapes, now in the pack; its "Test Realm" names become
keys, its realms become countries, its owners and capital move to the scenario. `pnpm map:generate` writes
into the pack, and its byte-for-byte test moves with it.

### 4b: the province map

**Files.**

| File | Holds |
|---|---|
| `map/provinces.png` | Shapes. Each province, sea zone or wasteland is painted in one flat color. Lossless PNG; every pixel belongs to a province. |
| `map/provinces.json` | One entry per province: text ID, color (`#rrggbb`), kind (land, sea, wasteland), terrain, features, region. |
| `map/regions.json` | The regions: text IDs; names come from localization. |
| `common/terrain.json` | Terrain types and features, with their map colors. Rule effects come with the phases that use them. |

- **Terrain** follows the design: plains, **hills**, forest, mountains, desert, jungle, marsh for land, and
  sea. Hills joins the design as a milder mountains (see [Docs to update](#docs-to-update)). **Features:** river,
  cold and tropical are set per province; **shore** is worked out from the image (land touching sea).
- **Wasteland** is land nobody can own or enter, such as an impassable range. It draws in its own color in
  both map modes and opens the panel with its name only.
- Every land province belongs to exactly one region. Sea zones and wasteland have none yet.

**From image to outlines.**

- The PNG is decoded with exact colors: no color management and no premultiplied alpha. The decoder
  (a small dependency or our own) is plain TypeScript and runs in unit tests.
- Tracing walks the pixel grid and produces each province's outline. Each **shared border is traced and
  simplified once** and used by both neighbors, so borders meet exactly. A province may have **several
  pieces** (islands) and **holes** (a lake or an enclave inside it); the renderer and click detection grow
  to handle both.
- **Neighbors** come from pixels that touch. Validation reports: a color in the image with no entry, an
  entry with no pixels, two entries with one color, an unknown region or terrain, and any piece smaller
  than a few pixels (with its coordinates and color; usually stray anti-aliasing).
- World units are image pixels, so the camera, zoom limits and Home work as now.

**In the game.**

- The province panel shows name, terrain, features, region and owner (or "Sea zone", or "Wasteland").
- The terrain map mode colors by `common/terrain.json`; political stays as it is, with wasteland in its own
  color.
- The placeholder generator writes `provinces.png` and `provinces.json` instead of polygons, with a few
  regions, every terrain and every feature, a lake and an island, so all cases are visible in play. Its
  byte-for-byte test stays (PNG written deterministically).

### 4c: the world

**Step 1, the clean trace** (reviewed by the developer before step 2):

- Claude traces the three photos into one clean world map: coastlines and islands, country borders (dashed
  lines on the sketch) and natural borders (mountain ranges and rivers), region borders, mountains, forests,
  desert and jungle areas, capitals (☆ on the sketch) and the named places.
- **Layout:** the main continent in the west and centre; the Kush lands to its east, reached over the
  Steppe and Muberk; the New World to the south across the ocean, reached from Leon and Mercia past the
  islands **Eye of Duchess** and **Traveler's Sanctuary**. The frozen south is cut off by the bottom edge
  of the map (developer, 2026-12-02).
- The trace is a source file for the next step plus a rendered picture for review, kept in
  `docs/design/map-sketch/`. The developer marks corrections; Claude redraws until it's approved.

**Step 2, provinces** (reviewed in the game):

- A generator script divides each region into provinces, following the trace's borders, rivers and
  mountain lines, in the numbers from [Map and Provinces](../../design/03-map-and-provinces.md#province-count)
  (about 300 land, 40-60 sea zones), and assigns terrain and features from the trace. It writes the pack's
  map and scenario files.
- The developer reviews it in the game (with 4b's renderer). Once approved, **the image and JSON become the
  source** and the generator is removed, so later changes are made by hand in the files.

**The world's content:**

- **Countries:** Seirone, Aidmir, Leon, Mercia, Muberk and twelve Kush kingdoms (majors, playable); Dagoria,
  the Order of the White Mountain, Ipiron, Sarga, the Black Forest Tribes, Eccitia and the **Steppe
  people** (minors, not playable). The Steppe people belong to no faction; they can be conquered or traded
  with, and may become playable later with their own lore (developer, 2026-12-02).
- **The Kush kingdoms** (developer, 2026-12-02): Claude proposes twelve names in the Kush flavor, with
  borders, for review. Each kingdom lies inside one of the five Kush regions, two or three per region and of
  different sizes, so conquering a region always means beating particular kingdoms.
- **Impassable ranges** (developer, 2026-12-02): wasteland walls are the range between the Black Forest and
  Aravell (crossed only at the **Gate of Seiranii**), the range between the Steppe and the Kush lands
  (crossed only at **Pilgrim's Valley**), the **Roof of Globe**, and the New World range behind Leon's
  colonies. The long range through Aidmir by Eccitia and the range east of the Great Desert are mountain
  provinces that armies can cross slowly.
- **Who owns what** (developer, 2026-12-02):
  - The middle of the **Great Desert** is wasteland; its edges are desert provinces owned by Aidmir and
    Muberk.
  - The land north of the Black Forest and east of Dagoria, and the road from the Black Forest towards
    Pilgrim's Valley, belong to the **Black Forest Tribes**.
  - The mountains between Leon and Muberk are split between the two along the ridge.
  - **No unowned land in the Old World:** every Old World land province has an owner, since the rules
    only let Leon settle unowned land, in the New World.
- **Regions:** the five Kush regions (North, White, Central, West and Southern Kush; the walled-off area
  east of North Kush is part of White Kush, developer 2026-12-02), Aravell, the Midland, Aidmirian Eccitia,
  the Great Desert, the Steppe, the Black Forest, and others Claude proposes for each country's heartland
  and the New World (Leon's colonies, the jungle, the unknown land).
- **Capitals and named places:** the country capitals marked on the sketch are Seirone, Sarga, the Order
  of the White Mountain, Ipiron, Aidmir (by Emperor's Bay), Leon, Mercia and Bolganiye (Muberk). The other
  stars, Aravell's city (still unnamed), Garainopol and Aurelopolis (Midland), are plain named provinces;
  the data has no "regional seat" yet *(Claude's call)*. Garainopol belongs to Aidmir, on its side of the
  dashed line *(Claude's call)*. Countries without a star (Dagoria, the Black Forest Tribes, Eccitia, the
  Steppe people) get a capital Claude proposes. Villeas, the Gate of Seiranii, Pilgrim's Valley, the Roof
  of Globe and Emperor's Bay become province or wasteland names.
- **Province names** that the sketch doesn't give are proposed by Claude in each culture's flavor (the
  Midland Greek-sounding, as Aurelopolis is) and listed for the developer to review. They live in the
  localization files, so renaming is a text edit.
- **The New World:** Leon owns the colonies on the north coast; the jungle and the unknown land beyond the
  mountains are unowned native lands.

**The wiki** gets an article on the known world (the lands and countries, from the data where it can) and
updates to Map modes and Panels for terrain, features, regions and wasteland.

## Testing

**Unit (Vitest):**

- Pack loading: the real base pack loads with no problems; each rule fails with a message naming the file
  and field (a missing file, a bad `pack.json`, an owner that isn't a country, a capital outside its
  country, a missing English key, a YAML syntax error with its line).
- Localization: lookup, placeholders, a missing key, the date format; every key the code uses exists.
- Main-process reading: only files inside the pack folder; a link pointing out of it is refused.
- PNG decoding: exact colors from a small fixture image, including colors a color-managed decode would
  shift.
- Tracing on tiny hand-made images: two provinces share one identical border; an island (two pieces); a
  lake (a hole); a province touching the image edge; neighbors; shore; every validation error, including a
  stray pixel reported at its coordinates.
- Click detection and the renderer's shape building with pieces and holes.
- The province panel: region, features, wasteland, sea.
- Speed: tracing a 4096 x 2048 image of about 350 provinces stays inside the startup budget (a loose bound
  so CI isn't flaky).
- The generator (4b): output byte for byte; the real map (4c): about 300 land provinces, every land
  province in a region, every country has a capital it owns.

**End-to-end (Playwright):**

- The app starts through the loading screen to the map.
- A broken base pack (a copy with one bad file, via a test-only setting) shows the error screen naming
  the file.
- Existing tests keep passing, now reading the capital and map size from the pack.
- 4c: Home centers on the default country's capital, and clicking it shows the capital's name.

## Docs to update

- [Modding, Content and Localization](../../design/19-modding-content-localization.md): what Phase 4 built
  becomes decided; the rest stays (Proposed).
- [Map and Provinces](../../design/03-map-and-provinces.md): the sketch, the file format, the terrain list
  (no hills), wasteland, regions as built, province counts as built.
- [Factions](../../design/02-factions.md): the Steppe people; the Kush kingdoms' names and regions.
- [Units](../../design/10-units.md#terrain-modifiers) and
  [Map and Provinces](../../design/03-map-and-provinces.md#terrain-and-farming): hills, as a milder
  mountains *(Proposed tuning: farming -15%, half the mountain combat penalties)*.
- [UI and Controls](../../design/17-ui-controls.md): the loading and error screens, the province panel.
- [Tech and Workflow](../../design/18-tech-workflow.md): content loading through the main process.
- [Roadmap](../../design/roadmap.md) and [Open Questions](../../design/open-questions.md): the map is
  resolved; what's still unnamed.
- `AGENTS.md`: where content lives; the placeholder-map gotcha changes; the real map is edited by hand.

## Completion criteria

- Every goal above works in the built app, and every test under Testing exists and passes in CI.
- The docs above are updated, and the wiki has the new and updated articles.
- The developer has approved the 4c trace and the province layout, play-tested each PR on Linux, and
  merged all three.

## Left to the builder

- File and module names, how the loader is split, and the IPC channel names.
- The PNG decoder (small dependency or our own), the tracing and simplification algorithm, and the
  simplification tolerance, held to the anti-goals above.
- The trace's source format and the province generator's method.
- The mechanism that checks code keys exist.
- Regions beyond those named above, province names not on the sketch, and colors, all for the developer
  to review.
- Wiki wording.
