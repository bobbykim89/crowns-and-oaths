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
>   everyone else. **Mercia** pays less with the partner (built in Phase 12a, see
>   [As built in Phase 12a](#as-built-in-phase-12a)).
> - **Peace treaty** actions (offering, accepting, rejecting terms) cost no diplomatic power (see
>   [Battle and War](11-battle-and-war.md#war-points)).
> - Non-Aggression Pacts end after 4 years and can be renewed.

## As built in Phase 8a

Tuning values in `common/diplomacy.json`; starting relationships in `scenarios/149/relations.json`.

- **Diplomatic power:** starts at 50, cap 100, refills 0.5 a day. The ruler's trait adds its share of the
  0.5 (Negotiator +20%, Reserved and Tyrant -20%; nothing during a regency), the Chief of Exterior 4% per
  star, each embassy the country keeps abroad 5%. The top bar shows "Diplomacy 50/100" with a tooltip of the
  day's causes.
- **Relationships:** one value per pair, 0-100, shown and compared in whole points (rounded down). On the 1st
  each moves 1 toward its **baseline**: its starting value, +15 while a royal marriage stands. A pair with
  improve or damage running either way doesn't drift.
- **Improve and damage** are commands: 0.5 power a day for ±0.25 a day, one per target; each stops when its
  owner can't pay a day or the relationship reaches 100 (or 0).
- **Treaties** are proposed by command and answered at once by the acceptance rule. The relationship
  thresholds above are the main acceptance factor, not a hard block: the target accepts when the sum of
  relationship minus threshold, the starting attitude (friendly +10, hostile -20), embassies each way (+5
  each), Federation membership (+20), an alliance with an empire (-50), the target's alliances (-10 each, for
  an alliance) and an embargo by the proposer (-100) is 0 or more. The embassy requirement and the embargo's
  "below 30" are hard, and so is a customs union's 50 (it would break on the next 1st). An accepted proposal pays its cost, 25% less with an embassy there.
- **Royal marriage** (embassy; both countries ruled by a dynasty, neither an order; 20 power; threshold 60):
  +15 to the baseline while both rulers who made it reign; it ends by itself when either crown passes.
- **Breaking** a pact, customs union, alliance or royal marriage is a command: -30 with the partner, -5
  between the breaker and every other country. Closing an embassy is free. A non-aggression pact ends after 4
  years and a customs union breaks on the 1st when the relationship is below 50, each without penalty and
  with a notice; the endings run before the month's drift.
- **Embargo:** one-sided, 10 power, the relationship below 30; lifted for free. Built in Phase 8b, it
  stops every trade route between the two, either way (see [Trade](09-trade.md#as-built-in-phase-8b)).
- **The Northern Federation:** members always count as having a defensive pact and customs union with each
  other (shown as "Federation", neither proposed nor broken) and start with embassies both ways.
- Not yet: war (Phase 9), the AI's own diplomacy (Phase 13).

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

**As built in Phase 9c:** claims, declaring war, who joins and war's effect on treaties and relationships
are in [Battle and War](11-battle-and-war.md#as-built-in-phase-9c). Pacts and alliances with the target
block a declaration until broken; Federation members can't fight each other; a country tied to both
leaders stays out; an ally that refuses breaks the alliance with its caller.

## As built in Phase 12a

Built 2026-12-11. **Mercia breaks treaties cheaply:** when Mercia breaks a pact, customs union or alliance
the partner's relation falls by **15**, not 30; every other country's still falls by 5, so everyone's trust in
Mercia drops all the same. It is a per-country override, `breaking.byCountry` in `common/diplomacy.json`
(`"mercia": { "partner": -15 }`), so other countries or a mod can get one. The proposed -10 with everyone else
was not adopted. An event's `declareWar` that finds a treaty in the way breaks it at the breaker's normal cost.

## As built in Phase 13a

Built 2026-12-15. AI countries improve and damage relations, justify claims and declare war by the same rules
as the player (see [AI](16-ai.md#as-built-in-phase-13a)). A player called to arms by an ally chooses in a
dialog; refusing breaks the alliance at -30 as before, and a call that would put the player beside an enemy
from another war can only be declined, at no cost. Truces don't block calls to arms. The Diplomacy panel shows
the selected country's wars (at war with, at war beside) and truces.

## Proposals to the player (Phase 13b)

A country proposing a treaty to the player passes the usual checks, acceptance included (the player's side of
the total), and then asks in a dialog instead of signing at once. It pays nothing until the player signs.
Signing checks the treaty again (embassy, power, war, already signed) and refuses with the reason when it no
longer holds. Declining costs nothing. A country doesn't propose the same treaty to the player again within
12 months of proposing it, answered or not (`economy.proposeToPlayerMonths` in `common/ai.json`); another
treaty is unaffected.

## The AI's diplomacy (Phase 13b)

At each think, outside its monthly actions, an AI country issues at most one diplomatic command
(`src/sim/ai-diplomacy.ts`). It works through its treaty wants in this order:

1. An alliance with each friend that counts one of its rivals a rival too, or a defensive pact as the fallback
   (an alliance held covers both).
2. A non-aggression pact with each land neighbour that isn't its war target, while its strength is below its
   profile's ratio of the neighbour's.
3. A customs union with each partner of an international route it owns or that runs to it.

It never proposes to a rival or to a country at war with it, and never a treaty the pair already holds. The
first want it may propose now wins. A want refused only for want of an embassy proposes the embassy instead.
With nothing to propose, a profile with `embargoRivals` (Aidmir, Mercia) embargoes the first rival it may
(below 30). A proposal to the player goes through the dialog (above).

Improving relations serves the wants. The AI improves first the partner of the want whose acceptance falls
short of 0 by the least, with a relationship below 100. Otherwise, as in 13a, it improves the friend below 70.
An improve stops at 100, or at 70 unless a short want still needs it.

It breaks a treaty only to declare war: a non-aggression pact with a rival it is ready to fight. The pact no
longer shields a rival from being its war target, and the think breaks it and declares in the same month, both
or neither. It breaks one only when it could declare at once (power, relationship) and would still be ready
once the break has cost it standing with everyone, its allies included.
Alliances, defensive pacts and pacts with non-rivals still hold.

## As built in Phase 18g

Built 2026-12-23, from the developer's play-test as Seirone (see the
[Phase 18g spec](../superpowers/specs/2026-12-23-phase-18g-relations-design.md)). An improve and a damage
running on the same pair cancelled exactly, and the drift is off while either runs, so a relationship one side
was souring could stay put for years.

- **Insult** is a command (`insult` in `common/diplomacy.json`):
  - It costs **20** diplomatic power, with no embassy discount, and the relationship drops by **20** at once,
    never below 0.
  - For **6 months** the insulted country can't improve with the insulter. Its running improve stops, and a new
    one is refused: "They insulted us: we can't make up until …". Damaging, treaties and embargoes are
    unaffected, and the insulter may still improve.
  - The insulter waits **12 months** to insult the same country again. The wait is at least the block (the
    content check refuses a shorter one), so the insulted side always gets a window to make up.
  - It is refused at war, at 0 and without the power. It needs no embassy or threshold, breaks no treaty and
    gives no claim.
  - The diplomacy state keeps each pair's latest insult (insulter, insulted, day) until its wait has passed.
- **The AI** insults its war target while souring (see [AI](16-ai.md#as-built-in-phase-18g)).
- **Cards:** the player hears by lower-right card, without the clock stopping:
  - their justification finishing;
  - a claim given by an event, a decision or a great revolt (one they didn't already hold);
  - another country starting to justify a claim on them;
  - another country getting a claim on them (justified, from an event, or from an AI stage whose claims now
    cover their land);
  - an insult.

  Clicking one opens that country in the Diplomacy panel.
- **The Diplomacy panel** has Insult beside Improve and Damage, a line while the player's insult blocks the
  selected country, and the country's claim on the player with its date ("Claim on us until …", "Justifying
  a claim on us", or the old claim).

## Faction diplomacy notes

- **Mercia's Merchant Council** may force the Duke to declare war, leave a war, or embargo a country (see
  [Faction Mechanics](15-faction-mechanics.md#mercia)).
- **The Northern Federation** acts as a defensive pact plus trade union among its members, and its yearly
  council can create federation-wide pacts (see [Events and Decisions](14-events-decisions.md#seirone)).
  Built in Phase 12c: membership is game state, so a member can leave (Seirone's Leave the federation), and
  the Council's non-aggression pacts, customs union and alliance are signed between every pair of members at
  no cost, skipping pairs that already hold one (see
  [Events and Decisions](14-events-decisions.md#as-built-in-phase-12c)).
