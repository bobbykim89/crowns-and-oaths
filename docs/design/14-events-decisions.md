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

Every event has an ID, conditions, a weight, a cooldown, a text, options (the default first) and effects
for each option, stored as data so new events can be added without code changes (built in Phase 7a, see
[As built in Phase 7a](#as-built-in-phase-7a)).

> **Proposed:** The AI picks options using its faction goals (see [AI](16-ai.md)). Until Phase 13, other
> countries take the default option, or the first they can pay.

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

Built in Phase 12b, as twelve player-only events in `events/aidmir.json`: see
[Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-12b).

| Event | Trigger | Options and effects |
|---|---|---|
| **Pardon slaves** | Random, repeats, on a random province | Pardon some slaves: small gain in legitimacy, stability and taxable population in that province, at the cost of slave population. |
| **Slave traders** | Random | Mysterious knights offer to sell slaves. **Pay gold**: extra slave population in one province. **Refuse**: nothing happens. |
| **Slave rebellion** | A region's legitimacy reaches 0 *(the notes say province; per-region chosen, see [Faction Mechanics](15-faction-mechanics.md#legitimacy))* | If an army isn't sent **right away** to suppress it, the province breaks away and forms its own nation. The rebel army stays in the region on guard. |
| **Freemen selling themselves as slaves** | Stability below 30 (built in Phase 7a) | Repeated reports of free farmers selling themselves or their families into slavery after heavy debt and tax took their farms, choosing a slave's life because it is tax-free. **Listen to advisors**: lower the tax rate by one level. **Ignore**: population −2% in the province (built in 7a; the notes had no cost). |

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

The Northern Federation events, the Council meeting and their tasks are built in Phase 12c, see
[As built in Phase 12c](#as-built-in-phase-12c).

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

Raiders and the Council's orders are built in Phase 12a, see [As built in Phase 12a](#as-built-in-phase-12a);
Estrangement in Phase 13d, see [As built in Phase 13d](#as-built-in-phase-13d).

| Event | Trigger | Options and effects |
|---|---|---|
| **Raiders** | Random | Option to sabotage a neighbor (Aidmir, Leon, Muberk) with pirates disguised as merchant ships, who raid a random shore province. Success: gold, and the Merchant Council is pleased. Success chance drops if the target province has a fortress, an army stationed there, or a navy nearby, and is **0%** if it has all three. Failure: the pirates confess who sent them, damaging the relationship. If the relationship is already bad enough, the target may gain a **war claim**. |
| **Estrangement** | Random | Option to disguise pirates as one random neighbor and attack the cargo ships of another random neighbor. Success: damages those two neighbors' relationship, and if it is bad enough they go to war. Very likely to fail if a convoy protected the cargo. Failure damages Mercia's relationship with both, and they may gain war claims on Mercia. |
| **Order from the Merchant Council** | Random, while the Council is strong | The Council gives orders such as declaring war on a country, leaving a war mid-way (even one with an ally), or embargoing a country. **You can't refuse** unless the Council has been weakened enough. Success is rewarded with gold. |

### Muberk

Built in Phase 12a, see [As built in Phase 12a](#as-built-in-phase-12a). Mostly about the **balance of power**
and **trade**:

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

Mostly random events in a random province. Famine and the harvest festival are built in Phase 7a, with
the values in [As built in Phase 7a](#as-built-in-phase-7a).

| Event | Frequency | Options and effects |
|---|---|---|
| **Famine** | At most once a year per province, may not happen | A crop failure. **Help**: spend food, no penalty. **Don't help**: stability penalty, and people die (population falls). |
| **Harvest festival** | At most once a year per province, may not happen | The people want to celebrate a good harvest. **Agree**: spend gold for a stability bonus and a temporary food production bonus. **Refuse**: no penalty. |

## Random events

Common events that can happen to any faction.

| Event | Trigger | Effect |
|---|---|---|
| **Pirate invasion** | Any shore province | Pirates attack and pillage: lose gold, population and food. A **fortress**, a **stationed army**, or **naval dominance** around the shore gives a high chance to stop them ("We repulsed the pirates!"). |

> **Proposed additions** (the notes say this list needs expanding; plague, bountiful harvest, earthquake,
> generous patron and peasant unrest are built in Phase 7a, see [As built in Phase 7a](#as-built-in-phase-7a)):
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
| **Expedition** | Leon | No expedition currently out | Same as the Expedition event, started by the player. 5-year cooldown. Built in Phase 12d. |
| **Invest in the colonies** | Leon | Holds a colony; 1-year cooldown | Spend two months of tax for Bond with Colonies +5 (see [Faction Mechanics](15-faction-mechanics.md#leon-events-the-expedition-and-the-colonies-request)). Added after Phase 12d. |
| **Royal Prerogative** | Mercia | 3-year cooldown | Spend 100 gold and -10 stability to cut Merchant Council power by 15 (see [Faction Mechanics](15-faction-mechanics.md#mercia)). |
| **Hold a royal festival** | Anyone | Enough gold to pay | Built in Phase 7a: costs 3 months of tax; stability target +10 for 12 months; 60-month cooldown. |

Built in Phase 12a: **Restore the Empire** (Muberk), the **Royal Prerogative** and the **Crown's Ambition**
(Mercia), see [As built in Phase 12a](#as-built-in-phase-12a). Built in Phase 12c: **Reclaim Aravell**,
**Leave** or **Stay in the federation**, the four **bribes** (Seirone), **Claim the Kush Throne** and **Form
the Kush Empire**, see [As built in Phase 12c](#as-built-in-phase-12c).

> **Proposed:** After reclaiming, Seirone may choose to restyle itself the **Kingdom of Aravell**, uniting the
> exiles' new home with their old one.

## As built in Phase 7a

Built 2026-12-05 (spec: `docs/superpowers/specs/2026-12-05-phase-7-rulers-events-design.md`). Tuning values
are in `common/events.json`, `common/events/*.json` and `common/decisions.json`.

- **How often:** each day, each country has a 1 in 150 chance of an event, drawn by weight from those whose
  conditions hold and that are off their cooldown. About one every five months.
- **Prices:** gold in **months of tax** (T): last month's tax before corruption (before the first close, a
  full month at today's daily tax, so day-one prices are real), at least 10 gold; food in days of eating. The pop-up shows the real amounts.
- **Dilemmas:** where the notes gave a free refusal, this phase gives it a small cost (developer,
  2026-12-05). Every event keeps one option with no requirement.
- **Effects:** gold, food, a stability push on the next 1st, population, timed modifiers (stability target,
  local stability, tax, farming, corruption), a tax level step, a revolt (the most restless province,
  −20 local stability for 6 months, and it can't end before that does), losing a building, a plague's spread within the owner's provinces of
  the region, an advisor leaving, and gambles with odds.
- **Other countries** take the default option at once, or the first they can pay.

| Event | Scope | Conditions; cooldown | Options (default first) |
|---|---|---|---|
| **Famine** | Province | Own food shortfall, or a poor harvest; 12 months | **Open the granaries**: food −90 days of the province's eating. **Let them fend for themselves**: population −3%, stability −5. |
| **Harvest festival** | Province | Harvest bountiful or normal; 12 months | **Refuse**: stability −2. **Pay for the feast**: gold −0.5T, stability +3, farming +20% here for 6 months. |
| **Plague** | Province | None; 24 months | **Let it run its course**: population −5%, 50% it spreads in the region (−10 points per infrastructure level above 1, halved by a patrol office, at least 5%). **Quarantine**: gold −1T, population −2%. |
| **Peasant unrest** | Country | Stability below 40; 12 months | **Lower taxes for a year**: tax −20% and stability target +10 for 12 months. **Crush the agitators**: gold −1T, then 3 in 5 stability +3, 2 in 5 the most restless province revolts. |
| **A generous patron** | Country | None; 24 months | **Accept the gift**: gold +2T, corruption +5% for 12 months. **Decline politely**: nothing. |
| **Bountiful harvest** | Province | Harvest not poor; 12 months | **Store the grain**: farming +50% here for 12 months. **Sell the surplus**: gold +1T. |
| **Earthquake** | Province | Has a building; 24 months | **Pay for repairs**: gold −half the building's price. **Leave the ruins**: the building is lost. |
| **Freemen selling themselves** | Aidmir | Stability below 30; 12 months | **Ignore**: population −2%. **Listen to the advisors**: tax level one step down. |
| **The nobles refuse the tax** | Country | Tax level High or Very high; 12 months | **Back down**: tax level one step down. **Hold firm**: 1 in 2 gold +1T; 1 in 2 the most restless province revolts. |
| **A corrupt official** | Country | Corruption at least 15% of tax; 24 months | **Take his bribe**: gold +1T, corruption +5% for 12 months. **Make an example of him**: stability −3, corruption −5% for 24 months. |
| **Bandits on the roads** | Province | Local stability below 50; 12 months | **Leave the roads to them**: tax −50% here for 6 months. **Hire guards**: gold −0.5T. |
| **An advisor retires** | Country | An advisor is hired; 24 months | **Let them go quietly**: they leave. **Grant a generous pension**: gold −2T, stability +2, they leave. |

The proposed random events built here are plague, bountiful harvest, earthquake, generous patron and
peasant unrest. Events that need later systems wait for them: mineral discovery, pirate invasion (built
in Phase 10b, below), smugglers, the talented commander, the federation, faction and Muberk events, and the Emperor's missing
bird.

## As built in Phase 7b

Built 2026-12-06. The dynasty adds two events in `common/events/dynasty.json` and notices that aren't events.
Events of **weight 0** are never drawn at random; only the rules that own them fire them.

| Event | When | Options (default first) |
|---|---|---|
| **A royal match** (`marriage_offer`) | A ruler single at 16 or over: 6 months after being widowed, at once when crowned single, a year after declining | **The wealthy match**: weds the first candidate, gold +2T. **The match the people love**: weds the second, stability +5. **Not yet**: the offer returns in a year. |
| **The heir's nature shows** (`nature_shows`) | The heir turns 13 with Reserved, Dissolute, Illegitimate Heir or Tyrant | **Accept the heir**: nothing. **Send to a monastery** and **Arrange an accident**: the plots of [Leaders and Succession](07-leaders-succession.md#the-dark-options), same costs and odds. |

New effects: `leaveFamily`, `dies` and `marry` act on the event's person; `plot` runs a plot (never inside a
gamble or another plot). An option whose person has left the family, or whose ruler no longer reigns
unwed, is greyed with "No longer in the family".

**Notices** pop up with one button and hold the clock like events: the player's coronations and the great
powers' (the coronation global event above), a succession crisis, a birth, a death in the family, and a
plot's result (shown before the coronation it caused). Gamble odds read as the simplest fraction with a
denominator of 12 or less within half a percent: 67% is "2 in 3".

## As built in Phase 10b

Built 2026-12-10, in `common/events/kingdom.json`, with two new conditions (`isPlayer`, `shore`) and a new
effect, `repel`, whose outcome shows as a gamble's does. An event may now have a single option.

| Event | When | Options |
|---|---|---|
| **Pirates land** (`pirate_invasion`) | The player's shore provinces; weight 2, 24 months | **To arms!**: each protection (a fortress there, an army of the player there, naval dominance 50+ in a zone it touches) gives 30% to repel them, "We repulsed the pirates!"; otherwise gold −1T, food −30 days of the province, population −3%. |

The pop-up shows the odds from the province's protections now ("3 in 10: Nothing happens", "7 in 10: …"), and
the plain losses when it has none.

## As built in Phase 12a

Built 2026-12-11. Tuning values are in `common/events/muberk.json`, `common/events/mercia.json` and
`common/decisions.json`; the faction meters they move are in [Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-12a).

- **Who:** an event's or decision's `who` may name a faction as well as countries. Every faction event and
  decision is gated to the player's country (`isPlayer`), since only the player's meters run.
- **New conditions:** `meter` (the country's meter at least `atLeast` and below `below`), `atWar` (is or is
  not), `hasDecision` (a decision taken before), `hasRoute` (an active trade route with a country or faction,
  or any). Events written in 12a use `isPlayer` with these.
- **New effects:** `meter` (move by points, optionally with a `lean` of `perMonth` for `months` that replaces
  the meter's running lean), `relation` (with a country, or every country of a faction), `claim` (a war claim
  on a country), `bonus` (a permanent faction bonus to a stat, percent or add), `routeRelationship` (move the
  trade relationship of the country's routes with a country or faction), `embargo`, `declareWar` (war at once
  with the claim the effect grants, never during a war with that country or a truce with it), `forcedPeace`
  (the current war ends as a white peace) and `raiders` (below). A great revolt is not an effect: a meter's `civilWar` trigger starts it (see
  [Government](06-government.md#great-revolts)).
- **Held decisions:** a decision with `once: true` is a committing one: it can be taken only once and shows
  as taken afterward. The `bonus` and `warLean` it names stay for good (`hasDecision` records it).
- **Raiders** (`raiders` effect): picks a random shore province of the listed targets; `chancePercent` loses
  a third for each defense (fortress, an army of the target's there, a fleet of the target's in a touching
  zone); success takes `taxMonths` of the province's tax and runs its success effects; failure moves relations
  by `relation` and, when relations end below `claimBelow`, gives the target a claim.
- **Options with a requirement:** an option may carry `conditions` and a `blocked` text key; while one fails
  it is greyed with that reason ("The Council can't be refused").
- **Meter triggers:** a meter may fire a named event on the 1st with a monthly chance while its conditions
  hold (Mercia's order to end the war).
- **Muberk events** (`events/muberk.json`, 36-month cooldown, weight 4, all `isPlayer`): court quarrel (back
  the Emperor: Balance +10, lean +0.5; the Patriarch: -10, lean -0.5), Patriarch's sermon, the generals' pay,
  temple tithes, famine relief, border garrisons, a Kush embassy, Leonese ships, caravans (Kush or the north:
  +20 and -20 trade relationship, only while a route to one of them runs), trade tolls and the war sermon
  (only after Restore the Empire, at war). Each Balance move comes with a 24-month lean.
- **Mercia events** (`events/mercia.json`): Raiders; Council orders to declare war on Leon, Muberk or Aidmir
  (at peace), to make peace (at war), or to embargo Leon or Muberk, all while the Council is 50+, obeying
  paying 2 months of tax, refusing costing 10 stability and 5 Council power and greyed at 70+; letters of
  marque (grant: Council +5, a month of tax; refuse: Council -5, stability -3).
- **Decisions:** **Restore the Empire** (Muberk, once): the Balance 40-59, stability 50+, not at war, 300
  gold; claims on Aidmir and Leon, +10% attack for good, relations -15 with Aidmir, Leon and Mercia, and a war
  lean toward the Emperor. **Royal Prerogative** (Mercia, 36-month cooldown): 100 gold, stability -10,
  Council -15. **The Crown's Ambition** (Mercia, once): Council below 50, 200 gold; claims on Leon and
  Eccitia, and a 0.2-a-month Council lean for 60 months.

## As built in Phase 12c

Built 2026-12-13. Tuning values are in `common/events/federation.json`, `common/tasks.json` and
`common/decisions.json`; the meter and the coalition are in [Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-12c).

- **Events** may have up to 4 options (the Council has four subjects).
- **Yearly events:** an event with `yearly` (weight 0) gets a day rolled for the player at the start and each
  1 January; on that day it fires if its conditions hold. The Council meeting is the first.
- **Tasks:** an option's `task` effect starts a task of `common/tasks.json` for the player (one already open
  runs on). The Faction panel lists open tasks with months left; met or failed, a notice.
- **New conditions:** `federation` (a country, by default the event's own, is or isn't a member), `flag`
  (the country's flag is or isn't set), `ownsRegions` (every province of every listed region, or of at least
  one), `holdsIn` (a country owns land in a region).
- **New effects:** `flag`, `task`, `goods` (given or taken up front, "Not enough goods"), `treaty` among the
  federation and `relation` among the federation (every pair of members; treaties at no cost, skipping pairs
  that hold one), `regionModifier` (a modifier on another country's provinces in a region), `coreTime` (the
  years the country's conquests in a region take to core), `cores` (its provinces in a region core at once),
  `notice` (a notice with its own text), `meterDrift` (a meter's drift scaled from now on), `leaveFederation`,
  `coalition`, `style` (a new name and ruler's titles, for good); `claim` gains `every` (every country of a
  faction, bordering or not); `bonus` gains the stats `manpower` and `research`.
- **Seirone's events** (weight 4 each): Financial problem, Pirate problems, Stop slave trade, Harsh winter
  (30 days of food and 20 goods), Knights and serf rebellion and Overseas slave trade. Helping gives +5
  dominance and +15 with the member, or starts a task that does; refusing costs -5 dominance and -15 with the
  member. The Council meeting: friendship (+10 relations among members) always, non-aggression pacts at 40+,
  a customs union at 60+, Reclaim Aravell at 90+ (an alliance among members, a claim on Aidmir and the
  pledge). The Aravell exiles: 100 gold for a claim on Aidmir, -15 local stability in Aidmir's Aravell
  provinces for 60 months, and Aravell conquests core in 5 years.
- **Decisions:** the bribes (50 gold, +5 dominance, +10 relation, yearly); **Reclaim Aravell** (once, every
  Aravell province: cores at once, +20 stability, a notice); **Leave** (leaves the federation, the meter
  removed) or **Stay** (dominance drifts at half), once, after Reclaim Aravell; **Claim the Kush Throne** (once:
  a whole Kush region, stability 40+, 200 gold; claims on every Kush kingdom, +10% manpower, the coalition);
  **Form the Kush Empire** (once: all five Kush regions; the Kush Empire style, Emperor or Empress of the Kush
  Lands, +10% manpower, trade income and research, Muberk -10, a notice).
- Not built: "Ends Seirone's food dependency" (no food mechanic yet), the Kingdom of Aravell restyle.

## As built in Phase 12d

Built 2026-12-14. Tuning values are in `common/events/leon.json`, `common/tasks.json` and
`common/decisions.json`; the bond and colonization are in [Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-12d).

- **Leon's events** (weight 4, cooldown 36, player only): the colonies' request, the Expedition, grievances,
  a new governor, Mercian raiders, Muberk's demand, Aidmir's envoys and the colonial fair, each moving the
  bond (see Faction Mechanics). The golden city has no mechanic: the Expedition's outcomes are gold, food,
  the bond and stability.
- **New conditions:** `colony` (the event's province is a colony of its owner), `infrastructureBelowMax`.
- **New effect:** `equipment` (given or taken up front, "Not enough equipment"; the Events line of the
  equipment tooltip).
- **Tasks:** the condition `infrastructure` (the province of the event that set it, still the player's, rose
  a level; lost, the task fails at once). A task started by a province event remembers its province and that
  province's level. A task's success or failure may hold a gamble; its notice tells the outcome
  (`task.<id>.outcome.<outcome>`).
- **Decision:** Send an expedition (`leon_expedition`), the same as the event's Send, while none is out.

## As built in Phase 13d

Built 2026-12-16, with every faction's events and decisions opened to whoever plays the faction (see [Faction
Mechanics](15-faction-mechanics.md#as-built-in-phase-13d)).

- **Estrangement** (`mercia_estrangement`, Mercia's, weight 3, cooldown 36 months). **Send the pirates** picks,
  by the dice, a victim among Aidmir, Leon, Muberk and Seirone (the countries of those factions that hold
  land, Mercia aside) that has a sea route moving goods, and a different one of them whose colors the pirates
  wear. They succeed 60% of the time, 10% while anyone's convoy guards one of the victim's routes. Success:
  the victim's relation with the disguise -25, and the Council +3. Failure: Mercia's relation with both -20,
  and each left below 30 gains a claim on Mercia. With no victim, or fewer than two of them holding land,
  nothing happens and no dice are rolled. **Refuse the scheme** does nothing; it is the default.
- **The new effect** `estrangement` (`targets`, `chancePercent`, `convoyChancePercent`, `relation`, `exposed`,
  `claimBelow`, a `success` and a `failure` outcome). Its lines in the pop-up name the targets and both
  chances, and what success brings.
- **Notices:** a player who is the victim hears that the disguise attacked its cargo; the disguise hears that
  the victim blames it; on failure either hears that Mercia's pirates were unmasked. A player whose shore
  another country's Raiders strike hears of it: what was taken, or that the pirates were driven off and who
  sent them.
- **The world log** names a country's committing decisions (every `once` decision), the player's included.
- **The AI** answers its events by its goal profile and takes decisions at its think: see
  [AI](16-ai.md#as-built-in-phase-13d).
