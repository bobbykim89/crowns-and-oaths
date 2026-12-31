# Phase 20a: trade in every resource, at prices that follow scarcity

Agreed with the developer on 2026-12-30. It is the first of three steps toward **uneven resources**: 20a, trade in
every resource; 20b, who has what, and who will deal with whom; 20c, difficulty stars that reflect it.

## Why

The developer wants countries to be unequal on purpose. Large empires hold every resource but have few friends.
Small kingdoms such as Mercia lack some resources, buy them through trade, and sell their surplus for profit. The
kingdom a player picks is then a second kind of difficulty, beside the difficulty setting.

The start is already uneven: of 25 countries, 14 mine no minerals and 3 dig coal. Trade doesn't answer it (seed 1,
every country played by the AI):

- In year 20, 8 routes cross a border: 5 of food, luxuries or equipment sold or bought for need, none of minerals,
  goods or coal. The other 15 are domestic.
- Nine countries' workshops and guilds are short of minerals by 5,303 a month in all. Their merchants could carry at
  most 1,773 of it, on fully grown routes.
- No country short of minerals had researched Trade Contracts by year 40.
- A partner buys any minerals, goods, equipment or coal it is sold, needed or not, until its gold falls to a month
  of its tax. The AI doesn't sell them for that reason, and the player can drain an AI's treasury with them.

## Goals

- **Every resource is traded by need.** A country buys what it lacks and sells what it can spare.
- **Nobody is sold what they don't need.**
- **Trade carries enough to matter** to a small kingdom's workshops and guilds.
- **Selling pays.** A kingdom with no ore can buy minerals and earn more from what it makes of them.
- **Prices follow scarcity** (the developer). A good is dear where it's scarce and cheap where it's plentiful, so
  where a country trades matters.
- **The deal is known before the route opens** (the developer). The player sees what each possible route would earn or
  cost, and the AI chooses by the same figures.

## Non-goals

- Changing what countries start with, their relationships, or who accepts trade: 20b. Mercia can trade with only 9 of
  24 countries today, and stays that way in this phase.
- The difficulty stars: 20c.
- Making workshops idle, slowing mines, or capping stocks. Stockpiles built over decades are far larger than trade can
  carry (the Steppe's 1.9M equipment in the developer's save) and will shrink only slowly.

## Anti-goals

- **Evening countries out.** A kingdom without ore must stay without ore unless it takes land that has some (the
  developer). Mines already need a province with minerals or coal, so no building rule changes.
- **Spending the player's gold unasked** on goods they didn't choose to import.
- **Trade making every country rich,** so gold stops mattering.
- **Relaxing an existing soak check to make this pass.** If one fails, stop and ask the developer.

## Constraints

- The rules in AGENTS.md: a headless `src/sim`, no `Math.random`, tuning values as JSON checked by Zod, visible text
  through localization keys, each test watched failing first.
- Older saves load, with any new field filled in.
- The yearly speed tests stay within their limits. Wants and spares are worked out at most once a country a day.

## Approaches

- **Chosen: routes driven by need, at each country's own prices.** Merchants, routes, relationships, wars and embargoes
  stay as they are. Every good gets the want and the spare that food and luxuries have today, and each country has its
  own price for each good. A route trades at its **partner's** price.
- **Not chosen: flat prices.** Simpler, but every partner would pay the same, so there'd be no best place to sell (the
  developer).
- **Not chosen: a price halfway between the two countries'.** It shares the gain, but the player would have to compare
  two prices to judge one route.
- **Not chosen: one world market** that settles surpluses each month. Simple, but who a country's friends are would
  hardly matter.

## Want and spare

Each country has a **want** and a **spare** for each good. One module in `src/sim` works them out, and the trade day,
the AI and the Trade panel all read it. Food and luxuries keep today's rules. The rest (my numbers, tuned in
`trade.json`):

| Good | Wants, up to | Can spare, above |
|---|---|---|
| Minerals | 90 days of what its workshops and guilds use at full work | 180 days of it |
| Goods | 90 days of its people's needs, plus 200 for building | 180 days of needs, plus 1,000 |
| Equipment | 12 months of its armies' upkeep, its waiting repairs and refills, plus 500 | 36 months of upkeep, plus 500 |
| Coal | 90 days of what its armies burn | 180 days of it |

- A country with no use for a good wants none and can spare all of it.
- The 500 equipment lets a country with no workshops save up to recruit its first equipped regiments, which it can't
  do today.
- The 12 and 36 months and the 500 above 36 months are the AI's own figures today (`equipmentUpkeepMonths`,
  `equipmentSurplusYears`, `equipmentFloor`). Each number lives in one place, and the AI reads it from there.
- The 500 on the **want** is new and only sets what others may sell to a country. The AI's equipment crisis keeps
  today's test, without it. Otherwise a country with no army would always be in crisis.

**On a route:**

- The **partner** buys only up to its want and sells only from its spare. This closes the loophole.
- A **player** who owns the route may buy past their want, and may sell their whole stock of minerals, goods,
  equipment or coal, as today.
- An **AI** that owns the route keeps to the table: it buys only up to its want and sells only from its spare, checked
  each day. So exports never drain its workshops or armies, or set off an equipment crisis. The routes it opens in a
  food or equipment crisis keep today's rules, and may fill past the want.
- A partner pays from gold above **3 months of its tax** (from 1), except for food, which stays at 1.
- A route limited by a want or a spare says so, with the messages the Trade panel already has for each good.

## Prices

The numbers here are my calls, tuned in `trade.json`. Today's values become each good's **base price**. A country's own
price is the base times a scarcity factor, set by its stock:

| Its stock | Price |
|---|---|
| Empty | 2 × base |
| 90 days of use (what it wants) | 1 × base |
| 180 days of use (what it can spare above) | 0.75 × base |
| 360 days of use or more, or no use for the good | 0.5 × base |

- Between two rows the price moves in a straight line. Goods and equipment use their own want and spare from the table
  above, and reach the lowest price at twice the spare. Food uses the days in this table.
- **Luxuries** aren't stocked, so theirs follows last month: 2 × base when none of its people's want was met, 1 × when
  all of it was, and 0.5 × when it made twice what they wanted.
- Prices are worked out on the first of each month and hold for the month, so a price the player sees is the price they
  get. They are saved. An older save works them out as it loads.
- **On a route,** the gold paid and the tariffs follow the partner's price. How many units a merchant carries doesn't:
  capacity and cargo ships count goods at base price. Otherwise a dear good would move fewer units for the same gold,
  and scarcity would earn nothing.
- **It balances itself.** As a route fills its partner's stock, the price falls toward the base, and then the partner
  stops buying.
- **Trading between others pays.** A kingdom can buy where a good is cheap and sell it where it's dear, limited by its
  merchants.
- Everything else that values goods (buildings' worth to the AI, events, pirates) stays at base price.

**The developer's example:** Seirone holds far more minerals than it uses, so it wants none and no AI can sell it any.
Its price for them is the lowest, which makes it the cheapest place to buy them.

## The forecast

One function in `src/sim` works out what a route would bring before it opens. The Trade panel and the AI both use it,
so they judge by the same figures. For a partner, good and direction it gives:

- the partner's price and its scarcity factor;
- the units and gold **in the first month,** at the starting relationship;
- the units and gold a month **once grown,** at a full relationship. Here a partner buys what it uses in a month beyond
  what it makes, plus a twelfth of the gap in its stock, because a gap is filled only once. What a seller can spare is
  counted the same way;
- the tariff, the cost of opening the route, and the months until it has paid that back.

Each figure is limited as the route itself would be: by capacity, cargo ships, want, spare, and the gold the buyer may
spend. They are estimates at this month's prices, and the panel says so.

## Capacity

Agreed with the developer:

- A merchant carries **30 gold a month** at a full relationship (from 15): 300 minerals or 150 equipment.
- Each of the three tiers of **Trade Contracts adds 30%** (from 10%), so 90% in all: 570 minerals.

With both, and all three tiers researched, merchants could have carried 99% of year 20's mineral shortage above, against
33% today. The doubled base alone gives 62%.

What depends on capacity (my calls):

- **Cargo ships:** a ship covers 10 gold a month (from 5), counted before Trade Contracts. A route then needs as many
  ships as today without the research, and never more with it.
- **Domestic routes** stay exactly as today: 15 gold a month a merchant, and 10% for each tier. Otherwise building
  speed would rise with them.

## The AI

All of this section is my calls, except that the AI buys and sells every good by need, and buys only what it can
afford or resell.

**Selling.** It may sell any good it can spare to a non-rival partner that wants it. A route's worth is its forecast
once grown, tariff included, so it sells where that good earns most.

**Buying what it lacks,** beside today's food and equipment:

- It buys from the partner whose forecast costs least for what it brings.
- **Minerals,** while what they'd make is worth at least their price there, counting its own tariff on the purchase.
  - Equipment counts at base price while the country wants some itself. Beyond that it counts at the best price among
    the non-rival partners it can trade with that want some. Goods count the same way. With no use and no buyer they
    count as nothing.
  - Luxuries count at base price up to what its people lack, and beyond that at the best buyer's price.
- **Goods and coal,** from when its stock falls below a third of its want.

**Stopping.** A buying route fills the country's stock to its want and then moves nothing. The rule that closes a route
idle for a month frees its merchant. A route buying minerals also closes once they are no longer worth their cost. So
a kingdom that loses its last buyer for equipment stops buying ore.

**A budget.** In a month, its routes buying minerals, goods and coal spend at most 30% of last month's tax, plus all
its routes earned by selling last month (`ai.json`). It is checked each day, not only when a route opens, because a
route's cost grows with its relationship. Food and equipment bought in a crisis aren't limited by it.

**Where a merchant goes.** A free merchant goes where it brings most: a new route, or one more merchant on a route
whose partner still has want or spare that its merchants can't carry. The AI doesn't open a route to sell that would
take over 60 months to pay back its opening. With no merchant free, it closes a domestic route for a route abroad worth
at least 1.5 times as much. Without that few would ever trade abroad, because domestic routes take every free merchant
within months.

**Merchant buildings.** A country with a want it can't meet at home, or a spare a partner wants, and no free merchant,
values a merchant guild or trading port at the forecast of the best route it could open. Today only trade-minded
countries do, and those that must buy equipment.

**Workshops and guilds.** The minerals a new one would find include what the country's routes brought last month. A
country with a merchant free or on a domestic route, and a partner with minerals to spare, also counts one merchant's
load at a full relationship, unless a workshop or guild is already being built. Without that, a country with no ore
would never build its first workshop.

**Research.** While its workshops and guilds want more minerals than it mines, a country also researches commerce, as
it researches military while a rival is stronger. It takes the cheapest project first, as today.

The food and equipment crises work as today and come first.

## The player

- **Best deals.** Above the form for a new route, a table lists the deals open to the player, best first, and can be
  narrowed to one good, and to buying or selling. For example:

  | Partner | Deal | Price | First month | Once grown |
  |---|---|---|---|---|
  | Leon | Sell equipment | 0.36 (scarce) | +11 gold | +54 gold |
  | Seirone | Buy minerals | 0.05 (plentiful) | −3 gold | −15 gold |

  - Choosing a row fills in the form. The form shows the whole forecast, with the opening cost and the months to pay it
    back.
  - Buying shows its cost, and what the same units are worth at the player's own price, so a bargain is plain.
  - A partner that wants none of the good, or can spare none, is left out of the table. Opening such a route from the
    form stays allowed, as with food today, and its forecast shows 0.
- **Routes already open** show the price they trade at.
- **Imports others offer.** An AI's selling route spends the player's gold, and a scarce good now costs more. So the
  panel gets an **Accept imports** switch for each good: **on** at first for food and luxuries, which arrive today, and
  **off** for minerals, goods, equipment and coal. While it is off, no AI opens or runs a route selling the player that
  good. The switch is a player command and is saved.
- **Buying from the player:** an AI may buy only what the player can spare by the table above. A second switch per
  good isn't planned.

## Texts

New and changed strings go through localization. There is a new wiki article on prices. The articles on trade routes,
merchants, commerce research, minerals and goods, and the AI are updated, along with docs 04, 09, 13 and 16.

## Proof

- **Unit tests** for each row of the want and spare table, the partner's and the owner's side of a route, the reserve,
  prices, the forecast against what a route then moves, capacity, cargo ships, domestic routes, each AI rule, the
  import switch, and an older save.
- **The soak** gains two checks (my targets, for seeds 1 to 3):
  - By year 20, at least 16 routes cross a border, twice today's 8, and at least one carries minerals.
  - In year 20, routes bring at least a third of the minerals that countries with none of their own are short of.
- **Printed by the soak, before and after:** each country's prices in years 1, 20 and 40, its trade gold beside its
  tax, treasuries in years 20 and 40, and what each good's routes moved.
- **The developer's save,** ten years on: what Seirone could sell, and whether the AI's equipment falls.
- If the targets can't be met by tuning the numbers here, the builder stops and brings the measurements to the
  developer.

## Left to the builder

- Names, file layout, and how the want and spare are cached.
- The numbers marked as mine, within what the soak shows, each change recorded.
- How the panel lays out the deals, the forecast and the switches.
