# Phase 16: Armies, navies and heritage (Design)

Date: 2026-12-19. Status: awaiting the developer's approval.
Roadmap: [Phase 16](../../design/roadmap.md). Source doc: [Update 1](../../design/20-update-1.md#project-16-armies-navies-and-heritage),
whose (Proposed) fills the developer accepted on 2026-12-19, with the Galleon's attack corrected (below). Rules it
changes: [Units](../../design/10-units.md) (stats, rosters, mercenaries), [Battle and War](../../design/11-battle-and-war.md)
(mobilization at peace), [Navy](../../design/12-navy.md) (the Galleon, repair), [Research](../../design/13-research.md)
(unlocking a ship), [Factions](../../design/02-factions.md) and [Faction Mechanics](../../design/15-faction-mechanics.md)
(heritage, Aidmir's enslavement), [AI](../../design/16-ai.md) (recruiting, ships). Builds on the merged Phases 1-15.

## Intent

Play-testing found that armies, navies and countries feel alike. Phase 16 gives them character:

- **Units** get stats that match their role (a defensive pike line, an aggressive arquebus line), Aidmir gets
  Footmen, and six minor nations get their own units.
- **Mobilization:** base units (militia, levies and the like) are raised only for a war and go home when it ends;
  a country's standing army is light infantry and better.
- **The Galleon** joins the navy through research, and repairing a ship costs equipment.
- **Heritage:** many countries get a small passive, sometimes with a cost, that marks them out.

## Delivery: three PRs

| PR | Branch | What it delivers | What the developer plays |
|---|---|---|---|
| **16a** | `phase-16/armies` | **Unit stats** and their shape labels, **rosters** (Aidmir's Footmen, the minors' own units, Forest Rangers), **mobilization** (base units only at war, the starting armies converted, the AI) | Start a game and see the new standing armies; go to war, raise levies, make peace and see them go home |
| **16b** | `phase-16/navy` | The **Galleon** and the **Galleons** research project that unlocks it, **repair paid in equipment**, the AI building Galleons | Research Galleons, build and refit one, fight with it, repair it |
| **16c** | `phase-16/heritage` | **Heritage** for every listed country: data, effects, the Faction panel and Diplomacy view, the wiki article, the Aidmir soak check | Play Aidmir, Mercia or a Kush kingdom and see the heritage at work |

Each PR merges before the next starts, and each has its own plan. 16a changes every starting army, so it gets its
own soak run before anything is layered on it.

## Decided with the developer (2026-12-19)

- Update 1's Project 16 is accepted as written, including every (Proposed) fill.
- **The Galleon comes armed with gunpowder weapons:** it can't be built until its own research project,
  **Galleons**, is finished, and Galleons can't be started until Gunpowder Weapons is finished. So its own attack
  is a carrack's after Gunpowder Weapons (8 × 2 = **16**), and Gunpowder Weapons doesn't raise it again. Naval
  Gunnery's +10% applies to it as to carracks. (Update 1 said "attack 8, like a carrack's"; that was a
  carrack's attack before the research.)
- Three PRs (above).
- **"At war" for mobilization** is a declared war or a great revolt against the country; ordinary local rebels
  don't count (option A of three).
- Muberk's starting Conscripts become Legionaries, one for every two (decided 2026-12-18, in Update 1).

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | **Three PRs** (armies, navy, heritage), each played and soaked on its own | Three reviews; a balance change is traced to one system |
| B | Two PRs: armies and navy together, then heritage | Fewer reviews, but land and sea balance move at once |
| C | One PR | Simplest, but the largest PR yet and the hardest soak to read |

**Heritage as data (chosen):** each heritage is a list of effects in a new data file, in the stat-and-amount form
research and faction bands already use, read through the same bonus lookups; the engine adds the few stats
heritage needs. Bespoke code per heritage was set aside: it would make a heritage a code change, against the
project's rule that content changes need no code.

## Rules: armies (16a)

### Unit stats

Attack / defense, set in `content/base/common/units.json` on the unit (its `stats`), the class values unchanged:

| Unit | Today | Phase 16 | Shape |
|---|---|---|---|
| Pikemen | 6 / 4 | **5 / 5** | Defensive |
| Heavy Pikemen | 8 / 8 | **6 / 10** | Defensive |
| Arquebusiers | 8 / 8 | **10 / 6** | Aggressive |
| Scouts | 5 / 3 | **5 / 4** | — |
| Pistolier | 5 / 3 | **6 / 3** | Aggressive |
| Dagorian Nomads | 5 / 3 | **5 / 4** | — |
| Questing Knights | 10 / 7 | **8 / 9** | Defensive |
| Knights of the Realm | 10 / 7 | **9 / 8** | Balanced |
| Cataphracts | 10 / 7 | **9 / 6**, **50 gold** (heavy cavalry 60) | Aggressive |
| Legionary, Halberdiers | 8 / 8 | unchanged | Balanced |
| Imperial Knights, Knights of the White Mountain | 10 / 7 | unchanged | Aggressive |

- Cataphracts keep their halved terrain penalties (`terrainPenaltyPercent: 50`).
- Every other unit (Footman, militia, conscripts, levy farmers, levies, slave infantry, spearmen, horsemen, the
  auxiliaries and the special units) is unchanged.
- **The shape** (aggressive, defensive, balanced) is a label only: an optional field on the unit, shown in the
  unit's tooltip and its wiki entry. A unit without one shows none. It changes no rule.

### Rosters

- **Aidmir** adds **Footman** to its roster.
- **Minor nations** keep the minor roster (levies, spearmen, horsemen) and add their own units:

| Country | Adds |
|---|---|
| Order of the White Mountain (`white_mountain`) | Knights of the White Mountain |
| Black Forest tribes (`black_forest`) | Forest Rangers (new) |
| Eccitia (`eccitia`) | Eccitian Legionary |
| Dagoria (`dagoria`) | Dagorian Nomads, Scouts |
| Steppe (`steppe`) | Cataphracts, Scouts |
| Ipiron (`ipiron`), Sarga (`sarga`) | Pikemen, Heavy Pikemen |

  Other minors (`archipelago_natives`, the dormant countries) keep the plain minor roster.
- **A unit is ordinary for its home country.** Dagorian Nomads stay mercenaries for Seirone and Eccitian
  Legionaries for Aidmir (gold only, ×1.5 cost and upkeep, a contract), with today's gates. For Dagoria and Eccitia
  they are recruited like any unit, with manpower and training at normal cost, and with no gate. Likewise Knights
  of the White Mountain are ungated for the Order. The data says which countries a unit is home to. Only the
  mercenary contract and the gate are skipped at home: a special unit (the Eccitian Legionary) keeps its special
  cost and stats *(builder check; my call)*.
- **Forest Rangers** (`forest_rangers`) are a new special unit: light infantry, 6 / 4, mobility 6, 12 months to
  train (set on the unit, as the Rangers' are), the special cost raise, tags as the Rangers'. In combat they get
  **+100% attack and defense in forest** and **+50% in jungle**, instead of the Rangers' mountain bonus. Their
  name, description and wiki entry are new text.

### Mobilization

- **Base units** are the units of class `base` that countries recruit: militia, conscripts, levy farmers, levies
  and slave infantry. Rebels are unaffected. Auxiliaries and everything above count as **standing** units.
- **"At war" means a declared war or a great revolt** (decided 2026-12-19): the country is in at least one war, or
  a great revolt against it is under way (one in `state.greatRevolts` naming it: Muberk's civil war, a slave
  rebellion, colonies rising). Ordinary rebels in a province don't count; the standing army deals with them.
- **Recruiting a base unit needs a war:** while the country isn't at war in that sense, it is refused with a
  reason ("Only in a war or a great revolt"), greyed in the recruit list with that reason as its tooltip.
- **At peace, base regiments go home:** on the first day a country is no longer at war (its last war ended and no
  great revolt against it remains), every base regiment it has is
  disbanded as an ordinary disband (manpower back to the pool, capped at the maximum; slaves as a disband returns
  them today), and every base regiment it has in training is cancelled with a **full refund**. An army left with no
  regiments is removed, and its commander becomes unassigned. A notice tells the player how many regiments went
  home ("12 levy regiments went home"); the AI gets none.
- **Mercenaries** are never base units, whatever their class.
- **The AI** recruits base units only at war, in the same sense (its recruit choice skips them at peace), and its crisis rules don't
  pick base regiments at peace, since none are left.

### Starting armies

- In the 149 scenario (`scenarios/149/armies.json`), every two base regiments in an army entry become **one
  regiment of the country's cheapest light infantry** (non-special light infantry on its roster, lowest gold;
  ties by roster order), rounded up per entry. Upkeep moves from 0.4 to 0.5 gold a pair. Mercenaries and fleets
  are unchanged.
- **Muberk**, with no light infantry, gets **Legionaries** instead, one for every two Conscripts (14 become 7).
- The counts after the change, per country, are pinned by the base-pack test. Today's base regiments: Aidmir 18,
  Leon 12, Muberk 14, Seirone 3, Mercia 2, the Kush kingdoms 2-5 each, the minors 1-6 each.

### Wiki and docs (16a)

- The wiki's units, recruiting, armies and mercenaries articles cover the new stats and shapes, the rosters, home
  units and mobilization; a new entry for Forest Rangers.
- [Units](../../design/10-units.md) and [Battle and War](../../design/11-battle-and-war.md) get "As built in Phase
  16a"; [AI](../../design/16-ai.md) records the recruiting change.

## Rules: navy (16b)

### The Galleon

| | Galleon | (Caravel / Carrack today) |
|---|---|---|
| Attack / defense | **8 / 4**, with a built-in +100% attack (16) | 3 / 3, 8 / 6 |
| Hull, speed, morale | 35, 6, 3 | 20, 8, 2 / 50, 5, 3 |
| Cost | 40 gold, 20 goods, 120 days | 20, 10, 90 / 60, 30, 180 |
| Crew, equipment | 200, 10 | 100, 5 / 250, 15 |
| Upkeep | 1 gold, 0.4 food | 0.5, 0.2 / 1.5, 0.5 |
| Cargo, deep water | 1, yes | 1, yes / 2, yes |

- It is built and refitted like caravels and carracks (it has cargo): built as a cargo ship for the merchant
  fleet, then refitted into a warship.
- **Research:** its gunpowder is built in as **+100% attack in the same sum research percents join**, so it
  tracks a carrack after Gunpowder Weapons exactly: 16 alone, 16.8 with Naval Gunnery 1, 18.4 with Naval Gunnery
  3, as a carrack. Gunpowder Weapons adds nothing more to it; Naval Gunnery adds +10% a level, as to carracks
  *(builder check; my call, so "matches a carrack's" holds at every Gunnery level)*. `warship.upkeep` applies to it like any warship. It doesn't count for the **carrack rule** (the
  carrack's extra damage to galleys), and gets no deep-water bonus of its own.
- Ship types become data-driven enough to add it: the Galleon is a fourth type everywhere the three are listed
  (ships.json, the type list, the views, the wiki).

### Research unlocks a ship

- **Galleons** is a new military project costing **15,000**, requiring **Gunpowder Weapons**. Its effect is an
  unlock: `ship.galleon`.
- Research unlocks join today's single unlock (`heir.daughter`). A ship type with an unlock can't be built until
  the country has it: the build button is greyed with the reason ("Needs the Galleons research"). Ships already
  built are never taken away.

### Repair costs equipment

- A docked ship's repair also pays **1 equipment per 5 hull** repaired, as well as today's gold and crew, on a new
  equipment line for repairs. Without enough equipment the ship isn't repaired that day (as with gold or crew
  today), so it isn't repaired that month while the shortage lasts.

### The AI (16b)

- Once a country has the Galleons research, it builds **Galleons instead of carracks** for its deep-water fleets.
  Caravels stay as they are. The AI's research choice may pick Galleons by its usual rule.

### Wiki and docs (16b)

- The wiki's ships, navy and military research articles cover the Galleon, its research and repair's equipment.
- [Navy](../../design/12-navy.md) and [Research](../../design/13-research.md) get "As built in Phase 16b".

## Rules: heritage (16c)

### What a heritage is

- A **heritage** belongs to a **country** (so minors without a faction can have one): a name, a line of
  description and a list of effects. Countries not listed have none. They are data in a new file under
  `content/base/common/`, checked by Zod; each effect names a stat the engine knows (an unknown stat is a load
  error, as for faction stats).
- Heritages are passive and permanent: no decision changes them in this phase.

### The heritages

| Heritage | Who | Effects |
|---|---|---|
| **Island Nation** | Mercia | Ships cost 10% less gold and goods; build and refit days −10% |
| **Exiles** | Seirone | Its starting provinces have **15% more people** in the 149 scenario (rounded to whole people); after the start, a description only |
| **Slave Economy** | Aidmir | A conquest ceded at peace enslaves **50%** of its people (up from 30%), and pays **1 gold per 1,000** new slaves at once. The cost is the existing one: a region over 40% slaves loses legitimacy faster |
| **Imperial Pluralism** | Muberk | Integration's wait, months and gold are each 10% less |
| **Land of Abundance** | Every Kush kingdom | Population growth ×1.05 in its provinces in the five Kush regions |
| **Explorers** | Leon | Combat terrain penalties 10% smaller; movement terrain cost 10% lower (below) |
| **Knightly State** | Order of the White Mountain | Heavy cavalry +10% attack and defense, +10% gold |
| **Forest Folk** | Black Forest tribes | Every unit +10% attack and defense in forest |
| **Nomadic Tribes** | Dagoria, Steppe | Light cavalry +10% attack and defense |

- **Exiles** is applied to the scenario's population numbers for Seirone's starting provinces, once, in the data.
- **Slave Economy:** the 50% replaces Aidmir's `slaves.conquest` share of 30; the gold is the heritage's effect.
  Aidmir's slave tax is Project 17's.
- **Explorers' movement:** the terrain cost of every terrain but plains is 10% lower, never below plains' (hills
  1.5 becomes 1.35, mountains 2 becomes 1.8).
- **Land of Abundance:** the five Kush regions are `north_kush`, `white_kush`, `central_kush`, `west_kush` and
  `southern_kush`; "×1.05" scales the province's growth rate, not adds 5 points.
- Percentages that reduce a cost round as today's costs do.

### On screen (16c)

- The **Faction panel** shows the player's heritage under the faction's name: its name, its description and one
  line per effect.
- The **Diplomacy view** of any other country with a heritage shows it the same way, so every heritage is visible,
  including the federation members' (Dagoria and the Order belong to the federation faction, which has no panel of
  their own) *(builder check; my call)*.
- A new wiki article, **Heritage**, lists every heritage with who has it and its effects; the unit, ship,
  integration and slave articles link to it where a heritage changes them.

### The Aidmir soak check

- The soak reports, for each seed, how many provinces AI Aidmir conquered and how many it lost to slave
  rebellions. The plan records the figures before 16c, and the developer sees both. A seed in which Aidmir loses
  every conquest to slave rebellions is a finding for the developer, not a test failure to tune away.

### Wiki and docs (16c)

- [Factions](../../design/02-factions.md) and [Faction Mechanics](../../design/15-faction-mechanics.md) get "As
  built in Phase 16c"; Update 1's Project 16 sections drop "(Proposed)" as each PR lands, and the roadmap records
  each PR.

## Non-goals

- Project 17 (the class economy, Aidmir's slave tax, nobles, jobs, the mineral and equipment rebalance).
- New heritages, heritage decisions, or heritages that change during a game.
- Rebalancing auxiliaries, special units or the unit classes' own stats.
- Galleys or caravels changing; the carrack rule changing.
- Reloading old saves: saves from other versions are refused until the release.

## Anti-goals

- **A country with no army at peace:** after the conversion every starting country keeps a standing army
  comparable to today's (counted in regiments and upkeep), and the AI's peace build-up still works.
- **A peace that strands an army:** demobilizing never leaves an empty army counter, a commander leading nothing,
  or a regiment in training that never finishes.
- **A heritage that's invisible:** every heritage's effects are visible in the game, not only in the wiki.
- **A Galleon weaker than what it replaces:** after Gunpowder Weapons a Galleon's attack matches a carrack's.

## Completion criteria

For each PR, as well as the roadmap's "Done for every phase":

- **16a:** Unit tests pin the new stats and the Cataphracts' cost, each roster (Aidmir, each listed minor), home
  units (mercenary and gated for others, ordinary for home), Forest Rangers' terrain, the refusal of base units at
  peace and their recruiting during a great revolt, demobilization at the last peace and at a great revolt's end
  (disband, cancelled training refunded, empty army removed, the notice),
  and the AI skipping base units at peace. The base-pack test pins each starting army's regiments after the
  conversion. The AI soak passes; its report adds each major country's regiments and upkeep at the start and in
  year 20, recorded before and after the change. An e2e test recruits levies at war and sees them go home at peace.
- **16b:** Unit tests pin the Galleon's stats with and without each research, the unlock refusing a build, repair's
  equipment (paid, and repair skipped without it), and the AI choosing Galleons once researched. An e2e test
  researches Galleons (through the e2e hook), builds and refits one.
- **16c:** Unit tests pin each heritage's effect, and the load error for an unknown stat. A component test shows the
  heritage in the Faction panel and in another country's Diplomacy view. The soak reports Aidmir's conquests and losses. An e2e test
  opens the Faction panel as Mercia and reads Island Nation.
- All of `format:check`, `lint`, `typecheck`, `test`, `build`, `build:e2e` and `test:e2e` pass, and the soak
  passes, for each PR.

## Left to the builder

- How a unit's home countries and a country's roster additions are written in the data (on the unit, on the
  country or in rosters.json), and how the gate and mercenary checks read them.
- Where the demobilization runs (daily, or from the end of a war) and how its notice is worded, within the rule
  that it happens on the first day of peace.
- How ship types are listed once there are four, and how research unlocks are typed.
- The new stat names, which registry each joins, and how a heritage's effects reach the existing lookups.
- Each new localization key and its English text.
