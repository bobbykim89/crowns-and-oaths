# Government

## Tax

Every subject pays tax, and for most governments it is the main source of income. More population means more
tax. **Slaves don't pay tax** (Aidmir, Kush). The player sets the tax rate, which affects stability.

| Tax level | Tax income | Stability |
|---|---|---|
| Very low tax | -40% | +20 |
| Low tax | -20% | +10 |
| Moderate tax | standard | — |
| High tax | +20% | -10 |
| Very high tax | +40% | -20 |

**Province tax income = proposed tax income x (1 - corruption)**

Built in Phase 5a (tuning value): tax income = free population / 5,000 x 0.1 gold per month (populations
are 5x the first draft's, so the rate is a fifth), times (1 + building bonuses: tax office +20%, royal palace
+20% in the capital), taken daily as a 30th of the monthly amount.

Built in Phase 6a: tax = Phase 5's daily tax x (1 + building bonuses + the luxuries bonus, up to +10%) x
(1 + tax level) x (1 + stability's modifier), rounded at each step. The player sets the tax level with a
command from the Government panel, applied at once even while paused; tax follows it from the next day.
Other countries stay at Moderate until the AI (Phase 13).

**Phase 13b:** at each think an AI country sets High from 60 stability with none of its land in revolt, Low
below 30, and Moderate otherwise (`economy.tax` in `common/ai.json`). The setting is outside its monthly
actions.

Stability "penalties" and "bonuses" written as percentages in the notes (for example "20% stability
penalty") mean **stability points** on the 0-100 scale.

> **Proposed:** Core status multiplies tax too (Phase 9).

## Income and expenses

| Income | Expenses |
|---|---|
| Tax income | Government buildings: tax office, barrack, stable, trading port, university, patrol office, fortress |
| Trade income (for trade-dependent factions it can be larger than tax) | Unit upkeep (elite units cost more, base and light infantry less) |
| War reparations received | Salaries for commanders, admirals and advisors |
| Miscellaneous event income | Events such as natural disasters (food and gold) and festivals (gold) |
| | War reparations paid: the loser pays 10% of tax income for 4 years |
| | Establishing trade routes, research boosts and special projects |

## Corruption

The share of tax income that is wasted before it reaches the treasury.

- **Default: 20%** of tax income is lost.
- Reduced by tax offices (-10%), the royal palace (-50% in the capital), infrastructure (-10% per level above
  1), the Chief of Justice advisor, and high stability.
- Increased by low stability and by the **Dissolute** and **Tyrant** ruler traits.

Corruption is calculated per province and the modifiers are **multiplicative**: they scale the rate rather
than subtracting points. Built in Phase 5a: province corruption = 20% x (1 - tax office 0.10) x (1 - royal
palace 0.50) x (1 - infrastructure 0.10 per level above 1), clamped to 0-90%. Example: a level-3 province
with a tax office ends up at 20% x 0.9 x 0.8 = 14.4%.

Built in Phase 6a: stability joins the product as x (1 - stability's modifier) before the clamp: x0.8 at
stability 100, x1.2 at 0.

> **Proposed:** The Chief of Justice (x (1 - 0.04 to 0.20), Phase 6b) and the ruler's traits (Phase 7) join
> the product too.

## Stability

How stable your country is, on a 0-100 scale. **Base 50.**

- Above 50: **+2% bonus per 5 points**. Below 50: **-2% penalty per 5 points**.
- **Raises stability:** access to luxury goods, low tax, good harvests, festivals, stability buildings
  (patrol office), troops stationed in the province.
- **Lowers stability:** food shortage, war, high tax, famine, natural disasters, humiliation, slavery.

Built in Phase 6a (tuning values in `common/government.json`):

- **National stability** walks toward a **target**: 50 + the tax level (Very low +20 … Very high -20,
  averaged over the days of the month just ended) + luxuries (+10 x last month's share of demand met) +
  a negative treasury (-10 while gold is below 0 at the month's close), clamped to 0-100. On the 1st of
  each month it moves up to **2 points** toward the target. Every country starts at its target (50).
- **One-off pushes** on the same 1st, after the movement: a food shortage gives -20 x last month's unmet
  share of food demand; on 1 January the harvest just rolled gives bountiful +5, poor -5. The result is
  clamped to 0-100, and the month's record keeps each step as applied, so the top bar's tooltip adds up.
- **Its effects:** stability's modifier is (stability - 50) x 0.4% (+20% at 100, -20% at 0), the notes'
  "2% per 5 points" read as a straight line. It multiplies tax and every kind of production (farming,
  minerals, goods, luxuries, and workshops' whole recipe), applied in each province's daily output, so low
  stability also slows building. The economy uses national stability.
- **Local stability** = national + local causes, clamped to 0-100, recomputed on the 1st: a patrol office
  +20, and its own food shortfall -20 x the share its farms fell short of what its people ate last month.
  Revolts use local stability (see [Rebels](#rebels)).
- On the 1st: the month closes, then (1 January) the harvests and advisor candidates roll, then stability
  closes, then revolts roll, then manpower follows (built in Phase 6b).
- Manpower uses its own stability rule (see [Resources](04-resources-economy.md#manpower)). Built in Phase
  9a, it is the maximum of a pool that refills a 120th of it on each 1st (`manpower.refillMonths` in
  `common/government.json`), after the maximum is recomputed.
- **The ruler** (built in Phase 7b, see [Leaders and Succession](07-leaders-succession.md)): the ruler's
  trait adds its stability to the target ("Ruler: Pious +10" in the tooltip), its corruption points to every
  province's corruption rate before the clamp, and its production beside stability's modifier. A ruler under
  16 gives a regency's -5 instead, and no trait effects. A succession crisis is a timed modifier: the target
  -20 for 24 months. Naming an heir out of line and the plots push stability on the next 1st, as events do.
  So Seirone, whose queen is Wise and Benevolent, starts at 55.

- **Events and decisions** (built in Phase 7a, see [Events and Decisions](14-events-decisions.md#as-built-in-phase-7a)):
  a stability effect is a push applied at the next 1st's close, after the harvest's, and shown in the
  tooltip as "Events" from the moment it's chosen. **Timed modifiers** add to the stability target, a
  province's local stability, tax, farming or corruption for some months, and show with their months left
  in the tooltips of the numbers they change. They end on the first 1st on or after their end day; a newer
  one from the same source, kind and province replaces the older. A revolt from an event takes 20 from the
  province's local stability for 6 months, and the province can't recover from it before that ends.

> **Proposed:** Garrisons, war and non-core status join local stability in Phase 9. Slavery's stability
> effect arrives with slaves in Phase 12 (built in 12b: Aidmir's target -1 per 5% of slaves above 30%; see
> [Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-12b)).

## Advisors

Advisors give useful bonuses. They work like commanders: you choose from **3 random candidates**, they need a
salary while hired, they can die or retire, and their bonus disappears when they do. You can **fire them at
any time**. Stats range **1 to 5**, and better stats cost a higher salary.

| Advisor | Bonus (stat 1 to 5) |
|---|---|
| Chief of interior | Global stability +2% to +10% |
| Chief of treasury | Global tax +2% to +10% |
| Chief of justice | Global corruption reduction +4% to +20% |
| Chief of commerce | Global trade +4% to +20% |
| Chief of exterior | Daily diplomatic power +4% to +20% |

Built in Phase 6b (tuning values in `common/advisors.json`), the first three posts:

- **Chief of interior:** stability's target +2 x stat. It counts as hired at the month's close, and the
  stability tooltip's "Heading to" shows it as soon as one is hired.
- **Chief of treasury:** +2% tax x stat, added to the buildings' and luxuries' tax bonus.
- **Chief of justice:** the corruption rate x (1 - 4% x stat), after the buildings' cuts.
- **One advisor per type.** Each type offers **3 candidates**, rolled with the game's dice on the start date
  and every 1 January, replacing those not hired. Stats: 1 (30%), 2 (30%), 3 (20%), 4 (15%), 5 (5%). Names
  come from one list of 20 given and 20 family names.
- **Salary:** 1 gold a month x stat, taken daily as a 30th, as its own gold line ("Advisors"), paid even when
  gold is below 0.
- **Hire and fire are commands**, applied at once, even while paused; no hiring fee. A hired candidate leaves
  the list; a fired advisor is gone. Every country rolls candidates, but only the player hires until the AI
  (Phase 13).
- **The AI's advisors (Phase 13b):** at each think, outside its monthly actions, an AI country hires at most
  one advisor. It tries the types its profile wants, in order, and takes the first with an empty post. It
  hires that type's best candidate whose salary is below last month's gold change, so its gold keeps rising.
  In debt it fires its costliest advisor, one a think, before anything else in its crisis.

- **Retiring:** built in Phase 7a as the "An advisor retires" event: let them go, or pay 2 months of tax
  for +2 stability; either way the post is empty.

- **Chief of exterior:** built in Phase 8a: +4% of the daily diplomatic power refill x stat (see
  [Diplomacy](08-diplomacy.md#as-built-in-phase-8a)).

- **Chief of commerce:** built in Phase 8b: +4% tariffs x stat (see
  [Trade](09-trade.md#as-built-in-phase-8b)).

> **Proposed:** Advisors age and die in a later phase; new advisors are 30-50 years old.

## Population

Built in Phase 5a (tuning values). Each land province's starting population is set in the scenario: plains
150,000, hills 100,000, forest 75,000, marsh and jungle 60,000, mountains 40,000, desert 20,000; x1.5 on a
river, x0.7 when cold, x1.2 when tropical, x2 for a capital, rounded to the nearest 1,000 (about 45 million
in the whole world). On the 1st of each month, every owned province changes by last month's food. "Its own
food" is what its own farms made against what its own people ate:

- **Growth:** a province that fed itself grows by 1% a year, plus up to 0.5% for its surplus (the full
  0.5% when it made twice what it ate), taken as a 12th each month.
- **Moving away:** a province that made less than it ate loses up to 2% a year (2% x its shortfall's share
  of what it ate) to the country's provinces with a surplus, shared by the size of their surplus. With no
  surplus province anywhere in the country, nobody moves.
- **Deaths:** in a month when the national store ran out, nobody in the country grows, and every province
  loses up to 2% a year: 2% x the month's unmet share of demand.
- Unowned land never changes.

> **Proposed:** The rest of this section fills a gap in the notes.
>
> - Each province has a **free population** and, in Aidmir and Kush, a separate **slave population**
>   (moved to Phase 12 with the faction mechanics, developer, 2026-12-04; built in 12b, see
>   [Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-12b)).
> - More modifiers to growth: war in the province -1%, famine event -5% at once, low local stability (below
>   30) -0.5% (Phases 6, 7 and 9).
> - Population drives: tax (free only), food demand (everyone), manpower (free only), luxury demand (free
>   only), and production (slaves add production in Aidmir and Kush).
> - Conquering a province: Aidmir and Kush (at high caste rigidity) can turn part of its population into
>   slaves (see [Faction Mechanics](15-faction-mechanics.md)).
> - Leon's mainland slowly loses population to the colonies (emigration) (see
>   [Faction Mechanics](15-faction-mechanics.md#leon)).

## Rebels

Built in Phase 6a, the first step of this system (developer, 2026-12-04):

- On the 1st, each owned province not in revolt with local stability below **30** rolls a revolt with chance
  **(30 - local) x 0.5%** a month (15% at 0), with the game's dice, in province order.
- **In revolt** a province is outside its owner's economy: no tax, no production, its people don't eat from
  the national store, no building upkeep, no population change, no new construction, and any construction
  there pauses. It keeps its owner on the political map, and its local causes stay as they were when it
  rose, so raising **national** stability ends it.
- **Recovery:** on the first 1st its local stability is 30 or above after the recompute, with no roll.
- The Government panel lists the provinces in revolt; the Stability map mode (F6) shows them in dark red.

Built in Phase 9b (2026-12-09): **rebel armies** rise the day after any of the player's provinces goes into
revolt (the monthly roll or an event), one regiment of the `rebels` roster's one unit (base class) per 10,000
people, at least one, with a notice. They don't march, pay nothing and take no attrition. An army that beats
them ends the revolt at once and gives the province **+5 local stability for 12 months**; that also ends an
event's hold on the revolt. A revolt that ends on its own on a 1st sends its rebels home. Breaking away, the
6-month clock and rebel nations still wait for war (9c and later), as the rest of this section proposes.

> **Proposed:** This whole section fills a gap in the notes. Revolts already exist in the notes
> (Aidmir's slave rebellion, Eccitian Free Tribes, Leon's colonies breaking away, Muberk's civil war). This
> section gives them one shared system.

```mermaid
flowchart TD
    Low[Province local stability below 30, or a faction trigger] --> Risk[Monthly revolt risk grows]
    Risk --> Spawn[Rebel army appears in the province]
    Spawn --> Fight{Player sends an army?}
    Fight -- defeats rebels --> Calm[Province stays, stability +5]
    Fight -- no army within 6 months, or rebels win --> Break[Province breaks away]
    Break --> NewNation[Joins or forms a rebel nation]
```

| Rebel type | Trigger | If it succeeds |
|---|---|---|
| Unrest rebels | Local stability below 30 (the threshold built in Phase 6a) | Province forms a breakaway nation, or returns to its former owner if it was conquered |
| Slave rebellion (Aidmir) | Region legitimacy reaches 0 | Breaks away **right away** unless troops arrive. The rebel army stays on guard in the region. |
| Eccitian Free Tribes | Aidmir dominance over Eccitia falls too low | Eccitian provinces return to Eccitia |
| Colonial separatists (Leon) | Bond with Colonies near 0 | Colonies declare independence together |
| Civil war (Muberk) | Balance of Power too far to one side | The losing side rises with part of the provinces and army (built in Phase 12a, see [Great revolts](#great-revolts)) |

- Rebel army size: 1 regiment per 10,000 population in the province (tuning value).
- Revolt risk per month = (threshold - local stability) x 0.5%, for example 5% at stability 10 (tuning value).

**As built in Phase 9c:** rebels unbeaten and not in battle for 6 months take their province: back to the
country it was taken from, as its core, or else unowned land. They disband and the player hears it. A
country's last province never breaks away.

### Great revolts

Built in Phase 12a (2026-12-11), settling the faction rows of the table above for Muberk's civil war; the
slave rebellion and the Free Tribes followed in 12b, and the colonies in 12d (at Bond with Colonies 0 every
colony rises together; unbeaten for 6 months they break away to the Free Colonies, see
[Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-12d)). Tuning values in
`common/factions.json` (`causes`); see [Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-12a).

- **Rising:** a faction meter's trigger raises several of the player's provinces together under one **cause**.
  Each gets rebels as above (1 regiment per 10,000 people) and goes into revolt outside the economy. In a civil
  war a third of each army's regiments (rounded down, never mercenaries) **defects**, joining the rebels of the
  risen province nearest to it; an army in a battle or at sea defects when it is free. A notice tells the
  player.
- **Beaten:** when every rebel army of the great revolt has been beaten, it ends: its provinces return to the
  economy with +5 local stability for 12 months, and its cause's reset applies (a civil war puts the Balance of
  Power back to 50).
- **Breakaway:** left unbeaten for the cause's wait (6 months for a civil war), its provinces still in revolt
  break away together, unless its rebels are fighting a battle. They go to the cause's **dormant country**
  (see [Factions](02-factions.md#dormant-countries)), which **wakes**: it owns them, its rebels become its
  armies, it gets a generated ruler, starts at relations 20 with its former owner, and the old owner gets a
  war claim on it. From then on it is an ordinary country. The cause's meter resets, and the cause can rise
  again later, to the same country.
- **The Government panel** lists each great revolt with its provinces, its rebels and the months left.
- Only the player's provinces have great revolts.

## As built in Phase 17b

Built 2026-12-20, from [Update 1](20-update-1.md#needs-and-contentment). Stability's luxury cause and the
monthly food push give way to the people's contentment (see
[Resources](04-resources-economy.md#as-built-in-phase-17b) for needs and moods). Tuning values are
`contentment` in `common/government.json`.

- **National target:** **happy people** + 10 × the country's happy share, each province's weighed by the tax
  of its classes that want luxuries; **unhappy people** − 20 × the unhappy share, weighed by every class's tax.
  Both read last month's record. They replace luxuries (+10 × share met) and the food push (−20 × unmet share
  at once): a famine now lowers the target, and stability walks toward it at the usual 2 points a month. The
  variety cause stays. At the 149 start every playable country's first-month target is within 2 points of
  before.
- **Local stability** gains a contentment cause: the province's own points (+10 × its happy share where any of
  its people want luxuries, − 20 × its unhappy share) less its country's. A governor's office adds +5. The
  province's own food shortfall (−20) stays.
- The stability tooltip names happy and unhappy people with their shares; the province's tooltip shows its
  contentment against the country's as a row, so the rows still add up.

## As built in Phase 18c

Built 2026-12-21. Land that breaks away to nobody is no longer lost for good: any country whose land borders it
may **settle** it (see [Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-18c)). The country whose core
it was gets it back as a core at once; anyone else gets a non-core to integrate. Unowned land remembers whose core
it was (`conquest.from`), as it already did for a retaking.
