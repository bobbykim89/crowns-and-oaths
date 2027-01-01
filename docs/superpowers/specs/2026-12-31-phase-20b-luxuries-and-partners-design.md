# Phase 20b: who has what, and who deals with whom

Agreed with the developer on 2026-12-31. The second of three steps toward **uneven resources**: 20a let every resource
be traded by need, 20b gives small kingdoms something to live by, and 20c adds difficulty stars that reflect it.

## Why

The developer wants countries unequal on purpose. Large empires hold every resource but have few friends. Small
kingdoms such as Mercia lack some, live by trade, and sell their surplus for profit. Ten games of 40 years on
`master`, every country played by the AI, show that this doesn't happen yet:

- **Small kingdoms have nothing to sell.** Trade costs those without much ore 18% of what they earn in tax, in both
  years 20 and 40. They mostly buy ore.
- **The AI's sea trade dies.** A country with a trading port starts with 4 cargo ships, pirates sink them, and the AI
  never builds another. Mercia has none left by year 3 and Aidmir by year 5. Mercia had no route abroad in any year
  measured.
- **Empires have as many partners as anyone.** Of 24 countries, Leon can trade with 22 at the start and Muberk with 20.
  Mercia can trade with 9.
- **Luxuries are scarce, and all alike.** At the start the world wants 419 a day and makes 116. Every guild makes the
  same luxuries, so no country has any of its own.

## Goals

- **Small kingdoms live by selling luxuries of their own** (the developer).
- **They act as middlemen** when that pays well enough (the developer).
- **The AI keeps the cargo ships its sea trade needs** (the developer).
- **Luxuries come from the land,** like ore, so taking a province takes its luxury (the developer).
- **Large countries trade on worse terms** with everyone who isn't a friend (the developer).
- **Goods can land at a friendly port and go on overland** (the developer).

## Non-goals

- Changing the starting relations, the ore and coal map, or which countries refuse trade. Coal stays useful to Seirone
  alone (the developer, 2026-12-30).
- A separate price and route for each kind of luxury.
- Fixing every price that sits at its limit. Goods, equipment and coal are cheap almost everywhere because most
  countries have plenty. Middlemen and new partners may help, and the soak prints it, but there is no target.
- The tariff rule. Both sides of a route keep earning one, so two countries that swap luxuries each earn on both
  routes. That is barter for variety, and it stays.
- AI countries going to war for luxuries. They don't for ore today either: they choose targets and peace terms by people,
  buildings and borders. Whoever takes a province still gets its luxury. Changing what the AI fights over would change
  who fights whom, so it needs a phase of its own.
- The difficulty stars: 20c.

## Anti-goals

- **Evening countries out.** A kingdom without ore still gets it only by trade or conquest.
- **Trade making every small kingdom rich.** Selling luxuries should pay for the ore and food it buys, with some profit.
- **A flood of luxuries** that leaves them at the lowest price everywhere.
- **Relaxing an existing soak check or speed limit to make this pass.** If one fails, stop and ask the developer.

## Constraints

- The rules in AGENTS.md: a headless `src/sim`, no `Math.random`, tuning values as JSON checked by Zod, visible text
  through localization keys, each test watched failing first.
- Older saves load, with any new field filled in.
- The yearly speed tests stay within their limits.

## Approaches

**Where luxuries come from:**

- **Chosen: from the land.** Some provinces have a luxury of their own, and a guild there makes much more of it.
  Conquest takes it, and small kingdoms are worth protecting and worth attacking. Someone has to choose the provinces.
- **Not chosen: from the country.** The simplest, but conquest would change nothing.
- **Not chosen: every kind as its own good.** The richest, but some 18 new goods would crowd the Trade panel and split a
  small kingdom's few merchants.

**How empires deal with others:**

- **Chosen: worse prices.** Empires still get everything, at a cost, and small kingdoms profit from them.
- **Not chosen: no trade below a relationship of 60.** At the start Muberk would keep 12 partners, Leon 6 and Aidmir
  none, and small kingdoms would lose their richest customers.
- **Not chosen: more hostile starting relations.** Relations drift, so it might not last.

**How a middleman works** (my call):

- **Chosen: one route with two ends.** Goods go from the seller to the buyer without entering the middleman's stock. It
  works for luxuries, which can't be stocked, and the two ends never get out of step.
- **Not chosen: a buying route and a selling route.** The goods would mix with the country's own stock, and one half
  could stop while the other kept spending.

## Luxury provinces

A province may have one **luxury**, a kind from the list below. It is part of the map, like its ore, and never changes.

- **An artisan guild there makes 15 luxuries a day of that kind,** three times the plain 5, before stability and
  staffing. Only the **first** guild in the province does. Any other guild there, and any guild elsewhere, makes 5
  **plain** luxuries as today.
- The 5 more that a guild makes from 5 minerals stay as they are, and count as plain.
- A province with a luxury and no working guild makes nothing of it.

The kinds are those already in the design docs. The map is **my proposal, for the developer to check**. Kingdoms without
much ore get two or three. Those rich in ore get one or none.

| Country | Luxuries |
|---|---|
| Mercia | wool (mercia), fine woods (wrenford), whale meat (eye_of_duchess) |
| Tavrakand | spices (tavrakand), dyes (ratnagar) |
| Himesh | dyes (himeshpur), exotic animals (vanagiri) |
| Shvetapur | dyes (kamalvan) |
| Ambaral | dyes (ambaral) |
| Kanthira | spices (kanthira) |
| Madhyavar | dyes (madhyavar), exotic animals (gandharvi) |
| Rajavanti | exotic animals (rajavanti), spices (swarnadi) |
| Devakshi | spices (devakshi), dyes (manikdhar) |
| Paschimar | spices (paschimar), exotic animals (gajavan) |
| Gorvana | dyes (gorvana), exotic animals (simhakund) |
| Dakshavan | spices (dakshavan), exotic animals (bhavaghat) |
| Taluvar | exotic animals (taluvar), spices (nandavar) |
| Aidmir | silk (aidmir), tea (jinvalis), ceramics (kerameia) |
| Leon | silver (torrealta), coffee (villa_ventura), chocolate (santa_rosalba) |
| Muberk | glassware (bolganiye), wine (altinsel), date palm (kumhisar) |
| Seirone | jewelry (koskenmaa), clockworks (rautala), furs (sniegowo) |
| Dagoria | furs (udrak), wool (burgal) |
| Ipiron | furs (ipiron), whale meat (lomsala) |
| Sarga | whale meat (norvala) |
| Eccitia | wool (brennoc), whale meat (durnovac) |
| Archipelago natives | exotic animals (kaivoro), dyes (teverai) |
| White Mountain, Black Forest, Steppe | none: they live by ore |
| Unowned land | chocolate (zelkoa), exotic animals (malatze), coffee (saruki), spices (wekkara) |

- Leon's coffee and chocolate are in its colonies, which Mercia wants by its lore. The four in unowned land give a
  colony something to find.
- Mercia, Aidmir, Muberk and eleven of the twelve Kush kingdoms start with a guild on one of theirs, in the capital. Leon's
  and Shvetapur's starting guilds stand where there is none.
- The minor factions' kinds are new to the lore. The rest follow the table in `04-resources-economy.md`.

## What a foreign luxury is worth

**A kind the buyer doesn't make at home is rare there.** It counts 1.5 times toward its people's want, and costs 50% more.
Every other foreign luxury, plain or of a kind the buyer makes, counts once at the normal price. Today all foreign
luxuries count 1.5 times at no extra cost.

- A country makes a kind while it has a working guild on a province with it.
- A seller's luxuries leave as the mix it makes. If a third of what it makes is rare to the buyer, a third of each
  shipment is.
- **Variety** counts the rare **kinds** a country bought in the month, not the countries it bought from. Each is still
  worth +1 to the stability target and +1% tax, times the share of the want met.

## Worse prices for large countries

- A country with **25 or more provinces** is large. At the start that is Aidmir (54), Muberk (39) and Leon (32).
- With a partner whose relationship is **below 60**, a large country pays 25% more when it buys and gets 25% less when it
  sells. The other side gets or pays the same changed price. It applies whichever of them owns the route.
- When both are large, both changes apply.
- It is checked with the prices, on the first of the month, and holds for the month. So a country that grows past 25
  provinces, the player included, trades on worse terms from the next month, and one that shrinks is free of it.
- These are my numbers, tuned in `trade.json`. In the prototype below, 25% cost the empires about a tenth of their tax.

## Overland from a friendly port

A path abroad is looked for in this order:

1. **By sea,** when both have a trading port on the same water, as today.
2. **Overland,** as today.
3. **By sea, then overland:** new. The owner ships goods to a trading port in a third country it may cross (a
   relationship of 30 or more and no war), on its own water, and they go on over land it may cross to the partner.

- The third is a sea route in every way: it needs cargo ships, pirates raid it, a convoy can guard it, and research for
  sea trade counts. It takes the landing port that is the fewest sea zones away.
- It lets Mercia reach four more Kush kingdoms, the Black Forest and the Steppe, 15 partners at the start instead of 9.
- The country in the middle earns nothing.
- The Trade routes map mode draws it to the landing port, then over land. The route's row names the port.

## Middlemen

A **middleman route** carries one good from a seller to a buyer, both foreign to its owner, for the difference in price.

```text
Spices and other luxuries:  Taluvar -> Seirone
  Buys at 0.07, sells at 0.27    2 merchants    first month +14 gold    once grown +70 gold
```

(An example: 300 units a month once grown, 60 of the 70 gold from the difference in price and 10 from tariffs.)

- **It needs two merchants, one for each end,** and more are added two at a time. Each pair carries what one merchant
  does on any route: 30 gold of goods a month at a full relationship. A pair counts as one merchant for growth, and
  losing either merchant closes the route or shrinks it by a pair.
- **The owner must be able to trade with both,** each by its own path. The seller and buyer needn't be on speaking terms,
  so a small kingdom can profit from two enemies' quarrel. If either end is blocked, the route moves nothing.
- **The owner pays the seller its price and gets the buyer's,** each with the changes above. For what is rare, what
  matters is what the buyer makes, and the kinds it gets are the seller's. The owner's stocks aren't touched.
- It moves no more than the seller can spare, the buyer wants and can pay, and the owner's cargo ships can carry. It
  moves nothing on a day when the buyer's price isn't above the seller's.
- **Cargo ships** are needed for each end that goes by sea. Pirates raid either end.
- **Tariffs:** the seller earns one on what it is paid, the buyer on what it pays, and the owner on both.
- Opening costs the same as any route abroad. A player's switch to refuse imports applies when the player is the buyer.
- Editing isn't offered: close the route and open another.

**The AI** opens one when the route brings, for each merchant, at least 1.25 times the best other route it could open.
A free merchant is put to work within a month, so two are almost never free at once. When it's short of them, it closes
one or two routes, its domestic ones or its poorest **selling** ones abroad, if the middleman route brings each merchant
at least 1.5 times what those did. That is today's rule for swapping a domestic route for one abroad. It never closes a
route that buys for this, so ore and food keep coming, and its food and equipment crises still come first. To stay fast,
it weighs only the 3 cheapest sellers against the 3 best buyers of each good. The payback rule for selling routes
applies. It closes one that has earned nothing for a month.

*(Changed before building the second PR, and approved by the developer with its plan. The first version let it close only
domestic routes. Measured on the first PR's game, 12 worlds: once trade is going, nearly every merchant works abroad. In
year 20 about 2.2 countries a world have a good enough middleman route and the gold to open it, but 0.3 have the
merchants free or at home. With selling routes included, 1.75 do, most often Mercia, Kanthira and White Mountain.)*

**The player** can do the same. Best deals lists middleman routes with the rest, ranked by gold for each merchant, and
the form for a new route gets a third choice beside Buy and Sell.

## The AI

- **Cargo ships.** When its routes need more cargo ships than it has and is building, an AI with a shipyard orders
  caravels as merchant ships: at most two a think, while it keeps a month of its expenses in gold. It never builds more
  than its routes need.
- **Judging a sea route.** An AI that can build ships weighs a route as if it had enough, less the monthly cost of the
  ships it would add. That cost is their price over 24 months, a stand-in for what pirates sink. Without this it would
  never open the first route, since a route with no ships is worth nothing. One that can't build ships judges as today.
  The forecast the player sees still uses the player's own ships.
- **Waiting for ships.** A caravel takes 90 days, and today the AI closes a route abroad that moved nothing for a month.
  A sea route is spared that while ships it needs are being built.
- **Buying luxuries.** Today an AI never does. It will, while its people lack some and they're worth more at its own
  price, times 1.5 for what is rare, than they cost. This matters because empires are too poor to pay for what others
  bring: they keep three months of tax before they buy from a visitor, but may spend on routes of their own. Luxuries get
  a budget of their own, 25% of a month's tax, so they don't take the ore's.
- **Building guilds.** A guild on a province with a luxury is worth its 15. Luxuries beyond what its people lack count
  up to what its merchants could carry and don't already, while a reachable partner wants some. Others count as nothing,
  as today, which stops a country from filling up with guilds.
- **Two fixes left over from 20a,** ready on local branches: an AI may add a merchant to a luxuries route, and the time a
  route takes to pay for itself counts a stock once instead of every month. Each lowered ore trade alone. Both go in
  last, and are kept only if every soak check still passes. If not, the builder brings the figures to the developer.

## What the player sees

- **Province panel:** the province's luxury, whether a guild is working it, and what one would make.
- **Trade panel:** the kinds a partner sells and which are rare to us; "large country" and its 25% in a route's price,
  with the relationship that would end it; a middleman route's two ends, prices and profit; the landing port.
- **Luxuries tooltip:** plain and rare luxuries made and bought, and the kinds counted for variety.
- **A Luxuries map mode,** coloring provinces by kind, with a legend.
- **Wiki:** the articles on luxuries, prices, trade routes, merchants, cargo ships and the AI, with a new one on
  middlemen. Docs 02, 03, 04, 09, 12 and 16 are updated.

## What a prototype showed

A throwaway version had the luxury provinces, the higher price of rare kinds, worse prices, the overland rule, cargo
ships and buying luxuries. It had no middlemen and still counted every foreign luxury 1.5 times. The figures are
averages over the same five games, in year 10:

| | `master` | Prototype |
|---|---|---|
| Mercia's partners | 7.8 | 14.6 |
| Mercia's trade and tariffs a month | +2 gold | +12 gold (on 27 of tax) |
| Small kingdoms' trade and tariffs a month | −3 gold | +1 gold |
| Cargo ships, small kingdoms | 0 | 4.3 |
| Luxuries the empires buy a day | not measured | 5.8 of the 50.6 they want |

Trade swings a lot from game to game, so five games show the direction, not the exact size. An early version that let
the AI build guilds without a limit flooded the world with luxuries by year 20.

## Proof

- **Unit tests** for each rule above, an older save, and the forecast against what a route then moves.
- **The base-pack test** pins the luxury provinces: each is a land province, and the count for each country.
- **The soak** gains these checks for year 20, over its ten seeds (my targets). By the developer's rule each must pass in
  8 of 10, except the third, an average over all ten:
  - Mercia owns a route abroad that moved something last month. (Changed with the developer while building: in some month
    of years 11 to 20.)
  - At least 5 sea routes abroad moved something last month. On `master` hardly any do.
  - Over years 11 to 20, small kingdoms' trade and tariffs together aren't a loss. Small means under 10 provinces at the
    start, and not living by ore (so not Shvetapur or White Mountain).
  - At least one middleman route is running.
  - The world makes no more than 1.5 times the luxuries it wants.
- **Every existing check and speed limit** passes unchanged.
- **Printed, before and after:** each country's partners, routes, cargo ships, luxuries made, bought and sold, trade gold
  beside tax, and prices at their limits.
- If tuning the numbers here can't meet a target, the builder stops and brings the measurements to the developer.

## Order of work

Two PRs, so each one's effect can be measured alone and play-tested (my call):

1. **Luxuries and partners:** everything except middlemen.
2. **Middlemen,** with its check, and then the two leftover fixes.

## Left to the builder

- Names, file layout, how the map file stores a luxury, and what is cached.
- The numbers marked as mine, within what the soak shows, each change recorded.
- How the panels and the map mode lay this out.
