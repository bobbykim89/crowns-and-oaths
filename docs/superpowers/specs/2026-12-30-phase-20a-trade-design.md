# Phase 20a: trade in every resource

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

## Non-goals

- Prices that move with scarcity. Agreed as a possible later step on top of this one.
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

- **Chosen: routes driven by need.** Merchants, routes, relationships, wars and embargoes stay as they are, and every
  good gets the want and the spare that food and luxuries have today.
- **Not chosen now: the same with prices that follow scarcity.** The best fit for profit, but harder to balance. It
  can be added on top.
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

**Selling.** It may sell any good it can spare to a non-rival partner that wants it. The worth is as for food today:
the least of the route's capacity, the spare's value and the want's value, plus the tariff.

**Buying what it lacks,** beside today's food and equipment:

- **Minerals,** while what they'd make is worth at least what they cost, counting its own tariff on the purchase.
  - Equipment counts at its trade value while the country wants some itself or has a buyer: one of its routes sells
    equipment, or a non-rival partner it can trade with wants some. Goods count the same way. With no use and no
    buyer they count as nothing.
  - Luxuries count at their trade value up to what its people lack, or while it has a buyer for them. A guild breaks
    even on bought ore (0.5 gold of each) and the tariff puts it ahead, so guilds do buy.
- **Goods and coal,** from when its stock falls below a third of its want.

**Stopping.** A buying route fills the country's stock to its want and then moves nothing. The rule that closes a route
idle for a month frees its merchant. A route buying minerals also closes once they are no longer worth their cost. So
a kingdom that loses its last buyer for equipment stops buying ore.

**A budget.** In a month, its routes buying minerals, goods and coal spend at most 30% of last month's tax, plus all
its routes earned by selling last month (`ai.json`). It is checked each day, not only when a route opens, because a
route's cost grows with its relationship. Food and equipment bought in a crisis aren't limited by it.

**Where a merchant goes.** A free merchant goes where it brings most: a new route, or one more merchant on a route whose
partner still has want or spare that its merchants can't carry.

**Merchant buildings.** A country with a want it can't meet at home, or a spare a partner wants, and no free merchant,
values a merchant guild or trading port at the best route it could open. Today only trade-minded countries do, and
those that must buy equipment.

**Workshops and guilds.** The minerals a new one would find include what the country's routes brought last month. A
country with a free merchant and a partner with minerals to spare also counts one merchant's load at a full
relationship. Without that, a country with no ore would never build its first workshop.

**Research.** While its workshops and guilds want more minerals than it mines, a country also researches commerce, as
it researches military while a rival is stronger. It takes the cheapest project first, as today.

The food and equipment crises work as today and come first.

## The player

- **The Trade panel,** when a partner and a good are chosen, shows what that partner wants or can spare, and its value
  in gold. Opening a route a partner has no want or spare for stays allowed, as with food today.
- **Imports others offer.** An AI's selling route spends the player's gold. Food and luxuries keep arriving as today.
  For minerals, goods, equipment and coal, the panel gets an **Accept imports** switch for each good, **off** at first
  (my call). While it is off, no AI opens or runs a route selling the player that good. The switch is a player command
  and is saved.
- **Buying from the player:** an AI may buy only what the player can spare by the table above. A second switch per
  good isn't planned.

## Texts

New and changed strings go through localization. The wiki articles on trade routes, merchants, commerce research,
minerals and goods, and the AI are updated, along with docs 04, 09, 13 and 16.

## Proof

- **Unit tests** for each row of the want and spare table, the partner's and the owner's side of a route, the reserve,
  capacity, cargo ships, domestic routes, each AI rule, the import switch, and an older save.
- **The soak** gains two checks (my targets, for seeds 1 to 3):
  - By year 20, at least 16 routes cross a border, twice today's 8, and at least one carries minerals.
  - In year 20, routes bring at least a third of the minerals that countries with none of their own are short of.
- **Printed by the soak, before and after:** each country's trade gold beside its tax, treasuries in years 20 and 40,
  and what each good's routes moved.
- **The developer's save,** ten years on: what Seirone could sell, and whether the AI's equipment falls.
- If the targets can't be met by tuning the numbers here, the builder stops and brings the measurements to the
  developer.

## Left to the builder

- Names, file layout, and how the want and spare are cached.
- The numbers marked as mine, within what the soak shows, each change recorded.
- How the panel lays out the new line and the switches.
