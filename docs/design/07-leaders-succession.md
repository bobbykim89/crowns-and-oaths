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

Built in Phase 8a, the diplomacy effects (Negotiator, Reserved, Tyrant) are in force: a share of the daily
diplomatic power refill. Built in Phase 8b, the Mercantilist's +15% trade income is in force, added to the
tariff bonus. Built in Phase 11a, Engineer's +15% and Pious's −15% research are in force.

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
| Minors | Random |

Every ruled country starts with a family, set in `scenarios/149/dynasties.json` (built in Phase 7b): the
ruler's name, age, regnal number and trait, a spouse, and the children with their ages. Traits left out of
the data are rolled each new game. The names, houses and ages are the spec's *(proposed: the developer may
rename them)*; see the Phase 7 spec for the full table.

| Government | Countries | Titles |
|---|---|---|
| Kingdom | Seirone, Leon, Sarga, the 12 Kush kingdoms | King / Queen; spouse Queen / Prince; children Prince / Princess |
| Empire | Aidmir, Muberk | Emperor / Empress; spouse Empress / Prince; children Prince / Princess |
| Duchy | Mercia, Ipiron | Duke / Duchess; spouse Duchess / Lord; children Lord / Lady |
| Chiefdom | Dagoria | Chieftain; the spouse has no title; children Prince / Princess |
| Order | White Mountain | Grand Master, elected, no family |
| None | Black Forest, Eccitia, the Steppe, the Archipelago Natives | No ruler and no trait effects |

Regnal numbers show from II on: King Harshadev, then Harshadev II.

## Death of a ruler

- A king, queen or emperor can die of **old age** or **sickness**. The **heir** then inherits the crown.
- Each day each person rolls against a yearly chance spread over the year's days, so deaths and births fall
  on any day: **0.5%** a year under 40, **2%** from 40 to 59, **6%** from 60 to 69, **15%** at 70 and over
  (built in Phase 7b; values in `common/dynasty.json`). Muberk's **Patriarch** isn't a ruler with a trait. He
  is represented only through the Balance of Power.
- Only the ruler's trait counts. Stability goes to the stability target, corruption points to every
  province's corruption rate, production beside stability's modifier, research on the kingdom's research a day (built in Phase 11a). Attack and defense took hold in Phase 9b: a ruler's attack adds to
  each of its armies' power when they attack, and its defense when they defend (nothing in a regency).

## Heirs

- **Primogeniture** (the eldest son) is the default rule.
- You can choose another son, or a **daughter**, as heir instead, but it costs **stability**.
- Naming a daughter requires the research **Revision of Succession Law** (a Government project since Phase 11a,
  9,000 research). **Seirone** and **Mercia** start with it already done: Seirone's first monarch was a queen, and Mercia has had duchesses since the pirate
  duchess who sank Leon's golden fleet.
- Young heirs can die of sickness or injury at any age before adulthood, so it is wise to wait until an heir
  is an adult before choosing.
- An heir's trait is **hidden until their teens**. Until then it is a mystery box.
- Once an heir is chosen, the choice **cannot** be changed, unless that heir dies before inheriting.
- Without a chosen heir, the heir is the eldest son, or with no sons the eldest daughter (no law needed then).
- When the crown passes, the new ruler's siblings and the old ruler's spouse leave the family.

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

Built in Phase 7b (values in `common/dynasty.json`):

- A ruler with a spouse, the mother 18 to 45, has a 15% yearly chance of a child (50/50 son or daughter).
  New names avoid those of the living family while the culture's list allows.
- Children die before adulthood with a 2% yearly chance. Traits are revealed at 13. Adulthood is 16.
- Naming an heir is a command. Naming the heir primogeniture names is free and locks them in; passing over
  the eldest costs -10 stability; naming a daughter while a son lives costs -15 and needs the law.
- **No heir at all:** a distant relative of the house (25 to 50, a random trait, married to a new spouse)
  takes the throne, and the stability target takes -20 for 24 months (a succession crisis). The White
  Mountain instead elects a Grand Master aged 45 to 60, with no crisis.
- A ruler who inherits under age 16 rules through a **regency**: no trait effects until 16, and -5 to the
  stability target.
- Your coronations pop up, as do the great powers' (Seirone, Aidmir, Leon, Mercia, Muberk); the rest go to
  the chronicle under the Decisions panel, the last 20.

> **Proposed:** Kush rulers who form the Kush Empire take the title **Emperor** or **Empress of the Kush
> Lands**.

## Marriage

Built in Phase 7b. A ruler single at 16 or over gets the **marriage offer** event: 6 months after being
widowed, at once when crowned single, and a year after declining. It names two candidates of the other sex
aged 16 to 30: **the wealthy match** (a dowry of 2 months of tax), **the match the people love** (stability
+5), or **not yet**. Other countries take the wealthy match. An offer belongs to the ruler it was made to.
Royal marriages between countries arrive with diplomacy (Phase 8).

## The dark options

Built in Phase 7b, player only, from the family section; data in `common/dynasty.json` (`plots`):

| Option | Target | Needs | Cost | Result |
|---|---|---|---|---|
| Send to a monastery | A child | — | Gold -3 months of tax, stability -5 | They leave the family for good |
| Arrange an accident | A child | Not targeted in 5 years | Gold -1 month | 2 in 3 they die; 1 in 3 exposed: stability -20, gold -3 months |
| Force an abdication | The ruler | An heir | Gold -6 months, stability -10 | The heir is crowned |
| A sudden illness | The ruler | An heir; not targeted in 5 years | Gold -2 months | 2 in 3 the ruler dies; 1 in 3 exposed: stability -25, gold -6 months |

The 5 years count from the try, whatever the outcome. When the heir turns 13 with Reserved, Dissolute,
Illegitimate Heir or Tyrant, the **nature shows** event offers to accept them, or the monastery or the
accident at the same costs.
