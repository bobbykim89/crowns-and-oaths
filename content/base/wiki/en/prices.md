---
title: Prices
topic: trade
order: 4
keywords: price, prices, large country, rare, scarce, scarcity, plentiful, cheap, dear, expensive, value, best deals, deals, forecast, profit, want, spare, need, imports, accept imports
---

Every country has its own price for each good. It is low where the good is plentiful and high where it is
scarce, so it pays to buy where a good is plentiful and sell where it is scarce. A [route](wiki:trade-routes)
trades at its **partner's** price, whether you buy or sell. A [middleman route](wiki:middlemen) has two partners, and
earns the difference between their prices.

## What sets a price

A price is the good's [value](wiki:trade) times a factor from **0.5** to **2**, set by the country's stock:

| Its stock                                 | Price        |
| ----------------------------------------- | ------------ |
| Empty                                     | 2 × value    |
| All it wants                              | 1 × value    |
| All it keeps before it has any to spare   | 0.75 × value |
| Twice that, or it has no use for the good | 0.5 × value  |

Between two rows the price moves evenly. What a country wants, and what it keeps before it sells:

| Good           | Wants, up to                                                      | Can spare, above                   |
| -------------- | ----------------------------------------------------------------- | ---------------------------------- |
| Food           | 90 days of what its people eat                                    | 60 days of it                      |
| Consumer goods | 90 days of its people's needs, and 200                            | 180 days of them, and 1,000        |
| Minerals       | 90 days of what its workshops and guilds use                      | 180 days of it                     |
| Equipment      | 12 months of its armies' upkeep, its repairs and refills, and 500 | 36 months of upkeep, and 500       |
| Luxuries       | what its people went without today                                | what it made today and hasn't sold |
| Coal           | 90 days of what its armies burn                                   | 180 days of it                     |

Food's price counts 90 days as all it wants and 180 as what it keeps. Luxuries aren't stored, so their price
follows last month: 2 × when none of its people's want was met, 1 × when all of it was, and 0.5 × when it
made twice what they wanted.

Prices are set on the **1st** of each month and hold until the next. As a route fills its partner's stock, the
price falls, and in the end the partner stops buying.

The Trade panel ({key:panel.trade}) calls a price **scarce** from 1.25 times the good's value, **plentiful**
at 0.75 times or less, and **fair** between.

## What a route changes

Two things change what a route pays, on top of its partner's price:

- **Rare luxuries cost 50% more.** They are the kinds the buyer doesn't make at home (see
  [Luxuries](wiki:luxuries)).
- **Large countries get worse terms.** A country with **25 or more provinces** pays 25% more when it buys, and gets
  25% less when it sells, from every partner whose [relationship](wiki:relationships) with it is below **60**. When
  both are large, both changes apply. It holds for you too, once you have grown that large.

The Trade panel's forecast names a large country and the relationship that would end its terms. They are
set with the prices, so they change on the 1st.

## Best deals

The Trade panel lists the best deals open to you: up to 12, best first, for every good or the one you pick. A sale
ranks by its gold once grown, a purchase by what its goods are worth to you at your own price, less their cost; one
that costs more than it is worth is left out. Food and luxuries don't keep, so only what you can use of them counts, and
a good you have no use for counts for nothing: coal if your armies burn none, or minerals before you have a workshop
or guild to work them. A [middleman route](wiki:middlemen) ranks by half its gold once grown, since it takes two merchants. With
fewer than two in all, you see them only when you press Middleman.
Each deal shows the price you would trade at and your gold in the first month and once the route has grown, its
[tariff](wiki:trade) included. Choose one to fill in the new route's form, which shows its whole forecast: the
units it would move, what a purchase is worth at your own price, the cost of opening it and the months until a
sale has paid that back.

A forecast is an estimate at this month's prices. **Once grown** is a month at a full
[trade relationship](wiki:trade-routes), with the gap in a stock spread over a year, since it fills only once.

## What others may sell you

Other countries open routes to you too, and those they sell on are paid from **your** gold, above three months
of your tax (one month for food). **Accept imports** in the Trade panel says which goods they may sell you: food
and luxuries at first. Switch the others on to let them come.
