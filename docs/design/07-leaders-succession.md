# Leaders and Succession

## Ruler traits

Every ruler has **one of 12 traits**. Each trait has positive and/or negative modifiers.

| Trait | Rarity | Type | Effect (notes) | Proposed values (tuning) |
|---|---|---|---|---|
| **Wise and Benevolent** | Rare (1/22) | Best | Master Bureaucrat + Conqueror combined | All bonuses from both |
| **Master Bureaucrat** | 1/11 | Great, internal affairs | Less corruption, more stability | -5 corruption points, +5 stability |
| **Conqueror** | 1/11 | Great, military | Attack and defense bonus | +10% attack, +10% defense |
| **Negotiator** | 1/11 | Diplomacy | More daily diplomatic power | +20% diplomatic power per day |
| **Mercantilist** | 1/11 | Trade | Trade income bonus | +15% trade income |
| **Engineer** | 1/11 | Production | Production and research bonus | +10% production, +15% research |
| **Pious** | 1/11 | Faith | Stability up, research down | +10 stability, -15% research |
| **Deliberate** | 1/11 | Cautious | Stability bonus, military penalty | +10 stability, -10% attack and defense |
| **Reserved** | 1/11 | Bad | Less daily diplomatic power | -20% diplomatic power per day |
| **Dissolute** | 1/11 | Bad | More corruption | +5 corruption points |
| **Illegitimate Heir** | 1/11 | Bad | Stability penalty | -10 stability |
| **Tyrant** | Rare (1/22) | Worst | Corruption, stability, diplomacy and military penalties | +10 corruption, -10 stability, -20% diplomatic power, -10% attack and defense |

**Odds:** the two rare traits (Wise and Benevolent, Tyrant) each have **1/22**, half the odds of the others.
The other 10 each have **1/11**. (2 x 1/22 + 10 x 1/11 = 1.)

## Starting rulers

| Faction | Starting trait |
|---|---|
| Seirone | Wise and Benevolent |
| Leon | Wise and Benevolent |
| Aidmir | Tyrant |
| Mercia | Mercantilist |
| Muberk | Master Bureaucrat |
| Each Kush kingdom | Random, depending on the kingdom |
| Minors | Random *(Proposed)* |

## Death of a ruler

- A king, queen or emperor can die of **old age** or **sickness**. The **heir** then inherits the crown.

> **Proposed (tuning values):** Yearly death chance is 0.5% under 40, 2% from 40 to 59, 6% from 60 to 69, and
> 15% at 70 and over. Muberk's **Patriarch** isn't a ruler with a trait. He is represented only through the
> Balance of Power.

## Heirs

- **Primogeniture** (the eldest son) is the default rule.
- You can choose another son, or a **daughter**, as heir instead, but it costs **stability**.
- Naming a daughter requires the research **Revision of Succession Law**. **Seirone** and **Mercia** start
  with it already done: Seirone's first monarch was a queen, and Mercia has had duchesses since the pirate
  duchess who sank Leon's golden fleet.
- Young heirs can die of sickness or injury at any age before adulthood, so it is wise to wait until an heir
  is an adult before choosing.
- An heir's trait is **hidden until their teens**. Until then it is a mystery box.
- Once an heir is chosen, the choice **cannot** be changed, unless that heir dies before inheriting.

```mermaid
flowchart TD
    Born[Child born] --> Teen{Reaches teenage years?}
    Teen -- dies young --> Gone[Removed]
    Teen -- yes --> Reveal[Trait revealed]
    Reveal --> Choose{Player names an heir?}
    Choose -- eldest son --> Heir[Heir locked in]
    Choose -- other son or daughter --> Cost[Stability cost, daughter needs Revision of Succession Law]
    Cost --> Heir
    Choose -- not yet --> Default[Primogeniture applies by default]
    Heir --> RulerDies{Ruler dies}
    Default --> RulerDies
    RulerDies --> Crown[Heir crowned, global coronation event]
    Heir -- heir dies first --> Choose
```

> **Proposed (tuning values):**
> - A ruler between 18 and 45 with a spouse has a 15% yearly chance of a child (50/50 son or daughter).
> - Children die before adulthood with a 2% yearly chance. Traits are revealed at 13. Adulthood is 16.
> - Skipping primogeniture costs -10 stability. Naming a daughter while sons exist costs -15.
> - **No heir at all:** a distant relative takes the throne with a random trait and -20 stability for 2 years
>   (a succession crisis).
> - A ruler who inherits under age 16 rules through a **regency**: no trait effects until 16, and -5 stability.
> - Kush rulers who form the Kush Empire take the title **Emperor** or **Empress of the Kush Lands**.
