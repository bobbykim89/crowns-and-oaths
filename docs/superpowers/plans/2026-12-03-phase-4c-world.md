# Phase 4c-2: The World's Provinces and Content Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the placeholder map with the developer's world: about 291 land provinces and 50 sea zones
divided from the approved trace, with countries, Kush kingdoms, regions, terrain, names, the 149 scenario
and a Known World wiki article.

**Architecture:** A throwaway generator in `scripts/world-map/` reads the trace (the composed area labels
and the sketch's interior strokes), divides each area from a hand-kept seed file (pinned named places plus
evenly spread free seeds), and writes the pack's map, scenario and localization files plus a review
picture. After the developer approves, the generator and trace tools are deleted, and the pack files are the
source. The game code changes only to give each country its capital and to draw a countries table in the
wiki.

**Tech Stack:** TypeScript, Vitest, Playwright, `fast-png` (already a dependency), `tsx` for the scripts.

**Spec:** [docs/superpowers/specs/2026-12-03-phase-4c-world-design.md](../specs/2026-12-03-phase-4c-world-design.md)
(parent: [Phase 4](../specs/2026-12-02-phase-4-provinces-design.md)).

## Global Constraints

- Branch `phase-4/world` (it already holds the trace commits). Don't push or open a PR without asking.
- TDD for everything that ships. The generator, its seed file and the trace tools are throwaway and have no
  tests (developer's exception, 2026-12-03); the world they produce is tested first (Task 3).
- No visible text in code or data: every name goes in `content/base/localization/en/`.
- Import `z` from `src/data/zod.ts`, never from `zod`. `src/sim/` stays headless.
- Names: each culture's flavor from the spec's Names section; no real country, dynasty, people or
  well-known city.
- Anti-goals: no unowned Old World land; no Kush kingdom across a region border; no approved border
  changes except closing the road–White Kush slip; no script can regenerate the map once merged.
- CI's `check` runs `format:check`, `lint`, `typecheck`, `test`, `build`, `build:e2e`, `test:e2e`; a task
  touching the app ends with all of them green.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A pinned seed that lands in the wrong area (a few pixels over a border): the named place would end up in
   the wrong country. Task 3's named-places test pins every pinned name to its owner and region.
2. A province piece below `MIN_PIECE_PIXELS` (a sliver between a river and an area border, or a tiny
   island): the loader rejects the whole pack with a "stray" error. The generator absorbs them (Task 2), and
   Task 3's "loads with no problems" test catches any left.
3. Two free seeds getting the same name, or a name whose ID collides: a duplicate-province load error.
   Task 2 asserts unique IDs before writing; Task 3's load test catches the rest.
4. A Kush region whose kingdoms' growth leaves a kingdom with one or two provinces, or a region with one
   kingdom: Task 3's Kush test checks 2-3 kingdoms per region; Task 2 asserts every kingdom has at least 3
   provinces.
5. The real map's ~10 million pixels making the loading screen slow: Task 5 measures it and keeps a loose
   test.

---

### Task 1: Countries know their capital; the countries wiki table

**Files:**
- Modify: `src/data/content/game-map.ts` (`Country`), `src/data/content/load-content.ts` (map countries)
- Modify: `src/wiki/placeholders.ts` (`TABLES`, new `countryRows`), `src/ui/wiki/ArticleView.tsx`
- Create: `src/ui/wiki/CountriesTable.tsx`
- Modify: `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/data/content/load-content.test.ts`, `src/wiki/placeholders.test.ts`,
  `src/ui/wiki/ArticleView.test.tsx`

**Interfaces:**
- Produces: `Country.capital: number | null`, the capital's province ID (1-based, as `Province.id`), null
  when the scenario names none.
- Produces: `countryRows(data: Pick<PlaceholderData, 'map' | 'text'>): CountryRow[]`, where
  `interface CountryRow { id: string; name: string; color: string; capital: string | null; provinces: number; playable: boolean }`.
  `capital` is the capital province's name; `provinces` counts the land provinces it owns. Rows are in
  `countries.json` order.
- Produces: the `{table:countries}` placeholder; text keys `UI_TEXT.countriesCountry`
  (`ui.wiki.countries.country`), `countriesCapital` (`ui.wiki.countries.capital`), `countriesProvinces`
  (`ui.wiki.countries.provinces`), `countriesPlayable` (`ui.wiki.countries.playable`),
  `countriesYes` / `countriesNo` (`ui.wiki.countries.yes` / `.no`). English: Country, Capital,
  Provinces, Playable, Yes, No.

- [ ] **Step 1: Write the failing tests**
  - `load-content.test.ts`: "each country carries its capital province": with the test pack, the country
    with a capital has `capital` equal to that province's `id`; a country the scenario gives no capital has
    `capital: null`.
  - `placeholders.test.ts`: "countryRows lists every country with its capital and land provinces": on a
    small fixture map, rows match `[{ id, name, color, capital: '<capital name>', provinces: <n>, playable }]`
    in file order; a country with no capital has `capital: null` and is still listed.
  - `placeholders.test.ts`: `placeholderProblem('table', 'countries', bindings)` is `null`.
  - `ArticleView.test.tsx`: an article whose paragraph is `{table:countries}` renders a table with a
    header row of the four English headings and one row per country, showing "Yes"/"No" for playable.
- [ ] **Step 2: Run them and watch them fail**
  Run: `pnpm vitest run src/data/content/load-content.test.ts src/wiki/placeholders.test.ts src/ui/wiki/ArticleView.test.tsx`
  Expected: FAIL (`capital` undefined; `countryRows` not exported; unknown table).
- [ ] **Step 3: Implement**: set `capital` in `loadContent` from `scenario.capitals` through the existing
  ID-to-number map; add `countryRows`, `'countries'` in `TABLES`, `CountriesTable` (built like
  `TerrainsTable`, with a color swatch in the country cell), its branch in `ArticleView`, and the keys and
  English text. Fix every test fixture that builds a `Country` by hand (typecheck lists them).
- [ ] **Step 4: Run the suite**
  Run: `pnpm typecheck && pnpm test`
  Expected: PASS.
- [ ] **Step 5: Commit**: `feat: countries know their capital; a countries table for the wiki`

---

### Task 2: The world generator (throwaway; no tests by agreement)

**Files:**
- Modify: `scripts/world-map/compose.ts`: export `composeWorld()`; keep the review output when run directly
- Modify: `scripts/world-map/sheets.ts`: only if a seal or seed fix is needed
- Create: `scripts/world-map/world.ts` (the seed file: data only), `scripts/world-map/divide.ts` (the
  generator), `scripts/world-map/review.ts` (review picture and list)

**Interfaces:**
- Produces: `composeWorld(): { labels: Uint16Array; strokes: Uint8Array; width: number; height: number }`.
  `labels` holds area numbers (`AREAS` index + 1) for every world pixel, exactly what writes
  `trace-areas.png` today. `strokes` marks the long ink strokes of every sheet (the `wall` mask before paints
  and extra strokes), placed into the world the same way.
- Produces: `pnpm exec tsx scripts/world-map/divide.ts <out-dir>`, which writes the pack files listed below
  into `<out-dir>` (a scratch folder while iterating, `content/base` for real), plus
  `docs/design/map-sketch/province-review.svg` and `docs/design/map-sketch/province-list.md`.

**The seed file `world.ts`** holds, in world pixel coordinates of the composed trace:
- `COUNTRIES`: id, English name, color, playable, and the name of its capital pin. IDs:
  - Majors: `seirone`, `aidmir`, `leon`, `mercia`, `muberk`, and the Kush kingdoms `tavrakand`, `himesh`,
    `shvetapur`, `ambaral`, `kanthira`, `madhyavar`, `rajavanti`, `devakshi`, `paschimar`, `gorvana`,
    `dakshavan`, `taluvar`.
  - Minors: `dagoria`, `white_mountain`, `ipiron`, `sarga`, `black_forest`, `eccitia`, `steppe`,
    `archipelago_natives`.
  - English names: the short form ("Seirone", "Order of the White Mountain", "Black Forest Tribes",
    "Steppe People", "Archipelago Natives", "Tavrakand"...).
- `KINGDOMS`: each Kush kingdom's region, as the spec gives:
  - North Kush: Tavrakand, Himesh.
  - White Kush: Shvetapur, Ambaral, Kanthira.
  - Central Kush: Madhyavar, Rajavanti, Devakshi.
  - West Kush: Paschimar, Gorvana.
  - Southern Kush: Dakshavan, Taluvar.
- `REGIONS`: id and English name. IDs: `seirone`, `dagoria`, `sarga`, `white_mountain`, `ipiron`,
  `aravell`, `aidmir`, `midland`, `aidmirian_eccitia`, `eccitia`, `great_desert`, `black_forest`,
  `north_woods`, `black_forest_road`, `leon`, `mercia`, `western_muberk`, `eastern_muberk`, `steppe`,
  `north_kush`, `white_kush`, `central_kush`, `west_kush`, `southern_kush`, `leon_colonies`,
  `eastern_isles`, `jungle`, `unknown_land`, `unknown_archipelago`.
- `AREA_PLANS`: for each trace land area:
  - its province count (the spec's table);
  - its region (`desert_west` and `desert_east` give `great_desert`; `black_forest_north` gives
    `north_woods`; `leon_hills` gives `leon`; `muberk` and `muberk_hills` split by the `EASTERN_MUBERK`
    polygon, a province's center deciding, into `western_muberk` and `eastern_muberk`; every other area
    gives the region of the same ID);
  - its owner (the trace's `AREAS` owner; the Kush areas get kingdoms; `jungle` and `unknown_land` get
    none);
  - its default terrain: `desert` for both desert edges, `jungle` for the jungle, `forest` for the three
    Black Forest areas, `hills` for `leon_hills` and `muberk_hills`, otherwise `plains`;
  - its climate feature: `cold` for `seirone`, `dagoria`, `sarga`, `white_mountain`, `ipiron` and
    `black_forest_north`; `tropical` for `jungle`, `eastern_isles`, `unknown_archipelago`, `west_kush`
    and `southern_kush`.
- `PINS`: an English name and a point, one for each place in the spec's pinned-seeds table, the capitals
  Claude proposes, one per Kush kingdom capital, the wasteland names, and the sea names (`North Sea`,
  `Emperor's Bay`). The Gate of Seiranii's pin goes in Seirone's land at the Seirone–Aravell border, by the
  castle (main sheet ≈575,440). Pilgrim's Valley's pin goes in the Black Forest Road at the gap (Kush sheet
  ≈705,395, world ≈2594,245).
- `NAME_POOLS`: per area, enough proposed names for its free seeds, in the area's culture's flavor; the sea
  pool holds descriptive English names.
- `TERRAIN_ZONES`: polygons traced over the sketch's mountain and tree symbols (`mountains` or `forest`).
- `EASTERN_MUBERK`: the polygon east of Muberk's main river.
- `SEALS`: polygons painted wasteland before dividing: just the 8-pixel road–White Kush contact at world
  x 3144-3152 on the top edge.
- `NOT_RIVERS`: rectangles whose strokes aren't rivers (forest outlines, symbol chains), filled in during
  review.
- `SEA`: `{ band: 150, coastal: 36, open: 14 }`.

- [ ] **Step 1: Export `composeWorld()` from `compose.ts`** and run the review output only when the file
  is run directly (`import.meta.url === pathToFileURL(process.argv[1]!).href`). Re-run
  `pnpm exec tsx scripts/world-map/compose.ts` and check the result.
  Expected: `git diff --stat docs/design/map-sketch` shows no change.
- [ ] **Step 2: Write `world.ts`** with every list above. Kush kingdom capitals: one pin per kingdom inside
  its region, placed so kingdom sizes differ (3 to 9 provinces).
- [ ] **Step 3: Write `divide.ts`.** Steps, in order:
  1. **Seals:** apply `SEALS`.
  2. **Wasteland:** each 4-connected wasteland piece is one province, named by the pin inside it. A piece
     with no pin, or with two, stops the script with its coordinates.
  3. **Land areas:** for each plan:
     - The pins inside the area are fixed seeds. A pin outside every area, or in an area other than the one
       it names, stops the script.
     - Add free seeds up to the count, from a seeded random generator (fixed seed, `mulberry32(149)`),
       picked among the area's pixels.
     - Run 8 Lloyd rounds: give each area pixel to its nearest seed, then move each free seed to the middle
       of its pixels.
     - Grow the provinces with `growSeeds`. Walls are every pixel outside the area, plus river pixels: the
       `strokes` pixels inside the area at least 3 px from its edge, outside `NOT_RIVERS`.
  4. **Sea:** split the sea pixels into a coastal band (within `SEA.band` px of land) and the open sea, and
     divide each as in step 3 with its count. `North Sea` and `Emperor's Bay` are pins.
  5. **Stray pieces:** absorb every connected piece smaller than `MIN_PIECE_PIXELS` (from
     `src/data/map/trace.ts`) into its largest neighbor of the same kind. Port `absorbStrayPieces` from
     `scripts/placeholder-map/generate.ts` before Task 3 deletes it.
  6. **Names:**
     - Pinned seeds take the pin's name.
     - Free seeds take their area's pool names in reading order (top to bottom, then left to right).
     - The ID is the name in lowercase, with apostrophes dropped and other non-letters turned into `_`
       ("Emperor's Bay" becomes `emperors_bay`).
     - Stop on a duplicate ID or an empty pool.
  7. **Kush kingdoms:** in each Kush region, grow kingdoms over the province neighbor graph from their
     capital provinces at once (ties go to the earlier kingdom in `KINGDOMS`). Stop if a kingdom ends with
     fewer than 3 provinces.
  8. **Terrain**, the first rule that applies:
     - `mountains` when mountain zones cover at least half of the province's pixels;
     - `forest` when forest zones cover at least half;
     - `hills` when mountain zones cover at least 20%;
     - otherwise the area default.
     - Sea is `sea` and wasteland is `wasteland`, as the terrain list has them.
  9. **Features:**
     - `river` when the province holds at least 30 river pixels;
     - plus the area's climate.
     - Never `shore`, which the game works out.
  10. **Colors:** unique `#rrggbb` per province from the seeded generator, never `#000000` or `#ffffff`.
  11. **Write:**
      - `map/provinces.png` (8-bit RGB, written with `fast-png` `encode`);
      - `map/provinces.json`, `map/regions.json`, `common/countries.json` and `scenarios/149/scenario.json`,
        one entry per line as today; the scenario has `defaultCountry: "seirone"`, owners and capitals;
      - `localization/en/countries.yaml`, `regions.yaml` and `provinces.yaml` (keys `country.<id>.name`,
        `region.<id>.name` and `province.<id>.name`, sea zones and wasteland included);
      - then run Prettier on the three YAML files.
  12. **Check:** call `loadContent(await readPackFiles(outDir))` on the written folder and print its
      problems, or the counts by kind.
- [ ] **Step 4: Write `review.ts`** (called by `divide.ts`):
  - **The picture:** `province-review.svg`, each province filled with its owner's color (sea blue,
    wasteland grey, unowned tan), borders from `traceProvinces`, and every land, sea and wasteland
    province's name at its center in small type.
  - **The list:** `province-list.md`, grouped by region, one line per province: name, owner, terrain and
    features. Then the countries with their capitals and province counts, and the sea zones and wasteland.
- [ ] **Step 5: Run it into scratch and look**
  Run: `pnpm exec tsx scripts/world-map/divide.ts $SCRATCH/world-pack`, then render the SVG with
  `svg2png.cjs` in the scratchpad.
  Expected:
  - the loader reports no problems;
  - about 291 land provinces, 50 sea zones and the wasteland pieces;
  - the picture shows no slivers, every pin's name in its place, and Kush kingdoms inside their regions.
  - Fix seeds or zones until it does.
- [ ] **Step 6: Commit**: `wip: world generator — provinces, kingdoms and names from the trace`
  (`scripts/world-map/*`, the review picture and list).

---

### Task 3: The real world in the pack; the placeholder leaves

**Files:**
- Test (rewrite the placeholder tests): `src/data/content/base-pack.test.ts`
- Modify: `tests/e2e/map-helpers.ts` (names from `provinces.yaml` and `regions.yaml`)
- Generate: `content/base/map/*`, `content/base/common/countries.json`,
  `content/base/scenarios/149/scenario.json`, `content/base/localization/en/{countries,regions,provinces}.yaml`
- Delete: `scripts/placeholder-map/`, `scripts/generate-placeholder-map.ts`, the `map:generate` script in
  `package.json`, `content/base/localization/en/placeholder-map.yaml` and its `.prettierignore` line
- Modify: `.prettierignore` (comment the four JSON files as "one entry per line, edited by hand")

**Interfaces:**
- Consumes: Task 1's `Country.capital`; Task 2's `divide.ts <out-dir>`.

- [ ] **Step 1: Write the failing tests** in `base-pack.test.ts`. Replace the placeholder tests: the
  lake/island test, the island-owner test and anything else about placeholder provinces. Keep the
  load, wiki and start-date tests. Write these, with `KUSH_REGIONS` and `KINGDOMS` written out in the test
  from the spec:

```ts
test('about 300 land provinces and 40-60 sea zones; regions only on land', () => {
  const { map } = content()
  const land = map.provinces.filter((p) => p.kind === 'land')
  expect(land.length).toBeGreaterThanOrEqual(270)
  expect(land.length).toBeLessThanOrEqual(330)
  const sea = map.provinces.filter((p) => p.kind === 'sea').length
  expect(sea).toBeGreaterThanOrEqual(40)
  expect(sea).toBeLessThanOrEqual(60)
  expect(land.every((p) => p.region !== null)).toBe(true)
  expect(map.provinces.filter((p) => p.kind !== 'land').every((p) => p.region === null)).toBe(true)
})

test('every country owns land and a capital it holds', () => {
  const { map } = content()
  for (const c of map.countries) {
    expect(c.capital, c.id).not.toBeNull()
    expect(map.provinces[c.capital! - 1]!.owner, c.id).toBe(c.id)
  }
})

test('only the Jungle and the Unknown Land are unowned', () => {
  const unowned = content().map.provinces.filter((p) => p.kind === 'land' && p.owner === null)
  expect(new Set(unowned.map((p) => p.region))).toEqual(new Set(['jungle', 'unknown_land']))
  // and every province of those two regions is unowned
})

test('the 12 Kush kingdoms are playable, 2 or 3 to a Kush region, each inside one region', () => {
  // for each kingdom: playable; its provinces' regions form one KUSH_REGIONS entry, the one KINGDOMS gives
  // for each Kush region: its owners are 2 or 3 kingdoms, and every province in it is owned by a kingdom
})

test('the Steppe People and the Archipelago Natives hold their lands and are not playable', () => {
  // countries steppe and archipelago_natives: playable false; every province in region steppe is
  // owned by steppe; every province in unknown_archipelago is owned by archipelago_natives
})

test.each([
  ['Seirone', 'seirone', 'seirone'], ['Gate of Seiranii', 'seirone', 'seirone'],
  ['Sarga', 'sarga', 'sarga'], ['Ipiron', 'ipiron', 'ipiron'],
  ['Aidmir', 'aidmir', 'aidmir'], ['Villeas', 'aidmir', 'aravell'],
  ['Garainopol', 'aidmir', 'aidmirian_eccitia'], ['Aurelopolis', 'aidmir', 'midland'],
  ['Leon', 'leon', 'leon'], ["Traveler's Sanctuary", 'leon', 'leon'],
  ['Mercia', 'mercia', 'mercia'], ['Eye of Duchess', 'mercia', 'mercia'],
  ['Bolganiye', 'muberk', 'eastern_muberk'],
  ["Pilgrim's Valley", 'black_forest', 'black_forest_road'],
])('%s is a land province of %s in %s', (name, owner, region) => {
  const p = content().map.provinces.find((q) => q.name === name)
  expect([p?.kind, p?.owner, p?.region]).toEqual(['land', owner, region])
})

test.each([['Roof of Globe', 'wasteland'], ["Emperor's Bay", 'sea'], ['North Sea', 'sea']])(
  '%s is %s', (name, kind) => {
    expect(content().map.provinces.find((p) => p.name === name)?.kind).toBe(kind)
  })

test('the passes: the Gate borders Aravell, the Valley borders North Kush, the road misses White Kush', () => {
  // via neighbors: Gate of Seiranii has a neighbor in region aravell; Pilgrim's Valley one in north_kush;
  // no black_forest_road province has a neighbor in white_kush
})

test('Home centers on Seirone', () => {
  const { map, defaultCountry } = content()
  expect(defaultCountry).toBe('seirone')
  expect(map.provinces[map.capitalProvinceId - 1]!.owner).toBe('seirone')
})
```

  The Kush and Steppe test bodies are named by their comments; write them with the spec's values. The
  Bolganiye region assumes the `EASTERN_MUBERK` split puts the capital in the east. If review moves it,
  change the test with the developer's answer.
- [ ] **Step 2: Run them and watch them fail on the placeholder**
  Run: `pnpm vitest run src/data/content/base-pack.test.ts`
  Expected: FAIL (counts, unknown countries, missing named places).
- [ ] **Step 3: Generate into the pack and remove the placeholder**
  - Run `pnpm exec tsx scripts/world-map/divide.ts content/base`.
  - Delete the placeholder files listed above and remove its `.prettierignore` line.
  - Point `map-helpers.ts` at `provinces.yaml` and `regions.yaml`.
  - Check whether any wiki article names placeholder places (`grep -ri "test realm\|lisco" content/base/wiki`)
    and fix what it finds.
- [ ] **Step 4: Run the whole check**
  Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`
  Expected: all PASS. The e2e capital tests now find Seirone's capital and its region.
- [ ] **Step 5: Commit**: `feat: the developer's world replaces the placeholder map`

---

### Task 4: The Known World wiki article

**Files:**
- Create: `content/base/wiki/en/known-world.md`
- Modify: `content/base/wiki/topics.json` (topic `world` after `time`),
  `content/base/localization/en/wiki.yaml` (`wiki.topic.world: The World`)
- Test: `src/data/content/base-pack.test.ts` (the article-order test)

- [ ] **Step 1: Update the failing test.** In "the controls and time articles ship, in order", rename it
  to include the world and expect a third topic `['known-world']`.
- [ ] **Step 2: Run it and watch it fail**
  Run: `pnpm vitest run src/data/content/base-pack.test.ts`
  Expected: FAIL (two topics, not three).
- [ ] **Step 3: Write the article**: front matter `title: The Known World`, `topic: world`, `order: 1`, and
  keywords. Cover:
  - the three lands: the main continent, the Kush lands and the New World;
  - the impassable ranges and their crossings: the Gate of Seiranii, Pilgrim's Valley and the Roof of
    Globe;
  - that the New World's interior is unmapped and unowned;
  - `{table:countries}`.
  No numbers that the table already gives.
- [ ] **Step 4: Run the suite**
  Run: `pnpm test`
  Expected: PASS. `validateWiki` reports no problems.
- [ ] **Step 5: Commit**: `docs(wiki): the Known World article`

---

### Task 5: Loading time on the real map

**Files:**
- Test: `src/data/content/base-pack.test.ts`

- [ ] **Step 1: Write the test.**
  - "the base pack loads in reasonable time": time `loadContent(await readPackFiles('content/base'))`
    once more and expect under 8 seconds (loose, so CI isn't flaky).
  - Run it. Expected: PASS. Record the measured seconds in the ledger.
- [ ] **Step 2: Measure on this machine.**
  - Run `pnpm build && pnpm start`, or the e2e build with a timing log.
  - Time from the loading screen to the map. Record it.
  - If it's over 2 seconds:
    - Profile `loadContent`.
    - Make the slowest step faster without changing the file format. The likely steps are labelling the
      pixels, tracing or the grid.
    - Every change starts with a failing test in that module's test file.
    - Ledger a ruling naming what was changed.
- [ ] **Step 3: Commit**: `test: the real pack loads in reasonable time`, plus any speed-ups.

---

### Task 6: Review with the developer, then clean up

This task **stops for the developer** twice. It is the spec's review loop, not a check-in.

- [ ] **Step 1: Show the picture and the list.**
  - Render `province-review.svg` to PNG and show it with `province-list.md`.
  - Ask the developer to mark borders, names, terrain, capitals and colors to change.
  - Ask for the Archipelago Natives' name, or keep the placeholder.
  - **Stop and wait.**
- [ ] **Step 2: Apply the corrections.**
  - Edit `world.ts` and re-run `divide.ts content/base`.
  - Keep Task 3's tests green; update a test only where the developer changed a decided fact, and note it
    in the ledger.
  - Commit each round as `wip: world — <what changed>`.
  - Repeat Steps 1-2 until the developer approves the picture.
- [ ] **Step 3: Ask the developer to play-test.**
  - `pnpm dev` on Linux: move around, click provinces in every land, switch map modes.
  - **Stop and wait.** Apply fixes as in Step 2 until they approve.
- [ ] **Step 4: Remove the tools.**
  - Delete `scripts/world-map/`.
  - Delete `docs/design/map-sketch/{trace-areas.png,trace-review.svg,province-review.svg,province-list.md}`.
  - Remove `jpeg-js` from `devDependencies` with `pnpm remove jpeg-js`.
  - Keep the four sketch photos.
  - Run: `git grep -n "world-map\|jpeg-js\|map:generate"`.
    Expected: no hits outside `docs/superpowers/`.
- [ ] **Step 5: Update the docs**, as the spec's "Docs to update" lists:
  - `03-map-and-provinces.md`: counts and regions as built; the New World table.
  - `02-factions.md`: the Kush kingdoms, the Steppe People and the Archipelago Natives.
  - `01-world-and-lore.md`: the Archipelago Natives.
  - `open-questions.md`: the Kush names, the Archipelago Natives' name, and Aravell's city.
  - `roadmap.md`: Phase 4 done.
  - `AGENTS.md`: replace the placeholder-map gotcha with "the map's JSON files are edited by hand, one entry
    per line, and kept out of Prettier". Add how to add a province: paint a new exact color, then add its
    entry, owner and name.
- [ ] **Step 6: Run the whole check**
  Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`
  Expected: all PASS.
- [ ] **Step 7: Commit**: `chore: the map files are the source; remove the sketch tools` and
  `docs: Phase 4c as built`.

Then the final whole-branch review (executing-plans), the fix pass, and finishing-a-development-branch.
Ask before pushing.
