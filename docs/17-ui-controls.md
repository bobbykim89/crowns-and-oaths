# UI and Controls

From the notes:

- 2D sprite graphics with shadows for a slight 3D feel.
- **Space** pauses and unpauses.
- Game speed goes up to **x5**.
- Menus should have **hotkey** shortcuts.

Everything else on this page is **(Proposed)**.

## Screens

```mermaid
flowchart LR
    Title[Title screen] --> New[New game]
    Title --> Load[Load game]
    Title --> Settings[Settings]
    New --> Select[Faction select map]
    Select --> Diff[Difficulty: Novice to Master]
    Diff --> Main[Main map view]
    Load --> Main
    Main --> Panels[Side panels: Economy, Government, Diplomacy, Trade, Military, Navy, Research, Decisions]
    Main --> Prov[Province panel]
    Main --> EventPop[Event pop-ups]
    Main --> Battle[Battle view]
    Main --> End[Year 500 / game over screen]
```

## Faction select

With 17 playable starts, the faction select screen is **a clickable map**, not a list. Clicking a country
shows its summary on the side.

```
+---------------------------------------------------------------+------------------------+
|                                                               |  KINGDOM OF SEIRONE    |
|          [ Seirone ]   [ Fed. members, greyed ]               |  Ruler: Queen ...      |
|                                                               |  Trait: Wise and       |
|     [ Aidmir ]          [ Black Forest ]      [ Kush 1..12 ]  |         Benevolent     |
|                                                               |  Difficulty to play:   |
|  [ Eccitia, greyed ]       [ Muberk ]                         |  ** (moderate)         |
|                                                               |  Mechanic: Federation  |
|        [ Leon ]                                              |  Dominance, Coal       |
|                 ~~~ sea ~~~   [ Mercia ]      [ New World ]   |  Goal: reclaim         |
|                                                               |  Aravell               |
+---------------------------------------------------------------+  [ PLAY ]              |
| Map modes:  Political | Terrain                               +------------------------+
+----------------------------------------------------------------------------------------+
```

Non-playable countries are greyed out and can't be clicked to play.

## Main map view

```
+----------------------------------------------------------------------------------------+
| Gold 1,240 (+32) | Food 410 (-3) | Minerals | Equip | Goods | Lux | Manpower | Stab 58  |
| [Faction meter: Federation Dominance 62]                 1 Mar 151  [||] [>] [>>] x3  |
+----------------------------------------------------------------------------------------+
|                                                                                        |
|                                   MAP                                                  |
|                                                                                        |
+---------+------------------------------------------------------------------------------+
| Panels: | [E]conomy [G]overnment [D]iplomacy [T]rade [M]ilitary [N]avy [R]esearch      |
|         | [C]decisions                                       Map modes: F1-F6           |
+---------+------------------------------------------------------------------------------+
```

- **Top bar:** every resource with its monthly change, stability, the faction's unique meter, the date and
  the speed controls.
- **Map modes:** political, terrain, trade routes, naval dominance, relationship, stability/rebels.
- **Tooltips everywhere** show how a number is made up. "Readable systems" is a design pillar (see
  [Overview](00-overview.md#pillars)).
- **Event pop-ups** pause the game by default (can be changed in settings).

## Hotkeys

| Key | Action |
|---|---|
| Space | Pause / unpause |
| 1-5 | Set speed x1 to x5 |
| + / - | Speed up / slow down |
| E | Economy panel |
| G | Government panel (tax, advisors, ruler, heirs) |
| D | Diplomacy panel |
| T | Trade panel |
| M | Military panel |
| N | Navy panel |
| R | Research panel |
| C | Decisions panel |
| F1-F6 | Map modes |
| Esc | Close panel / open the game menu |
| Ctrl+S | Quick save |
| Home | Jump to capital |

All hotkeys can be rebound in Settings.

## Saving

- Manual saves, a quick save, and an autosave every year (keeping the last 3).
