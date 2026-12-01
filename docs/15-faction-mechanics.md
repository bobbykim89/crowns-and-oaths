# Faction Mechanics

Each faction's **flaw becomes its signature mechanic**:

| Faction | The flaw, as written in the notes |
|---|---|
| Seirone (North) | A cohesion meter (Federation Dominance). Members can refuse a war or leave if their interests are ignored. Its armies are small and expensive, so every loss hurts. |
| Aidmir (West) | Legitimacy slowly drains away. Conquered regions rebel, and slave labor pays for cheap armies but makes revolts more likely. |
| Muberk (East) | Emperor versus Patriarch. Leaning toward either side gives bonuses, but leaning too far triggers internal strife. Its trade income can be choked off. |
| Leon (South) | Its colonies supply the real income, but people keep emigrating there. Eventually the colonies could break away, like Brazil from Portugal. |
| Mercia (Isles) | The Merchant Council decides wars based on profit. Mercia can break treaties cheaply, but everyone's trust in it drops. |
| Kush (Far East) | Split into small, constantly warring kingdoms. Whoever unites them unlocks huge potential, the way Mughal-era India drew outside powers in. |

## Seirone

### Coal

- Gives a **production bonus** and a **mobility bonus** for military units.
- The bigger the military, the more coal it consumes. **Battle Engines** use extra.
- Seirone depends heavily on trade, so a coal shortage damages the economy.
- Increase output by building more **mines** or researching **Mining Methods**.

> **Proposed (tuning values):** Each regiment uses 0.05 coal per day and each Battle Engine regiment 0.5.
> With demand fully met: +10% production and +10% mobility. A shortage scales both bonuses down to 0. Below
> 50% met, production gets -10%. A **coal supply depot** is a Seirone-only building that lets Battle Engines
> operate without penalty in a region that has no coal mine.

### Federation Dominance

- Scale **0-100**. Seirone's hold over the Northern Federation council.
- **Gain** it by winning members' approval through events, or by **bribing** council members.
- It **decays** if you do nothing.
- **Too low:** members may break away through events, and penalties apply: weaker or lost **food trade
  routes** with members, and loss of access to the federation cavalry (Dagorian Nomads, Knights of the White
  Mountain).
- Members can **refuse a war** or **leave** if their interests are ignored.
- The yearly council meeting's options depend on dominance (see
  [Events](14-events-decisions.md#seirone)).

> **Proposed (tuning values):**
> - Starts at 50. Decays 1 per month.
> - Bribe: 50 gold for +5, at most once a year per member.
> - Below 30: federation cavalry is unavailable, and each month there is a 2% chance a member leaves.
> - When Seirone calls the federation to war, each member with relationship below 50 or dominance below 40
>   may refuse.
> - Attacking a fellow member: -30 dominance, and the other members may refuse federation requests for 5
>   years.

### Reclaiming Aravell

```mermaid
flowchart TD
    A[Raise Federation Dominance] --> B{Dominance at total level?}
    B -- yes --> C[Council: Reclaim Aravell]
    C --> D[Federation alliance and war claim on Aidmir]
    B -- no --> E[Justify a claim and fight alone]
    D --> F[Conquer the whole Aravell region]
    E --> F
    F --> G[Decision: Reclaim Aravell]
    G --> H[Global event, food problem solved]
    H --> I{Leave the federation?}
    I -- leave --> J[Dominance removed, federation cavalry lost, federation continues under Sarga or Ipiron]
    I -- stay --> K[Friendship kept, dominance decays more slowly]
```

## Aidmir

### Slaves

- The number of available slaves sets how many **Slave Infantry** can be trained.
- If too few slaves remain, there is a **production penalty**.
- Having more Slave Infantry costs **stability**.
- **Conquering** more land grows the slave pool.

### Legitimacy

- The population of conquered regions is enslaved, and Aidmir's freemen rule over them. **Legitimacy** is
  Aidmir's grip on each region, and it **weakens over time** if nothing is done.
- **Pardon slaves** events raise legitimacy in that region but shrink the slave pool.
- **Military suppression:** send **non-slave** troops to the region to keep order. It costs casualties among
  the troops and the slaves.
- **Conscripting slaves** into the army costs legitimacy.
- When a region's legitimacy is **too low**, it **revolts** against the crown (see
  [Events: Slave rebellion](14-events-decisions.md#aidmir)).
- **Eccitia:** Eccitian Legionaries can only be recruited while legitimacy in Eccitia is good. If Aidmir
  loses its hold there, the Free Tribes revolt to reclaim their land.

```mermaid
flowchart LR
    Conquer[Conquer land] --> Slaves[Bigger slave pool]
    Slaves --> Cheap[Cheap Slave Infantry and production]
    Cheap --> Conquer
    Cheap --> LegDown[Legitimacy falls]
    Time[Time] --> LegDown
    LegDown --> Revolt[Regional slave revolts]
    Pardon[Pardon slaves] --> LegUp[Legitimacy rises]
    Suppress[Military suppression] --> LegUp
    Pardon --> SlavesDown[Fewer slaves]
    Suppress --> SlavesDown
```

> **Proposed (tuning values):**
> - Legitimacy is per region, 0-100. Starting regions are at 60, Eccitia at 55 (Legionaries are
>   available at the start but are lost within months if Eccitia is neglected).
> - It decays 0.5 per month. Each Slave Infantry regiment recruited from a region costs that region -2.
> - Suppression: an army of non-slave regiments in the region gives +2 per month and causes 1% monthly
>   casualties to the army and to the slaves.
> - Below 20: monthly revolt risk. At 0: the Slave rebellion event fires.
> - Eccitian Legionaries need Eccitia legitimacy of 50 or more.
> - Slave pool = 10% of conquered population. Each Slave Infantry regiment uses 1,000 slaves. Production
>   penalty: -10% for each 10% the pool is below the slaves working in production.

## Leon

### Bond with Colonies

- Scale **0-100**. How strongly the colonies are tied to the crown.
- **Higher bond** gives more from the colonies: production bonus, luxury goods bonus, more manpower.
- Near **0**, the colonies start to look for independence.
- **Raise it** by investing in the colonies (events), building infrastructure, and developing them.
- Mainland people keep **emigrating** to the colonies.

> **Proposed (tuning values):**
> - Starts at 60. Decays 0.5 per month because the cultures are drifting apart.
> - At 50 or more: colonies give +10% production, +10% luxury goods and +10% manpower, rising to +25% at 100.
> - Below 20: colonial separatist risk each month. At 0: the colonies declare independence together (see
>   [Government: Rebels](06-government.md#rebels)).
> - Each infrastructure level built in a colony: +2. Each new colony settled: +3.
> - **Emigration:** the mainland loses 0.2% of its population per year to the colonies. It is doubled
>   while mainland stability is below 40.
> - A naval dominance below 50% on the colonial sea routes: -1 bond per month (pirates cut the link).

### Colonization

- **Only Leon** can explore and settle the New World's native lands.
- Colonies grow slowly through exploration. Jungle and mountains make moving inland slow, and the frozen south
  can't be settled.
- A colony captured by anyone else becomes an **ordinary conquered province** with no bond.

```mermaid
flowchart LR
    Adj[Native province next to a Leon colony] --> Explore[Explore: gold and food, several months]
    Explore --> Natives{Natives respond}
    Natives -- welcome --> Settle[Settle: gold, food, manpower, time]
    Natives -- trade --> Settle
    Natives -- resist --> Fight[Fight or give up]
    Fight --> Settle
    Settle --> Colony[New colony, bond +3]
```

> **Proposed (tuning values):** Explore costs 30 gold and 10 food and takes 4 months. Settle costs 50 gold,
> 20 food and 1,000 manpower and takes 12 months. Jungle and mountain provinces cost and take 50% more.
> Native response: 40% welcome, 40% trade, 20% resist (a native army must be defeated).

## Mercia

### Merchant Council power

- Scale **1-100**. The Merchant Council grows stronger **over time**, and faster as more trade routes are
  established.
- At **70+**, the Council makes decisions itself and often overrides the Duke: declaring war, leaving a war,
  making treaties. It also gives a **trade income bonus**.
- **Below 30:** a trade income penalty.
- **Orders from the Merchant Council** can't be refused unless the Council has been weakened enough (see
  [Events](14-events-decisions.md#mercia)).
- Mercia can **break treaties cheaply**, but everyone's trust drops (see
  [Diplomacy](08-diplomacy.md#actions)).

```mermaid
flowchart LR
    Low["Below 30: trade income penalty"] --- Mid["30-69: the Duke rules, Council advises"] --- High["70+: Council overrides the Duke, trade income bonus"]
```

> **Proposed (tuning values):**
> - Starts at 55. +0.2 per month, +0.05 per month for each active trade route.
> - At 70+: +20% trade income, and Council orders can't be refused. Below 30: -20% trade income.
> - **Royal Prerogative** (Mercia-only decision): spend 100 gold and -10 stability to reduce Council power by
>   15. 3-year cooldown. This is how the Council gets "weakened enough."
> - Successful Raiders and Estrangement missions: +3 Council power.

## Muberk

### Balance of Power

- The rivalry between the **Emperor** and the **Patriarch** causes quarrels, but also gives bonuses and
  penalties.
- **Perfectly balanced:** moderate military and stability bonus.
- **Emperor stronger:** more military bonus, at the cost of stability.
- **Patriarch stronger:** more stability, at the cost of military bonus.
- **One side far too powerful:** the losing side **revolts**, and a **civil war** starts.
- Muberk's **trade income can be choked**: it depends on the cross-continental trade between the Kush lands
  and the west.

```mermaid
flowchart LR
    CWP["0-14: civil war, Emperor's faction revolts"] --- P["15-39: Patriarch strong. More stability, less military"] --- B["40-60: balanced. Moderate bonus to both"] --- E["61-85: Emperor strong. More military, less stability"] --- CWE["86-100: civil war, Patriarch's faction revolts"]
```

> **Proposed (tuning values):** Scale 0 (Patriarch) to 100 (Emperor), starting at 50.
> - Balanced (40-60): +5% attack and defense, +5 stability.
> - Emperor side: up to +15% attack and defense and -10 stability at 85.
> - Patriarch side: up to +15 stability and -10% attack and defense at 15.
> - Beyond 85 or below 15: a civil war starts. The losing side takes about a third of the provinces and army
>   as a rebel faction. Winning resets the balance to 50.
> - Balance drifts toward whichever side the last event favored, by 0.5 per month for 2 years.

## Kush kingdoms

### Caste rigidity

- Scale **0-100**. The Kush kingdoms have a strict caste system.
- **Rigid:** lower castes can't take upper-caste jobs and can be used as slave workers. More **production
  bonus** and a bigger **slave pool** for Slave Infantry.
- **Loose:** lower castes can pay to free themselves and then pay tax to the monarch. **Stability bonus** and
  **tax income bonus**, but lower production and a smaller slave pool.
- Events push rigidity down for reasons such as talent recruitment, taxation, or having too many slaves (see
  [Events](14-events-decisions.md#kush-kingdoms)).

> **Proposed (tuning values):** Effects scale linearly from 0 to 100:
> - Production +0% to +20%.
> - Slave pool 0% to 15% of population.
> - Tax +20% (fully loose, rigidity 0) down to +0% (fully rigid, rigidity 100).
> - Stability +10 to -10.
>
> Starting rigidity differs by kingdom (40-80).

### Unification

- The Kush lands are split into **4-5 regions**.
- Conquering every province in a region gives **cores on that region**.
- Controlling **every** region unlocks the decision to form the **Kush Empire**. The ruler takes the title
  **Emperor of the Kush Lands** (*(Proposed)* Empress if the ruler is a woman).

```mermaid
flowchart TD
    Start[One of about 12 Kush kingdoms] --> Claims[Reunification war claims from events]
    Claims --> War[Wars against neighbors]
    War --> Region{Own every province of a region?}
    Region -- yes --> Cores[Cores on the whole region]
    Region -- no --> War
    Cores --> All{Own every Kush region?}
    All -- no --> War
    All -- yes --> Decision[Decision: Form the Kush Empire]
    Decision --> Empire[Kush Empire, Emperor of the Kush Lands, global event]
```

> **Proposed:** The Kush Empire keeps caste rigidity, gains permanent bonuses (see
> [Decisions](14-events-decisions.md#decisions)), and draws outside powers' attention. Muberk's relationship
> drops and its AI may switch from friendship to containment.
