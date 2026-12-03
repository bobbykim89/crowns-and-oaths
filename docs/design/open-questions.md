# Open Questions

Things not yet decided. Each one links to where the answer will go. Items marked **(Proposed)** in other
docs are also open to change, but they have a working default, so they are not repeated here.

## Must decide before development starts

### 1. The map

The user will draw a rough sketch. To build the map from it, the sketch should show:

- the outline of each continent and island, and the sea between them
- **province borders**, roughly, or at least approximate province counts per area. Target: about **300 land
  provinces** in total (see [Map and Provinces](03-map-and-provinces.md#province-count)). Outlines of each
  area plus a count are enough; Claude Code can divide the areas into provinces.
- **faction borders** at the start date: Seirone, the Northern Federation members, Aidmir, Eccitia, the Black
  Forest, Muberk, Leon, Mercia, and the Kush lands
- the **4–5 Kush regions** and the rough territory of the ~12 Kush kingdoms
- the **Aravell region** that Seirone wants to reclaim, which Aidmir currently holds
- the **Midland**, the old gateway between west and east, now part of Aidmir
- the **New World**: Leon's coastal colonies, native lands, the frozen south, interior jungle and mountains
- **terrain**: mountains, forests, jungles, deserts (the great desert), rivers, cold areas, marsh/mud
- **capitals**
- **sea zones**: which water is shore and which is deep ocean (galleys can't enter deep ocean)
- trade paths that matter in the lore: the Black Forest road, and the Muberk–Kush and Leon–colony sea routes

See [Map and Provinces](03-map-and-provinces.md).

## Can wait

### 2. Background music

Undecided. The current idea is copyright-free music that fits the setting.

### 3. More random events

The original notes say the common random event list needs expanding. See
[Events and Decisions](14-events-decisions.md).

### 4. Names still missing in the lore

- The **Kush Empire** name is a working title.
- The ~12 **Kush kingdoms** need names, sizes and starting rulers.
- The **Second Age** calendar's month names, if they differ from real ones. Its structure is settled: 12
  months, 365 days, no leap years (2026-12-02). Names live in `content/base/localization/en/calendar.yaml`.
- The names of the Northern Federation members' rulers, and Muberk's Patriarch.

### 5. Tuning

Every number marked "tuning value" will be balanced during development.

### 6. Languages and Workshop

Which languages to translate into after English, and whether to support Steam Workshop for mods. See
[Modding, Content and Localization](19-modding-content-localization.md).

## Resolved

- **The treaty that ended the First Age** (2026-11-30): the **Treaty of Aurelopolis**, named after a Midland
  city (Greek-sounding, to match the Midland's Byzantine flavor).
- **The Aravell** (2026-11-30): named **Aravell**. Seirone's decision is "Reclaim Aravell".
  See [World and Lore](01-world-and-lore.md#the-fall-of-aravell-the-northern-kingdom).
- **The Sami** (2026-11-30): renamed the **Seiranii**, sharing a root with Seirone ("home of the Seiranii"),
  so the setting doesn't borrow a real Indigenous people's name. No real or well-known fictional people uses
  the name. See [World and Lore](01-world-and-lore.md#the-seiranii).
- **Game name** (2026-11-30): **Crowns and Oaths**, as a working title. No existing game with that exact
  title was found on Steam or the web. The code uses `crowns-and-oaths`. See [Overview](00-overview.md#title).
- **Engine** (2026-11-30): a TypeScript desktop app using PixiJS for the map, React for the UI and Electron
  for packaging, tested with Vitest. See [Tech and Workflow](18-tech-workflow.md).
- **Trade routes during war** (2026-11-30): only routes **with the enemy** drop. Routes with everyone else
  continue. See [Trade](09-trade.md).
- **Legitimacy** (2026-11-30): tracked **per region**. See [Faction Mechanics](15-faction-mechanics.md#legitimacy).
