---
title: Ships
topic: navy
order: 2
keywords: ship, ships, decommission, scrap, caravel, carrack, galley, build, shipyard, military port, queue, cancel, refit, warship, cargo ship, crew, home port, replacements, target
---

Every country builds the same three ships:

| Ship    | Attack | Defense | Hull | Speed | Morale | Cost                        | Crew | Refit equipment | Upkeep as a warship        | As cargo          |
| ------- | ------ | ------- | ---- | ----- | ------ | --------------------------- | ---- | --------------- | -------------------------- | ----------------- |
| Caravel | 3      | 3       | 20   | 8     | 2      | 20 gold, 10 goods, 90 days  | 100  | 5               | 0.5 gold, 0.2 food a month | 0.1 gold, 1 cargo |
| Carrack | 8      | 6       | 50   | 5     | 3      | 60 gold, 30 goods, 180 days | 250  | 15              | 1.5 gold, 0.5 food a month | 0.3 gold, 2 cargo |
| Galley  | 5      | 3       | 25   | 7     | 2      | 15 gold, 8 goods, 60 days   | 200  | 5               | 0.4 gold, 0.3 food a month | —                 |

- A **galley** gets +50% attack in coastal zones but can't enter deep ones.
- A **carrack** gets +10% attack and defense in deep zones. Against galleys it is clumsy: a side's carracks
  take up to 50% more damage from an enemy with galleys, unless the side has at least one caravel for each
  carrack (see [Naval battles](wiki:naval-battles)).

## The shipyard and the military port

Both are [buildings](wiki:buildings) for shore provinces. A **shipyard** builds ships. A **military port** is
home to warships, up to **25**, and refits cargo ships as warships. Your province's panel shows a Shipyard
and a Military port section for each.

## Building

In the Shipyard section, press a ship to order it. Its gold and goods are paid at once. A shipyard builds
**one ship at a time**; the rest wait in its queue. **Cancel** gives back everything for a ship still waiting,
and the share of the days left for the one being built.

A finished caravel or carrack joins your [merchant fleet](wiki:merchant-fleet) as a cargo ship. A galley is a
warship only: it can be ordered only where the province also has a military port, pays its crew
([manpower](wiki:manpower)) and equipment with the order, and joins a [fleet](wiki:fleets) in that port.

## Refitting

In the Military port section, **Refit** takes one cargo caravel or carrack from your merchant fleet and makes
it a warship. It pays the ship's crew and equipment, shown on its button, and takes **30 days**; the warship
then joins a fleet in that port. A warship can go back to cargo with **Decommission** in the fleet panel, and a
galley can be scrapped (see [Fleets](wiki:fleets)).

## Home ports and replacements

Each warship calls a military port **home**: the one it was built or refitted in. The Military port section
shows how many call it home, out of 25, or more with Naval Docks (see
[Military research](wiki:military-research)). **Set home port** in the fleet panel moves the fleet's ships to the
port it is docked in, if it is yours.

The section also sets a **target** for each ship type with − and +. When fewer warships of a type call the
port home than its target (some were sunk), the port orders a replacement at its province's shipyard and
pays as you would. If it can't, it says why: no shipyard there, the port is full, or not enough gold, goods,
manpower or equipment.
