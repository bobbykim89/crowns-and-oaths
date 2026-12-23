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
| Consumer goods | +0.05 per day per level |
| Food | +1 per day per level |
| Minerals (and coal) | +1 per day per level, only if the province has minerals |

Raising infrastructure by one level costs **50 gold x the new level, plus 20 consumer goods x the new
level**, and takes **180 days** at base speed (tuning values, built in Phase 5b). It takes no building slot
and opens one when it finishes, but it occupies the province's builders like any construction. The player
raises it with the **Raise** button beside the level in the province panel. Leon's colonies requesting
infrastructure use the same cost (see [Events](14-events-decisions.md#leon)).

## Construction

- Constructing a building uses **consumer goods**. The more consumer goods a province produces (or receives
  through domestic trade), the faster construction goes.

Built in Phase 5b:

- Each building has a gold cost, a consumer-goods cost and a base build time (data in
  `common/buildings.json`; the wiki's building table shows them). Both costs are paid when the build is
  ordered, and a build can't be ordered without enough of both.
- **Build speed = base speed x (1 + local consumer goods per day / 0.5)**, the goods including the province's
  workshops at the country's workshop share. A province at infrastructure 1 builds at 1.1x, at level 5 at
  1.5x. The 0.5 is a tuning value (`construction.goodsPerSpeed`); it was 10 until goods were cut twentyfold
  on 2026-12-04, and fell with them so build times stayed the same.
- **One construction at a time per province**, a building or an infrastructure level. A building works from
  the day after it finishes.
- Built in Phase 8b, an active domestic trade route counts its capacity as consumer goods made in its
  province, for build speed only (see [Trade](09-trade.md#as-built-in-phase-8b)).
- Building is a player **command**: checked and applied at once, even while paused. A refused command says
  why (not your province, can't stand there, already built, already building, no free slot, not enough gold
  or goods). Cancelling and other countries building wait for later phases (demolishing came in Phase 18d) (the AI builds from
  Phase 13).

| Building | Gold | Goods | Days |
|---|---|---|---|
| Royal palace | 200 | 100 | 365 |
| Tax office | 100 | 50 | 180 |
| Farm | 50 | 40 | 120 |
| Irrigation | 80 | 60 | 180 |
| Fishing port | 60 | 40 | 120 |
| Mine | 60 | 40 | 150 |
| Workshop | 80 | 60 | 180 |
| Artisan guild | 100 | 60 | 240 |

The other nine buildings get their costs with the phase that gives them an effect.

## Building list

"One per province" limits come from the notes. Limits marked *(Proposed)* fill gaps. The eight buildings
Phase 5 can build (royal palace, tax office, fishing port, farm, irrigation, mine, workshop, artisan guild)
work as their rows say, their limits decided; in mountains the farm's bonus is +30% and the mine's +70%, and
flat amounts are added after the percentages.

| Building | Where | Limit | Effect | Upgradable by research |
|---|---|---|---|---|
| **Royal palace** | Capital only | One, capital | -50% corruption and +20% tax in the capital. Produces a small amount of research every day. | — |
| **Tax office** | Any | One per province | -10% corruption, +20% tax | Yes, efficiency |
| **Barrack** | Any | One per province | -20% infantry training time | — |
| **Stable** | Any | One per province | -20% cavalry training time | — |
| **Merchant guild** | Capital only | One, capital | +20% trade income, +20% trade-relationship growth. Enables trading. | Yes, plus merchant cap |
| **Trading port** | Shore | One per province | Enables naval trade. Research adds +20% trade income and +20% trade-relationship growth. | Yes |

Built in Phase 8b: the Merchant guild gives 2 merchants, +20% tariffs and +20% trade-relationship growth,
and costs 100 gold, 50 goods and 180 days; the Trading port gives 1 merchant and lets sea routes start
there, and costs 80 gold, 40 goods and 150 days. Each costs 0.5 gold a month. Research bonuses and the
merchant cap wait for Phase 11.
| **Fishing port** | Shore | One per province *(Proposed)* | +5 food and +30% food production | Yes, efficiency |
| **Farm** | Not desert, not shore | Stackable *(Proposed)* | +50% food production. -20% output in mountain provinces. | Yes, efficiency |
| **Irrigation** | River only | One per province | +50% food production | — |
| **Mine** | Provinces with minerals | Stackable *(Proposed)* | +3 minerals (+5 before Phase 17c; and +1 coal for Seirone), +50% mineral (and coal) production. +20% in mountain provinces. | Yes, efficiency |
| **Workshop** | Any | Stackable *(Proposed)* | Turns minerals into +0.25 consumer goods and +3 military equipment per day (+5 before Phase 17c) | Yes, up to +50% efficiency |
| **Artisan guild** | Any | One per province | +5 luxury goods per day | Yes, up to 100% efficiency |
| **University** | Any | One per province | +5 research per day; each further one gives 80% of the one before (built in Phase 11a: 150 gold, 75 goods, 365 days, 0.5 gold a month) | Yes, output |
| **Patrol office** | Any | One per province | +20 local stability (the notes' "+20%" read as points) | Yes, efficiency |
| **Fortress** | Any | One per province *(Proposed)* | +20% defense in the province. Slows sieges (see [Battle and War](11-battle-and-war.md#sieges)). | Yes, efficiency |
| **Shipyard** | Shore | One per province | Builds ships for cargo or war | Yes, production speed |
| **Military port** | Shore | One per province | Station and resupply warships. Holds **25** warships. | Yes, capacity up to **50** |

Built in Phase 9a: the barrack cuts infantry training (base, light and heavy infantry, auxiliaries) and the
stable cavalry training by 20% in their province; each costs 60 gold, 30 goods and 120 days, and 0.5 gold a
month.

> **Proposed:** A workshop uses 5 minerals per day at base efficiency. If minerals run short, its output
> drops proportionally.

**Shipyard and military port (built in Phase 10a):** shore only, one per province. The shipyard costs 100
gold, 50 goods and 180 days, with no upkeep, and builds ships one at a time; the military port costs 120 gold,
60 goods and 240 days, and 1 gold a month, and is home to 25 warships (50 waits for research). Every coastal
country starts with both in its trading port's province. See [Navy](12-navy.md#as-built-in-phase-10a).

**Fortress (built in Phase 9c):** taking its province is a 60-day siege, cut by artillery, instead of a
10-day occupation, and its controller's defenders get +20% power. Aidmir, Bolganiye, Leon, Wodanhall, Ordu
Khan and Seirone start with one in their capital.

## Upkeep

Government buildings cost gold upkeep: **tax office, barrack, stable, trading port, university, patrol office,
fortress**.

The tax office costs **0.5 gold per month**, taken a 30th each day (built in Phase 5b). Built in Phase 6a,
the patrol office costs 80 gold, 40 goods and 180 days, and 0.5 gold a month to keep. It can't be built in
a province in revolt. Production buildings
(farm, mine, workshop, artisan guild, fishing port, shipyard) and the royal palace have no upkeep; their cost
is the building slot they use. Upkeep may take the treasury below zero.

> **Proposed (tuning values):** the other government buildings 0.5 gold per month each, and fortresses 2
> gold per month.

## Research links

Building upgrades are unlocked through research (see [Research](13-research.md)). Built in Phase 11a: a
finished project raises a building's **efficiency**, every number it gives, for the province's owner; the
royal palace also gives 2 research a day.

- **Production:** farm, mine, workshop, artisan guild, fishing port, shipyard
- **Military:** barrack, stable, fortress, military port
- **Government:** royal palace, tax office, university, patrol office
- **Commerce:** merchant guild, trading port

## How the AI builds (Phase 13b)

At each think, outside its monthly actions, an AI country starts at most one project: a building or an
infrastructure level in its own land that it may start now.

- **Value:** a month's gold. That is 30 days of the province's output gain, valued at trade values: tax after
  corruption, food, minerals, coal, goods, luxuries, and the workshop's goods and equipment less its minerals.
  The building's upkeep comes off. Food counts 3 times while the food stock is below 30 days of what its people
  eat. A trade-minded profile adds each merchant at a new route's monthly gold. A fortress on a rival's border
  adds 2 gold.
- **Payback:** value ÷ (gold cost + goods cost at their trade value). The best payback above 0 wins. Ties go
  by province, then by building, with infrastructure last.
- **Gold:** it starts that project only while its gold covers 6 months of expenses plus the project's gold.
  Otherwise it saves for it. Expenses are last month's bills: buildings, advisors, the navy, admirals, the
  merchant fleet, armies, commanders and reparations paid.

The numbers are `economy` in `common/ai.json`.

## As built in Phase 17a

Built 2026-12-20, from [Update 1](20-update-1.md#jobs-and-staffing).

- **Jobs** are data on each building (`jobs` in `common/buildings.json`: low-wage, middle, elites), as in Update
  1's table. The wiki's buildings table lists them. A new **school** (1,000 middle jobs; 80 gold, 40 goods, 180
  days; 0.5 gold a month) doubles its province's hiring (`hiringPercent` 100).
- **Hiring** runs on the 1st, after the month closes and the new year's emigration: each building in an owned
  province outside revolt and occupation, in build order, takes up to ⌈jobs × share⌉ of each job kind from the
  serfs left (25% low-wage, 10% middle, 5% elites, `classes.hiringPercent` in `common/economy.json`), times 1 +
  its province's schools, each × its own staffing as the 1st begins. Low-wage jobs take the province's slaves
  first.
- **Staffing** (filled ÷ jobs; a building with no jobs counts as full) multiplies every numeric effect after
  research efficiency: tax, corruption cut, food, minerals, coal, luxuries, local stability, research, the
  workshop's recipe, tariff and route growth, training cuts and a fortress's defense. A fortress's extra siege
  days over the 10-day occupation scale too (half-staffed: 35 days); merchants are rounded up (a port that loses a few workers keeps its merchant and its routes); a military
  port holds 25 × staffing warships, rounded down (rounded up from Phase 17b); a trading port, a shipyard or a military port works at any
  staffing above none. Upkeep is paid in full. The AI still values a building it might build as fully staffed;
  17c changes that.
- A finished building starts with no staff; a building destroyed, or a province changing hands, returns its
  workers to serfs. Every building in the 149 scenario starts fully staffed, slaves first for low-wage jobs.
- The province panel shows each building's staff beside its name ("7,500 / 10,000 jobs").

## As built in Phase 17b

Built 2026-12-20, from [Update 1](20-update-1.md#new-buildings). Each effect scales with staffing; each is one
per province.

| Building | Cost | Effect | Jobs | Upkeep a month |
|---|---|---|---|---|
| Governor's office | 120 gold, 60 goods, 240 days | +10% tax, +5 local stability | 2,000 elites | 1 gold |
| Market | 100 gold, 50 goods, 180 days | Its province's goods and luxuries are served first (`marketSharePercent` 100); earns gold from what they consume | 2,000 middle | 0.5 gold |
| Infirmary | 100 gold, 50 goods, 240 days | Plague deaths halved (`plagueCutPercent` 50); +0.25% growth a year (`growthPercentPerYear`) | 1,000 elites | 0.5 gold |

- Upkeep follows the buildings of like cost: the military port's 1 gold, the tax office's 0.5.
- The **infirmary's** cut applies to population losses from an event that records as plague; other losses are
  untouched. Its growth is added after the heritage's multiplier, (growth + surplus bonus) × (1 + heritage) +
  infirmary, and only in a month the province grows. At the start a governor's office raises Seirone's capital's
  tax by 8% (its +10% adds to the province's other bonuses).
- A building that doesn't work where it stands (a palace outside the capital) lets its staff go on the 1st and
  hires nobody; the people let go can fill the province's other jobs that same 1st. A military port's capacity
  rounds up with staffing, as merchants do: a port a few workers short holds its whole fleet.
- The AI values the governor's office by its tax only (its stability is not valued, like the patrol office's;
  corrected in Phase 17c), and the market and infirmary at nothing, until 17c's valuation (see
  [AI](16-ai.md#as-built-in-phase-17c)).

## As built in Phase 18d

Built 2026-12-22 (the [Phase 18d spec](../superpowers/specs/2026-12-22-phase-18d-demolish-design.md)).

- **Demolishing** is a player command (`demolish`, naming the province, the building's place in its list and the
  building, so a stale order is refused). It is free and instant, even while paused: nothing is paid or refunded,
  and the slot frees at once. A construction under way is untouched.
- Refused, as building is, outside the player's own province or in one in revolt or occupied; also when that place
  no longer holds that building, or while one of the player's waiting events names the building (an earthquake's
  repair or ruin would otherwise act on a building that is gone). Demolishing a province's last shipyard cancels its
  ship orders with a full refund, and its last military port its refits, its warship orders (refunded) and
  its ship targets, as a change of owner does.
- **Its workers move** to the open jobs of their own kind (low-wage, middle, elite) in the province's other buildings
  that work where they stand, oldest first; slaves take open low-wage jobs before free workers and stay slaves.
  Those left become serfs, and left-over slaves stay slaves without work. Population and slaves never change.
- The province panel shows **Demolish** beside each building in the player's provinces. It opens a pop-up that
  holds the clock and says how many workers move and how many become serfs; Esc or "Keep it" backs out. Cancelling
  an integration shares the same pop-up.
- The AI never demolishes. Cancelling a construction is still not possible.

## As built in Phase 18h

Built 2026-12-23 (see [Resources](04-resources-economy.md#as-built-in-phase-18h)).

- **Mine:** 2 coal a day in a coal province (from 1).
- **Artisan guild:** stackable; 5 luxuries a day, and 5 more from 5 minerals a day (the `guild` effect), taken
  after the workshops. Research efficiency scales the extra luxuries, not the minerals.
