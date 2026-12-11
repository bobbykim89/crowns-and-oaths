# Phase 11: Research (Design)

Date: 2026-12-10. Status: awaiting the developer's approval.
Roadmap: [Phase 11](../../design/roadmap.md). Source docs: [Research](../../design/13-research.md) (points,
categories, the starter tree), [Buildings](../../design/05-buildings.md) (the university, research links),
[Leaders and Succession](../../design/07-leaders-succession.md) (Engineer, Pious, Revision of Succession Law),
[Navy](../../design/12-navy.md#upgrades) (gunpowder, port capacity), [Battle and War](../../design/11-battle-and-war.md)
(sieges, fortress research), [Trade](../../design/09-trade.md) (the merchant cap), [UI and Controls](../../design/17-ui-controls.md)
(the R panel). Builds on the merged Phases 1-10.

## Intent

Until now a kingdom grows by building and conquering. Phase 11 adds the slow third way: **research**. The
Royal palace and **universities** produce research points every day; the player spends them on **projects** in
four categories (Production, Military, Government, Commerce). A finished project gives a small, lasting bonus to
buildings, units, ships or trade, or unlocks something new, such as naming a daughter as heir.

**Research is how the kingdom develops, not only how it upgrades.** The developer's long-term idea (after the
MVP) is a deeper society: a kingdom starts as mostly serfs, soldiers and a handful of nobles; as it builds,
serfs are hired as workers and then artisans, who pay more tax but need more to stay content, and research is
one of the things that moves them up. Phase 11 builds only the bonuses to buildings and units and the
efficiencies of the starter tree, but **the research system must be open to that expansion**: what a project
changes is named in data, and adding a new kind of change later (classes of people, their wants, laws, new
buildings) adds a stat name and its hook, without reworking projects, the panel or the research flow.

**Pacing (decided with the developer):** in the first decade a kingdom finishes a handful of level-I projects;
one full five-level line takes about a generation of steady work; the whole starter tree takes about a century
for a well-built kingdom. The starter tree is not the whole game's research: the society projects will come
later, so it leaves room in a game that runs from 149 to the year-500 choice.

"Readable systems" stays a pillar ([Overview](../../design/00-overview.md#pillars)): research per day shows its
sources; every project says exactly what it changes and what it needs; every bonus research gives shows in the
tooltip of the number it changes ("Crop Rotation II +20%" under a province's food); every new term links to
the wiki.

The developer judges the phase by playing: build a university and watch research per day rise; pick a project
in each category and watch them fill; finish Crop Rotation I and see the farms' food go up in the province
tooltip; boost research with gold; in 11b, finish Drill I and see the Research line in a battle's power
tooltip, and Naval Docks I raise a military port to 30 ships.

## Delivery: two PRs

| PR | Branch | What it delivers | What the developer sees |
|---|---|---|---|
| **11a** | `phase-11/research` | Research points (palace, university, Engineer and Pious); projects, the tree and its data; one active project per category; the pool; the gold boost; the stat registry and building efficiency; unlocks; the **Production** and **Government** projects; the university building; the Research panel (R); research per day in the top bar; the project-finished notice; the wiki | Build a university, pick projects, watch them fill, finish them, see farms, mines, workshops, tax offices and patrol offices do more; boost with gold; Revision of Succession Law lets a kingdom other than Seirone or Mercia name a daughter |
| **11b** | `phase-11/military-commerce` | The **Military** and **Commerce** projects and the hooks they need: army attack and defense, training time, supply limit, fortresses and sieges, the Battle Engine Siege Rig, military port capacity, gunpowder and naval gunnery, merchants, trade capacity, tariffs and trade-relationship growth | Finish Drill, Formations, Naval Docks, Gunpowder Weapons, Merchant Charters and see battles, ports, ships and trade routes change |

Each PR goes through the usual workflow (plan, approval, build, review, PR) and is play-testable on its own. In
11a the Military and Commerce tabs show greyed with "Arrives in Phase 11b".

## Decided with the developer (2026-12-10)

- **Scope now:** research improves buildings, units and the efficiencies of the starter tree. Later, after the
  MVP, it also drives the society expansion (serfs, workers, artisans, their tax and their wants); Phase 11 must
  leave the system open to it.
- **Pacing:** a handful of level-I projects in the first decade; a five-level line in about a generation; the
  whole starter tree in about a century for a well-built kingdom. This needs larger costs than the doc's
  proposal (300 for level I), under which a palace and two universities finish the whole tree in about 9 years.
- **Approach A, named stats** (see Approaches): each project lists its effects as a stat name and an amount; a
  registry in the code names every stat research can touch; each formula asks for its research bonus.
- Agreed as proposed (2026-12-10):
  - the palace gives 2 research a day; a university +5; Engineer +15%, Pious −15%;
  - a university: any province, one per province, 0.5 gold a month;
  - **each further university gives less** (decided after the builder check): the first gives 5 a day and
    each one after gives 80% of the one before, so universities top out near 25 a day and big kingdoms keep
    the century pace;
  - one active project per category; daily research split evenly across the active ones;
  - a gold boost, up to +50% speed;
  - the doc's starter tree with its caps (+25% attack or defense in total from research; workshop +50%;
    artisan guild 100%);
  - Gunpowder Weapons in: a big attack boost for caravels and carracks, some for galleys, dearer refits and upkeep;
  - Battle Engine Siege Rig in: Seirone's Battle Engines cut sieges like Siege Artillery, 25% a regiment;
  - **Mining Methods waits for Phase 12** (coal doesn't exist yet);
  - faction-only projects are hidden from other factions;
  - other countries don't research until the AI (Phase 13); they keep their start, and Seirone and Mercia
    start with Revision of Succession Law;
  - the Research panel (R) with a tab per category; research per day in the top bar; each bonus in the tooltip
    of the number it changes; a notice when a project finishes; wiki articles.

## Approaches

Three ways were weighed for how a project's effects reach the game:

- **A. Named stats that research feeds (chosen).** A project's effects are entries like
  `{ "stat": "building.farm.efficiency", "percent": 10 }` or `{ "unlock": "heir.daughter" }`. A registry in
  `src/sim/` names every stat and its kind; each existing formula asks once for its research bonus. A new kind of
  effect later is a registry line and a hook; the project format, the panel and the flow stay as they are. A
  mistyped stat is a load error from the content check, never a silent no-op.
- **B. A fixed field per effect** (`farmPercent`, `attackPercent`, as traits do today). Simplest and matches the
  existing code, but every new kind of effect changes the project schema; the society expansion would keep
  reworking it. That is the hard-wiring the developer wants to avoid.
- **C. One shared bonus table** fed by traits, buildings, events and research, read by every formula. The most
  open, but it means rebuilding the working, tested traits, buildings and events now; the blast radius is the
  whole game. If the society work later wants it, traits can move onto A's stats then.

The developer chose A because it is open where the expansion needs it and leaves Phases 5-10 alone.

## Goals

### 11a: research

1. Every country has research state: finished projects, one active project per category, progress per
   project, a pool of unspent research, and whether the boost is on.
2. The player earns research each day: 2 from the Royal palace, 5 from the first working university and 80% of
   the one before from each further one, the university's
   efficiency on top, the ruler's trait (Engineer +15%, Pious −15%) on the total, and the boost.
3. The player picks one project per category from the open ones; research is split evenly across the active
   projects; a finished project gives its effects at once, raises a notice, and the category moves on to the
   next level of the same line if one is open.
4. Building efficiency, unlocks and the Production and Government projects work, each bonus shown in the
   tooltip of the number it changes.
5. The university can be built; the R panel, the top bar's research per day, the notice and the wiki ship.
6. `successionLaw` becomes the unlock `heir.daughter`: Seirone and Mercia start with Revision of Succession Law
   finished; everyone else can research it.

### 11b: military and commerce

1. The Military and Commerce projects and their stats, each hooked into its formula and shown in its tooltip.
2. The Military and Commerce tabs open.

## Rules

Numbers below live in data (`content/base/common/research.json` and the files named), not in code.

### Research points (11a)

- **Daily research** = (palace × (1 + palace efficiency) + universities × (1 + university efficiency))
  × (1 + the ruler's research trait) × (1 + the boost, if on), where:
  - palace = its **2**;
  - universities = **5 × (1 + 0.8 + 0.8² + … )** over the country's working universities: the first gives 5,
    each further one 80% of the one before (5, 4, 3.2, 2.56, 2.05; five give 16.8, ten 22.3, and no number of
    them reaches 25).
  - The order, for the tooltip's "this university: +3.2 a day", is by when each was finished, oldest first,
    then by province id; the total doesn't depend on it.
  - "Working" as for every building today (`buildingWorks`): the palace counts only in the capital.
  - The palace's 2 is a new `researchPerDay` effect on the palace; the university's 5 is the same effect, and
    the 80% falloff applies to every building with `researchPerDay` except the palace (there is one palace).
    Both are scaled by their building's efficiency (see below), so Royal Administration and Academies both work
    through it.
  - The ruler's research trait moves out of `LATER_TRAIT_EFFECTS` into `rulerEffects`; a regency gives none,
    as for the other traits.
- Research is fixed-point like every number in the sim; nothing rounds until display.
- Only the player earns research until Phase 13 *(the AI has nothing to spend it on; skipping it keeps the
  daily step cheap)*. Other countries keep their starting finished projects.

### Projects and the tree (11a; Military and Commerce projects in 11b)

- A project has an id, a category, a cost, its effects, the projects it needs (`requires`, all of them), and
  optionally the countries it's for (`countries`; hidden from everyone else).
- A **line** is a run of levels (Crop Rotation I-III): level N needs level N−1. A line's level costs follow
  one rule: **level I costs 6,000; each next level costs 50% more** (I 6,000, II 9,000, III 13,500, IV 20,250,
  V 30,375). A single project has its own cost in data.
- A project is **open** when every project it needs is finished and it isn't finished; **locked** otherwise.
- **One active project per category.** Picking an open project makes it its category's active project; picking
  another sets the first aside with its progress kept (progress is per project, never lost).
- **The split:** each day's research is divided evenly among the active projects (1 to 4 of them). A project's
  share beyond what it needs to finish goes into the **pool**.
- **The pool:** research earned with no active project at all, and overflow, is kept in the pool, without a
  cap, and goes into the next project the player picks (all of it, up to that project's remaining cost).
  *(My call: nothing the player earned is wasted, and an idle week isn't punished.)*
- **When a project finishes:** its effects apply from the next day's formulas; a notice says so; if the next
  level of the same line is open, it becomes the category's active project; otherwise the category goes idle.

### The gold boost (11a)

- A country-wide switch in the Research panel. While on, research gets **+50%**, and each extra research
  point the boost adds costs **0.1 gold** (1 gold buys 10 research), taken each day as the expense line **Research** on the
  month's ledger.
  - *(My call: the doc's 1 gold for 2 research would cost Seirone, which keeps about 15 gold a month at the start,
    its whole surplus for +1 research a day; at 1 for 10, the boost costs about 3 gold a month at the start and
    about 50 gold a month for a kingdom earning 31 a day.)*
- The boost works only while the treasury is above zero; at zero or below it switches off with a notice.
- The boost only multiplies research the country earns; with no active project it still costs gold, and the
  extra goes into the pool *(simplest; the panel shows the cost per day beside the switch)*.

### Stats and effects (11a, registry grows in 11b)

- A project effect is one of:
  - `{ "stat": "<name>", "percent": n }`: the stat's total percent rises by n (n may be negative);
  - `{ "stat": "<name>", "add": n }`: the stat's total rises by n;
  - `{ "unlock": "<name>" }`: the country gains the unlock.
- The **registry** (`src/sim/research-rules.ts`) lists every stat by name with its kind (`percent` or `add`),
  and every unlock by name. A stat name in data that isn't in the registry, or uses the other kind, is a load
  error, reported on the error screen like every content problem.
- A stat's total for a country is the sum over its finished projects, clamped to the stat's **cap** if data
  gives one (`caps` in `research.json`).
- One function, `researchBonus(state, rules, country, stat): Fixed`, and one, `hasUnlock(state, rules,
  country, unlock): boolean`, are all a formula needs. They're cheap: totals are recomputed when a project
  finishes and kept per country.
- **Building efficiency** is one family of stats, `building.<id>.efficiency` (percent). It multiplies every
  number in that building's effects, and its terrain override: a farm's +50% food at +30% efficiency gives
  +65%; the fishing port's +5 food a day becomes 6.5; the workshop's goods and equipment rise and its 5 minerals
  a day stay the same; the patrol office's +20 local stability becomes 26. The registry lists **which building
  ids** take it, and a building joins that list only once every number in its effects is hooked *(my call, so
  "a silent stat" can't happen)*:
  - 11a: farm, irrigation, mine, workshop, artisan guild, fishing port, tax office, royal palace, patrol
    office, university (province output, local stability and research points are hooked in 11a);
  - 11b: fortress (its defense and its siege days).
  - Not in the list: the merchant guild and trading port (Commerce uses its own stats), the barrack and stable
    (Training Grounds uses `army.trainingTime`), and the shipyard and military port, which have no numbers
    (they use `shipyard.speed` and `militaryPort.capacity`).
- **11a stats:** `building.<id>.efficiency` for the 11a buildings; `shipyard.speed` (percent: a shipyard takes
  1 × (1 + speed) days off its ship order each day, as fractional progress; refits are unchanged).
- **11b stats:**
  - `army.attack`, `army.defense` (percent, cap 25 each): added to the bracket where the ruler's trait goes in
    `sidePower`; rebels get none.
  - `army.trainingTime` (percent, negative): added to the barrack and stable cut in `trainingDays`.
  - `army.supplyLimit` (percent): multiplies `supplyLimit`.
  - `building.fortress.efficiency` also lengthens the fortress siege: `fortressDays × (1 + efficiency)`.
  - `siege.cut.<unitId>` (add, percent points): added to that unit's siege cut, per country. The Battle Engine
    Siege Rig gives `siege.cut.battle_engines` 25.
  - `militaryPort.capacity` (add): a country's port capacity becomes `portCapacity + this`; every place that
    reads `rules.navy.portCapacity` asks per country.
  - `ship.<typeId>.attack` (percent): multiplies that ship type's attack in `navalSidePower`.
  - `warship.upkeep` (percent): multiplies warship gold upkeep. `refit.equipment` (percent): multiplies a refit's
    equipment.
  - `merchantGuild.merchants` (add): added to the merchant guild's merchants in `merchantsOf`.
  - `trade.capacity` (percent): multiplies a route's monthly capacity.
  - `trade.tariffs` (percent): added to `tradeBonus`'s total. `seaTrade.tariffs` and `seaTrade.growth`
    (percent): added for sea routes only, to the tariff bonus and to the growth multiplier.
- **Unlocks:** `heir.daughter` (11a). The heir refusal `ui.family.needLaw` asks `hasUnlock(…, 'heir.daughter')`;
  `successionLaw` leaves `dynasties.json`, the dynasty state and its schema.
- **Tooltips:** every breakdown that shows a number research changes gets one line per **line** of projects
  that changes it (a single project is its own line), named for its highest finished level, with the line's
  total ("Crop Rotation II +20% farm efficiency", not a line per level) *(my call: shorter tooltips, and a
  five-level line stays one line)*. Where a cap cuts the stat's total, a last line says so ("capped at +25%").

### The starter tree

Costs follow the line rule unless given. "Needs" lists `requires`; a line's later levels also need their
previous level.

**Production (11a)**

| Project | Levels | Each level | Needs |
|---|---|---|---|
| Crop Rotation | I-III | farm efficiency +10% | — |
| Irrigation Works | single, 13,500 | irrigation efficiency +25% | Crop Rotation III |
| Deep Mining | I-III | mine efficiency +10% | — |
| Workshop Methods | I-V | workshop efficiency +10% (cap +50%) | — |
| Master Artisans | I-V | artisan guild efficiency +20% (cap +100%) | Workshop Methods of the same level |
| Fishing Fleets | I-III | fishing port efficiency +10% | — |
| Shipwright Guilds | I-III | shipyard speed +10% | — |

Mining Methods (Seirone's coal) arrives with coal in Phase 12.

**Government (11a)**

| Project | Levels | Each level | Needs |
|---|---|---|---|
| Bureaucracy | I-III | tax office efficiency +10% | — |
| Royal Administration | single, 13,500 | Royal palace efficiency +20% (tax +24%, corruption cut 60%, research 2.4) | Bureaucracy III |
| Academies | I-III | university efficiency +10% | — |
| Policing | I-III | patrol office efficiency +10% | — |
| Revision of Succession Law | single, 9,000 | unlock: name a daughter as heir | — |

**Military (11b)**

| Project | Levels | Each level | Needs |
|---|---|---|---|
| Drill | I-V | army attack +5% (cap +25%) | — |
| Formations | I-V | army defense +5% (cap +25%) | Drill of the same level |
| Training Grounds | I-III | training time −10% | — |
| Logistics | single, 13,500 | supply limit +25% | Training Grounds III |
| Fortification | I-III | fortress efficiency +15% (defense 23%, 26%, 29%; siege 69, 78, 87 days) | — |
| Naval Docks | I-V | military port capacity +5 (25 to 50) | — |
| Gunpowder Weapons | single, 20,000 | caravel attack +150%, carrack +100%, galley +20%; warship upkeep +25%, refit equipment +50% | — |
| Naval Gunnery | I-III | every ship type's attack +10% | Gunpowder Weapons |
| Battle Engine Siege Rig | single, 13,500, Seirone only | Battle Engines cut sieges 25% a regiment | — |

*(Gunpowder's numbers are my call so the doc's "caravels overtake galleys" holds: a caravel's attack goes 3 →
7.5; a galley's 5 → 6, or 9 in coastal zones with its +50%; a carrack's 8 → 16.)*

**Commerce (11b)**

| Project | Levels | Each level | Needs |
|---|---|---|---|
| Merchant Charters | I-III | merchant guild +1 merchant (2 to 5) | — |
| Trade Contracts | I-III | trade capacity +10% | Merchant Charters of the same level |
| Harbor Expansion | I-III | sea routes' tariffs and trade-relationship growth +5%, +5%, +10% (+20% at III) | — |
| Customs Houses | single, 13,500 | tariffs +10% | Merchant Charters III |

*(My call: the doc's "+20% trade income and +20% growth" for the trading port is read as Harbor Expansion's
total, on sea routes, since a trading port is what lets a sea route start.)*

**What the pacing comes to:** the whole tree is about 860,000 research (Production 286,000, Military 370,000,
Government 108,000, Commerce 99,000). At the start, Seirone earns 2 a day. With two universities (5 + 4) it
earns 11; over a first decade that builds from 2 toward 11, about 29,000 research: five level-I projects. A
well-built kingdom, a university in each of Seirone's 10 provinces with Academies III and Royal
Administration, earns about 31 a day (22.3 × 1.3 + 2.4); Aidmir with 54 earns about 35. A five-level line
(79,000) at a quarter of 31 a day takes about 27 years. The whole tree at an average of 25 a day, building up
to 31, takes about 94 years.

### The university (11a)

- Any province, one per province, **150 gold, 75 goods, 365 days**, **0.5 gold a month** upkeep, effect
  `researchPerDay: 5` *(the cost is my call: about ten months of Seirone's starting surplus, so the first decade
  holds two or three)*.
- It joins `buildings.json` with its name, effect and where-text in `localization/en/map.yaml`.

## UI

### Research panel (R) (11a)

Opens from R or the bottom bar, replacing the placeholder.

```
Research                                  27.7 a day  ▸ tooltip: Royal palace 2, 6 universities 18.4
                                                          (5, 4, 3.2, 2.6, 2.0, 1.6), Academies II +20%,
                                                          Engineer +15%
[Boost: off]  +13.9 a day for 1.4 gold a day      Pool: 1,240

[ Production ] [ Military ] [ Government ] [ Commerce ]

Active: Crop Rotation II  ██████░░░░ 5,400 / 9,000  · 520 days        [Stop]
Crop Rotation        I ✓   II ▶ 60%   III ·
Irrigation Works     · needs Crop Rotation III
Deep Mining          I ·
Workshop Methods     I ✓   II ✓   III ·   IV ·   V ·
Master Artisans      I ✓   II ·   III · needs Workshop Methods III
Fishing Fleets       I ·
Shipwright Guilds    I ·
```

- One row per line; each level a cell: ✓ finished, ▶ active with its percent, · open or locked. A cell's
  tooltip gives the project's name, cost, effects and what it needs; an open cell is a button that makes it the
  category's active project (a command, `pickResearch`). "Stop" sets the active project aside (`stopResearch`).
- Days left = remaining cost ÷ this project's daily share (with today's split), "—" with none.
- The boost switch is a command (`setResearchBoost`). Its line shows the extra research and the gold a day.
- Faction-only projects show only to their countries. In 11a the Military and Commerce tabs are greyed with
  "Arrives in Phase 11b".
- Wiki links: Research beside the title; each category's article beside its tabs; University in the
  per-day tooltip.

### Elsewhere (11a; the 11b tooltips with their stats)

- **Top bar:** research per day beside diplomatic power, with the same tooltip as the panel's per-day line; the
  number turns amber when research is going into the pool because no project is active.
- **Notice:** "Crop Rotation II finished": its effects, and the next active project or "Production has no
  project now". With a Research panel link.
- **Tooltips:** province output (food, minerals, goods, luxuries, tax, corruption), local stability, the
  shipyard's order, and in 11b the battle power, training time, supply, siege, port capacity, ship attack,
  upkeep, merchants and trade breakdowns, each get the research lines described under Stats.
- **Family panel:** the "name a daughter" refusal reads "Needs the Revision of Succession Law" as today, and
  links to the Research panel; the trait tooltip's greyed research note goes, and Engineer and Pious show
  their research effect for real.
- **Ledger:** the month's expenses gain **Research** (the boost).

## Data

- `content/base/common/research.json`:
  - `points`: `{ "boostPercent": 50, "goldPerBoostedPoint": 0.1, "furtherUniversityPercent": 80 }` (the palace's and the university's points
    live on their buildings as `researchPerDay`);
  - `levels`: `{ "firstCost": 6000, "costGrowthPercent": 50 }`;
  - `caps`: `{ "army.attack": 25, "army.defense": 25, "building.workshop.efficiency": 50,
    "building.artisan_guild.efficiency": 100 }`;
  - `categories`: `["production", "military", "government", "commerce"]`;
  - `projects`: lines `{ id, category, levels, effects (each level's), requires?, countries? }`, and singles
    `{ id, category, cost, effects, requires?, countries? }`. A level-N project's id is `<line>_<n>`
    (`crop_rotation_2`), so `requires` can name a level.
  - Checked by Zod: unique ids; every `requires` names a project; no cycles; `countries` names real countries;
    every stat and unlock is in the registry with its kind; categories are known.
- `content/base/scenarios/149/research.json`: each country's finished projects at the start
  (`{ "seirone": ["revision_of_succession_law"], "mercia": ["revision_of_succession_law"] }`), replacing
  `successionLaw` in `dynasties.json`.
- `buildings.json`: the university; `researchPerDay` on the palace (2) and the university (5).
- `traits.json` stays as it is (`research` already on Engineer and Pious).
- Localization, `localization/en/research.yaml`: each project's name (`research.<id>.name`, a line's level as
  "Crop Rotation II" built from the line's name and a numeral), each category's name, the stat phrases
  (`research.stat.<name>` such as "{amount} farm efficiency", with `building.<id>.efficiency` built from the
  building's name), the panel, the notice and the refusals.

## Non-goals

- AI research (Phase 13), and research by other countries beyond their start.
- Mining Methods and coal (Phase 12).
- The society expansion: classes of people, their wants and laws (after the MVP). Phase 11 only leaves room.
- New units or buildings unlocked by research; the unlock mechanism exists, with one unlock.
- Research trading, stealing or sharing between countries, and research from events or decisions *(an event
  effect could finish or advance a project later; not now)*.
- A drawn tree graph; the panel is rows of levels.

## Anti-goals

- **Research hard-wired to buildings and units.** A new kind of effect must be a registry entry and a hook,
  never a new project field.
- **A silent stat.** A stat in data that no formula reads is a load error, not a project that does nothing.
- **An unreadable bonus.** A number research changes without its research line in the tooltip.
- **A big kingdom buying the tree.** More provinces may mean more research, never the whole tree in a decade.
- **A tree that fills the game.** The starter tree takes about a century; finishing it in a decade or two
  leaves no room for what comes after.
- **Lost research.** Points earned with nothing to spend them on are pooled, never thrown away.
- **Touching the working systems more than a hook.** Traits, buildings and events keep their own formats;
  each formula gains one research term.

## Testing

- **Sim unit tests** (`src/sim/research*.test.ts`): daily points from the palace, universities (1 gives 5,
  2 give 9, 5 give 16.8), efficiency,
  trait and boost; a regency's trait gives none; the split over 1-4 active projects; overflow and the pool;
  picking, setting aside and resuming with progress kept; finishing a project and moving to the next level;
  locked and open; faction-only projects refused to other countries; the boost's gold and its switch-off at
  zero gold; caps; each stat's hook changes its formula by the stated amount, and by nothing with no project.
- **Content tests:** an unknown stat, a wrong kind, a missing `requires`, a cycle and an unknown country are
  each reported; the line cost rule gives 6,000, 9,000, 13,500, 20,250, 30,375.
- **Base-pack tests:** the tree's totals per category as above; Seirone and Mercia start with the law and Aidmir
  doesn't; over two years with universities, every category active and the boost on, every country's month
  lines add up to its stock changes; two runs from one seed end the same; a year with every project finished
  stays under the year's time limit; the first decade's pace: Seirone with the scenario's start and two
  universities built in its first two years finishes 3 to 7 level-I projects in ten years; and a big
  kingdom's ceiling: Aidmir with a university in every province, Academies III and Royal Administration earns
  under 40 research a day.
- **UI tests:** the panel's rows and cells; picking an open cell sends `pickResearch`; the boost line; the top
  bar's research and its amber state; a tooltip's research line and its cap note; the notice.
- **e2e** (`tests/e2e/research.spec.ts`): open R, pick Crop Rotation I, run until it finishes, and see the
  notice and the Research line under a province's food. In 11b, finish Naval Docks I through the e2e hook and
  see a military port's capacity read 30.

## Docs to update

- [Research](../../design/13-research.md): the rules as built, the tree, the pacing; Proposed marks removed
  where decided.
- [Buildings](../../design/05-buildings.md): the university as built; research links.
- [Leaders and Succession](../../design/07-leaders-succession.md): Engineer and Pious research; the law as research.
- 11b: [Navy](../../design/12-navy.md), [Battle and War](../../design/11-battle-and-war.md), [Trade](../../design/09-trade.md)
  as built.
- [UI and Controls](../../design/17-ui-controls.md): the R panel. [Roadmap](../../design/roadmap.md): 11a, 11b built.
- Wiki (`content/base/wiki/en/`, a new **research** topic): `research` (points, projects, the split, the pool,
  the boost), one article per category, `university`; links from `buildings`, `rulers-and-traits`, the family
  articles; 11b updates `battles`, `sieges`, `navy` and `trade-routes` articles.

## Left to the builder

- Where research state lives (a field on `CountryState` or a top-level slice) and the daily step's place in
  `advanceDay` (after the economy day, so the boost's gold is taken with the day's other expenses).
- How cached stat totals are stored and invalidated, as long as `researchBonus` is cheap and pure.
- The exact layout of the panel within the sketch, and the wording of the tooltips and notice.
- How the e2e hook finishes a project quickly.
