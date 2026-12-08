# Phase 9: Armies and War (Design)

Date: 2026-12-08. Status: awaiting the developer's approval.
Roadmap: [Phase 9](../../design/roadmap.md). Source docs: [Units](../../design/10-units.md) (stats, rosters,
terrain, commanders, mercenaries), [Battle and War](../../design/11-battle-and-war.md) (battles, morale,
sieges, supply, claims, war points, peace), [Map and Provinces](../../design/03-map-and-provinces.md#cores)
(cores), [Government](../../design/06-government.md#rebels) (rebels), [Resources and Economy](../../design/04-resources-economy.md)
(manpower, equipment, food for soldiers), [Buildings](../../design/05-buildings.md) (barrack, stable,
fortress), [Diplomacy](../../design/08-diplomacy.md) (declaring war, pacts and alliances in war),
[UI and Controls](../../design/17-ui-controls.md) (the M panel). Builds on the merged Phases 1-8.

## Intent

Phases 5-8 built a kingdom that taxes, builds, keeps its people calm, passes its crown and deals with its
neighbours. Phase 9 gives it a sword. The player recruits regiments from manpower, gold and equipment,
marches them across the map, fights battles day by day with dice and morale, puts down rebels, declares war,
besieges and occupies, and makes peace for provinces and gold. The roadmap calls this the phase where the
game starts to feel like a game.

Other countries don't act until the AI (Phase 13), so war is played against a **still world**: every country
starts with **standing armies that hold their ground**. They never march, recruit or declare war; they fight
whoever comes to them, retreat when beaten and refill at home. That tests every rule of battle, siege and
peace without building half an AI that Phase 13 would throw away.

"Readable systems" stays a pillar ([Overview](../../design/00-overview.md#pillars)): every army shows its
soldiers and morale on the map, every battle shows its dice and why one side is stronger, every peace offer
says whether it will be accepted and why, and every new term links to the wiki.

The developer judges the phase by playing: recruit a mixed army and march it to the border; meet rebels and
beat them; justify a claim, declare war and see who joins; win a battle, lose one and read why; besiege a
fortress; take provinces in a peace and watch them become cores.

## Delivery: three PRs

| PR | Branch | What it delivers | What the developer sees |
|---|---|---|---|
| **9a** | `phase-9/armies` | Units and rosters as data, recruiting, manpower as a pool, the barrack and stable, armies and their movement, supply and attrition, upkeep and food, commanders, mercenaries, the standing armies of the scenario, the army counters, the army in the left panel, the Military panel (M) | Recruit regiments in a province and watch them train; right-click to march with the path and its days on the map; every country's armies on the map; costs in the gold, food and manpower tooltips |
| **9b** | `phase-9/battles` | Battles (dice, power, losses, morale, retreat, annihilation, reinforcement), rebel armies from revolts, battle results | Revolts raise rebels in the player's provinces; march on them and fight a battle day by day; read the dice and the power in the battle view |
| **9c** | `phase-9/war` | Province ownership, occupation and cores in the game state; the fortress; claims; declaring war and who joins; war's effect on relationships, trade and treaties; occupation and sieges; war points; the peace dialog; ceded provinces; captured commanders; rebels breaking away | Justify a claim and declare war; besiege and occupy; war points rise; offer peace and see it accepted or refused with reasons; conquered provinces change color and become cores in time |

Each PR goes through the usual workflow (plan, approval, build, review, PR) and is play-testable on its own.
9b uses 9a's armies; 9c uses both. **In 9c, moving province ownership into the game state is the first
commit, on its own**, before any war code: it touches tax, manpower, trade, stability and the map (64 places
read the scenario's owners today), and a reviewer should be able to read it apart from the rest.

## Decided with the developer (2026-12-08)

- **A still world: standing armies that hold their ground.** Every country starts with armies in the scenario.
  They never move, recruit or attack; beaten, they retreat to their nearest friendly province and wait there.
  Chosen over "enemies have no armies" (nothing to fight) and "a simple defender that marches to meet you"
  (half an AI that Phase 13 replaces).
- **War as played back** (agreed): only the player declares war; allies and defensive-pact partners join both
  sides, their armies standing too; the one enemy that comes to the player is rebels; peace is offered by the
  player and answered by a visible acceptance rule; an enemy at −100 capitulates; after a long stalemate,
  peace with no terms.
- **Full named rosters as data.** Every faction recruits its own named units with the class stats from the
  Units doc and their matchups and terrain bonuses. A unit whose system doesn't exist yet stands in (below).
  Chosen over six generic classes for everyone.
- **Right-click to move.** With an army selected, a right-click without dragging orders it to that province
  along the fastest path; a right-drag still pans the map. Chosen over a Move button.
- **Counters on the map:** a small box with the country's color stripe, the exact soldiers and a morale bar
  under it. Chosen over banners and tokens.
- **The selected army shows in the left panel**, in place of the province panel. The Military panel (M) on the
  right is the overview: wars, armies, training, commanders, costs. Chosen over the army in the Military panel
  and a card along the bottom.
- **Recruiting is in the player's own province panel**, like building; **declaring war is on the country's
  page of the Diplomacy panel**; **peace is a dialog from the Military panel** (the drafts were agreed as
  shown).
- **The peace acceptance rule** counts "their armies still stand" against the offer, so an enemy whose armies
  are untouched doesn't give up as easily as a beaten one.
- **Three PRs**: armies, then battles and rebels, then war and peace.
- **No country is eliminated in Phase 9.** The capital becomes game state and moves when it's lost; nobody can
  take a country's last province, in peace or by rebels.
- **One war at a time.** Declaring war is greyed while the player is at war; several wars wait for the AI.

## Approaches

| Approach | Trade-off | Chosen? |
|---|---|---|
| **Standing armies that hold their ground** | Tests battles, sieges and annihilation; nothing to throw away in Phase 13 | **Yes** (developer) |
| No enemy armies | Cheapest; war is a walk, nothing to fight | No |
| A simple defender that marches to meet the player | Most like a real war; half an AI that Phase 13 replaces | No |

| Approach | Trade-off | Chosen? |
|---|---|---|
| **Full named rosters as data** | More data and text, little more code; factions fight differently | **Yes** (developer) |
| Six generic classes | Quicker; every faction the same until named rosters arrive | No |

| Approach | Trade-off | Chosen? |
|---|---|---|
| **Three PRs by what can be played** (armies; battles and rebels; war and peace) | Something new to play in each; battles tested on rebels before war | **Yes** (developer) |
| Two PRs (armies with battles; war) | One fewer review round; each PR half the phase | No |
| Ownership as its own PR first | Easy to review alone; nothing to play-test | No (it is 9c's first commit instead) |

## Goals

### 9a: armies

1. **Units as data**: every faction's roster, the class stats, special units, matchups, terrain effects,
   morale classes; the minor countries' and rebels' rosters.
2. **Manpower becomes a pool** that recruiting spends and that refills over 10 years.
3. **Recruiting** by **command** in the player's own province: gold, manpower and equipment up front, then
   training; the **barrack** and **stable** shorten it.
4. **Armies**: regiments gathered in a province, with **move** (right-click), **stop**, **split**, **merge**
   and **disband** commands; paths and travel days over land.
5. **Supply and attrition**; soldiers **eat food**; **upkeep** in gold; food shortages weaken armies.
6. **Commanders**: candidates, hiring, salary, assigning to an army, aging and death.
7. **Mercenaries**: hired for gold on a contract, extended or ended.
8. **Standing armies** for every country in the scenario, and fortresses' data (the fortress is built in 9c).
9. **Ruler traits'** attack and defense effects take hold (shown now, used by 9b's battles).
10. **The map**: army counters, the planned path and its days; **the army in the left panel**; **the Military
    panel (M)**; costs in the gold, food, equipment and manpower tooltips.
11. **The wiki** gains Armies, Units, Recruiting, Commanders, Mercenaries and Supply and attrition; Manpower,
    Food, Gold and tax, Buildings, Rulers and traits, Panels and menu and Hotkeys gain what changed.

### 9b: battles and rebels

1. **Battles** when hostile armies share a province: daily dice, power, losses, morale, retreat,
   annihilation, reinforcements.
2. **Rebel armies** rise with revolts in the player's provinces; beating them ends the revolt.
3. **The battle view** in the left panel; battle counters on the map; a result notice.
4. **The wiki** gains Battles and Morale; Revolts and Units gain what changed.

### 9c: war and peace

1. **Ownership, occupation and cores in the game state**, first, as its own commit.
2. **The fortress** building, and the starting fortresses.
3. **Claims**: justified by **command**, plus Muberk's historical claim.
4. **Declaring war** by **command**, and who joins each side.
5. **War's effects**: relationships to 0, routes with enemies closed, embassies and treaties between the sides
   ended, the no-claim stability penalty.
6. **Occupation and sieges**; occupied provinces outside their owner's economy.
7. **War points**, the **peace dialog**, the acceptance rule, capitulation and stalemate; the terms and their
   effects for 4 years; ceded provinces; **captured commanders** and ransom.
8. **Cores**: conquered provinces are non-core with penalties until 10 years pass or a Kush region is whole.
9. **Rebels breaking away** after 6 months unbeaten.
10. **The map**: occupation stripes; **the Diplomacy panel's** war section; **the peace dialog**.
11. **The wiki** gains War, Claims, Sieges, War points, Peace and Cores; Diplomacy, Treaties, Relationships,
    Trade routes, Revolts and Map modes gain what changed.

## Rules

All numbers are **tuning values** in data (`content/base/common/`), never in code, and whole numbers of
millionths in the state, as in Phases 5-8. Values marked *(my call)* fill gaps in the design docs. Game rules
take their data as arguments and use the game's dice, never `Math.random`; every player action is a
**command** that applies at once, even while paused, and a refused command always says why.

### Units (9a)

- A **regiment** is **1,000 soldiers** at full strength. Its **headcount** is its HP. Each regiment has a
  **unit type**; a unit type has a **class** and **tags** used by matchups.
- **Classes and their stats** (from [Units](../../design/10-units.md#starting-stats)):

| Class | Attack | Defense | Mobility | Morale | Gold | Equipment | Upkeep/month | Train |
|---|---|---|---|---|---|---|---|---|
| Base | 1-3 | 1-3 | 4 | 1 | 5-15 | 0 | 0.1-0.3 | 1 month |
| Light infantry | 6 | 4 | 5 | 2 | 20 | 0 | 0.5 | 3 months |
| Auxiliary | 2 | 2 | 4 | 1.5 | 25 | 5 | 0.6 | 3 months |
| Heavy infantry | 8 | 8 | 3 | 3 | 40 | 10 | 1.0 | 6 months |
| Light cavalry | 5 | 3 | 8 | 2 | 35 | 0 | 0.8 | 4 months |
| Heavy cavalry | 10 | 7 | 5 | 3 | 60 | 15 | 1.5 | 8 months |

- **Base units** *(my call, within the doc's range)*: Slave Infantry 1/1, 5 gold, 0.1 upkeep; Conscripts 2/1,
  8 gold, 0.15; Levy Farmers 2/2, 10 gold, 0.2; Militia 3/3, 15 gold, 0.3.
- **Special units** take their class's stats **+15%** attack and defense and **+20%** gold, equipment and
  upkeep *(my call, the middle of "10-20% stronger")*, except **Rangers**: 6/4, mobility 6, 12 months, whose
  strength is the mountain bonus. War Elephants are heavy cavalry +25% with +50% upkeep ("more resources to
  maintain").
- **Matchups**: "strong against X" is **+25% attack** and "weak against X" **−25% defense**, each scaled by
  the share of the enemy's regiments that are X. Tags: `infantry`, `light_infantry`, `heavy_infantry`,
  `cavalry`, `light_cavalry`, `heavy_cavalry`, `shock`, `artillery`, `base`, `armored` (heavy infantry, heavy
  cavalry and specials counted as heavy).
- **Elite units** (heavy infantry, heavy cavalry, Halberdiers, special units) take **half** morale damage
  and **20% fewer** losses; **base units** take **double** morale damage.
- **Auxiliaries** *(my call for the doc's "gives the army a bonus")*: each **Auxiliary archers** regiment
  gives its army **+5% attack**, up to +25%; each **Auxiliary engineers** regiment **+5% mobility** and
  **−10% army food**, up to +25% and −50%; **Auxiliary Artillery** shortens sieges (9c) and deals morale
  damage (9b).
- **Terrain** (from the Units doc's table, as data per terrain and per class or unit): plains (shock cavalry
  +25% attack); mountains (heavy cavalry −50% attack and mobility, other units −15%, Slave Infantry −10%,
  Rangers +100% attack and defense); hills (half the mountains'); forest and jungle (cavalry and heavy infantry
  −40%, light infantry −5%; War Elephants +25% in jungle); desert (everyone −30% attack, defense and
  mobility); **marsh** stands for the doc's "muddy" (cavalry −50%, heavy infantry −25%, light infantry −5%);
  the **shore** feature (Pirate Mercenary +50% attack); the **cold** feature (Dagorian Nomads +25%,
  Eccitian Legionary −40%). Hussars ignore terrain penalties; Cataphracts take half.

### Rosters (9a)

From the Units doc's [Rosters by faction](../../design/10-units.md#rosters-by-faction). Each country names its
roster in `common/countries.json` *(my call)*; the 12 Kush kingdoms share Kush's.

| Roster | Units |
|---|---|
| Seirone | Militia; Pikemen; the three Auxiliaries; Heavy Pikemen, Legionary, Arquebusiers; Dagorian Nomads (mercenary); Knights of the White Mountain; Battle Engines, Rangers |
| Aidmir | Slave Infantry; the Auxiliaries; Scouts; Imperial Knights, Questing Knights; Eccitian Legionary (mercenary) |
| Leon | Levy Farmers; Pikemen; the Auxiliaries; Heavy Pikemen, Arquebusiers; Pistolier; Knights of the Realm; Hussar |
| Mercia | Levy Farmers; Footman; the Auxiliaries; Scouts; Knights of the Realm; Pirate Mercenary (mercenary) |
| Muberk | Conscripts; the Auxiliaries; Legionary, Halberdiers, Arquebusiers; Cataphracts; Siege Artillery |
| Kush | Slave Infantry; Footman; the Auxiliaries; Scouts; Cataphracts; War Elephants, Battlemages |
| Minor *(my call)* | Levies (base 2/2); Spearmen (light infantry); Horsemen (light cavalry) |
| Rebels *(my call)* | Rebels (base 2/2, morale 1) |

- The **minor** roster serves the countries that aren't playable (Dagoria, the White Mountain, Ipiron, Sarga,
  the Black Forest, Eccitia, the Steppe, the Archipelago Natives) for their standing armies.
- **Stand-ins until their systems exist** *(my call)*:
  - **Slave Infantry** draw on manpower like everyone (the slave pool is Phase 12).
  - **Battle Engines** ignore coal; their siege upgrade is research (Phase 11).
  - **Eccitian Legionaries** ignore legitimacy; **Dagorian Nomads** and **Knights of the White Mountain**
    ignore Federation Dominance (Phase 12).
  - **Pirate Mercenaries** have their shore bonus but no landing (Phase 10).
  - **Muberk's Siege Artillery** needs, as the doc says, an **active trade route with a Kush kingdom**
    (Phase 8b's routes) to recruit; greyed with "Needs a trade route with a Kush kingdom" otherwise.

### Manpower (9a)

- Manpower becomes a **pool**: the Phase 6b formula gives its **maximum**; recruiting and refilling losses
  **spend** it. On the 1st, after the maximum is recomputed, the pool refills **1/120 of the maximum** (all of
  it over 10 years), never above the maximum. It starts full.
- The top bar shows "Manpower 18,400 / 21,450"; the tooltip adds the month's refill and what was spent.
- Disbanding a regiment returns its current soldiers to the pool *(my call)*.

### Recruiting (9a)

- **Recruit** is a command in a province the player **owns, not in revolt** (and, from 9c, a core, not
  occupied): one regiment of a unit type from the player's roster. It pays the unit's **gold**, **1,000
  manpower** and its **equipment** at once, and trains for the unit's months (in days, months x 30).
- A **barrack** in the province cuts infantry training (base, light and heavy infantry, auxiliaries) by
  **20%**; a **stable** cuts cavalry training by 20%. Barrack and stable cost **60 gold, 30 goods, 120 days**
  and **0.5 gold a month** each *(my call)*; one per province.
- Any number of regiments can train in a province at once *(my call: gold, manpower and equipment are the
  limits)*. Training regiments can be cancelled for a full refund *(my call)*.
- A trained regiment joins the player's army in that province that isn't moving, or forms a new army there.
- Greyed reasons: "Not enough gold", "Not enough manpower", "Not enough equipment", "Province in revolt",
  "Needs a trade route with a Kush kingdom", and mercenaries' own (below).

### Armies and movement (9a)

- An **army** is one or more regiments of one country in one province, with at most one commander. Armies are
  named "Army 1", "Army 2" … by the lowest free number *(my call; no ordinals to localize)*.
- **Move** (a command): the army goes along the **fastest path** of land provinces to the target. Allowed
  provinces *(my call)*: the country's own, its **allies'** and unowned land; from 9c also those of countries
  it is at war with. Sea and wasteland block; an island can't be reached until the Navy (Phase 10), greyed with
  "No land path". A move is refused with its reason; one that is allowed replaces the army's order.
- **Days to enter a province** = **50 ÷ the army's mobility**, rounded up, times the entered province's
  terrain cost (plains 1, desert 1.25, hills, forest and marsh 1.5, jungle and mountains 2) *(my call)*.
  The army's mobility is its **slowest regiment's** after terrain, times (1 + engineers' bonus + **5% per
  infrastructure level above 1** of the entered province), minus food shortage. A light infantry army crosses
  plains in 10 days, heavy infantry in 17, light cavalry in 7.
- The army **arrives** in the next province when its days there are done, and continues; the planned path
  shows on the map with the total days. **Stop** cancels the rest of the path (the army finishes the step
  it's on *(my call)*).
- **Merge** joins all the player's armies in the province into the selected one (its commander stays; a second
  commander becomes unassigned). **Split** divides the selected army into two of half the regiments each,
  alternating by type *(my call)*. **Disband** removes it (soldiers to manpower).
- Several armies of one country can share a province.
- An army left standing where it may no longer be (an alliance ended, a peace signed) is moved to its
  country's nearest own province at once *(my call)*.

### Supply, attrition, upkeep and food (9a)

- **Supply limit** of a province = **5 + its infrastructure level** regiments, **doubled** in the country's
  own land, **halved** in desert, and **halved** in provinces with the cold feature in **December to
  February** *(my call for "winter")*.
- All the armies of one country in a province share its limit. Over it, each loses **1% of its headcount a
  month for each 10% over** (rounded up), taken a 30th each day. In desert every army loses 1% a month as
  well. Attrition losses spread over regiments by headcount and count as lost soldiers (refilled below).
- **Upkeep**: each regiment's class upkeep a month, taken a 30th each day as the gold line "Armies"; may take
  gold below 0, as building upkeep does. Training regiments pay no upkeep.
- **Food**: soldiers eat **0.15 food a day per 5,000** (1.5x civilians), less engineers' saving, from the
  national store, as the food line "Armies". When the store runs short, the month's shortfall share gives every
  army **−5% attack, defense and mobility for each 10% short** and **+1% attrition a month for each 10% short**
  *(my call for "adds attrition")*.
- **Refilling losses**: a regiment below 1,000 in the country's own land, not in battle, regains **10% of its
  full strength a month** (a 30th each day), paid from manpower, and the matching share of its equipment cost
  *(my call)*. Elsewhere it doesn't refill.
- **Morale** recovers **10% of its maximum a day** in own or allied land and **5%** elsewhere (used from 9b).

### Commanders (9a)

Like advisors ([Government](../../design/06-government.md#advisors)):

- **3 candidates**, rolled with the game's dice on the start date and every 1 January, replacing those not
  hired. **Offense** and **defense** each 1-6: 1 (25%), 2 (25%), 3 (20%), 4 (15%), 5 (10%), 6 (5%)
  *(my call)*. Age **20-35**. Names from the advisors' lists.
- **Hire** (a command) makes a candidate the player's commander, unassigned; **assign** puts a commander on an
  army (one per army; assigning to an army that has one swaps them); **unassign**; **dismiss**.
- **Salary**: **0.5 gold a month x (offense + defense)**, a 30th each day, gold line "Commanders".
- **Bonus**: +10% x offense to the army's attack and +10% x defense to its defense (9b).
- **Death and retirement**: each year on their birthday, a commander dies of sickness with chance 2% (rising
  1% a year after 50) and retires with chance 10% a year after 55 *(my call)*; the player gets a notice; the
  salary stops and the army has no commander.
- Only the player hires until the AI. Standing armies have no commanders *(my call)*.

### Mercenaries (9a)

- The three mercenary units (Dagorian Nomads for Seirone, Eccitian Legionary for Aidmir, Pirate Mercenary for
  Mercia) are **hired, not recruited**: a command in the capital, **gold only**, no manpower or equipment, ready
  **at once** *(my call)*, at **1.5x** their gold and upkeep *(my call for "cost more")*.
- A contract lasts **1 year**; **extend** (a command) adds a year, paying the gold again, up to **3 years in
  total**. **Pirate Mercenaries**: **6 months**, can't be extended. At the end the regiment disbands, with a
  notice a month before *(my call)*.
- Mercenaries don't refill their losses *(my call)*.

### Standing armies (9a)

- The scenario gives every country armies (`scenarios/149/armies.json`) *(my call)*:
  **regiments = its starting manpower ÷ 10,000, rounded, at least 2** (Aidmir about 45, Muberk 26, Leon 21,
  the Kush kingdoms 3-8, Seirone 6, Mercia 4, the White Mountain 2). About half base units, the rest its
  cheapest non-base unit that needs no trade route and isn't a mercenary, and one heavy cavalry per 10
  regiments.
- **No standing army starts over its province's supply limit**, so the still world neither bleeds nor
  cheats *(my call)*. The first army stands in the capital, up to its limit (20 regiments at infrastructure 5);
  the rest are split into armies of at most the limit and placed in the country's other own provinces,
  cities first (infrastructure 3 or more), then the largest by population, one army per province.
- They are part of each country's economy: upkeep, food and supply as above. The plan **measures every
  country's monthly tax** and sizes the armies so their upkeep stays **under a quarter of it**; the scenario
  file is the result, edited by hand afterwards.
- The player starts with the same, and can do as they like with it.
- **Other countries' armies never move, recruit, merge or split.** From 9b they fight when attacked; beaten,
  they retreat to their nearest friendly province and stay; they refill in their own land as above.

### Battles (9b)

From [Battle and War](../../design/11-battle-and-war.md#battle), as decided there and in its Proposed blocks.

- A **battle** starts when armies of two **hostile** sides are in one province: at war (9c), or one of them
  rebels. The armies that **arrived** attack (use **attack**); the ones that were there defend (use
  **defense**). Rebels rising count as arriving.
- **Each day**: armies that arrived yesterday join their side; each side rolls **one die**:

| Roll | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Multiplier | ×0.75 | ×0.85 | ×1.0 | ×1.0 | ×1.15 | ×1.25 |

- **Side power** = Σ over regiments of (stat x headcount/1,000 x (1 + terrain + matchups + morale penalty))
  x commander bonus x (1 + auxiliary archers + ruler's trait) x food shortage x dice. The fortress gives the
  defender **+20% defense** (9c). **Morale penalty** = −0.5 x (1 − morale ÷ max morale).
- **Losses**: ratio = attacker power ÷ defender power, kept within 1/3 and 3. The defender loses **1.5% of its
  headcount x ratio**, the attacker **1.5% ÷ ratio**, spread over regiments by headcount, elite 20% fewer.
- **Morale**: max morale = the headcount-weighted average of the units' morale x 10. Each side loses
  **1 x (enemy power ÷ own power)** a day, plus **0.5 per enemy artillery regiment**, **0.3 per enemy
  Battlemage regiment**, and **1 per enemy shock-cavalry regiment in the first 3 days**; elite take half and
  base double of the extra, by their share of the side.
- **The end**: a side at **0 morale** loses. It is **annihilated** if beaten in the **first 2 days**, if
  under **10%** of the headcount it started with, or if it has no friendly province to retreat to; otherwise
  it **retreats** to its nearest friendly province without an enemy army, can't be ordered until it arrives,
  and starts at 0 morale. An annihilated army is gone, and its commander is **captured (50%) or killed (50%)**
  (9c's captives; before 9c, and against rebels, killed).
- An army **below 25% morale can't attack**: a move into a province with an enemy army is refused with "Morale
  too low to attack". An army in battle can't be ordered until the battle ends *(my call)*.
- **Several armies on one side** fight as one *(my call)*: one morale bar for the side (its maximum and
  current are the sums of its armies'), losses spread over all their regiments by headcount, and the side's
  best commander for the stat it uses. When the battle ends, each army keeps its own regiments and its share of
  the side's morale by headcount, and all of a losing side retreat or are annihilated together.
- A **result notice** for each battle the player fought: where, who won, the losses on both sides *(my call)*.
- Battles fought far from the player (between countries that aren't the player and rebels) can't happen:
  nothing else moves.

### Rebels (9b)

- When a **player's** province revolts (Phase 6a's roll or an event), a **rebel army** of **1 regiment per
  10,000 people** there (at least 1) rises in it. Rebels never move. Other countries' revolts raise no
  rebels until the AI can fight them *(my call; otherwise their provinces would be lost with no one to act)*.
- **Beating the rebels** (they never retreat: losing annihilates them *(my call)*) **ends the revolt** at once
  and gives the province **+5 local stability for 12 months** as a timed modifier.
- A revolt that ends by itself (stability recovers) disbands its rebels.
- **Rebels unbeaten for 6 months** keep the province in revolt in 9b; 9c makes it break away (below).

### Ownership, occupation and cores (9c)

- **Every province's owner moves into the game state**, starting from the scenario. Everything that reads an
  owner (tax, manpower, food, trade paths, stability, construction, events, the map, the panels, the wiki's
  placeholders) reads it from the state. This is **9c's first commit, on its own**, with no change in play.
- A province also has a **controller**: its owner, or the country occupying it in a war.
- **Each country's capital moves into the game state** in the same commit, starting from the scenario. When a
  country loses its capital (ceded in a peace, or broken away), its **new capital** is its own province with
  the highest war-point weight, then the largest population, cores before non-cores. Rules that read "the
  capital" (the royal palace's place and effects, the merchant guild, hiring mercenaries, the capital's weight,
  "their capital held") read the state's. A royal palace works only in its owner's capital; one left in a lost
  capital does nothing for its new owner *(my call)*.
- **No country is eliminated** *(developer)*: a country's **last province** can't be taken in a peace or
  break away to rebels.
- **Cores**: every starting province is a **core** of its owner. A province that changes owner is **non-core**,
  with **−50% tax**, **−50% manpower** and **−10 local stability**, until **10 years** of continuous ownership
  make it a core, or its owner holds **every province of a Kush region** (North, White, Central, West, Southern
  Kush), which cores the whole region at once. The province panel shows "Not a core: 6 years, 2 months left".

### Claims and declaring war (9c)

- **Justify a claim** on a country (a command): needs a relationship **below 30**; costs **20 gold + 2 per
  relationship point** at once and **0.25 diplomatic power a day** while justifying; takes **3 months + 1 month
  per 5 points**. If diplomatic power runs out it pauses. A claim lasts **5 years** or until a war with that
  country ends *(my call)*. One justification at a time *(my call)*.
- **Historical claims**: **Muberk** holds a claim on **Aidmir** for as long as Aidmir owns any province of the
  **Midland** region. It never expires.
- **Declare war** (a command): needs a relationship **below 30**, **no non-aggression pact** with the target
  (break it first), and **no war running** (*developer: one war at a time*; greyed with "Already at war");
  costs **20 diplomatic power**. Without a claim: **−20 stability
  target** for the rest of the war (a modifier).
- **Who joins** *(my call where the docs leave it open)*:
  - The target's **defensive-pact partners** join it; attacking a **Federation** member brings every member.
  - The target's **allies** and the player's **allies** are called. Each answers by the acceptance rule with
    the factors in data: relationship with the caller − 50, +20 for a defensive pact with the caller, −50 if
    it has a pact or alliance with the other side. One that **refuses** breaks the alliance, **−30**
    relationship with the caller.
  - A country allied or pacted with both sides stays out, breaking nothing.
  - The Declare war tooltip lists who will join each side and who will refuse, before the player commits.
- **At the start** between the player's side and the enemy's: relationships set to **0** (they drift back
  after the war); **routes** between them close, freeing merchants (reopened routes start at 20); **embassies**
  close; **treaties** between them (customs unions, defensive pacts, alliances, royal marriages) end without
  penalty. Embargoes stay.
- There is **at most one war** at a time. It has two **sides**: the player with their allies, and the war leader with its allies and pact partners.
  **Peace is made with the whole enemy side at once** *(my call)*.

### Occupation and sieges (9c)

- An army of a side at war in an enemy province **with no enemy army** there:
  - **without a fortress**: occupies it after **10 days**;
  - **with a fortress**: **besieges** it for **60 days**, cut by **10% per Auxiliary Artillery** regiment and
    **25% per Siege Artillery** regiment, at least **10 days**. Leaving or losing a battle there resets it.
- An **occupied** province is outside its owner's economy (no tax, production, food, upkeep or population
  change, construction paused), as a revolt is, and counts for war points. The occupier gets nothing from it.
- A province of the player's side occupied by the enemy can't happen (nothing moves) except through rebels,
  who don't occupy.
- **The fortress**: one per province, **+20% defense** to its owner's side in battles there, and sieges as
  above. Costs **150 gold, 60 goods, 360 days**, **2 gold a month** *(my call)*. Every country owning **10 or
  more provinces** starts with one in its capital *(my call)*: Aidmir, Muberk, Leon, the Black Forest, the
  Steppe and Seirone.

### War points and peace (9c)

- **War points** run from −100 to +100 for the player's side; the enemy's are their negative.
  - Each enemy province has a **weight**: 1, **2 with a city** (infrastructure 3 or more), **4 for a capital**.
    Its value = **100 x its weight ÷ the total weight of the enemy side's provinces**, so occupying all of them
    is 100.
  - Occupying an enemy province earns its value; the enemy retaking it would take it back (only rebels can).
  - **Winning a battle**: **+1**, **+3** if the enemy was annihilated; losing one, the same against.
- **Peace** opens when the player's side has **50 or more**, or after a **stalemate**: **5 years** with no
  change of more than 10 points.
- **The peace dialog** (from the Military panel) lists the terms with their cost; the player ticks terms
  within their war points:

| Term | Effect | Cost |
|---|---|---|
| **Take a province** | Only one the player's side **occupies**, and never a country's last province. It becomes the player's, non-core | Its value |
| **War reparations** | The enemy war leader pays **10% of its tax** to the player for 4 years | 15 |
| **Guaranteed trade** | The enemy leader accepts the player's routes for 4 years whatever the relationship *(my call: the doc's "open trade route" read through Phase 8b's routes)* | 10 |
| **Open humiliation** | The enemy leader suffers **−20 stability target** for 4 years | 15 |
| **Return captured commanders** | The player pays **10 gold x (offense + defense)** each to free them | 0 |

  "Cut trading with a faction" waits for the AI, since only the player has routes *(my call)*.
- **Acceptance**: the enemy accepts when **war points − terms' cost + factors ≥ 0**. Factors *(tuning
  values)*: **their armies still stand −10** (while the enemy side has at least half as many soldiers as the
  player's side; the tooltip shows both counts), **their capital held +10** (the war leader's). The tooltip
  shows each factor and the total ("Will accept (+9)").
- **Capitulation**: at **+100** the enemy accepts any terms costing up to **100**.
- **Peace with no terms** after a stalemate is always accepted.
- **When peace is signed**: ceded provinces change owner (non-core); all other occupations end; the player's
  armies standing in provinces that aren't now allowed are moved to the player's nearest own province
  *(my call)*; captured commanders not ransomed are lost; the no-claim penalty ends; the 4-year terms start.
  No truce *(my call: nothing else declares war)*.

### Rebels breaking away (9c)

- Rebels **unbeaten for 6 months** take their province: it returns to its **former owner** if it isn't a core
  of the player (it was conquered), otherwise it becomes **unowned land** *(my call: forming new rebel nations
  waits for the AI)*. The rebels disband. A notice says so. A country's **last province** never breaks away:
  its rebels stay until beaten or the revolt ends *(developer: no elimination)*.

## UI

```
Map (9a):  ┌▌12,000┐  counter: color stripe, soldiers, morale bar under it; white outline when selected
           └━━━━━━━┘  - - - - - -▶ [9 days]   planned path, while selected
(9b):      ▌6,000 ⚔ ▌9,000                     a battle;  (9c) ▌5,000 ▬▬▬▭ Siege 34/60, occupied stripes

Left panel, army selected (9a):          Military panel (M) (9a, the war from 9c):
  Army 1 of Leon                           WAR   Leon and Mercia against Aidmir and Ipiron
  In Valdren · marching to Hessmoor, 9 d          War points +58  [Make peace…]
  Soldiers 12,000 / 12,000                 ARMIES  Army 1  12,000 · 93%  Valdren → Hessmoor, 9 days
  Morale 28 / 30  ▬▬▬▬▬▬▬▭                         Army 2   5,000 · 48%  besieging Kerrow 34/60
  COMMANDER Aldric Venn, 34 · Off 4 Def 2          Training in Ostwick: Pikemen ×2, 41 days
  REGIMENTS Levy Farmers ×4  4,000 …       COMMANDERS  Aldric Venn · Army 1   [Hire a commander…]
  COSTS Upkeep −9.2 gold a month           COSTS  Upkeep and salaries −16.3 gold a month
        Supply here 12 of 15                      Armies eat −0.5 food a day · Manpower 18,400
  [Split] [Merge] [Stop] [Disband]
```

- **Selecting**: a left-click on a counter selects that army and shows it in the left panel; a left-click on
  the map elsewhere selects the province as now. Other countries' counters can be selected to read them (no
  buttons). Esc closes the left panel as now.
- **Moving**: with the player's army selected, a **right-click without dragging** orders a move there; a
  right-drag beyond a few pixels still pans *(my call: the threshold the left button uses)*. A refused move
  shows its reason by the cursor as a short notice *(my call)*.
- **Counters** keep their size on screen at every zoom, as the trade lines do. Several armies in one province
  sit side by side. The tooltip of a counter: units, soldiers, morale, commander, what it's doing.
- **The left panel** shows the selected army (as drafted) or, in 9b, the selected **battle**: both sides'
  soldiers and morale, the day, today's dice and power with their causes in the tooltip.
- **The province panel** of the player's province gains a **Recruit** section listing the roster with each
  unit's cost on its button; its tooltip gives the unit's stats, matchups and greyed reason; mercenaries in the
  capital with their contract terms. Barrack, stable and fortress appear with the other buildings.
- **The Military panel (M)**: the war (9c), armies with what each is doing (clicking selects), training,
  commanders (hire, assign, dismiss), mercenaries for the three factions with them, and costs.
- **The Diplomacy panel**, a country's page (9c): Justify claim with its time and cost, Declare war with the
  tooltip listing who joins, refuses and the claim penalty.
- **The peace dialog** (9c), as drafted: the terms with their costs, the total of the war points held, Offer
  peace with "Will accept (+9)" and the factors in the tooltip, Peace with no terms greyed until a stalemate.
- **The political map** (F1) shows **occupied provinces striped** in the occupier's color (9c).
- **Tooltips**: gold ("Armies", "Commanders", "Mercenaries", "Recruiting", reparations), food ("Armies"),
  equipment ("Recruiting", "Refilling"), manpower (pool, refill, spent), stability (the no-claim war penalty,
  humiliation, non-core), tax (non-core). Every new term links to its wiki article.
- **Notices** (Phase 7's one-button pop-ups): a battle's result (9b), rebels rising (9b), a commander's death
  or retirement, a mercenary contract ending, a war declared with who joined and refused (9c), a siege won
  (9c), peace (9c), a province breaking away (9c).

## Data

- `common/units.json` *(9a)*: classes with their stats, unit types (class, tags, overrides, terrain effects,
  mercenary contract), matchups, elite and base morale rules, auxiliary bonuses.
- `common/military.json` *(9a-9c)*: movement (the 50, terrain costs, infrastructure bonus), supply,
  attrition, soldier food, refill rate, morale recovery, commander rolls, salaries, death and retirement,
  mercenary multipliers and contracts; (9b) dice, losses, morale drain, annihilation, rebels; (9c) claims,
  declaring war, joining factors, siege days, war-point weights, battle points, stalemate, peace terms and
  acceptance factors, core years and penalties.
- `common/rosters.json` *(9a)*: the rosters; `common/countries.json` names each country's roster.
- `common/buildings.json`: barrack and stable (9a), fortress (9c).
- `common/government.json`: the manpower refill (9a).
- `scenarios/149/armies.json` *(9a)*: the standing armies; `scenarios/149/scenario.json`: starting fortresses
  (9c); `scenarios/149/claims.json` *(9c)*: Muberk's historical claim.
- English text in `localization/en/` (units, rosters, commanders' names reuse the advisors'); Zod schemas in
  `src/data/content/`; the loader reports an unknown unit, roster, tag, province or country by name.

## Non-goals

- **Other countries acting**: marching, recruiting, declaring war, offering peace, fighting rebels (Phase 13).
- **The navy**, sea transport and landings; islands stay out of reach by land (Phase 10).
- **Research** upgrades: fortress levels, Battle Engines as artillery, building efficiency (Phase 11).
- **Faction systems** the stand-ins replace: the slave pool, coal, legitimacy, Federation Dominance, Bond with
  Colonies, Balance of Power, caste rigidity, the Kush Empire (Phase 12).
- **Rebel nations** forming from breakaway provinces, and the faction rebels (slave rebellion, Eccitian Free
  Tribes, colonial separatists, Muberk's civil war) (Phase 12).
- **Garrisons** in local stability, a war's effect on population growth, truces, separate peace with one
  enemy, fog of war, queued waypoints.
- **Several wars at once**, and **countries eliminated** by conquest or rebels (the AI's phase or later).

## Anti-goals

- A battle whose outcome the player can't explain from the battle view and its tooltips.
- A peace refused without the reason showing.
- Gold, food, equipment or manpower leaving or arriving without a ledger line.
- An order that silently does nothing: every refused command says why.
- A still world that cheats: standing armies never get what the player can't see.
- Numbers in code; strings the player reads outside localization.

## Testing

- Unit tests in `src/sim/` with the test rules, for every rule above: (9a) recruiting costs and training, the
  barrack and stable, manpower spending and refill, paths and days (terrain, infrastructure, slowest
  regiment, engineers, islands unreachable), arrival, stop, merge, split, disband, supply and attrition,
  upkeep and food lines, refill, commander rolls, salaries, death and retirement, mercenary contracts and
  extensions, Muberk's siege artillery needing a Kush route; (9b) the dice table, power with each modifier,
  losses and their spread, morale drain and its extras, annihilation, retreat to the nearest friendly
  province, reinforcements, the 25% rule, rebels rising, beaten and ending the revolt; (9c) ownership read
  from the state everywhere, claims, declaring war and every joining case, war's effects, occupation and
  sieges, war points with weights and battles, every term and its 4 years, acceptance factors, capitulation,
  stalemate, ceded provinces, cores after 10 years and by Kush region, captives and ransom, breaking away,
  a new capital when one is lost, the last province refused in peace and kept from rebels, a second war refused.
- **Ledgers add up**: over two years with armies recruiting, marching, starving and fighting, every stock's
  month lines add up to its change, for every country.
- **Determinism**: the same seed and commands give the same battles.
- **9c's ownership commit** changes no number in play: the whole suite passes unchanged after it, except
  tests that build the state by hand.
- Data tests: every roster's units exist, every country has a roster, the standing armies' sizes and
  upkeep against tax, the starting fortresses, Muberk's claim.
- View and component tests for the counters, the left panel's army and battle, the Military panel, the
  Recruit section, the Diplomacy war section, the peace dialog, the tooltips.
- e2e: (9a) recruit a regiment and see it train; select an army and right-click to move it, the path and days
  showing; (9b) a revolt raises rebels, march on them and win; (9c) justify a claim, declare war, occupy a
  province, offer peace and take it.
- Performance: the base pack's year test (`src/data/content/base-pack.test.ts`: a year in under 2 seconds,
  0.2 the goal) still passes with every standing army and 20 player armies marching *(my call)*.

## Docs to update

10 Units and 11 Battle and War ("As built in Phase 9a/9b/9c" with the values), 03 Map (cores as built), 04
Resources (manpower pool, soldiers' food, equipment spent), 05 Buildings (barrack, stable, fortress), 06
Government (rebels, manpower), 07 Leaders (trait effects in force), 08 Diplomacy (claims, declaring war,
pacts and alliances in war), 09 Trade (routes in war, guaranteed trade), 17 UI (right-click, counters, the M
panel, the peace dialog), open questions (equipment balance from the mines and workshops), the roadmap
(Phase 9 built), and the wiki articles listed in the goals.

## Left to the builder

- The state shape: where armies, regiments, battles, wars, claims and commanders live, as long as it is plain
  data and every army is found by ID.
- The order of the day: when movement, battles, sieges, attrition, refill and upkeep run, as long as ledgers
  add up, a battle's day follows the table above, and a rule's day (the 1st) holds.
- How paths are found (a search over land provinces with days as the cost) and whether to cache them.
- The counters' and stripes' exact drawing within the existing palette, and the army numbering.
