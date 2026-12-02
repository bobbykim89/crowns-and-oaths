# Buildings

## Infrastructure

- Every province starts with **infrastructure level 1** and **4 building slots** by default.
- Each level of infrastructure opens **1 more building slot**. Maximum level is **5** (8 slots).
- All **capitals** start at infrastructure 5.

Per infrastructure level:

| Effect | Amount |
|---|---|
| Unit mobility | +5% per level above 1 (+20% at level 5) |
| Corruption | -10% per level above 1 (-40% at level 5) |
| Trade | Bonus to trade *(Proposed: +5% trade income per level above 1)* |
| Consumer goods | +1 per day per level |
| Food | +1 per day per level |
| Minerals (and coal) | +1 per day per level, only if the province has minerals |

> **Proposed (tuning values):** Raising infrastructure by one level costs 50 gold x the new level, plus
> 20 consumer goods x the new level, and takes 6 months. Leon's colonies requesting infrastructure use the
> same cost (see [Events](14-events-decisions.md#leon)).

## Construction

- Constructing a building uses **consumer goods**. The more consumer goods a province produces (or receives
  through domestic trade), the faster construction goes.

> **Proposed (tuning values):** Each building has a gold cost, a consumer-goods cost and a base build time.
> Build speed = base speed x (1 + local consumer goods per day / 10). One construction at a time per
> province.

## Building list

"One per province" limits come from the notes. Limits marked *(Proposed)* fill gaps.

| Building | Where | Limit | Effect | Upgradable by research |
|---|---|---|---|---|
| **Royal palace** | Capital only | One, capital | -50% corruption and +20% tax in the capital. Produces a small amount of research every day. | — |
| **Tax office** | Any | One per province | -10% corruption, +20% tax | Yes, efficiency |
| **Barrack** | Any | One per province | -20% infantry training time | — |
| **Stable** | Any | One per province | -20% cavalry training time | — |
| **Merchant guild** | Capital only | One, capital | +20% trade income, +20% trade-relationship growth. Enables trading. | Yes, plus merchant cap |
| **Trading port** | Shore | One per province | Enables naval trade. Research adds +20% trade income and +20% trade-relationship growth. | Yes |
| **Fishing port** | Shore | One per province *(Proposed)* | +5 food and +30% food production | Yes, efficiency |
| **Farm** | Not desert, not shore | Stackable *(Proposed)* | +50% food production. -20% output in mountain provinces. | Yes, efficiency |
| **Irrigation** | River only | One per province | +50% food production | — |
| **Mine** | Provinces with minerals | Stackable *(Proposed)* | +5 minerals (and +5 coal for Seirone), +50% mineral (and coal) production. +20% in mountain provinces. | Yes, efficiency |
| **Workshop** | Any | Stackable *(Proposed)* | Turns minerals into +5 consumer goods and +5 military equipment per day | Yes, up to +50% efficiency |
| **Artisan guild** | Any | One per province | +5 luxury goods per day | Yes, up to 100% efficiency |
| **University** | Any | One per province | +5 research per day | Yes, output |
| **Patrol office** | Any | One per province *(Proposed)* | +20% stability in the province | Yes, efficiency |
| **Fortress** | Any | One per province *(Proposed)* | +20% defense in the province. Slows sieges (see [Battle and War](11-battle-and-war.md#sieges)). | Yes, efficiency |
| **Shipyard** | Shore | One per province *(Proposed)* | Builds ships for cargo or war | Yes, production speed |
| **Military port** | Shore | One per province *(Proposed)* | Station and resupply warships. Holds **25** warships. | Yes, capacity up to **50** |

> **Proposed:** A workshop uses 5 minerals per day at base efficiency. If minerals run short, its output
> drops proportionally.

## Upkeep

Government buildings cost gold upkeep: **tax office, barrack, stable, trading port, university, patrol office,
fortress**.

> **Proposed (tuning values):** 0.5 gold per month each, and fortresses 2 gold per month. Production
> buildings (farm, mine, workshop, artisan guild, fishing port, shipyard) have no upkeep. Their cost is the
> building slot they use.

## Research links

Building upgrades are unlocked through research (see [Research](13-research.md)):

- **Production:** farm, mine, workshop, artisan guild, fishing port, shipyard
- **Military:** barrack, stable, fortress, military port
- **Government:** royal palace, tax office, university, patrol office
- **Commerce:** merchant guild, trading port
