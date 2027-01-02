---
title: Armies
topic: army
order: 1
keywords: army, armies, counter, move, march, right-click, shift, path, split, merge, stop, disband, regiment, military panel, retreat, retreating, split selected, split in half
---

An army is one or more [regiments](wiki:units) of one country standing in one province, with at most one
[commander](wiki:commanders). Every country starts with standing armies, and every army shows on the map as a
counter: its country's stripe, its soldiers, and its morale as a bar underneath. Hovering a counter shows the
army's units, soldiers, morale, commander and what it's doing. Click the commander line in your army's panel
to choose who leads it (see [Commanders](wiki:commanders)). Several armies in one province stand side by
side. Armies are named Army 1, Army 2 and so on, by the lowest free number.

## Strength

The army's panel shows its **Attack** and **Defense**: what it brings to a [battle](wiki:battles) before the
ground, the enemy and the die. Under each total are its lines, as a battle counts them: its regiments' stat ×
their soldiers, then its heritage, archers, ruler's traits, research, faction and food shortage, and its own
commander last. Each regiment row shows the unit's own stats: attack, defense, mobility and morale.

## Selecting and moving

Left-click a counter to show its army in the panel on the left; other countries' armies can be read too, but
take no orders. With one of your armies selected, **right-click** a province to march there. A right-drag
still moves the map. Where no land path reaches a shore across the sea, the right-click sends the army by sea
instead, and **Shift** with the right-click always does: see [Landings](wiki:landings).

An army marches the fastest path over land: your own provinces, your allies' and unowned land, and at
[war](wiki:war) your enemies' land too, where it [besieges](wiki:sieges) what it stands in. Sea and
wasteland block it, so an island is reached only by a [landing](wiki:landings). A move that can't be made says why
above the bottom bar. When a [peace](wiki:peace) leaves an army on land it may no longer enter, it goes home
at once. One left in an ally's country across the sea can [sail home](wiki:landings) from a shore there, and one
with no way home at all goes straight there. When your last war ends, your base regiments go home and an army left with none is gone:
see [Recruiting](wiki:recruiting). While it marches, its path shows on the map with the days it will take.

## How fast

Entering a province takes **50 ÷ the army's mobility** days, times the province's terrain cost:

| Terrain                 | Cost |
| ----------------------- | ---- |
| Plains                  | 1    |
| Desert                  | 1.25 |
| Hills, forest and marsh | 1.5  |
| Jungle and mountains    | 2    |

An army moves at its **slowest regiment's** mobility. Each infrastructure level above 1 in the province
entered adds 5%, auxiliary engineers add theirs (up to 25%), and a [food shortage](wiki:supply-and-attrition)
takes 5% for each 10% short. A light infantry army crosses plains in 10 days. Leon's
[Explorers](wiki:heritage) heritage cuts every terrain cost but plains' by 10%, never below plains.

## Orders

- **Stop** ends the march once the army finishes the step it is on.
- **Merge** joins your other idle armies in the province into this one. Its commander stays; the others'
  become unassigned.
- **Split** opens a list of the army's regiments. Tick the ones to take and press **Split selected**: they
  march off as a new army, at least one and never all. **Split in half** divides it in two instead, half the
  regiments each, alternating by unit. The commander stays with the old army.
- **Disband** sends it home: its soldiers go back to the [manpower](wiki:manpower) pool.

An army left standing where it may no longer be, because an alliance ended, goes at once to your nearest
province.

## In battle and retreating

An army that meets a hostile army fights a [battle](wiki:battles), and takes no orders until it ends: its
panel says which day, and its place links to the battle. A beaten army that survives **retreats** to the
nearest friendly province and takes no orders until it gets there. An army below 25% of its
[morale](wiki:morale) can't be sent toward a hostile army.

## The Military panel

The Military panel ({key:panel.military}) lists your armies with what each is doing (click one to select it),
the regiments [in training](wiki:recruiting), your commanders, [mercenaries](wiki:mercenaries), and what your
armies cost.
