# Map and Provinces

> **Map sketch:** the developer's sketch is in [`map-sketch/`](map-sketch/): the main continent, the Kush
> lands and the New World (received 2026-12-02). Phase 4c turned it into the game's map (built 2026-12-03);
> the map files in `content/base/` are now the source and are edited by hand.

## Provinces

A province is the smallest piece of land. Each province has:

- an owner (or none, for native lands)
- one **main terrain**: plains, hills, forest, mountains, desert, jungle or marsh (sea zones have sea), plus
  optional **features**: **river**, **cold climate**, **tropical climate**, and **shore**, which every land
  province touching a sea zone has automatically (built in Phase 4b)
- population, with slaves tracked separately in Aidmir and Kush (see [Government](06-government.md#population)).
  Each land province's starting population is set by hand in the scenario (`population` in
  `scenarios/149/scenario.json`), alongside its starting infrastructure and buildings (built in Phase 5a).
  Since Phase 17c more people live high up: every mountain province's 149 population was doubled and every hill
  province's × 1.3 (to the nearest 1,000, halves up), and the world starts with 49,293,600 people
- an **infrastructure** level from 1 to 5, and building slots (see [Buildings](05-buildings.md))
- resources it can produce: food, minerals (and coal for Seirone), consumer goods
- a **core** status (see below)
- membership in a **region**

Every province can hold different resources. Only provinces with the **minerals** feature mine minerals
(built in Phase 5a). In the base map every mountain province has it, and so does about a third of hill provinces (8 of 19 since
Phase 17c, Mercia's capital among them);
the feature changes nothing else, so its farming modifier is 0.

## Terrain and farming

| Terrain / feature | Farming modifier | Other |
|---|---|---|
| Plains | 0% | Most suitable for farming |
| Mountains | -30% | Higher chance of minerals |
| Hills *(Proposed, added 2026-12-02)* | -15% *(tuning)* | A milder mountains; half the mountain penalties in battle |
| Cold region | -30% | |
| Tropical region | +40% | |
| Desert | -100% | No farming at all |
| River | +50% | Allows Irrigation |
| Jungle | -40% | |
| Forest | -30% | |
| Shore | -30% | Allows fishing (Fishing port), Trading port, Shipyard, Military port |
| Muddy / marsh *(Proposed as a farming terrain)* | -20% *(Proposed)* | Mostly a combat terrain in the notes |

> **Proposed:** Main terrain and features **add together**. For example, a cold shore province is
> -30% -30% = -60%. Total farming is capped between -100% and +100%.

Combat effects of terrain are in [Units](10-units.md#terrain-modifiers).

**As built in Phase 17c:** Leon's heartland is river plains. Leon, Alcarena and Villalumbre are plains with the
river feature (from hills), with Leon 450,000 people and Alcarena and Villalumbre 225,000 each; Alcarena and
Villalumbre lost their minerals. Mercia's capital, still hills with a river, gained minerals, so a mine and a
workshop can be built there.

## Wasteland

**Wasteland** is land nobody can own or cross, such as an impassable mountain range or the frozen south. It
has a name and an outline but no owner, region or features, and it draws dark grey in every map mode
(built in Phase 4b).

## How the map is stored

Built in Phase 4b (2026-12-02); see [Modding, Content and Localization](19-modding-content-localization.md#the-map).

- **`map/provinces.png`** holds the shapes: each province, sea zone or wasteland is painted in its own exact
  color. Every pixel belongs to one.
- **`map/provinces.json`** gives each color its province: text ID, color, kind (land, sea or wasteland),
  terrain, features and region.
- **`map/regions.json`** lists the regions; **`common/terrain.json`** the terrains, with their colors in the
  terrain map mode, and the features.
- At startup the game traces the image into outlines. Each border between two provinces is traced once and
  shared, so neighbors always meet exactly. A province may have several pieces (islands) and holes (lakes).
  Neighbors are the provinces whose pixels touch; touching only at a corner doesn't count.

## Province count

The world has about **300 land provinces** (decided 2026-11-30), plus roughly 40-60 sea zones. That's enough
for meaningful borders and wars while staying "EU4-lite" and keeping the AI fast at x5 speed.

As built in Phase 4c (2026-12-03): **291 land provinces**, **50 sea zones** (36 along the coasts, 14 in the
open sea) and **6 wasteland** (the Roof of Globe, the Sundering Peaks, the Seiranii Mountains, the Desert
Heart, the Sierra del Alba and the Sierra de los Vientos).

**As built in Phase 10a:** the rules know every sea zone: its sea neighbours, the land provinces it touches,
its body of water, and whether it is **coastal** (touches land) or **deep**; every land province knows the sea
zones it touches. All traced from `map/provinces.png`. Emperor's Bay has 45 zones (32 coastal) and the
Saltmere 5 (3 coastal).

| Holder at the start | Land provinces |
|---|---|
| The 12 Kush kingdoms | 66 (3 to 8 each) |
| Aidmir (with Aravell, Aidmirian Eccitia, the Midland and the Great Desert's west edge) | 54 |
| Muberk | 39 |
| Leon (with its hills, colonies and the Eastern Isles) | 32 |
| The north: Seirone 10, Dagoria 9, Sarga 5, the Order of the White Mountain 4, Ipiron 3 | 31 |
| The Black Forest Tribes | 20 |
| The Steppe People (the Steppe and the upper Muberk Hills) | 14 |
| Mercia 4, Eccitia 5, the Archipelago Natives 4 | 13 |
| Unowned: the Jungle 10, the Unknown Land 12 | 22 |

## Regions

A **region** is a named group of provinces. Regions are used by cores and decisions.

| Region | Used for |
|---|---|
| Kush regions (4–5) | Owning a whole Kush region gives cores on it. Owning all of them unlocks the Kush Empire. |
| Aravell (Aravell) | *(Proposed condition)* Owning all of it unlocks Seirone's "Reclaim Aravell" decision. Aidmir holds it at the start. |
| Eccitia | Aidmir's hold on it decides whether Eccitian Legionaries can be recruited. |
| Midland | The old gateway between west and east. Aidmir holds it at the start; Muberk lost it in the treaty that ended the First Age. *(Proposed)* Muberk starts with a claim on it. |
| New World | Leon's Colonies, the Eastern Isles, the Jungle, the Unknown Land and the Unknown Archipelago. |

Every land province belongs to exactly one region; sea zones and wasteland belong to none (built in Phase
4b). The province panel shows it.

The 29 regions as built (Phase 4c): Seirone, Dagoria, Sarga, the White Mountain, Ipiron, Aravell, Aidmir,
the Midland, Aidmirian Eccitia, Eccitia, the Great Desert, Western Muberk, Eastern Muberk, the Black Forest,
the North Woods, the Black Forest Road, Leon, Mercia, the Steppe, North / White / Central / West / Southern
Kush, Leon's Colonies, the Eastern Isles, the Jungle, the Unknown Land and the Unknown Archipelago. The Great
Desert is split between Aidmir and Muberk. Muberk's land splits in two along its main river, which runs south
from the Steppe to the sea just east of Bolganiye: Western Muberk (26 provinces, with the capital and the
Muberk Hills) and Eastern Muberk (13).

> **Proposed:** Regions are also used for map labels and for region-wide events (such as famine or pirate
> raids).

## Cores

A **core** province fully belongs to its owner. A province you own without a core is held, but not yet
integrated.

> **Proposed:** penalties for a **non-core** province (tuning values):
> - -50% tax income
> - -50% manpower
> - -10% local stability
> - can spawn rebels when stability is low (see [Government](06-government.md#rebels))
>
> **How a province becomes a core:**
> 1. Region rules: conquering every province of a Kush region cores the whole region at once.
> 2. Time: after **10 years** of continuous ownership, the province becomes a core automatically.
> 3. All starting provinces are cores, including Aidmir's conquered lands. Aidmir's per-region
>    legitimacy rules still apply to those lands (see [Faction Mechanics](15-faction-mechanics.md#aidmir)).
> 4. A colony captured from Leon becomes an ordinary conquered, non-core province.

```mermaid
stateDiagram-v2
    [*] --> Owned: conquest or peace deal
    Owned --> Core: 10 years of ownership
    Owned --> Core: whole Kush region conquered
    Owned --> Lost: rebels win or province ceded
    Core --> Lost: rebels win or province ceded
    Lost --> [*]
```

**As built in Phase 9c:** a province is a core unless it was ceded or broke away from another owner; a
non-core becomes a core after 10 years, at once when returned to the country it was taken from, or when its
owner holds its whole Kush region. A non-core has −50% tax, half its people toward manpower, −10 local
stability and no recruiting. A country that loses its capital moves it to its best remaining province (a
core first, then infrastructure 3+, then the most people). See
[Battle and War](11-battle-and-war.md#as-built-in-phase-9c).

**As built in Phase 15b:** a non-core no longer becomes a core by itself. 5 years after it changed hands its
owner can integrate it for gold and months by its people (a province of 150,000: 75 gold, 18 months), paused
while it is occupied or in revolt. See [Battle and War](11-battle-and-war.md#as-built-in-phase-15b).

## The New World

A land something like Australia, across the sea from Leon.

| Land type | Owner | Description |
|---|---|---|
| Leon's colonies | Leon | Spread along the coastlines. Marked as **colonial**, so Bond with Colonies applies to them. |
| Eastern Isles | Leon | Two island provinces east of the colonies, also colonial. |
| Native lands | None | The Jungle and the Unknown Land: unclaimed provinces with a native population. They are not AI countries. *(Proposed)* |
| Unknown Archipelago | The Archipelago Natives | Hostile natives hold it as a non-playable AI country, like the Steppe People; explorers have never landed there (decided 2026-12-03). |
| Frozen south | None | Off the map: the sketch ends before it (decided 2026-12-03). |
| Interior | Native | Jungle and mountains largely block settlement inland. |

- Only **Leon** can explore and settle native lands. Colonies grow slowly through exploration (see
  [Faction Mechanics](15-faction-mechanics.md#leon)).
- A colony captured by any other faction becomes an **ordinary conquered province**, with no bond.
- The **golden city** from native myth exists only in events, not as a province.

## What the map sketch is needed for

```mermaid
flowchart LR
    Sketch[User's rough map sketch] --> Provinces[Province shapes and counts]
    Sketch --> Borders[Starting faction borders]
    Sketch --> Terrain[Terrain per province]
    Sketch --> Seas[Shore and deep-sea zones]
    Provinces --> Regions[Regions incl. Kush and Aravell]
    Borders --> Start[Start-date scenario data]
    Terrain --> Start
    Seas --> Start
    Regions --> Start
```

The map is stored as a province image (see [How the map is stored](#how-the-map-is-stored)); province owners
at the start date live in the scenario, not the map.

## Luxury provinces, as built in Phase 20b

A land province may have one **luxury**, part of the map like its ore (`luxury` in `map/provinces.json`). What it does is in
[Resources](04-resources-economy.md#luxuries-as-built-in-phase-20b). The Luxuries map mode shows them. At the 149 start:

| Country | Luxuries |
|---|---|
| Aidmir | silk (aidmir), tea (jinvalis), ceramics (kerameia) |
| Ambaral | dyes (ambaral) |
| Archipelago Natives | dyes (teverai), exotic animals (kaivoro) |
| Dagoria | furs (udrak), wool (burgal) |
| Dakshavan | spices (dakshavan), exotic animals (bhavaghat) |
| Devakshi | spices (devakshi), dyes (manikdhar) |
| Eccitia | whale meat (durnovac), wool (brennoc) |
| Gorvana | dyes (gorvana), exotic animals (simhakund) |
| Himesh | dyes (himeshpur), exotic animals (vanagiri) |
| Ipiron | furs (ipiron), whale meat (lomsala) |
| Kanthira | spices (kanthira) |
| Leon | silver (torrealta), coffee (villa_ventura), chocolate (santa_rosalba) |
| Madhyavar | dyes (madhyavar), exotic animals (gandharvi) |
| Mercia | wool (mercia), whale meat (eye_of_duchess), fine woods (wrenford) |
| Muberk | glassware (bolganiye), wine (altinsel), date palm (kumhisar) |
| Paschimar | spices (paschimar), exotic animals (gajavan) |
| Rajavanti | exotic animals (rajavanti), spices (swarnadi) |
| Sarga | whale meat (norvala) |
| Seirone | jewelry (koskenmaa), furs (sniegowo), clockworks (rautala) |
| Shvetapur | dyes (kamalvan) |
| Taluvar | exotic animals (taluvar), spices (nandavar) |
| Tavrakand | spices (tavrakand), dyes (ratnagar) |
| Unowned land | chocolate (zelkoa), exotic animals (malatze), coffee (saruki), spices (wekkara) |
