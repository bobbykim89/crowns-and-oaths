# Phase 4c-2: The World's Provinces and Content (Design)

Date: 2026-12-03. Status: draft, builder-checked, awaiting the developer's approval.
Parent spec: [Phase 4](2026-12-02-phase-4-provinces-design.md), section [4c](2026-12-02-phase-4-provinces-design.md#4c-the-world).
Everything decided there still holds; this spec adds what step 2 needs. Source docs:
[Map and Provinces](../../design/03-map-and-provinces.md), [Factions](../../design/02-factions.md),
[World and Lore](../../design/01-world-and-lore.md).

## Intent

Step 1 of 4c, the trace of the developer's sketch into 33 areas, was approved on 2026-12-03 (branch
`phase-4/world`, `docs/design/map-sketch/trace-review.svg`). Step 2 turns those areas into the game's
world: provinces, sea zones, regions, countries, capitals, names, the 1 January 149 scenario and a wiki
article. The placeholder map leaves the game.

The developer judges it by playing: open the game on their world, move around it, click provinces in every
land, switch map modes, and check it against the sketch.

## Goals

- **Provinces:** about 300 land provinces and 40-60 sea zones, inside the approved trace's areas, following
  its borders and the sketch's rivers. Named places sit where the sketch puts them.
- **Countries:** the 5 majors, 12 Kush kingdoms, the 6 minors of [Factions](../../design/02-factions.md),
  the **Steppe People** and the **Archipelago Natives**, with colors, playable flags and capitals.
- **Regions** for every land province, including the five Kush regions.
- **Terrain and features** for every province, from the sketch.
- **Names** for every country, region, province, sea zone and wasteland, in localization files.
- **The scenario:** owners and capitals at 1 January 149; Seirone is the default country (Home).
- **The wiki:** a "Known World" article.
- The placeholder map, its generator and the trace tools are gone; the province image and JSON are the
  source, edited by hand from now on.

## Non-goals

- Everything the parent spec lists as non-goals: population, resources, cores, colonial status, map
  labels, river lines drawn on the map, new map modes, faction select.
- Kush kingdom rulers, relations and alliances (they come with diplomacy and rulers).
- A "regional seat" or any city data beyond the capital. Named places are just province names.
- Changes to how the game loads, traces or draws the map, except what the real map's size forces (see
  [Performance](#performance)).

## Anti-goals

- **Two sources of truth.** When the PR merges, no script can regenerate the map files.
- **Named places in the wrong spot.** Every place written on the sketch lands in a province of that name at
  that spot, inside the right country.
- **Unowned Old World land.** Only the New World's Jungle and Unknown Land are unowned (parent spec).
- **A Kush kingdom across a region border.** Each kingdom lies wholly inside one Kush region, so conquering
  a region always means beating particular kingdoms (parent spec).
- **Real-world names lifted wholesale.** Names take each culture's flavor from
  [World and Lore](../../design/01-world-and-lore.md#real-world-inspirations), but no name is a real
  country, dynasty, people or well-known city.

## Approaches considered

**How areas are divided into provinces** (developer's choice, 2026-12-03):

| Approach | Trade-off | Chosen? |
|---|---|---|
| A: automatic seeds, spread evenly per area | Quick, even sizes; named places land wherever the math puts them | No |
| B: every province's center placed by hand | Full control, slow, uneven density | No |
| **C: automatic seeds with the named places pinned** | Named places exactly where the sketch has them, the rest even; fixes are "move a seed, re-run" | **Yes** |

**The Unknown Archipelago** (developer, 2026-12-03): hostile natives own it, as a **non-playable AI country
like the Steppe People**, rather than unowned native land. Explorers have never landed there.

## Design

### How the provinces are made

- A one-off generator in `scripts/world-map/` reads the approved trace's area image and a **seed file**:
  each area's province count, the pinned seeds (a name and a point), and the sea's pinned seeds.
- For each area it places the pinned seeds, adds free seeds up to the area's count, spreads the free ones
  evenly (the builder's method, for example a few rounds of moving each seed to its province's middle), and
  grows provinces from all seeds inside the area. **Area borders, rivers drawn on the sketch, and mountain
  lines are walls** while provinces grow, so a province never straddles a drawn river or region border.
  Seeds are deterministic (a fixed random seed), so re-running gives the same map.
- It writes the pack's map, scenario and localization files, plus a **review picture**: every province
  outlined (by the game's own tracer, as the trace review was) and named.
- **Review loop:** the developer reviews the picture first, marking borders and names to change; Claude
  moves, adds or removes seeds and renames, and re-runs. Then the developer play-tests in the game. Once
  they approve, the generator, seed file, trace tools and trace outputs are deleted in the same PR; the
  sketch photos stay in `docs/design/map-sketch/`.

### Province counts (Claude's proposal, from each area's size and the design's split)

| Area (from the trace) | Land provinces |
|---|---|
| Kush: White 20, Central 14, North 12, West 10, Southern 10 | 66 |
| Aidmir: Aidmir 18, Midland 14, Aravell 12, Aidmirian Eccitia 6, Great Desert west edge 4 | 54 |
| Muberk: Muberk 32, the range east of the Great Desert 7, Great Desert east edge 4 | 43 |
| The north: Seirone 10, Dagoria 9, Sarga 5, the Order of the White Mountain 4, Ipiron 3 | 31 |
| Leon: Leon 12 (with Traveler's Sanctuary), Leon's hills 4 | 16 |
| Black Forest Tribes: the forest 7, the north woods 5, the road 8 | 20 |
| Mercia 4 (with the Eye of Duchess), Eccitia 5, the Steppe 10 | 19 |
| New World: Leon's colonies 14, Eastern Isles 2, Jungle 10, Unknown Land 12, the Archipelago 4 | 42 |
| **Total** | **about 291** |

- Provinces in one area are about the same size; the Unknown Land's are larger because there are few of
  them. Counts are the generator's input, so the developer can change any of them in review.
- **Sea zones:** about 50, smaller along coasts and larger in the open ocean.
- **Wasteland:** each connected piece of the trace's wasteland is one wasteland province: the range between
  the Black Forest and Aravell, the Roof of Globe, the range between the Steppe and the Kush lands, the heart of the
  Great Desert, and the New World ranges behind Leon's colonies.
- **Passes** (developer, 2026-12-03: keep the approved trace's borders; the ranges are not sealed further):
  - The **Gate of Seiranii** is the Seirone province on Seirone's border with Aravell, where the sketch
    draws the castle. The White Mountain lands also touch Aravell (over mountains), the Black Forest touches
    Aravell at one corner and borders the Midland; those stay open.
  - **Pilgrim's Valley** is the Black Forest Tribes province at the end of their road, in the gap between the
    Roof of Globe and the Steppe-Kush range, bordering North Kush: the Tribes control the road to Kush.
  - The trace's one slip, an 8-pixel contact between the road and White Kush at the map's top edge, is
    closed with wasteland. No other approved border changes.

### Pinned seeds: the places the sketch names

| Place | Province of | Notes |
|---|---|---|
| Seirone, Sarga, Ipiron, the Order of the White Mountain | their country | capitals (☆ on the sketch) |
| Aidmir, by Emperor's Bay | Aidmir | Aidmir's capital |
| Leon, Mercia | their country | capitals |
| Bolganiye | Muberk | Muberk's capital |
| Aravell's city (☆, name proposed by Claude) | Aidmir | in the Aravell region |
| Villeas | Aidmir | in Aravell, south of the Gate |
| Gate of Seiranii, Pilgrim's Valley | Seirone; the Black Forest Tribes | the passes |
| Garainopol, Aurelopolis | Aidmir | Garainopol in Aidmirian Eccitia on Aidmir's side of the dashed line; Aurelopolis in the Midland |
| Eye of Duchess | Mercia | the small island |
| Traveler's Sanctuary | Leon | the island on the way to the New World |
| Roof of Globe | wasteland | |
| Emperor's Bay, the North Sea | sea zones | |
| Capitals of Dagoria, the Black Forest Tribes (on the road), Eccitia, the Steppe People, the Archipelago Natives (largest island) and the 12 Kush kingdoms | their country | proposed by Claude |

### Countries

| Country | Type | Playable | Holds at the start |
|---|---|---|---|
| Seirone, Aidmir, Leon, Mercia, Muberk | Major | Yes | as the table above and the parent spec |
| 12 Kush kingdoms | Major | Yes | the five Kush regions, 2-3 kingdoms each |
| Dagoria, the Order of the White Mountain, Ipiron, Sarga, the Black Forest Tribes, Eccitia | Minor | No | their areas |
| **The Steppe People** | Minor, no faction | No | the Steppe |
| **The Archipelago Natives** (name to be chosen by the developer) | Minor, no faction | No | the Unknown Archipelago |

- **Kush kingdoms** *(Proposed names, Indian flavor, for review)*: North Kush: Tavrakand, Himesh. White
  Kush: Shvetapur, Ambaral, Kanthira. Central Kush: Madhyavar, Rajavanti, Devakshi. West Kush: Paschimar,
  Gorvana. Southern Kush: Dakshavan, Taluvar. Sizes differ inside each region (for example 3 to 9
  provinces); the generator assigns each province to a kingdom by pinned kingdom seeds inside the region.
- Colors are Claude's, distinct between neighbors, for review on the political map mode.

### Regions

- One region per trace area, except: the Great Desert's two edges are one region (**the Great Desert**,
  split between Aidmir and Muberk); the range east of the Great Desert joins Muberk's region it touches and
  Leon's hills join Leon; and Muberk, at about 40
  provinces, splits in two along its main river *(Claude's call; names for review)*.
- Regions: Seirone, Dagoria, Sarga, the White Mountain, Ipiron, Aravell, Aidmir, the Midland, Aidmirian
  Eccitia, Eccitia, the Great Desert, the Black Forest, the North Woods, the Black Forest Road, Leon,
  Mercia, Muberk's two regions, the Steppe, North / White / Central / West / Southern Kush, Leon's Colonies,
  the Eastern Isles, the Jungle, the Unknown Land, the Unknown Archipelago. Region names beyond those on
  the sketch are proposals.

### Terrain and features (Claude's rules, reviewed in the terrain map mode)

- **Terrain** from the sketch's symbols: **mountains** where mountain symbols cover most of a province,
  **hills** where they cover part of it (range edges), **forest** under tree symbols, **desert** in the
  Great Desert's edges, **jungle** in the Jungle, otherwise **plains**. No marsh: the sketch draws none.
- **River:** every province a drawn river runs through or along.
- **Cold** *(Proposed)*: Seirone, Dagoria, Sarga, the White Mountain, Ipiron, the North Woods.
- **Tropical** *(Proposed)*: the Jungle, the Eastern Isles, the Unknown Archipelago, West and Southern Kush.
- **Shore** stays worked out from the image (Phase 4b).

### Names

- Every name lives in the localization files, so renaming is a text edit. The generator writes them; the
  developer reviews them with the review picture, as a list grouped by region.
- Flavor per culture, from [World and Lore](../../design/01-world-and-lore.md#real-world-inspirations):
  the Northern Federation and Aravell Baltic, Polish and Finnish; Aidmir Roman with a Chinese touch; the
  Midland Greek (Byzantine); Muberk Ottoman; Leon and its colonies Spanish; Mercia English; Kush Indian.
  *(Proposed)* Eccitia and the Black Forest Tribes tribal (Celtic and Germanic in sound), the Steppe
  nomadic (Turkic in sound), and the New World's native lands and the Archipelago original, with no
  real-world source.
- Sea zones and wasteland get descriptive English names (the North Sea, Emperor's Bay, the Roof of Globe).

### The wiki

- A **Known World** article: the continents (the main continent, the Kush lands, the New World), the
  impassable ranges and their passes, and a `{table:countries}` drawn from the data: each country's name,
  capital, province count and whether it's playable.
- Map modes and Panels already cover terrain, features, regions and wasteland (Phase 4b); they change only
  if their examples name placeholder places.

### Leaving the placeholder

- The placeholder generator, `pnpm map:generate`, its byte-for-byte test, its `.prettierignore` lines and
  `placeholder-map.yaml` are removed. Tests that read placeholder facts (the base-pack test, the e2e map
  helpers) read the real world instead.
- `map/provinces.json` keeps one province per line so it stays editable and diffable *(Claude's call; the
  builder decides how Prettier treats it)*.

### Performance

The real image is 3773 x 2748 pixels (about 10 million, more than the 4096 x 2048 that Phase 4b's speed test
covers). The parent spec's anti-goal still holds: the loading screen shows for no more than about 2 seconds
on the developer's machine. The builder measures it with the real map and, if it's over, makes loading
faster before the PR, without changing the file format.

## Testing

- **The generator is throwaway tooling, like the trace tools**: it is deleted before merge, so it has no
  tests *(the developer approved this exception for the trace, 2026-12-02; this spec asks for it again)*.
- **The shipped world is tested, test-first** (written against the real-world rules, failing on the
  placeholder, passing once the files are generated), in the base-pack test:
  - The pack loads with no problems.
  - 270-330 land provinces, 40-60 sea zones; every land province has a region; sea and wasteland have none.
  - Every country owns at least one province, and its capital is a province it owns.
  - Every land province outside the Jungle and the Unknown Land has an owner; those two have none.
  - The 12 Kush kingdoms are playable; each lies wholly inside one Kush region; each Kush region holds 2 or
    3 of them.
  - The Steppe People and the Archipelago Natives exist, are not playable, and own the Steppe and the
    Archipelago.
  - The named places exist with the right owner: each pinned name in the table above.
  - The Gate of Seiranii borders Aravell; Pilgrim's Valley borders a North Kush province; the Black Forest
    Road doesn't border White Kush.
- **The countries table** in the wiki: a unit test, as the other wiki tables have.
- **End to end:** Home centers on Seirone's capital and clicking it shows its name (the existing test, now
  on the real map). Every existing e2e test passes on the real map.
- A **load-time check** on the real pack, with a loose bound so CI isn't flaky; the 2-second goal is
  measured on the developer's machine.

## Docs to update

- [Map and Provinces](../../design/03-map-and-provinces.md): province counts and regions as built; the New
  World table (the frozen south is off the map; the Archipelago is an AI country).
- [Factions](../../design/02-factions.md): the Kush kingdoms' names and regions; the Steppe People and the
  Archipelago Natives.
- [World and Lore](../../design/01-world-and-lore.md): the Archipelago Natives under minor peoples.
- [Open Questions](../../design/open-questions.md): the Kush kingdoms named (proposed); still open: the
  Archipelago Natives' name, Aravell's city if the proposal isn't kept.
- [Roadmap](../../design/roadmap.md): Phase 4 done.
- `AGENTS.md`: the placeholder-map gotcha becomes "the map is edited by hand"; how to add a province.

## Completion criteria

- Every goal works in the built app, and every test above exists and passes in CI.
- The developer has approved the review picture and the names, play-tested the world on Linux, and merged.

## Left to the builder

- The seed spreading and growing method, the seed file's format, and how rivers and mountain lines are
  taken from the photos.
- The thresholds for mountains and hills, held to "most" and "part" above.
- Every proposed name, color and capital, for the developer's review.
- Localization file names and how the names are split across them.
- How the load-time check and the countries table are built.
