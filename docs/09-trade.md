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
