# Units

## Unit stats

| Stat | Meaning |
|---|---|
| **Attack** | How much damage the unit deals. Some units get terrain bonuses or penalties. |
| **Defense** | How much damage the unit absorbs. |
| **Headcount** | Number of soldiers in the unit. Works as HP. Lost headcount refills slowly, and only in friendly territory. |
| **Mobility** | Movement speed. Some terrains slow units down. |
| **Morale** *(Proposed)* | Maximum size of the unit's share of the army's morale bar (see [Battle and War](11-battle-and-war.md#morale)). |

When **attacking**, an army uses its units' **attack**. When **defending**, it uses **defense**.

> **Proposed:** A unit is a **regiment of 1,000 soldiers** at full headcount. An **army** is a group of
> regiments in one province. Armies merge when moved into the same province and merged by the player.

## Unit roster

### Base units

Cheap, untrained units used to fill numbers or as a meat shield. No military equipment needed. Each
faction's version has slightly different modifiers.

| Unit | Factions | Notes |
|---|---|---|
| **Slave Infantry** | Aidmir, Kush | Cheapest and weakest. Limited by the slave pool. Suffers heavily from morale damage. Built in 12b: 1,000 slaves from the province instead of manpower; in Aidmir, -2 legitimacy in its region. |
| **Conscripts** | Muberk | Weak but usable. Good value for the price. |
| **Levy Farmers** | Leon, Mercia | Weak but usable. More expensive than the two above. |
| **Militia** | Seirone | Strongest base unit, but the most expensive. |

### Light infantry

Lightly armed, trained troops. Mobile and versatile.

| Unit | Factions | Strong vs | Weak vs |
|---|---|---|---|
| **Pikemen** | Leon, Seirone | Cavalry. An all-rounder, but slow. | — |
| **Footman** | Mercia, Kush | Other infantry. Mobile, with sword and shield. | Shock cavalry |
| **Auxiliary archers** | All | Gives the army an attack bonus | — |
| **Auxiliary engineers** | All | Gives the army a mobility bonus and a resource bonus (less food, and less coal for Seirone) | — |
| **Auxiliary Artillery** | All | Gives a siege bonus and deals morale damage | Cavalry *(Proposed)* |

### Heavy infantry

Heavily armed, trained elite infantry. Slower, but better at both defense and offense. More expensive, and
needs military equipment.

| Unit | Factions | Strong vs | Weak vs |
|---|---|---|---|
| **Heavy Pikemen** | Leon, Seirone | All cavalry. Properly armed all-rounder. | — |
| **Legionary** | Seirone, Muberk | Light infantry. Versatile and more resilient to cavalry. | — |
| **Halberdiers** | Muberk | Heavily armored units of any kind. The most mobile heavy infantry. | — |
| **Arquebusiers** | Seirone, Muberk, Leon | All unit types. More mobile than Pikemen or Legionaries, but more expensive. | Defense penalty vs cavalry |

### Light cavalry

Lightly armed cavalry built for mobility.

| Unit | Factions | Strong vs | Notes |
|---|---|---|---|
| **Scouts** | Aidmir, Kush, Mercia | — | One of the most mobile units in the game |
| **Pistolier** | Leon | Light infantry | Armed with pistols. Hit-and-run specialist. |
| **Dagorian Nomads** | Seirone (mercenary) | Light infantry | Extremely mobile horse archers. Bonus in cold regions. |

### Heavy cavalry

Heavily armed elite cavalry. Better at defense and offense at the cost of mobility. Usually the most expensive
unit type. **Attack bonus on plains, penalties in mountains.**

| Unit | Factions | Strong vs | Notes |
|---|---|---|---|
| **Imperial Knights** | Aidmir | Every unit type, including other cavalry | Shock cavalry |
| **Knights of the White Mountain** | Seirone (from the federation) | Every unit type | Shock cavalry. Very expensive. |
| **Questing Knights** | Aidmir | — | Defense over offense. More resilient to pikemen than other cavalry. |
| **Knights of the Realm** | Leon, Mercia | — | Balanced. Sword and shield. |
| **Cataphracts** | Muberk, Kush | — | Lighter shock cavalry. More mobile, smaller terrain penalties. |

### Special units

Unique to one faction.

| Unit | Faction | Class | Description |
|---|---|---|---|
| **Eccitian Legionary** | Aidmir | Heavy infantry, mercenary | Better than other Legionaries but more expensive to keep. Recruitable only while Aidmir keeps good legitimacy in Eccitia. Strong against almost everything except Battle Engines and War Elephants. Penalties in cold regions. |
| **Battle Engines** | Seirone | Counts as shock cavalry | Steam war machines. Strong against all unit types. Their charge deals extra morale damage. They need a coal mine or a coal supply depot in the region, or they suffer heavy mobility penalties. An upgrade lets them serve as siege artillery. |
| **Rangers** | Seirone | Light infantry | Mountain specialists with good mobility. Base stats are no better than normal light infantry, but they get a huge bonus in mountains. Cheap in resources but slow to train. |
| **Hussar** | Leon | Light cavalry | Armed with lances. No terrain penalties, great mobility, better armored than normal light cavalry. Strong against siege and artillery units, weak against pikemen and heavy cavalry. |
| **Pirate Mercenary** | Mercia | Light infantry, mercenary | Wild card. Can land on any enemy shore and fight. No stronger than a Footman, but gets a landing bonus: built in Phase 10c as no landing penalty (`landsFreely`; see [Navy](12-navy.md#as-built-in-phase-10c)). Contract lasts **6 months** and cannot be extended. |
| **War Elephants** | Kush | Super-heavy shock cavalry | Strong against every unit type. Slower than normal cavalry. Bonus in jungle. Their charge deals extra morale damage. More expensive than heavy cavalry and uses more resources to maintain. |
| **Battlemages** | Kush | Heavy infantry | Use Greek fire. Decent armor and attack, not very mobile. The only infantry that deals morale damage. Very strong against light infantry, especially base units. |
| **Siege Artillery** | Muberk | Auxiliary | Massive siege cannon. Huge morale damage, strong against fortified positions and all infantry, weak against cavalry. More expensive than Auxiliary Artillery. Needs an active trade route with a Kush kingdom (gunpowder) to recruit or refit. |

### Rosters by faction

| Faction | Base | Light infantry | Heavy infantry | Light cavalry | Heavy cavalry | Special |
|---|---|---|---|---|---|---|
| Seirone | Militia | Pikemen, Auxiliaries | Heavy Pikemen, Legionary, Arquebusiers | Dagorian Nomads | Knights of the White Mountain | Battle Engines, Rangers |
| Aidmir | Slave Infantry | Auxiliaries | — | Scouts | Imperial Knights, Questing Knights | Eccitian Legionary |
| Leon | Levy Farmers | Pikemen, Auxiliaries | Heavy Pikemen, Arquebusiers | Pistolier | Knights of the Realm | Hussar |
| Mercia | Levy Farmers | Footman, Auxiliaries | — | Scouts | Knights of the Realm | Pirate Mercenary |
| Muberk | Conscripts | Auxiliaries | Legionary, Halberdiers, Arquebusiers | — | Cataphracts | Siege Artillery |
| Kush | Slave Infantry | Footman, Auxiliaries | — | Scouts | Cataphracts | War Elephants, Battlemages |

Seirone can recruit Dagorian Nomads and Knights of the White Mountain only while it is in the Northern
Federation and its Federation Dominance is at least 30. If it leaves the federation, it loses them (see
[Faction Mechanics](15-faction-mechanics.md#seirone)). Built in Phase 12c with 12b's unit gate
(`gate: { meter: 'federationDominance', atLeast: 30 }` in `units.json`): below 30, or with the meter gone
after leaving, hiring and recruiting are refused with the reason.

## Starting stats

> **Proposed (all tuning values):** The notes give only one example: Rangers with 6 attack and 4 defense,
> and Slave Infantry with 1 and 1. The rest is a starting point for balancing.

| Tier | Attack | Defense | Mobility | Morale | Gold cost | Equipment | Upkeep/month | Train time |
|---|---|---|---|---|---|---|---|---|
| Base (Slave Infantry 1/1 up to Militia 3/3) | 1-3 | 1-3 | 4 | 1 | 5-15 | 0 | 0.1-0.3 | 1 month |
| Light infantry | 6 | 4 | 5 | 2 | 20 | 0 | 0.5 | 3 months |
| Auxiliary | 2 | 2 | 4 | 1.5 | 25 | 5 | 0.6 | 3 months |
| Heavy infantry | 8 | 8 | 3 | 3 | 40 | 15 | 1.0 | 6 months |
| Light cavalry | 5 | 3 | 8 | 2 | 35 | 0 | 0.8 | 4 months |
| Heavy cavalry | 10 | 7 | 5 | 3 | 60 | 25 | 1.5 | 8 months |
| Special | per unit, about 10-20% stronger than its class (except Rangers, whose strength is the mountain bonus) | | | | | | | |

- Rangers: 6 / 4, mobility 6, train time 12 months.
- "Strong vs X": +25% attack, scaled by how much of the enemy army is type X.
- "Weak vs X": -25% defense, scaled the same way.
- Elite units (heavy infantry, heavy cavalry, Halberdiers, special units) take **half** morale damage. Base
  units take **double**.

## Morale damage

Morale damage is a **negative modifier** that lowers the target's attack and defense, and drains its army's
morale bar faster (see [Battle and War](11-battle-and-war.md#morale)).

- **Causes:** artillery attacks (Auxiliary Artillery, Siege Artillery, upgraded Battle Engines), cavalry
  charges (all shock cavalry, Battle Engines, War Elephants extra), and Battlemages.
- **Base units** such as Slave Infantry suffer heavily. **Elite units** such as Halberdiers and heavy
  cavalry resist it and take a smaller penalty.

## Terrain modifiers

| Terrain | Effect (from the notes) | Proposed values (tuning) |
|---|---|---|
| Plains | Most units: none. Shock cavalry: bonus. | Shock cavalry +25% attack |
| Mountains | Most heavy cavalry: high attack and mobility penalties. Most units: moderate to light penalties. Rangers: huge attack and defense bonus. | Heavy cavalry -50% attack and mobility. Other units -10% to -25%. Slave Infantry -10%. Rangers +100% attack and defense. |
| Hills *(Proposed, added 2026-12-02)* | A milder mountains. | Half the mountain penalties and bonuses. |
| Forest | Most cavalry and heavy infantry: high penalties. Light infantry: negligible. | Cavalry and heavy infantry -40%. Light infantry -5%. |
| Shore | Most units: none. Pirate Mercenaries: attack bonus. | Pirate Mercenary +50% attack |
| Cold area | Dagorian Nomads: bonus. Eccitian Legionary: heavy attack and defense penalty. | Dagorian +25%. Eccitian -40%. |
| Desert | Every unit: big attack, defense and mobility penalties. | All -30% attack, defense and mobility |
| Jungle | Like forest. War Elephants: bonus. | Like forest. War Elephants +25%. |
| Muddy | Cavalry: severe penalties. Heavy infantry: moderate. Light infantry: negligible. | Cavalry -50%. Heavy infantry -25%. Light infantry -5%. |

- **Hussars** ignore terrain penalties. **Cataphracts** take smaller terrain penalties than other cavalry *(Proposed: half)*.
- Infrastructure adds mobility (+5% per level above 1).

## Commanders

- A commander has an **offense** stat and a **defense** stat, each from **1 to 6**.
- When recruiting, you choose from **3 candidates**.
- Each stat point is worth **10%**: a 1/1 commander gives +10% attack and +10% defense, and a 6/6 commander
  gives +60% and +60%. With **no commander**, the multiplier is 1.
- Commanders need a **salary**, and better commanders cost more.
- New commanders are **20-35 years old**. They can die of sickness, die in battle, or retire of old age. When
  that happens, the salary stops and the bonus disappears until a new commander is assigned.
- A commander whose army is annihilated is **captured or killed**. See
  [Battle and War](11-battle-and-war.md#captured-commanders).

> **Proposed:** Salary = 0.5 gold per month x (offense + defense), tuning value. One commander per army.
> Retirement chance rises after age 55.

## Mercenaries

- Mercenary units need **only gold** to hire. They fight for **1 year**.
- They usually cost more than normal units of the same kind.
- A contract can be extended up to **3 years** in total, paying again for each extension.
- **Pirate Mercenaries** are an exception: their contract is **6 months** and can't be extended.
- Mercenary types: Eccitian Legionary (Aidmir), Dagorian Nomads (Seirone), Pirate Mercenary (Mercia).

> **Proposed:** Mercenaries don't use manpower. When the contract ends without an extension, the unit
> disbands.

## As built in Phase 9a

Built 2026-12-08. Units, classes and terrain in `common/units.json`; rosters in `common/rosters.json`; tuning
values in `common/military.json`; standing armies in `scenarios/149/armies.json`.

- **Units and rosters** are data: each unit has a class (its stats, cost, upkeep and training months), tags
  (infantry, cavalry, armored, pike and so on), what it is strong and weak against, terrain effects (the first
  matching rule wins), and special units +15% attack and defense for +20% cost. Every country names its
  roster; the minor roster serves the countries that aren't playable.
- **Regiments** are 1,000 soldiers. **Recruiting** (a command, in an owned province not in revolt) pays the
  unit's gold, its equipment and 1,000 manpower at once and trains for its months x 30 days, less 20% with a
  barrack (infantry) or stable (cavalry). Training can be cancelled for a full refund. A trained regiment
  joins the country's idle army in the province or forms a new one at full morale.
- **Armies** are named by the lowest free number. **Move** follows the fastest land path over own, allied
  and unowned land; a step takes ceil(50 x terrain cost ÷ mobility) days, mobility being the slowest
  regiment's after terrain, x (1 + engineers up to 25% + 5% per infrastructure level above 1), less 5% per
  10% of last month's food short, never under 0.1. **Stop** finishes the current step; **merge** takes in the
  other idle armies there; **split** halves the regiments, alternating by unit; **disband** returns the
  soldiers to the manpower pool. An army where it may no longer stand goes to the nearest own province.
- **Supply, attrition, upkeep, food and refill** as in [Battle and War](11-battle-and-war.md) and the Phase 9
  spec: a supply limit of 5 + infrastructure (x2 at home, x½ in desert and in cold winters), 1% a month
  per 10% over, plus 1% in desert and 1% per 10% food short; upkeep a 30th a day (line Armies); soldiers eat
  0.15 food a day per 5,000, less engineers' saving up to 50% (food line Armies); a regiment at home refills
  10% a month from manpower and equipment; morale recovers 10% a day at home or allied, 5% elsewhere.
- **Commanders** as above, with the proposed salary (0.5 gold a month x (offense + defense)); offense and
  defense roll 1-6 (25, 25, 20, 15, 10, 5%); each birthday a commander dies with 2% (+1% a year after 50) or
  retires with 10% after 55. Only the player hires; standing armies have none. Their bonus applies from 9b.
- **Mercenaries** are hired in the capital for 1.5x gold and paid 1.5x upkeep, ready at once; hiring and
  extending show as the gold line Mercenaries. A notice comes 30 days before a contract ends. They don't
  refill.
- **Standing armies:** every country starts with its starting manpower ÷ 10,000 regiments (at least 2),
  about half base units, the rest its cheapest plain unit, and a heavy cavalry per 10 regiments: the capital's
  army up to its supply limit, the rest in its cities (infrastructure 3 or more), then by population, one
  army per province, each within January's supply limit.
- Battles, morale damage, matchups, terrain in combat and the commanders' bonus were built in Phase 9b (see
  [Battle and War](11-battle-and-war.md#as-built-in-phase-9b)).
- Sieges, war and peace were built in Phase 9c (see
  [Battle and War](11-battle-and-war.md#as-built-in-phase-9c)).
- Not yet: the AI's own recruiting (Phase 13); Federation Dominance, legitimacy and slaves for the units that need them
  (Phase 12).


## As built in Phase 16a

Built 2026-12-19 (Update 1's [unit stats and rosters](20-update-1.md#unit-stats)).

- **Unit stats** as Update 1's table: Pikemen 5 / 5, Heavy Pikemen 6 / 10, Arquebusiers 10 / 6, Scouts and
  Dagorian Nomads 5 / 4, Pistolier 6 / 3, Questing Knights 8 / 9, Knights of the Realm 9 / 8, Cataphracts 9 / 6
  for 50 gold with their halved terrain penalties. The rest are unchanged.
- **Shapes.** A unit may carry `shape` (`aggressive`, `defensive` or `balanced`), shown as its own line in the
  recruit tooltip ("Defensive", key `unitShape.<shape>.name`) and in the wiki. It changes no rule; a unit without
  one shows none. Pikemen and Heavy Pikemen and Questing Knights are defensive; Legionary, Halberdiers and Knights
  of the Realm balanced; Arquebusiers, Pistolier, Imperial Knights, Knights of the White Mountain and Cataphracts
  aggressive.
- **Rosters extend the minor roster.** A roster may name `extends: "minor"`: its units are that roster's
  followed by its own, one level only (a roster extending one that extends is a load problem). Seven rosters do:
  the Order of the White Mountain (Knights of the White Mountain), the Black Forest (Forest Rangers), Eccitia
  (Eccitian Legionary), Dagoria (Dagorian Nomads, Scouts), the Steppe (Cataphracts, Scouts), Ipiron and Sarga
  (Pikemen, Heavy Pikemen). Aidmir's roster adds Footman.
- **Home units.** A unit's `home` lists the countries it is ordinary for: Dagorian Nomads (Dagoria), Eccitian
  Legionaries (Eccitia), Knights of the White Mountain (the Order). At home its gate and mercenary contract are
  skipped: recruited with manpower and training, listed under Recruit, and hiring it as a mercenary is refused
  ("Not a mercenary"). A special unit keeps its special cost and stats at home. A home must be a country with the
  unit on its roster.
- **Forest Rangers** (`forest_rangers`): special light infantry, 6 / 4, mobility 6, 12 months to train, elite,
  24 gold; +100% attack and defense in forest and +50% in jungle, and the Rangers' tags otherwise.
- Units have no description key: Forest Rangers have a name and their wiki text.
- Base units at war only, going home at peace and the converted starting armies: see
  [Battle and War](11-battle-and-war.md#as-built-in-phase-16a).

## As built in Phase 17c

Built 2026-12-20 (Update 1's [minerals and equipment](20-update-1.md#minerals-and-equipment)). Heavy infantry
need **15** equipment (from 10) and heavy cavalry **25** (from 15), to recruit and, in proportion, to refill.
Special units keep their own costs. The AI weighs equipment more while its repairs and refills wait on it (see
[AI](16-ai.md#as-built-in-phase-17c)).

## As built in Phase 18a

Built 2026-12-21 (the [play-test revisions](../superpowers/specs/2026-12-21-phase-18-playtest-revisions-design.md)).
The army panel's regiment rows stay grouped by unit ("Pikemen ×13 · 13,000"), each with a line of the unit's own
stats: "Attack 5 · Defense 5 · Mobility 5 · Morale 2". Regiments of one unit share their stats, so one line per unit
says it all, and a large army stays short. The army's Strength section is in
[Battle and War](11-battle-and-war.md#as-built-in-phase-18a).

## As built in Phase 18h

Built 2026-12-23 (see [Resources](04-resources-economy.md#as-built-in-phase-18h)). Each class has an
**equipment upkeep** a month, equal to its recruit equipment: auxiliaries 5, heavy infantry 15, heavy cavalry 25,
the rest 0, with special units 20% more. Short of it, equipped regiments fight at down to half strength. The
Recruit tooltip shows a unit's equipment upkeep.

## As built in Phase 21

Built 2026-12-31. The AI picks the unit with the most attack and defense for its gold, mostly light infantry. A country
with more than two years of its bills in gold picks the unit with the most attack and defense instead, and replaces
its weakest regiments: the Steppe trains Cataphracts, the Kush kingdoms War Elephants, the Black Forest Forest
Rangers. See [AI](16-ai.md#as-built-in-phase-21).
