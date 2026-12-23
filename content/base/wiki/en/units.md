---
title: Units
topic: army
order: 11
keywords: unit, units, regiment, roster, infantry, cavalry, auxiliary, attack, defense, mobility, morale, strong against, weak against, elite
---

A regiment is 1,000 soldiers of one unit. Each country recruits from its own **roster** of units, and every
unit belongs to a class:

| Class          | Attack | Defense | Mobility | Morale | Gold | Equipment | Upkeep a month | Training |
| -------------- | ------ | ------- | -------- | ------ | ---- | --------- | -------------- | -------- |
| Base           | 2      | 2       | 4        | 1      | 10   | 0         | 0.2            | 1 month  |
| Light infantry | 6      | 4       | 5        | 2      | 20   | 0         | 0.5            | 3 months |
| Auxiliary      | 2      | 2       | 4        | 1.5    | 25   | 5         | 0.6            | 3 months |
| Heavy infantry | 8      | 8       | 3        | 3      | 40   | 15        | 1              | 6 months |
| Light cavalry  | 5      | 3       | 8        | 2      | 35   | 0         | 0.8            | 4 months |
| Heavy cavalry  | 10     | 7       | 5        | 3      | 60   | 25        | 1.5            | 8 months |

Base units (militia, conscripts, levy farmers, levies and slave infantry) are raised only for a war: see
[Recruiting](wiki:recruiting).

Every month a regiment also uses its recruit equipment again as upkeep: auxiliaries 5, heavy infantry 15 and
heavy cavalry 25. Short of it, they fight weaker, down to half (see [Minerals and goods](wiki:minerals-and-goods)).

Many units differ from their class: a country's special units hit and hold 15% harder and cost 20% more.
Some answer only to a faction meter: Seirone's Knights of the White Mountain and Dagorian Nomads need
[Federation Dominance](wiki:federation-dominance) of 30, and Aidmir's Eccitian Legionaries Eccitia's
[legitimacy](wiki:legitimacy) of 50. At home (the Order of the White Mountain, Dagoria and Eccitia) they are
ordinary units with no such condition.

The Recruit buttons in a province show each unit's cost, and their tooltips its stats, training time and what
it is **strong** or **weak against**: in [battle](wiki:battles) a regiment gains 25% for the share of the enemy
it is strong against and loses 25% for the share it is weak against. Terrain changes how hard some units hit
and hold, and **elite** units lose 20% fewer soldiers in battle. Mercia's Pirate Mercenaries take no penalty
when they [land](wiki:landings) from the sea.

## Unit stats

These units hit and hold differently from their class:

| Unit                                            | Class          | Attack | Defense | Shape      |
| ----------------------------------------------- | -------------- | ------ | ------- | ---------- |
| Pikemen                                         | Light infantry | 5      | 5       | Defensive  |
| Forest Rangers                                  | Light infantry | 6      | 4       | —          |
| Heavy Pikemen                                   | Heavy infantry | 6      | 10      | Defensive  |
| Arquebusiers                                    | Heavy infantry | 10     | 6       | Aggressive |
| Legionary, Halberdiers                          | Heavy infantry | 8      | 8       | Balanced   |
| Scouts, Dagorian Nomads                         | Light cavalry  | 5      | 4       | —          |
| Pistolier                                       | Light cavalry  | 6      | 3       | Aggressive |
| Questing Knights                                | Heavy cavalry  | 8      | 9       | Defensive  |
| Knights of the Realm                            | Heavy cavalry  | 9      | 8       | Balanced   |
| Cataphracts                                     | Heavy cavalry  | 9      | 6       | Aggressive |
| Imperial Knights, Knights of the White Mountain | Heavy cavalry  | 10     | 7       | Aggressive |

Cataphracts cost 50 gold, not 60, and suffer only half of heavy cavalry's terrain penalties.

Some countries' [heritage](wiki:heritage) changes their units: the Order of the White Mountain's heavy cavalry
and Dagoria's and the Steppe's light cavalry fight 10% harder, and the Order's heavy cavalry costs 10% more
gold.

**Shapes.** A unit's tooltip names its shape: **aggressive** units hit harder than they hold, **defensive**
units hold better than they hit, and **balanced** units do both alike. The shape is a label to help you choose;
it changes no rule. A unit without one shows none.

## The minors' own units

Minor nations recruit levies, spearmen and horsemen, and some add their own:

| Country                     | Adds                          |
| --------------------------- | ----------------------------- |
| Order of the White Mountain | Knights of the White Mountain |
| Black Forest tribes         | Forest Rangers                |
| Eccitia                     | Eccitian Legionary            |
| Dagoria                     | Dagorian Nomads, Scouts       |
| Steppe                      | Cataphracts, Scouts           |
| Ipiron and Sarga            | Pikemen, Heavy Pikemen        |

**Forest Rangers** are the Black Forest's special light infantry: mobility 6, 12 months to train, and elite.
They hit and hold twice as hard in **forest** and half again as hard in **jungle**. Aidmir recruits
**Footmen** as its light infantry.

## Auxiliaries

Auxiliary units help the army they march with:

- **Archers** add attack, up to 25% for the army.
- **Engineers** add mobility (up to 25%) and cut the army's food (up to 50%).
- **Artillery** drains the enemy's [morale](wiki:morale) in battle, and will shorten sieges when sieges
  arrive.

## Morale

An army's morale is its regiments' morale, weighted by their soldiers, times 10. It recovers 10% of its
maximum a day in your own or allied land and 5% elsewhere. It decides battles: artillery, battlemages and
shock cavalry drain the enemy's faster, base units suffer that twice over and elites half. See
[Morale](wiki:morale).
