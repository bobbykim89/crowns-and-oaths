---
title: Food
topic: economy
order: 4
keywords: food, farming, harvest, grain, eat, hunger, store, granary, spoil, spoilage, shortage
---

Your people eat every day. What your provinces farm goes into one store for the whole country, and
everyone eats from it.

## Farming

A province farms 2 food a day, plus 1 for each level of infrastructure. Its land changes that:

| Land     | Farming |
| -------- | ------- |
| Plains   | normal  |
| Hills    | −15%    |
| Marsh    | −20%    |
| Forest   | −30%    |
| Mountain | −30%    |
| Jungle   | −40%    |
| Desert   | none    |
| River    | +50%    |
| Shore    | −30%    |
| Cold     | −30%    |
| Tropical | +40%    |

A province's terrain and features add together, but never below none or above double. Then farms,
irrigation and fishing ports add their share (see [Buildings](wiki:buildings)), then the year's harvest,
then a fishing port's flat 5 food a day.

## The harvest

On 1 January each country's harvest is rolled for the year:

| Harvest   | Farming | Chance |
| --------- | ------- | ------ |
| Bountiful | +20%    | 20%    |
| Normal    | —       | 65%    |
| Poor      | −20%    | 15%    |

## Eating and the store

Every 50,000 people eat 1 food a day, and your soldiers half again as much: 0.15 food a day for every 5,000
(see [Supply and attrition](wiki:supply-and-attrition)). The tooltip shows the soldiers' meals as the line
Armies. The store holds at most 180 days of what your people eat; anything above that spoils. Each country
starts with 90 days of food.

If the store runs dry, the people who couldn't eat go hungry: nobody grows that month and every province
loses people (see [Population](wiki:population)), and your armies slow down and suffer attrition. The top
bar's food tooltip says how short you were.

You can buy food on a [trade route](wiki:trade) from a country with more than 60 days of its own, and sell what you
have above that to one with less than 90.

## Shortage and stability

People who went hungry last month are **unhappy**, and unhappy people lower [stability](wiki:stability)'s
target by up to 20, for their share (see [Social classes](wiki:social-classes)): stability then walks down
toward it. A province whose own farms fall short of what its people eat also has lower local stability, even
when the store feeds them.
