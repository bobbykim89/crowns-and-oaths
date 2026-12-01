# Diplomacy

Every diplomatic action uses **diplomatic power**, which refills slowly up to a cap.

> **Proposed (tuning values):** Diplomatic power cap is 100. It refills at 0.5 per day, modified by the
> Negotiator (+20%) and Reserved (-20%) traits, the Tyrant trait (-20%), the Chief of Exterior (+4% to +20%),
> and embassies (+5% each).

## Relationship

- Every pair of countries has a **relationship** from **0 to 100**.
- Some diplomatic actions need the relationship to be above or below a certain value.

> **Proposed:** Relationships slowly drift (1 point per month) toward a baseline set by starting attitudes:
> friendly 70, neutral 50, hostile 20 (see [Factions](02-factions.md#starting-relations)). Events and
> actions move them away from it.

```mermaid
flowchart LR
    subgraph Low[Below 30]
        E[Embargo]
        J[Justify war claim]
        D[Declare war]
    end
    subgraph Mid[Above 50]
        Emb[Open embassy]
        NAP[Non-Aggression Pact]
    end
    subgraph High[Above 60]
        DP[Defensive Pact]
        CU[Customs Union]
    end
    subgraph Top[Above 80]
        AL[Alliance]
    end
    Low --- Mid --- High --- Top
```

## Actions

| Action | Requirement | Effect | DP cost *(Proposed, tuning)* |
|---|---|---|---|
| **Improve relationship** | — | Spends diplomatic power **every day** to raise relationship until it reaches 100 or the player stops. | 0.5/day for +0.25/day |
| **Damage relationship** | — | Same as above, but lowers relationship. | 0.5/day for -0.25/day |
| **Open embassy** | Relationship **over 50** | One-time cost. Discounts diplomatic actions with that country and adds daily diplomatic power. Closes during a war with that country. | 30 (actions with them 25% cheaper) |
| **Non-Aggression Pact** | Over 50, embassy | Neither side can go to war with the other for **4 years**. | 20 |
| **Defensive Pact** | Over 60, embassy | If one is attacked, the other joins the war automatically. | 30 |
| **Customs Union** | Over 60, embassy | Trade relationships grow faster. **Breaks automatically** if relationship falls below 50. | 30 |
| **Alliance** | Over 80, embassy | The ally can join **any** war, defensive or offensive. If the ally refuses, the alliance breaks and relationship drops by **30**. **Empires** (Aidmir, Muberk, the Kush Empire) are unlikely to form alliances. | 50 |
| **Embargo** | Relationship **below 30** | Cuts off all trade with the target. | 10 |
| **Justify war claim** | Below 30 | Spends diplomatic power **every day** while justifying (see [Battle and War](11-battle-and-war.md#claims)). | 0.25/day |
| **Declare war** | Below 30 | One-time cost. **-20 stability** if declared without a claim. Relationship becomes **0** when the war starts. | 20 |

> **Proposed:**
> - **Breaking a treaty** (pact, customs union or alliance) costs -30 relationship with the partner and -5 with
>   everyone else. **Mercia** pays only -10 with the partner, but -10 with everyone else: breaking treaties is
>   cheap for Mercia, but everyone's trust in it drops.
> - **Peace treaty** actions (offering, accepting, rejecting terms) cost no diplomatic power (see
>   [Battle and War](11-battle-and-war.md#war-points)).
> - Non-Aggression Pacts end after 4 years and can be renewed.

## Calls to war

```mermaid
flowchart TD
    Attack[Country A attacks country B] --> DPact{B has defensive pacts?}
    DPact -- yes --> Auto[Pact partners join automatically]
    DPact -- no --> AllyB
    Auto --> AllyB{B has allies?}
    AllyB -- yes --> Ask[Each ally decides]
    Ask -- joins --> Joined[Ally at war]
    Ask -- refuses --> Broken[Alliance breaks, -30 relationship]
    Attack --> AttackAlly[A calls its own allies]
    AttackAlly --> Ask
```

## Faction diplomacy notes

- **Mercia's Merchant Council** may force the Duke to declare war, leave a war, or embargo a country (see
  [Faction Mechanics](15-faction-mechanics.md#mercia)).
- **The Northern Federation** acts as a defensive pact plus trade union among its members, and its yearly
  council can create federation-wide pacts (see [Events and Decisions](14-events-decisions.md#seirone)).
