# Phase 10: Navy (Design)

Date: 2026-12-09. Status: awaiting the developer's approval.
Roadmap: [Phase 10](../../design/roadmap.md). Source docs: [Navy](../../design/12-navy.md) (ships, ports,
operation range, dominance, missions, naval battles, landings, admirals, pirates), [Buildings](../../design/05-buildings.md)
(shipyard, military port), [Trade](../../design/09-trade.md) (naval trade, raids), [Battle and War](../../design/11-battle-and-war.md)
(the daily battle loop, war points), [Units](../../design/10-units.md) (Pirate Mercenaries' landing),
[Events](../../design/14-events-decisions.md) (Pirate invasion), [Map and Provinces](../../design/03-map-and-provinces.md)
(sea zones), [UI and Controls](../../design/17-ui-controls.md) (the N panel, the Naval dominance map mode).
Builds on the merged Phases 1-9.

## Intent

Phase 9 gave the kingdom an army that marches on land. Phase 10 gives it the sea. The player builds ships at
shipyards, keeps a **merchant fleet** of cargo ships that carries its sea trade, refits ships as warships at
military ports, gathers them into **fleets** under **admirals**, and runs the navy mostly by giving fleets
**operations**: **patrol** chosen sea zones to hold **naval dominance**, **convoy** a sea trade route,
**raid** an enemy's coast in a war, **support a landing**. **Pirates**, the game's first opponent that acts on
its own, appear where the player's dominance is weak and sink the player's cargo ships. Armies finally cross
the sea: a **landing** borrows cargo ships as transports and lands an army on any shore it may enter.

The world stays still until the AI (Phase 13), as in Phase 9: every country with a coast has a **standing
fleet** that holds its station and fights whoever comes to it in a war; nobody else builds ships, runs routes
or patrols. Pirates are the one thing at sea that moves against the player in peacetime, so convoys and patrols
matter from the first day.

"Readable systems" stays a pillar ([Overview](../../design/00-overview.md#pillars)): the Trade panel says how
many cargo ships each sea route needs and how much of the trade a shortfall cuts; dominance shows per sea
zone on its map mode; a naval battle shows its dice and why one side is stronger; every sunk cargo ship is
told and counted on the ledger; every new term links to the wiki.

The developer judges the phase by playing: build caravels and watch the merchant fleet cover the sea routes;
refit a few as warships and gather a fleet with an admiral; set a patrol over two sea zones and watch
dominance rise; meet pirates sinking cargo ships, send a convoy and sink them; declare war and beat an
enemy fleet; land an army on an enemy shore.

**A fact of the map worth knowing** (from the base pack, 2026-12-09): the sea is two bodies of water that
don't connect. **Emperor's Bay** (45 zones: 32 coastal, 13 deep) holds Leon, Aidmir, Muberk, Mercia, the
Kush kingdoms and the Archipelago Natives. **The Saltmere** (5 zones: 3 coastal, 2 deep) holds Seirone,
Dagoria, Sarga, the White Mountain, Ipiron, Eccitia and Aidmir's northern shore. Seirone, the default
country, sails only the Saltmere; Aidmir touches both. Everything below works per body of water.

## Delivery: three PRs

| PR | Branch | What it delivers | What the developer sees |
|---|---|---|---|
| **10a** | `phase-10/fleets` | Sea zones in the rules; the shipyard and military port; building ships; trade routes port to port by sea; the merchant fleet and the cargo ships sea routes need; refitting warships; fleets, their movement and operation range; admirals; home ports and replacements; every country's standing fleet; naval battles in a war; fleet counters; the fleet in the left panel; the Navy panel (N) | Build ships and see the merchant fleet cover the sea routes, or fall short and cut trade; refit warships and right-click a fleet across the sea; beat an enemy fleet in a war |
| **10b** | `phase-10/missions` | Sea routes along real sea-zone paths; naval dominance per zone and the Naval dominance map mode (F4); operations: patrol, convoy, raid, several fleets on one; pirates, sinking cargo; the Pirate invasion event | Set a patrol and watch dominance rise and fall; pirates appear on a route and sink cargo ships; send a convoy to sink them; raid an enemy's coast in a war |
| **10c** | `phase-10/landings` | Landings: transports borrowed from the merchant fleet, the safest path, interception at sea, the landing penalty, the landing support operation, Pirate Mercenaries' landing | Right-click an army onto a shore across the sea; it sails, is attacked where dominance is weak, and lands to fight at a penalty; landing support cuts it |

Each PR goes through the usual workflow (plan, approval, build, review, PR) and is play-testable on its own.
10b uses 10a's fleets; 10c uses both. **In 10a, putting sea zones into the rules is the first commit, on its
own**: the rules know only land provinces today (each with its land neighbours and the bodies of water it
touches), and every later rule needs the sea zones and who touches whom.

## Decided with the developer (2026-12-09)

- **A navy run by operations.** The player mostly assigns fleets to operations (convoy a route, patrol chosen
  sea zones for dominance) and the fleets carry them out on their own. A right-click still moves a fleet by
  hand *(my proposal, not objected to)*.
- **Pirates arrive in Phase 10** as the first moving opponent, so convoys and patrols matter in peacetime.
  Chosen over "only enemy fleets in a war" (missions meet nothing until the player declares war). Standing
  enemy fleets come too, so war at sea works.
- **Cargo ships, as the developer shaped them**: caravels and carracks can serve as cargo ships; each sea
  trade route needs a number of cargo ships that grows with its trade (so with its trade relationship); a
  shortfall cuts what the sea routes move in proportion; a sunk cargo ship loses the cargo it carried.
  Refined and agreed: the cut is **plainly proportional** (50 of 60 ships moves 50/60 of the trade, a 17%
  cut); the numbers stay **small** (about one ship per 5 gold a month of capacity); each ship is **either cargo
  or a warship**, never both; the merchant fleet is **one pool for the country**, not ships per route; every
  country with a Trading port **starts with some cargo ships**.
- **Transports come from the merchant fleet**: a landing borrows about one cargo ship per 1,000 soldiers for
  the voyage, the trade dips while they're away, and transports sunk at sea are lost with the soldiers aboard.
  Chosen over abstract transports.
- **Port to port goes by sea.** A route between two countries that both have a Trading port on the same body
  of water sails, even when a land path exists; otherwise it goes overland as before. Chosen over leaving
  routes as they are, under which Seirone (land paths to every partner it can trade with at the start) would
  never have a sea route, and the merchant fleet, pirates and convoys would never come into play from the
  default start. It matches the Trade doc's naval trading (Trading port to Trading port), and moves no trade
  number: a route's capacity doesn't depend on its path.
- **Fleets are their own part of the game state**, apart from armies, with naval battles reusing the battle
  maths; **three PRs**: fleets, then dominance, missions and pirates, then landings. Chosen over fleets as a
  kind of army (every land rule would need "unless it's a fleet").

## Approaches

| Approach | Trade-off | Chosen? |
|---|---|---|
| **Pirates in Phase 10, plus standing enemy fleets** | Missions matter in peacetime; the first moving opponent, kept to simple rules | **Yes** (developer) |
| Only standing enemy fleets in a war | No new opponent; convoys and patrols meet nothing until the player declares war | No |

| Approach | Trade-off | Chosen? |
|---|---|---|
| **Cargo ships a sea route needs, from one national merchant fleet** | Shipyards gain an economic job; trade growth costs ships; pirates have stakes | **Yes** (developer's design, refined) |
| Abstract cargo, no cargo ships | Trade unchanged; shipyards build warships only | No |
| Cargo ships assigned to each route | Most control; ship assignment on every route | No |

| Approach | Trade-off | Chosen? |
|---|---|---|
| **Transports borrowed from the merchant fleet** | Landings cost trade while at sea; ties war to trade | **Yes** (developer) |
| Abstract transports | Simplest; danger only from dominance | No |

| Approach | Trade-off | Chosen? |
|---|---|---|
| **Fleets as their own state; three PRs by what can be played** | New types and panels; no land rule touched by ships | **Yes** (developer) |
| Fleets as a kind of army | Panels and counters for free; every land rule needs a fleet check | No |

## Goals

### 10a: ships and fleets

1. **Sea zones in the rules**, first, as their own commit: every sea zone with its sea neighbours, the land
   provinces it touches, and whether it is **coastal** or **deep**; every land province with the sea zones it
   touches.
2. The **Shipyard** and the **Military port** buildings, and the starting ones in the scenario.
3. **Building ships** by command at a shipyard: caravel, carrack, galley, one at a time per shipyard.
4. **Port to port by sea**: a route between two Trading ports on the same body of water goes by sea first.
5. **The merchant fleet**: finished caravels and carracks join it as cargo ships; each sea route **needs**
   cargo ships by its capacity; a shortfall **cuts every sea route** in proportion; the Trade panel shows both.
6. **Refitting** a cargo ship as a warship at a military port (manpower and equipment), and **decommissioning**
   a warship back to cargo.
7. **Fleets**: warships gathered in a sea zone or a port, with **move** (right-click), **stop**, **split**,
   **merge**; paths and travel days over sea zones; galleys kept to coastal zones; the **60-day operation
   range** and restocking in a friendly port; repair in port.
8. **Admirals**: candidates, hiring, salary, assigning to a fleet, aging and death, as commanders.
9. **Home ports and replacements**: on a military port the player sets how many of each type call it home, and
   its province's shipyard rebuilds what's missing.
10. **Standing fleets** for every country with a coast, holding their station.
11. **Naval battles** in a war: daily dice, power from ship attack and defense, **hull** in place of headcount,
    morale, ships sinking one by one, retreat to port; war points and captured admirals as on land.
12. **The map**: fleet counters on sea zones, the planned path and its days, naval battle markers; **the fleet
    in the left panel**; **the Navy panel (N)**; the province panel's shipyard and military port sections;
    the Trade panel's cargo lines; costs in the gold, food, goods, equipment and manpower tooltips.
13. **The wiki** gains Navy, Ships, Merchant fleet, Fleets, Admirals and Naval battles; Trade routes,
    Buildings, Battles, War points, Panels and menu and Hotkeys gain what changed.

### 10b: dominance, missions and pirates

1. **Sea routes along real paths**: a sea route follows the shortest chain of sea zones between the two Trading
   ports, shown on the Trade routes map mode.
2. **Naval dominance**: the player's share of each sea zone, rising while its fleets hold the zone and falling
   when they leave; **the Naval dominance map mode (F4)**.
3. **Operations** by command: **patrol** chosen sea zones, **convoy** a sea route, **raid** an enemy coast in a
   war; several fleets on one operation divide the work and come to each other's help; fleets on an operation
   restock on their own.
4. **Pirates**: a side of their own; they appear on the 1st in zones of the player's sea routes where its
   dominance is low, sink cargo ships every week, fight fleets that come to them, and leave after some months.
5. **The Pirate invasion event** on the player's unprotected shores.
6. **The wiki** gains Naval dominance, Operations and Pirates; Trade routes, Map modes, Merchant fleet and
   Events gain what changed.

### 10c: landings

1. **Landings** by command: an army on the player's shore ordered to a shore across the sea borrows
   **transports** from the merchant fleet, sails the path with the **strongest dominance**, and lands.
2. **Interception**: hostile fleets on the way attack the transports; sunk transports take their soldiers.
3. **The landing penalty** −50% attack and defense in the battle on landing; the **landing support** operation
   cuts it to −20% at 75%+ dominance; **Pirate Mercenaries** take no penalty.
4. **The wiki** gains Landings; Armies, Battles, Merchant fleet, Operations and Units gain what changed.

## Rules

All numbers are **tuning values** in data (`content/base/common/`), never in code, and whole numbers of
millionths in the state, as in Phases 5-9. Values marked *(my call)* fill gaps in the design docs. Game rules
take their data as arguments and use the game's dice, never `Math.random`; every player action is a
**command** that applies at once, even while paused, and a refused command always says why.

### Sea zones (10a, first commit)

- The rules gain **sea zones**: each with its key, its **sea neighbours**, the **land provinces it touches**,
  its **body of water**, and its **kind**: **coastal** if it touches any land province, **deep** otherwise
  (traced from `map/provinces.png` as shore is today; no new data to edit by hand).
- Every land province gains the **sea zones it touches** (beside the bodies of water it already has).
- This commit changes no number in play: the whole suite passes unchanged after it, and the base-pack test
  pins the counts above (Emperor's Bay 45 zones, 32 coastal; the Saltmere 5, 3 coastal).

### Ships (10a)

From [Navy](../../design/12-navy.md#ships) and its Proposed table; every country builds the same three
*(my call: the doc names no faction ship rosters)*.

| Ship | Attack | Defense | Hull | Speed | Morale | Gold | Goods | Days | Crew | Equipment | Warship upkeep/month | Cargo upkeep/month | Cargo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Caravel** | 3 | 3 | 20 | 8 | 2 | 20 | 10 | 90 | 100 | 5 | 0.5 gold, 0.2 food | 0.1 gold | 1 |
| **Carrack** | 8 | 6 | 50 | 5 | 3 | 60 | 30 | 180 | 250 | 15 | 1.5 gold, 0.5 food | 0.3 gold | 2 |
| **Galley** | 5 | 3 | 25 | 7 | 2 | 15 | 8 | 60 | 200 | 5 | 0.4 gold, 0.3 food | — | — |

- Attack, defense, hull, speed, gold and warship upkeep are the doc's. Goods (half the gold), build days, crew
  (manpower), refit equipment, morale (× 10 for the bar, as units), cargo upkeep and **cargo** (how many cargo
  ships it counts as: a carrack's hold is twice a caravel's) are *(my call)*.
- **Terrain**: a galley gets **+50% attack in coastal zones** and **can't enter deep zones**; a carrack gets
  **+10% attack and defense in deep zones**.
- **Carracks and galleys**: a side's carracks take **+50% damage** from an enemy side with galleys, scaled by
  the enemy's share of ships that are galleys, unless the side has **at least one caravel per carrack**.

### Shipyard and military port (10a)

- **Shipyard** *(costs my call, as the other shore buildings)*: shore only, one per province, **100 gold, 50
  goods, 180 days**, no upkeep (a production building, as the Buildings doc says).
- **Military port**: shore only, one per province, **120 gold, 60 goods, 240 days**, **1 gold a month**
  *(my call)*. It is home to warships and holds **25** of them (raising it to 50 waits for research, Phase 11).
- Both appear with the other buildings in the province panel and follow Phase 5b's construction rules.

### Building ships (10a)

- **Build a ship** is a command at a shipyard in a province the player owns, not in revolt or occupied: one
  caravel, carrack or galley. It pays the ship's **gold and goods** at once and joins the shipyard's **queue**;
  a shipyard works on **one ship at a time** for its days. Queued ships can be cancelled: the first in work for
  the share of its days left *(my call)*, the rest for a full refund.
- A finished **caravel or carrack joins the merchant fleet** as a cargo ship.
- A **galley** is a warship only: it can be ordered only at a shipyard whose province has a **military port**,
  pays its **crew and equipment** with its gold and goods at the order, and on finishing joins a fleet in that
  port (below).
- Greyed reasons: "Not enough gold", "Not enough goods", "Not enough manpower", "Not enough equipment",
  "Province in revolt", "Occupied", "Needs a military port here" (a galley).

### Port to port by sea (10a)

- A route's path (Phase 8b's `routePath`) goes **by sea first** when both the player and the partner have a
  Trading port on the **same body of water**; otherwise **overland** as before (land owned by either side, by no
  one, or by a country with a relationship of 30 or more with the owner); otherwise it has no path. A domestic
  route stays overland.
- Nothing else about routes changes: capacity, goods, tariffs, embargoes, the relationship-30 rule and war
  closing routes are Phase 8b's and 9c's. From the default start this makes Seirone's routes to Dagoria,
  Sarga, the White Mountain and Ipiron sea routes on the Saltmere.

### The merchant fleet (10a)

- Each country has a **merchant fleet**: a count of cargo caravels and cargo carracks, with no place on the
  map. Its **cargo** is caravels × 1 + carracks × 2.
- A **sea route** (a route whose path is by sea) **needs** cargo ships: **its capacity ÷ 5 gold a month,
  rounded up**, at least 1 *(my call)*. Capacity is Phase 8b's (15 gold a month per merchant × trade
  relationship), so a one-merchant route needs 1 cargo at relationship 20 and 3 at 100. A route that moves
  nothing (stopped, blocked, at war) needs none. Overland and domestic routes need none.
- The country's **need** is the sum over its sea routes. While cargo is below need, every sea route moves
  **cargo ÷ need** of what it would (the day's units and their gold), and the Trade panel names the shortfall
  as the limit that bit. At or above need, nothing changes.
- Only the player's routes need ships: no other country runs routes until Phase 13.
- Cargo upkeep is the gold line "Merchant fleet".
- **Starting cargo**: every country with a Trading port starts with **4 cargo caravels** *(my call: enough for
  one route at relationship 100 or two near 50)*.
- From 10b, cargo ships are **sunk** by pirates (below); from 10c, **borrowed** as transports (they count as
  missing while away).

### Refitting and decommissioning (10a)

- **Refit** is a command at a military port the player owns (not in revolt or occupied): one cargo caravel or
  carrack leaves the merchant fleet, the refit pays the ship's **crew** (manpower) and **equipment**, takes
  **30 days** *(my call)*, and the warship then joins a fleet in that port.
- **Decommission** is a command for a warship in a friendly port: it leaves its fleet and joins the merchant
  fleet; its crew return to manpower; the refit's equipment is not returned *(my call)*. Galleys can't be
  decommissioned; **scrap** removes one (crew to manpower) *(my call)*.
- Greyed reasons: "No cargo caravel left", "No cargo carrack left", "Not enough manpower", "Not enough
  equipment", "The port is full (25 of 25)", "Not in a friendly port".

### Fleets and movement (10a)

- A **fleet** is one or more warships of one country, in **one sea zone or docked in one port** (a province
  with a military port), with at most one admiral. Fleets are named "Fleet 1", "Fleet 2" … by the lowest free
  number, as armies.
- A finished galley or refitted warship joins a docked fleet of the player in that port that isn't moving, or
  forms a new one there.
- Each warship has a **home port** (the military port it was built or refitted in, changeable by moving it
  with **Set home port** while docked in another of the player's military ports). A port's **warships** are those
  calling it home; a port is full at 25.
- **Move** (a command): the fleet goes along the **fastest path** of sea zones to a sea zone, or to a port it
  may dock in. A port connects to the sea zones its province touches. **Days to enter a zone** (or a port) =
  **50 ÷ the fleet's speed**, rounded up *(my call, as armies)*: the slowest ship's (a caravel fleet 7 days, a
  galley 8, with a carrack 10). A fleet with a galley can't enter deep zones; a path needing one is refused
  with "Galleys can't sail the deep sea". Another body of water is refused with "No sea path".
- **Ports a fleet may dock in** *(my call)*: the country's own military ports, and its **allies'** and
  **defensive-pact partners'** (the doc's friendly ports). Enemy ports never.
- **Stop**, **split**, **merge** work as for armies. A fleet can be ordered while at sea or docked, not while
  in battle or retreating.
- **Operation range**: a fleet counts **days away** from a friendly port. Docked in one it **restocks** at once
  (the count goes to 0); in a sea zone that **touches one of its friendly ports** it counts no days *(my call:
  otherwise every standing fleet on its station, the player's starting one too, would fight at half strength
  from day 61)*. Past **60 days** away its attack and defense are **halved** until it restocks. The left
  panel shows "Supplies 41 of 60 days".
- **Repair**: a docked warship below full hull, not in battle, regains **10% of its full hull a month** (a 30th
  each day) in its own country's ports, paying the matching share of its **gold cost** *(my call, as regiments
  refill)*. A ship's lost crew are refilled with it from manpower in the same share.
- **Morale** recovers **10% of its maximum a day** docked in a friendly port and **5%** at sea.
- **Upkeep**: each warship's gold upkeep a month, a 30th each day, gold line "Navy"; food upkeep from the
  national store, food line "Navy". Ships building or refitting pay none.
- A fleet left where it may no longer be (docked in a port of an alliance that ended) is moved to its home
  port at once *(my call)*.

### Admirals (10a)

Like commanders ([Phase 9's Commanders](2026-12-08-phase-9-armies-war-design.md#commanders-9a)), a list of
their own:

- **3 candidates** rolled with the game's dice on the start date and every 1 January; offense and defense each
  1-6 on the commanders' table; age 20-35; names from the advisors' lists.
- **Hire**, **assign** (one per fleet; assigning to a fleet that has one swaps them), **unassign**, **dismiss**.
- **Salary** 0.5 gold a month × (offense + defense), gold line "Admirals".
- **Bonus** +10% × offense to the fleet's attack and +10% × defense to its defense.
- Death and retirement as commanders. Standing fleets have no admirals *(my call)*.

### Home ports and replacements (10a)

- On each of the player's military ports, the player sets a **target** per ship type (0 by default). When the
  port's warships of a type fall below its target (ships sunk, scrapped or decommissioned), the port **orders a
  replacement** at its province's **shipyard**, paying as a player's order would: a galley as ordered; a
  caravel or carrack as built and then refitted there at once (gold, goods, crew and equipment at the order).
- No shipyard in the province, or not enough of a resource, and the port waits, showing why ("Replacements
  need a shipyard here", "Waiting for gold") *(my call)*. Replacements queue behind the player's own orders.

### Standing fleets (10a)

- Every country with a coast and a Trading port at the start gets a **military port and a shipyard** in its
  Trading port's province, and a **standing fleet** *(my call)*, in `scenarios/149/fleets.json`: **Leon 12
  ships, Aidmir 10, Muberk 8, Mercia 8, Seirone 4, the Kush kingdoms with a port 3, the others with a port 2**,
  about half caravels and a quarter each carracks and galleys, rounded toward caravels. The plan **measures**
  their upkeep against each country's tax and keeps it under a tenth; the scenario file is the result, edited
  by hand afterwards.
- A standing fleet holds its **station**: the first sea zone its port touches, in map order. **Other
  countries' fleets never move, build or refit** except to retreat when beaten and to sail back to their
  station once repaired and at full morale.
- The player starts with the same, and can do as they like with it.

### Naval battles (10a)

From [Navy](../../design/12-navy.md#naval-battles)'s Proposed block: the land battle's daily loop
([Phase 9's Battles](2026-12-08-phase-9-armies-war-design.md#battles-9b), with the 1/3..3 morale cap of the
battle fixes) with ships.

- A **naval battle** starts when fleets of two **hostile** sides are in one sea zone: at war, or one of them
  pirates (10b). Docked fleets never fight *(my call)*. The fleets that **arrived** attack (use **attack**);
  those already there defend (use **defense**).
- **Each day**: fleets that arrived yesterday join their side; each side rolls one die (the land table).
- **Side power** = Σ over ships of (stat × hull ÷ full hull × (1 + terrain + morale penalty)) × admiral bonus
  × range penalty × dice. Morale penalty as on land.
- **Damage**: ratio = attacker power ÷ defender power, within 1/3 and 3. The defender takes **3% of its side's
  hull × ratio**, the attacker **3% ÷ ratio** *(my call: twice land's 1.5%, so ships sink within a battle's
  length)*, with the carracks' +50% above. A day's damage goes to **one ship at a time**, the most damaged
  first, spilling to the next, so ships **sink** one by one; a ship at 0 hull sinks with its crew.
- **Morale**: max = the hull-weighted average of the ships' morale × 10; each side loses 1 × (enemy power ÷ own
  power), within 1/3..3, a day.
- **The end**: a side at 0 morale or with no ships loses. It is **sunk entirely** if beaten in the first 2
  days, under 10% of the hull it started with, or with no friendly port to reach; otherwise each fleet
  **retreats** to its nearest friendly port, can't be ordered or attacked until it docks, and starts at 0
  morale. A sunk fleet's admiral is **captured (50%) or killed (50%)** in a war, killed against pirates.
- **War**: a naval battle between the war's sides counts for **war points** as a land battle (+1 won, +3 when
  the loser was sunk entirely); captured admirals are captives as commanders are, ransomed in a peace. A peace
  ends the sides' naval battles with no result.
- A **result notice** for each naval battle the player fought: where, who won, ships sunk on both sides.
- Several fleets on one side fight as one, as armies do.

### Sea routes along real paths (10b)

- A sea route's **path** is the shortest chain of sea zones from a zone touching the player's Trading port
  province to a zone touching the partner's (by zone count, ties by map order), within one body of water. It
  is shown on the Trade routes map mode. A route that had a sea path keeps one: this changes no route's
  existence, only gives it its zones.

### Naval dominance (10b)

- The player has a **dominance** in every sea zone, 0-100, starting at **0** *(my call)*.
- **Naval power** of a set of fleets in a zone = Σ over ships of attack × terrain × hull ÷ full hull (the doc's
  formula).
- **Each day** *(my call for "grows over time")*: with the player's fleets in the zone (not retreating), its
  dominance moves **5 points** toward **100 × player power ÷ (player power + hostile power there)**; with none
  there, it falls **2 points**, or **5** with hostile ships there. So one fleet on a three-zone patrol can't
  hold all three, as the doc says, and three fleets can.
- Only the player's dominance is kept until the AI (Phase 13).
- **The Naval dominance map mode (F4)** shades each sea zone by the player's dominance (0 pale to 100 the
  player's color), land in its political colors dimmed; the tooltip of a zone gives the number and the fleets
  there.

### Operations (10b)

- An **operation** is a job given by command to **one or more fleets**: **patrol** (a list of sea zones),
  **convoy** (one of the player's sea routes), **raid** (one sea zone, in a war), and from 10c **landing
  support** (one sea zone). Assigning a fleet replaces its orders; ordering it by hand takes it off its
  operation. An operation with no fleets ends.
- **Patrol**: the zones are divided among the operation's fleets in order, as evenly as they go; each fleet
  sails among its zones, staying **10 days** in each *(my call)*, and stays put if it has one.
- **Convoy**: the fleets sail along the route's path and back; when pirates sit on the path they sail to them.
- **Raid**: at war, the fleets hold the zone; each day they take **20%** *(my call)* of the gold and food made
  that day by the enemy's land provinces touching the zone, from the enemy's stocks to the player's, as the
  gold and food lines "Raids" on both sides. The doc's raids on enemy cargo wait for the AI's own routes
  (Phase 13).
- **Help**: when a fleet of an operation enters a battle, the operation's other fleets in the same body of
  water sail to join it, then go back to their work when it ends.
- **Restocking**: a fleet on an operation sails to its nearest friendly port when its days away reach 60 less
  the days to that port, restocks, and goes back.
- Greyed reasons: "Not at war" (raid), "No sea path", "Galleys can't sail the deep sea", "No enemy shore here"
  (raid), "Not a sea route" (convoy).

### Pirates (10b)

From [Navy](../../design/12-navy.md#pirates)'s Proposed block, kept to rules that don't need an AI:

- **Pirates** are a side of their own, like rebels: no country, never at peace, hostile to the **player**.
  **Pirates and other countries' fleets ignore each other** until the AI (Phase 13) *(my call: standing fleets
  sit on every coastal zone of the Saltmere, so pirates hostile to them would spawn into battle, sink nothing,
  and wear down navies that never rebuild)*.
- **Appearing** *(my call)*: on the 1st, each sea zone on the path of one of the player's sea routes that moves
  something, where the player's dominance is below **50**, rolls a chance of **5% × (50 − dominance) ÷ 50** to
  spawn a pirate fleet there. At most **one pirate fleet per 10 zones** of a body of water, at least one (the
  Saltmere 1, Emperor's Bay 4); at most one per zone.
- **A pirate fleet**: **2-4 ships** by a die (1-2: 2, 3-4: 3, 5-6: 4), galleys in a coastal zone and caravels in
  a deep one, with morale **1.5** a ship *(my call)*. It stays in the zone where it appeared and never moves;
  it leaves (is removed) after **6 months**.
- **Sinking cargo**: every **7 days**, a pirate fleet not in battle sinks **one cargo ship per two pirate
  ships, rounded up**, on the most valuable of the player's routes whose path crosses its zone. Each sunk ship
  takes the cargo it carried: **a week of that route's value ÷ the route's need**, lost as the gold the
  player paid for goods bought, or as the goods it sold (a ledger line "Pirates" on the stock it hits) *(my
  call)*. Caravels sink before carracks. Each sinking is a notice ("Pirates sank 2 cargo ships near Grey
  Reach"), at most one a week.
- **Fighting**: pirates fight the player's fleets in their zone (the battle starts on its own); other countries'
  fleets in the zone take no part; beaten, a pirate fleet is **sunk**. Its dominance is hostile power.
- **The Pirate invasion event** ([Events](../../design/14-events-decisions.md#common-events)): a Phase 7 random
  event on the player's shore provinces, rarer than the others *(my call)*. Each protection gives **30%** to
  repel ("We repulsed the pirates!"): a fortress in the province, an army of the player there, and the player's
  dominance of 50+ in a zone it touches; otherwise the province loses gold, population and food (sizes as the
  existing events', in data).

### Landings (10c)

From [Navy](../../design/12-navy.md#landings):

- **Land** is a command for an army of the player standing in one of its own shore provinces, not in battle:
  to a **shore province** the army may enter (Phase 9's rules: own, allies', unowned, at war with) **across
  the same body of water**. It is what a right-click does when the target has **no land path**; holding
  **Shift** with the right-click chooses the sea even when one exists *(my call)*.
- **Transports**: the landing borrows **one cargo ship per 1,000 soldiers, rounded up** (a carrack counts as
  two) from the merchant fleet; refused with "Needs 6 cargo ships, 4 free" if there aren't enough. While away,
  they count as missing for the sea routes' need.
- **The path**: through sea zones from a zone the start touches to a zone the target touches, the one whose
  **weakest zone has the highest player dominance**, ties by fewest zones. Voyage days = zones × **7** (a
  caravel's pace) *(my call)*. The army is **at sea**: on no province, shown as a counter on its zone, can't be
  ordered.
- **Interception**: each day at sea in a zone with a hostile fleet (pirates, or an enemy in a war): if a fleet
  of the player is in that zone, a naval battle starts and the transports wait for it; with none, the hostile
  fleet sinks **one transport per hostile ship a day** *(my call)*, each taking **1,000 soldiers** (spread over
  the army's regiments by headcount) and the cargo ship. An army whose transports are all sunk is lost.
- **Landing**: the army arrives in the target province. A battle there that starts **on the day it lands**
  gives the landing army **−50% attack and defense** for that whole battle *(my call)*; with a fleet of the
  player on **landing support** in a zone the target touches where its **dominance is 75% or more**, **−20%**.
  **Pirate Mercenary** regiments take no landing penalty.
- **The transports return** after the landing, taking the voyage's days, then rejoin the merchant fleet.
- An army on an island beaten with no friendly province to reach by land is **annihilated** (Phase 9's rule;
  no evacuation by sea) *(my call)*.

## UI

```
Map (10a): ┌▌⚓ 6┐  fleet counter: color stripe, ship count, hull bar; white outline when selected
           └━━━━┘  - - - - ▶ [14 days]   planned path, while selected; ⚔ naval battle marker
(10b): pirate counters in black; F4 shades sea zones by the player's dominance
(10c): ▌12,000 ⛵  an army at sea, on its zone

Left panel, fleet selected (10a):          Navy panel (N) (10a, operations from 10b):
  Fleet 1 of Seirone                         MERCHANT FLEET  Cargo 14 of 16 needed · trade 88%
  In Grey Reach · sailing to Whale Road, 7 d                 Caravels 10 · Carracks 2
  Hull 140 / 160  ▬▬▬▬▬▬▬▭                   FLEETS  Fleet 1  6 ships · 88%  Patrolling Grey Reach…
  Morale 21 / 24  ▬▬▬▬▬▬▬▭                           Fleet 2  3 ships · 100%  Docked at Torvik
  Supplies 41 of 60 days                     BUILDING  Torvik: Caravel, 42 days · Galley (queued)
  ADMIRAL Wenna Holt, 31 · Off 3 Def 2       ADMIRALS  Wenna Holt · Fleet 1   [Hire an admiral…]
  SHIPS Caravel ×3 60/60 · Carrack ×1 …      OPERATIONS  Patrol: Grey Reach, Whale Road · Fleet 1
  OPERATION Patrol: Grey Reach, Whale Road               Convoy: Leon food route · Fleet 2
  COSTS Upkeep −3.0 gold, −1.1 food a month  COSTS  Navy −9.5 gold, −3.2 food · Admirals −2.5
  [Split] [Merge] [Stop] [Operation ▾]
```

- **Selecting and moving** as armies: a left-click on a fleet counter selects it into the left panel; with the
  player's fleet selected, a **right-click** on a sea zone or a friendly port orders a move; a refused one shows
  its reason by the cursor. Other countries' fleets and pirates can be selected to read them.
- **Counters** keep their size on screen at every zoom; several in one zone sit side by side. A docked fleet's
  counter sits on its port province, beside armies there. The tooltip: ships, hull, morale, admiral, what it's
  doing, supplies.
- **The left panel**: the selected fleet as drafted; the selected **naval battle** as the land battle view,
  with hull for soldiers and ships sunk.
- **The province panel** of the player's province: a **Shipyard** section (build buttons with their costs, the
  queue with Cancel) and a **Military port** section (Refit a caravel / a carrack with their costs, warships
  here N of 25, the replacement targets per type with − and + buttons, and the replacements' state).
- **The Navy panel (N)**: the merchant fleet (cargo, need, the share of trade moved), fleets with what each is
  doing (clicking selects), building and refitting, admirals (hire, assign, dismiss), operations (10b) with
  their fleets and an "End" button, costs. The N key and the bottom bar's Navy button open it (no longer
  "coming later").
- **Operations (10b)** are set from the fleet's left panel: **Operation ▾** offers Patrol, Convoy, Raid and (10c)
  Landing support, and "Join" for each existing operation. **Patrol** enters a picking mode: a left-click on a
  sea zone adds or removes it, highlighted on the map, **Done** or Esc to finish *(my call)*. **Convoy** lists
  the sea routes. **Raid** and **Landing support** take one left-click on a zone.
- **The Trade panel**: each sea route shows "Needs 3 cargo ships"; the merchant line "Cargo 14 of 16 needed:
  88% of sea trade moves" with a link to the Navy panel; the route's limit reads "Not enough cargo ships" when
  that is what bit. (10b) a route's path is drawn on the Trade routes map mode.
- **Tooltips**: gold ("Navy", "Admirals", "Merchant fleet", "Shipbuilding", "Refits", "Repairs", "Raids",
  "Pirates"), food ("Navy", "Raids"), goods ("Shipbuilding", "Pirates"), equipment ("Refits"), manpower
  ("Crews"). Every new term links to its wiki article.
- **Notices** (Phase 7's pop-ups): a naval battle's result, an admiral's death or retirement, a ship finished
  (once per shipyard per month at most), pirates sinking cargo (10b), pirates appearing on a route (10b), a
  landing made or transports lost (10c).

## Data

- `common/ships.json` *(10a)*: the three ships with their stats, costs, crew, refit, upkeep, cargo, morale and
  terrain effects; the carrack-galley rule.
- `common/navy.json` *(10a-10c)*: movement (the 50), operation range, repair, morale recovery, refit days,
  cargo per capacity, starting cargo, admirals' rolls and salary; (10a) the naval battle values (damage
  percent, annihilation, war points reuse 11's); (10b) dominance rates, patrol stay, raid share, pirate
  spawning, sizes, morale, lifetime and sinking; (10c) transports per soldiers, voyage pace, interception,
  landing penalties and the support threshold.
- `common/buildings.json`: shipyard and military port (10a).
- `scenarios/149/fleets.json` *(10a)*: standing fleets and starting cargo ships; `scenarios/149/scenario.json`:
  the starting military ports and shipyards.
- `common/events.json` *(10b)*: the Pirate invasion event.
- English text in `localization/en/`; Zod schemas in `src/data/content/`; the loader reports an unknown ship,
  sea zone, province or country by name.

## Non-goals

- **Other countries acting at sea**: building, refitting, patrolling, convoying, raiding, their own trade
  routes and dominance (Phase 13). Pirates are the only mover.
- **Research**: gunpowder ships, the military port's 50, Shipwright Guilds (Phase 11).
- **Faction systems**: Mercia's Raiders and Estrangement events and its pirate raider fleets, Sarga's Pirate
  problems event, Leon's colonial sea routes and Bond with Colonies (Phase 12).
- **Raids on enemy cargo** (no enemy cargo until Phase 13), blockades of ports, naval sieges, colonization,
  fog of war, queued waypoints, several wars at once.
- **Evacuating** a beaten army by sea, and fleets carrying armies other than through a landing.

## Anti-goals

- A sea route cut by a cargo shortfall without the panel saying how much and why.
- A cargo ship sunk, a transport lost or a pirate fleet appearing without a notice or a ledger line.
- A naval battle whose outcome the player can't explain from the battle view and its tooltips.
- Pirates that can't be found or beaten: every pirate fleet shows on the map and can be fought.
- Gold, food, goods, equipment or manpower leaving or arriving without a ledger line.
- An order that silently does nothing: every refused command says why.
- A still world that cheats: standing fleets never get what the player can't see.
- Numbers in code; strings the player reads outside localization.

## Testing

- Unit tests in `src/sim/` with the test rules for every rule above: (10a) sea zones and their kinds, port to port by sea (and overland otherwise), ship
  orders and the queue, cancelling, the merchant fleet's need and the proportional cut, starting cargo,
  refitting and decommissioning, the port's 25, paths and days (slowest ship, galleys kept out of deep zones,
  another body of water refused), docking rules, operation range, restocking and no days next to a friendly
  port, repair, upkeep lines,
  admirals, replacements, standing fleets holding station and going back, naval battles (power with each
  modifier, the carrack rule, damage to one ship at a time and sinking, morale, retreat, sunk entirely, war
  points, captured admirals, peace ending them); (10b) sea paths, dominance rising, falling and with hostile
  ships, patrols dividing zones, convoys going to pirates, raids taking gold and food on both ledgers, help,
  restocking, pirate spawning with its chances and caps, pirates ignoring other countries' fleets, pirate size, lifetime, sinking with its loss, pirates
  sunk when beaten, the Pirate invasion event's protections; (10c) transports borrowed and returned, the
  strongest-dominance path, interception with and without an escort, soldiers lost with transports, the
  landing penalty and support, Pirate Mercenaries, the right-click and Shift choice.
- **Ledgers add up**: over two years with ships building, fleets sailing, pirates sinking and landings
  sailing, every stock's month lines add up to its change, for every country.
- **Determinism**: the same seed and commands give the same pirates and battles.
- **10a's sea-zone commit** changes no number in play: the whole suite passes unchanged after it.
- Data tests: every ship's values, the starting ports and fleets, fleet upkeep against tax, the sea-zone counts.
- View and component tests for the fleet counters, the fleet and naval battle in the left panel, the Navy
  panel, the shipyard and military port sections, the Trade panel's cargo lines, the operation picker, F4.
- e2e: (10a) open a route to Dagoria and see it go by sea and need cargo ships; build a caravel at Torvik and
  see the merchant fleet grow; refit one and right-click the fleet to
  another zone; (10b) set a patrol and see dominance rise on F4; pirates sink cargo and a convoy beats them;
  (10c) land an army on Aidmir's Saltmere shore in a war.
- Performance: the base pack's year test still passes with every standing fleet, 10 player fleets on
  operations and the pirate caps full *(my call)*.

## Docs to update

12 Navy ("As built in Phase 10a/10b/10c" with the values, the Proposed blocks settled), 05 Buildings
(shipyard, military port), 09 Trade (cargo ships, sea paths, pirates), 03 Map (sea zones in the rules, the two
bodies of water), 11 Battle and War (naval battles, landings, war points at sea), 10 Units (Pirate
Mercenaries' landing), 14 Events (Pirate invasion built), 17 UI (the N panel, fleet counters, F4, the
operation picker), the roadmap (Phase 10's PRs and built dates), and the wiki articles listed in the goals.

## Left to the builder

- The state shape: where ships, fleets, the merchant fleet, operations, pirates, dominance and landings live,
  as long as it is plain data and every fleet is found by ID.
- The order of the day: where sailing, naval battles, dominance, pirates, sinking, repair and upkeep run among
  the military day's steps, as long as ledgers add up and a rule's day (the 1st, every 7 days) holds.
- How sea paths are found (a search over sea zones with days as the cost) and whether to cache them.
- How much of the naval battle reuses Phase 9's battle functions (the dice, the 1/3..3 ratio, the morale
  penalty) and how much is its own, as long as the numbers above hold.
- The counters', battle markers' and F4 shading's exact drawing within the existing palette.
