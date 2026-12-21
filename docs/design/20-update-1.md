# Update 1: Play-test Feedback, Armies, Heritage and the Economy

The developer's first content update after Phase 14, organized from their notes in
`Obsidian Vault/Unnamed Game Idea/Update plans (Included v1)/` (kept unchanged): "Feedback notes", "Army Navy
Update", "Minors units", "Cultures", "Economy update" and "Research Update" (still to be written).

Unmarked text comes from the notes or was decided in discussion (2026-12-18). Text marked **(Proposed)** fills a
gap the notes left; review it, then accept, change or reject it. Numbers marked "tuning value" are starting
points for balancing. Once a part is built, its decisions move into the system's own design doc as an "As built"
section, as in earlier phases.

## Why

Play-testing Phases 1-14 showed three things:

- **Wars don't end well.** Occupying all of an enemy's land doesn't end the war, a province costs only 1-2 war
  points, and the player can't see the score without opening a panel.
- **Too much play is war.** Building gives a flat bonus and little reason to develop land once the first slots
  are full. Update 1's economy makes developed provinces pay much more tax but want more goods and luxuries, so
  the player and the AI both gain by building and improving land, not only by conquering it.
- **Factions feel alike apart from their meters.** Heritages and rosters for the minor nations give each its own
  character.

## Projects and order

Update 1 is three projects, built in this order, each as its own phase with a spec, a plan and one or more PRs
**(Proposed)**:

| # | Project | Contents |
|---|---|---|
| 15 | **War and interface** | War support and capitulation, province value, integrating conquered provinces as cores, the war-points box, the peace dialog on the map, picking regiments to split, assigning commanders from the army, editing trade routes, province tabs, news notices that don't stop the clock, the Legitimacy map mode |
| 16 | **Armies, navies and heritage** | Unit stat changes, Aidmir's footmen, minor nations' rosters, Forest Rangers, the Galleon, ship repair with equipment, mobilization, heritages |
| 17 | **Economy** | Social classes, jobs and staffing, needs and contentment, four new buildings, the mineral and equipment rebalance, terrain and population changes |

The art, sound and release phase moves to 18 and stays deferred (developer, 2026-12-17). The roadmap is updated
when this document is approved.

Wars come first because they are what play-testing found broken. The economy comes last because it is the largest
change (about the size of Phase 5) and its balance depends on what armies cost after Project 16.

---

## Project 15: War and interface

### War support and capitulation

From the notes: war support starts at 100 and slowly goes down. It goes down faster as casualties grow and as
the country's provinces are occupied (faster the more are occupied), and slower when the country is winning. At 0
the country capitulates and a peace is made at once. A longer war and war fatigue push both sides toward a treaty,
either a white peace or ceding provinces.

- **One value per country**, not per war: a country in two wars tires of both. It starts the game at 100.
- **Reset and war fatigue** (from the developer, 2026-12-18; tuning values): when a country's last war ends, its
  support goes back to **100** at once, and what it had lost (100 − its support) becomes **war fatigue**, added
  to any it still has, at most 100. Fatigue costs **−0.2 stability target** and **−0.2% tax** per point (up to
  −20 and −20%), standing for demobilization and a tired people, and fades **5 a month**. A beaten country is
  not defenceless in its next war, only poorer and less stable for a while; and a country just beaten to 0
  can't be declared on and made to capitulate again with no fighting.
- **Monthly change while at war** (tuning values):
  - time: **−0.5**;
  - casualties: **−1 per 1% of the country's maximum manpower** lost that month in battle or attrition;
  - occupation: **−0.1 per 1% of the country's war weight occupied** by enemies, doubled for the part above 50%
    (so 30% occupied is −3 a month, 70% is −9);
  - winning: while the country's side holds **+25 war points or more**, every loss above is halved;
  - a battle won **+1**, a battle lost **−1** (land and sea).
- **Capitulation.** When a war leader reaches 0, its side capitulates. The other leader makes a
  peace as if it held **100 points**: the AI takes its usual demand; the player gets the peace dialog with 100
  points to spend and cannot close it without making a peace. When the player is the one capitulating, the AI's
  terms appear in a notice with one button. A peace with no terms is a white peace. An ally (not a leader) that
  reaches 0 makes a **separate white peace** and leaves the war.
- **War weariness is replaced.** Today a peace offer gains +5 acceptance for each full year after
  the 2nd. Instead it gains the target's **(100 − war support) ÷ 4** ("their war support is low"), so support of
  20 adds +20. The AI's "white peace after 5 years" rule is dropped, since support now ends long wars.
- War support is shown in the war-points box (below), the Military panel's war list and the peace
  dialog.

### Province value in a peace

From the notes: taking a province for 1 point is too cheap. Its cost should depend on the province's
infrastructure, development and population, with a bigger base cost.

"Development" is infrastructure in this game (see the [Glossary](glossary.md)).

- Today a province is worth 100 × its weight ÷ its side's total weight, with weights 1, 2 (infrastructure 3+) and
  4 (capital). That keeps one rule true: occupying everything the enemy side owns is exactly 100 points.
- Keep that rule and change the **weight**:
  `weight = population ÷ 100,000 × (1 + 0.25 × infrastructure) + 0.5 per building`, doubled for a capital, at
  least 0.5. A rich, built-up province is then worth several times a poor one, and taking the enemy's heartland
  costs most of a war.
- The **base cost**: taking a province in a peace costs **twice** the points its occupation is worth
  (tuning value). Holding everything then lets a winner take about half the enemy's value in one peace, instead of
  all of it; capitulation still allows 100 points of terms.
- The AI uses the same values, so AI winners also take less per war.

### Cores and integration

From the developer (2026-12-18): core and non-core territory, and the penalties a non-core has, are spelled out.
A conquered province doesn't become a core by itself: some years after the conquest, its owner can start
integrating it, which costs gold by the province's population and takes time to complete. The time and gold stand
for setting up a new government there and trying to assimilate its people.

- A **core** fully belongs to its owner. Every starting province is a core, and so is a colony when it is settled.
  A province taken in a peace, or one that breaks away to a new owner, is a **non-core**.
- **Non-core penalties** stay as built in Phase 9c (tuning values): **−50% tax**, **half** its people
  count toward manpower, **−10 local stability**, and **no recruiting**.
- **When:** integration can start **5 years** after the province was taken (tuning value). The
  automatic core after 10 years is removed.
- **Cost and time:** **1 gold per 2,000 people**, at least 25, paid when it starts; it takes **12
  months + 1 month per 25,000 people** (a province of 150,000: 75 gold and 18 months). The penalties last until
  it completes.
- **Interruptions:** it pauses while the province is occupied by an enemy or held by rebels, and is
  cancelled with no refund if the province is lost. The player can cancel it, also with no refund. There is no
  limit on how many run at once beyond the gold.
- **Shortcuts stay as built:** a province returned to the country it was taken from becomes a core at once; so do
  the provinces of a Kush region its owner holds whole, and Aravell after Reclaim Aravell. Seirone's
  Exiles event ("Aravell conquests core in 5 years") becomes: Aravell provinces can start integrating at once.
- **On screen:** the province's Overview tab says "Not a core" with the penalties in its tooltip,
  and an **Integrate** button with its cost and time, greyed with the reason ("Can start in 3 years", "Not
  enough gold", "Occupied"). While it runs: "Integrating: 7 of 18 months" and a Cancel button. The Economy panel
  lists the country's non-cores. The wiki's "Cores" article is rewritten.
- **The AI** integrates its non-cores when it can afford the gold above its reserve, the most
  populous first.

### The war-points box

From the notes: a small box at the right of the screen shows the war points each side has in the player's wars.

- It sits under the date and speed column, top right, while the player is at war. One line per war:
  the enemy leader's flag color and name, the player's side's points (green when positive, red when negative),
  and both leaders' war support ("Muberk · +34 · Support 72 / 45"). More than three wars show the three
  largest and "+2 more".
- Clicking a line opens the peace dialog when a peace can be offered, or the Military panel's war
  otherwise.

### The peace dialog and the map

From the notes: provinces in the peace dialog are only names, so they are hard to find. Highlight the provinces;
clicking a province on the map ticks it in the dialog and the other way round; the dialog can be dragged so the
map can be seen.

- While the dialog is open, every province that can be taken is outlined on the map in the
  player's color, and ticked ones are filled with it. Hovering a row in the list highlights its province, and
  clicking a takeable province on the map ticks or unticks it instead of opening the province panel. Other map
  clicks do nothing. The camera moves as usual; the clock stays paused.
- The dialog is dragged by its title bar. It opens centered every time; the position isn't kept.
  The event and notice pop-ups can be dragged the same way.

### Splitting armies and fleets

From the notes: instead of splitting in half, the player picks the regiments to split off (as in grand strategy
games that allow it). The same for fleets.

- Today a split alternates regiments by type, so each half has a similar mix; fleets can also split off their
  deep-water ships.
- **Split** opens a list of the army's regiments with a tick box each and the buttons **Split
  selected** and **Split in half** (today's rule). The new army takes the ticked regiments, at least one, and not
  all. The commander stays with the old army. An army in battle or retreating can't split, as today. Fleets get
  the same list, and keep the deep-water split as a third button.

### Assigning a commander from the army

From the notes: clicking an army or fleet, then its commander, opens a list of commanders; clicking one assigns
them, or moves them from the army they lead.

- The rules already exist: assigning a commander who leads another army swaps the two, and neither army may be in
  battle. This is interface only.
- The leader line in the army and fleet panels becomes a button. Its list shows every hired
  commander (or admiral) with their stats and their army ("Idle" when free); clicking one assigns them. Hiring new
  candidates stays in the Military and Navy panels.

### Editing a trade route

From the notes: an existing route can switch the good it trades, or switch between buying and selling.

- An **Edit** button on a route changes its good, its direction or both. The route keeps its trade
  relationship (editing beats closing and reopening, which starts again at 20) and costs **half** an opening's
  price. It is refused when the same partner, good and direction already has a route. Domestic routes can change
  their good only. A sea route's cargo needs are checked again as for a new route.

### Map modes

From the notes: the Legitimacy map mode only matters to Aidmir.

- The Legitimacy button shows only for a country whose faction has a regional meter (Aidmir today).
- The note's line about the trade routes map mode stops mid-sentence ("Map mode trade routes are"). It is put off
  until later (developer, 2026-12-18) and kept in [Open Questions](open-questions.md#7-the-trade-routes-map-mode).

### Province panel tabs

From the notes: the overview, population, buildings, army and navy sections are all on one page (the line stops
mid-sentence; this reading is inferred). Split them into tabs: Overview, Buildings, Army, and Navy for a coastal
province.

- **Overview:** the header, foreign relationship and Diplomacy, population (and its classes after
  Project 17), infrastructure, stability, revolt risk, legitimacy, production, colonization. **Buildings:** slots,
  buildings and Build. **Army:** Recruit and the armies standing in the province. **Navy** (coastal provinces only):
  Shipyard and Military port, each saying what it needs when the building is missing.
- A foreign province shows Overview only. The chosen tab is kept when another province is selected.
  Sea zones and wasteland are unchanged.

### News from abroad

From the notes: news from abroad no longer stops the clock and closes by itself after a while. It opens at the
lower right of the screen instead of the center, and can be dragged.

- This changes a decided rule ("Notices pop up with one button and hold the clock like events") for world news
  only.
- Only world news (wars, peaces, alliances and the like between other countries) changes. Events,
  battles, the player's own news and anything with a choice still hold the clock in the center.
- A news card stays **10 seconds** (real time, paused while the pointer is over it), stacks with up
  to three others, newest on top, and is dragged as one stack. Clicking it opens the World log. Built in Phase
  15c: see [UI and Controls](17-ui-controls.md#as-built-in-phase-15c) and
  [Trade](09-trade.md#as-built-in-phase-15c).

---

## Project 16: Armies, navies and heritage

### Already in the game

These lines from the notes are already true and need no work: armies and fleets move at the speed of their
slowest member; refilling a regiment's losses costs equipment; heavy units already cost more equipment to train
(10 and 15, light units 0); Rangers already get +100% attack and defense in mountains.

### Unit stats

From the notes (attack / defense):

| Class | Unit | Today | Update 1 | Shape |
|---|---|---|---|---|
| Light infantry | Footman | 6 / 4 | 6 / 4 | Default |
| Light infantry | Pikemen | 6 / 4 | **5 / 5** | Defensive |
| Heavy infantry | Legionary, Halberdiers | 8 / 8 | 8 / 8 | Balanced |
| Heavy infantry | Heavy Pikemen | 8 / 8 | **6 / 10** | Defensive |
| Heavy infantry | Arquebusiers | 8 / 8 | **10 / 6** | Aggressive |
| Light cavalry | Scouts | 5 / 3 | **5 / 4** | Default |
| Light cavalry | Pistolier | 5 / 3 | **6 / 3** | Aggressive |
| Light cavalry | Dagorian Nomads | 5 / 3 | **5 / 4** | As Scouts |
| Heavy cavalry | Imperial Knights, Knights of the White Mountain | 10 / 7 | 10 / 7 | Aggressive (shock) |
| Heavy cavalry | Questing Knights | 10 / 7 | **8 / 9** | Defensive |
| Heavy cavalry | Knights of the Realm | 10 / 7 | **9 / 8** | Balanced |
| Heavy cavalry | Cataphracts | 10 / 7 | **9 / 6**, a little cheaper | Shock, weaker than Imperial Knights |

- Auxiliary units are unchanged.
- "Aggressive", "Defensive" and "Balanced" describe the stats and appear in the unit's tooltip and
  wiki entry; they are not a rule of their own.
- Cataphracts cost **50 gold** (heavy cavalry 60) and keep halved terrain penalties.
- Units the notes don't name (militia, conscripts, levy farmers, levies, slave infantry, spearmen,
  horsemen and the special units) are unchanged.
- Built in Phase 16a: see [Units](10-units.md#as-built-in-phase-16a).

### Rosters

From the notes: Aidmir can train Footmen. Some minor nations have their own units:

| Country | Units added to the minor roster (levies, spearmen, horsemen) |
|---|---|
| Order of the White Mountain | Knights of the White Mountain |
| Black Forest tribes | Forest Rangers |
| Eccitia | Eccitian Legionary |
| Dagoria | Dagorian Nomads, Scouts |
| Steppe | Cataphracts, Scouts |
| Ipiron, Sarga | Pikemen, Heavy Pikemen |

- Dagorian Nomads and Eccitian Legionaries are mercenaries for the factions that hire them today
  (Seirone, Aidmir). For Dagoria and Eccitia they are ordinary units, recruited with manpower at normal cost.
- **Forest Rangers** are a new special unit with the Rangers' stats (light infantry, 6 / 4, mobility
  6, 12 months to train), +100% attack and defense in forest and +50% in jungle, instead of the Rangers' mountain
  and hill bonuses.
- Built in Phase 16a: see [Units](10-units.md#as-built-in-phase-16a).

### Mobilization

From the notes: base units can only be trained during a war and are disbanded automatically when the war ends. A
standing army (light infantry and above) can be trained and kept in war and peace alike.

- Base units are militia, conscripts, levy farmers, levies and slave infantry. Auxiliaries count as
  standing units. "During a war" means while the country is in at least one war or a great revolt against it is
  under way (decided 2026-12-19); the last peace disbands its base regiments on the next day, giving back their manpower as an ordinary disband, and cancels base regiments still in
  training with a full refund.
- **Starting armies** are at peace on day one, and about half their regiments are base units today.
  In the 149 scenario every two starting base regiments become one regiment of the country's cheapest light
  infantry (rounded up), so the starting forces stay comparable (upkeep 0.4 becomes 0.5 a pair). Rebels are
  unaffected.
- **Muberk** has no light infantry and gets none: its starting Conscripts become **Legionaries**, one for every two
  (14 become 7), keeping its lore of conscripts raised for war beside elite infantry (developer, 2026-12-18). Its
  peacetime army costs about 7 gold a month in upkeep instead of 2.
- The AI recruits base units only at war and its crisis rules (shedding regiments when broke) skip
  them at peace, since they are gone.
- Built in Phase 16a: see [Battle and War](11-battle-and-war.md#as-built-in-phase-16a) and
  [AI](16-ai.md#as-built-in-phase-16a).

### Navy

From the notes: the **Galleon** is unlocked by researching Galleons, after the gunpowder weapons upgrade. It is
smaller than a carrack but bigger than a caravel, faster than a carrack but slower than a caravel, heavily armed
with cannons: attack like a carrack's, defense weaker than a carrack's, and it can sail the deep sea. Repairing a
damaged ship costs equipment.

- Galleon: attack 8, defense 4, hull 35, speed 6, morale 3, 40 gold, 20 goods, 120 days, crew 200,
  10 equipment, upkeep 1 gold and 0.4 food, cargo 1, deep water. It doesn't count for the carrack rule (the
  carrack's extra damage to galleys). Naval Gunnery applies to it as to carracks.
- **Galleons** is a new military research project costing 15,000, requiring Gunpowder Weapons.
  Research can now unlock a ship type.
- Repair costs **1 equipment per 5 hull** repaired, with gold and crew as today. Without the
  equipment the ship isn't repaired that day.
- The AI builds Galleons instead of carracks for its deep-water fleets once it has them.
- Built in Phase 16b: see [Navy](12-navy.md#as-built-in-phase-16b), [Research](13-research.md#as-built-in-phase-16b)
  and [AI](16-ai.md#as-built-in-phase-16b).

### Heritage

From the notes: each country can have a small passive, sometimes with a cost, similar to national spirits in
other grand strategy games. The game calls it **Heritage** (decided 2026-12-18), since `culture` already names
the dynasty name lists in the country data.

| Heritage | Who | From the notes | Filled in |
|---|---|---|---|
| Island Nation | Mercia | Ships cost 10% less; build and refit 10% faster | Gold and goods cost −10%; build and refit days −10% |
| Exiles | Seirone | Starting provinces have 15% more population at the start | Applied once to the 149 scenario; shown as a description only after |
| Slave Economy | Aidmir | Conquest enslaves 50% of a new province's people (decided 2026-12-18, up from 30%), with bonus gold for the new slaves; masters pay less tax on slaves (from the Economy note) | **1 gold per 1,000** new slaves, at once; Aidmir's slave tax is set in Project 17. The cost: a region over 40% slaves loses legitimacy faster, (−0.5 a month on top of the −0.5 drift, as built in Phase 12b), so a new region starting at 30 rebels in about 30 months unless an army suppresses it there |
| Imperial Pluralism | Muberk | Non-core territory becomes core 10% sooner, and coring costs 10% less | Integration's wait, time and gold are each 10% less (see Cores and integration in Project 15) |
| Land of Abundance | Every Kush kingdom | Population grows 5% faster in Kush lands | Growth ×1.05 in provinces of the five Kush regions |
| Explorers | Leon | Terrain penalties −10% | Combat terrain penalties are 10% smaller, and terrain movement cost is 10% lower |
| Knightly State | Order of the White Mountain | Heavy cavalry 10% stronger, 10% more expensive | +10% attack and defense, +10% gold |
| Forest Folk | Black Forest tribes | +10% attack and defense in forest | As written; name is a proposal |
| Nomadic Tribes | Dagoria, Steppe | Light cavalry 10% stronger | +10% attack and defense |

- A heritage belongs to a country (so minor nations without a faction can have one); every Kush kingdom has Land
  of Abundance. Countries not listed have none.
- The Faction panel (or, for a minor, the Diplomacy view) shows the heritage's name, a line of description and
  its effects. A wiki article, "Heritage", lists them all.
- The 50% enslavement and its gold need a soak check that AI Aidmir garrisons its conquests often enough not to
  lose them all to slave rebellions.
- Built in Phase 16c: see [Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-16c).

---

## Project 17: Economy

### Social classes

From the notes: a province's people are split into classes. In an unbuilt, undeveloped province almost everyone
is a serf (or small farmer) under a handful of nobles (2-5%). Each class pays tax and wants goods and luxuries
differently:

| Class | Who | Tax | Needs besides food |
|---|---|---|---|
| Slaves | Only in factions with slavery. Cover serf and low-wage jobs | Their masters pay little | A very little goods |
| Serfs | Everyone without a job; can take any job, some after education | A little | A little goods |
| Low-wage workers | Farmers (farm, irrigation), fishermen (fishing port), miners (mine). No education | Marginally more than serfs | Goods |
| Middle class | Craftsmen (workshop), artisans (artisan guild), teachers (school), guards (patrol office, fortress), shipbuilders (shipyard), drill officers (barrack, stable, military port), merchants (merchant guild, market, trading port), palace staff (royal palace). Some education | More than low-wage workers | Goods and a few luxuries |
| Elites | Civil servants (governor's office, tax office), scholars (university, royal palace), doctors (infirmary). Highly educated | High | Goods and more luxuries |
| Nobles | Own the land the serfs work; some work in the governor's office | Highest | Goods and many luxuries |

Having more middle class and elites raises a province's tax, but they need more goods and luxuries to stay
content.

- **Nobles** are 3% of a province's free people, kept as the population grows or shrinks; they
  never come from serfs. Everyone else free is a serf until hired.
- **Tax per 1,000 people a month** (tuning values; today everyone pays 0.02):

  | Slaves | Serfs | Low-wage | Middle | Elites | Nobles |
  |---|---|---|---|---|---|
  | 0.0095 (Aidmir 0.007125) | 0.01 | 0.025 | 0.1 | 0.3 | 0.34 |

  These are then multiplied by today's modifiers (buildings, tax level, stability, cores). The target for tuning:
  every faction's tax at the 149 start within ±10% of today's, so the start plays as it does now and growth comes
  from building. As tuned in Phase 17a (slaves from 0.008 and nobles from 0.3), every playable country's
  first-month tax is within ±10%, Aidmir's measured without its heritage cut (with it, about 13% lower).
- The slave tax replaces today's "masters pay 80% of a free person's tax". Aidmir's lower rate (−25%, the
  heritage stat `tax.slaves`) is the cost side of its Slave Economy heritage.

### Jobs and staffing

From the notes: each building hires people for its jobs, up to its capacity, and works in proportion to the share
of its jobs filled. A mine hiring 1,000 serfs as miners works at 100%; with only 500 serfs left it works at 50%.
Hired workers earn their job's wage and pay more tax. Some jobs need education and take longer to fill. The royal
palace is fully staffed at the start.

- **Jobs per building** (tuning values):

  | Building | Jobs |
  |---|---|
  | Farm, irrigation, mine | 10,000 low-wage |
  | Fishing port | 6,000 low-wage |
  | Workshop | 5,000 middle |
  | Artisan guild | 4,000 middle |
  | Patrol office, fortress | 2,000 middle |
  | Shipyard | 3,000 middle |
  | Barrack, stable, military port | 1,000 middle |
  | Merchant guild, trading port, market | 2,000 middle |
  | School | 1,000 middle |
  | Royal palace | 2,000 middle, 1,000 elites |
  | Tax office, governor's office | 2,000 elites |
  | University | 2,000 elites |
  | Infirmary | 1,000 elites |

- **Hiring** happens on the 1st of each month from the province's serfs (and, in a slave faction,
  its slaves first for low-wage jobs; they stay slaves and pay slave tax). Each building fills up to a share of its
  jobs a month: **25%** for low-wage jobs, **10%** for middle, **5%** for elites (tuning values). A school in the
  province doubles these. When serfs run out, buildings stay partly staffed; buildings hire in the order they were
  built.
- **Staffing scales the building's effect**: output, bonuses and capacities (a half-staffed fortress
  gives +10% defense and a 35-day siege, half its extra 50 days; a half-staffed military port holds half its
  ships). It multiplies with research efficiency.
- Today's base output (farming and infrastructure) needs no staff. Slave labor's bonus (+1%
  production per 2% slaves) now applies to that base output only, since slaves working in buildings already count
  as their staff.
- Every building in the 149 scenario starts fully staffed, drawn from its province's serfs.
- **People lost** (plague, famine, war) come from every class in proportion, and buildings rehire.
  A building destroyed or a province lost returns its workers to serfs. **Conquest enslaves** serfs first, then
  low-wage workers. A new colony is all serfs and its 3% nobles; emigrants leave from every class, like any
  loss, and emigrants and settlers arrive as serfs.

Built in Phase 17a (2026-12-20); see [Resources and Economy](04-resources-economy.md#as-built-in-phase-17a) and
[Buildings](05-buildings.md#as-built-in-phase-17a). The market, governor's office and infirmary in the jobs table
come with their buildings in 17b.



### Needs and contentment

From the notes: each class wants goods and luxuries besides food. A class with all its needs met is **happy** and
gives a stability bonus (serfs and low-wage workers want no luxuries, so they are never happy, only content). A
class with food and goods but not luxuries is **content**: no bonus, no penalty. A class short of food or goods is
**unhappy** and gives a stability penalty.

- **Needs per 1,000 people a day** (as proposed, before Phase 17b's tuning; before then 0.02 food, 0.01 luxuries
  for every free person, and no goods):

  | | Slaves | Serfs | Low-wage | Middle | Elites | Nobles |
  |---|---|---|---|---|---|---|
  | Goods | 0.0001 | 0.0002 | 0.0005 | 0.002 | 0.004 | 0.005 |
  | Luxuries | — | — | — | 0.01 | 0.03 | 0.05 |

  Food stays as today for everyone. The target for tuning: at the 149 start every playable country makes more
  goods than its people need (about 20% to spare) and meets about as much luxury demand as today, so the start
  plays as it does now and a growing middle class is what pushes the player to build workshops and artisan guilds.
  Built in Phase 17b with goods × 0.7 and luxuries × 6.3, which meet the target: goods needs are 49% of the goods
  made at the start and luxury demand is within 0.4% of before (see
  [Resources](04-resources-economy.md#as-built-in-phase-17b)).
- Construction pays its goods when ordered, as today; needs take from what is left each day. A
  class short of part of a need is unhappy in that proportion (meeting 70% of its goods leaves 30% of it unhappy).
- Needs come from the **national stockpiles**, as luxuries do today; when a stock can't meet the
  whole demand, every class gets the same share, except in a province with a Market (below).
- **Stability**: the province's local target gains up to **+10** in proportion to the share of its
  people who are happy and loses up to **−20** in proportion to the share who are unhappy, each class weighted by
  the tax it pays (so a province's nobles and elites count for more than its serfs); the national target
  takes the same from the whole country's people. This replaces today's luxury bonus and food penalty. A happy
  class also pays **+10%** tax, as satisfied luxury demand does today. Built in Phase 17b: the happy share counts
  only the classes that want luxuries, and a province's local cause is its contentment against its country's
  (see [Government](06-government.md#as-built-in-phase-17b)).

### New buildings

From the notes:

- **School:** some jobs need education and take serfs longer to learn. A school helps serfs learn the skills of
  their new jobs. One per province.
- **Governor's office:** runs the province's bureaucracy, hiring nobles and educated workers. A building with
  several uses: a small stability bonus and a tax bonus.
- **Market:** a gold building. It buys and sells goods and services and earns passive revenue. It handles the
  province's domestic trade: it buys what the province lacks from the reserve and sells what its people need,
  earning gold. People still consume their goods and luxuries.
- **Infirmary:** improves public health. It halves plague deaths and raises population growth by lowering deaths
  and lengthening lives.

| Building | Cost | Effect | Limit |
|---|---|---|---|
| School | 80 gold, 40 goods, 180 days | Doubles its province's hiring speed | One per province |
| Governor's office | 120 gold, 60 goods, 240 days | +10% tax, +5 local stability | One per province |
| Market | 100 gold, 50 goods, 180 days | Its province's needs are met first from the national stocks; earns gold equal to 20% of the value of the goods and luxuries its province consumes (goods 2.7 gold, luxuries 0.025 gold a unit, as tuned in Phase 17b) | One per province |
| Infirmary | 100 gold, 50 goods, 240 days | Plague deaths in its province halved; +0.25% population growth a year | One per province |

- The governor's office's jobs are elite (the note's "nobles" already pay noble tax, so hiring them
  would change nothing). The market doesn't replace domestic trade routes, which keep working as today. Built in
  Phase 17b with 2,000 elites for the governor's office (1 gold a month), 2,000 middle for the market and 1,000
  elites for the infirmary (0.5 gold a month each); each effect scales with staffing (see
  [Buildings](05-buildings.md#as-built-in-phase-17b)).

### The province's classes on screen

From the notes: the province overview shows each class's people, their share of the population, and their share
of the province's tax.

- **(Proposed)** The Economy panel adds a line per class across the country, and the wiki gets a "Social classes"
  article.

### Minerals and equipment

From the notes: minerals and equipment pile up while armies can't use them; the player can't train elite units
for lack of gold, not equipment. Reduce mineral production a little and make equipment cost more minerals.

- Measured on 2026-12-18 in a 20-year all-AI run: Aidmir held 1.4 million minerals and 155,000 equipment.
- A mine's flat bonus drops from +5 to **+3** a day; a workshop turns 5 minerals into **3** equipment (from 5).
- Heavy infantry needs **15** equipment (from 10), heavy cavalry **25** (from 15); refilling uses the same. The AI
  stops valuing minerals above two years of its workshops' use.
- Built in Phase 17c (2026-12-20); see [Resources and Economy](04-resources-economy.md#as-built-in-phase-17c) and
  [Units](10-units.md#as-built-in-phase-17c).

### Terrain and population

From the notes: more people live in mountains and hills. Leon, Alcarena and Villalumbre are plains with a river.
Aidmir's masters pay less tax on slaves (in the classes table above).

- Starting population: every mountain province's population is doubled and every hill province's multiplied by
  1.3, rounded to the nearest 1,000 with halves rounding up (populations are set by hand per province,
  28,000-60,000 in mountains and 70,000-300,000 in hills). As built in Phase 17c, 76 provinces changed and the
  world grows from 45,536,700 to **49,293,600**, inside the 35-55 million the base-pack test allows.
- Leon, Alcarena and Villalumbre become plains and gain the river feature, with the populations
  the usual rule gives (plains 150,000, ×1.5 on a river, ×2 for a capital): Leon 450,000 (from 300,000),
  Alcarena and Villalumbre 225,000 each (from 40,000).
- Alcarena and Villalumbre lose their minerals when they become plains; Leon's mainland is mountains, so the loss
  is marginal (developer, 2026-12-18). Built in Phase 17c, with Mercia's capital gaining minerals; see
  [Map and Provinces](03-map-and-provinces.md#terrain-and-farming).

### AI

- The AI values a building by its output plus the tax its new workers add, minus the goods and luxuries they'll
  need; it builds schools where jobs wait, and markets and infirmaries in its largest provinces. Built in Phase
  17c; see [AI](16-ai.md#as-built-in-phase-17c).

### Balance follow-ups

The soak is re-measured after Project 17 for the parked follow-ups (Seirone's bribes, Leon's bond, the Kush
throne, Mercia's raids, and how often Kush goes to war).

---

## Research

The "Research Update" note is still to be written. Update 1 adds only the Galleons project (Project 16).

## Saves

Saves load only on the build that made them until release, so each project's changes need no save migration.
