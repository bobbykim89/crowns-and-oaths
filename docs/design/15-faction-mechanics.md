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

Built in Phase 12c: the numbers are in [As built in Phase 12c](#as-built-in-phase-12c).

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

Built in Phase 12d: the numbers are in [As built in Phase 12d](#as-built-in-phase-12d).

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

Built in Phase 12a (the Estrangement mission is not: it needs wars between AIs, so it waits for Phase 13):
the numbers are in [As built in Phase 12a](#as-built-in-phase-12a).

> **Proposed:** Successful Estrangement missions also give +3 Council power.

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

Built in Phase 12a: the numbers are in [As built in Phase 12a](#as-built-in-phase-12a).

## Kush kingdoms

### Caste rigidity

- Scale **0-100**. The Kush kingdoms have a strict caste system.
- **Rigid:** lower castes can't take upper-caste jobs and can be used as slave workers. More **production
  bonus**, a **stability bonus** and a bigger **slave pool** for Slave Infantry.
- **Loose:** lower castes can pay to free themselves and then pay tax to the monarch. **Tax income bonus**,
  but a **stability penalty** (the high castes resent losing their place), lower production and a smaller
  slave pool.
- Events push rigidity down for reasons such as talent recruitment, taxation, or having too many slaves (see
  [Events](14-events-decisions.md#kush-kingdoms)).

> **Proposed (tuning values):** Effects scale linearly from 0 to 100:
> - Production +0% to +20%.
> - Slave pool 0% to 15% of population.
> - Tax +20% (fully loose, rigidity 0) down to +0% (fully rigid, rigidity 100).
> - Stability -10 to +10.
>
> Starting rigidity differs by kingdom (40-80).

### Unification

Built in Phase 12c, see [As built in Phase 12c](#as-built-in-phase-12c).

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

## As built in Phase 12a

Built 2026-12-11 (spec: `docs/superpowers/specs/2026-12-11-phase-12-faction-mechanics-design.md`). The
shared machinery, Muberk and Mercia. Tuning values are in `common/factions.json`, the decisions in
`common/decisions.json`, the events in `common/events/muberk.json` and `common/events/mercia.json`. Seirone,
Aidmir, Leon and Kush stay as proposed above until 12b-12d (Aidmir and Kush caste: see
[As built in Phase 12b](#as-built-in-phase-12b); Seirone and Kush unification:
[As built in Phase 12c](#as-built-in-phase-12c); Leon: [As built in Phase 12d](#as-built-in-phase-12d)).

### The shared machinery

- **Only the player's meters run** (the rule research and pirates already follow). Other countries keep their
  starting values, frozen, and their bands give no effects. Every faction event and decision is gated to the
  player's country. *(Until Phase 13d, which runs them for every country: see [As built in Phase
  13d](#as-built-in-phase-13d).)*
- **Factions in data:** `countries.json` gives each country a `faction` (`seirone`, `aidmir`, `leon`,
  `mercia`, `muberk`, `kush`, `federation`); `factions.json` lists each faction's `meters` (empty for all but
  Mercia and Muberk so far). A meter has `min`, `max`, `start`, `drift`, `inputs`, `bands` and `triggers`.
- **Monthly step:** on the 1st, value += drift + inputs + the running lean, held to `min`..`max`. Events and
  decisions move it at once. A lean (`eventLean`) adds an amount a month until its end day; the next lean
  replaces it. The tooltip names each cause.
- **Bands** are keyed by their lower edge: a band runs from its `from` up to the next band's. An effect is
  fixed (`add` or `percent`) or **slides** linearly from its value at the band's bottom to `to` at the next
  band's edge. An effect may apply only `atWar`.
- **Inputs** are a code registry: `perActiveTradeRoute` (an amount per active trade route of the country),
  `raids` (an amount per raid operation of the country that took something that month), `warLean` (a monthly
  push while the country is at war and has taken a named decision). A lean from an event is the
  `meter` effect's `lean`, not an input in data. An unregistered input is a load error.
- **Stats** come from one lookup shared with research, so a tooltip lists research and faction sources on
  separate lines: `army.attack`, `army.defense`, `stability.target` (points) and `trade.income` (percent of
  trade gold, tariffs included). An unregistered stat in a band is a load error.
- **Triggers:** `civilWar` (above or below a value, naming a cause) starts a [great
  revolt](06-government.md#great-revolts); `event` fires a named event with a monthly chance when its
  conditions hold. The causes (`waitMonths`, `defectOneIn`, the dormant country, the meter reset) are in
  `factions.json`'s `causes`.
- **Events and decisions:** see [Events and Decisions](14-events-decisions.md#as-built-in-phase-12a).
- **UI:** the top-bar meter and the Faction panel (key B), see [UI and Controls](17-ui-controls.md).

### Muberk: Balance of Power

- 0 (Patriarch) to 100 (Emperor), starts at 50, no drift.
- Bands: **0-14** none (below 15 the Emperor's faction rises). **15-39 Patriarch strong:** stability +15
  sliding to +5, attack and defense -10% sliding to +5%. **40-59 balanced:** stability +5, attack and defense
  +5%. **60-84 Emperor strong:** stability +5 sliding to -10, attack and defense +5% sliding to +15%. **85+:**
  stability -10, attack and defense +15% (above 85 the Patriarch's faction rises).
- **Lean:** each event that favors a side moves the Balance by 3 to 10 and leans it 0.5 a month toward that
  side for 24 months; the next such event replaces the lean. Eleven events in `events/muberk.json`: the
  court's quarrel, the Patriarch's sermon, the generals' pay, temple tithes, famine relief, the border
  garrisons, a Kush embassy, Leonese ships, caravans and trade tolls (trade relationship moved with
  `routeRelationship`, firing only while Muberk has a route with that partner), and the war sermon after
  Restore the Empire.
- **Restore the Empire** (decision, once only): the Balance 40-59, stability 50+, not at war, 300 gold.
  War claims on Aidmir and Leon, a permanent +10% attack, relations -15 with Aidmir, Leon and Mercia, and the
  `warLean`: **0.5 a month toward the Emperor while at war**, so a long war risks the civil war.
- **Civil war** (a great revolt, 6 months to break away): above 85 the Patriarch's faction rises
  (`muberk_patriarchs`), below 15 the Emperor's (`muberk_loyalists`). It takes about a third of the provinces,
  those furthest from the capital by path, never the capital; a third of each army's regiments (rounded
  down, never mercenaries) defects. Beating every army resets the Balance to 50; the breakaway resets it to 50
  too. The two **dormant countries** have no provinces until then.

### Mercia: Merchant Council power

- 1-100, starts at 55. Drift +0.2 a month, +0.05 per active trade route, +1 per raid that took something
  that month, +3 for a successful Raiders.
- Bands: **1-29** trade income -20%. **30-69** none. **70+** trade income +20%, and another -10% while at war;
  Council orders can't be refused.
- **Peacetime raids:** Mercia's raid operation works at peace against any country it has no treaty with other
  than an embassy; each month a fleet raids at peace, relations with each victim fall by 2 (see
  [Navy](12-navy.md#as-built-in-phase-12a)).
- **Raiders** (event): 70% to succeed against a shore province of Aidmir, Leon or Muberk, a third less for each
  of a fortress, an army of the target's and a fleet of the target's in a zone the province touches (0% with
  all three). Success: 3 months of the province's tax and Council +3. Failure: relation -20 with the target,
  and a claim on Mercia if that leaves it below 30.
- **Orders from the Council** (events while the Council is 50+): declare war on Leon, Muberk or Aidmir (at
  peace only), end the war (at war only), embargo Leon or Muberk. Obeying pays 2 months of tax at once;
  refusing costs 10 stability and 5 Council power, and at 70+ the refuse option is greyed ("The Council can't
  be refused"). While at war with the Council at 70+, the Council orders the war ended on a 1-in-6 chance each
  month (`event` trigger on the meter). Also letters of marque: grant (Council +5, a month of tax) or refuse
  (Council -5, stability -3).
- **Royal Prerogative** (decision, 36-month cooldown): 100 gold and -10 stability for Council -15.
- **The Crown's Ambition** (decision, once only): Council below 50 and 200 gold. War claims on Leon and
  Eccitia, and the Council gains another 0.2 a month for 60 months (a lean).
- **Cheap treaty breaking:** the partner's relation falls by 15, not 30 (see
  [Diplomacy](08-diplomacy.md#as-built-in-phase-12a)).

## As built in Phase 12b

Built 2026-12-12 (spec: `docs/superpowers/specs/2026-12-11-phase-12-faction-mechanics-design.md`). Slaves,
Aidmir's legitimacy and the Kush kingdoms' caste rigidity. Tuning values are in `common/factions.json`
(`slaves`, the `aidmir` and `kush` meters, the rebellion causes), the starting shares and rigidity in
`scenarios/149/scenario.json`, the units in `common/units.json`, the events in `common/events/aidmir.json` and
`common/events/kush.json`. It replaces the proposed values above where they differ.

### Slaves

- A province of a country whose faction keeps slaves (`aidmir`, `kush`) has `slaves` beside its population
  (a part of it). Starting shares by region: Aidmir's homeland 15%, Aravell 45%, the Midland 35%, Aidmirian
  Eccitia 30%, the Great Desert 25%; the Kush regions 8-14%, capped by each kingdom's rigidity (below).
- Slaves eat; give no manpower and want no luxuries; their masters pay **80%** of a free person's tax (the
  developer's choice, so Aidmir's tax stays within ±10%); **slave labor** adds +1% production per 2% slaves.
  Growth and movement keep the share.
- **Slave Infantry:** 5 gold and 1,000 slaves from the province instead of manpower; "Not enough slaves here"
  without them. At home it refills from the slaves of the province it stands in (one per whole soldier), not
  manpower. Disbanding or losing it returns nothing.
- **Conquest:** Aidmir enslaves 30% of a conquered province's free people (50% since Phase 16c, with its Slave
  Economy's gold: see below), a Kush kingdom rigidity × 0.2%. A province passing to any other country frees its
  slaves.
- **Stability:** Aidmir's national target -1 per whole 5% of slaves above 30% ("Slaves -4"). Kush pays none.

### Aidmir: Legitimacy

- **Regional:** a value per region where Aidmir owns land, except its homeland `aidmir`. Starts 60, Aidmirian
  Eccitia 55; a region taken later starts at 30 on the next 1st, and one lost (its last province) is dropped at
  once, so retaking it starts it at 30 again. The top bar shows the lowest region ("Legitimacy: Aidmirian
  Eccitia 55 (-0.5)"); the Faction panel lists each region; the province panel shows "Legitimacy 58".
- Drift -0.5 a month; another -0.5 in a region over 40% slaves; Slave Infantry -2 in its region.
- **Suppression:** each month an idle army ashore in the region with no Slave Infantry gives +2, and costs 1%
  of each of its regiments and 1% of the region's slaves.
- Bands: **0-19 Rebellious** (each province's revolt risk +10% at 0 to +0% at 20, even when stable), **20-49
  Restless**, **50-100 Loyal**.
- **Slave rebellion** (at 0): a great revolt of the region's provinces. It breaks away after 1 month, or 6
  while an army of Aidmir's stands in the region; Aravell to the dormant **Free Aravell**, the Midland to the
  dormant **Free Midland**, Aidmirian Eccitia to **Eccitia**, the Great Desert to unowned land. Beaten or
  broken away, the region's legitimacy resets to 30.
- **Eccitian Legionaries** can be hired only while Aidmirian Eccitia is at 50 or more ("Eccitia's loyalty is
  too low").
- **The Legitimacy map mode (F7)** colors the player's provinces by their region's legitimacy on the
  stability scale; the homeland and other countries are grey.
- **Events** (12, player only): Freemen (moved from `kingdom.json`), Pardon slaves (frees 10%, legitimacy +5,
  stability +2), Slave traders, Eccitian unrest, Cruel overseers, Rumors of rebellion, Neighbors probe the
  border, Muberk's patrols, Seirone's agents (Aravell -5 unless you pay), The senate wants land (a claim on
  Seirone or Muberk), The masters want more, The freedmen petition. Mercian raiders stay the general pirate
  invasion.

### Kush: Caste rigidity

- A country meter, 0-100, no drift; starts per kingdom from 40 (Devakshi) to 80 (Madhyavar).
- One band across the whole range: production +0% to +20%, tax +20% to +0%, stability target -10 to +10
  (loose castes pay in stability for their tax).
- **Slave cap:** no province holds more slaves than rigidity × 0.2% of its people, applied at the start and
  whenever rigidity moves; the rest go free.
- **Events** (8, player only): talent, the merchant castes, too many slaves (each lowers rigidity by 10, with a
  cost to refuse), temple purity (raises it), spice caravans, Muberk's merchants, a border dispute and an old
  royal claim on another Kush kingdom.

## As built in Phase 12c

Built 2026-12-13 (spec: `docs/superpowers/specs/2026-12-11-phase-12-faction-mechanics-design.md`, plan:
`docs/superpowers/plans/2026-12-13-phase-12c-federation.md`). Seirone's coal and federation, Reclaim Aravell
and Kush unification. Tuning values are in `common/factions.json` (`coal`, the `seirone` meter, `coalition`),
the events in `common/events/federation.json`, the tasks in `common/tasks.json`, the decisions in
`common/decisions.json`. It replaces the proposed values above where they differ.

### Seirone: Coal

- **Coal** is a resource: mined by a mine in a coal province (11 provinces, most in the north; Seirone
  starts with a mine in Kaskimaa; Dagoria (Kozlak, Velgara) and Sarga (Hallmar) start with one each, so
  coal can be bought), traded on routes like minerals (value 0.2), raided by pirates.
- Only Seirone, played, burns it: 0.05 a day per regiment, 0.5 per Battle Engines regiment, from its store
  after the workshops. The **met share** is last month's burned ÷ wanted (1 before a month closes, or with
  no regiments).
- Met in full: **+10% production** and **+10% army mobility**, both scaled by the share. Below **50%** met:
  **-10% production** instead, and Battle Engines attack at **half** strength. The top bar shows coal only
  for Seirone; its tooltip gives the met share and
  the mobility bonus ("Army mobility +10%").
- The coal supply depot is not built.

### Seirone: the federation

- **Membership is state** (`DiplomacyState.federation`): Seirone, Dagoria, the White Mountain, Ipiron and
  Sarga at the start. Members have an implied defensive pact and customs union, access and docking, +20 on
  proposals, and can't fight each other. A member who leaves loses all of it with every member; embassies stay.
- **Federation Dominance**, a country meter 0-100, start 50, drift -1 a month. Bands **0-29 Fractured**,
  **30-59 Contested**, **60-89 Leading**, **90-100 Total**, each with a note of what it allows.
- **Bribes:** four decisions (`bribe_dagoria`, `bribe_white_mountain`, `bribe_ipiron`, `bribe_sarga`): 50
  gold, +5 dominance, +10 relation, a 12-month cooldown, while that member and Seirone are members.
- **The federation cavalry** (Dagorian Nomads, Knights of the White Mountain) is gated at dominance 30 ("The
  federation won't send its riders"); after Seirone leaves it stays refused.
- **Leaving:** below 30, a 2% chance each month that the member with the lowest relation with Seirone leaves
  (a notice).
- **Refusing:** an allied member called to Seirone's war refuses below relation 50 or dominance 40; the
  alliance breaks as any refusal's, and dominance -5 for each.
- Attacking a fellow member stays impossible; the proposed -30 is not built.

### Seirone: the federation's events, tasks and the Council

- **Events** (weight 4, cooldown 36, player only, Seirone a member; each help +5 dominance and +15 relation
  with the member, each refusal -5 and -15): Financial problem (Ipiron, 2 months of tax, routes with Ipiron
  +5), Pirate problems (Sarga, a task), Stop slave trade (ban: +15 Sarga and Ipiron, -15 the White Mountain;
  refuse the reverse), Harsh winter (Dagoria, December to February: 30 days of food and 20 goods, repaid 2
  months of tax 3 months later), Knights and serf rebellion (a task), Overseas slave trade (after the ban, a
  task).
- **Tasks** (`common/tasks.json`): a condition and a deadline, checked every day for the player; met, its
  success effects and a notice; at the deadline unmet, its failure effects and a notice. Conditions:
  `dominance` (75% naval dominance in a sea zone touching the named country's land), `armyIn` (an army in
  the named country's land), `wait`. The four: `sarga_pirates` (12 months), `dagoria_repays` (3), `serf_rebellion`
  (6), `overseas_raid` (12). The Faction panel lists open tasks with months left.
- **The Council meeting**, a yearly event on a day rolled each 1 January: friendship (+10 relation between
  every two members), non-aggression (40+), customs union (60+) and **Reclaim Aravell** (90+: alliances
  among all members, a claim on Aidmir, and the **pledge**: every allied member joins Seirone's next war on
  Aidmir whatever it would answer; spent when that war is declared). Treaties the Council signs cost nothing
  and outlast a member leaving.

### Seirone: Reclaim Aravell

- **The exiles** (an event while Aidmir holds land in Aravell): 100 gold for a claim on Aidmir, -15 local
  stability on Aidmir's Aravell provinces for 60 months, and Seirone's Aravell conquests core in 5 years.
- **Reclaim Aravell** (a great decision, every province of Aravell): cores on the region at once, +20
  stability, a notice.
- Then **Leave the federation** (Seirone leaves; Federation Dominance is removed; the cavalry is lost; the
  four stay a federation) or **Stay** (dominance drifts at half). Each is taken once and closes the other.
- The flowchart's "food problem solved" has no mechanic yet.

### Kush: unification

- **The coalition** (`coalition`: faction kush, growth 1.5, relation -20): once a game, when the Kush player
  holds more than 1.5× its starting provinces (checked on the 1st) or claims the throne, every other Kush
  kingdom with land loses 20 relation with it, and those that border each other sign defensive pacts; a
  notice ("The Kush kingdoms unite against you").
  **Changed in Phase 13a (2026-12-15):** the coalition watches every country, AI and player, once against each:
  a Kush kingdom that holds more than 1.5× its starting provinces, or an outsider (Aidmir, say) that holds
  `outsiderProvinces` (3) or more provinces in the Kush regions it didn't start with. Its target becomes a rival
  of every Kush AI. The world log records it; the target player gets the notice, and a player who is a member
  gets a world notice.
- **Claim the Kush Throne** (great decision): a whole Kush region, stability 40+, 200 gold; a claim on every
  Kush kingdom, +10% manpower, the coalition at once.
- **Form the Kush Empire** (great decision): every province of the five Kush regions; the style **Kush
  Empire** (a placeholder name) with its ruler Emperor or Empress of the Kush Lands, kept if land is lost;
  +10% manpower, +10% trade income, +10% research; Muberk -10; a notice. Caste rigidity stays.
- Every name the UI shows goes through the style (`countryName`), every title through `rulerTitles`.

## As built in Phase 12d

Built 2026-12-14 (spec: `docs/superpowers/specs/2026-12-11-phase-12-faction-mechanics-design.md`, plan:
`docs/superpowers/plans/2026-12-14-phase-12d-colonies.md`). Leon's Bond with Colonies, emigration,
colonization, its events and the colonies' war of independence. Tuning values are in `common/factions.json`
(the `leon` meter, `emigration`, `colonization`, the cause `leon_colonies_rising`), the colonial lanes in
`scenarios/149/scenario.json` (`colonialLanes`), the events in `common/events/leon.json`, the tasks in
`common/tasks.json` and the decision in `common/decisions.json`. It replaces the proposed values above where
they differ.

### Leon: Bond with Colonies

- **A covering meter:** the bond is a country meter (0-100, start 60, drift -0.5 a month) whose bands reach
  only Leon's **colonies**: its provinces in the regions it covers (`leon_colonies`, 14 provinces, and
  `eastern_isles`, 2) and every province it settles. A colony taken by anyone else is ordinary land; if Leon
  takes it back in a region it covers, it is a colony again.
- **Bands:** **0-19 Separatist** (in each colony, revolt risk +10% at 0 falling to 0 at 20), **20-49
  Distant** (nothing), **50-100 Loyal** (in each colony, production and luxuries +10% at 50 rising to +25%
  at 100). The province panel's output tooltips name the band.
- **Manpower:** a colony gives bond ÷ 100 of its manpower (60%, at the start), not the proposed +10%-25%.
  The manpower tooltip says so ("Bond with Colonies 60: colonies give 60% of their manpower").
- **Inputs:** +2 for each project (a building or an infrastructure level) finished in a colony, +3 for each
  colony settled, and -1 a month while Leon's average naval dominance over the **colonial lanes** (the
  Sapphire Sea and the Colonial Strait) is below 50%. The Faction panel names each.
- **Breakaway:** at 0, every colony rises together, a great revolt (`leon_colonies_rising`): its rebels as
  any great revolt's, and after 6 months unbeaten the colonies break away to the dormant **Free Colonies**
  (`leon_free_colonies`). The bond resets to 30. No colonial separatism is rolled below 20 beyond the band's
  revolt risk.
- **Emigration:** each 1 January, each mainland province (Leon's, not a colony, not outside the economy)
  loses 0.2% of its people (0.4% while Leon's stability is below 40), shared over the colonies by
  population. A notice says how many left. Only the player's Leon emigrates (every Leon from Phase 13d).

### Leon: Colonization

- **Native land:** unowned provinces of the regions `jungle` (10) and `unknown_land` (12) next to one of
  Leon's colonies. Leon starts able to explore 7 of them (Ombrasi among them); the frozen south is no such
  region. Only Leon, played, colonizes (the computer's Leon too from Phase 13d).
- **Explore:** 30 gold and 10 food, 4 months. **Settle** (once explored): 50 gold, 20 food and 1,000
  manpower, 12 months. Jungle and mountains cost and take 50% more, rounded up. Each stage is paid at its order
  (the Colonies line in the gold and food tooltips, Settlers in manpower's).
- **The natives answer** an exploration by the dice: **welcome** 40% (settling takes half the time),
  **trade** 40% (25 gold at once), **resist** 20% (natives rise as rebels, one regiment for each 20,000
  people, at least one; they don't march or disband, and settling waits until they are beaten). A notice
  tells the answer.
- **Settled,** the province becomes a core colony of Leon at once, its people joined by the 1,000 settlers,
  with its infrastructure as it was. Bond +3.
- **A site is lost** (no refund, a notice) if its land gains an owner or no colony of Leon's borders it any
  more. Several sites can run at once, one per province.
- **The province panel** of native land next to a colony shows a **Colonization** section: Explore or Settle
  with the cost, greyed with the reason, and the months left or the natives' answer. A colony shows
  "Colony · Bond with Colonies 60".

### Leon: events, the Expedition and the colonies' request

- **Events** (weight 4, cooldown 36, the player only): the colonies' request (a colony below the highest
  infrastructure: accept starts a 12-month task to raise its infrastructure a level, +5 bond met or -5
  failed; ignore -3), the Expedition (below), grievances (bond below 50: a month of tax for +5, or -5),
  a new governor (a colonist: +8 bond, -3 stability; a noble from home: -4, +3), Mercian raiders (a shore
  colony: half a month of tax for +2, or -10 local stability for 6 months and -3), Muberk's demand (a month of
  tax for +10 relation with Muberk, or -15 and +2 bond), Aidmir's envoys (+15 relation with Aidmir and -2 bond,
  or -10) and the colonial fair (bond 50+: 20 gold for +4).
- **The Expedition** (an event, and the decision `leon_expedition` with a 60-month cooldown): 50 gold, 10
  equipment and 30 days of food; one at a time. A year later it returns: **best** 25% (200 gold, 60 days of
  food, bond +8), **normal** 50% (80 gold, bond +2), **worst** 25% (bond -5, stability -5). The task's notice
  tells which.
- **Invest in the colonies** (the decision `leon_invest_in_colonies`, a 12-month cooldown, while Leon holds
  a colony): two months of tax for bond +5. With the drift's -6 a year and about +2 a year from events, a
  Leon that pays each year about holds its bond, so a fully built Leon still has a lever beyond the events.
  Added after Phase 12d's play-through question, approved 2026-12-14.

## As built in Phase 13d

Built 2026-12-16. The faction rules run for every country, not only the player's; how the computer plays them
is in [AI](16-ai.md#as-built-in-phase-13d).

- **Meters** move, trigger and give their bands for every country that holds land: drift, inputs, leans,
  event effects, Slave Infantry's cost, Seirone's coal, Leon's colony manpower and the federation's refusals.
- **Faction events and decisions** are open to their faction whoever plays it: every `isPlayer` condition is
  gone but `pirate_invasion`'s. Yearly events are scheduled for every country with land. With the AI off, a
  country other than the player's takes each event's default at once.
- **Tasks, rebels and great revolts** run for every country: rebels rise in any country's land in revolt, and
  a great revolt rises, is beaten or breaks away for any country.
- **Leon**, played by anyone, emigrates each 1 January and colonizes; the computer's settles and explores (see
  [AI](16-ai.md#as-built-in-phase-13d)).
- **The federation**: a member that leaves Seirone's federation leaves it whoever leads it.
- **Who hears of it.** The player gets the old notices for their own country only. Another country's great
  revolt, colony settled, member leaving the federation and committing decision (a `once` decision) go to the
  [world log](17-ui-controls.md#hotkeys), and become news when they touch the player.
- **Estrangement** is Mercia's: see [Events and Decisions](14-events-decisions.md#as-built-in-phase-13d).

## As built in Phase 16c

Built 2026-12-19, from [Update 1](20-update-1.md#heritage). Each heritage is data in `common/heritage.json`: its
countries and its effects, each a stat and a `percent` (or an `add`), checked at load (an unknown stat, country
or region, a region on a stat that can't take one, or a country in two heritages is a load error). Names and
descriptions are in `localization/en/heritage.yaml`.

| Heritage | Who | Effects as built |
|---|---|---|
| Island Nation | Mercia | `ship.cost` −10% (an order's gold and goods), `ship.days` −10% (build and refit days, rounded up): a caravel 18 gold, 9 goods, 81 days; a refit 27 days |
| Exiles | Seirone | No effect: Seirone's ten starting provinces have 15% more people in the scenario (1,178,000 → 1,354,700) |
| Slave Economy | Aidmir | Aidmir's conquest share in `common/factions.json` is 50% (from 30%); `slaves.conquestGold` 1: a peace pays the receiving leader 1 gold per 1,000 people its cessions actually enslaved, on the gold line "New slaves" (income) |
| Imperial Pluralism | Muberk | `integration.wait`, `.months`, `.gold` −10%: the wait in days and the months rounded up, the gold down (a 150,000-people province: 67 gold, 17 months). A region wait set by an effect is cut too |
| Land of Abundance | The twelve Kush kingdoms | `population.growth` +5% in North, White, Central, West and Southern Kush: the province's growth rate × 1.05, for its owner's heritage |
| Explorers | Leon | `army.terrainPenalty` −10% (each negative combat terrain modifier × 0.9); `army.terrainCost` −10% (movement cost × 0.9, never below plains': hills 1.35, mountains 1.8) |
| Knightly State | Order of the White Mountain | `units.heavy_cavalry.attack`, `.defense`, `.gold` +10%: the gold raises recruiting and upkeep |
| Forest Folk | Black Forest tribes | `army.attack.forest`, `army.defense.forest` +10%: every regiment, in a province of forest terrain |
| Nomadic Tribes | Dagoria, Steppe | `units.light_cavalry.attack`, `.defense` +10% |

- **In battle**, a regiment's tag and terrain bonuses are one **Heritage** term inside the regiment, beside
  terrain and matchups, shown as "Heritage +10%" in the power tooltip. Rebels have none.
- **On screen:** the Faction panel shows the player's heritage above the meters (a country with a heritage and
  no meters gets a panel with just it); the Diplomacy view shows a selected country's after its relationship.
  The wiki's Heritage article lists them all.
- **The Aidmir soak check** prints, for each seed, the provinces AI Aidmir conquered and those it lost to slave
  rebellions. Before 16c (50 years): seed 1 conquered 0, lost 0; seed 2 0, 0; seed 3 1, 0. After: seed 1 conquered 1, lost 0; seed 2 1, 0; seed 3 0, 0. AI Aidmir rarely conquers in 50 years, so the soak exercises the 50% and its gold little.

## As built in Phase 17a

Built 2026-12-20. Slaves are a [social class](04-resources-economy.md#as-built-in-phase-17a): they pay their own
tax (0.0095 gold a month for each 1,000) instead of their masters paying 80% of a free person's. Aidmir's Slave
Economy heritage adds `tax.slaves` −25%, shown as "Slaves' tax −25%". Low-wage jobs in a slave country's
buildings take slaves first, and they stay slaves; slave labor now raises only a province's base output.
Conquest enslaves serfs first, then low-wage workers, who keep their jobs as slaves.

## As built in Phase 18c

Built 2026-12-21.

**Settling.** Leon's Settle order is open to any country, without exploring, on unowned land outside the native
regions (`jungle`, `unknown_land`): land freed by rebels or a great revolt, Leon's broken-away colonies included.
The settler's land must border it. It costs what Leon's settling does (50 gold, 20 food, 1,000 manpower, 12
months; jungle and mountains half again), and only one country settles a province at a time. Settled, the
province is the settler's with its buildings, its people joined by the settlers: a core for the country whose core
it was, else a non-core integrated as a conquest. It is a colony only where the settler's colonies lie: settled by
Leon in its colonial regions it counts for the Bond again; settled by anyone else it is ordinary land. A site is
lost, with no refund, when the land gains an owner or none of the settler's land borders it. Native land stays
Leon's: it explores, then settles, as before. The province panel's **Settling** section offers it, and the
Decisions panel's Ongoing section follows it.

**The Federation's events** roll on their own (`rolls.federation` in `events.json`, `roll` on each event) instead
of in Seirone's shared roll: 1 in 90 days, about one event every 3.2 months as measured. Their cooldowns are 3
months for financial problem, stop the slave trade and harsh winter, and 6 for pirate problems, serf rebellion and
overseas slave trade. A request that sets a task doesn't come back while that task is open (a flag named for the
task, set by helping and cleared by the task's success or failure). Every help now gives +5 Dominance when
chosen, the task-starting ones included; a task's success and failure keep their ±5, so a failed task takes back
what helping gave. Help paid on the spot gives its +15 relation at once; help that is only a task (pirate
problems, serf rebellion, overseas slave trade) gives it on success. The Council stays yearly; the Aravell exiles
stay in the shared roll. Bribes are unchanged.

Measured by `src/data/content/federation-tuning.test.ts` (Seirone headless, the AI off, all four members kept,
no bribes), Dominance from its start of 50:

| Policy | Seed 1 | Seed 2 | Seed 3 |
| --- | --- | --- | --- |
| Help, tasks met: year 10 | 99 | 99 | 97 |
| Help, tasks failed: lowest in 4 years / year 10 | 46 / 15 | 34 / 40 | 27 / 15 |
| Refuse every request: first day below 30 | 333 | 180 | 333 |

At this pace, helping but failing every task holds the Federation for some years, not for good (at least 25 over
the first 4 years): holding it for 10 years took an event about every 2.5 months, past the spec's one every 3-4.
