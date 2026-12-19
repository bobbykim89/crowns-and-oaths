---
title: Trade routes
topic: trade
order: 2
keywords: route, routes, cargo, cargo ships, trade route, path, land, sea, port, open, opening cost, capacity, trade relationship, growth, stop, resume, close, blocked, domestic, map mode, edit, change good
---

## Opening a route

In the Trade panel ({key:panel.trade}), choose a partner, a good and whether to buy or sell, then press
**Open**. Opening costs a month of your tax, never less than 10 gold, paid at once; a domestic route costs
half that. It needs a free [merchant](wiki:merchants). You can have one route for each partner, good and
direction.

## The path

A route abroad needs a way to its partner:

- **By sea:** a trading port in one of your provinces and one in theirs, on the same body of water. A route
  goes by sea whenever it can.
- **By land:** through provinces you own, your partner owns, nobody owns, or a country whose relationship
  with you is 30 or more.

With neither, **Open** is greyed with "No land or sea path". A route is **blocked** while it has no path,
while its partner's relationship with you is below 30, or while an embargo stands between you: it moves
nothing, as if stopped, until that changes. Its row says why.

A sea route needs cargo ships from your [merchant fleet](wiki:merchant-fleet): its row says how many. With
too few, every sea route moves less. It sails from your trading port through the sea zones between, by the
fewest zones, to theirs, and the trade routes map mode draws it that way. [Pirates](wiki:pirates) prey on
those zones where your [naval dominance](wiki:naval-dominance) is weak; a [convoy](wiki:operations) guards a
route.

## Capacity and the trade relationship

A route's capacity is 15 gold of goods a month for each merchant on it, times its **trade relationship** in
percent. A new route starts at 20, so with one merchant it carries 3 gold of goods a month. Trade Contracts
raise it (see [Commerce research](wiki:commerce-research)).

On the 1st of each month a running route's relationship grows by 1, and 0.5 more for each extra merchant, up
to 100. A Merchant guild makes it grow 20% faster, a customs union with the partner 50% faster, and
Harbor Expansion faster still on a route that goes by sea. A route
that is stopped or blocked loses 1 a month instead.

## Stopping and closing

**Stop** keeps a route and its merchants but moves nothing, and its relationship declines. **Resume** starts
it again. **Close** ends it and frees its merchants; opening it again costs gold again and starts from 20.

**Edit** on a route abroad changes its good, whether it buys or sells, or both, for **half** an opening's price.
The route keeps its merchants and its trade relationship, so editing beats closing and opening again. It is
refused when nothing changes, or when you already trade that good that way with the same partner. A sea route
still needs its cargo ships. Domestic routes have no good to change.

## Domestic routes

A domestic route runs inside your country, in one of your provinces: choose "Domestic" and the province as
the partner. It trades with no one. While it runs, the province's tax is 5% higher, and it builds as if it
made its route's capacity in extra consumer goods (see [Buildings](wiki:buildings)).

## On the map

The Trade routes map mode ({key:mapMode.tradeRoutes}) draws your routes from your capital to each partner's:
solid while they run, dashed while stopped or blocked. Provinces with a domestic route are gold.

## In war

A [war](wiki:war) closes every route between countries on opposite sides, and their merchants come back;
new ones are refused ("At war") until the peace. A peace's **guaranteed trade** term makes the beaten leader
accept your routes for 4 years whatever the relationship (see [Peace](wiki:peace)). Embargoes and paths
still apply.
