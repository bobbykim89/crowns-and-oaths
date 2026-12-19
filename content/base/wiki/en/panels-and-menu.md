---
title: Panels and the game menu
topic: controls
order: 5
keywords: panel, side panel, province, region, feature, shore, river, wasteland, escape, esc, menu, close, exit, quit, save, load, settings, tab, tabs, overview, news, news card, cards
---

## Side panels

The buttons on the left of the bottom bar open the side panels on the right of the screen. Only one is open at a time: opening another replaces it, and pressing its key or button again closes it.

| Panel      | Key                    |
| ---------- | ---------------------- |
| Economy    | {key:panel.economy}    |
| Government | {key:panel.government} |
| Diplomacy  | {key:panel.diplomacy}  |
| Trade      | {key:panel.trade}      |
| Military   | {key:panel.military}   |
| Navy       | {key:panel.navy}       |
| Research   | {key:panel.research}   |
| Decisions  | {key:panel.decisions}  |
| Faction    | {key:panel.faction}    |
| World log  | {key:panel.worldLog}   |
| Wiki       | {key:panel.wiki}       |

The Trade panel lists your merchants and [trade routes](wiki:trade-routes) and opens new ones. The Military
panel lists your [armies](wiki:armies), training, commanders and mercenaries. The Navy panel lists your
[merchant fleet](wiki:merchant-fleet), [fleets](wiki:fleets), ships being built and
[admirals](wiki:admirals). The Faction panel shows your [faction's meters](wiki:faction-meters), what moves them, what each
band does, and the decisions only your faction can take. The [World log](wiki:world-log) records the wars,
peaces and coalitions of every country. Panels whose part of the game
isn't built yet are empty frames for now.

## The province panel

Left-click a province or sea zone to open its panel on the left. Click its close button or press {key:menu.escape} to close it. The panel shows:

- **A land province:** its name and ID, its terrain, its features, its region and its owner. Another
  country's land also shows your relationship with its owner and a button that opens the Diplomacy panel on
  them.
- **A sea zone:** its name, ID and terrain.
- **Wasteland:** its name and ID only. Nobody can own it.

**Features** are things about a province beyond its terrain: a **river**, a **cold** or **tropical** climate, and **shore**. Shore is never set by hand: every land province that touches a sea zone has it.

A **region** is a named group of provinces, such as a stretch of coast or a valley. Every land province belongs to one.

Your own land province's panel has tabs:

- **Overview:** what's above, with its people, infrastructure, [stability](wiki:stability), revolt risk,
  production, colonization and whether it is a [core](wiki:cores).
- **Buildings:** its slots, its [buildings](wiki:buildings) and Build.
- **Army:** the units you can [recruit](wiki:recruiting) there, and the armies standing in it; click one to
  select it.
- **Navy**, in a coastal province only: the ships you can build and refit at its shipyard and military port
  (see [Ships](wiki:ships)), or what each needs while it has none.

The tab you chose stays chosen as you click your other provinces, and shows Overview where that tab doesn't
exist. Another country's province shows Overview only.

## The army and fleet panels

Left-click an army's counter to show the army on the left instead: where it is and where it marches, its
soldiers, morale, commander, regiments and costs, and for your own armies their orders. See
[Armies](wiki:armies). A fleet's counter does the same for the fleet (see [Fleets](wiki:fleets)), and a
battle's marker for the battle, on land or at sea.

## News cards

News from abroad that touches you without naming you (a neighbour's war, an ally's treaty) shows as a card at
the lower right instead of a pop-up, and the clock keeps running. A card closes by itself after **10
seconds**, waiting while the game is paused or the pointer is over the cards. Up to four show at once, newest
on top. Click a card to open the [World log](wiki:world-log), or its **×** to close it. Drag the stack to move
it out of the way. See [Events](wiki:events).

## The game menu and Esc

{key:menu.escape} closes one thing each time you press it, in this order:

1. the game menu,
2. picking sea zones for a fleet's [operation](wiki:operations),
3. the side panel,
4. the battle, fleet, army or province panel.

With nothing open, it opens the **game menu**: Resume, Save, Load, Settings, Exit to title and Exit Game. While the menu is open the map is dimmed and every other key is ignored. Save and Load are explained in [Saving and loading](wiki:saving-and-loading), and Settings in [Settings](wiki:settings); {key:menu.escape} on any of them goes back to the menu.

The keys for everything else are in [Hotkeys](wiki:hotkeys).
