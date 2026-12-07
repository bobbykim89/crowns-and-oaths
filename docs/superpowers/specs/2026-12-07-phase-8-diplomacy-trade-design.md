# Phase 8: Diplomacy and Trade (Design)

Date: 2026-12-07. Status: awaiting the developer's approval.
Roadmap: [Phase 8](../../design/roadmap.md). Source docs: [Diplomacy](../../design/08-diplomacy.md) (diplomatic
power, relationships, actions), [Trade](../../design/09-trade.md) (routes, merchants, trade relationship,
income), [Factions](../../design/02-factions.md#starting-relations) (starting relations),
[Resources and Economy](../../design/04-resources-economy.md#luxury-goods) (luxuries), [Buildings](../../design/05-buildings.md)
(merchant guild, trading port), [Government](../../design/06-government.md) (chiefs of commerce and exterior),
[UI and Controls](../../design/17-ui-controls.md) (the F and T panels, the F3 and F5 map modes). Builds on the
merged Phases 1-7.

## Intent

Until now the kingdom has lived alone: it taxes, builds, keeps its people calm and passes its crown. Phase 8
puts it among its neighbours. The player learns who likes them and who doesn't, spends a slow-filling pool
of diplomatic power to change that, signs pacts with friends, embargoes rivals, and sends merchants out to
earn tariffs and bring home what the kingdom lacks: food for the hungry, goods for building, and foreign
luxuries that calm the people.

Wars arrive in Phase 9 and the AI in Phase 13, so this phase builds the **standing** between countries that
those phases will act on: the relationships, the treaties and the routes. Pacts and alliances can be signed
and broken now; what they do in a war arrives with the war.

"Readable systems" stays a pillar ([Overview](../../design/00-overview.md#pillars)): every proposal says
whether the other country will accept and why, every route says what it moves and earns, and every new term
links to the wiki.

The developer judges the phase by playing: watch relationships with neighbours, improve one until an
alliance is possible and see it accepted; be refused by an empire and read why; embargo a rival; open a
route, watch its trade relationship grow and its income show in the gold tooltip; buy foreign luxuries and
see stability rise.

## Delivery: two PRs

| PR | Branch | What it delivers | What the developer sees |
|---|---|---|---|
| **8a** | `phase-8/diplomacy` | Diplomatic power, relationships between every pair of countries with their drift, improve and damage, embassies, pacts, customs unions, alliances, embargoes, breaking treaties, the acceptance rule, the Chief of Exterior, the Diplomacy panel (F), the Relationship map mode (F5) | Diplomatic power in the top bar; the Diplomacy panel listing every country; proposals accepted or refused with reasons; the map colored by how others feel |
| **8b** | `phase-8/trade` | Merchants, the Merchant guild and Trading port, international and domestic routes, the trade relationship, tariffs, foreign luxuries, the Chief of Commerce, the Trade panel (T), the Trade routes map mode (F3) | The Trade panel with routes and their income; new gold, food, goods and luxury lines in the tooltips; route lines on the map |

Each PR goes through the usual workflow (plan, approval, build, review, PR) and is play-testable on its own.
8b uses 8a's relationships, customs unions and embargoes.

## Decided with the developer (2026-12-07)

- **Acceptance:** before the AI, other countries answer proposals by a **visible acceptance rule**: a few
  readable factors added up, shown in the proposal's tooltip ("Will accept (+12)" / "Won't accept (−8)")
  with each factor's share. Phase 13's AI reuses the same rule. Chosen over "always yes once the
  requirement is met".
- **Two PRs:** 8a diplomacy, then 8b trade.
- **Diplomacy as played back** (agreed): diplomatic power 100 cap, 0.5 a day, with the trait, advisor and
  embassy modifiers; relationships 0-100 for every pair, starting from the faction table and drifting 1 a
  month back to it; improve and damage as ongoing actions; the treaty requirements from the Diplomacy doc;
  treaties that act in war wait for Phase 9; a customs union breaks below 50; breaking a treaty costs −30
  with the partner and −5 with everyone; the Northern Federation works as a standing defensive pact and
  customs union among its members; other countries never propose until Phase 13.
- **Trade as played back** (agreed): a route carries one good one way, bought or sold for gold, no
  bartering; the buyer pays the good's value and both sides earn a 10% tariff; the Merchant guild (2
  merchants) and Trading port (1 merchant); land routes need a land path through countries that aren't
  hostile, sea routes a trading port at each end; the trade relationship from 20, growing per merchant;
  domestic routes give +5% tax and help construction; acceptance is relationship 30+ and no embargo;
  foreign luxuries count 1.5x and each different kind adds +1%; capacity sized against real flows (below).
- **Royal marriages between countries** (deferred from Phase 7): a **Royal marriage treaty** that raises the
  pair's baseline while both rulers reign; no one moves between families.

## Approaches

| Approach | Trade-off | Chosen? |
|---|---|---|
| **A visible acceptance rule**: factors in data, summed, shown in the tooltip | The player learns the rules by reading them; Phase 13 reuses the rule | **Yes** (developer) |
| Always yes once the requirement is met | Simplest; alliances become a checklist, and Phase 13 has to invent the rule anyway | No |

| Approach | Trade-off | Chosen? |
|---|---|---|
| **Routes buy or sell one good for gold** | One kind of route, easy to read; two routes do what a barter does | **Yes** (agreed) |
| Barter routes (good for good) as well | Closer to the Trade doc's wording, but a second kind of route with its own pricing and UI | No |

| Approach | Trade-off | Chosen? |
|---|---|---|
| **Capacity in gold's worth** ("a merchant moves up to 15 gold of goods a month") | One number works for food (hundreds a month) and goods (tens a month) alike | **Yes** *(my call)* |
| Capacity in units, as in the Trade doc (10 a month per merchant) | 10 food a month is nothing next to a food gap of 100; one number can't fit every good | No |

## Goals

### 8a: diplomacy

1. **Diplomatic power** for every country, with its refill and modifiers, shown in the top bar with a
   tooltip of its causes.
2. **Relationships** between every pair of countries, starting from the scenario and drifting back to it.
3. **Improve and damage relationship**: ongoing actions, started and stopped by **command**.
4. **Treaties**: embassy, non-aggression pact, defensive pact, customs union, alliance, royal marriage; proposed by
   **command**, accepted or refused by the acceptance rule; broken by **command** with the penalties.
5. **Embargo**: by **command**, with its requirement; lifted by command.
6. **The Northern Federation** as standing treaties among its members.
7. **The Chief of Exterior** joins the advisors; trait diplomacy effects take hold.
8. **The Diplomacy panel (F)** and **the Relationship map mode (F5)**.
9. **The wiki** gains Diplomacy, Relationships and Treaties articles; Advisors and Rulers and traits gain
   what changed.

### 8b: trade

1. **Merchants** from the new **Merchant guild** and **Trading port** buildings.
2. **International routes**: buy or sell food, consumer goods, minerals, equipment or luxuries with one
   partner, opened by **command**, over land or sea.
3. **The trade relationship** of each route: growth, decline when stopped, and its effect on capacity.
4. **Money**: the price paid, tariffs for both sides, the cost of opening a route, all as ledger lines.
5. **Domestic routes** with the tax stimulus and the construction help.
6. **Foreign luxuries** in the luxury demand, with variety.
7. **Embargoes** cut routes; **customs unions** speed their growth.
8. **The Chief of Commerce** joins the advisors; trait trade effects take hold.
9. **Starting trade buildings** in the scenario so partners can trade (see [Scenario](#scenario-8b)).
10. **The Trade panel (T)** and **the Trade routes map mode (F3)**.
11. **The wiki** gains Trade, Trade routes and Merchants articles; Buildings, Luxuries and Gold and tax gain
    what changed.

## Rules

All numbers are **tuning values** in data (`content/base/common/`), never in code, and whole numbers of
millionths in the state, as in Phases 5-7. Values marked *(my call)* fill gaps in the design docs. As in
Phase 7, game rules take their data as arguments and use the game's dice, never `Math.random`; every player
action is a **command** that applies at once, even while paused, and a refused command always says why.

### Diplomatic power (8a)

- Every country has diplomatic power from 0 to a **cap of 100**. It refills **0.5 a day**, times
  (1 + the sum of its modifiers): the ruler's trait (Negotiator +20%, Reserved −20%, Tyrant −20%; nothing
  during a regency), the Chief of Exterior (+4% x stat), and **+5% for each embassy** the country has open.
- It starts at **50** *(my call)*. Every country gains it; only the player spends it until Phase 13.
- Costs are paid when the action happens. An action the player can't afford is greyed with "Not enough
  diplomatic power".
- The top bar shows it ("Diplomacy 64/100"); its tooltip lists the daily refill and its causes, and what the
  running improve or damage actions take each day.

### Relationships (8a)

- Every **pair** of countries has one relationship from **0 to 100**, the same seen from both sides.
- Each pair has a **baseline**: its starting value (see [Starting relations](#starting-relations-8a)).
- On the **1st of each month**, a pair with no improve or damage action running moves **1 toward its
  baseline** (not past it).
- **Improve relationship** (player to a target): costs **0.5 diplomatic power a day** and adds **+0.25 a
  day** until the relationship reaches 100, the player stops it, or diplomatic power runs out (then it stops
  by itself, and the Diplomacy panel shows it stopped). **Damage relationship** is the same, lowering it,
  until 0. Any number can run at once; one per target, not both. *(my call: one per target.)*
- Treaty breaks and events move relationships away from the baseline; the drift brings them back. Only a
  royal marriage changes the baseline, while it lasts.
- The relationship's tooltip shows the value, the baseline, the drift ("Drifting back to 50: −1 a month"),
  and the action running.

### Starting relations (8a)

From [Factions](../../design/02-factions.md#starting-relations): **friendly 70, neutral 50, hostile 20**.
"Northern Federation" means Seirone, the Dagorians (`dagoria`), the White Mountain, Ipiron and Sarga; "Kush"
means the 12 Kush kingdoms. A pair takes its two factions' attitude from the table. Where the table doesn't
say *(my call)*:

- The Black Forest and Eccitia take the attitudes the other rows give them (the table is symmetric), and are
  neutral to each other.
- The Steppe and the Archipelago Natives are neutral to everyone.
- Kush kingdoms are neutral to each other (50): their web of alliances and rivalries waits for the Kush
  phase (12) and the AI.
- Inside the Federation: Seirone and the Dagorians 75; Ipiron and Sarga 70 with Seirone and 55 with the
  White Mountain; the White Mountain 60 with Seirone; every other member pair 70.

The starting values live in the scenario (`scenarios/149/relations.json`), by faction and by pair, so a
scenario can change them without code.

### Treaties (8a)

| Treaty | Needs (hard) | DP cost | Effect in Phase 8 |
|---|---|---|---|
| **Embassy** | — | 30 | +5% diplomatic power a day for its owner; one-time actions with that country cost 25% less (not the daily cost of improving or damaging) *(my call)*. One-sided: the player's embassy with Leon is not Leon's with the player. |
| **Non-aggression pact** | Embassy | 20 | Lasts **4 years**, then ends; can be renewed. No war between them (Phase 9). |
| **Defensive pact** | Embassy | 30 | Joins the other's defensive wars (Phase 9). |
| **Customs union** | Embassy | 30 | Routes between them grow faster (8b). **Breaks by itself** when the relationship falls below **50**, with no penalty *(my call)*. |
| **Alliance** | Embassy | 50 | Called to wars (Phase 9). |
| **Royal marriage** | Embassy; both countries have a dynasty and neither is an order | 20 | **+15 to the pair's baseline** while both rulers who made it reign, so the drift holds the relationship higher. **Ends by itself** when either crown passes, with no penalty; the player hears of it in the coronation notice. No one moves between the families *(developer, 2026-12-07)*. |
| **Embargo** | Relationship **below 30** | 10 | One-sided, no acceptance. Cuts trade (8b). Lifted by command for free. |

- The Diplomacy doc's relationship thresholds (embassy and NAP over 50, defensive pact and customs union
  over 60, alliance over 80) are **the main factor of acceptance** rather than a hard block, so a proposal a
  little short can still be accepted with other factors in its favour. The embassy requirement and the
  embargo's "below 30" are hard. A royal marriage uses the defensive pact's threshold (60) *(my call)*.
- **Proposing** a treaty is a command; the target answers at once by the acceptance rule. An accepted
  proposal costs its diplomatic power and takes effect; a refused one costs nothing and the button stays,
  greyed with "Won't accept" and the reasons.
- **Breaking** a non-aggression pact, defensive pact, customs union, alliance or royal marriage is a command: **−30**
  relationship with the partner and **−5** with every other country. Mercia's cheaper breaking is for when
  Mercia is playable. Closing an embassy is free and gives back nothing *(my call)*. The automatic end of a
  pact at 4 years and a customs union breaking below 50 are not breaks.
- **Treaties are two-sided** except embassies and embargoes. Pacts, unions and alliances need an embassy
  with the target on the proposer's side only *(my call)*.
- **A notice** tells the player when a non-aggression pact ends and when a customs union breaks by itself,
  as Phase 7's one-button pop-ups *(my call)*.

### The acceptance rule (8a)

The target accepts when the **sum of the factors is 0 or more**. Factors *(tuning values, my call)*:

| Factor | Value |
|---|---|
| Relationship over the treaty's threshold | relationship − threshold (72 for an alliance: −8) |
| Starting attitude toward the proposer | friendly +10, neutral 0, hostile −20 (Federation members are friendly to each other) |
| The proposer has an embassy with them | +5 |
| They already have an embassy with the proposer | +5 |
| Fellow Federation members | +20 |
| Alliance with an **empire** (Aidmir, Muberk; the Kush Empire later) | −50 |
| Alliances the target already has | −10 each |
| Embargoed by the proposer | −100 |

The tooltip lists the non-zero factors and the total ("Won't accept (−8)"). The factors live in
`common/diplomacy.json`; the kinds of factor are code, their values data.

### The Northern Federation (8a)

Its members count as having a defensive pact and a customs union with each other, always: they show in the
Diplomacy panel as "Federation" and can't be broken or proposed. Embassies between members are open at the
start. The yearly council and federation-wide pacts wait for the Federation phase.

### Merchants and buildings (8b)

| Building | Where | Merchants | Bonus | Cost, days, upkeep *(my call)* |
|---|---|---|---|---|
| **Merchant guild** | Capital only, one | 2 | +20% trade income, +20% trade-relationship growth | 100 gold, 50 goods, 180 days; 0.5 gold a month |
| **Trading port** | Shore, one per province | 1 | Enables sea routes from that province | 80 gold, 40 goods, 150 days; 0.5 gold a month |

- A country's **merchants** are the sum of its buildings'. Each merchant works on one route at a time; a
  route has 1 or more. Removing a building that frees merchants takes them off the newest routes first.
- The research bonuses of the Buildings doc wait for Phase 11.

### Routes (8b)

- **An international route** joins the player to one partner and carries **one good one way**: the player
  **buys** or **sells** food, consumer goods, minerals, equipment or luxuries. Opening it costs **1 month of
  tax** (never less than 10 gold), as Phase 7 prices gold *(my call; the Trade doc's 25 is about Seirone's
  month)*. Two routes with the same partner can carry different goods, or the same good both ways.
- **Reaching the partner:**
  - **By land**: a path of land provinces from the player's land to the partner's, passing only through
    provinces of the two countries, of countries whose relationship with the player is **30 or more**, or of
    no one. Wasteland and sea block it. A route over land needs no building but merchants.
  - **By sea**: a **trading port** in each country, on the same body of water: sea zones connected to each
    other *(my call)*. Raids and convoys wait for the Navy phase (10). On the 149 map Seirone's coast is a
    small northern sea (5 zones) apart from the ocean (45 zones), so by sea it reaches only the Federation and
    Eccitia; its trade with Leon and the Kush goes overland, through Dagoria, the Black Forest and Muberk.
  - When a route can go either way it goes by land. When it can no longer go either way (relations fall, a
    port is lost), it **stops**.
- **Acceptance**: the partner accepts when the relationship is **30 or more** and neither has embargoed the
  other. A route whose partner would no longer accept **stops** (and declines); it resumes by itself when
  they would again *(my call)*.
- **Stopping** a route is a command; so is resuming it. A stopped route keeps its merchants and declines.
  **Closing** a route frees its merchants and ends it; reopening costs again.
- **Capacity**: each merchant on a route moves up to **15 gold's worth a month** at full trade relationship,
  so a route moves capacity x merchants x trade relationship %, spread over the days of the month.
- **What moves** each day is the least of: the day's capacity, what the seller can spare, what the buyer
  wants, and what the buyer's gold can pay.
  - The seller spares: **food** above 60 days of its demand; **consumer goods, minerals and equipment**
    whatever is in store; **luxuries** what it makes that day.
  - A partner **wants** *(developer, 2026-12-07: partners buy what they need, while they can pay)*: **food**
    up to 90 days of its demand in store; **luxuries** up to its unmet demand that day; **consumer goods,
    minerals and equipment** without limit. The player, buying, wants whatever the route carries.
  - A partner **pays** only from gold above **1 month of its tax** kept in reserve; the player pays from
    any gold above 0. No treasury goes below zero by trade.
  - When a route moves less than its capacity, the Trade panel says why, from the first limit that bit
    ("Leon has all the food it needs", "Rajavanti can't pay", "Not enough gold", "Leon has none to spare").
- **Values** in gold per unit *(tuning values, my call, from what buildings cost and make)*: food 0.05,
  minerals 0.1, equipment 0.2, luxuries 0.1, consumer goods 1.
- **Money**: the buyer pays the value of what moved to the seller. **Both** sides also earn a **tariff** of
  **10%** of that value, raised by the trade bonuses (Merchant guild +20%, Chief of Commerce +4% x stat,
  the Mercantilist trait +15%; nothing during a regency), added together: 10% x (1 + their sum). Partners'
  stocks and gold change too, by the same ledger lines.

At these values Seirone selling its food surplus (about 160 a month) earns about 8 gold plus the tariff, and
buying all its wanted luxuries (about 370 a month) would cost about 37 gold, more than its 26 gold of tax:
luxuries are a choice, not a given.

### Trade relationship (8b)

- A new route starts at **20** (20% of capacity). Each month on the 1st an active route grows **+1** with
  one merchant and **+0.5 for each more**, times (1 + Merchant guild 20% + customs union 50% *(my call)*), up
  to **100**. A stopped route declines **1 a month**, down to 0.
- War dropping it to 0 waits for Phase 9.

### Domestic routes (8b)

- A domestic route sends one merchant's work to one of the player's own provinces. It moves nothing (all
  stocks are national); while active, the province gets **+5% tax** and, while it builds, its construction
  counts the route's daily capacity in consumer goods (gold's worth ÷ the goods value) as extra goods made
  there, for its speed only; nothing is added to the stock *(my call)*. Opening one costs half an international
  route *(my call)*. It has a trade relationship like any route and earns no tariff.

### Foreign luxuries (8b)

- Luxuries bought on routes count **1.5x** toward the month's luxury demand.
- **Variety**: each **different foreign country** luxuries were bought from last month adds **+1 to the
  luxury stability target and +1% to the luxury tax bonus**, scaled by the share of demand met, as Phase
  6a's luxury bonus is, and on top of its caps *(my call: each faction's three kinds are one kind for now;
  the kinds by name wait for the faction phases)*. Domestic luxuries don't count as a kind, so a country
  without trade keeps Phase 6's numbers.
- Luxuries sold leave the seller's own supply.

### Embargoes and treaties in trade (8b)

- An embargo, either way, stops every route between the two countries; lifting it lets them resume.
- A customs union (and the Federation) speeds route growth as above.

### Scenario (8b)

For partners to have anything to trade before the AI builds *(my call)*:

- Every country with a coast starts with **one trading port**: in its capital when the capital is on the
  shore, otherwise in its first shore province in map order.
- **Aidmir, Leon, Mercia, Muberk and the 12 Kush kingdoms** start with an **artisan guild** in the capital,
  so their luxuries can be bought. Seirone starts without one: it can build its own.
- Nobody starts with a Merchant guild or a route.

Seirone's starting farms feed it with some surplus (about 900 food a month for 740 eaten), unlike the
Resources doc's "Seirone must keep food trade routes open". Phase 8 doesn't rebalance it; it goes to the
tuning list in [Open Questions](../../design/open-questions.md).

## UI

```
Top bar:  … Stability 55  Diplomacy 64/100  …

Diplomacy panel (F):                                  Trade panel (T), 8b:
  DIPLOMACY  64/100 (+0.6 a day)                       MERCHANTS 3 of 3 working
  ┌─────────────────────────────────────────┐         ROUTES
  │ Leon        72 ▲  Embassy · Customs union│           Leon    Buy luxuries   2 merchants
  │ Dagoria     75    Federation             │             Trade relationship 34 → 41 gold a month
  │ Mercia      20    Embargo                │             Luxuries +62, Gold −6, Tariff +1   [Stop] [Close]
  │ …                                        │           Kivela  Domestic       1 merchant
  └─────────────────────────────────────────┘             Tax +5%                            [Stop] [Close]
  LEON  Relationship 72 (baseline 70)                   NEW ROUTE  [Partner ▾] [Good ▾] [Buy|Sell] [Open −26]
    [Stop improving]                                      (greyed: "No land or sea path to Gorvana")
    Embassy ✓   [Propose defensive pact]  Will accept (+14)
                [Propose alliance]        Won't accept (−8)
                [Embargo]  (greyed: "Relationship must be below 30")
```

- **The Diplomacy panel (F)** lists every country with the relationship (an arrow while an action runs) and
  its treaties; sorted by relationship, highest first. Selecting one shows its actions; each button's
  tooltip gives the cost and, for a proposal, the acceptance factors; greyed buttons say why.
- **Clicking a foreign province** opens the province panel as now, with the owner's relationship and a link
  that opens the Diplomacy panel on that country *(my call)*.
- **The Relationship map mode (F5)** colors each country by its relationship with the player, red to green,
  the player's own land in its color, unowned land grey; the legend explains the colors.
- **The Trade panel (T)** shows merchants working of total, every route with partner, good, direction,
  merchants, trade relationship, what it moved and earned last month; buttons to stop, resume, close and add
  or remove a merchant; and the new-route row with its greyed reasons.
- **The Trade routes map mode (F3)** draws a line from the player's capital to each partner's capital, solid
  when active and dashed when stopped, and highlights domestic route provinces *(my call)*.
- **Tooltips** of gold, food, minerals, goods, equipment and luxuries gain trade lines ("Trade", "Tariffs",
  "Routes opened"). Every new term links to its wiki article.

## Data

- `common/diplomacy.json` *(8a)*: the diplomatic power cap, refill, start and modifiers; drift; improve and
  damage rates; each treaty's cost, threshold, duration and flags; the acceptance factors; the breaking
  penalties.
- `scenarios/149/relations.json` *(8a)*: factions (lists of countries), the attitude table, the pair
  overrides and the Federation's members.
- `common/advisors.json`: the Chief of Exterior (8a) and the Chief of Commerce (8b).
- `common/traits.json`: the diplomacy (8a) and trade (8b) effects become in force (no longer greyed).
- `common/trade.json` *(8b)*: values per good, capacity per merchant, the tariff, the opening cost in months
  of tax, growth and decline, bonuses, the food reserve days, the foreign luxury weight and the variety bonus.
- `common/buildings.json` *(8b)*: the Merchant guild and Trading port with a `merchants` effect.
- `scenarios/149/scenario.json` *(8b)*: the starting trading ports and artisan guilds.
- The province map gives the simulation each land province's land neighbours and the sea zones it touches,
  for the paths (8b).
- English text in `localization/en/`; Zod schemas in `src/data/content/`; the loader reports unknown
  countries, factions or treaties by name.

## Non-goals

- **War** and everything that acts in it: declaring war, justifying claims, calls to war, defensive pacts
  joining, allies refusing, routes dropping in war, peace terms (Phase 9).
- **Other countries acting**: proposing, improving, breaking, opening routes, embargoing (Phase 13).
- **Raids and convoys** on sea routes (Phase 10).
- **Mercia's Merchant Council**, the Federation's council, Muberk's trade needs (their faction phases).
- **Commerce research** (Phase 11).
- **Luxury kinds by name** (jewelry, coffee, …) as separate goods.
- **A marriage moving a person between families**: the royal marriage treaty is a bond between two
  reigning rulers; their families stay as they are.

## Anti-goals

- A proposal whose answer the player can't predict from its tooltip.
- A route whose money doesn't show, line by line, in the ledgers of both countries.
- A stock or treasury going below zero because of trade.
- Selling as a gold tap: partners buy what they need, not everything a merchant carries.
- Numbers in code; strings the player reads outside localization.

## Testing

- Unit tests in `src/sim/` for every rule above with the test rules: refill and modifiers, drift and its
  skip while an action runs, improve stopping at 100 and when power runs out, each treaty's requirements,
  acceptance factors and totals, breaking penalties, the NAP ending, the customs union breaking, embargoes;
  (8b) paths over land and sea, acceptance, capacity, what moves and its limits, prices and tariffs on both
  sides, growth and decline, domestic routes, foreign luxuries and variety, embargo stopping routes.
- **Ledgers add up**: over a year of routes and diplomacy, every stock's month lines add up to its change,
  for the player and for every partner.
- Data tests: the base pack's starting relations for the pairs named above, the Federation, the starting
  trading ports and artisan guilds.
- View and component tests for the panels, the map modes' colors, the top bar and the tooltips.
- e2e (8a): open the Diplomacy panel, start improving with a country, see power fall and the relationship
  rise; propose an embassy. (8b): open a route and see it in the Trade panel and the gold tooltip.

## Docs to update

08 Diplomacy and 09 Trade ("As built in Phase 8a/8b" with the values), 02 Factions (starting relations as
built), 04 Resources (foreign luxuries, trade lines), 05 Buildings (the two buildings), 06 Government (the two
chiefs), 07 Leaders (trait effects in force), 17 UI (the panels and map modes), open questions (Seirone's
food), the roadmap (Phase 8 built), and the wiki articles listed in the goals.

## Left to the builder

- The state shape: where pairs, treaties, actions and routes live, as long as it is plain data, keyed so a
  pair is found from either side.
- The order of the day: when refill, actions, drift, treaty expiry and routes run, as long as ledgers add up
  and each rule's day (the 1st of the month) holds.
- How the paths are found (a search over land provinces), and caching them per day if needed.
- Colors of the map modes, within the existing palette.
