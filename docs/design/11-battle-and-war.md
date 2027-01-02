# Battle and War

## Battle

A battle starts when hostile armies are in the same province. It lasts **several days**, with a **dice roll
each day** (like EU4). It ends when one side's **morale bar** reaches zero and that side retreats.

### The daily loop

```mermaid
flowchart TD
    Start([Armies meet in a province]) --> Day[New battle day]
    Day --> Join[Reinforcements that arrived yesterday join]
    Join --> Roll[Each side rolls one die]
    Roll --> Power[Calculate attacker power and defender power]
    Power --> Loss[Both sides lose headcount, more for the side that lost the day]
    Loss --> Morale[Both sides lose morale, plus extra morale damage]
    Morale --> Check{Any side at 0 morale?}
    Check -- no --> Day
    Check -- yes --> Annihil{Beaten in the first 2 days, or under 10% headcount?}
    Annihil -- yes --> Destroy[Army annihilated, commander captured or killed]
    Annihil -- no --> Retreat[Loser retreats to the nearest friendly province]
    Destroy --> Occupy[Winner holds the province]
    Retreat --> Occupy
```

### Power formula

From the notes, using the squeezed dice:

```
side power = sum( unit stat x (1 + terrain modifier + morale penalty) )
             x commander bonus
             x dice multiplier
```

- The **attacker** uses its units' **attack**. The **defender** uses its units' **defense**.
- **Commander bonus** = 1 + 0.1 x the commander's offense (when attacking) or defense (when defending). With
  no commander, it is 1.
- *(Proposed)* Matchup bonuses ("strong vs X") are added to the terrain modifier (see
  [Units](10-units.md#starting-stats)).
- *(Proposed)* **Morale penalty** = -0.5 x (1 - current morale / maximum morale). An army at half morale
  fights at -25%.

### Dice

| Roll | Meaning | Multiplier |
|---|---|---|
| 1 | Terrible strategy | ×0.75 |
| 2 | Inexperienced strategy | ×0.85 |
| 3 | Ordinary strategy | ×1.0 |
| 4 | Ordinary strategy | ×1.0 |
| 5 | Skillful strategy | ×1.15 |
| 6 | Mastered strategy | ×1.25 |

**Example from the notes, recalculated with these dice:** Rangers (6 attack, 4 defense) attack Slave
Infantry (1 attack, 1 defense) in mountains. The Rangers get +100% terrain (12 attack). The Slave Infantry
get -10% (0.9 defense). The Rangers roll a 1 and the Slave Infantry roll a 6:
12 x 0.75 = **9** against 0.9 x 1.25 = **1.125**. The Rangers win the day comfortably, even with the worst
roll against the best one.

### Casualties

> **Proposed (tuning values).** The notes said casualties still needed to be worked out.
>
> Let **ratio** = attacker power / defender power, capped between 1/3 and 3.
> - Defender loses `1.5% x defender headcount x ratio` per day.
> - Attacker loses `1.5% x attacker headcount / ratio` per day.
> - Losses are spread across units in proportion to their headcount. Elite units take 20% fewer losses.
>
> So a close day costs both sides about the same, and a lopsided day costs the loser up to 9 times more.

### Morale

Each army has a **morale bar**. It drains every day of battle, and the army **retreats when it reaches zero**.

- Artillery, cavalry charges and Battlemages drain it faster (**morale damage**).

> **Proposed (tuning values):**
> - Maximum morale = headcount-weighted average of the units' morale stat (see
>   [Units](10-units.md#starting-stats)) x 10. Base units are about 10, elites about 30.
> - Daily drain = 1 x (enemy power / own power), plus 0.5 per enemy artillery regiment, 0.3 per Battlemage
>   regiment, and 1 per shock-cavalry regiment during the **first 3 days** (the charge). The ratio is
>   capped between 1/3 and 3, as for casualties. Elite units halve the extra drain on their share, and
>   base units double it.
> - After battle, morale recovers 10% of its maximum per day in friendly territory and 5% elsewhere.
>   An army can't start a battle on its own below 25% morale.

### Reinforcements

> **Proposed:** A friendly army that enters the province during a battle joins it the next day. Its
> headcount and morale are added to its side.

### After battle

- The **winner occupies** the province. The **loser retreats** to another friendly province.
- **Both** sides lose headcount according to how the battle went.
- An army that takes a big enough hit is **annihilated** instead of retreating, and its commander is
  captured or killed.

> **Proposed:** An army is annihilated if it is beaten within the **first 2 days** of the battle, or if it
> would retreat with **less than 10%** of the headcount it started the battle with. Commander outcome:
> 50% captured, 50% killed.

### Captured commanders

- A captured commander **can't be used until the war ends**.
- At the end of the war, you can **pay your opponent** to exchange captives and free the commander.
- If you don't pay, the commander is lost. Saving a commander with good stats is often worth the cost.

> **Proposed:** Ransom = 10 gold x (offense + defense), tuning value.

## Sieges

> **Proposed.** This whole section fills a gap in the notes.
>
> - An army in an enemy province without a Fortress **occupies** it after **10 days** if no enemy army is
>   there.
> - A province with a **Fortress** must be **besieged**: 60 days base. Each Auxiliary Artillery regiment
>   cuts that by 10%, and each Siege Artillery or upgraded Battle Engine regiment by 25% (minimum 10 days).
>   Fortress research upgrades add time. *(Built in Phase 11b: the fortress controller's Fortification
>   multiplies the 60 days by 1 + its efficiency, and Seirone's Battle Engine Siege Rig gives Battle Engines a
>   25% cut; see [Research](13-research.md#as-built-in-phase-11b).)*
> - The defender in a fortress province gets the fortress's **+20% defense** in battles.
> - An occupied province gives its income to nobody, and counts for war points (see below).

## Supply and attrition

> **Proposed.** This whole section fills a gap in the notes.
>
> - Each province has a **supply limit** = 5 regiments + 1 per infrastructure level. It is doubled in your own
>   territory, halved in desert, and halved in cold regions during winter.
> - An army over the supply limit loses **1% headcount per month** for each 10% it is over.
> - Armies always lose **1% per month** in desert provinces.
> - A regiment worn below one whole soldier outside a battle is lost; an army left with none is removed, and
>   its commander stays with his country, unassigned (Phase 13a).
> - **Food shortage** (see [Resources](04-resources-economy.md#food)) adds attrition and lowers attack,
>   defense and mobility.
> - **Seirone:** Battle Engines without a coal mine or coal supply depot in the region suffer heavy mobility
>   penalties (-50%).

## War

### Claims

- A **claim** lets you declare war without penalties.
- Declaring war **without a claim** costs the attacker **-20 stability** for the rest of the war.
- Justifying a claim costs time and gold (and diplomatic power, see [Diplomacy](08-diplomacy.md)). The worse
  your relationship with the target, the cheaper and faster it is. Your relationship with the target must be
  **below 30** to justify a claim.

> **Proposed:** Some factions start with **historical claims** that need no justifying. **Muberk** starts
> with a claim on the **Midland** (held by Aidmir), lost in the treaty that ended the First Age. The claim
> never expires while Aidmir holds the Midland.

> **Proposed (tuning values):** Justifying takes 3 months plus 1 month per 5 relationship points, and costs
> 20 gold plus 2 per relationship point.

### What happens when war starts

- Relationship with the enemy is set to **0**.
- All trade routes with the enemy are **dropped**. They must be re-established after the war and start
  again at trade relationship 20.
- Embassies with the enemy close.
- Defensive pact partners and allies are called in (see [Diplomacy](08-diplomacy.md)).

### War points

- Each side starts at **0 war points**.
- **Capturing enemy provinces** earns war points, and provinces with a **city** earn more. **Retaking** a
  province you lost wins back the points you lost.
- A side that falls to **-100** war points **capitulates**. The winner can then demand anything up to **100**
  war points' worth of terms.
- A **peace treaty** can be opened once one side reaches **50 war points**, or after a **stalemate** that has
  lasted too long *(Proposed: 5 years with no change of more than 10 points)*.
- In a peace treaty, one side demands terms using the war points it holds. The other side can **reject**,
  the two can **negotiate** for better terms, or they keep fighting until one side capitulates.
- In a stalemate, both sides can agree to a **peace with no conditions**.

> **Proposed (tuning values):** War points are zero-sum: one side's gain is the other's loss.
> - Each province has a weight: 1 ordinary, 2 with a city (infrastructure 3 or more), 4 capital. Its value
>   = 100 x its weight / the total weight of all the enemy's provinces. Occupying everything the enemy owns
>   therefore always reaches 100, so small countries can capitulate too.
> - Winning a battle: +1, or +3 if the enemy army was annihilated.

```mermaid
stateDiagram-v2
    [*] --> Peace
    Peace --> Justifying: relationship below 30
    Justifying --> Claim: time and gold spent
    Claim --> War: declare war
    Peace --> War: declare without claim, -20 stability
    War --> Negotiation: a side reaches 50 war points, or long stalemate
    Negotiation --> War: terms rejected
    Negotiation --> Peace: terms accepted
    War --> Capitulation: a side reaches -100
    Capitulation --> Peace: winner takes up to 100 points of terms
```

### Peace terms

All time-limited terms last **4 years**.

| Term | Effect | Cost *(Proposed, tuning)* |
|---|---|---|
| **War reparations** | Loser pays **10% of its tax income** to the winner for 4 years | 15 |
| **Transfer provinces** | Winner takes the loser's provinces | The province's war-point value (see above) |
| **Open trade route** | Loser must keep a trade route open with the winner for 4 years | 10 |
| **Cut trading with a faction** | Loser must cut trade routes with a chosen faction for 4 years | 10 |
| **Open humiliation** | Loser suffers **-20 stability** for 4 years | 15 |
| **Release captives** | Captured commanders are returned for ransom | — |

## As built in Phase 9b

Built 2026-12-09. Tuning values in `common/military.json` (`battle` and `rebels`); the rebels' unit and roster
in `common/units.json` and `common/rosters.json`.

- **Hostile:** in 9b only rebels and the countries' armies fight (war between countries is 9c). An army that
  enters a province with a hostile army stops there; a battle starts that day. The side whose armies all
  arrived that day attacks; if both arrived, the rebels attack. With several wars at once (13a), a side holds
  only armies hostile to every army of the other side and to none of its own: the sides form around the first
  army (by number) with an enemy there, and an army that fits neither side stays out, joining a later day if it
  fits then. Fleets form their sides the same way.
- **Each day:** reinforcements that arrived the day before join their side; each side rolls the dice above.
  Power = Σ over regiments of stat × soldiers ÷ 1,000 × (1 + terrain + matchups + morale penalty, never below
  0), each army's sum × (1 + archers on attack, up to 25% + its ruler's trait) × (1 − 5% per 10% food
  short), the side's sum × (1 + 10% per commander point, the side's best) × the die. **Matchups** apply to the
  stat each regiment fights with: +25% × the share of the enemy's regiments it is strong against, −25% × the
  share it is weak against. **Morale penalty** = −0.5 × (1 − morale ÷ maximum).
- **Casualties** as proposed above: 1.5% a day × the ratio (held to 1/3..3), elites 20% fewer.
- **Morale** as proposed above: drain × enemy ÷ own power, held to 1/3..3 like casualties (all of it when
  its own power is 0; the cap added after the Phase 9c play-test, where 9 : 1 broke an army in a day),
  plus 0.5 per artillery regiment, 0.3 per battlemage and 1 per shock regiment for the first 3 days, × 0.5
  for elites and × 2 for base units by soldiers. A side's armies share its morale in proportion to their
  maximums. Armies in battle neither recover morale nor refill.
- **The end:** a side at 0 morale or 0 soldiers is beaten (the attacker, if both). Beaten within 2 days, below
  10% of the soldiers it started with (reinforcements added), or as rebels, it is **annihilated** and its
  commanders are killed (captives are 9c's). Otherwise it **retreats** to the nearest friendly province with
  no hostile army, by land steps; retreating, it takes no orders and starts and joins no battle until it arrives;
  its morale starts at 0 and recovers as usual from the next day. The player hears every battle they fight in a notice.
- **The 25% rule:** a move toward a hostile army is refused below 25% of maximum morale, and a marching army
  below it stops before entering a hostile army's province.
- **Rebels** as in [Government](06-government.md#rebels).
- Captured commanders, occupation, sieges and war were built in Phase 9c (see
  [below](#as-built-in-phase-9c)).

## As built in Phase 9c

Built 2026-12-09. Tuning values in `common/military.json` (`war`); the fortress in `common/buildings.json`;
historical claims in `scenarios/149/claims.json`.

- **Claims:** justified below relationship 30, for 20 gold + 2 per point at once and 0.25 diplomatic power a
  day, over 3 months + 1 per 5 points; one at a time, pausing unpaid on a day without the power. A claim
  lasts 5 years. Historical claims (Muberk on Aidmir while Aidmir owns Midland land) need no justifying.
- **Declaring war:** below relationship 30, for 20 power; refused against a treaty partner (alliance,
  defensive pact, non-aggression pact) until it is broken, a fellow Federation member, or a country with no
  land. Without a claim, −20 stability target until the peace (`warNoClaim`). One war at a time, declared
  only by the player.
- **Who joins,** in order: countries tied to both leaders stay out; the target's defensive-pact partners
  defend; the player's allies, then the target's, are called and join at relationship − 50, +20 for a
  defensive pact with the caller, −50 for any tie to the other side, ≥ 0. A refusal breaks the alliance and
  costs 30 relationship with the caller, and nothing with anyone else.
- **War's start:** across the sides, relationships go to 0 and stop drifting, embassies close, every other
  treaty ends without penalty, routes close, and proposals are refused ("At war"). Embargoes stay.
- **Occupation and sieges:** an army standing (not marching through) in a province the other side
  controls, with no enemy army there, takes it in 10 days, or with a fortress in 60 × (1 − 10% per
  Auxiliary Artillery − 25% per Siege Artillery), rounded up, at least 10. The days reset when the side
  leaves or an enemy army arrives. An occupied province is outside its owner's economy and can't be built
  in or recruited in. Rebels never occupy. The fortress gives its controller's defenders +20% power.
- **War points** for the attackers, within −100..100: each occupied province is worth 100 × its weight (1;
  2 with infrastructure 3+; 4 for a capital) ÷ its owner's side's total weight; each war battle won +1, or +3
  when every loser was annihilated. A stalemate is 5 years without the total moving more than 10.
- **Peace:** offered by the player at 50 points or after a stalemate, for no more than the points held.
  Terms: provinces the side occupies (never a country's last), reparations (15; 10% of the payer's monthly
  tax for 4 years, paid as the month closes), guaranteed trade (10; routes accepted whatever the
  relationship for 4 years), humiliation (15; −20 stability target for 4 years), and return of captured
  commanders (0; 10 gold × offense + defense each). Accepted at points − cost + factors ≥ 0, the factors
  "their armies still stand" (−10 while their soldiers are at least half of ours) and "their capital is held"
  (+10); at 100 points any offer up to 100 is accepted, and after a stalemate a peace with no terms. The peace
  ends the sides' battles and sieges, sends armies home from land they may no longer enter (one left abroad where it may stand but with no way home
  by land or sea goes home too: see [Navy](12-navy.md#as-built-in-phase-10c)), drops claims on
  the enemies and the no-claim penalty, and loses unransomed captives.
- **Ceded provinces** keep their buildings, lose their construction, revolt, occupation and siege, and are
  non-cores for 10 years (−50% tax, half manpower, −10 local stability, no recruiting) unless returned to
  their former owner or part of a whole Kush region the new owner holds. A country that loses its capital
  moves it at once.
- **Captives:** a commander with an annihilated army in a war battle is captured on an even roll, else
  killed. Only the player's commanders can be.
- **Rebels breaking away:** unbeaten and not in battle for 6 months, rebels take the province: back to the
  country it was taken from, or unowned. A country's last province never breaks away.
- Not yet: wars declared by other countries, separate peace, truces and rebel nations (Phase 13).

## As built in Phase 10a

Naval battles use the daily loop above with ships and hull: see [Navy](12-navy.md#as-built-in-phase-10a). A war's
naval battles count for war points as land battles do (+1 won, +3 when the loser was sunk entirely), captured
admirals are captives ransomed in a peace, and a peace ends the sides' naval battles with no result.

## As built in Phase 10c

Armies cross the sea by landing: see [Navy](12-navy.md#as-built-in-phase-10c). An army that starts or joins a
battle on the day it lands fights it at −50% power per regiment, −20% with the player's landing support in a zone
the province touches at 75+ dominance; Pirate Mercenaries take no penalty. The power's causes gain a Landing line.
Transports sunk at sea take 1,000 soldiers each, and an army whose transports all sink is lost with its commander.
An army beaten on an island with no friendly province to reach by land is still annihilated (no evacuation by sea).

## As built in Phase 13a

Built 2026-12-15. Several wars at once, between any countries (see [AI](16-ai.md#as-built-in-phase-13a)).
Tuning values in `common/military.json` (`war.truceYears`, `war.weariness`).

- **Many wars.** Each war has its own sides, war points, battles and peace. A country can fight in several. It
  can't declare on a country it fights beside, and a country that would end up beside an enemy from another war
  (or against a country it fights beside) stays out.
- **Sieges across wars.** A besieger at war with a province's occupier but not with its owner hands the
  province back to its owner instead of occupying it.
- **Either leader** can open the peace; **white peace** (no terms) can be offered at any time, not only after a
  stalemate.
- **Truces.** A peace or separate peace starts a **5-year** truce between every two countries on opposite
  sides. Under a truce a country can't declare war on the other or justify a claim. Calls to arms still reach a
  country under truce, and joining ends the truce.
- **War weariness.** From the third year the other side's acceptance of a peace gains **+5** for each full year
  beyond the second, shown as War weariness in the verdict's causes.
- **Separate peace.** A non-leader leaves its war with no terms; its armies on the other side's land go home
  and a truce starts with the other side. The other side's leader refuses while its side holds any of the
  leaver's land. An AI ally asks a player leader first and, refused, asks again after 6 months; an AI enemy whose
  peace offer the player refuses waits 6 months before offering again in that war.
- **Dialogs** for the player: called to arms (join or refuse), a peace offer (accept or refuse) and an ally's
  separate-peace request.

## As built in Phase 15a

Built 2026-12-18. War support and capitulation, and a province's value by its people (see
[Update 1](20-update-1.md#war-support-and-capitulation)). Tuning values in `common/military.json` under
`war.support`, `war.weights` and `war.peace.provinceCostTimes`; `war.weariness` is gone.

- **War support** is one value per country, 0 to 100, starting the game at 100. On
  each 1st a country at war loses 0.5 for time, 1 per 1% of its maximum manpower lost since the last 1st
  (battles and attrition, as the campaign tally counts them; at most 100%, and a country with no manpower
  counts against 1 person), 0.1 per 1% of its own war weight that enemies hold and 0.2 per 1% above 50%; each
  loss is halved while its side holds +25 points or more in every war it fights. It gains 1 for each war battle
  it won that month and loses 1 for each it lost (land and sea, counted once per battle; battles with rebels or
  pirates don't count). Every country's change is worked out from the same state, then applied.
- **Reset and war fatigue** (the developer's ruling after review, 2026-12-18). When a country's last war ends
  (`endWar` or a separate peace), its support is back at 100 and what it had lost is added to its war fatigue,
  at most 100. Fatigue costs −0.2 stability target and −0.2% tax per point, as two "War fatigue" timed
  modifiers that last until it would have faded, and fades 5 each 1st, at war or at peace. A country just beaten
  to 0 is back at 100, so a new war can't make it capitulate again with no fighting. Tuning values under
  `war.support.fatigue`.
- **Capitulation.** After support changes on a 1st, each war in the order it began: both leaders at 0 make a
  white peace; one leader at 0 capitulates, and the other leader makes peace as if it held 100 points (an AI
  makes its usual demand, or a white peace if it can take nothing; the player gets the peace dialog, which can't
  be closed, Esc included, and holds the clock until terms are sent, and they are accepted). An ally at 0 makes
  a separate white peace. The player capitulating gets the peace notice, titled "You capitulated to {country}",
  with an Accept button; a winner's notice reads "{country} capitulated".
- **A province's weight** is people ÷ 100,000 × (1 + 0.25 × infrastructure) + 0.5 per building, doubled for
  its owner's capital, at least 0.5, in Fixed. Holding everything is still worth exactly 100. The AI's war
  target choice and a new capital's choice use the same weight; its siege and landing targets use the weight
  per step (or per zone of voyage), so distance still counts (see [AI](16-ai.md#as-built-in-phase-15a)).
- **Peace.** Taking a province costs twice its value. Terms open at 50 points, a stalemate, or the enemy
  leader's support at 50 or lower. War weariness is replaced by "Their war support is low", (100 − the enemy
  leader's support) ÷ 4. The peace notice says "They take {provinces}." when the player's side gave land.
- **On screen.** The Military panel's war list shows both leaders' support with last month's causes in the
  tooltip; the peace dialog shows the enemy leader's. A war-points box under the date lists the player's wars
  (the three with the most points either way, then "+N more"): the enemy leader's color and name, the points
  (green or red) and both supports. A line opens the peace dialog when an offer is possible, else the Military
  panel. It steps left of an open side panel.
- **Measured** (50-year soak, seeds 1/2/3, with the reset and war fatigue): the longest war 9.5, 3.2 and 4.0
  years (before 15a: 5.0, 5.1, 5.0; with support carried over between wars: 2.6, 4.7, 2.6); 5 of 28, 6 of 50 and
  2 of 40 ended wars ended with a leader at 0; wars in the first 20 years 11, 23 and 23 (before 15a: 18, 18, 35).
  Every war now starts at full support, so a war between two countries that never break can run longer.

## As built in Phase 15b

Built 2026-12-18. Cores and integration (see [Update 1](20-update-1.md#cores-and-integration)). Tuning values in
`common/military.json` under `war.cores.integration`; `war.cores.years` is gone.

- **No automatic core.** A ceded province is a non-core (the Phase 9c penalties, unchanged) until its owner
  integrates it. Integration may start 5 years (`afterYears`) after the province changed hands; a country's region
  wait (`coreTimes`, set by the `coreTime` effect) replaces the 5 years there, and Seirone's Exiles event now sets
  Aravell's to 0. The names `coreTimes` and `coreTime` are kept; they now mean that wait.
- **Cost and time.** 1 gold per 2,000 people (the province's `population`), at least 25, paid at the start on a new
  gold ledger line, "Integration"; 12 months plus 1 per 25,000 people. Villeas (150,000) costs 75 gold and takes
  18 months.
- **Progress.** Each day the province is neither occupied nor in revolt counts one day; it completes on the day
  its days reach the months in days, with the notice "Integration of {province} is complete: it is a core now."
  (the player's own, nothing in the World log). One due on a day it is occupied waits for the first free day.
  Months done are whole months of those days, at most the total.
- **Refusals,** in this order: not your province, already a core, already integrating, too soon ("Can start in 3
  years"), occupied, in revolt, not enough gold. Cancelling one that isn't running is refused.
- **Ending early.** The player cancels with no refund, after a confirm. A province that changes hands loses its
  integration with no refund and starts a fresh 5-year wait (or becomes its old owner's core again). One made a
  core another way (the `cores` effect, a whole Kush region) simply ends, with no notice or refund.
- **On screen.** The province panel says "Not a core" with the penalties in its tooltip, and for the player's own
  an Integrate button with its cost and months, greyed with the reason; while one runs, "Integrating: 7 of 18
  months", "Paused: occupied" (or "in revolt") while paused, and Cancel, which asks "Cancel integrating Villeas?
  The 75 gold is not refunded." (Cancel / Keep integrating). Another country's non-core shows only "Not a core"
  and its penalties. The Economy panel, empty until now, lists the player's non-cores, the most populous first,
  with each one's status (its progress, "Can integrate now", or why it can't start); a row selects its province.
  With none it says "Every province is a core."
- **The AI** starts at most one integration a think, its most populous non-core it may start (see
  [AI](16-ai.md#as-built-in-phase-15b)).
- **Measured** (50-year soak, seeds 1/2/3): the AIs started 11, 4 and 8 integrations and completed 11, 4 and 7
  (one still running at the end); the longest war 4.2, 3.5 and 4.0 years; wars in the first 20 years 8, 20 and
  21. Every soak check passes.

## As built in Phase 16a

Built 2026-12-19: mobilization (Update 1's [Mobilization](20-update-1.md#mobilization)).

- **Base units** are the recruitable units of class `base`: militia, conscripts, levy farmers, levies and slave
  infantry (rebels aren't recruited). Mercenaries are never base units.
- **Mobilized** means in at least one war, or with a great revolt against the country under way (a civil war, a
  slave rebellion, colonies rising). Ordinary rebels don't count.
- **Recruiting a base unit** when not mobilized is refused: "Only in a war or a great revolt", greyed with that
  reason. The check comes after the unit's gate and before its route and cost.
- **Going home** runs daily in the military step, after battles, sieges and great revolts and before attrition
  and upkeep, keeping a list of mobilized countries (`military.mobilized`); recruiting a base unit also lists its country, so a war
  ended before the next step still sends its levies home. On the first day a listed country is
  no longer mobilized, its base regiments in training are cancelled with Cancel's full refund (gold and
  equipment, manpower up to the pool's maximum, slaves back to the province if still held), and its base
  regiments are disbanded: their manpower back to the pool, capped at the maximum (slave infantry's never came
  from it). An army that loses some regiments keeps its morale share, as a split does; one left empty is removed
  and its commander unassigned. A regiment whose army is in a battle or at sea waits until the army is free, and
  the country stays listed until none are left, so a war ended any way (peace, leaving, a revolt beaten or broken
  away) is covered. A war ends after the military step, so its base units go home the next day.
- **The notice** goes to the player only, once a day: "Our levies go home", "{count} levy regiment(s) went home:
  we have no war left to fight.", counting regiments disbanded and training cancelled.
- **Starting armies.** In the 149 scenario every two base regiments in an army entry became one regiment of the
  country's cheapest non-special light infantry on its roster (rounded up per entry); Muberk's Conscripts became
  Legionaries, one for two. The base-pack test pins every country's starting regiments, and none is a base unit.
  The Order of the White Mountain's upkeep (1.00 gold) is now over a quarter of its tax (0.86), as its one levy
  rounds up to a spearman; the test names it as the one exception.
- **Measured** (50-year soak, seeds 1/2/3), majors' regiments at the start: Seirone 5, Aidmir 27, Leon 18, Mercia
  3, Muberk 21 (before: 6, 36, 24, 4, 28); at year 20: seed 1 19, 111, 30, 5, 65 (before: 17, 83, 22, 24, 168);
  Mercia 6 in seed 2 and 13 in seed 3. Every soak check passes; the navy check counts only seagoing fleets, since in
  seed 1 Leon keeps only a galley for years after an early war (left to the economy pass). An island AI now
  recruits in peace against rivals across the sea (see [AI](16-ai.md#as-built-in-phase-16a)); without it Mercia had
  no army from year 15 in seed 1.

## As built in Phase 18a

Built 2026-12-21 (the [play-test revisions](../superpowers/specs/2026-12-21-phase-18-playtest-revisions-design.md)).

- **An army's standing strength.** The army panel shows **Attack** and **Defense** above its regiments, each with
  its lines under it. They are worked out by the same arithmetic as a battle's power (`armyPower` beside
  `sidePower`), so at a die of 3 on open ground they equal the battle's figure. They count the units (stat × share
  of a full regiment), heritage on the units' tags, archers (attack only), the ruler's trait, research, the
  faction line, food shortage, a coal shortage's halving, and the army's own commander last. Heritage on terrain,
  terrain, matchups, morale, landing, the fortress and the die are battle-only. A rebel army has no trait,
  research or faction terms; an army with no soldiers is 0.
- **Battle power lines.** Each side's power factors are listed on the battle panel under "Power 84.2", only the
  non-zero ones, ending in "= 84.2"; the tooltip they were in is gone. None show before the first day.
- **Captured provinces are cards.** The siege-won pop-up is gone. A province taken by the player's side, or from
  the player, adds a headline to the player's country (`CountryState.headlines`, the newest **20**), and the
  interface shows each new one as a news card: "We took Villeas", "We retook Villeas", "Dagoria took Villeas" (an
  ally), "Dagoria retook Villeas", "Villeas was taken by Aidmir". The clock keeps running. Clicking the card
  selects the province and slides the map so it sits in the middle of the view the panels leave uncovered. An
  enemy retaking a province the player had occupied, and an occupation ending at a peace, make no card.
