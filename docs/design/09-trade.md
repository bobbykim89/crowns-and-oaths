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
  +10% a level), Harbor Expansion (tariffs and growth on sea routes) and Customs Houses (tariffs +10%); see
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
  days of demand, luxuries its unmet demand ÷ 1.5, the rest without limit) and by gold (the player pays
  from gold above 0, a partner from gold above 1 month of its tax). The panel names the first limit that
  bit.
- **Tariffs:** both sides earn 10% of the value moved x (1 + Merchant guild 20% + Chief of Commerce 4% per
  star + the ruler's Mercantilist 15%, nothing in a regency).
- **Trade relationship:** starts at 20; on the 1st an active route grows (1 + 0.5 per extra merchant) x (1 +
  Merchant guild 20% + customs union 50%, the Federation included), up to 100; an inactive one loses 1.
  War dropping it to 0 waits for Phase 9.
- **Foreign luxuries:** count 1.5x toward demand. Variety, each foreign country luxuries were bought from
  in the month, adds +1 stability target and +1% tax each, times the share met, outside the luxury caps.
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

## How the AI trades (Phase 13b)

At each think, outside its monthly actions, an AI country with a free merchant opens at most one route: the
one worth the most gold a month, above 0.

- **Domestic:** 30 days of the province's tax × the domestic bonus (5%); nothing while the province is
  occupied or in revolt, since it pays no tax.
- **Selling:** only food and luxuries, and only to a partner that wants them. A partner buys any other good it
  is sold, without limit, so an AI selling goods, minerals, equipment or coal would drain its partner's gold
  unasked (the player's above all, the first country in the list). The value is the new route's capacity (one
  merchant at the starting relationship) or the value of the spare or of the partner's unmet want, whichever
  is least, plus the tariff. The spare is food above 60 days of demand, or a month of today's unsold luxuries;
  the unmet want, food up to the partner's wanted days, or a month of its luxuries short of its wants.
- **Buying:** only food, only while its food stock is below 30 days of demand, from a partner with food to
  spare. Such a route is worth 3 × its capacity.
- **By sea:** the value is cut to the share of the routes' need that its cargo ships cover, counting the new
  route.
- **Partners:** never a rival. Ties go abroad first, then by country, then by good.
- **Idle routes:** with every merchant at work, it closes its first route abroad that moved nothing all last
  month instead, and opens a better one at a later think.

Short of food, its crisis opens the best route buying food first, before the rest of its think. With every
merchant at work, it first closes a route to free one: its route selling food, else the one that earned least
last month (ties to the first opened), never a route already buying food. It closes nothing when no partner
would sell it food.
