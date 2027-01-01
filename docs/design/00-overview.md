# Overview

## Title

**Crowns and Oaths** is the working title (chosen 2026-11-30). It names two threads that run through every
faction: crowns (rulers, heirs, succession, empires) and oaths (Seirone's royal oath, federation loyalty, Aidmir's
legitimacy). The code (repository, package name and app ID) uses `crowns-and-oaths`. Renaming it is cheap until
release, because after release the app ID decides where save files are stored.

## Vision

A lighter take on Europa Universalis IV, set in an original fantasy world first written for a high-school
creative writing class. You rule one faction through centuries of war, trade, diplomacy and internal
politics. Each faction has a built-in **flaw that becomes its signature mechanic**. Seirone depends on food
it cannot grow, Aidmir's legitimacy slowly drains away, Leon's colonies drift apart, and so on (see
[Faction Mechanics](15-faction-mechanics.md)).

## Pillars

1. **Every faction plays differently.** Shared core systems, plus one unique mechanic and unit roster per
   faction.
2. **Readable systems.** Fewer, clearer numbers than EU4. A player can see why something happened.
3. **A living world.** AI factions pursue their own goals, and events fire for them just as they do for the
   player.
4. **Built to grow.** More factions and content will come in later updates, so data and systems are modular.
   The base game, expansions, scenarios and player mods are all content packs of data files, and all text can
   be translated (see [Modding, Content and Localization](19-modding-content-localization.md)).

## Campaign shape

| Item | Rule |
|---|---|
| Start date | 1 January, year 149 of the Second Age |
| Time unit | One tick = one day |
| Calendar | 12 months, 365 days, no leap years (decided 2026-12-02). Real month names until the Second Age months are named. |
| Speed | Adjustable from x1 to x5, at fixed rates the same on every computer (decided 2026-12-02): x1 0.5, x2 1, x3 2, x4 5, x5 10 days per second (tuning values in `content/base/common/speeds.json`) |
| Pause | Space bar toggles pause |
| Victory | None. The game is a sandbox. |
| Soft end | On 1 January 500 the game pauses and asks whether to end the campaign or keep playing. After Keep playing it never asks again, and the game menu offers End campaign instead (built in Phase 14a). |
| Hard end | The game ends when the player's country owns no provinces at the end of a day: its realm has fallen (decided and built in Phase 14a). Either end shows the end-of-campaign summary. |

```mermaid
flowchart LR
    Start([1 Jan, year 149]) --> Play[Daily ticks: economy, armies, AI, events]
    Play --> Elim{Player owns no provinces?}
    Elim -- yes --> GameOver([Game over])
    Elim -- no --> Y500{Reached year 500?}
    Y500 -- no --> Play
    Y500 -- yes --> Choice{Continue?}
    Choice -- yes --> Play
    Choice -- no --> End([End of campaign summary])
```

## Difficulty

Five levels, picked on faction select and fixed for the whole game (built in Phase 14a). Easier levels give
the player a bonus to production, and harder levels a penalty. Journeyman, the middle level, is the default.

| Level | Production modifier (tuning value in `common/difficulty.json`) |
|---|---|
| Novice | +20% |
| Apprentice | +10% |
| Journeyman | 0% |
| Expert | -10% |
| Master | -20% |

The modifier applies to what the player's provinces make: food, minerals and coal, goods, equipment and
luxuries. Workshops make more or less, but use the same minerals. It does not apply to gold, because tax and
trade have their own modifiers. Difficulty changes only the player's numbers: AI countries are the same at
every difficulty.

The country the player picks is a second kind of difficulty: each has 1 to 3 stars for how hard its start is, with the
reasons (built in Phase 20c; see [How hard each start is](02-factions.md#how-hard-each-start-is)).

## Scope

- **Single player only.** No multiplayer is planned.
- **Playable at launch:** Seirone, Aidmir, Leon, Mercia, Muberk, and about 12 Kush kingdoms (see
  [Factions](02-factions.md)).
- **Non-playable for now:** the Northern Federation members, Black Forest Tribes and Eccitia. They are real
  countries with provinces and AI, and could be made playable later.
- **Graphics:** 2D sprites with shadows for a slight 3D feel.
- **Audio:** undecided (see [Open Questions](open-questions.md)).
- **Mods and languages:** moddable through content packs; English at launch, translatable later (decided
  2026-12-02).

## Non-goals

- Multiplayer.
- Historical accuracy. The world is original fantasy, though it borrows from real history.
- EU4's level of detail (estates, many separate mana types, trade nodes). If a system doesn't make the
  factions play differently, it is cut.
