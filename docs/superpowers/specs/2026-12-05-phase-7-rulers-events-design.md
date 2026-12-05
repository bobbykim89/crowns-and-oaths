# Phase 7: Rulers, Events and Decisions (Design)

Date: 2026-12-05. Status: awaiting the developer's approval.
Roadmap: [Phase 7](../../design/roadmap.md). Source docs: [Leaders and Succession](../../design/07-leaders-succession.md)
(traits, death, heirs), [Events and Decisions](../../design/14-events-decisions.md) (event types, the event
lists, decisions), [Government](../../design/06-government.md) (stability, advisors), [UI and Controls](../../design/17-ui-controls.md)
(event pop-ups, the Decisions panel, the Government panel). Builds on the merged Phases 1-6.

## Intent

Phase 6 gave the country a mood and levers on it. Phase 7 gives it a **story**: a royal family the player
follows through the generations, and trouble the player must answer to keep the kingdom standing.

The developer's words: following the dynasty through generations, answering decisions for the survival of
the kingdom, and sometimes having to make a choice that isn't good. So events in this phase are
**dilemmas**: most options cost something or gamble, and the player picks the cost they can bear. The same
holds for the family: when an heir turns out a Tyrant, the player can pay stability to pass him over, send
him to a monastery, or arrange an accident that might be exposed. The ruler on the throne can be pushed
aside the same ways.

Defending against invaders and conquering enemies is part of that story too, but armies arrive in Phase 9.
Events tied to war, diplomacy, trade, navies, slaves and the faction meters arrive with their phases; the
event system is built so they are data added later, not code.

"Readable systems" stays a pillar ([Overview](../../design/00-overview.md#pillars)): every option shows what
it does before you pick it, gambles show their odds, and every new term links to the wiki.

The developer judges the phase by playing: answer a famine and a peasant revolt and feel the cost; hold a
royal festival; watch the queen age, children be born and grow, a trait show at 13; pass over a bad heir
or plot against him and live with the result; see the crown pass at a coronation.

## Delivery: two PRs

| PR | Branch | What it delivers | What the developer sees |
|---|---|---|---|
| **7a** | `phase-7/events` | The event system (data, triggers, options, effects, gambles, timed modifiers), pop-ups that pause the game, the kingdom's dilemma events, the Decisions panel with the royal festival | Event pop-ups every few months with hard choices; their effects in the tooltips; the Decisions panel (C) |
| **7b** | `phase-7/dynasty` | Rulers, traits, ageing, death, births, heirs and succession, regencies and succession crises, marriages, the family section of the Government panel, the dark options (monastery, accident, abdication, illness), the coronation and "nature shows" events, the chronicle | The family in the Government panel (G); births, deaths and coronations as pop-ups; plots that succeed or fail |

Each PR goes through the usual workflow (plan, approval, build, review, PR) and is play-testable on its own.

## Decided with the developer (2026-12-05)

- **What the phase is for:** following the dynasty through generations, and answering decisions for the
  survival of the kingdom, some of which have no good option.
- **Dark options for the family** (developer): a bad heir can be sent to a monastery or meet an
  "unfortunate accident", as workarounds with risks and costs; a plot can fail and cost extra.
- **The ruler too** (developer): the ruler on the throne can be forced to abdicate or fall to a "sudden
  illness", with the same risks and costs.
- **Names** (developer): proposed in this spec, from each culture's flavor; the developer renames them
  later in the localization files.
- **Order** (A, developer): 7a the event system and decisions, 7b the dynasty.
- Agreed as proposed: every event is a dilemma where it can be; the family view lives in the Government
  panel; the coronation is a moment; other countries' rulers live and die too, and only the great powers'
  coronations pop up for the player (the rest go to a quiet chronicle); traits whose systems don't exist
  yet show their effect greyed; every ruler starts married and a widowed ruler gets a remarriage event;
  royal marriages between countries wait for Phase 8.

## Approaches

| Approach | Trade-off | Chosen? |
|---|---|---|
| **Events and decisions as data** checked by Zod: triggers from a fixed set of condition kinds, effects from a fixed set of effect kinds | New events need no code; the set of kinds grows with each phase | **Yes** (the project's rule: content changes need no code changes) |
| Code written for each event | Quickest for the first ten; every new event is a code change, and mods can't add events | No |

| Approach | Trade-off | Chosen? |
|---|---|---|
| **A: 7a events and decisions, then 7b the dynasty** | The dynasty's best moments (coronation, a trait showing, a failed plot) arrive as finished events; nothing is built twice | **Yes** (developer, 2026-12-05) |
| B: 7a the dynasty with plain notices, then 7b events | The dynasty comes first, but its notices are thrown away when events arrive | No |

## Goals

### 7a: events and decisions

1. **The event system**: events defined in data, each with a scope (country or province), who can get it,
   conditions, a weight, a cooldown, and 2-3 options with effects (see [Events](#events-7a)).
2. **Firing**: every country can get events, rolled with the game's dice; other countries take each
   event's default option at once (until the AI in Phase 13).
3. **The pop-up**: the player's events open a pop-up that stops the clock until answered. Answering is a
   **command** (`answerEvent`). A gamble's result opens a follow-up pop-up.
4. **Timed modifiers**: effects that last some months (a festival's stability, a tax cut), shown in the
   tooltips of the numbers they change, with the months left.
5. **The kingdom's events**: famine, harvest festival, plague, peasant unrest, a generous patron, a
   bountiful harvest, an earthquake, Aidmir's freemen, a nobles' tax revolt, a corrupt official, bandits,
   and an advisor retiring (see [The events](#the-events-7a)).
6. **The Decisions panel (C)**: decisions the player can take, each with its conditions, cost, effect and
   cooldown, unavailable ones greyed with the reason. Taking one is a **command** (`takeDecision`). Phase 7
   ships **Hold a royal festival**.
7. **The wiki** gains Events and Decisions articles; Stability, Advisors and Gold and tax gain what changed.

### 7b: the dynasty

1. **Rulers** with a name, house, regnal number, sex, age, trait and spouse; **children** with a name, sex,
   age and a trait hidden until 13 (see [The dynasty](#the-dynasty-7b)).
2. **Traits**: the 12 traits with their odds; the effects that exist now apply, the rest show greyed.
3. **Ageing, death and births**, rolled with the game's dice, for every country with a dynasty.
4. **Succession**: primogeniture by default; naming another heir as a **command** with its stability
   cost; regencies; succession crises.
5. **Marriages**: an unmarried adult ruler gets a marriage event offering candidates.
6. **The dark options**: monastery and accident for a child, abdication and illness for the ruler, as
   **commands**, with costs and (for accident and illness) a gamble whose failure is exposed.
7. **Dynasty events**: the coronation, a birth, a death in the family, "the prince's nature shows", a
   plot's outcome, the marriage offer, a succession crisis.
8. **The Government panel's family section**, and **the chronicle** (other countries' coronations).
9. **The wiki** gains Rulers and traits, Succession, and Plots articles.

## Rules

All numbers are **tuning values** in data (`content/base/common/`), never in code, and whole numbers of
millionths in the state, as in Phases 5 and 6. Values marked *(my call)* fill gaps in the design docs.

### Costs scale with the country *(my call)*

Countries differ a lot in income: last-month tax in 149 runs from about 3 gold (the White Mountain) and 17
(Mercia) to 26 (Seirone) and 187 (Aidmir). A flat price would be nothing to Aidmir and ruin for Mercia, so
gold in events, decisions and plots is priced in **months of tax**: 1 month = the country's tax last month
(before corruption; this month so far before the first month ends), never less than **10 gold**. Food is
priced in **days of eating** (the province's, or the country's, at today's population). The pop-up and the
tooltips always show the actual amount ("Pay 52 gold").

### Events (7a)

**An event** in data has:

| Field | Meaning |
|---|---|
| `id` | Its text keys follow from it: `event.<id>.title`, `.text`, `.option.<option>` |
| `scope` | `country`, or `province` (it happens in one of the country's provinces, chosen when it fires) |
| `who` | Every country, or a list of country IDs (Aidmir's freemen) |
| `conditions` | All must hold, from the fixed set below; province conditions test the province |
| `weight` | How likely it is among the events that can fire |
| `cooldown` | Months before it can fire again for the same country (or the same province, for province events) |
| `options` | 2-3, each with effects; exactly one is the `default` (taken by other countries); options may have `requires` (an option the player can't take is greyed with the reason); at least one option has no `requires` |

**Firing** *(my call)*: each day, after the day's economy, each country rolls once with the game's dice:
the chance is 1 in **150** a day (about one event every 5 months). On a hit, one event is drawn by weight
from those whose conditions hold and that are off cooldown; a province event picks one of the country's
provinces where its conditions hold, at random, not in revolt. If nothing can fire, nothing happens.
Countries roll in country order. An event that fires while the player has one waiting is queued; the
pop-ups come one at a time, oldest first.

**Conditions** (the set grows with later phases):

| Condition | Holds when |
|---|---|
| `stabilityBelow` / `stabilityAtLeast` | National stability against a value |
| `taxLevelAtLeast` / `taxLevelAtMost` | The tax level against a level ID |
| `harvest` | This year's harvest is one of the listed IDs |
| `corruptionAtLeast` | Last month's corruption as a share of tax, at least a percent |
| `hasAdvisor` | Any post is filled |
| `months` | Today's month is one of the listed months |
| `localStabilityBelow` (province) | The province's local stability against a value |
| `hasBuilding` (province) | The province has a building (any, or one of a list) |
| `foodShortfall` (province) | The province's own food shortfall last month was above 0 |

**Effects** (the set grows with later phases):

| Effect | What it does |
|---|---|
| `gold` | Adds or takes gold: a number of months of tax (see above), or a share of a building's price |
| `food` | Adds or takes food: days of eating of the province or the country |
| `stability` | A one-off push to national stability, applied at the next month's close like Phase 6's pushes, and shown in the stability tooltip as "Events" from the moment it's chosen *(my call: all stability changes happen on the 1st, as in Phase 6)* |
| `population` | The province loses or gains a percent of its people, at once |
| `modifier` | A timed modifier (below) on the country or the province, for some months |
| `taxLevel` | Moves the tax level one step down (or up), as if the player had set it |
| `revolt` | The event's province rises in revolt at once, and its local stability takes −20 for 6 months (a province modifier), so the revolt lasts until that ends and stability recovers by Phase 6's rule. A country event's province is chosen when the event fires: the country's province not in revolt with the lowest local stability (ties in province order), named in the pop-up ("Kivela may rise"). With no such province the outcome says the unrest came to nothing *(my call: a revolt you can see coming, that lasts long enough to matter)* |
| `loseBuilding` | The event's building is removed (no refund) |
| `spread` | With this chance, the same event fires a month later in another province of the same region **owned by the same country**, not in revolt, off its cooldown and meeting the event's conditions, picked at random; with none, it doesn't spread. The chance uses the source province's infrastructure and patrol office *(my call: no plague crosses a border into the player's pop-ups from another country's choice)* |
| `advisorLeaves` | The event's advisor leaves the post |
| `gamble` | Rolls with the game's dice among outcomes, each with its chance, its effects and its result text |

A requirement to pay (`gold` or `food` taken) is checked when the option is shown and when it's chosen:
an option you can't pay is greyed with "Not enough gold". Effects of an option are applied in order, at
once, when the command is applied. Gold and food from events get their own ledger lines ("Events"), so the
ledger still adds up.

**Timed modifiers** *(my call)*: a modifier has a kind, an amount, an end date and the event or decision
that made it. Kinds in Phase 7, each feeding the formula Phase 5 or 6 already has:

| Kind | Feeds |
|---|---|
| `stabilityTarget` | A cause of the national stability target |
| `tax` | The tax bonus (country or province) |
| `localStability` | A local stability cause of the province (Phase 6's local causes) |
| `farming` | The building farming bonus (country or province) |
| `production` | Production, beside stability's modifier |
| `corruption` | Points added to the corruption rate before the clamp |

A modifier ends on the 1st after its end date. Two modifiers from the same source don't stack: the newer
replaces the older.

**The pop-up** *(my call)*:

- It opens in the middle of the screen over the map, not modal: the player can move the map, open panels
  and the wiki to weigh the choice. The clock can't run while an event waits: the speed controls show it
  as paused and Space does nothing (its tooltip says an event is waiting). Esc doesn't close it.
- It shows the title, the text (with the province, building or advisor named), and one button per option.
  Under each option, a line per effect with its real amounts ("Gold −52", "Stability −5 on the 1st",
  "Kivela: population −3%", "2 in 3 chance: ..."). Each effect's tooltip explains it and links to the wiki.
- A gamble's result opens its own pop-up with one button ("So be it") and what happened.
- A province event's title is a link that selects the province on the map.

**Other countries** take the `default` option at once when an event fires for them, gambles included; if
they can't take it (they can't pay), they take the first option they can. They see no pop-ups. Their timed modifiers and pushes work as the player's do.

### The events (7a)

"T" is one month of tax. All values are tuning values; the developer can change any of them in data.

| Event | Scope, who | Conditions; cooldown | Options (default first) |
|---|---|---|---|
| **Famine** | Province | Own food shortfall last month, or a poor harvest; 12 months | **Open the granaries**: food −90 days of the province's eating. **Let them fend for themselves**: population −3%, stability −5. |
| **Harvest festival** | Province | Harvest bountiful or normal; 12 months | **Refuse**: stability −2. **Pay for the feast**: gold −0.5T, stability +3, farming +20% here for 6 months. |
| **Plague** | Province | None; 24 months | **Let it run its course**: population −5%, and 50% it spreads in the region (less 10 points per infrastructure level above 1, halved by a patrol office, at least 5%). **Quarantine**: gold −1T, population −2%, no spread. |
| **Peasant unrest** | Country | Stability below 40; 12 months | **Lower taxes for a year**: tax −20% and stability target +10 for 12 months (what a step down the tax level gives, for a year). **Crush the agitators**: gold −1T, then 3 in 5: stability +3; 2 in 5: the most restless province rises in revolt. |
| **A generous patron** | Country | None; 24 months | **Accept the gift**: gold +2T, corruption +5 points for 12 months. **Decline politely**: nothing. |
| **Bountiful harvest** | Province | Harvest not poor; 12 months | **Store the grain**: farming +50% here for 12 months. **Sell the surplus**: gold +1T. |
| **Earthquake** | Province | Has a building; 24 months | **Pay for repairs**: gold −half the building's price. **Leave the ruins**: the building is lost. |
| **Freemen selling themselves** | Aidmir | Stability below 30; 12 months | **Ignore**: population −2% in a random province. **Listen to the advisors**: tax level one step down. |
| **The nobles refuse the tax** | Country | Tax level High or Very high; 12 months | **Back down**: tax level one step down. **Hold firm**: 1 in 2: gold +1T (they pay up); 1 in 2: the most restless province rises in revolt. |
| **A corrupt official** | Country | Corruption at least 15% of tax; 24 months | **Take his bribe**: gold +1T, corruption +5 points for 12 months. **Make an example of him**: stability −3, corruption −5 points for 24 months. |
| **Bandits on the roads** | Province | Local stability below 50; 12 months | **Leave the roads to them**: tax −50% here for 6 months. **Hire guards**: gold −0.5T. |
| **An advisor retires** | Country | An advisor is hired; 24 months; low weight | **Let him go quietly**: he leaves. **Grant a generous pension**: gold −2T, stability +2, he leaves. |

Where the design doc gave a free refusal ("Refuse: nothing happens"), this phase gives it a small cost so
the choice is a dilemma (developer, 2026-12-05). Events that need later systems wait for them: mineral
discovery (province features that change), pirate invasion, smugglers, the talented commander, the
federation, faction and Muberk events, and the Emperor's missing bird.

### Decisions (7a)

**A decision** in data has an `id`, `who`, `conditions` (the same set as events), a cost, effects (the
same set), and a cooldown in months. The Decisions panel lists every decision the player's country could
ever take; one that can't be taken now is greyed, with each unmet condition and the cooldown's months
left in its tooltip.

| Decision | Who | Conditions | Cost | Effect | Cooldown |
|---|---|---|---|---|---|
| **Hold a royal festival** | Anyone | Gold not negative, and enough to pay | 3T | Stability target +10 for 12 months | 60 months |

Other countries take no decisions until the AI (Phase 13).

### The dynasty (7b)

**Who has one** *(my call, from [Factions](../../design/02-factions.md))*:

| Kind | Countries | Title (male / female) |
|---|---|---|
| Kingdom | Seirone, Leon, Sarga, the 12 Kush kingdoms | King / Queen |
| Empire | Aidmir, Muberk | Emperor / Empress |
| Duchy | Mercia, Ipiron | Duke / Duchess (children: Lord / Lady) |
| Chiefdom | Dagoria | Chieftain / Chieftain |
| Order (elected, no family) | White Mountain | Grand Master: on death a new one is elected with a random trait, aged 45-60, named from the northern list; no regency, no crisis |
| No ruler | Black Forest, Eccitia (tribal councils), the Steppe, the Archipelago Natives | None, and no trait effects |

Children of kingdoms, empires and the chiefdom are Prince / Princess. Muberk's Patriarch is not a ruler
(Phase 12's Balance of Power).

**A person** (ruler, spouse, child) has a given name (a localization key from their culture's list), a
house (the dynasty's), a sex, a birth date, and a trait. The ruler also has a **regnal number**: the count
of rulers of that country with the same given name, the starting ruler's number given in data (Queen Aldona
II's successor named Aldona is III).

**The family** is the ruler, the spouse and the ruler's children *(my call)*. When the crown passes, the new
ruler's siblings leave the family (they are no longer in line), and the old ruler's widowed spouse leaves
too.

**Traits:** the 12 traits of [Leaders and Succession](../../design/07-leaders-succession.md), with its odds
(Wise and Benevolent and Tyrant 1 in 22 each, the other 10 1 in 11 each), rolled at birth with the game's
dice. Effects in Phase 7:

| Effect | Applies now? | How |
|---|---|---|
| Stability (+5, +10, −10) | Yes | A cause of the stability target: "Ruler: Pious +10" |
| Corruption points (−5, +5, +10) | Yes | Points added to the corruption rate before the clamp |
| Production (Engineer +10%) | Yes | Production, beside stability's modifier |
| Research, diplomatic power, trade income, attack and defense | No | Shown greyed in the trait's tooltip: "from Phase 8" (diplomacy, trade), "from Phase 9" (attack, defense), "from Phase 11" (research) |

A ruler under 16 rules through a **regency**: no trait effects, and −5 to the stability target.

**Ageing, death and births** *(the doc's proposed values)*:

- Each day, each living person rolls with the game's dice against a yearly chance spread over the days
  (daily chance = yearly / 365) *(my call: deaths and births fall on any day, not only the 1st)*.
- **Death**, yearly: 0.5% under 40, 2% at 40-59, 6% at 60-69, 15% at 70 and over. **Children** under 16:
  2% a year.
- **Births:** a ruler with a living spouse, where the mother is 18-45, has a child with 15% a year; son or
  daughter 1 in 2 each.
- **Traits** show on the child's 13th birthday; until then the family view shows "?". **Adulthood** is 16.

**Succession:**

- **The heir** is the chosen heir if one is named; otherwise the eldest living son; with no sons, the
  eldest living daughter *(my call: daughters inherit when there are no sons, even without the law; the
  law is needed to name a daughter over a son)*.
- **Naming an heir** (command `nameHeir`): any living child, unless a chosen heir is alive. Passing over
  the eldest son costs a −10 stability push; naming a daughter while a son lives costs −15 instead, and
  needs **Revision of Succession Law** (Seirone and Mercia start with it; others gain it with research in
  Phase 11). The choice is locked until that heir dies or leaves the family.
- **The ruler dies:** the heir is crowned at once (the coronation event). A crowned heir under 16 starts a
  regency.
- **No heir at all:** a distant relative of the same house takes the throne (a man or woman, 1 in 2, aged
  25-50, a random trait, married to a new spouse of the same culture). A **succession crisis** follows: the
  stability target −20 for 24 months, as a timed modifier.
- **Other countries** follow primogeniture and never name heirs or plot.

**Marriage** *(my call)*:

- Every starting ruler of a dynasty is married unless the data says otherwise.
- An unmarried ruler aged 16 or over (crowned single, widowed, or a crisis relative) gets the **marriage
  offer** event 6 months after becoming single (at once for a single new ruler of 16+), and again a year
  after declining. Options: **a wealthy match** (a named candidate, 16-30, of the opposite sex: gold +2T,
  dowry), **a match the people love** (a named candidate: stability +5), **not yet** (nothing; the offer
  returns in a year). Default: the wealthy match.
- Royal marriages between countries arrive with diplomacy (Phase 8).

**The dark options** (player only; commands from the family section) *(costs and odds my call; the
developer asked for risk and cost)*:

| Option | Target | Needs | Cost | Result |
|---|---|---|---|---|
| **Name heir** | A child | Not locked to another living heir | −10 or −15 stability (above) | They are the heir, locked |
| **Send to a monastery** | A child | — | Gold −3T, stability −5 | Always works: they leave the family and the line for good |
| **Arrange an accident** | A child | Not targeted in the last 5 years | Gold −1T | **2 in 3:** they die; no other cost. **1 in 3:** exposed: stability −20, gold −3T to quiet it, they stay, and can't be targeted for 5 years |
| **Force an abdication** | The ruler | An heir exists | Gold −6T, stability −10 | Always works: the ruler leaves; the heir is crowned |
| **A sudden illness** | The ruler | An heir exists; not targeted in the last 5 years | Gold −2T | **2 in 3:** the ruler dies; the heir is crowned. **1 in 3:** exposed: stability −25, gold −6T, the ruler stays and can't be targeted for 5 years |

Each button's tooltip gives its cost, odds and result before the click. The upfront gold must be in the
treasury (the button is greyed with "Not enough gold" otherwise); the exposed plot's gold is taken even if
it sends the treasury below zero.

**Dynasty events** (pop-ups for the player; other countries take the default):

| Event | When | Options |
|---|---|---|
| **Coronation** | The player's ruler is crowned; or another great power's (Seirone, Aidmir, Leon, Mercia, Muberk) | "Long live the Queen!" (one button): the new ruler, their trait, and a regency if one starts |
| **A child is born** | The player's ruler has a child | One button: the name and sex |
| **A death in the family** | A member of the player's family dies (not by the player's own accident) | One button |
| **The prince's nature shows** | A child of the player's ruler turns 13 with Reserved, Dissolute, Illegitimate Heir or Tyrant, and is first in line | **Accept him** (nothing), **Send him to a monastery**, **Arrange an accident**: as in the table above |
| **The plot** | An accident or illness is rolled | One button ("So be it"): what happened |
| **Marriage offer** | As above | As above |
| **A succession crisis** | No heir when the ruler dies | One button: the relative crowned, the crisis modifier |

**The chronicle** *(my call)*: other countries' coronations that don't pop up, and the White Mountain's
elections, go to a list of the last 20 entries at the bottom of the Decisions panel ("12 Mar 152 · King
Harshadev of Tavrakand is crowned").

**Order of the day** *(my call)*: the day's economy, construction, the date moves; on a 1st the Phase 6
order (month close; on 1 January harvests and candidates; stability; revolts; manpower) with timed
modifiers ending before stability closes; then (7b) births, deaths, reveals and coming of age; then (7a)
event rolls.

### Starting families and names (7b)

Names come from the factions' inspirations in [World and Lore](../../design/01-world-and-lore.md#real-world-inspirations):
Baltic, Polish and Finnish for the Northern Federation; Roman with a Chinese flavor for Aidmir; Spanish for
Leon; English for Mercia; Ottoman for Muberk; Indian for the Kush kingdoms. Each culture has a list of at
least 20 given names per sex and the house names, in `localization/en/names.yaml`; the developer renames
anything there. Traits: the great powers' as the design doc sets them; everyone else's rolled each new game.
Children's traits are always rolled (shown only for those 13 and over).

| Country | House | Ruler (age, trait) | Spouse (age) | Children (age) |
|---|---|---|---|---|
| Seirone | Varena | Queen Aldona II (44, Wise and Benevolent) | Prince Tadas (46) | Prince Vilius (19), Princess Rasa (15), Prince Mindas (8) |
| Leon | Valdoro | King Esteban IV (52, Wise and Benevolent) | Queen Ines (47) | Prince Martin (24), Princess Lucia (20), Prince Tomas (13) |
| Aidmir | Corvanus | Emperor Marcellan III (38, Tyrant) | Empress Julan (29) | Prince Decimus (6), Princess Mei (3) |
| Mercia | Ashcombe | Duchess Rowena II (41, Mercantilist) | Lord Edmund (43) | Lord Geoffrey (17), Lady Maud (12) |
| Muberk | Karasu | Emperor Bayram II (57, Master Bureaucrat) | Empress Leyla (50) | Prince Tarik (30), Prince Emir (26), Princess Aylin (22) |
| Tavrakand | Agnivansh | King Harshadev (46) | Queen Malati (40) | Prince Aditya (18), Princess Kaveri (14) |
| Himesh | Himavansh | King Rudrasen (33) | Queen Padmini (28) | Prince Arjun (7) |
| Shvetapur | Shvetavansh | Queen Damayanti (39) | Prince Somnath (41) | Princess Chandra (12), Prince Ravi (9) |
| Ambaral | Ambavansh | King Jayant (58) | Queen Leelavati (51) | Prince Bhima (31), Prince Nakul (27) |
| Kanthira | Kanthavansh | King Devraj (27) | Queen Rukmini (22) | — |
| Madhyavar | Madhyavansh | King Govind (63) | Queen Sharada (55) | Princess Indira (33) |
| Rajavanti | Rajavansh | King Mahendra (41) | Queen Ambika (36) | Prince Karan (16), Prince Lakshman (13), Princess Meera (10) |
| Devakshi | Devavansh | King Prithvi (50) | — (widowed) | Prince Hemant (25) |
| Paschimar | Paschimvansh | King Surendra (36) | Queen Tara (30) | Prince Kunal (11), Princess Ila (4) |
| Gorvana | Gorvansh | King Bhojdev (44) | Queen Kamala (42) | Princess Sita (19), Prince Varun (15) |
| Dakshavan | Dakshavansh | King Ajatdev (71) | Queen Savitri (66) | Prince Mohan (45) |
| Taluvar | Taluvansh | King Narayan (30) | Queen Vasanti (27) | Prince Dhruv (2) |
| Dagoria | Harju | Chieftain Kalev (48) | Ilona (44) | Prince Jarmo (22), Princess Aili (17) |
| Ipiron | Ostrowa | Duke Wojciech III (55) | Duchess Halina (52) | Lord Bogdan (29) |
| Sarga | Saarne | King Arvo II (37) | Queen Liisa (34) | Prince Eero (10), Princess Kaisa (8) |
| White Mountain | — | Grand Master Ottokar (61) | — | — |

The spread is on purpose: Aidmir's young Tyrant with small children (wait him out, or act?), Muberk's old
emperor with grown sons, Kanthira with no children yet, Madhyavar with only a daughter, Dakshavan's king at
71, Devakshi's widowed king.

## UI

```
Event pop-up (middle of the screen, over the map):     Government panel (G), 7b, at the top:
  ┌───────────────────────────────────────────┐          RULER
  │ FAMINE IN KIVELA                          │            Queen Aldona II · 44 · Wise and Benevolent
  │ The harvest failed in Kivela, and the     │            House Varena          [Abdicate] [Illness]
  │ granaries are nearly empty. The people    │            Spouse: Prince Tadas · 46
  │ look to the crown.                        │          HEIR
  │                                           │            Prince Vilius · 19 · Conqueror (eldest son)
  │ [ Open the granaries ]                    │          CHILDREN
  │     Food −180                             │            Princess Rasa · 15 · Engineer
  │ [ Let them fend for themselves ]          │                [Name heir −15] [Monastery] [Accident]
  │     Kivela: population −3%                │            Prince Mindas · 8 · ?
  │     Stability −5 on the 1st               │                [Name heir −10] [Monastery] [Accident]
  └───────────────────────────────────────────┘          STABILITY … TAX LEVEL … ADVISORS … IN REVOLT …

Decisions panel (C), 7a:
  DECISIONS
    Hold a royal festival      Cost 78 gold    Stability target +10 for 12 months   [Take]
      (greyed: "Cooldown: 41 months left")
  CHRONICLE (7b)
    12 Mar 152 · King Harshadev of Tavrakand is crowned
```

- The pop-up's options are buttons; an option the player can't take is greyed and its tooltip says why.
- While an event waits, the speed controls show paused, and Space's tooltip says "An event is waiting".
- Timed modifiers appear in the tooltips of the numbers they change, with the months left ("Royal
  festival +10 · 8 months left"); the stability tooltip shows the month's event pushes under "Events".
- The ruler's trait has a tooltip with its effects (the ones not in effect yet greyed, with the phase).
- Pop-ups always pause in Phase 7; the setting to turn that off arrives with Settings (Phase 14).

## Data

| File | Change | PR |
|---|---|---|
| `common/events/*.json` (new folder) | The events, one file per theme (kingdom events in 7a; dynasty events in 7b) | 7a, 7b |
| `common/events.json` (new) | The daily event chance, the month-of-tax floor, modifier kinds | 7a |
| `common/decisions.json` (new) | The royal festival | 7a |
| `common/traits.json` (new) | The 12 traits: odds and effects | 7b |
| `common/dynasty.json` (new) | Death and birth chances, ages (reveal, adulthood, fertility), regency and crisis values, heir costs, the dark options' costs, odds and cooldowns, marriage values | 7b |
| `common/countries.json` | Each country's government kind and culture | 7b |
| `scenarios/149/dynasties.json` (new) | The starting families above | 7b |
| `localization/en/events.yaml`, `decisions.yaml`, `traits.yaml`, `names.yaml` (new) | Event and decision text, trait names, the culture name lists and houses | 7a, 7b |

All checked by Zod with errors that name the file and field: an event with fewer than 2 or more than 3
options, no default or two, no option without a requirement, an unknown condition or effect kind, gamble
chances that don't add up to 100, trait odds that don't add up to 1, a starting family with an unknown
name, a child older than a parent can allow, an event or decision without its English text.

## Non-goals

- **War, diplomacy, trade, navy, slave and faction events** (pirates, smugglers, the federation, Mercia's
  raiders, Muberk's balance, the Emperor's missing bird): with Phases 8-12.
- **Mineral discovery** (province features that change during play): later.
- **Decisions that need conquest or later systems** (Form the Kush Empire, Reclaim Aravell, the federation
  choice, the expedition, Royal Prerogative): with their phases.
- **Royal marriages between countries, claims and alliances by marriage**: Phase 8.
- **Commanders from the dynasty, rulers leading armies**: Phase 9.
- **Seeing other countries' families**: with the Diplomacy panel (Phase 8).
- **Revision of Succession Law as research**: Phase 11 (Seirone and Mercia start with it).
- **Other countries choosing options, naming heirs or plotting**: the AI (Phase 13).
- **Advisors ageing or dying**: advisors retire through the event; their deaths wait for a later phase.
- **A setting to stop pop-ups pausing; save and load**: Phase 14.

## Anti-goals

- **A pop-up the player can't answer.** Every event has an option with no requirement.
- **A choice that hides its cost.** Every option and button shows its effects with real amounts and its
  odds before the click.
- **Pop-up storms.** About one event every 5 months for the player, plus the family's own moments.
- **Numbers that disagree.** Modifiers and pushes from events show in the same tooltips that add up today;
  the ledger still adds up with the Events lines.
- **A dynasty that dies out with no way on.** A crisis crowns a relative; the game never has a country
  without a ruler where it should have one.
- **Tuning values in code, `Math.random`, visible text outside localization**, as before.
- **A refused command that says nothing.**

## Testing

- **Sim unit tests (7a):** firing odds over many seeds; conditions and cooldowns; weights; province
  choice skips provinces in revolt and those failing the conditions; each effect kind; gamble odds;
  months-of-tax pricing and the floor; timed modifiers start, feed their formula and end; the default
  option for other countries; `answerEvent` and `takeDecision` and their refusals (no such event, option
  not allowed, can't pay, cooldown, conditions); queued events answered in order.
- **Sim unit tests (7b):** death and birth odds over many seeds; reveal at 13 and adulthood at 16;
  primogeniture, sons before daughters, the chosen heir; `nameHeir` costs and the daughter law; regency;
  the succession crisis; the White Mountain's election; marriage offers; each dark option, its costs and
  both gamble outcomes; the 5-year cooldown; regnal numbers.
- **Ledger:** over a year with events and decisions, every month's lines still add up to each stock's
  change.
- **Base-pack tests:** every event, decision and trait loads; every event has English text for every
  option; every dynasty starts with the family above; every country with a ruler has one; trait odds add
  up.
- **UI tests:** the pop-up's effect lines show real amounts; a greyed option says why; the clock can't run
  while an event waits; the Decisions panel's greyed reasons; (7b) the family section's buttons and their
  tooltips; the chronicle.
- **E2E:** (7a) an event fires (through the e2e hook), its pop-up stops the clock, answering it applies
  its effect and lets the clock run; hold a royal festival. (7b) the family shows in the Government panel;
  a child sent to a monastery leaves it.

## Docs to update

- [Leaders and Succession](../../design/07-leaders-succession.md): traits, death, heirs, regency, crisis,
  marriage and the dark options as built; the starting families; no longer Proposed where built.
- [Events and Decisions](../../design/14-events-decisions.md): the event system and the events as built;
  the royal festival; dilemma costs on refusals.
- [Government](../../design/06-government.md): the ruler's and events' stability causes; advisors retire.
- [UI and Controls](../../design/17-ui-controls.md): the event pop-up, the Decisions panel, the family
  section, the chronicle.
- [Factions](../../design/02-factions.md) and [Open Questions](../../design/open-questions.md): the starting
  rulers and federation rulers' names (proposed, renamable).
- [Roadmap](../../design/roadmap.md): Phase 7 built; what moved to later phases.

## Left to the builder

- How events, pending events, modifiers and families are shaped in the state.
- How the e2e hook makes an event fire.
- The pop-up's exact look, and the exact wording of effect lines, as long as amounts are real.
- The name lists' contents beyond the starting families, and the wiki articles' wording.
- The event texts' wording.
