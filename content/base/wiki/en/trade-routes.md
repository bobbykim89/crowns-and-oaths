---
title: Trade routes
topic: trade
order: 2
keywords: route, routes, landing port, overland, cargo, cargo ships, trade route, path, land, sea, port, open, opening cost, capacity, trade relationship, growth, stop, resume, close, blocked, domestic, map mode, edit, change good, forecast, best deals, accept imports
---

## Opening a route

In the Trade panel ({key:panel.trade}), choose a partner, a good and whether to buy or sell, then press
**Open**, or pick one of the [best deals](wiki:prices) to fill the form in. Before you open it, the form shows a
forecast: what the route would move, earn or cost in its first month and once grown. Opening costs a month of your tax, never less than 10 gold, paid at once; a domestic route costs
half that. It needs a free [merchant](wiki:merchants). You can have one route for each partner, good and
direction. The form's third choice, **Middleman**, opens a route between two other countries (see
[Middlemen](wiki:middlemen)).

Other countries open routes to you too. **Accept imports** in the panel says which goods they may sell you (see
[Prices](wiki:prices)).

## The path

A route abroad needs a way to its partner, looked for in this order:

- **By sea:** a trading port in one of your provinces and one in theirs, on the same body of water. A route
  goes by sea whenever it can.
- **By land:** through provinces you own, your partner owns, nobody owns, or a country whose relationship
  with you is 30 or more.
- **By sea, then overland:** to a trading port in another country, then by land to your partner. That country and
  every one the goods cross must have a relationship with you of 30 or more and not be at war with you. The route
  lands at the port the fewest sea zones away, and its row names it: "Lands at Paschimar, then overland". The country
  in the middle earns nothing. It is a sea route in every other way.

With none of these, **Open** is greyed with "No land or sea path". A route is **blocked** while it has no path,
while its partner's relationship with you is below 30, or while an embargo stands between you: it moves
nothing, as if stopped, until that changes. Its row says why.

A sea route needs cargo ships from your [merchant fleet](wiki:merchant-fleet): its row says how many. With
too few, every sea route moves less. It sails from your trading port through the sea zones between, by the
fewest zones, to theirs or to its landing port, and the trade routes map mode draws it that way. [Pirates](wiki:pirates) prey on
those zones where your [naval dominance](wiki:naval-dominance) is weak; a [convoy](wiki:operations) guards a
route.

## Capacity and the trade relationship

A route's capacity is 30 gold of goods a month for each merchant on it, times its **trade relationship** in
percent. A new route starts at 20, so with one merchant it carries 6 gold of goods a month. Trade Contracts
raise it (see [Commerce research](wiki:commerce-research)).

Capacity counts goods at their [value](wiki:trade), whatever they cost: a merchant at a full relationship carries 300
minerals or 150 equipment a month, cheap or dear.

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
still needs its cargo ships. Domestic routes have no good to change, and a middleman route is closed and opened anew.

## Domestic routes

A domestic route runs inside your country, in one of your provinces: choose "Domestic" and the province as
the partner. It trades with no one. While it runs, the province's tax is 5% higher, and it builds as if it
made its route's capacity in extra consumer goods (see [Buildings](wiki:buildings)). A merchant on a domestic route
carries 15 gold a month at a full relationship, half what one carries abroad.

## On the map

The Trade routes map mode ({key:mapMode.tradeRoutes}) draws your routes from your capital to each partner's, a
middleman route to both its ends: solid while they run, dashed while stopped or blocked. Provinces with a domestic route are gold.

## In war

A [war](wiki:war) closes every route between countries on opposite sides, and their merchants come back;
new ones are refused ("At war") until the peace. A peace's **guaranteed trade** term makes the beaten leader
accept your routes for 4 years whatever the relationship (see [Peace](wiki:peace)). Embargoes and paths
still apply.
