# Trade

Trade can be **domestic** or **international**. You need a **Merchant guild** or a **Trading port** to trade
(see [Buildings](05-buildings.md)).

## Types of trading

| Type | How | Purpose |
|---|---|---|
| **Domestic** | Within your country. One-way transport or bartering. | Move surplus to a province in deficit. For example, send food to remove a food-shortage stability penalty, or send consumer goods to speed up construction. Stimulates the local economy. |
| **International** | With another faction. Bartering, or selling for gold. | Earn tariff income and get goods you lack. Volume grows with trade relationship. |
| **Naval trading** | Through your Trading port to another faction's Trading port. | International trade by sea. Can be protected by convoys or raided (see [Navy](12-navy.md)). |

> **Proposed:** An overland international route needs a Merchant guild and a land connection that is not
> blocked (the Black Forest road requires good relations with the Black Forest Tribes). A naval route needs a
> Trading port at each end. Domestic routes need only a Merchant guild.

## What can be traded

- **Gold:** merchants can buy goods with gold instead of bartering.
- **Consumer goods**
- **Military equipment**
- **Food**
- **Luxury goods:** supplying citizens with luxuries gives a stability bonus (see
  [Resources](04-resources-economy.md#luxury-goods)).

> **Proposed:** **Minerals** can also be traded, because Seirone's coal and iron are central to its economy
> in the lore.

## Merchants and routes

- Establishing a trade route costs gold.
- Several merchants can use the same route, which makes the relationship grow faster.
- Commerce research raises the cap on how many merchants can use a guild or port, and raises trading capacity.
  Built in Phase 11b: Merchant Charters (Merchant guild merchants +1 a level), Trade Contracts (trade capacity
  +10% a level, +30% abroad since Phase 20a), Harbor Expansion (tariffs and growth on sea routes) and Customs Houses (tariffs +10%); see
  [Research](13-research.md#as-built-in-phase-11b).

> **Proposed (tuning values):** The Merchant guild provides 2 merchants and each Trading port provides 1.
> Opening a route costs 25 gold. A route's capacity is 10 goods per month per merchant, times the trade
> relationship percentage.

## Trade relationship

```mermaid
stateDiagram-v2
    [*] --> Established: route opened
    Established: Relationship 20
    Established --> Growing: active trading
    Growing --> Full: reaches 100
    Full: Full capacity, more income
    Growing --> Declining: route stopped
    Full --> Declining: route stopped
    Declining --> Growing: route resumed
    Established --> Dropped: war with partner
    Growing --> Dropped: war with partner
    Full --> Dropped: war with partner
    Dropped --> Established: re-established after war
```

- A new route starts at a trade relationship of **20**, meaning 20% of its trading capacity. It grows slowly
  to **100**, where merchants trade at full capacity and earn more income.
- More merchants on the same route make it grow faster. A **Customs Union** also speeds growth (see
  [Diplomacy](08-diplomacy.md)).
- **War** with the partner drops the route to **0**. After the war, the route must be re-established and
  starts from 20 again.
- **Stopping** a route makes its relationship decline slowly. This applies to domestic and international
  routes.

> **Proposed (tuning values):** +1 per month with one merchant, +0.5 per extra merchant, multiplied by
> Merchant guild, Trading port and Customs Union bonuses. Decline when stopped: -1 per month.

## Trade income

- **International** trade earns money through **tariffs**, and earns more than domestic trade.
- **Domestic** trade earns money by **stimulating the local economy**. It earns less, but it is necessary to
  move resources around the country.

> **Proposed:** Tariff income = goods traded x their value x 10%. The domestic stimulus is +5% tax in the
> receiving province while the route is active.

## Things that override trade

| Cause | Effect |
|---|---|
| War | Routes with the enemy drop to 0 |
| Embargo | Cuts all trade with the target (see [Diplomacy](08-diplomacy.md)) |
| Peace term "open trade route" | Loser must keep a route open with the winner for 4 years |
| Peace term "cut trading with a faction" | Loser must cut routes with that faction for 4 years |
| Muberk Siege Artillery | Needs an active trade route with any Kush kingdom for recruiting and refitting |
| Seirone food | Seirone needs food routes to cover its shortfall |
| Raids | Naval routes can be raided by pirates or enemy fleets (see [Navy](12-navy.md#naval-missions)) |

## As built in Phase 8b

Tuning values in `common/trade.json`; the buildings in `common/buildings.json`; starting ports and guilds in
`scenarios/149/scenario.json`.

- **Merchants:** a Merchant guild gives 2 (the capital, once; 100 gold, 50 goods, 180 days, 0.5 gold a month)
  and a Trading port 1 (the shore; 80 gold, 40 goods, 150 days, 0.5 gold a month). Every route needs at least
  one. Losing a building takes merchants off the newest routes first, and a route left with none closes.
- **Routes** are player commands: open a route abroad (a partner, a good, buy or sell) or at home (one of the
  player's provinces); stop, resume, close; add or remove a merchant. Opening costs max(1 month of tax, 10
  gold), a domestic route half that. One route per partner, good and direction.
- **Paths:** overland through land owned by either side, by no one, or by a country with a relationship of 30
  or more with the owner; otherwise by sea, a Trading port on each side on the same body of water. A route is
  blocked, and moves nothing, while an embargo stands either way, while the partner's relationship is below
  30, or while it has no path.
- **Goods:** food 0.05 gold, consumer goods 1, minerals 0.1, equipment 0.2, luxuries 0.1 a unit (minerals
  are tradable). Capacity: 15 gold a month per merchant x relationship%, moved daily. A day's units are
  capped by what the seller can spare (food above 60 days of its demand; the whole stock of goods, minerals
  and equipment; the luxuries made that day and not sold), by what a buying partner wants (food up to 90
  days of demand, luxuries its unmet demand, the rest without limit) and by gold (the player pays
  from gold above 0, a partner from gold above 1 month of its tax). The panel names the first limit that
  bit.
- **Tariffs:** both sides earn 10% of the value moved x (1 + Merchant guild 20% + Chief of Commerce 4% per
  star + the ruler's Mercantilist 15%, nothing in a regency).
- **Trade relationship:** starts at 20; on the 1st an active route grows (1 + 0.5 per extra merchant) x (1 +
  Merchant guild 20% + customs union 50%, the Federation included), up to 100; an inactive one loses 1.
  War dropping it to 0 waits for Phase 9.
- **Foreign luxuries:** counted 1.5x toward demand until Phase 20b, when only rare ones do. Variety, each foreign
  country luxuries were bought from in the month (each rare kind since 20b), adds +1 stability target and +1% tax each, times the share met, outside the luxury caps.
  Luxuries sold leave the seller's supply.
- **Domestic routes:** +5% tax in the province while active, and its capacity counts as consumer goods for
  that province's build speed only. No tariff.
- **Scenario:** 19 countries start with a Trading port, and Aidmir, Leon, Mercia, Muberk and the 12 Kush
  kingdoms with an artisan guild in the capital. Nobody starts with a Merchant guild or a route.
- Not yet: naval raids and convoys (Phase 10), the AI's own routes (Phase
  13), peace terms on trade (Phase 9), Muberk's siege artillery needing a Kush route (Phase 9 or later).

**Phase 9c:** war closes the routes between the sides and refuses new ones until the peace. A peace's
guaranteed trade term makes the beaten leader accept the player's routes for 4 years whatever the
relationship; embargoes and paths still apply.

**Phase 10a:** a route abroad goes **by sea first** when both sides have a Trading port on the same body of
water, overland otherwise; a domestic route stays overland. Each sea route needs cargo ships from the player's
merchant fleet (⌈capacity ÷ 5 gold a month⌉, at least 1, none while it moves nothing); below the total need,
every sea route moves cargo ÷ need, named as the limit "Not enough cargo ships". The Trade panel shows the
merchant fleet's cargo against the need and each sea route's need. See [Navy](12-navy.md#as-built-in-phase-10a).
**Phase 13b:** every country's sea routes need cargo ships from its own merchant fleet, the AI's as well as the
player's.

**Phase 10b:** a sea route sails from the owner's trading port through the fewest sea zones of their body of
water to the partner's, and the Trade routes map mode draws it port, zones, port. Pirates appear on those
zones where the player's naval dominance is below 50 and sink the cargo ships that carry it, each with a week
of its route's trade (the Pirates lines); a convoy guards a route. See [Navy](12-navy.md#as-built-in-phase-10b).

## As built in Phase 15c

- **Editing a route:** `editRoute { route, good, direction }` changes an international route's good, its
  direction or both, for **half** an opening's price (`trade.json` `open.editPercent: 50`, read as
  `open.editShare`), paid on the routes gold line. The route keeps its id, merchants, trade relationship and
  month; its run-time limit is worked out again the next day, so an edited sea route meets the same cargo limit
  as a new one (opening has no cargo refusal, so editing has none either). It is refused with no change of good
  or direction ("No change"), when the same partner, good and direction already has a route, when the gold is
  short, or on a domestic route, which has no good. The Trade panel's **Edit** opens the route's good and
  Buy/Sell choice with **Change: {cost} gold**, which closes the editor once it succeeds.

## As built in Phase 20a

Built 2026-12-30 ([spec](../superpowers/specs/2026-12-30-phase-20a-trade-design.md)). Trade in every good by need, at
prices that follow scarcity. It replaces 8b's limits, values and capacity above. Tuning values in `common/trade.json`.

**Want and spare** (`src/sim/market.ts`). A country buys up to its want and sells from its spare:

| Good | Wants, up to | Can spare, above |
|---|---|---|
| Food | 90 days of its people's demand | 60 days of it |
| Consumer goods | 90 days of its people's needs + 200 | 180 days of them + 1,000 |
| Minerals | 90 days of its workshops' and guilds' use at full work | 180 days of it |
| Equipment | 12 months of upkeep, its waiting repairs and refills, + 500 | 36 months of upkeep + 500 |
| Luxuries | the day's unmet want ÷ what a unit of the seller's counts for (1 to 1.5) | the day's luxuries not sold |
| Coal | 90 days of what its armies burn | 180 days of it |

- The **partner** always keeps to the table. The **player**, on their own route, buys without limit and sells their
  whole stock of anything but food and luxuries. An **AI** on its own route keeps to the table, except buying
  equipment in a crisis. Food past its want would only rot (the whole-branch review found Muberk paying 90 gold a month
  for it).
- A partner pays from gold above **3 months** of its tax, 1 month for food.

**Prices.** A country's price is the good's value × a factor set by its stock: 2 when empty, 1 at its want, 0.75 at the
stock it keeps, 0.5 at twice that or with no use for the good, in straight lines between. Food counts 90 and 180 days
here. Luxuries follow last month's share of the want met: 2 at none, 1 at all, 0.5 at twice. Set on the 1st, held for the
month and saved; an older save works them out as it loads. A route pays, and both sides earn tariffs on, its
**partner's** price. Capacity, cargo ships, pirates, events and a building's worth to the AI count goods at their value.

**Capacity.** A merchant abroad carries **30** gold of goods a month at a full relationship (300 minerals, 150
equipment); a domestic route's stays 15. Trade Contracts add 30% a level abroad, 10% at home. A cargo ship covers **10**
gold, counted before Trade Contracts.

**The forecast** (`src/sim/forecast.ts`), one for the player and the AI: the partner's price; units, gold and tariff in
the first month and once grown (relationship 100, a gap in a stock spread over 12 months), counting what each side makes
and uses meanwhile; the opening cost and the
months to pay it back, which count a stock sold or a gap filled only once. The day's own limits bound it.

**The Trade panel** gains **Best deals** (up to 12, for every good or one: sales by gold once grown, purchases by their
worth at our own price less their cost, counting only the food (our soldiers' and sailors' meals included) and luxuries we can use, and nothing for a good we have no use for, such as
coal for all but Seirone), the forecast under the
new route's form, each route's price, and **Accept imports**: a switch for each good others may sell the player, on at
first for food and luxuries. While it is off, no AI opens or runs such a route.

## How the AI trades (Phase 20a)

Each think, an AI country moves at most one merchant. `src/sim/ai-route-value.ts` gives a route its worth in gold a
month; `src/sim/ai-trade.ts` chooses. Tuning values under `economy` in `common/ai.json`.

- **Selling** any good it can spare, to a partner that wants it, is worth the forecast once grown, tariff included.
  Nothing when the opening takes over `routePaybackMonths` (60) to pay back, or the player doesn't accept the good.
- **Buying minerals** is worth what they'd make less their price: by the workshops' recipe while its mines give them
  less than they use, else by the guilds'. Each product counts at its value while the country wants some, else at the
  best price among the partners it can sell to that want some, else nothing. A guild's luxuries can't be stored, so
  they are split: only as many as its people would lack without that ore count at their value, the rest at the buyer's
  price. It closes routes buying minerals once a unit makes less than its price less the tariff.
- **Buying goods and coal** only below `importBelowPercent` (33%) of its want: their worth at home less their price.
- **Buying food and equipment** only when short of them: the good's shortage weight (3) × the capacity, less the cost.
- **Domestic:** 30 days of the province's tax × 5%; nothing while it is occupied or in revolt.
- **One more merchant** on a route abroad that carried all it could yesterday (not one buying food or equipment, which
  their crises look after): what the route brings with it less
  what it brings without.
- **By sea,** cut to the share of the need its cargo ships cover, counting the new route.
- **Budget:** its routes buying minerals, goods, coal and luxuries together pay a month at most what it has saved for
  trade, or trade's share of its income when that is more, checked daily. Fees for opening routes come from the same
  savings, and from building's too for a route that earns (see
  [AI](16-ai.md#as-built-in-phase-22-first-part)).

A **free merchant** takes the best of these above 0. Never with a rival; ties go abroad first, then by partner, then by
good. With **none free**, it closes its first route abroad that moved nothing all last month; else its least domestic
route gives way to one abroad worth at least `swapPercent` (150%) as much. While its equipment is short, it opens
no route that would leave less gold than the cheapest workshop costs, except to buy the ore its own workshops wait for.

**Short of food**, its crisis opens the best route buying food first, before the rest of its think. With every merchant
at work, it first closes a route to free one: its route selling food, else the one that earned least last month (ties
to the first opened), never a route already buying food. It closes nothing when no partner would sell it food.
Equipment has the same crisis (see [AI](16-ai.md#as-built-in-phase-18h)).

What trade adds to its building and research is in [AI](16-ai.md#as-built-in-phase-20a).

## As built in Phase 20b, first part

Built 2026-12-31 ([spec](../superpowers/specs/2026-12-31-phase-20b-luxuries-and-partners-design.md)). Who has what, and
who deals with whom. Middlemen are in the second part, below. Tuning values in `common/trade.json`.

- **What a route pays** (`dealPrice` in `src/sim/deals.ts`) is its partner's price, dearer for the share of luxuries that
  is rare to the buyer (+50%, see [Resources](04-resources-economy.md#luxuries-as-built-in-phase-20b)), then by large
  countries' terms.
- **Large countries** (`large`): one with **25** or more provinces pays **25%** more when it buys and gets 25% less when
  it sells, with every partner below a relationship of **60**, whichever of them owns the route. Both apply when both are
  large. Set with the prices on the 1st, held for the month and saved; an older save has none until the next 1st. At the
  start Aidmir, Muberk and Leon are large.
- **Paths,** in order: by sea with a trading port on each side; overland; then, new, **by sea to a trading port in a
  third country and overland from there.** The owner needs a relationship of 30 or more and no war with the port's
  country and each one the goods cross. It takes the port the fewest sea zones away. It is a sea route in every way:
  cargo ships, pirates, convoys and sea research. The country in the middle earns nothing. Every country may do it. Mercia
  reaches 15 partners at the start, from 9.
- **The Trade panel** names what a seller of luxuries makes and which kinds are rare to the buyer, a large country with the
  relationship that ends its terms, and the landing port, on the forecast and on the route's row. The Trade routes map mode
  draws such a route to its port, then to the partner's capital.
- How the AI uses it is in [AI](16-ai.md#as-built-in-phase-20b-first-part).

## As built in Phase 20b, second part: middlemen

Built 2026-12-31 (same spec). A **middleman route** (`MiddlemanRoute` in `src/sim/trade.ts`) carries one good from a
seller to a buyer, both foreign to its owner, for the difference in price.

- **Two merchants,** one for each end, carry what one does on any route, and count as one for growth. More come and go
  two at a time. Losing a merchant takes a pair off, or closes a route that has only one.
- **Each end is a partner like any other:** its own path, a relationship of 30 or more, no embargo and no war. The two
  needn't be on terms with each other. Blocked at either end, the route moves nothing and its relationship declines. War
  with either closes it.
- **Prices** (`middlemanPrices` in `src/sim/deals.ts`): the owner pays the seller its price and gets the buyer's, each
  with large countries' terms. Luxuries are rare by what the buyer makes, which makes both prices 50% dearer. On a day
  when the buyer pays no more than the seller asks, nothing moves.
- **It moves** the least of its capacity, what the seller can spare, what the buyer wants and can pay, and what the
  owner's cargo ships carry. The owner's stocks aren't touched: its ledger gets the difference as trade.
- **Tariffs:** the seller and the buyer earn theirs, and the owner one on each end.
- **Opening** costs the same as any route abroad. It can't be edited. Accept imports applies when the player is the buyer.
- **The Trade panel** lists them among the best deals, ranked by gold for each merchant, as `Muberk → Dagoria`,
  `Middleman: luxuries`, `0.10 → 0.14`. Unlike the AI, it weighs every seller and buyer, its rivals too. A country with
  fewer than two merchants in all sees them only under the Middleman filter. The new route's
  form has a third choice beside Buy and Sell. The Trade routes map mode draws a line to each end.
- Cargo ships are in [Navy](12-navy.md#as-built-in-phase-20b), and how the AI uses it in
  [AI](16-ai.md#as-built-in-phase-20b-second-part-middlemen).
