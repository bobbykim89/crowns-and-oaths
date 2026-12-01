# Resources and Economy

Every kingdom has to manage these resources. Faction-specific resources (coal, slaves, legitimacy and the
others) are summarized at the end and explained in full in [Faction Mechanics](15-faction-mechanics.md).

> **Proposed:** The economy is calculated every day (tick) and shown to the player as monthly totals. Yearly
> effects, such as how good the harvest is, are rolled on 1 January.

## Resource flow

```mermaid
flowchart LR
    Prov[Provinces] -->|tax| Gold
    Prov -->|farming, fishing| Food
    Prov -->|mines| Minerals
    Prov -->|1 per infrastructure level| CG[Consumer goods]
    Minerals --> Workshop[Workshops]
    Workshop --> CG
    Workshop --> ME[Military equipment]
    Artisan[Artisan guilds] --> Lux[Luxury goods]
    Trade[Trade routes] --> Gold
    Trade --> Food
    Trade --> Lux
    Food --> Pop[Population]
    Food -->|1.5x per soldier| Army[Military]
    ME --> Elite[Elite and special units]
    CG --> Build[Construction speed]
    Lux --> Stab[Stability and tax bonus]
    Gold --> Upkeep[Army, buildings, salaries, projects]
    Pop --> Manpower
    Manpower --> Army
```

## Gold

- **Income:** tax (the main source), trade, war reparations from defeated enemies (10% of the loser's tax
  income for 4 years), and event income such as trade events and donations from prominent locals.
- **Expenses:** army upkeep, establishing trade routes, research and special projects, salaries for
  commanders and advisors, government building upkeep, and event costs such as natural disasters and
  festivals. Full lists are in [Government](06-government.md#income-and-expenses).
- **Negative treasury:** causes a **stability** penalty (Aidmir also loses **legitimacy**), a military
  penalty, and blocks special projects.

> **Proposed:** while the treasury is negative: -1 stability per month, -10% attack and defense for all
> units, and no gold-costing decisions, expeditions or festivals. "Special projects" means any
> optional action that costs gold: decisions, expeditions, festivals and search parties.

## Food

- Feeds the population and the military. **Soldiers eat 1.5x** as much food as civilians.
- Yearly harvests vary: bountiful, normal, or famine.
- Some factions can't feed themselves. **Seirone** must keep food trade routes open, paid for in gold.
- **Food shortage:** stability damage, plus a military penalty to attack, defense and mobility.
- Farming output depends on terrain (see [Map and Provinces](03-map-and-provinces.md#terrain-and-farming)).

> **Proposed (tuning values):**
> - Every 10,000 civilians eat 1 food per day. Every 1,000 soldiers eat 0.15 food per day (1.5x).
> - Base farming per province is 2 food per day, plus 1 per infrastructure level, times the terrain modifier.
> - Yearly harvest roll: bountiful +20% (20% chance), normal (65%), poor -20% (15%). Famine is a separate
>   province event (see [Events](14-events-decisions.md#provincial-events)).
> - Shortage is measured as unmet demand: for each 10% short, -2 stability and -5% attack, defense and
>   mobility. Food reserves can be stored up to 6 months of demand.

## Minerals

- The raw material for army equipment and for the consumer economy.
- Produced by **mines**. Provinces with minerals get +1 minerals per infrastructure level. Mountain
  provinces are more likely to have minerals.
- For Seirone, mines also produce **coal** (see [Faction Mechanics](15-faction-mechanics.md#seirone)).

## Military equipment

- **Workshops** turn minerals into military equipment and consumer goods.
- Needed to recruit **elite units**: heavy infantry, heavy cavalry, and special units such as siege units and
  Battle Engines. It is also needed to refit ships as warships.
- **Basic units** (slave infantry, conscripts, levies, militia) need no equipment, but they are untrained and
  very weak.

## Consumer goods

- Goods and services for civilians.
- Every province produces **1 consumer good per day per infrastructure level**. Workshops raise this.
- Building anything in a province uses consumer goods. Producing more consumer goods there **speeds up
  construction**. Domestic trade can ship consumer goods to a province that is building.

## Luxury goods

- Limited domestic production. Seirone can make extra on its own. Most luxury goods come from foreign trade
  routes, and **foreign luxuries count for more** because they are scarce.
- Meeting luxury demand gives a **stability bonus** and a **tax bonus**.
- Each faction produces its own luxuries:

| Faction | Luxury goods |
|---|---|
| Seirone | Jewelry, Clockworks, Furs |
| Leon | Coffee, Silver, Chocolate |
| Kush kingdoms | Spices, Dyes, Exotic animals |
| Muberk | Wine, Date palm, Glassware |
| Aidmir | Tea, Ceramics, Silk |
| Mercia | Wool, Whale meat, Fine woods |

> **Proposed (tuning values):** Each 10,000 population wants 0.5 luxury per day. Domestic luxuries count
> 1x toward demand, foreign luxuries 1.5x. Variety also counts: each **different** luxury type supplied adds
> +1% to the bonus. At 100% demand met: +10 stability and +10% tax income, scaled linearly below 100%.

## Manpower

- Your recruitable population. You can only recruit military units up to a certain percentage of the
  population, and that percentage depends on **stability**.

> **Proposed (tuning values):** Draftable share = 5% of free population at stability 50, +/-1% per
> 10 stability (range 1-10%). Manpower refills over 10 years after losses. Slaves don't count toward
> manpower; they feed slave infantry instead (Aidmir, Kush).

## Faction-specific resources

| Faction | Resource or meter | Short description |
|---|---|---|
| Seirone | **Coal** | Production and military mobility bonus. Big armies and Battle Engines burn it. |
| Seirone | **Federation Dominance** (0-100) | Hold over the Northern Federation council. |
| Aidmir | **Slaves** | Pool that sets how many slave infantry can be trained. Too few slaves means a production penalty. |
| Aidmir | **Legitimacy** | Per-region hold over conquered, enslaved lands. Too low means revolt. |
| Leon | **Bond with Colonies** (0-100) | How strongly the colonies stay tied to the crown. |
| Muberk | **Balance of Power** | Emperor versus Patriarch. |
| Mercia | **Merchant Council power** (1-100) | How much the merchants override the Duke. |
| Kush | **Caste rigidity** (0-100) | Strict castes mean production and slaves. Loose castes mean tax and stability. |

All of these are explained in [Faction Mechanics](15-faction-mechanics.md).
