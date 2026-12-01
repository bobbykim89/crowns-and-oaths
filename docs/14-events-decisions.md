# Events and Decisions

Events fire randomly during play, for AI factions as well as the player. **Decisions** are one-time actions
the player chooses when their conditions are met. The decisions system (Proposed) grew out of design
discussion: the notes only have the "Seirone reclaims homeland" and "Kush reunited" global events.

## Event types

```mermaid
graph TD
    Events[Events] --> Global[Global: everyone sees them]
    Events --> National[National: one faction only]
    Events --> Diplomatic[Diplomatic: shown to others, counts as global]
    Events --> Provincial[Provincial: one random province]
    Events --> Random[Random: any faction]
    Events --> Easter[Easter egg: once per game]
```

> **Proposed:** Every event has an ID, a trigger (conditions plus a chance per month or per year), a text,
> 1-3 options, and effects for each option. The AI picks options using its faction goals (see [AI](16-ai.md)).
> All of this is stored as data so new events can be added without code changes.

## Global events

Visible to every faction when they fire.

- Coronation of a new king, queen or emperor.
- A faction is destroyed.
- Seirone reclaims its homeland (see [Decisions](#decisions)).
- The Kush kingdoms are reunited (the Kush Empire is formed).
- *(Proposed)* Year 500 is reached.

## Diplomatic events

Shown to other factions when diplomatic actions happen. They count as global events.

- For example: country A declared war on country B; A and B signed a peace treaty; an alliance formed or
  broke; an embargo was declared.

## National events

Visible only to one faction, and often specific to that faction.

### Aidmir

| Event | Trigger | Options and effects |
|---|---|---|
| **Pardon slaves** | Random, repeats, on a random province | Pardon some slaves: small gain in legitimacy, stability and taxable population in that province, at the cost of slave population. |
| **Slave traders** | Random | Mysterious knights offer to sell slaves. **Pay gold**: extra slave population in one province. **Refuse**: nothing happens. |
| **Slave rebellion** | A region's legitimacy reaches 0 *(the notes say province; per-region chosen, see [Faction Mechanics](15-faction-mechanics.md#legitimacy))* | If an army isn't sent **right away** to suppress it, the province breaks away and forms its own nation. The rebel army stays in the region on guard. |
| **Freemen selling themselves as slaves** | Only at low stability | Repeated reports of free farmers selling themselves or their families into slavery after heavy debt and tax took their farms, choosing a slave's life because it is tax-free. **Listen to advisors**: lower the tax rate by one level. **Ignore**: nothing changes. |

### Seirone

| Event | Trigger | Options and effects |
|---|---|---|
| **Runaway slaves** | Random | Runaway slaves at the border ask to become freemen of Seirone. **Accept**: manpower bonus in a random province, small stability penalty, more taxable population, but the province needs more food. **Send back**: nothing. |

**Northern Federation events.** Random events that affect relationships and Federation Dominance.

| Event | Trigger | Help | Refuse |
|---|---|---|---|
| **Financial problem** | Random | The Duchy of Ipiron needs money for its walls, fortress or palace. Pay gold: relationship and dominance bonus, and +5 to existing trade routes with Ipiron. | Relationship penalty with Ipiron, weaker dominance. |
| **Pirate problems** | Random | Pirates raid Sarga's shores, and the King of Sarga asks for help. Send your navy to patrol Sarga's shores. Holding **75%+ naval dominance** on at least the Sarga shores completes the quest: better relationship with Sarga, stronger dominance. | Relationship penalty, weaker dominance. *(Proposed)* |
| **Stop slave trade** | Random | It's a well-known secret that the Knights of the White Mountain raid neighbors' villages at night for slaves. **Sign a resolution banning slavery**: + relationship with Sarga and Ipiron, stronger dominance, - relationship with the Knights. | **Refuse**: - relationship with Ipiron and Sarga, weaker dominance, + relationship with the Knights. |
| **Harsh winter** | Winter only | An extra-cold winter hits the Dagorian nomads, who ask for food and supplies. Spend food and consumer goods: + relationship with the Dagorians, stronger dominance. They **repay in gold** when winter ends. | Relationship penalty with Dagoria, weaker dominance. |
| **Knights and serf rebellion** | Random | The Order of the White Mountain faces a serf rebellion. They'll win eventually, but they are badly outnumbered. Send troops into their territory to fight the serfs: the Knights **pay gold**, + relationship, stronger dominance. | Relationship penalty, weaker dominance. |
| **Overseas slave trade** | Only after the slave-trade ban passes | The Knights can't raid neighbors any more, so they plan to raid their own client, Aidmir, and sell the slaves there. Mission: hold **75%+ naval dominance** on one shore of an Aidmir province. Success: a share of the profit, + relationship, stronger dominance. | Failing or refusing: relationship penalty, weaker dominance. |

**Northern Federation Council meeting.** Happens **once a year** at a random time. Seirone chooses the
subject:

| Subject | Requires | Effect |
|---|---|---|
| **On friendship among members** | Always available, no cost | Improves relationships among all council members |
| **Non-aggression among members** | Moderate dominance *(Proposed: 40+)* | Non-aggression pact among all members |
| **Promote trade among members** | Moderately high dominance *(Proposed: 60+)* | Customs union among all members |
| **Reclaim Aravell** | Total dominance *(Proposed: 90+)* | Alliance among all members. Seirone gets a **war claim on Aidmir**, and every member joins the offensive war. |

### Leon

| Event | Trigger | Options and effects |
|---|---|---|
| **Request from colonies** | Random, on a colony province below maximum infrastructure. No new request until the current one is resolved. | **Ignore**: weakens the bond. **Accept**: 1 year to upgrade the province's infrastructure. Finishing in time strengthens the bond more than normal development does. Failing weakens it. |
| **Expedition** | Random *(Proposed: also available as a decision)* | Pay gold, military equipment and food to send an expedition deep into the New World to find the **golden city** of native myth. **Best**: a friendly native tribe joins them, and they return with plenty of gold, food and people. Bond strengthens. **Normal**: they trade with natives and return with some gold and food. Small bond gain. **Worst**: they never return, lost in the jungle or killed by hostile natives. Bond weakens and stability drops. *(Proposed odds: 25% / 50% / 25%)* |

### Mercia

| Event | Trigger | Options and effects |
|---|---|---|
| **Raiders** | Random | Option to sabotage a neighbor (Aidmir, Leon, Muberk) with pirates disguised as merchant ships, who raid a random shore province. Success: gold, and the Merchant Council is pleased. Success chance drops if the target province has a fortress, an army stationed there, or a navy nearby, and is **0%** if it has all three. Failure: the pirates confess who sent them, damaging the relationship. If the relationship is already bad enough, the target may gain a **war claim**. |
| **Estrangement** | Random | Option to disguise pirates as one random neighbor and attack the cargo ships of another random neighbor. Success: damages those two neighbors' relationship, and if it is bad enough they go to war. Very likely to fail if a convoy protected the cargo. Failure damages Mercia's relationship with both, and they may gain war claims on Mercia. |
| **Order from the Merchant Council** | Random, while the Council is strong | The Council gives orders such as declaring war on a country, leaving a war mid-way (even one with an ally), or embargoing a country. **You can't refuse** unless the Council has been weakened enough. Success is rewarded with gold. |

### Muberk

Mostly about the **balance of power** and **trade**:

- Choose the **Emperor's** or the **Patriarch's** side: empowers the chosen side and weakens the other.
- Events that strengthen one side, or impose a gold, food or stability penalty.
- Events that strengthen trade with one random faction and weaken trade with another (for example: trade
  relationship with Leon +20, with Seirone -20).
- Spend gold or food for extra trade relationship, or suffer a weaker trade relationship.

### Kush kingdoms

Mostly about **trade** and the **caste system**:

- **Loosening the caste system**, for reasons such as talent recruitment, taxation, or having too many slaves.
  Refusing a proposal has a matching penalty.
- Trade events like Muberk's, with a Kush flavor.
- Events that grant **war claims on other Kush kingdoms** for reunification wars.

## Provincial events

Mostly random events in a random province.

| Event | Frequency | Options and effects |
|---|---|---|
| **Famine** | At most once a year per province, may not happen | A crop failure. **Help**: spend food, no penalty. **Don't help**: stability penalty, and people die (population falls). |
| **Harvest festival** | At most once a year per province, may not happen | The people want to celebrate a good harvest. **Agree**: spend gold for a stability bonus and a temporary food production bonus. **Refuse**: no penalty. |

## Random events

Common events that can happen to any faction.

| Event | Trigger | Effect |
|---|---|---|
| **Pirate invasion** | Any shore province | Pirates attack and pillage: lose gold, population and food. A **fortress**, a **stationed army**, or **naval dominance** around the shore gives a high chance to stop them ("We repulsed the pirates!"). |

> **Proposed additions** (the notes say this list needs expanding):
>
> | Event | Effect |
> |---|---|
> | **Plague** | Province population -5%, and it may spread to neighbors. Patrol office and infrastructure lower the spread. |
> | **Bountiful harvest** | Province food +50% for a year. |
> | **Earthquake / flood** | A building in the province is damaged. Pay gold to repair it or lose it. |
> | **Generous patron** | A prominent local donates gold (listed as an income source in the notes). |
> | **Mineral discovery** | A province gains minerals (mines can now be built). |
> | **Talented commander** | A free commander candidate with good stats. |
> | **Peasant unrest** | At low stability: lower taxes for a year, or take a stability hit. |
> | **Smugglers** | Lose some trade income unless you pay to suppress them. |

## Easter egg: The Emperor's missing bird

- Fires **only once** per game, at random.
- The Emperor of Muberk sends an official letter throughout the world: his pet bird since childhood,
  **Manguito the lovebird**, has gone missing. He hanged the keepers responsible and promises a great reward to
  whoever brings the bird home.
- The player can **ignore** it (nothing happens) or **search**. The **AI always ignores it**, finding the
  whole thing silly.
- There is a **1/6** chance Manguito is in your own kingdom. If so, the search succeeds right away.
- If not, you can send **search parties** to other countries. Each costs **30 gold** and spends **3 months**
  searching. Pick the right country and the party returns with Manguito.

| Choice | Reward |
|---|---|
| **Return Manguito** | The Emperor pays **500 gold** and relationship with Muberk improves by **+40** |
| **Hold Manguito for ransom** | The Emperor has no choice and pays **1,000 gold**, but relationship with Muberk drops by **-40** and he **embargoes** you |

> **Proposed:** If the player is Muberk, the event instead becomes a search inside the empire: 1/6 chance per
> province region searched, 30 gold and 3 months each, with +10 stability when found.

## Decisions

A **decision** is a one-time action that unlocks when its conditions are met. Decisions appear in a
Decisions panel (see [UI](17-ui-controls.md)).

| Decision | Who | Conditions | Effect |
|---|---|---|---|
| **Form the Kush Empire** | Any Kush kingdom | Controls every Kush region | Becomes the **Kush Empire**. The ruler becomes **Emperor of the Kush Lands** (*(Proposed)* Empress for a woman). Global event. *(Proposed: new name and flag, permanent +10% manpower, +10% trade income, +10% research, new event chain, Muberk relationship -10.)* |
| **Reclaim Aravell** | Seirone | *(Proposed)* Owns every province of the Aravell region | Global "Seirone reclaims homeland" event. Ends Seirone's food dependency. Leads to the federation choice below. *(Proposed: cores on the whole region at once, +20 stability, food shortage penalties removed.)* |
| **Leave or stay in the federation** | Seirone, after reclaiming | Aravell reclaimed | **Leave**: dominance meter removed, federation cavalry lost, the federation continues without Seirone (Sarga or Ipiron leads). **Stay**: keep friendship, dominance continues and decays more slowly. *(Proposed details)* |
| **Expedition** *(Proposed)* | Leon | No expedition currently out | Same as the Expedition event, started by the player. 5-year cooldown. |
| **Royal Prerogative** *(Proposed)* | Mercia | 3-year cooldown | Spend 100 gold and -10 stability to cut Merchant Council power by 15 (see [Faction Mechanics](15-faction-mechanics.md#mercia)). |
| **Hold a royal festival** *(Proposed)* | Anyone | Treasury not negative | Costs gold. +10 stability for a year. 5-year cooldown. |

> **Proposed:** After reclaiming, Seirone may choose to restyle itself the **Kingdom of Aravell**, uniting the
> exiles' new home with their old one.
