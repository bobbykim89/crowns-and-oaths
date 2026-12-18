# Modding, Content and Localization

How the game's content is stored, so that the developer can add expansions and scenarios, players can make
mods, and the game can be translated. The approach is close to what Paradox games do: the game itself is
data, and an expansion or a mod is more data loaded on top.

## Decided

Decided 2026-12-02:

- **One mechanism for all content.** The base game, expansions, new scenarios and player mods are all
  **content packs** of data files, loaded the same way.
- **All player-visible text can be translated.**
- **Mods are data only.** A mod can't run code.
- **When:** the foundations go into **Phase 4**: the base game loads as a content pack, the start date
  becomes a scenario, and visible text moves to localization keys. The mods folder, load order and a mod
  manager screen moved out of Phase 14 and aren't scheduled yet (2026-12-17). Steam Workshop support is
  optional, in Phase 15.

**Built in Phase 4a (2026-12-02):** the base game is the content pack `content/base/`, read from disk at
startup and checked file by file; the 1 January 149 start is the scenario `scenarios/149/`; every visible
string comes from `localization/en/*.yaml` through a key, with English the only language; data uses JSON,
text YAML and the wiki Markdown, as below. One pack and one scenario load; nothing merges yet.

Everything else below is **(Proposed)**: the developer's to accept, change or reject, most of it in the
Phase 4 spec.

## Content packs (Proposed)

A content pack is a folder with a small manifest, `pack.json`: its ID, name, version, the game version it was
made for, and the packs it depends on.

```
content/base/                     the base game is a pack like any other
  pack.json
  map/                            province image and province table
  common/                         definitions: terrain, countries, buildings, units...
  scenarios/149-second-age/       the start date: owners, rulers, relations
  localization/en/*.yaml          English text
  wiki/en/*.md                    wiki articles
  assets/                         images and sound (see Images and other assets)
    flags/  portraits/  units/  icons/
    sounds/  music/               later, Phase 15
```

```mermaid
flowchart LR
    Base[base pack] --> Exp[expansion packs]
    Exp --> Mods[player mods, in the player's order]
    Mods --> Check[Every file checked by its schema]
    Check --> Merge[Merged by ID]
    Merge --> Game[Game data the rules receive]
```

- **Load order:** the base game, then expansions, then mods in the order the player sets. A pack always
  loads after the packs it depends on.
- **Merging:** every entry has a text ID. A later pack can add new entries, or replace an earlier entry
  whole by using the same ID. Finer patching (change one field of a province) can come later if mods need
  it.
- **Checked on load:** the main process reads the packs from disk at startup and hands them to the game
  window through the preload bridge. Every file is checked by its Zod schema, as data files are today. A
  broken mod is reported by file and field, then switched off, and the game still starts. A broken base game
  stops the game with the same kind of message.
- **No code in mods:** mods change data, never code. This keeps the security baseline (no `eval`, a
  sandboxed window) and means a mod behaves the same on every computer. Logic that mods need, such as when
  an event fires and what it does, arrives as data-defined triggers and effects with the events system
  (Phase 7).

## Images and other assets (Proposed)

Packs carry art as well as data, so a mod can give a new country its flag, give rulers portraits, or reskin
units, and an update can add art the same way.

| Folder | Holds | How the game finds it |
|---|---|---|
| `assets/flags/` | Country flags | By ID: `flags/<country>.png` |
| `assets/portraits/` | Rulers, heirs, advisors, commanders | Named in the data (`"portrait": "portraits/queen_elsa.png"`), else a default portrait for the culture |
| `assets/units/` | Unit sprites | By ID: `units/<unit>.png` |
| `assets/icons/` | Resources, buildings, research | By ID within each subfolder |
| `assets/sounds/`, `assets/music/` | Sound and music | Phase 15 |

- **Same override rule as the data:** a later pack's file at the same path replaces the earlier one, so a
  mod can reskin Seirone's flag without touching any data.
- **Nothing crashes on a missing image:** a missing or broken image shows a placeholder and is reported as a
  warning. Images are checked on load against limits, such as a flag's aspect ratio and a maximum file
  size, so one oversized file can't slow the game down.
- **Formats:** mods ship PNG or WebP. SVG files can carry scripts and outside links, so they are allowed
  only in the base game, for flat art we write ourselves (see [Tech and Workflow](18-tech-workflow.md)).
- **How the window loads them:** the window can only load files built into the app, so the main process
  serves pack files at their own address, such as `pack://<pack id>/assets/flags/seirone.png`. It serves
  only files inside pack folders, so a path such as `../../` can't reach the rest of the disk.
- **Speed:** many small unit sprites are combined into one texture when the game loads, to keep the map
  fast. The phase that adds units (Phase 9) settles the details.

## Definitions and scenarios (Proposed)

Content splits into two kinds:

| Kind | What it holds | Examples |
|---|---|---|
| **Definitions** | What exists in the world, whatever the start date | Provinces (shape, terrain, region, neighbours), countries (name, colour, unique mechanic), buildings, units |
| **Scenario** | The state of the world on a start date | The start date, each province's owner and cores, rulers and heirs, relations and treaties |

1 January 149 becomes the first scenario. A new start date, an alternative history or a mod's own world is a
new scenario folder. Today's placeholder map mixes the two (each province carries its owner); Phase 4
splits them.

## The map

Built in Phase 4b (2026-12-02).

- The map is a **province image**, `map/provinces.png`: each province is painted in its own exact color, and
  `map/provinces.json` gives each color its province ID, kind, terrain, features and region. Anyone can
  change or expand the map in a paint program: new land means new colors and new rows. The image must be
  8-bit RGB, opaque RGBA or indexed PNG, with anti-aliasing off.
- The game works out province shapes, borders, neighbors and shore from the image when it loads, and
  reports a color no province uses, or a stray piece of a few pixels, with its coordinates.
- Phase 4c replaces the placeholder with the real map traced from the developer's sketch.

## IDs (Proposed)

- Files name things by **text IDs**: `aravell`, `seirone`. A mod should start its new IDs with its own pack
  ID (`mymod_new_isle`) so two mods don't collide.
- When the game loads, it gives each ID a number, and the game rules work with the numbers, which is faster.
- Save files (built in Phase 14b) store text IDs. Until release a save also records the game version, the base
  pack version and the build that made it, and any other version or build refuses to load it, with the reason;
  converting old saves waits for release.

## File formats (Proposed)

| Content | Format | Why |
|---|---|---|
| Game data | **JSON** | Checked by Zod. The schemas also generate JSON Schema files, so an editor such as VS Code gives modders autocomplete and underlines mistakes as they type. |
| Localization | **YAML** | Translators write a lot of prose, and YAML allows comments and text over several lines. Read with YAML 1.2 rules, so a word such as `no` stays text. |
| Wiki articles | **Markdown** | As today, one folder per language. |

## Localization (Proposed)

- Every piece of visible text is a **key**: `province.aravell.name`, `ui.menu.resume`. Data files hold keys,
  never the text itself.
- **English is the source language.** A key missing from another language falls back to English. A test
  checks that every key used in the data and the code exists in English, and that each translation uses
  the same placeholders as the English text.
- Numbers, dates and plurals are formatted for the chosen language. Month names come from keys too.
- **Built in Phase 14c (2026-12-17):** the language is chosen in Settings, from every folder under
  `localization/` in the base pack, each shown by its own `language.name` key (a folder without one is a
  problem on the error screen). A language's text is laid over English key by key, and its wiki article by
  article, so anything untranslated shows in English. Changing language swaps the text, the map's names and
  the wiki at once, mid-game too; the game's rules and the map's shapes are untouched. An unknown language in
  the settings file means English. Until a translation exists, the game is English only.
- In Phase 4, the text written so far (top bar, menus, action names, month names) moves to keys.

## Related

- [Tech and Workflow](18-tech-workflow.md): the data pipeline and how the game rules may grow faster later.
- [Roadmap](roadmap.md): Phases 4, 14 and 15.
