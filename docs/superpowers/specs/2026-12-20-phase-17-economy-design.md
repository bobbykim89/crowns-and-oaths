# Phase 17: Economy (Design)

Date: 2026-12-20. Status: awaiting the developer's approval.
Roadmap: [Phase 17](../../design/roadmap.md). Source doc: [Update 1](../../design/20-update-1.md#project-17-economy),
whose (Proposed) fills the developer accepted on 2026-12-20, with three changes (below). Rules it changes:
[Resources and Economy](../../design/04-resources-economy.md) (tax, needs, minerals, equipment),
[Buildings](../../design/05-buildings.md) (jobs, staffing, four new buildings), [Government](../../design/06-government.md)
(stability's causes), [Map and Provinces](../../design/03-map-and-provinces.md) (starting populations, three provinces'
terrain), [Units](../../design/10-units.md) (equipment), [Faction Mechanics](../../design/15-faction-mechanics.md) (slave
tax), [AI](../../design/16-ai.md) (valuing buildings). Builds on the merged Phases 1-16.

## Intent

Play-testing found that building up a province changes little but its numbers, that every person is the same
taxpayer, and that minerals and equipment pile up unused. Phase 17 gives a province's people a shape:

- **Social classes:** serfs under a few nobles, with slaves in slave factions; buildings hire serfs into low-wage,
  middle-class and elite jobs. Each class pays its own tax and wants its own goods and luxuries.
- **Staffing:** a building works in proportion to the share of its jobs filled.
- **Needs and contentment:** a class whose needs are met raises stability; one short of food or goods lowers it.
- **Four new buildings:** the school, the governor's office, the market and the infirmary.
- **Rebalance:** fewer minerals, dearer equipment, more people in mountains and hills, and three provinces that
  become river plains.

The start plays as it does now; growth comes from building, and a growing middle class is what pushes the player
to build workshops and artisan guilds.

## Delivery: three PRs

| PR | Branch | What it delivers | What the developer plays |
|---|---|---|---|
| **17a** | `phase-17/classes` | **Classes** (provinces track people per class, nobles, tax per class, the slave tax), **jobs and staffing** (hiring, the school, staffing scaling effects, the start staffed), people moving between classes, classes on screen, the "Social classes" article | Start a game, open a province and see its classes and each building's staff; build a mine and watch it hire |
| **17b** | `phase-17/needs` | **Needs** (goods and luxuries per class), **contentment** and its stability and tax, the **governor's office, market and infirmary** | Watch a growing middle class want goods; build a market and an infirmary |
| **17c** | `phase-17/rebalance` | **Minerals and equipment**, **terrain and population**, the **AI** valuing workers, needs and equipment shortages, the strict navy soak check restored, the parked balance follow-ups re-measured | Play a long game and see the AI build schools, markets and workshops |

Each PR merges before the next starts, and each has its own plan. 17a changes every province's people and tax, so
it gets its own soak run before anything is layered on it.

## Decided with the developer (2026-12-20)

- Update 1's Project 17 is the whole scope of the phase, accepted as written, including every (Proposed) fill,
  except the three changes below.
- **Smaller goods needs** (option B of three): the goods row of the needs table is scaled down, keeping its ratios,
  so that at the 149 start people need about **half** the goods the world makes, not the doc's "about 20% to spare".
  Construction keeps close to today's pace; a growing middle class tightens goods over time.
- **Luxury needs scaled up** (option A of three): the luxuries row is scaled up, keeping its ratios, so that the
  world wants about as many luxuries at the start as today. The same share is met as today, the start's stability
  stays where it is, and luxury trade still matters.
- **The AI values equipment more when short** (option B of three), as it does food: a country with ships waiting on
  repair or regiments waiting on refills values a workshop more. The strict navy soak check returns.
- **Mercia gets minerals** (option A of three, after the builder check found that none of Mercia's provinces mines,
  so no workshop could work there): its capital province `mercia` (hills, river) gains the minerals feature. The AI
  buying minerals or equipment abroad, and keeping the relaxed check for Mercia, were set aside.
- **The market is tuned to a tax office** (option A of two, after the builder check found that at 3 gold a luxury a
  capital's market would earn about nine times the province's tax): a market earns about what a tax office adds in
  the same province, +20% of its tax. Valuing goods and luxuries at their trade values was set aside.
- Three PRs (above).

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | **Three PRs:** classes and jobs, then needs and new buildings, then the rebalance and AI | Classes and jobs make sense only together; the soak measures the finished economy once |
| B | Four PRs: classes and tax, then jobs | Smaller PRs, but classes alone are almost all serfs and nobles, and the start's tax target depends on staffing |
| C | Two PRs: everything about people, then the rebalance | Fewer reviews, but one very large PR whose balance problems are hard to trace |

**Goods at the start:** as written, needs take about 80% of the goods (A), sharply slowing construction; smaller
needs (B, chosen); more goods from infrastructure (C), which also speeds construction, since its speed rises with the
goods a province makes, and moves production, which is out of scope.

**Luxuries at the start:** as written, only nobles, the middle class and elites want luxuries, so the world's demand
falls from about 442 a day to about 69, the 16 artisan guilds make 80, every country's nobles are happy and
stability jumps about +5 (B, set aside); scaling the needs up (A, chosen); cutting the guilds' output (C), which
changes a building and luxury trade.

**Mercia's equipment:** leaving it parked (A); the AI valuing equipment while short (B, chosen, with Mercia given minerals so it can work); repairs falling back
to gold (C), which undoes part of Phase 16b and removes the reason to build workshops.

## Tuning targets

The values in this spec's tables are tuning values. Where a value and a target disagree, the **target wins**: the
builder adjusts the values to meet it, keeps each table's order between classes (slaves < serfs < low-wage <
middle < elites ≤ nobles for tax; the same order for needs), and records the final values in the plan and the
design docs *(my call)*.

| Target | Checked at | Estimate with the doc's values |
|---|---|---|
| Every playable country's first-month tax within **±10%** of today's | 17a | Worldwide 867 against 905 a month; slave-heavy countries fall further (below) |
| Worldwide goods needs at the start **40-60%** of the goods made, and every playable country making more goods than its people need | 17b | 15.9 a day against about 19.6 made: about ×0.6 |
| Worldwide luxury demand at the start within **±10%** of today's | 17b | 69 against 442 a day: about ×6.4 |
| Every playable country's first-month stability target within **±2 points** of today's *(my call)* | 17b | — |
| A market in a playable country's capital at the start earns **15-25%** of that province's tax (a tax office adds 20%) | 17b | 3 gold a luxury: about 900% |

- **Slave countries' tax:** at the doc's rates a slave pays 0.008 a month per 1,000 people where today's master pays
  0.016, so a country with many slaves loses more than 10% (Aidmir about −13%). The builder raises the slave rates
  (keeping Aidmir's 25% lower) or otherwise tunes within the table's order to meet the target.
- "Today's" figures are recorded by a test on master before each PR's change, so each target is checked against
  pinned numbers.
- The targets hold through 17a and 17b. **17c's population change moves them on purpose** (Leon about +21%, Muberk
  +15%, Mercia +12%, Aidmir and Seirone +11% people, with their tax and food), so 17c re-pins the figures rather
  than retuning them back; 17c's own changes (minerals, equipment, the AI) are otherwise held to the goods target
  *(builder check; my call)*.

## Rules: classes and jobs (17a)

### Classes

- A province's people are **slaves** (in a country that keeps slaves, as today), **serfs**, **low-wage workers**,
  **middle class**, **elites** and **nobles**. The province holds a count for each; their sum is its population.
- **Nobles** are **3%** of a province's free people, kept as the population grows or shrinks; they never come from
  serfs. Every other free person is a serf until hired.
- **Tax per 1,000 people a month** (replacing today's 0.02 for everyone and the masters' 80% of it for slaves):

  | Slaves | Serfs | Low-wage | Middle | Elites | Nobles |
  |---|---|---|---|---|---|
  | 0.008 (Aidmir 0.006) | 0.01 | 0.025 | 0.1 | 0.3 | 0.3 |

  These then take today's modifiers (buildings, tax level, stability, cores, advisors, events, faction meters) in
  today's order.
- **Aidmir's lower slave rate** is an effect of its **Slave Economy** heritage (a slave-tax stat, −25%), so it shows
  in the heritage's effect lines and stays data *(my call)*.

### Jobs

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

- Jobs are data on each building. Each building in a province is staffed on its own, so two farms are two
  staffs.

### Hiring

- On the **1st of each month**, each building in an owned province not in revolt hires from the province's
  **serfs**, up to a share of its jobs: **25%** a month for low-wage jobs, **10%** for middle, **5%** for elites. A
  **school** in the province doubles these.
- In a country that keeps slaves, low-wage jobs hire the province's **slaves first**; they stay slaves and pay slave
  tax. Middle and elite jobs never take slaves.
- A hired serf becomes the job's class. Buildings hire in the **order they were built**; when the serfs run out the
  rest stay partly staffed.
- A building under construction has no staff; it starts hiring on the first 1st after it's finished.
- A building's upkeep is paid in full whatever its staff, as today.

### Staffing scales the building

- A building's **staffing** is its filled jobs ÷ its jobs. Its effect is multiplied by its staffing: output,
  bonuses and capacities. A half-staffed fortress gives +10% defense and adds 25 days to a siege (half of +20% and
  +50); a half-staffed military port holds half its ships; a half-staffed tax office gives +10% tax.
- Staffing multiplies with research efficiency.
- Effects that are a yes or a no (a trading port letting sea routes start, a shipyard letting ships be built) work
  at any staffing above zero *(my call: half a shipyard can still build a ship)*.
- Today's **base output** (farming and infrastructure's minerals and goods) needs no staff. **Slave labor's** bonus
  (+1% production per 2% slaves) now applies to that base output only, since slaves working in buildings already
  count as their staff.

### The 149 start

- Every building in the scenario starts **fully staffed**, drawn from its province's serfs (and slaves first for
  low-wage jobs in a slave country). The base-pack test checks that every starting province has the people for its
  buildings' jobs.

### People moving between classes

- **Growth:** a province's growth and migration split between its slaves and its free people by their shares, as
  `withPopulation` does today, so a slave province keeps its share; the free part is serfs, with nobles kept at 3%
  of the free *(builder check; my call: keeps slave labor, slave stability and Kush's caste working over a long
  game)*.
- **Losses** (plague, famine, war, events) come from every class in proportion. Buildings that lose staff rehire on
  the next 1st.
- **A building destroyed** or **a province lost** returns that building's workers to serfs (a province's workers
  stay its people; only their jobs end). The new owner's buildings there hire on the next 1st.
- **Conquest enslaves** serfs first, then low-wage workers; enslaved low-wage workers keep working as slaves.
- **A new colony** is all serfs and its 3% nobles; **emigrants and settlers** leave as serfs and arrive as serfs.
- **Freed slaves** become serfs. Recruits and settlers drawn from a province's free people today come from its
  serfs *(my call)*.
- Every change keeps each class a whole number of people, the classes summing to the population, and nobles at 3%
  of the free within rounding.

### On screen (17a)

- The **province view** shows each class's people, its share of the population and its share of the province's
  tax, and each building's staffing (filled and total jobs).
- The **Economy panel** adds a line per class across the country: people and tax.
- A new wiki article, **Social classes**, explains classes, jobs, hiring and the school; the building, population,
  slave and tax articles link to it. The school gets its building article.

## Rules: needs and new buildings (17b)

### Needs

- **Needs per 1,000 people a day**, before the scaling decided above:

  | | Slaves | Serfs | Low-wage | Middle | Elites | Nobles |
  |---|---|---|---|---|---|---|
  | Goods | 0.0001 | 0.0002 | 0.0005 | 0.002 | 0.004 | 0.005 |
  | Luxuries | — | — | — | 0.01 | 0.03 | 0.05 |

  The goods row is scaled by one factor and the luxuries row by another to meet the tuning targets (about ×0.6 and
  ×6.4). Food stays as today for everyone.
- Construction pays its goods when ordered, as today; needs take from what is left each day.
- Goods needs come from the national **goods stock**. Luxuries stay a **daily flow**, as today (made − sold +
  foreign weight × bought, against the day's wants), not a new stock *(builder check; my call: no new saved stock,
  and luxury trade's spare and wanted rules keep working)*. When the stock or the flow can't meet the whole demand,
  every class gets the same share, except in a province with a market (below), whose needs take the first claim.
- **Luxury trade** keeps working as today, buying and selling against the classes' luxury demand; the variety bonus
  stays, multiplied by the share met *(my call)*.

### Contentment

- A class with food, goods and luxuries met is **happy**. Serfs, low-wage workers and slaves want no luxuries, so
  they are never happy, only content.
- A class with food and goods but not all its luxuries is **content**: no bonus, no penalty.
- A class short of food or goods is **unhappy** in proportion to the shortfall: meeting 70% of its goods leaves 30%
  of it unhappy. Partial luxuries make that share of the class happy. **Short of food** means the national food
  stock's unmet share, the same for every class in the country.
- **Stability:** a province's local target gains up to **+10** in proportion to the happy share of the people who
  **can be happy** (the classes that want luxuries), and loses up to **−20** in proportion to the unhappy share of
  **all** its people, each class weighted by the tax it pays; the national target takes the same from the whole
  country's people *(builder check; my call: weighting the happy bonus over everyone would halve today's luxury
  bonus at the start, since serfs pay about half the tax and can never be happy; this way a country meeting today's
  share of luxuries keeps today's bonus)*.
- This **replaces** today's luxury cause of the national target (+10 × the share met) and the national monthly food
  push (−20 × the share unmet). The province's **local food shortfall** (−20 when its own farming falls short)
  **stays** as today: it is about the province's farming, not its people's meals, and it keeps today's revolt
  pressure in big provinces that don't grow their own food *(builder check; my call)*.
- **Tax:** a happy class pays **+10%** tax, replacing today's luxury tax bonus (+10% × the share met).

### New buildings

| Building | Cost | Effect | Jobs | Limit |
|---|---|---|---|---|
| **School** (17a) | 80 gold, 40 goods, 180 days | Doubles its province's hiring speed | 1,000 middle | One per province |
| **Governor's office** | 120 gold, 60 goods, 240 days | +10% tax, +5 local stability | 2,000 elites | One per province |
| **Market** | 100 gold, 50 goods, 180 days | Its province's goods and luxury needs are met first from the national stocks; earns gold equal to 20% of the value of the goods and luxuries its province consumes, at unit values tuned to the market target | 2,000 middle | One per province |
| **Infirmary** | 100 gold, 50 goods, 240 days | Plague deaths in its province halved; +0.25% population growth a year | 1,000 elites | One per province |

- The school comes with 17a, since hiring is 17a's.
- Each new building's effect scales with its staffing like any other's. Their upkeep follows today's buildings of
  like cost *(builder's call, recorded in the plan)*.
- The **market** covers goods and luxuries, not food *(my call: the doc lists only goods and luxuries)*, and doesn't
  replace domestic trade routes. Its gold is a new income line in the ledger.
- **The market's unit values** (the doc's goods 1 gold and luxuries 3 gold) are tuned to the market target. A
  luxury's market value × 20% stays below the price of a luxury bought abroad (trade's 0.1 gold), so buying luxuries
  to feed a market never makes gold.
- **Plague deaths** are population losses from an event that records as plague (the plague event today).

### On screen (17b)

- The **province view** shows each class's mood (happy, content, unhappy, with shares) and its needs met.
- The **Economy panel's** goods and luxuries show the people's needs as a line, and gold shows the markets' income.
- The **stability breakdown** names the new causes (happy and unhappy people) in place of luxuries and food.
- The wiki: the **Social classes** article gains needs and contentment; the three new buildings get their articles;
  the stability, luxuries and food articles change to match.

## Rules: rebalance and AI (17c)

### Minerals and equipment

- A **mine**'s flat bonus drops from +5 to **+3** minerals a day; a **workshop** turns 5 minerals into **3**
  equipment (from 5).
- **Heavy infantry** needs **15** equipment (from 10), **heavy cavalry** **25** (from 15); refilling uses the same.
- **Mercia's** capital province `mercia` gains the **minerals** feature in `map/provinces.json`, so Mercia mines and
  a workshop can work there.

### Terrain and population

- Starting population: every **mountain** province's is doubled and every **hill** province's multiplied by **1.3**,
  rounded to the nearest 1,000. A Seirone province keeps its Exiles ×1.15 on top: today's value times the terrain
  factor, rounded to the nearest 50 *(my call)*. The world grows to about 48.7 million, inside the 35-55 million the
  base-pack test allows.
- **Leon, Alcarena and Villalumbre** become plains and gain the river feature, with the usual rule's populations:
  Leon 450,000 (from 300,000), Alcarena and Villalumbre 225,000 each (from 40,000). Alcarena and Villalumbre lose
  their minerals with their terrain.
- The base-pack test's pins (counts, populations, first-month taxes) move with these and are recorded in the plan.

### The AI

- The AI values a building by its output plus the tax its new workers add, minus the goods and luxuries they'll
  need, all at trade values, as `projectValue` values output today.
- It builds **schools** where jobs wait unfilled, and **markets** and **infirmaries** in its largest provinces.
- It stops valuing **minerals** above two years of its workshops' use.
- **Equipment while short:** a country whose stock of equipment is below what its damaged ships' repairs and its
  regiments' refills need values equipment more, by a weight in `ai.json`, as `foodShortWeight` does for food.

### The soak

- The soak's navy check returns to its strict form: a navy counts only while it is out or fit to sail, with no
  exception for a fleet stuck in port. Mercia's stuck months are printed before and after 17c.
- The parked follow-ups are re-measured and reported to the developer: Seirone's bribes, Leon's bond, the Kush
  throne, Mercia's raids, Leon's first settlement, how often Kush goes to war, Aidmir's conquests, and the AI
  researching Galleons. A relaxed check returns to its strict form only if it passes; the rest are findings for the
  developer, not tuned away.

### Wiki and docs (17c)

- The equipment, mine, workshop and unit articles show the new numbers; the AI and economy design docs get "As
  built in Phase 17c".

## Wiki and docs (every PR)

- [Resources and Economy](../../design/04-resources-economy.md), [Buildings](../../design/05-buildings.md),
  [Government](../../design/06-government.md) and the other changed docs get "As built in Phase 17a/b/c"; Update 1's
  Project 17 sections drop "(Proposed)" as each PR lands, with the final tuned values; the roadmap records each PR.

## Non-goals

- Changing production beyond Project 17's minerals and equipment: farming, infrastructure's goods and minerals,
  harvests and trade values stay.
- Wages, class mobility beyond hiring and losing jobs, or nobles' own jobs.
- New research, new events about classes, or class-based rebels.
- Tuning faction content for the parked balance follow-ups unasked.
- Reloading old saves: saves from other versions are refused until the release.

## Anti-goals

- **A start that plays differently:** the tuning targets hold for every playable country, so a player opening a
  campaign sees today's tax, goods, luxuries and stability within the stated ranges.
- **Building that stalls:** goods needs never leave a playable country at the start unable to afford its first
  building within today's time.
- **People who vanish or appear:** every class change keeps the population's total; no class ever goes negative;
  nobles stay at 3% of the free.
- **An idle building with no explanation:** a building's staffing is always visible where its effect is.
- **A slow year:** classes and needs keep a year of all-AI play within the existing timing tests.

## Completion criteria

For each PR, as well as the roadmap's "Done for every phase":

- **17a:** Unit tests pin the classes' tax, the slave rate and Aidmir's heritage rate, hiring (the monthly shares,
  slaves first, build order, the school), staffing's scaling of each kind of effect (output, bonus, capacity, a
  fortress, a military port, a yes-or-no effect), slave labor on base output only, and every move between classes
  (growth, losses, conquest, colony, emigration, a building destroyed, a province lost). The base-pack test pins the
  start fully staffed and every playable country's first-month tax within ±10% of the pinned figure. A component
  test shows a province's classes and a building's staffing. The soak passes. An e2e test builds a mine and sees
  it hire on the 1st.
- **17b:** Unit tests pin needs and their shares, the market's priority and gold, contentment and its stability and
  tax, and the infirmary's plague and growth. The base-pack test pins the goods, luxury and stability targets. A
  component test shows a class's mood. The soak passes. An e2e test builds a market and reads its gold in the
  Economy panel.
- **17c:** Unit tests pin the mine, the workshop, the heavy units' equipment, the new populations and terrains, and
  Mercia's minerals, and the AI's valuations (a school where jobs wait, equipment while short). The soak passes with the strict navy check,
  and its report lists every re-measured follow-up.
- All of `format:check`, `lint`, `typecheck`, `test`, `build`, `build:e2e` and `test:e2e` pass, and the soak
  passes, for each PR.

## Left to the builder

- How classes and each building's staff are stored in the province state, and how saves carry them.
- How jobs, hiring shares, class tax and needs are written in the data, and which stats join the bonus registries.
- The final tuned values that meet the targets, recorded in the plan and docs.
- How the new ledger lines and stability causes are named, and each new localization key and its English text.
- The new buildings' upkeep, in line with today's buildings of like cost.
