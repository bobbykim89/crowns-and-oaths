# UI and Controls

From the notes:

- 2D sprite graphics with shadows for a slight 3D feel.
- **Space** pauses and unpauses.
- Game speed goes up to **x5**.
- Menus should have **hotkey** shortcuts.

Everything else on this page is **(Proposed)**.

## Screens

Built in Phase 14a; saving and loading in 14b; Settings in 14c:

```mermaid
flowchart LR
    Title[Title screen] --> New[New game]
    Title --> Continue[Continue: the newest save]
    Title --> Load[Load game]
    Continue --> Main
    Load --> Main
    Title --> Settings[Settings]
    Settings -- Back --> Title
    Title --> Quit[Quit]
    New --> Select[Faction select: map, summary, difficulty]
    Select --> Main[Main map view]
    Select -- Back --> Title
    Main -- Exit to title --> Title
    Main -- Year 500: End campaign --> Summary[End-of-campaign summary]
    Main -- Realm fallen --> Summary
    Summary -- Back to title --> Title
```

- **Title screen:** the game's name, then Continue, New game, Load, Settings and Quit. Continue is greyed when no save
  can load.
- **Game menu:** Resume, Save, Load, Settings, Exit to title and Exit Game. Exit to title asks first ("Leave
  this game? Progress since your last save is lost.", Leave or Stay). After the player keeps playing past year 500, the
  menu also has **End campaign**, which asks first and then shows the summary.
- **Year 500:** on 1 January 500 a dialog asks to end the campaign or keep playing; it comes once.
- **End-of-campaign summary:** one screen, shown by ending the campaign and by game over (titled "The realm
  has fallen"). It shows the country, its ruler, the date and the difficulty; its goal, achieved or not; then
  and now (provinces, population, monthly income, world rank); and the record in four groups: Realm (rulers
  and the longest reign, provinces gained, lost and most held, gold earned, years at war), War (wars fought,
  won, lost and drawn; battles won and lost and the largest won; soldiers lost in battle, enemy soldiers
  killed, soldiers lost outside battle; the largest army), Sea (warships lost and sunk, cargo ships lost to
  pirates, piracy stopped, people taken by pirates, gold plundered by raiders) and Fate (people lost to plague,
  and the faction's story: colonies founded, great revolts faced and survived, the Kush throne). Back to
  title ends it.

## Faction select

Built in Phase 14a: the real map on the left, in the faction-select mode, and the chosen country's summary on
the right.

- **The map** can be moved and zoomed as in a game; no other map mode or panel is available. Countries that
  can't be played are dimmed and can't be chosen. Clicking a playable country's province chooses it and
  outlines its land. Seirone is chosen at first.
- **The summary:** the country's name; its ruler's name, age and trait on 1 January 149; its faction's meter
  by name; how hard its start is, 1 to 3 stars; why, a line for each reason, what makes it harder (−, red) and then
  what makes it easier (+, green), since Phase 20c; and its goal. See
  [How hard each start is](02-factions.md#how-hard-each-start-is). The Kush kingdoms share the Kush faction's goal, but
  each has its own stars. In a small window the summary scrolls.
- **Difficulty:** the five levels, Journeyman chosen at first; each button's tooltip gives its production
  change.
- **Play** starts the game paused on 1 January 149, with the AI on. **Back** returns to the title screen.
- The world is rolled when the screen opens, so the rulers it shows are the ones the game starts with.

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
| Panels: | [E]conomy [G]overnment [F]oreign/Diplomacy [T]rade [M]ilitary [N]avy         |
|         | [R]esearch [C]decisions   [H] Wiki                 Map modes: F1-F8           |
+---------+------------------------------------------------------------------------------+
```

- **Top bar:** every resource with its monthly change, stability, the faction's unique meter, the date and
  the speed controls. Built in Phase 5a with real values for the scenario's default country: each stock and
  its change over the last calendar month (this month so far, before the first month ends), updated on the
  1st so it holds still at any speed. A rise is green and a fall red. Luxuries show the share of demand met
  (for example 64%). Built in Phase 6a, stability shows its value and last month's change; its tooltip
  gives the target and its causes, and last month's movement and pushes. Built in Phase 6b, manpower shows
  what the country could draft, with a tooltip of the share and why; built in Phase 9a, it shows the pool and
  its maximum ("Manpower 18,400 / 21,450"), the tooltip adding the month's refill and what was spent, and the
  gold, food and equipment tooltips gain Recruiting, Mercenaries, Armies, Commanders and Refilling. Built in
  Phase 8a, diplomatic power
  follows stability ("Diplomacy 50/100"), its tooltip listing the day's refill and what running improve or
  damage costs. Built in Phase 12a, the faction meter
  shows the player's main meter with its value and the month's change ("Balance of Power 50 (+0.5)"); its tooltip
  lists the change's causes and the current band's effects. A country whose faction has no meter yet keeps the
  grey placeholder (Seirone and Leon until 12c-12d). Built in Phase 12b, a regional meter shows its lowest
  region ("Legitimacy: Aidmirian Eccitia 55 (-0.5)").
  Numbers use the language's number format, through the localization layer. Since Phase 12c the stats wrap
  within a column of their own on the left, and the date and speed controls sit in a column on the right.
  The date, the speed and the Play/Pause label each keep room for their longest text ("28 September 149",
  "Paused · x5"), and digits are all one width. So the speed controls never move while the clock runs, and a
  growing stat can't push them aside or slide its tooltip over them.
- **Map modes:** political, terrain, trade routes, naval dominance, relationship, stability/rebels,
  legitimacy. Built
  in Phase 6a, the Stability mode (F6) colors owned land by local stability from red (0) through yellow
  (50) to green (100), provinces in revolt dark red, unowned land grey; it recolors only when stability
  changes. Built in Phase 8a, the Relationship mode (F5) colors each country on the same scale by its
  relationship with the player, the player's land in its own color; its button's tooltip gives the legend.
  Built in Phase 8b, the Trade routes mode (F3) keeps the political colors, draws the player's routes from
  capital to capital (solid while active, dashed while stopped or blocked, at a fixed screen width) and
  colors provinces with a domestic route gold. Since Phase 10b a sea route is drawn port to port through the
  sea zones it sails. Built in Phase 10b, the Naval dominance mode (F4) shades each sea zone from pale sea
  (none) to the player's color (100) by its dominance and dims land; hovering a zone shows "Dominance 35" and
  the fleets there (the player's, others', then pirates); its button's tooltip gives the legend. Built in
  Phase 12b, the Legitimacy mode (F7) colors the player's provinces on the stability scale by their region's
  legitimacy (Aidmir); the homeland, other countries and a player without legitimacy are grey. Built in
  Phase 20b, the Luxuries mode (F8) colors each province that has a luxury by its kind, whoever owns it, and the rest
  grey. Its legend is a box in the lower left, right of an open left panel, since a tooltip can't show colors.
- **Diplomacy panel (F):** built in Phase 8a: diplomatic power and its daily change, then every other
  country sorted by relationship (an arrow while improving or damaging) with its treaties. Selecting one
  shows the relationship, its baseline and drift, and its actions: improve, damage or stop; propose or break
  each treaty (Federation ones left out); embargo or lift it. A proposal shows "Will accept (+14)" or "Won't
  accept (-8)" beside it, and its tooltip lists the cost and each factor; a greyed button says why.
- **Trade panel (T):** built in Phase 8b: merchants working of the total, then each route with its partner
  (or province), what it carries, its merchants, its trade relationship and capacity in gold a month, last
  month's goods, gold and tariff, and why it moved less ("Leon has none to spare", "Not enough gold",
  "Stopped"); its buttons stop or resume, close, and add or remove a merchant. Below, a new route: a partner
  list (every other country, then "Domestic:" and each of the player's provinces), the good and Buy or Sell,
  and Open with its cost. A greyed button says why in its tooltip; Open also beside it.
- **Military panel (M):** built in Phase 9a: the player's armies with soldiers, morale, where and what each is
  doing (clicking one selects it); regiments in training ("Pikemen ×2, 41 days") with Cancel; commanders with
  the army each leads (a list to assign or unassign) and Dismiss, then the candidates with their salary and
  Hire; mercenaries for hire and on contract with Extend; and the costs (upkeep and commanders' salaries, soldiers' food, the manpower
  pool). The war joins it in 9c.
- **Army counters and the army panel:** built in Phase 9a, every army is a counter on the map at its
  province's centre, a fixed 60 x 18 pixels with a 4-pixel morale bar: its country's stripe and its exact
  soldiers ("12,000"), outlined white when selected; armies in one province stand side by side. Hovering a
  counter shows its tooltip: the army, its units, soldiers, morale, commander and what it's doing. Left-clicking a counter
  (before the province under it) shows the army on the **left**: title, where it is and where it marches with
  the days, soldiers, morale, commander, regiments by unit, upkeep and supply, and for the player's own
  Split, Merge, Stop and Disband, each greyed with why. A moving army's path is dashed on the map with the
  days in a pill at its end. A refused move shows its reason in a short notice above the bottom bar for 3
  seconds. The province panel of the player's province gains **Recruit**, a button per roster unit with its
  cost; the tooltip gives its stats, training days and matchups, a greyed one why first.
- **Navy panel (N), fleet counters and the fleet panel:** built in Phase 10a. A fleet is a 44 x 18 pixel
  counter on its sea zone, or on its port when docked: its country's stripe, an anchor and its ship count
  ("⚓ 6"), and its hull as a bar, outlined white when selected; its tooltip gives ships, hull, morale,
  admiral, supplies and what it's doing. Left-click selects it into the **left** panel: title, where it is and
  where it sails with the days, hull, morale, supplies ("Supplies 41 of 60 days"), admiral, ships by type, upkeep,
  and for the player's own Split, Merge, Stop and Set home port, greyed with why, and Decommission (caravels,
  carracks) or Scrap (galleys) on each ship row. With it selected, a
  right-click on a sea zone or a friendly port sails it there; the path and its days are drawn, and a refusal
  shows by the map. A naval battle is a ⚔ marker on its zone; clicking it shows both sides on the left (fleets,
  hull lost today and in all, ships sunk, morale, admiral, roll and power with its causes). Esc closes the naval
  battle, then the fleet, before the land battle, army and province. The **Navy panel** shows the merchant
  fleet ("Cargo 4 of 5 needed · trade 80%", caravels and carracks), fleets with what each is doing (clicking
  selects), ships building and refitting, admirals (assign, dismiss, hire) and the month's costs. The player's
  province panel gains **Shipyard** (a button per ship with its cost, the queue with Cancel) and **Military
  port** (Refit a caravel or a carrack with its crew, equipment and days, "Warships 4 of 25", and − / + targets
  per type, + greyed at 25, with the replacements' state). A galley's build button also shows its crew and
  equipment. The Trade panel shows the merchant fleet's cargo and each sea route's "Needs 3 cargo ships". The
  gold, food, goods, equipment and manpower tooltips gain Navy, Admirals, Merchant fleet, Shipbuilding,
  Repairs, Refits and Ship crews lines.
- **Operations and the zone picker:** built in Phase 10b. The fleet panel names a fleet's operation ("Patrol:
  Grey Reach, Whale Road") and, for the player's own, opens **Operation ▾**: Patrol…, Convoy to … (one per sea
  route), Raid… and Join … (each other operation), greyed with why. Patrol and Raid start **picking**: a bar at
  the top of the map ("Patrol: pick sea zones" with the zones picked, and Done, greyed with none); a left-click
  on a sea zone, or on a fleet's counter standing in one, picks it (a patrol toggles it, a raid's one zone
  orders at once) and selects nothing, a land click does nothing, picked zones are outlined gold, and Esc
  cancels picking before anything else. The Navy panel lists **Operations** with their fleets and End, and a
  fleet on one says what it does ("Patrolling Grey Reach", "Convoying to Dagoria", "Raiding …", "Restocking
  at Torvik", "Joining the battle at …"). Pirate fleets' counters carry a black stripe and read "Pirates"; a
  naval battle with them names them. The stock tooltips gain Raids and Pirates lines, and two notices tell of
  pirates appearing and of cargo ships sunk.
- **Research panel (R):** built in Phase 11a. Its header shows research a day (its tooltip lists the palace,
  each university, the ruler's trait and the boost, and links the University article) beside the title's
  Research link; then the boost switch with "+1 a day for 0.1 gold a day" and the pool. Four tabs, one per
  category, each linking its article; Military and Commerce are greyed "Arrives in Phase 11b". A tab shows its
  active project (name, a bar, "5,400 / 9,000", days left, Stop) or "No project", then a row per line with a cell
  per level: ✓ done, ▶ active with its percent, · open or locked; an open cell picks the project, and a cell's
  tooltip gives its name, cost, effects and what it needs. The top bar shows "Research 2 a day" after
  diplomacy, amber while no project is active.
- **Landings:** built in Phase 10c. With one of the player's armies selected, a right-click on a shore no land
  path reaches orders a landing, and **Shift** with the right-click always does; a refusal shows by the map. An
  army at sea is a 78-pixel counter on its sea zone with a ⛵ after its soldiers; its panel reads "At sea near
  Whale Road · landing at Quinara in 9 days" with a link to the Landings article, every order greyed "At sea",
  and the Military panel says "Landing at Quinara, 9 days". The Operation menu gains **Landing support…** (one
  click on a zone, like Raid, with a link to Landings); the battle's power tooltip gains a Landing line, and the
  power links Landings when it carries one; the Navy panel's merchant fleet says "3 away as transports". Four
  notices tell of an army landed, transports sunk, an army lost at sea and a stranded army gone home.
- **Battles:** built in Phase 9b, a battle shows on the map as a 22-pixel marker ("⚔") between its attackers'
  counters and its defenders', in the counters' row; rebels' counters have a near-black stripe. Hovering the
  marker shows the battle, its day and each side's soldiers and morale; clicking it shows the battle on the
  **left** in place of the army panel (380 pixels wide): its title (Battle of Koskenmaa) with the Battles wiki
  link, the province and the day, and the two sides side by side: role, name, soldiers, losses today and in
  all, morale with the Morale wiki link, the morale lost today (its tooltip splits the power ratio's part from the
  enemy's extras), best commander, the day's roll and power (its tooltip lists each cause), and each army as a link. An army in battle says "In battle at Koskenmaa, day 3", and its place
  links to the battle; a retreating one says where it goes. Esc closes a battle like an army. Rebels' army
  panel shows no costs. Notices tell of rebels rising, a battle won or lost, and a commander fallen.
- **Government panel (G):** built in Phase 6a with national stability (and its tooltip), the tax-level
  buttons (one control, the current level pressed, each button's tooltip giving its effects), and the
  provinces in revolt (clicking one selects it). Built in Phase 6b, the Advisors section lists each post's
  advisor (name, stars, bonus, salary, Fire) or, while it's empty, its candidates (Hire). The Economy panel
  stays empty. Built in Phase 7b, the **family section** opens the panel: the ruler with title, age and
  trait (the trait's tooltip lists its effects, the later ones greyed with their phase), the house, a
  regency's years left, the spouse, the heir with why ("(eldest son)"), and the other children; a trait
  shows "?" until 13. The ruler has Abdicate and Illness; each child Name heir (with its stability cost),
  Monastery and Accident. Each button's tooltip lists the effects and odds, then why it's greyed.
- **Faction panel (B, or click the top-bar meter):** built in Phase 12a: each of the faction's meters with its value, its band and what
  the band gives now, a scale of its bands with the current one lit and the value marked, the month's change
  with its causes, and the faction's own decisions with what each needs, as in the Decisions panel. A country
  without meters shows nothing there. Built in Phase 12c, it also lists the player's open tasks with the
  months left ("Pirate problems: 7 months left"), and shows only the meters the country still holds (after
  Seirone leaves the federation, none). The Government panel (G) lists great revolts with their provinces, rebels and months left (see
  [Government](06-government.md#great-revolts)).
- **Province panel:** built in Phase 6a, an owned province shows its local stability (tooltip: national and
  local causes), its monthly revolt risk, and "In revolt" with what it means. Built in Phase 8a, another
  country's land shows the player's relationship with its owner and a Diplomacy button that opens the panel
  on them. Built in Phase 12d, when the player is Leon, a colony shows "Colony · Bond with Colonies 60", and
  native land next to a colony a **Colonization** section (wiki link): Explore or Settle with its cost ("Explore
  45 gold · 15 food · 6 months"), greyed with the reason first in its tooltip, then the site's months left or
  the natives' answer. The gold and food tooltips gain a Colonies line, manpower's a Settlers line, and
  equipment's an Events line.
- **Tooltips everywhere** show how a number is made up. "Readable systems" is a design pillar (see
  [Overview](00-overview.md#pillars)). Built in Phase 5a for the top bar's resources and the province
  panel's numbers: a tooltip shows after 300 ms, stays open while the mouse is on the number or on the
  tooltip itself, and closes 150 ms after the mouse leaves both. Its lines are rounded so they add up to the
  total it shows (largest remainder), and a "See ..." link opens the wiki side panel at the article that
  explains it. Buttons keep their name-and-hotkey tooltips.
- **Event pop-ups**, built in Phase 7a: the oldest waiting event opens in the middle of the map, not
  modal, so the map, panels and wiki stay usable. Under each option, one line per effect with its real
  amounts; an option the player can't pay is greyed with why. A gamble lists its odds ("3 in 5: ...") and
  its result opens a second pop-up ("So be it"). A province event's title selects the province. While one
  waits the clock is held: the speed shows paused, Space does nothing (its tooltip says "An event is
  waiting") and Esc doesn't close it. Pop-ups always hold the clock until a setting arrives in Phase 14.
  Built in Phase 7b, family **notices** use the same pop-up with one button: a coronation ("Long live King
  Vilius!"), a succession crisis, a birth, a death in the family, a plot's result. Amended in Phase 15c: world
  news that touches the player without naming them is a **news card**, not a notice, and doesn't hold the
  clock (see [As built in Phase 15c](#as-built-in-phase-15c)).
- **Decisions panel** (C), built in Phase 7a: every decision the player's country could take, with its
  cost and effect and a Take button; one that can't be taken now is greyed, with every reason (such as the
  cooldown's months left) in its tooltip. Built in Phase 7b, the **chronicle** under the decisions lists
  coronations and elections abroad that didn't pop up, newest first ("1 March 152 · King Aditya of
  Tavrakand is crowned").
- **Side panels** (Economy, Government and the rest) open on the **right**, over the map, one at a time.
  Pressing a panel's key or button again closes it; opening another replaces it.
- **Province panel**: selecting a province or sea zone opens it on the **left**. A land province shows its
  name, ID, terrain, features, region and owner; a sea zone its name, ID and terrain; wasteland only its name
  and ID (Phase 4b). Its close button or Esc closes it. Below that, a land province scrolls as one column
  (layout A, built in Phase 5a): **Province** (population, with last month's change in its tooltip, and
  infrastructure), **Produces per month** (gold, food with what its people eat, and minerals, equipment,
  goods and luxuries where it makes them; unowned land has none), and **Buildings · x of y slots** with the
  buildings it holds. Built in Phase 5b, in the player's own provinces: a **Raise** button beside the
  infrastructure level; what is being built, with a progress bar and the days left at today's speed; and a
  **Build** list of every building with its gold, goods and days there. A building the province can't take
  is greyed with the reason (for example "Not on Shore"); when Build itself is refused (not enough gold or
  goods, no free slot, already building), the button is greyed and its tooltip says why.
- **Game menu** (Esc when nothing is open): Resume, Save, Load, Settings, Exit to title and Exit Game. It is **modal**: while
  it's open the map is dimmed, and map movement, clicks and every hotkey except Esc are blocked.
- **Esc** closes one thing per press, in this order: the game menu, then the side panel, then the army or
  province panel (one is shown at a time). With nothing open, it opens the game menu.
- Every button's **tooltip** shows its name and the player's hotkey, for example "Economy (E)".

Built in Phase 1 (2026-12-01), with placeholder values and empty panels.

**War (built in Phase 9c):** the Diplomacy panel shows the claim and has Justify a claim and Declare war
(its tooltip lists the sides). The Military panel shows the war on top: the sides, the war points with their
causes, and Make peace…, which opens the peace dialog over the map (provinces and terms toggled on and off
with their costs, the cost against the points, Offer peace with the verdict and its factors, Peace with no
terms, Close; opening it pauses, and Esc closes it first). Occupied provinces are striped in the occupier's
color in the political, relationship and trade routes modes; a besieging army's counter has a siege bar.

## Moving around the map

Decided 2026-12-01.

| Input | Action |
|---|---|
| Cursor at the edge of the window | **Edge-scrolling**: the map slides in that direction while the cursor stays there |
| Hold middle or right mouse button and drag | **Drag** the map, which follows the cursor |
| Arrow keys or **W A S D** | Move the map; holding the key keeps it moving |
| Mouse wheel | Zoom in and out, toward the cursor |
| **+ / -** or **Page Up / Page Down** | Zoom in and out, toward the center of the screen |
| Left click | Select a province, or an army on its counter (left button never drags the map) |
| Right click without dragging | Move the selected army there (built in Phase 9a), or land it there when no land path reaches a shore across the sea (built in Phase 10c); a right-drag of 4 pixels or more still drags the map |
| Shift + right click | Land the selected army on that shore by sea even when a land path exists (built in Phase 10c) |

Zoomed all the way out, the map fills the window. It can't be moved past its edges, except that while a panel
is open its edge can be scrolled out from under the panel. A province clicked where the province panel then
opens slides just clear of it, and closing a panel slides the map back to fill the window (decided 2026-12-03).

## Hotkeys

| Key | Action |
|---|---|
| Space | Pause / unpause |
| 1-5 | Set speed x1 to x5 |
| > / < | Speed up / slow down |
| E | Economy panel |
| G | Government panel (tax, advisors, ruler, heirs) |
| F | Diplomacy (foreign affairs) panel |
| T | Trade panel |
| M | Military panel |
| N | Navy panel |
| R | Research panel |
| C | Decisions panel |
| B | Faction panel (built in Phase 12a) |
| L | World log (built in Phase 13a) |
| H | In-game wiki |
| Arrows, W A S D | Move the map |
| + / -, Page Up / Page Down | Zoom in / out |
| F1-F8 | Map modes |
| Esc | Close panel / open the game menu |
| Ctrl+S | Quick save |
| Home | Jump to capital |
| F11 | Fullscreen |

Map movement keys and 1-5 follow the key's position, so W A S D works on any keyboard layout; letter shortcuts
follow the letter printed on the key. Key names follow the layout too (built in Phase 14c): a key bound by
position shows what the player's keyboard prints there, so W A S D shows as Z Q S D on AZERTY.

**Built in Phase 13a:** L opens the **World log**, the newest entries first: wars declared, joined and refused,
peaces, separate peaces and coalitions, anywhere in the world. Notices pop up only for what touches the player.
Dialogs ask the player to join an ally's war (Join / Refuse), to answer an AI's peace offer, and to let an ally
leave by a separate peace. Built in Phase 13b, a dialog also asks the player to sign a treaty another country
proposes (Sign / Decline); Sign is greyed with the reason when the treaty no longer holds. The Military panel lists each of the player's wars as a row (sides, war points, war
weariness, Make peace or Separate peace) and its truces; the Diplomacy panel shows a selected country's wars and
truces. Built in Phase 13d, the log also shows great revolts (risen, beaten, broken away), colonies settled,
members leaving a federation and every country's committing decisions ("{country} decided: {decision}"), and
notices tell a player whose shore was raided by another's Raiders, or whose cargo or colors were used in an
Estrangement.

All hotkeys but Esc can be rebound in Settings (built in Phase 14c). The player's keys are stored over the one
bindings table, and no two actions can share a key.

Diplomacy uses **F** and speed uses **> / <** so that W A S D and + / - are free for the map (changed
2026-12-01).

## In-game wiki

Decided 2026-12-01. A searchable help wiki, in the spirit of Victoria 3's in-game encyclopedia.

- **Opening it:** press **H** or click the Wiki button in the bottom bar. It opens as a panel over the map
  and pauses the game by default.
- **Search:** typing a keyword shows matching articles as you type. Search covers titles, keywords and
  article text, and tolerates small typos.
- **Articles** are grouped by topic (Economy, Government, War and so on) and explain how to do something
  and why it matters.
- **Links:** articles link to each other, and game terms in tooltips (such as *Stability* or *Legitimacy*)
  link into the wiki.
- **Live numbers:** articles read their numbers from the game data, so they stay correct after balancing.
- **Articles are data files** with links and data placeholders, so they can be added or fixed without code
  changes.
- The wiki is built in Phase 2, and every later phase adds the articles for its own system (see the
  [Roadmap](roadmap.md)).

Built in Phase 2 (decided 2026-12-01):

- **Layout:** a wide panel (760 px) on the right, the Wiki side panel. A search box spans the top. Below
  it, the left column lists topics and their articles, or the search results while there is a search; the
  right column shows the open article with a **Back** button.
- **Typing:** opening the wiki puts the cursor in the search box. While it's there, every hotkey except
  **Esc** is off, so typing can't open other panels. Esc closes the wiki. Clicking outside the box (the
  map, the article) takes the cursor out, and hotkeys work again.
- **Pausing:** opening the wiki pauses the game. Closing it leaves the game paused.
- **Remembering:** the wiki reopens on the last article shown, with an empty search. The first time, it
  opens on "Using the wiki".
- **Back** steps back through every change of article: links, the list and search results.
- **Search:** results update as you type, best match first. Titles count most, then keywords, then text.
  Word beginnings match ("hotk") and small typos are tolerated. Up/Down move through results and Enter
  opens one.
- **Articles** are Markdown files in `content/base/wiki/en/` (in `src/data/wiki/articles/` until Phase 4a), one per article, with a short header
  (title, topic, order, keywords). Links look like `[Hotkeys](wiki:hotkeys)`.
- **Live values:** `{key:<action>}` shows the keys bound to an action, and `{table:hotkeys}` shows the
  full hotkeys table. Later phases add placeholders for game data.
- **Key names** follow the player's keys and keyboard layout (built in Phase 14c), in the articles, the
  Hotkeys table and search.
- **Tooltip links** (built in Phase 5a): the top bar's and the province panel's tooltips link to the Economy
  articles (Population, Gold and tax, Food, Minerals and goods, Luxuries, Buildings).

## Time

Decided 2026-12-02, built in Phase 3.

- The date in the top bar advances one day per tick while the game runs.
- Speeds run at fixed rates: x1 2 seconds per day, x2 1 day per second, x3 2, x4 5, x5 10 days per second
  (tuning values). Choosing a speed doesn't unpause.
- **Time stops** while paused, while the game menu is open, and while the window is hidden. Electron
  reports a window as hidden when it is minimised; on some systems also when it is fully covered or on
  another workspace. A visible window keeps running when the player clicks another window. The menu and a
  hidden window hold time without pausing, so play carries on at the same speed afterwards, and the time
  spent hidden is never counted.
- **An event waiting for an answer holds time** (Phase 7a). The day it arrives ends the frame, and the
  clock runs again, at the same speed, once every waiting pop-up is answered.
- After a freeze or sleep the game doesn't race through the missed days: each frame counts at most a quarter
  of a second.


## Starting up

Built in Phase 4a (2026-12-02).

- While the game's content loads, a **loading screen** shows the game's name.
- If the content is broken, an **error screen** lists every problem by file and field, with a **Quit**
  button. These two screens are the only text not drawn from the localization files, since they show
  before the text has loaded (or when it couldn't).

## Saving

Built in Phase 14b (2026-12-17).

- **Named saves** from the game menu's Save: the name box starts as "{country}, {date}", trimmed and at most
  60 characters; a name a named save already has asks before saving over it (names differing in case are
  different saves). A save that fails says "The game couldn't be saved" and the dialog stays open.
- **Quick save:** Ctrl+S, one slot, no questions; a notice says "Game saved".
- **Autosave:** each new year (even when a fast frame runs past 1 January), not on the day a game started or
  loaded. The last 3 are kept, the oldest by save time overwritten.
- **Load** (title screen and game menu) lists every save newest first, with its name, country, in-game date and
  when it was saved; the quick save and autosaves are marked. From the game menu it asks first. Any save can be
  deleted after a question. Esc on Save or Load goes back to the game menu. **Continue** loads the newest save
  that can load.
- **Files:** one gzip file per save in `saves/` in the user-data folder, holding a header line (JSON) and the
  state (JSON). The file name comes from the save's kind, never from its name: `quick.crowns`,
  `autosave-1.crowns` to `autosave-3.crowns`, and `save-` plus the first 16 hex digits of the SHA-256 of a
  named save's name. Writes go to a `.tmp` file and are renamed, so a crash never leaves half a save.
- **Refusals:** a save made by another game version, base pack version or build shows greyed with the reason
  ("Made with version 0.0.9; this is 0.1.0", "Made with base pack version …", "Made with another build of the
  game"), and a file that can't be read says "This file is damaged". Refused saves can still be deleted.
  Until release, saves from other versions are refused rather than converted.

## Settings

Built in Phase 14c (2026-12-17). Opened from the title screen and the game menu; in a game, time stays held
while it's open.

- **Keys:** every action, grouped as Time, Panels, The map and The game, each with **two key slots**. Clicking
  a slot waits for the next key, which replaces that slot only; Esc cancels. Actions with more than two default
  keys (zoom) show the first two, and changing a slot drops the rest.
  - A new key is stored **by position** for map movement and the speed digits, and for named keys (F2, Home,
    Space, the arrows); **by letter** for the rest. Ctrl (or Cmd) is kept; Alt combinations, a modifier alone
    and Esc are never taken.
  - **A clash** is two keys one keystroke would trigger on the player's layout. A taken key moves to the new
    action, and the action that had it reads **Unbound**, in red. Back and Esc are refused, with "Every action
    needs a key before you leave", until it has a key again.
  - **Esc can't be rebound**: its slots are greyed, "Esc always opens the game menu".
  - **Reset to defaults** puts every key back. Keys are saved when Settings closes, as the player's changes
    over the bindings table.
- **Fullscreen** (On/Off), the same as F11, and remembered: the game opens the way it was left.
- **Autosave every year** (On/Off).
- **Language:** every language folder in the base pack, each by its own name; choosing one swaps the text, the
  map's names and the wiki at once, mid-game too. Missing text falls back to English.
- Fullscreen, the autosave and the language take effect, and are saved, at once.
- **Esc** belongs to the screen: it cancels a waiting slot, does nothing while an action is unbound, and
  otherwise goes back to where Settings was opened from.

## As built in Phase 15c

From Update 1's play-testing notes ([Update 1](20-update-1.md#project-15-war-and-interface)).

- **Dragging:** the peace dialog and the event and notice pop-ups drag by their title. A drag may start on a
  button in the title (a province event's title is one), and the click that ends a drag is swallowed. Each opens
  centered; the position isn't kept.
- **The peace dialog on the map:** while it is open, every province the player may take is outlined in the
  player's color and each ticked one is filled with it (45% alpha), under the borders. Hovering a row highlights
  its province. Clicking a takeable province ticks or unticks it; any other province click, army, fleet or battle
  counter, or right-click does nothing. The province panel's × still closes it. A capitulated enemy's dialog
  opens by itself and its ticks start empty.
- **Split lists:** Split in the army panel opens a list of its regiments as toggle buttons (not checkboxes, so
  Space stays the pause key), with **Split selected** (at least one, never all) and **Split in half**. Fleets get
  the same list with **Split off deep-water ships** as a third button. Split itself is greyed when the army or
  fleet can't split. A list naming a regiment or ship no longer there is refused.
- **Leader lists:** the commander line in the army panel and the admiral line in the fleet panel are buttons
  ("Choose who leads it"). The list shows every hired leader with their stats and army ("Idle" when free), and
  a last row "No commander" / "No admiral"; it stays open after a choice so the new current row shows.
- **Province tabs:** the player's own land province has Overview, Buildings, Army and (coastal only) Navy tabs.
  The chosen tab is kept in the UI state across selections; a province without it shows Overview without
  forgetting the choice. The Army tab lists the armies standing there, each selecting its army. The Navy tab
  says what it needs while the province has no shipyard or military port. A foreign province shows Overview with
  no tab row.
- **News cards:** world news that touches the player without naming them is logged with no notice; the
  interface shows each new entry as a card at the lower right for **10 seconds** of real time, newest on top, at
  most **four**. Its time waits while the player has paused, the game menu is open or the pointer is over the
  stack; a card closed from under the pointer doesn't leave the next one waiting. Clicking a card opens the
  World log (unless open) and closes it; × closes it. The stack drags as one and stays where it was dragged.
  Cards are interface state only: the log the game started or loaded with is never news, so a load shows none.
  A Kush coalition the player joins stays a notice, never also a card. News that names the player, events,
  battles and anything with a choice stay pop-ups that hold the clock.
- **The Legitimacy map mode:** its button shows, and F7 works, only for a country whose faction has a regional
  meter (Aidmir today).

## As built in Phase 18a

Built 2026-12-21 (the [play-test revisions](../superpowers/specs/2026-12-21-phase-18-playtest-revisions-design.md)).

- **Army and fleet panels:** a Strength section (Attack and Defense with their lines) above Regiments or Ships,
  and each unit or ship type's own stats under its row. See [Battle and War](11-battle-and-war.md#as-built-in-phase-18a).
- **Battle panels:** each side's power factors are listed on the panel, not in a tooltip.
- **Capture cards:** a province taken by the player's side or from the player is a news card, not a pop-up, and
  the clock keeps running. Clicking it selects the province and slides the map to it (`InputController.focusOn`,
  over the same half-second as a reveal); a world-news card still opens the World log.
- **Ongoing:** the Decisions panel opens with **Ongoing** while anything is under way: each open task with what
  it needs ("To do: naval dominance 75% in a sea zone off Sarga", or a waiting task's "At its end: …") and each
  colony site being explored or settled, with the months left (at least 1), soonest done first. Tasks left the
  Faction panel.
