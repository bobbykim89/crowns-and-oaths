# Phase 14: Full game flow (Design)

Date: 2026-12-17. Status: approved by the developer (2026-12-17).
Roadmap: [Phase 14](../../design/roadmap.md). Source docs: [Overview](../../design/00-overview.md) (campaign
shape, difficulty; Proposed until now), [UI and Controls](../../design/17-ui-controls.md) (screens, faction
select, hotkeys, saving; Proposed until now), [Factions](../../design/02-factions.md#faction-goals) (each
faction's goal), [Faction Mechanics](../../design/15-faction-mechanics.md) (meters, danger bands, the Kush
throne), [Modding](../../design/19-modding-content-localization.md) (save files store text IDs; the language
setting). Builds on the merged Phases 1-13.

## Intent

Until now the app opens straight into a game as Seirone, the scenario's default country. Nothing is saved, and
a game never ends. Phase 14 turns the sandbox into **a whole game**: you start it from a title screen, pick a
country and a difficulty, save and load, and finish at year 500 or when your realm falls.

The developer play-tests every phase. Saves let a long play-test carry on across sessions, and picking any of
the 17 playable countries lets every faction be tried.

With no victory condition, **the end-of-campaign summary is the game's only verdict** on a player's 350 years.
The developer listed what it should tell them (2026-12-17): generations of rulers, wars fought, provinces
gained and lost, soldiers lost and killed, ships lost and sunk, piracy stopped, people taken by pirates, plague
deaths, gold earned, the largest army, and whether the faction's goal was achieved.

## Delivery: three PRs

| PR | Branch | What it delivers | What the developer plays |
|---|---|---|---|
| **14a** | `phase-14/new-game` | **Title screen.** **Faction select** on the map, with **difficulty**. The **campaign tally** for every country. **Faction goals** checked in data. **The end:** the year-500 choice, game over, and the end-of-campaign summary. **Exit to title** in the game menu | Start as anyone at any difficulty; play to a game over or to year 500 and read the summary |
| **14b** | `phase-14/saves` | **Saving and loading:** manual saves, a quick save (Ctrl+S), a yearly autosave keeping the last 3, Load from the title screen and the game menu, and Continue | Save a long game, quit, and carry on another day |
| **14c** | `phase-14/settings` | **Settings:** key rebinding, with key names that follow the keyboard layout; fullscreen; autosave on or off; language | Rebind keys and see the change survive a restart |

Each PR goes through the usual workflow (plan, approval, build, a fresh whole-branch review, one fix pass, PR)
and is play-testable on its own. The title screen comes first because everything else hangs off it. Until 14b
and 14c land, the title screen's Continue, Load and Settings buttons are greyed out with the phase-14 "coming"
note the game menu uses today.

## Decided with the developer (2026-12-17)

- **Languages and mods wait.** The mods folder, load order and mod manager screen, and more languages, leave
  Phase 14 for "Not scheduled yet" on the roadmap. Only English exists and no mods exist, so a mod manager
  would list nothing.
- **There is still a Language setting** (14c), so adding a translation later needs only its folder.
- **Older saves are refused until the release.** A save records the game version, and a save from any other
  version is refused with a clear message. Upgrade steps for old saves start after the release in Phase 15.
- **A save is a snapshot** (see Approaches).
- **The summary's contents** are the developer's list in Intent plus the additions under "The
  end-of-campaign summary", all agreed.
- **The faction goals** are the six tests under "Faction goals", checked when the campaign ends.
- **Raiders are counted as gold, not people:** "Taken by pirates" counts only pirate landings, the only cause
  that takes population, and a separate line counts gold plundered by others' Raiders.
- **End campaign:** after the player keeps playing past year 500, the game menu offers End campaign, so the
  summary is never lost.
- **The rest of this document** is the design as played back to the developer and accepted: the title screen,
  faction select, difficulty, game over, year 500, saving and settings as described below.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | **Snapshot.** A save is the whole game state as it stands, compressed, with the game version on it. Loading reads it back exactly | Fast to load in any year. Files run a few hundred kilobytes. It is safe because saves from other versions are refused anyway |
| B | **Replay.** A save is the seed plus every command the player gave; loading re-simulates from 149 | Tiny files, but a year-450 load takes minutes with the AI, and any rules change silently alters old games. Small files buy nothing when old versions are refused |
| C | Snapshot plus the commands since | Only useful for multiplayer or a replay viewer, neither of which is planned |

There was one sensible way for each of two smaller choices:

- **The campaign tally is kept by the game rules** (`src/sim/`) as things happen, and saved with the game.
  Rebuilding it from the world log can't work, because the log keeps only its newest entries.
- **Faction select reuses the real map** and its renderer, so a modded map would appear there for free.

## Goals

### 14a: a new game, and its end

- A title screen with Continue, New game, Load, Settings and Quit.
- Faction select on the political map, with a summary of the chosen country, a difficulty row and Play.
- Five difficulty levels that change the player's production.
- A campaign tally for every country from 1 January 149, saved with the state.
- Faction goals as data, checked at the end.
- The year-500 choice, game over, the end-of-campaign summary, and Exit to title.

### 14b: saves

- Named saves, a quick save, a yearly rotating autosave, Load, Continue, and deleting saves.
- A save that loads plays on exactly as if it had never been saved.

### 14c: settings

- Key rebinding stored over the one bindings table, key names that follow the layout, fullscreen, autosave on
  or off, and the language. Settings survive a restart.

## Rules: a new game (14a)

### Title screen

- **Buttons, top to bottom:** Continue (loads the newest save; greyed when there is none), New game, Load,
  Settings, Quit. It shows the game's name above them.
- The app opens on the title screen once the content has loaded. The loading and error screens stay as they
  are.
- **Exit to title** joins the game menu, above Quit. It first asks "Leave this game? Progress since your last
  save is lost." (Leave / Stay). Before 14b the question says progress is lost, since there are no saves yet.

### Faction select

As the mock-up in [UI and Controls](../../design/17-ui-controls.md#faction-select) shows: the map on the left,
a summary panel on the right.

- **The map** is the real map in political mode. It can be moved and zoomed as in a game, but no other map mode
  or panel is available. Countries whose `playable` is false are drawn greyed and can't be chosen. Clicking a
  playable country's province chooses that country and outlines its land.
- **Chosen at first:** the scenario's `defaultCountry` (Seirone), so Play works without a click.
- **The summary** shows:
  - the country's name;
  - its ruler, with the ruler's name, age and traits as on 1 January 149;
  - its faction's meter by name;
  - **how hard it is to play**, from 1 to 3 stars;
  - **its goal** as one line of text.

  The last two are new data per faction. The twelve Kush kingdoms share the Kush faction's text.
- **Difficulty:** a row of the five levels, with Journeyman chosen at first. Hovering over a level shows its
  production change.
- **Play** starts the game, paused, on 1 January 149, with the AI on, the chosen country and the chosen
  difficulty. **Back** returns to the title screen.
- **The seed is rolled when faction select opens** (my call), and the starting world is built from it then, so
  the summary shows the rulers the player will actually get: the Kush kingdoms' traits are rolled from the seed.
  Play uses that same world. Opening faction select again rolls a new one.

### Difficulty

As proposed in [Overview](../../design/00-overview.md#difficulty), now decided:

| Level | Player's production |
|---|---|
| Novice | +20% |
| Apprentice | +10% |
| Journeyman | 0% |
| Expert | −10% |
| Master | −20% |

- The change applies to the player's production of food, minerals, coal, consumer goods and military
  equipment, and to luxuries (my call: the proposal predates them, and they are produced like the rest). It
  does not apply to gold, since tax and trade have their own modifiers.
- **It changes output, not inputs** (my call): workshops make more or less from the same minerals. On the easy
  levels that is a free bonus, which is the point of them.
- It changes only the player's numbers. The AI is the same at every level.
- It is stored in the game state, so a save keeps it, and it can't be changed mid-game.
- It shows in the production breakdowns the player already sees, as its own line, "Difficulty".
- The levels and their percents are data, in `common/difficulty.json`. The names are localization keys.

### The campaign tally

Every country keeps a tally from 1 January 149, held in the game state and saved with it. It is counted by the
rules as things happen, for every country, AI or not. Counting for everyone costs little and lets the summary
compare the player's country with the rest of the world.

| Tally | Counts |
|---|---|
| Rulers | Each ruler who reigned, the first included; and the longest reign (ruler and years) |
| Wars | Each war the country was on a side of; won, lost or drawn by how it ended (see below) |
| Provinces | Provinces gained and lost by any means (peace, revolt, colonization, breaking away); the most held at once and the day |
| Soldiers | Own men lost in battle; enemy men killed in battle by the country's armies; own men lost to attrition, counted apart |
| Battles | Land battles won and lost; the largest won (by enemy men at its start) |
| Ships | Own warships sunk; enemy warships sunk by the country's fleets, pirates included; own cargo ships sunk by pirates |
| Piracy stopped | Pirate fleets beaten at sea, plus pirate landings repelled |
| Taken by pirates | Population lost to pirate landings |
| Plundered by raiders | Gold lost to others' Raiders |
| Plague | Population lost to plague, including where it spread |
| Gold | Gold earned (income, not net of expenses) |
| Largest army | The most regiments the country had at once, and the day |
| Years at war | Days on which the country was at war |
| Its faction's story | Colonies founded; great revolts faced and survived; whether it claimed the Kush throne |
| Start | Provinces, population and monthly income on 1 January 149, for "then and now" |

- **Won, lost or drawn:** a war is won by the side whose leader received the peace terms, lost by the side that
  gave them, and drawn when it ended with no terms (a white peace, or the war ending because one side's leader
  vanished). A country that left by a separate peace counts as having lost.
- **Rebels count in battle, not in wars** (my call): a land battle against rebels or a great revolt counts
  toward Soldiers and Battles like any other, since the men died the same way. Revolts never count as wars.
- **Allies sharing a battle** split its enemy kills, and the battle's win or loss counts for each of them. Kills
  are split by the men each brought at the battle's start; ships sunk at sea are split the same way.
- **"Faced and survived":** a great revolt counts as faced when it rises against the country, and as survived
  when it is beaten rather than breaking away.

### Faction goals

Each faction's goal is data in `common/factions.json`: a `goal` with a localization key for its line in the
summary and faction select, how hard the faction is to play (1-3 stars), and a **test** made of conditions. The
tests are checked once, when the campaign ends (by stopping at year 500, or for the record on game over, where
they will have failed).

| Faction | Achieved when | Condition kinds |
|---|---|---|
| Seirone | It owns all 12 provinces of the Aravell region | `ownsRegion` |
| Aidmir | It still holds every province it held on 1 January 149, and legitimacy is outside its danger band | `holdsStart`, `meterOutOfDanger` |
| Leon | None of its colonies has broken away, and it holds 50+ naval dominance on its colonial lanes | `noneBrokeAway`, `laneDominance` |
| Mercia | It owns at least one province Leon held on 1 January 149 | `ownsStartOf` |
| Muberk | It owns the Midland region | `ownsRegion` |
| Kush kingdom | It has claimed the Kush throne | `claimedThrone` |

The Northern Federation members, the Black Forest Tribes and Eccitia aren't playable. Their factions have no
goal, so their summary leaves the goal line out.

Proposed values for the star rating (the builder drafts them, the developer edits them in review): Seirone 2,
Aidmir 3, Leon 2, Mercia 2, Muberk 1, Kush 3. The goal lines are drafted from the factions doc in the same way.

### The end

- **Game over:** at the end of any day on which the player's country owns no provinces, the game stops. A
  screen says the realm has fallen, followed by the end-of-campaign summary, with Back to title. This turns
  the overview's proposed meaning of "eliminated" into a decision.
- **Year 500:** on 1 January 500 the game pauses, and a dialog asks whether to **end the campaign** (the summary
  follows) or **keep playing**. Keep playing never asks again; instead, from then on the game menu has an **End
  campaign** button, which asks to confirm and then shows the summary. Whether it was asked is in the state, so a save
  remembers it.
- **The end-of-campaign summary** is one screen. Ending a campaign shows it, and so does game over, so a
  fallen realm still sees its record. It shows:
  - the country, its ruler, the date and the difficulty;
  - **its goal:** achieved or not, with its line;
  - **then and now:** provinces, population and monthly income on 1 January 149 against today, and its rank
    among the world's countries, by provinces held and then by population;
  - every tally above, in four groups: Realm (rulers, provinces, gold, years at war), War (wars, battles,
    soldiers, largest army), Sea (ships, piracy stopped, taken by pirates, plundered
    by raiders), and Fate (plague, and the faction's
    story);
  - **Back to title.** After year 500, ending is final: the game isn't kept to play on. Saves made earlier
    still load.

## Rules: saves (14b)

- **Where:** in the app's user-data folder (Electron's `userData`), under `saves/`, one file per save.
  The window can't read the disk, so a new preload bridge, `window.gameSaves`, lists, writes, reads and
  deletes saves through the main process. It touches only files inside `saves/`, so a name such as `../x`
  can't reach the rest of the disk.
- **The file:** a header and the state, as JSON, compressed with gzip, under an extension the builder picks. The
  header holds the game version (`package.json`'s), the base pack's version, the **build ID** (see Refused
  saves), the save's name, the country, the
  in-game date, the difficulty, and when it was saved (real time). The header can be read without reading the
  state, so the save list opens quickly.
- **A save loads exactly:** the state holds everything the rules need, the dice included, so a game played for
  a year, saved, loaded and played for another year matches one played for two years without saving. The camera
  and the open panels aren't saved; a loaded game opens paused, centred on the capital.
- **Writing safely:** a save is written to a temporary file, then renamed over the old one, so a crash
  mid-write never destroys an existing save.
- **Save (game menu):** a dialog lists the saves and has a name box, filled at first with the country and the
  date. Saving over an existing name asks first. Saving is allowed while an event waits for an answer: the
  pop-up is waiting again after a load.
- **Quick save:** Ctrl+S writes one slot, the quick save, with no questions. A notice says "Game saved".
- **Autosave:** on 1 January each year (not the start day), the game writes an autosave and keeps the last 3,
  overwriting the oldest. It is on unless Settings turns it off (14c).
- **Load (title screen and game menu):** lists every save, newest first, with its name, country, in-game date and
  when it was saved. Quick save and autosaves are marked as such. A save can be deleted from the list, after a
  question. Loading from inside a game first asks, as Exit to title does.
- **Continue:** loads the newest save, whatever kind it is.
- **Refused saves:** a save from another game version, base pack version or build, or one that can't be read,
  is shown greyed in the list with the reason ("Made with version 0.1.0; this is 0.2.0", "Made with another
  build of the game", "This file is damaged"). It can still be deleted. Nothing crashes on a bad file.
- **The build ID** (my call): both version numbers have stayed at 0.1.0 all along, so on their own they would
  never refuse a save made before a later PR changed the state. The build stamps in the commit it was built
  from (dev and e2e builds stamp a fixed test ID), and a save from another build is refused. That is the
  developer's ruling made strict: a play-test save dies with each new build, and nothing half-loads.
- **What's checked on load:** the header's versions first. The state is then read as the version wrote it; the
  builder decides how much shape-checking a same-version save needs.

## Rules: settings (14c)

- **Where:** `settings.json` in the user-data folder, through the same bridge or a sibling one. A missing or
  damaged file means the defaults, and the next change rewrites it.
- **Opened** from the title screen and from the game menu. Time stays held while Settings is open in a game, as
  it is for the game menu.
- **Keys:** every action in the bindings table, grouped as the hotkey table groups them (time, panels, the map,
  the game). Each action shows **two key slots** (my call), since many actions already have two or more keys
  (W and the up arrow move the map). Click a slot, then press its new key, which replaces that slot only.
  Actions with more than two default keys (zoom has four) show the first two; the rest stay bound until a slot
  is changed or the player resets.
  - A new key is stored the way the action's default keys are: **by position** for map movement and the
    speed digits, **by letter** for the rest, so the rule in the hotkey table keeps holding.
  - **A clash** is any two bindings one keystroke would trigger on the player's layout, whether bound by
    position or by letter.
  - If the key already belongs to another action, it moves to the new one, and the other action shows as
    **unbound**, in red. Settings can't be closed while an action is unbound.
  - Esc cancels a change in progress. **Esc itself can't be rebound,** so the game menu is always reachable.
  - **Reset to defaults** puts every key back.
  - The player's changes are stored on top of the bindings table, as `src/data/key-bindings.ts` already
    anticipates. The hotkey hints in tooltips follow the player's keys.
- **Key names follow the keyboard layout:** a key bound by position (map movement, 1-5) shows the label printed
  on the player's keyboard (W A S D shows as Z Q S D on AZERTY), using Chromium's keyboard layout map. If the
  layout can't be read, names fall back to QWERTY. Letter shortcuts already follow the letter printed on the key.
- **Fullscreen:** on or off, the same as F11, and remembered between sessions.
- **Autosave:** on or off.
- **Language:** a list of every language folder the base pack has under `localization/` (today only `en`), each
  shown by its own name (a `language.name` key in that folder). Choosing one reloads the text and the wiki at
  once, in the title screen or mid-game. Any key missing from it falls back to English, as the modding design
  says. English remains the source the key test checks.

## UI

- New screens: the title screen, faction select, the end-of-campaign summary, game over, Save, Load and
  Settings. The year-500 question is a dialog, and Exit to title and End campaign are game-menu buttons, each
  with its question.
- Every visible string goes through localization keys named in `src/ui/text-keys.ts`, star ratings and
  difficulty names included.
- Screens are reachable by keyboard where the game menu already is (Esc backs out of Load, Save and Settings to
  where they were opened from).

## Data

- `common/difficulty.json`: the five levels, each with its ID and production percent, and which is the default.
- `common/factions.json`: each playable faction gains `goal` (text key, stars, conditions).
- Localization: the new screens' text, the difficulty names, each faction's goal line, and `language.name`.
- Wiki: new articles for **Difficulty**, **Saving and loading**, **The end of a campaign** (year 500, game over,
  the summary and the goals) and **Settings**. The existing faction articles link their goal.

## Non-goals

- Mods: the mods folder, load order and mod manager.
- Translations. The Language setting exists, with English only.
- Upgrade steps for old saves (Phase 15).
- Steam cloud saves, ironman mode, and a quick-load key.
- Changing difficulty mid-game.
- Sound and music settings (Phase 15), UI scale and other display settings.
- Making the Northern Federation members, the Black Forest Tribes or Eccitia playable.

## Anti-goals

- **A loaded save that plays differently** from the game it was saved from.
- **A save lost silently:** a crash mid-write, a refused save hidden from the list, or a save overwritten
  without a question.
- **Keys that lock the player out:** no binding the player can make leaves Esc, or any action, unreachable
  without their knowing.
- **A summary that lies:** a tally that misses a cause, such as soldiers who die to attrition counted as
  killed in battle, or the player's own revolts counted as wars.

## Testing

- **Rules (unit):**
  - each tally counts its causes and only those, for the player and an AI country alike;
  - each goal condition's test passes and fails;
  - difficulty changes the player's production, gold excepted, and leaves the AI's untouched;
  - game over happens the day the last province is lost;
  - the year-500 question comes once, and End campaign appears in the game menu only after it.
- **Saves (unit):** a state survives a write and a read deep-equal. A game played a year, saved, loaded and
  played another year equals one played two years straight. Another version's save is refused with its reason,
  and a damaged file is reported, not thrown.
- **Main process (unit):** save names can't escape `saves/`, the write is atomic, and the autosave rotation
  keeps 3.
- **Settings (unit):** moving a taken key leaves the other action unbound, Esc can't be rebound, reset restores
  the table, and a damaged settings file gives the defaults.
- **e2e:**
  - start as Leon on Expert from the title screen;
  - save, exit to title, Continue, and find the same date and country;
  - rebind a panel key, restart, and find it kept;
  - force a game over through the e2e hook and see the summary;
  - load a save from another version and see it refused.
- **The soak** keeps passing, and gains a check that every country's tally is consistent: provinces gained
  minus lost equals the change in provinces held.

## Docs to update

- [Overview](../../design/00-overview.md): difficulty and "eliminated" decided, and Journeyman confirmed as the
  middle level.
- [UI and Controls](../../design/17-ui-controls.md): Screens, Faction select, Saving and the new Settings
  section, each marked built in its PR.
- [Factions](../../design/02-factions.md#faction-goals): each goal's test.
- [Modding](../../design/19-modding-content-localization.md): the Language setting built, and saves storing text
  IDs and refusing other versions.
- [Roadmap](../../design/roadmap.md): Phase 14's row without mods and languages, and those two under "Not
  scheduled yet".
- [Tech and Workflow](../../design/18-tech-workflow.md): where saves and settings live.

## Names still open

- **Journeyman** was proposed as the middle level's name; this spec uses it unless the developer prefers
  another.
- The save file extension.

## Left to the builder

- How the screens switch (a screen state above `App`), and how faction select shares the map renderer.
- Where each tally is counted in the rules, as long as every cause in the table is covered and the soak's
  consistency check holds.
- How much shape-checking a same-version save gets.
- The layout of the summary and Load screens within the existing panel style.
