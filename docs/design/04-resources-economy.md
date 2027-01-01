# Resources and Economy

Every kingdom has to manage these resources. Faction-specific resources (coal, slaves, legitimacy and the
others) are summarized at the end and explained in full in [Faction Mechanics](15-faction-mechanics.md).

The economy is calculated every day (tick), recalculated from scratch from the game state, and shown to the
player as monthly totals: the top bar shows each resource's change over the last calendar month, updated on
the 1st. Yearly effects, such as how good the harvest is, are rolled on 1 January. (Built in Phase 5a.)

Populations are 5x the first draft's numbers (a plains province starts at 150,000), so every per-person
rate below is a fifth of the first draft's, and the economy keeps the same balance.

## Resource flow

```mermaid
flowchart LR
    Prov[Provinces] -->|tax| Gold
    Prov -->|farming, fishing| Food
    Prov -->|mines| Minerals
    Prov -->|0.05 per infrastructure level| CG[Consumer goods]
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
- Built in Phase 5b: building costs gold and goods when ordered, and tax offices cost 0.5 gold a month in
  upkeep. Both show as their own lines in the top bar's gold (and goods) tooltip.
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

Built in Phase 5a (tuning values):

- Every 50,000 civilians eat 1 food per day.
- Base farming per province is 2 food per day, plus 1 per infrastructure level, times (1 + the terrain
  modifier), times (1 + building bonuses), times the harvest, plus flat bonuses such as a fishing port's.
- Yearly harvest roll on 1 January, per country: bountiful +20% (20% chance), normal (65%), poor -20% (15%).
  Famine is a separate province event (see [Events](14-events-decisions.md#provincial-events)).
- All of a country's food goes into one national store, which holds at most 180 days of demand; food over
  that spoils. Every country starts with 90 days of demand.
- The store can't go below 0. Food that couldn't be eaten is recorded as the month's unmet share of demand,
  and it stops growth and kills people (see [Government](06-government.md#population)).

> **Proposed (tuning values):** Every 5,000 soldiers eat 0.15 food per day (1.5x, Phase 9). For each 10%
> short, -2 stability (Phase 6) and -5% attack, defense and mobility (Phase 9).

## Minerals

- The raw material for army equipment and for the consumer economy.
- Produced by **mines**. Provinces with the minerals feature get +1 minerals per day per infrastructure
  level; a mine adds 3 a day (5 before Phase 17c) and raises that by 50% (70% in mountains). Built in Phase 5a; see
  [Map and Provinces](03-map-and-provinces.md#provinces) for which provinces have minerals.
- For Seirone, mines also produce **coal** (see [Faction Mechanics](15-faction-mechanics.md#seirone)). Built in
  Phase 12c: coal is a stock in the top bar with its own Economy tab entry; see
  [Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-12c).

## Military equipment

- **Workshops** turn minerals into military equipment and consumer goods: each takes 5 minerals a day from
  the national stock and makes 0.25 goods and 3 equipment (goods cut from 5 on 2026-12-04, with the
  provinces' goods; equipment cut from 5 in Phase 17c). If minerals run short, every workshop works at the same reduced share. Built in
  Phase 5a. Built in Phase 9a, recruiting spends a unit's equipment at once and refilling a regiment its
  matching share (equipment lines Recruiting and Refilling).
- Needed to recruit **elite units**: heavy infantry, heavy cavalry, and special units such as siege units and
  Battle Engines. It is also needed to refit ships as warships.
- **Basic units** (slave infantry, conscripts, levies, militia) need no equipment, but they are untrained and
  very weak.

## Consumer goods

- Goods and services for civilians.
- Every province produces **0.05 consumer goods per day per infrastructure level** (a tuning value). Workshops
  raise this. Built in Phase 5a at 1 a day, and cut to 0.05 on 2026-12-04: at 1 a day goods came in 15 to
  20 times faster than gold, while buildings cost fewer goods than gold, so goods never limited building.
- Building anything in a province uses consumer goods. Producing more consumer goods there **speeds up
  construction** (built in Phase 5b; see [Buildings](05-buildings.md#construction)). Domestic trade can ship
  consumer goods to a province that is building (later).

## Luxury goods

- Limited domestic production. Seirone can make extra on its own. Most luxury goods come from foreign trade
  routes, and **a kind the buyer doesn't make counts for more** because it is scarce there.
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

Built in Phase 5a: every 50,000 people want 0.5 luxuries a day, and an artisan guild makes 5 a day.
Luxuries are not stockpiled: the share of demand met over the month, capped at 100%, is what the top bar
shows.

Built in Phase 6a: last month's share of demand met adds up to +10 to stability's target and up to +10% to
every province's tax (added to the buildings' tax bonus), scaled linearly below 100%.

Built in Phase 8b: luxuries sold leave the seller's supply. Since Phase 20b only **rare** luxuries (a kind the buyer
doesn't make) count 1.5x toward demand, not every foreign one, and variety counts each **rare kind** bought in the
month, not each country bought from: +1 to the stability target and +1% to the tax bonus each, times the share met,
outside the caps above (see [below](#luxuries-as-built-in-phase-20b)). Every stock's tooltip has a trade line, gold has
routes opened, trade and tariffs, and luxuries bought and sold (see
[Trade](09-trade.md#as-built-in-phase-8b)).

### Luxuries as built in Phase 20b

Built 2026-12-31 ([spec](../superpowers/specs/2026-12-31-phase-20b-luxuries-and-partners-design.md)). Luxuries come from
the land (the developer's call), so conquest takes them.

- **A province may have a luxury** (`luxury` in `map/provinces.json`): 49 provinces, 18 kinds. The first artisan guild
  there makes **15** a day of the kind instead of its plain 5, before research, stability, staffing and its faction's
  bonus. Any other guild, and the 5 more from minerals, make **plain** luxuries. With no working guild, none.
- **Kingdoms without much ore have two or three;** those rich in ore one or none. White Mountain, the Black Forest and
  the Steppe have none. Four are in unowned land, for a colony to find.
- **Rare:** a kind the buyer makes none of. It counts **1.5** times toward its people's want (`luxuries.rareWeight`) and
  costs **50%** more (`rarePricePercent`), both in `common/trade.json`. A seller's luxuries leave in the mix it makes, so
  the share of a shipment that is rare is the share of what the seller makes that is rare to the buyer.
- **Where it shows:** the province panel, the Luxuries map mode (F8) with its legend, the luxuries tooltip (own and plain
  made, rare and others bought, the kinds counted for variety) and the Trade panel's forecast.

## Uneven resources

The developer's direction (2026-12-30): countries are **unequal on purpose**. Large empires hold every resource but have
few friends; small kingdoms such as Mercia lack some, buy them by trade and sell their surplus for profit. The kingdom
a player picks is a second kind of difficulty, beside the setting, and its stars say how hard its start is (see
[Factions](02-factions.md#how-hard-each-start-is)). A kingdom without ore gets it only by trade or by
taking land that has some. At the start 14 of the 25 countries mine no minerals and 3 dig coal.

Built in Phase 20a: every good has, in each country, a **want** (the stock it buys up to), a **spare** (what it holds
above the stock it keeps) and a **price** that follows its scarcity. See
[Trade](09-trade.md#as-built-in-phase-20a).

## Manpower

- Your recruitable population. You can only recruit military units up to a certain percentage of the
  population, and that percentage depends on **stability**.

Built in Phase 6b (tuning values in `common/government.json`): the draftable share is 5% at stability 50,
+0.1% per point of national stability above 50 (-0.1% below), kept within 1-10%, of the population of the
country's provinces not in revolt (everyone is free until Phase 12). Manpower is set on the start date and on
each 1st, after revolts, and shows in the top bar with its tooltip.

Built in Phase 9a, that figure is the **maximum** of a **pool** that starts full. Recruiting takes 1,000 a
regiment, refilling takes the soldiers regained, and disbanding gives the soldiers back. On each 1st, after
the maximum is recomputed, the pool refills a 120th of the maximum (all of it in 10 years) and is cut to the
maximum if it falls below. The top bar shows "Manpower 18,400 / 21,450"; the tooltip lists the month's
refill, recruited, refilled, disbanded and cut. Soldiers eat 0.15 food a day per 5,000 as the food line
Armies (see [Units](10-units.md#as-built-in-phase-9a)).

Built in Phase 12b: slaves give no manpower; Slave Infantry costs 1,000 slaves instead, and the masters of
each slave pay 80% of a free person's tax (see [Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-12b));
since Phase 17a slaves pay their own class's tax instead (see [below](#as-built-in-phase-17a)).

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
| Kush | **Caste rigidity** (0-100) | Strict castes mean production, slaves and stability. Loose castes mean tax, at a cost in stability. |

All of these are explained in [Faction Mechanics](15-faction-mechanics.md).

## As built in Phase 17a

Built 2026-12-20, from [Update 1](20-update-1.md#social-classes). A province's people are split into **social
classes**, worked out from what it stores: its population, its slaves and each building's staff
(`ProvinceState.staff`, one entry per building: low-wage, middle, elite and slave workers). Nobles are 3% of the
free people (`classes.noblesPercent` in `common/economy.json`), the buildings' staff are the low-wage workers,
middle class and elites, and every other free person is a serf.

- **Tax** is each class's people × its rate a month for each 1,000 (`classes.taxPerMonth`): slaves 0.0095,
  serfs 0.01, low-wage 0.025, middle 0.1, elites 0.3, nobles 0.34. It replaces the flat 0.02 a person and the
  masters' 80% for slaves. Every modifier then applies as before. Aidmir's Slave Economy cuts its slaves' rate by
  25% (the heritage stat `tax.slaves`).
- At the 149 start every playable country's first-month tax is within ±10% of before (Aidmir measured without its
  heritage cut; with it, about 13% lower). The province view shows each class with its share of people and of
  tax; the Economy panel adds up each class across the country.
- **Slave labor** now raises only the province's base output (farming before buildings, infrastructure minerals
  and goods); slaves working in buildings are their staff.
- Growth adds serfs and nobles; losses (and emigrants) come from every class in proportion; freed slaves,
  colonists and arrivals are serfs; conquest enslaves serfs first, then low-wage workers.

Jobs, hiring and staffing are in [Buildings](05-buildings.md#as-built-in-phase-17a).

## As built in Phase 17b

Built 2026-12-20, from [Update 1](20-update-1.md#needs-and-contentment).

- **Needs** a day for each 1,000 people (`classes.needsPerDay` in `common/economy.json`): goods slaves 0.00007,
  serfs 0.00014, low-wage 0.00035, middle 0.0014, elites 0.0028, nobles 0.0035; luxuries middle 0.063, elites
  0.189, nobles 0.315. These are Update 1's rows × 0.7 (goods) and × 6.3 (luxuries), tuned so that at the 149
  start the world's goods needs are 49% of the goods made (target 40-60%, every playable country making more
  than its people need) and its luxury demand is within 0.4% of before. Food is unchanged.
- **Goods** needs are taken from the national goods stock each day after production and workshops, never below
  0, on the goods line People's needs. **Luxuries** stay a daily flow (made − sold + bought, rare ones × 1.5 since 20b) against the
  classes' demand. When either falls short every class gets the same share, except that a market's province is
  served first, in proportion to its market's staffing.
- **Moods** come from last month's record: in each province, unhappy = 1 − min(food met, goods met) for every
  class; happy = min(food, goods, luxuries met) for the classes that want luxuries; the rest are content. Food
  met is the country's. Before a month has closed, food and goods count as met and luxuries as none.
- **Tax:** a province's happy classes add `contentment.happyTaxPercent` (10%) × the happy share × the luxury
  classes' share of its class tax. This replaces the luxury tax (+10% × share met); the variety bonus stays
  (+1% a rare kind since 20b, × the share met).
- **Market gold**, paid on the 1st from the month just closed as the gold line Markets: 20% × (goods its
  province's first claim consumed × 2.7 + luxuries × 0.025) (`market` in `common/economy.json`). A market in
  each playable capital at the start earns 16-24% of that province's tax. A luxury's market value × 20% stays
  below the 0.1 gold a luxury costs abroad, so buying luxuries to feed a market never pays.

Stability's new causes are in [Government](06-government.md#as-built-in-phase-17b), the new buildings in
[Buildings](05-buildings.md#as-built-in-phase-17b).

## As built in Phase 17c

Built 2026-12-20, from [Update 1](20-update-1.md#minerals-and-equipment).

- **Minerals and equipment:** a mine's flat bonus is +3 minerals a day (from +5); a workshop still takes 5
  minerals a day and now makes 3 equipment (from 5) and 0.25 goods. Heavy infantry need 15 equipment and heavy
  cavalry 25 (see [Units](10-units.md#as-built-in-phase-17c)).
- **Population:** mountains hold twice their old people and hills 1.3 times, and Leon's heartland is river
  plains (see [Map and Provinces](03-map-and-provinces.md#terrain-and-farming)). The world starts with 49,293,600
  people (from 45,536,700). Tax, luxury demand and stability targets at the start moved with them: Leon's
  first-month tax rose most, by about a fifth. At the start the world's goods needs are 53% of the goods made,
  inside the 40-60% target.
- How the AI values buildings with all this is in [AI](16-ai.md#as-built-in-phase-17c).

## As built in Phase 18h

Built 2026-12-23 (see the [Phase 18h spec](../superpowers/specs/2026-12-23-phase-18h-economy-design.md)), from the
developer's play-test: coal needed too many mines, while minerals and equipment piled up unused.

- **Equipment upkeep.** Every regiment in an army uses its unit's recruit equipment again each month: auxiliaries
  5, heavy infantry 15, heavy cavalry 25, with a country's special units 20% more (`equipmentUpkeep` in
  `units.json`). A thirtieth is taken from the stock each day, after the workshops. Mercenaries, regiments in
  training and rebels pay none. The ledger books it as equipment's "Upkeep" line, beside what was wanted.
- **Shortage.** Last month's share met sets how hard equipped regiments fight: attack and defense × (1 − 50% ×
  the share unmet), so 80% at 60% met and half at none (`military.json` `equipmentShortage`). It multiplies with
  coal's half attack for Battle Engines; mercenaries are never weakened. The first month counts as met.
- **Starting stock.** Every country starts with 24 months of its armies' upkeep (`economy.json`
  `start.equipmentUpkeepMonths`), and so does a country woken by a great revolt, so no army starves from day one.
- **Artisan guilds** make 5 luxuries a day, and 5 more from 5 minerals a day. Guilds take what the workshops leave,
  all at the same share, and with none left still make their own 5. More than one may stand in a province. The
  minerals ledger gains an "Artisan guilds" line.
- **Coal:** a mine digs 2 coal a day (from 1).
- **Interface:** the equipment tooltip shows upkeep a month, the share met and, in a shortage, the strength
  equipped regiments fight at; the Military panel's Costs and each Recruit tooltip show equipment upkeep; a
  province's luxuries include its guilds' extra at the country's share.
- How the AI keeps its armies supplied is in [AI](16-ai.md#as-built-in-phase-18h).
