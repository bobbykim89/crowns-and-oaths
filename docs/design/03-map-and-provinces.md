# Map and Provinces

> **Map sketch:** waiting for the user's rough drawing. [Open Questions](open-questions.md#1-the-map) lists
> what the sketch should show. Once it exists, this section will link to it and give approximate province
> counts per faction.

## Provinces

A province is the smallest piece of land. Each province has:

- an owner (or none, for native lands)
- one **main terrain**, plus optional features: **river**, **shore**, **cold climate**, **tropical climate** *(Proposed structure)*
- population, with slaves tracked separately in Aidmir and Kush (see [Government](06-government.md#population))
- an **infrastructure** level from 1 to 5, and building slots (see [Buildings](05-buildings.md))
- resources it can produce: food, minerals (and coal for Seirone), consumer goods
- a **core** status (see below)
- membership in a **region**

Every province can hold different resources. Mountain provinces are more likely to have minerals.

## Terrain and farming

| Terrain / feature | Farming modifier | Other |
|---|---|---|
| Plains | 0% | Most suitable for farming |
| Mountains | -30% | Higher chance of minerals |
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

## Province count

The world has about **300 land provinces** (decided 2026-11-30), plus roughly 40-60 sea zones. That's enough
for meaningful borders and wars while staying "EU4-lite" and keeping the AI fast at x5 speed.

> **Proposed (rough split, tuning):**
>
> | Area | Provinces |
> |---|---|
> | Kush lands (about 12 kingdoms, 4-5 regions) | 60-70 |
> | Aidmir, including Aravell, Eccitia and the Midland | 50-60 |
> | Muberk | 40-50 |
> | The north: Seirone and the federation members | 30-40 |
> | Leon | 15-20 |
> | New World: colonies, native lands, frozen south | 40-50 |
> | Mercia, the Black Forest, the desert edges | 15-20 |

## Regions

A **region** is a named group of provinces. Regions are used by cores and decisions.

| Region | Used for |
|---|---|
| Kush regions (4–5) | Owning a whole Kush region gives cores on it. Owning all of them unlocks the Kush Empire. |
| Aravell (Aravell) | *(Proposed condition)* Owning all of it unlocks Seirone's "Reclaim Aravell" decision. Aidmir holds it at the start. |
| Eccitia | Aidmir's hold on it decides whether Eccitian Legionaries can be recruited. |
| Midland | The old gateway between west and east. Aidmir holds it at the start; Muberk lost it in the treaty that ended the First Age. *(Proposed)* Muberk starts with a claim on it. |
| New World | Leon's colonies, native lands and the frozen south. |

> **Proposed:** Every province belongs to exactly one region. Regions are also used for map labels and for
> region-wide events (such as famine or pirate raids).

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

## The New World

A land something like Australia, across the sea from Leon.

| Land type | Owner | Description |
|---|---|---|
| Leon's colonies | Leon | Spread along the coastlines. Marked as **colonial**, so Bond with Colonies applies to them. |
| Native lands | None | Unclaimed provinces with a native population. They are not AI countries. *(Proposed)* |
| Frozen south | None | Too cold to settle. Impassable wasteland shown on the map. *(Proposed)* |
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

> **Proposed:** the real map is a province image, each province painted in its own colour, with a table
> giving each colour its province ID, terrain and region, so the map can be expanded in any paint program.
> Province owners at the start date live in the scenario, not the map. See
> [Modding, Content and Localization](19-modding-content-localization.md#the-map-proposed).
