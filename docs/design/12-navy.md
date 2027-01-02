# Navy

## Requirements

- A **Military port** is needed to have a navy, and a **Shipyard** to build warships (see
  [Buildings](05-buildings.md)).
- Each military port has a **cap** on how many warships it can hold: **25**, upgradable through research to
  **50** (Naval Docks I-V, +5 a level; built in Phase 11b).

## Ships

| Ship | Role | Terrain | Notes |
|---|---|---|---|
| **Caravel** | Exploration, patrols, escort | Shore and deep sea, no penalty | Small and nimble. Protects the capital ships. Can also serve as a cargo ship. |
| **Carrack** | Capital ship | Shore and deep sea | Slow but powerful, expensive but worth it. Vulnerable to ramming and close combat, so it needs caravels alongside to reach its full potential. Can also serve as a cargo ship. |
| **Galley** | Coastal warship | **Shore only**, can't enter deep ocean | Oar-powered, mobile. Specializes in ramming and close combat. Attack bonus in shore provinces. **Warship only**, never cargo. |

> **Proposed (tuning values):**
>
> | Ship | Attack | Defense | Hull (HP) | Speed | Upkeep/month | Gold cost |
> |---|---|---|---|---|---|---|
> | Caravel | 3 | 3 | 20 | 8 | 0.5 gold, 0.2 food | 20 |
> | Carrack | 8 | 6 | 50 | 5 | 1.5 gold, 0.5 food | 60 |
> | Galley | 5 (+50% on shore) | 3 | 25 | 7 | 0.4 gold, 0.3 food | 15 |
>
> Carracks take +50% damage from galleys in close combat unless the fleet has at least one caravel per
> carrack.

Built in Phase 10a with these values (see [As built in Phase 10a](#as-built-in-phase-10a)).

## Building and maintaining ships

- The player chooses which type each shipyard builds.
- Turning a ship into a warship needs the **ship**, **manpower** for the crew, and extra **military
  equipment** to refit it and train the crew.
- Warships cost **gold and food** upkeep. Bigger ships cost more.
- **Losses aren't replaced automatically.** On a military port, you set how many of each ship type use it as
  their **home port**, and the port then trains replacements for lost ships automatically.

## Operation range

- Ships have a limited **operation range**. They must return to a friendly port to restock, which lets them
  operate farther out.

> **Proposed:** A fleet can operate for 60 days (tuning value) away from a friendly port before its attack
> and defense drop by 50%. Friendly ports include your own, and allies' ports with an alliance or defensive
> pact.

Built in Phase 10a, with no days counted in a zone touching a friendly port (see
[As built in Phase 10a](#as-built-in-phase-10a)).

## Naval power and dominance

```
naval power     = sum( attack x terrain modifier x number of ships of that type )
naval dominance = my naval power / (my naval power + enemy naval power) x 100
```

Dominance is measured per sea tile. It grows over time while you patrol a tile.

## Naval missions

| Mission | What it does |
|---|---|
| **Convoy** | Pick an existing trade route. The fleet protects cargo ships along it and engages any enemy ships or pirates it spots approaching. |
| **Patrol** | Patrol chosen shore and deep-sea tiles. Builds naval dominance over time. Automatically attacks pirates and enemy ships it spots. |
| **Maritime raid** | Attack enemy cargo ships and take their supplies. Successful raids earn **gold and food**. Raiders try to escape if the cargo has a convoy, but are forced to fight if the convoy is faster than they are. |
| **Landing support** | Needs **75%+ naval dominance** on the target province. Provides artillery support that greatly reduces the landing penalty. |

### Efficiency

- **One fleet covering a large area is inefficient.** A fleet patrolling 3 tiles visits them one at a time,
  so dominance falls on the other two until it comes back.
- **Multi-fleet operations:** you can assign several military ports to the same operation. With 3 ports on a
  3-tile patrol, each fleet takes one tile. If one finds an enemy, the other two come to help. This is more
  efficient than a single fleet.

```mermaid
flowchart LR
    subgraph Single[One fleet, 3 tiles]
        F1[Fleet] --> T1[Tile A]
        T1 --> T2[Tile B]
        T2 --> T3[Tile C]
        T3 --> T1
    end
    subgraph Multi[Three fleets, 3 tiles]
        P1[Fleet 1] --> A[Tile A]
        P2[Fleet 2] --> B[Tile B]
        P3[Fleet 3] --> C[Tile C]
        B -. enemy spotted, others come to help .-> A
        B -.-> C
    end
```

## Naval battles

> **Proposed:** Naval battles use the same daily loop as land battles (see
> [Battle and War](11-battle-and-war.md#the-daily-loop)): daily dice, power from ship attack and defense,
> **hull** in place of headcount, and a morale bar. Terrain modifiers: galleys get +50% on shore tiles, and
> carracks get +10% in deep sea. A sunk ship is gone and must be rebuilt.

Built in Phase 10a (see [As built in Phase 10a](#as-built-in-phase-10a)).

## Landings

- You can send troops to a chosen enemy province. They automatically follow the path with the **strongest
  naval dominance**. If that path lacks enough dominance, enemy fleets may attack the transports.
- Landing troops suffer **-50% attack and defense**.
- **Landing support** reduces this penalty to as little as **-20%**.
- **Pirate Mercenaries** (Mercia) have a landing bonus and can land on any enemy shore.

```mermaid
flowchart TD
    Order[Order landing on enemy province] --> Path[Route follows strongest naval dominance]
    Path --> Safe{Enough dominance along the path?}
    Safe -- no --> Intercept[Enemy fleet may attack the transports]
    Safe -- yes --> Land[Troops land]
    Intercept --> Land
    Land --> Support{Landing support at 75%+ dominance?}
    Support -- yes --> Pen20[Landing penalty down to -20%]
    Support -- no --> Pen50[Landing penalty -50%]
```

Built in Phase 10c (see [As built in Phase 10c](#as-built-in-phase-10c)).

## Upgrades

- Ships are upgraded through **research**.
- One research gives ships **gunpowder weapons**. This greatly improves the attack of caravels and carracks,
  and gives galleys some attack bonus, but makes refitting and upkeep more expensive.
- After the gunpowder upgrade, **caravels become stronger than galleys**, which makes galleys mostly
  obsolete. Before it, galleys are a cheap but effective coastal defense.
- Built in Phase 11b: Gunpowder Weapons gives caravel attack +150%, carrack +100% and galley +20%, warship
  upkeep +25% and refit equipment +50%; Naval Gunnery I-III adds +10% to each type's attack. Ship research counts
  only when attacking, and pirates have none (see [Research](13-research.md#as-built-in-phase-11b)).

## Admirals

- Admirals work like army commanders: a random **1-6** stat (see [Units](10-units.md#commanders)), giving
  attack and defense bonuses, with a salary.

## Pirates

Pirates are a non-country force. Pirate fleets spawn in sea areas with low naval dominance, raid cargo, and
the "Pirate invasion" event lands them on unprotected shores (see [Events](14-events-decisions.md#random-events)).
Built in Phase 10b; see [As built in Phase 10b](#as-built-in-phase-10b).

> **Proposed:** Mercia's raider fleets are pirates in disguise (with Mercia's faction events; the Raiders event is
> built in Phase 12a, see [Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-12a)).

## As built in Phase 10a

Built 2026-12-09. Tuning values in `common/ships.json` and `common/navy.json`; the shipyard and military port in
`common/buildings.json`; standing fleets in `scenarios/149/fleets.json`. This settles the Proposed blocks above
for ships, operation range and naval battles; dominance, missions, pirates and landings are Phases 10b and 10c.

- **Ships:** every country builds the same three. Caravel 3/3, hull 20, speed 8, morale 2, 20 gold + 10 goods,
  90 days, crew 100, refit 5 equipment, 0.5 gold + 0.2 food a month as a warship, 0.1 gold and 1 cargo as cargo.
  Carrack 8/6, hull 50, speed 5, morale 3, 60 + 30, 180 days, crew 250, 15 equipment, 1.5 + 0.5, cargo 0.3 gold
  and 2 cargo. Galley 5/3, hull 25, speed 7, morale 2, 15 + 8, 60 days, crew 200, 5 equipment, 0.4 + 0.3,
  warship only. Galleys +50% attack in coastal zones and kept out of deep ones; carracks +10% attack and defense
  in deep zones; a side's carracks take +50% damage × the enemy's galley share unless it has a caravel per
  carrack.
- **Building:** a command at the player's shipyard (not in revolt or occupied), paid at once, one ship at a time
  per shipyard. Cancelling refunds a queued order in full and the one in work by its days left. Caravels and
  carracks join the merchant fleet; a galley needs a military port in the province, pays crew and equipment at
  the order, and docks there.
- **Refit:** at the player's military port, a cargo caravel or carrack for its crew and equipment (no gold),
  30 days, then docks there. **Decommission** returns a warship in a friendly port to cargo, and **scrap**
  removes one; both give back crew × hull ÷ full hull, not the equipment. Both are buttons on the fleet panel's ship rows and take the type's most damaged ship.
- **Merchant fleet:** cargo = caravels + 2 × carracks; a sea route needs ⌈capacity ÷ 5 gold⌉ cargo (10 gold
  since Phase 20a, before Trade Contracts), at least 1;
  below the total need every sea route moves cargo ÷ need. Every country with a trading port starts with 4 cargo
  caravels. Upkeep is the gold line "Merchant fleet".
- **Fleets:** move along the fastest path, ⌈50 ÷ the slowest ship's speed⌉ days a zone; another body of water
  is refused ("No sea path"), deep zones with a galley ("Galleys can't sail the deep sea"). Fleets dock in the
  country's own military ports and its allies' and defensive-pact partners'. Stop, split (alternate ships by
  type), merge (idle fleets in the same place) and Set home port (a docked fleet, the player's own port).
- **Range:** past 60 days away from a friendly port, attack and defense × 0.5; docked restocks at once, and a
  zone touching a friendly port counts no days.
- **Repair:** docked in its own country's port, 10% of full hull a month for that share of the gold cost and
  crew (gold line "Repairs"); a day that can't be paid in full mends nothing. Morale recovers 10% a day docked
  in a friendly port, 5% at sea. Upkeep a 30th a day (gold and food lines "Navy"); the food is eaten with the people's and soldiers', and a short store is shared by all three in proportion. A fleet docked where it no
  longer may sails to its home port, or puts out to sea if there is none to reach.
- **Home ports:** each warship calls a military port home (25 at most), counted only for the port's owner; the player sets a target per type, and
  the port orders replacements at its province's shipyard behind the player's own orders, waiting with a reason
  when it can't.
- **Admirals:** 3 candidates on the start date and every 1 January, offense and defense 1-6 as commanders, age
  20-35; salary 0.5 gold a month a point; the side's best admiral gives +10% a point of offense (attacking) or
  defense (defending). Standing fleets have none.
- **Standing fleets:** 19 countries; each holds its station, the first sea zone its port touches, and never builds
  or refits. Leon 12 ships, Aidmir 10, Muberk 8, Seirone 4, the Kush ports 3, the others 1-3. Mercia (3),
  Seirone (3 caravels, 1 galley) and the White Mountain (1) were shrunk toward caravels to keep fleet upkeep
  under a tenth of tax.
- **Naval battles:** between fleets at war in one sea zone, never docked. Arrivals attack. Power = Σ stat × hull
  ÷ full × (1 + terrain + morale penalty) × best admiral × range × the die. Damage is 3% of the side's current
  hull × the ratio (defender) or ÷ it (attacker), held to 1/3..3, the carracks' +50% on top, dealt to the most
  damaged ship first. Morale maximum = the hull-weighted ship morale × 10, for the whole side however many fleets it has (each fleet keeps the same share of its own); drain 1 × the power ratio, held to
  1/3..3. Beaten within 2 days, below 10% of starting hull or with no friendly port to reach: sunk entirely;
  otherwise each fleet retreats to its nearest friendly port at 0 morale. War points +1, or +3 for a sunk side;
  a sunk fleet's admiral on the attackers' side is captured (50%) or killed, on the defenders' side killed. A
  peace ends naval battles with no result.

## As built in Phase 10b

Built 2026-12-10. Tuning values in `common/navy.json` (`operations`, `pirates`, `dominance`); the Pirate
invasion in `common/events/kingdom.json`. This settles the sections above on dominance, missions (but landing
support, Phase 10c) and pirates.

- **Sea routes:** a sea route sails from the owner's trading port through the fewest sea zones of one body of
  water to the partner's, found breadth-first in map order; the Trade routes map mode draws it port, zones, port.
- **Dominance:** the player's only, per sea zone, 0-100. Each day, where the player has fleets at sea (not
  retreating), it moves 5 points toward 100 × own ÷ (own + hostile), power being Σ ship attack × (1 + the zone's
  terrain attack) × hull ÷ full; elsewhere it falls 2 a day, or 5 with hostile ships there. Hostile: at war, or
  pirates. The Naval dominance map mode (F4) shades each zone from pale sea to the player's color and dims land;
  hovering a zone gives the dominance and the fleets there.
- **Operations:** patrol (zones picked on the map), convoy (one of the player's sea routes) and raid (one zone
  touching an enemy's shore, in a war), from the fleet panel's Operation menu; several fleets may share one
  (Join). A patrol's zones are shared out in contiguous runs, and each fleet stays 10 days a zone. A convoy sails
  its route out and back, heading first for pirates on it. A raid holds its zone and each day takes 20% of the
  enemy shore provinces' tax and corruption (gold) and farming (food), capped at the enemy's stock (the Raids
  lines). Every fleet on an operation sails to a fellow fleet's battle, and restocks at the nearest friendly port
  when its supplies would run out on the way home, waiting there for full morale. Any other order takes a fleet
  off its operation; an operation ends with its last fleet, when its route stops or no longer sails, or when a
  raid has no enemy shore. The Navy panel lists operations with End.
- **Pirates:** on each 1st, each zone of the player's moving sea routes rolls 5% for a pirate fleet where the
  player's dominance is below 50: at most one a zone and one per 10 zones of a body of water (at least one), 2-4
  ships by a die, galleys in coastal zones and caravels in deep ones, at 1.5 × morale, leaving after 6 months.
  They fight only the player, are never given a retreat port (beaten, they are sunk), and every 7 days each
  pirate fleet not in battle sinks one cargo ship per 2 of its ships, rounded up, caravels first, from the most
  valuable route crossing its zone: a week of the route's capacity ÷ need × the ship's cargo, as gold on a buy
  route and as the good on a sell route (the Pirates lines). Notices: pirates appeared, and the week's ships
  sunk. Counters carry a black stripe and read "Pirates".
- **Pirate invasion:** a province event on the player's shore provinces, weight 2, cooldown 24 months, one
  option. Each protection (a fortress there, an army of the player there, dominance 50+ in a zone it touches)
  gives 30% to repel them; otherwise a month of tax, 30 days of the province's food and 3% of its people.

## As built in Phase 10c

Built 2026-12-10. Tuning values in `common/navy.json` (`landings`); Pirate Mercenaries' `landsFreely` in
`common/units.json`. This settles the Landings section above and landing support.

- **Landing:** a command for the player's army on a friendly shore (a province a sea zone touches: its own, an
  ally's or unowned, never an enemy's),
  not in battle, retreating or at sea, to a shore province it may enter (own, allies', unowned, at war with) other
  than where it stands. A right-click lands when no land path reaches the province, and Shift with the
  right-click always lands. Refused: "Start from your own or an ally's shore", "Not a shore", a closed province, "No sea path"
  (no path through one body of water), "Needs 6 cargo ships, 4 free".
- **Transports:** ⌈soldiers ÷ 1,000⌉ cargo, at least 1, borrowed from the merchant fleet, caravels first, then
  carracks at 2 cargo each. While away they are missing from the merchant fleet (the sea routes' share falls); the
  Navy panel says "3 away as transports".
- **Path and voyage:** from a zone the start touches to one the target touches, the path whose weakest zone has
  the player's highest dominance, ties by fewest zones. The army stands on the voyage's zone, 7 days a zone, can't
  be ordered ("At sea"), doesn't march and takes no attrition. Its counter carries a ⛵ and its panel reads "At
  sea near Whale Road · landing at Quinara in 9 days".
- **Interception:** each day, in a zone with a naval battle, or with a hostile fleet (pirates, or an enemy at war)
  and one of the player's, the transports wait. With hostile fleets at sea there (not retreating, not in battle)
  and none of the player's, each hostile ship sinks 1 transport a day, caravels first; each cargo sunk takes 1,000
  soldiers, spread over the regiments by headcount. With every transport sunk the army is lost at sea and its
  commander killed. Notices: transports sunk, an army lost at sea.
- **Coming ashore:** after the last zone the army stands in the target, or in its nearest own province if it may
  no longer enter it; a notice says it landed. The transports still afloat sail home and rejoin the merchant fleet
  as many days after the landing as the voyage took.
- **Landing penalty:** an army that starts or joins a battle on the day it lands fights that battle at −50% power
  for each of its regiments, −20% when a fleet of the player on landing support stands at sea, not retreating, in
  a zone the target touches where the player's dominance is 75 or more. Pirate Mercenary regiments take none.
  The battle's power tooltip shows "Landing -50%".
- **Landing support:** an operation from the fleet panel's Operation menu: one sea zone touching land, picked with
  one click ("Landing support: pick a sea zone"); the fleet sails there and holds it ("Supporting landings in
  Whale Road"), like a raid, but in war or peace.
- **Stranded armies** (built 2027-01-01): a peace can leave an army in an ally's country with no land path home. It
  sails home from a shore there. An army is stranded when, over land it may enter, it reaches neither its
  country's land, nor an enemy at war (or land one holds), nor a friendly shore on the same water as one of its
  country's, for which its country needs at least one cargo ship, counting those away at sea. A stranded army not
  in battle or retreating goes straight to its nearest own province that day (here, and when a peace sends armies
  home, never one cut off from the capital by land and sea), and a notice tells the player. This
  holds for every country (`src/sim/stranded.ts`).

## As built in Phase 12a

Built 2026-12-11. Tuning values in `common/factions.json` (`raidsAtPeace`, `peaceRaidRelation`).

- **Peacetime raids:** a raid operation needs an enemy at war, except for a country of a faction listed in
  `raidsAtPeace` (Mercia). Its raid may target the shore of any country it has no treaty with, other than an embassy, at war
  or at peace. It takes gold and food as in a war's raid.
- **The cost:** each month a fleet raids at peace, relations with each victim fall by 2 (`peaceRaidRelation`).
  The operation's note in the Navy panel says so.
- **Council power:** each raid that took something in a month gives Mercia's Merchant Council +1 (see
  [Faction Mechanics](15-faction-mechanics.md#mercia-merchant-council-power)).
- Other countries' raids are unchanged: they still need a war.


## As built in Phase 13c

Built 2026-12-16. The navy's rules now hold for every country, not the player alone. The AI that runs other
countries' fleets is in [AI](16-ai.md#as-built-in-phase-13c).

- **Dominance for every country.** Each country keeps its own dominance in every zone where it has sailed,
  by the 10a rule; hostile means at war with it, or pirates. A zone it holds at 0 is dropped, so the record
  stays small. Landings, landing support, convoys, the colonial link, tasks and the pirate invasion's
  protection each read their own country's dominance. The map mode and the zone tooltip show the player's.
- **Pirates on every country's routes.** Pirates may appear in any zone crossed by any country's running sea
  route. A zone crossed by several countries' routes rolls by the **highest** dominance among them, so a
  zone anyone patrols draws fewer. The caps (one fleet a zone, one per 10 zones of a body of water) are
  unchanged. Pirates fight every country's fleets and sink the cargo of the route's owner, whoever it is. The
  player hears only of pirates on their own routes and of their own lost cargo.
- **Admirals and replacements for every country.** Every country with land gets three admiral candidates
  each year (the player's rolled first, so the player's candidates are as before). Every country's ports order
  replacements up to their targets. A port that changes hands drops its targets and their wait: the new
  owner never inherits the old owner's orders.
- **Stations with the AI on.** With the AI on, an AI country's fleet is no longer sailed back to its station
  when idle: the AI places its fleets. With the AI off, stations hold as before.
- **Raids in the world log.** A raid is logged once for each victim, on the day it first takes something
  from them. It is news by the world log's rule (a notice when it touches the player); the player's own raids
  are logged without a notice.

## As built in Phase 16b

Built 2026-12-19, from [Update 1](20-update-1.md#navy). The ships are in `common/ships.json`, the Galleons
project in `common/research.json`.

- **The Galleon**, a fourth ship type after the galley: attack 8, defense 4, hull 35, speed 6, morale 3; 40 gold,
  20 goods and 120 days; crew 200 and 10 equipment to refit; upkeep 1 gold and 0.4 food a month as a warship,
  0.2 gold as cargo (its gold cost ÷ 200, as for caravels and carracks); 1 cargo; sails deep water. It is built
  as a cargo ship and refitted as a warship, like a caravel or carrack.
- **Built-in gunpowder:** a ship may carry `attackPercent` in its data, added to its research when it attacks in
  a naval battle, for every owner, pirates included. The Galleon's +100% matches a carrack after Gunpowder
  Weapons, which doesn't arm the Galleon further. Naval Gunnery adds +10% a level to it as to every type.
  Naval dominance counts no research, so a Galleon counts its base 8 there.
- **The carrack rule** counts carracks only: a Galleon neither takes the extra damage nor counts as a caravel.
- **Unlocked by research:** a ship may name an `unlock`. Without it, building one and raising its replacement
  target above 0 are refused with "Needs the Galleons research" (the first project granting it), and a port's
  replacements of that type wait with "Waiting for research" (a port taken by a country without it, too).
  Refitting, decommissioning and Galleons you already have need no research.
- **Cargo order:** a landing borrows caravels, then carracks, then Galleons; sunk transports and pirates take
  them in the same order, so the Galleons, the ships worth refitting, go last.
- **Repair costs equipment:** a docked ship pays one equipment for each 5 hull it mends, with its share of gold
  and crew, all or nothing for each ship each day (a day it can't pay all three, that ship waits). The
  equipment tooltip shows it as Repairs.
- The AI's Galleons are in [AI](16-ai.md#as-built-in-phase-16b).

## As built in Phase 18a

Built 2026-12-21 (the [play-test revisions](../superpowers/specs/2026-12-21-phase-18-playtest-revisions-design.md)).
The fleet panel shows **Attack** and **Defense** above its ships, each with its lines, by the naval battle's own
arithmetic (`fleetPower` beside `navalSidePower`): the ships' stat × hull share, the attack research, the range
factor and the fleet's own admiral last. The waters, morale and the die are battle-only. Each ship row adds the
type's own "Attack 8 · Defense 6". The naval battle panel lists each side's power factors under its power, as on
land (see [Battle and War](11-battle-and-war.md#as-built-in-phase-18a)).

## As built in Phase 20b

A sea route may land at a trading port in a third country and go on overland (see
[Trade](09-trade.md#as-built-in-phase-20b-first-part)). It needs cargo ships, meets pirates and can be convoyed like any
other, over the zones to its landing port. AI countries with a shipyard now build the caravels their sea routes need (see
[AI](16-ai.md#as-built-in-phase-20b-first-part)); before, they never did, and hardly any sea route ran.

A middleman route (see [Trade](09-trade.md#as-built-in-phase-20b-second-part-middlemen)) needs cargo ships for each end
that goes by sea: at a full relationship 3 with one end at sea, 6 with both. Pirates meet it in the zones to either end.
One convoy guards both, and its orders name them: "Convoy Leon → Dagoria".
