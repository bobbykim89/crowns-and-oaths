# Open Questions

Things not yet decided. Each one links to where the answer will go. Items marked **(Proposed)** in other
docs are also open to change, but they have a working default, so they are not repeated here.

## Must decide before development starts

Nothing at the moment.

## Can wait

### 2. Background music

Undecided. The current idea is copyright-free music that fits the setting.

### 3. More random events

The original notes say the common random event list needs expanding. Phase 7a built 12 kingdom events
(2026-12-05); more come with the systems they need (mineral discovery, pirates, smugglers, the talented
commander, faction and federation events, the Emperor's missing bird). See
[Events and Decisions](14-events-decisions.md#as-built-in-phase-7a).

### 4. Names still missing in the lore

- The **Kush Empire** name is a working title.
- The 12 **Kush kingdoms** have proposed names and sizes (see [Factions](02-factions.md#kush-kingdoms)).
- Every **starting ruler and family** (Phase 7b, 2026-12-06) is a proposal the developer can rename; see
  [Leaders and Succession](07-leaders-succession.md).
- The name of **Muberk's Patriarch**, who isn't a ruler; his rivalry with the Emperor comes with Balance of
  Power.
- The **Archipelago Natives** is a working name (see
  [World and Lore](01-world-and-lore.md#the-archipelago-natives)).
- **Aravell's city** is proposed as **Vaskala**; every province name is a proposal the developer can rename
  in `content/base/localization/en/provinces.yaml`.
- The **Second Age** calendar's month names, if they differ from real ones. Its structure is settled: 12
  months, 365 days, no leap years (2026-12-02). Names live in `content/base/localization/en/calendar.yaml`.

### 5. Tuning

Every number marked "tuning value" will be balanced during development.

- **Mines, workshops and equipment** (balance in Phase 9, when armies spend equipment): a mine adds a flat 5
  minerals a day on top of its percentage bonus, so a level-1 mountain province goes from 1 a day to 6.7,
  and the flat amount dwarfs the 70% mountain bonus. See [Resources and Economy](04-resources-economy.md#minerals).
  Built in Phase 9a, recruiting spends equipment: a heavy infantry regiment 10, heavy cavalry 15, an
  auxiliary 5, and refilling its share. One workshop makes 5 a day, 150 a month, enough for 15 heavy
  infantry regiments a month, while countries start with no equipment at all. Whether workshops make too much
  for what armies spend, or starting stocks too little, waits for play-testing with wars in 9b and 9c.
- **Seirone's food** (Phase 8b): its starting farms feed it with some surplus (about 900 food a month for
  740 eaten), unlike the Resources doc's "Seirone must keep food trade routes open". It can sell the surplus
  (about 8 gold a month plus tariffs) but needs no food routes. See [Trade](09-trade.md#as-built-in-phase-8b).

### 6. Languages and Workshop

Which languages to translate into after English, and whether to support Steam Workshop for mods. See
[Modding, Content and Localization](19-modding-content-localization.md).

### 7. The trade routes map mode

The developer's Update 1 notes have a line that stops mid-sentence: "Map mode trade routes are". Whatever it
meant to change about the Trade routes map mode is put off until later (2026-12-18). See
[Update 1](20-update-1.md#map-modes).

## Resolved

- **The map** (2026-12-03): built in Phase 4c from the developer's sketch: 291 land provinces, 50 sea zones
  and 6 wasteland. See [Map and Provinces](03-map-and-provinces.md).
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
