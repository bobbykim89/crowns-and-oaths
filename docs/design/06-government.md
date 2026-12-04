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

> **Proposed:** The tax level, core status and stability modifiers multiply it too (Phase 6).

> **Proposed:** Stability "penalties" and "bonuses" written as percentages in the notes (for example
> "20% stability penalty") mean **stability points** on the 0-100 scale.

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

> **Proposed:** The Chief of Justice (x (1 - 0.04 to 0.20)) and trait and stability modifiers
> (x (1 + modifier)) join the product in Phase 6. Stability modifies the rate by -2% per 5 stability above
> 50 and +2% per 5 below.

## Stability

How stable your country is, on a 0-100 scale. **Base 50.**

- Above 50: **+2% bonus per 5 points**. Below 50: **-2% penalty per 5 points**.
- **Raises stability:** access to luxury goods, low tax, good harvests, festivals, stability buildings
  (patrol office), troops stationed in the province.
- **Lowers stability:** food shortage, war, high tax, famine, natural disasters, humiliation, slavery.

> **Proposed:**
> - The +/-2% per 5 points applies to tax income and production. Manpower uses its own stability rule (see
>   [Resources](04-resources-economy.md#manpower)), so the two don't stack.
> - There is a **national** stability value, and each province also has **local** stability = national +
>   local modifiers (patrol office, garrison, non-core penalty, food shortage). Rebels use local stability.
> - Stability drifts back toward 50 by 1 point per month, unless something holds it there.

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

> **Proposed:** One advisor per type at a time. Salary = 1 gold per month x stat (tuning value). New advisors
> are 30-50 years old.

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
>   (Phase 6).
> - More modifiers to growth: war in the province -1%, famine event -5% at once, low local stability (below
>   30) -0.5% (Phases 6, 7 and 9).
> - Population drives: tax (free only), food demand (everyone), manpower (free only), luxury demand (free
>   only), and production (slaves add production in Aidmir and Kush).
> - Conquering a province: Aidmir and Kush (at high caste rigidity) can turn part of its population into
>   slaves (see [Faction Mechanics](15-faction-mechanics.md)).
> - Leon's mainland slowly loses population to the colonies (emigration) (see
>   [Faction Mechanics](15-faction-mechanics.md#leon)).

## Rebels

> **Proposed:** This whole section fills a gap in the notes. Revolts already exist in the notes
> (Aidmir's slave rebellion, Eccitian Free Tribes, Leon's colonies breaking away, Muberk's civil war). This
> section gives them one shared system.

```mermaid
flowchart TD
    Low[Province local stability below 20, or a faction trigger] --> Risk[Monthly revolt risk grows]
    Risk --> Spawn[Rebel army appears in the province]
    Spawn --> Fight{Player sends an army?}
    Fight -- defeats rebels --> Calm[Province stays, stability +5]
    Fight -- no army within 6 months, or rebels win --> Break[Province breaks away]
    Break --> NewNation[Joins or forms a rebel nation]
```

| Rebel type | Trigger | If it succeeds |
|---|---|---|
| Unrest rebels | Local stability below 20 (below 30 for non-core provinces) | Province forms a breakaway nation, or returns to its former owner if it was conquered |
| Slave rebellion (Aidmir) | Region legitimacy reaches 0 | Breaks away **right away** unless troops arrive. The rebel army stays on guard in the region. |
| Eccitian Free Tribes | Aidmir dominance over Eccitia falls too low | Eccitian provinces return to Eccitia |
| Colonial separatists (Leon) | Bond with Colonies near 0 | Colonies declare independence together |
| Civil war (Muberk) | Balance of Power too far to one side | The losing side rises with part of the provinces and army |

- Rebel army size: 1 regiment per 10,000 population in the province (tuning value).
- Revolt risk per month = (threshold - local stability) x 0.5%, for example 5% at stability 10 (tuning value).
