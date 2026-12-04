# Phase 5: Economy and Buildings (Design)

Date: 2026-12-03. Status: draft, builder-checked, awaiting the developer's approval.
Roadmap: [Phase 5](../../design/roadmap.md). Source docs:
[Resources and Economy](../../design/04-resources-economy.md), [Buildings](../../design/05-buildings.md),
[Government](../../design/06-government.md) (tax, corruption, population),
[Map and Provinces](../../design/03-map-and-provinces.md) (terrain and farming),
[UI and Controls](../../design/17-ui-controls.md). Builds on the merged Phases 1-4.

## Intent

The roadmap's Phase 5 is "top-bar resources change with real numbers; build buildings and watch tax, food,
minerals, goods and luxuries flow; behind the scenes, player commands, the first being building." Until now
the game has a world and a clock but nothing happens in it. This phase makes the provinces **produce**: every
country earns and spends every day, the top bar shows the player's real stock and how it changed, and the
player shapes that flow by building in their own provinces.

"Readable systems" is a design pillar ([Overview](../../design/00-overview.md#pillars)): every number the
player sees can be hovered to see how it is made up, and the words in those breakdowns link to wiki articles
that explain the rule.

The developer judges the phase by playing: start the game, watch gold and food move, hover them to see why,
open a province to see what it makes, build a mine or a farm, and watch the numbers change when it finishes.

## Delivery: two PRs

| PR | Branch | What it delivers | What the developer sees |
|---|---|---|---|
| **5a** | `phase-5/economy` | Population and minerals on the map, the daily economy, the harvest, population growth and shrinking, the top bar and its tooltips, the province panel's economy sections | Numbers moving in the top bar; breakdowns on hover; each province's population, output and starting buildings |
| **5b** | `phase-5/buildings` | Commands, building, raising infrastructure, construction time, upkeep | A Build list and a Raise button in their own provinces; the numbers change when a building finishes |

Each PR goes through the usual workflow (plan, approval, build, review, PR). This spec covers both; each
gets its own plan. Both are play-testable on their own.

## Decided with the developer (2026-12-03)

- **Population arrives now**, not in Phase 6, so tax, food demand and luxury demand use the design docs'
  own formulas and nothing is thrown away later.
- **Provinces hold more people than the design doc's numbers assumed** (5x: a plains province starts at
  150,000), and the per-person rates are divided by 5 so the economy keeps the same balance.
- **Population grows and shrinks with food** in this phase: a province that feeds itself grows, people leave
  provinces that can't for provinces with food to spare, and people die when the country runs out (see
  [Population change](#population-change)).
- **Infrastructure adds slots; it never takes one.** Raising it only occupies the province's builders.
- **Only the buildings that work now** can be built: royal palace, tax office, farm, irrigation, fishing
  port, mine, workshop and artisan guild, plus raising infrastructure. Every other building arrives with the
  phase that gives it an effect.
- **The province panel is one scrolling column** (layout A): the province's details, what it makes, its
  buildings, and what can be built.
- **The top bar shows each resource's change over the last calendar month**, updated on the 1st, so it holds
  still at any speed.
- **Luxuries show the share of demand met** (for example 64%), not a stockpile.
- **Manpower and stability stay greyed placeholders** until Phase 6.
- **Words in tooltips link to wiki articles.** A tooltip stays open while the mouse is on it, so its links
  can be clicked.
- **The economy is recalculated from scratch every day** (see Approaches).
- **A command is applied at once**, even while paused (see Approaches).
- **Two PRs**, 5a and 5b, as above.

## Approaches

| Approach | Trade-off | Chosen? |
|---|---|---|
| **Recalculate every province's output every day** and add it into a monthly record | Nothing can go stale; a save needs only stocks, buildings and the record. 291 provinces of simple sums a day is cheap even at speed 5 (10 days a second) | **Yes** (developer, 2026-12-03) |
| Keep each province's daily rate and update it when something changes | Faster, but every new rule must remember to update the rates, and a missed update gives wrong numbers that are hard to spot | No |

| Approach | Trade-off | Chosen? |
|---|---|---|
| **A command is data, checked and applied at once** between days, even while paused; a refusal comes back with its reason | Gold leaves the stock the moment the player clicks Build; the panel can show why a build is refused | **Yes** (developer, 2026-12-03) |
| Queue commands until the next day | Building would feel laggy while paused, for no gain in a single-player game | No |

## Goals

### 5a: the economy runs

1. **Population.** Every land province has a population, starting from the 149 scenario. Sea zones and
   wasteland have none. Unowned land (native lands) has population but produces for no one, and doesn't
   change.
2. **Population change.** On the 1st of each month, every owned province's population grows, shrinks or
   moves by the rules in [Population change](#population-change). The province panel's population tooltip
   shows last month's change and why.
3. **Minerals.** A new `minerals` province feature marks the provinces that can mine. It shows in the
   province panel's features like any other.
4. **Infrastructure and starting buildings.** Every province starts at infrastructure 1 with 4 building
   slots; each level above 1 adds a slot, up to level 5 (8 slots). **Capitals start at infrastructure 5 with
   a royal palace.** Both live in the scenario.
5. **The daily economy.** Every day, for every country, each owned province produces and the country's
   stocks change, by the rules in [Rules](#rules). Countries are processed in a fixed order, so the same
   seed always gives the same game.
6. **The harvest.** On 1 January (including the start date) each country rolls its harvest for the year
   with the game's dice: bountiful +20% (20%), normal (65%), poor -20% (15%).
7. **The monthly record.** Each country keeps what each resource gained and lost this month, line by line
   (tax, corruption, farming, eaten and so on). On the 1st the month just ended becomes **last month**.
8. **The top bar** shows the player's (the scenario's default country's) real stocks and last month's
   change. In the first month, before any month has ended, it shows this month so far, and the tooltip says
   so. Manpower and stability stay greyed placeholders. Luxuries show last month's share of demand met.
9. **Tooltips.** Hovering a top-bar resource shows its breakdown from the monthly record (see the mockup
   in [UI](#ui)). Game terms in a tooltip link to their wiki article; clicking one opens the wiki there.
10. **The province panel** gains, for land provinces: **Province** (population, infrastructure level),
   **Produces per month** (the province's output at today's rate, times 30), and **Buildings** (what is
   built, with "x of y slots"). The numbers have breakdown tooltips. Other countries' provinces show the
   same, read-only.
11. **The wiki** gains an Economy topic with articles on population, gold and tax, food, minerals and goods,
    luxuries, infrastructure and buildings, linked from the tooltips.

### 5b: building

1. **Commands.** The sim gains `applyCommand(state, rules, country, command)`, which returns the new state
   or a refusal with a reason. Phase 5 has two commands: **build** (a building in a province) and **raise
   infrastructure** (in a province). All later player actions use the same path.
2. **Building.** In their own provinces, the player sees a **Build** list of every building in
   [the list](#buildings), each with its gold cost, goods cost and build time. A building the province can't
   take stays listed, greyed, with the reason (for example "needs a shore"). The Build button is greyed when
   the command would be refused (not enough gold, slots full, already building here); its tooltip says why.
3. **Paying.** Gold and goods leave the national stock the moment the command is applied. A build can't
   start without enough of both.
4. **Construction.** One construction at a time per province, whether a building or an infrastructure
   level. Its speed depends on the province's own goods output (see [Rules](#construction)). The Buildings
   section shows the construction with a progress bar and the days left at today's speed.
5. **Raising infrastructure.** A **Raise** button next to the infrastructure level, with the cost from
   [Buildings](../../design/05-buildings.md#infrastructure): 50 gold x the new level plus 20 goods x the new
   level, 6 months at base speed. It opens one more slot when it finishes.
6. **Upkeep.** Each tax office costs 0.5 gold a month, taken daily. Production buildings and the royal
   palace cost nothing to keep.
7. **The wiki's building list** comes from the data, through a `{table:buildings}` placeholder, so the wiki
   always shows the real costs.

## Rules

All numbers here are **tuning values**: they live in data (`content/base/common/`), never in code, and come
from the design docs' proposed values unless marked *(my call)*.

### Whole numbers *(my call, settling [Tech and Workflow](../../design/18-tech-workflow.md))*

The tech doc leaves fixed-point to this spec. Every game quantity (stocks, daily amounts, the monthly record,
construction progress) is a **whole number of millionths**. Thousandths would lose 1-3% on the smallest
daily amounts (a 4,000-person desert province pays about 0.0133 gold a day). Percentages in the data are
whole percents. Each formula step that divides rounds to the nearest millionth, halves away from zero, in
the order the formulas below are written, so results are the same on every machine and in a later Rust
port. The largest stock that stays exact is about 9 billion of a resource, far beyond any real game.

On screen, numbers are rounded for display only. A tooltip rounds its lines so they add up to the total it
shows (the largest-remainder method), so the lines never visibly disagree with the total.

IDs stay text IDs in Phase 5; the tech doc's "numbers for IDs" waits for the Rust port it is meant for.

### Population *(the starting numbers are my call)*

The starting population of each land province is set by a one-off rule and written into the scenario, then
edited by hand like owners and names. The developer asked for 5x the first draft's numbers (2026-12-03).
The rule, before rounding to the nearest 1,000:

| Terrain | Base | | Modifier | Times |
|---|---|---|---|---|
| Plains | 150,000 | | River | x1.5 |
| Hills | 100,000 | | Cold | x0.7 |
| Forest | 75,000 | | Tropical | x1.2 |
| Marsh, jungle | 60,000 | | Capital | x2 |
| Mountains | 40,000 | | | |
| Desert | 20,000 | | | |

A capital on river plains starts near 450,000; the whole world comes to about 45 million (the first draft's
estimate of 30 million undercounted the river plains). The per-person
rates below are the design docs' proposed rates divided by 5, so the economy keeps the balance they were
tuned for.

This puts a plain province's food demand roughly level with its farming at infrastructure 1, so a country
is close to self-sufficient, shore provinces (farming -30%) run a little short, and fishing ports and farms
matter.

### Population change

Applied on the 1st of each month to every owned province, from the month just ended, as yearly rates divided
by 12 *(the exact shares are my call, tuning)*. Population is a whole number of people; each change rounds
to the nearest person.

- **A province's own food balance** = what its own farming made last month minus what its people ate. Food
  stays one national store; this balance decides only where people grow and go.
- **Growth:** a province whose own farming covered what its people ate grows +1% a year, plus up to +0.5%
  more with a surplus: +0.5% x (surplus / what it ate), capped at +0.5% (a province that grows twice what it
  eats gets the full bonus). This is the growth rate in
  [Government](../../design/06-government.md#population).
- **Moving away:** a province whose farming fell short loses up to 2% a year: 2% x (shortfall / what it ate).
  Those people move to the same country's provinces that had a surplus, shared out by the size of each
  surplus. If no province in the country had a surplus, they stay.
- **Deaths:** in a month when the national store ran out, nobody grows, and every province of the country
  loses up to 2% a year: 2% x the month's unmet share of demand. Moving away still happens.
- Slaves, war, famine events and stability join these rules in Phases 6, 7 and 9.

### Gold

- **Tax** per province per month = population / 5,000 x 0.1 gold, times (1 + tax bonuses): tax office +20%,
  royal palace +20% (capital). Taken daily as a 30th of the monthly amount.
- **Corruption** takes a share of each province's tax: 20% x (1 - 0.10 tax office) x (1 - 0.50 royal palace)
  x (1 - 0.10 per infrastructure level above 1), clamped to 0-90% (the multiplicative formula in
  [Government](../../design/06-government.md#corruption)). Advisors, traits and stability join in Phase 6.
- **Upkeep** (5b) and **construction costs** (5b) are the expenses. Gold may go negative through upkeep; its
  penalties arrive with stability (Phase 6). A build can't be paid for with gold the country doesn't have.

### Food

- **Farming** per province per day = (2 + infrastructure level) x (1 + terrain modifier) x (1 + building
  bonuses) x harvest, plus flat bonuses. The terrain modifier is the main terrain plus every feature, added
  together and capped to -100%..+100% ([Map and Provinces](../../design/03-map-and-provinces.md#terrain-and-farming)):
  plains 0, hills -15, forest -30, mountains -30, desert -100, jungle -40, marsh -20, river +50, cold -30,
  tropical +40, shore -30, minerals 0.
- **Eaten:** every 50,000 people eat 1 food a day. (Soldiers arrive in Phase 9.)
- **Stored:** at most 6 months of demand (180 days x daily demand) *(180 days is my call)*. Food over the cap
  is lost, as its own line ("spoiled").
- **Shortage:** the stock can't go below 0. The unmet share of demand is recorded and shown in the
  tooltip. Its effects (stability, military) arrive in Phases 6 and 9.

### Minerals, equipment and goods

- **Minerals** per province per day = infrastructure level x (1 + mine bonuses) + 5 per mine, only in
  provinces with the `minerals` feature.
- **Goods:** +1 a day per infrastructure level in every province, plus workshops.
- **Workshops** each take 5 minerals a day from the national stock and make 5 goods and 5 equipment. If
  minerals run short, every workshop's output drops by the same share. Equipment piles up until armies need
  it (Phase 9).

### Luxuries

- Every 50,000 people want 0.5 luxuries a day. Artisan guilds make 5 a day each.
- Luxuries are not stockpiled: each day's supply meets that day's demand, and the month's share met
  (capped at 100%) is what the top bar shows. Its stability and tax bonus arrive in Phase 6; variety and
  foreign luxuries with trade (Phase 8).

### Buildings

Effects are from [Buildings](../../design/05-buildings.md#building-list); costs and times are *my call*
(tuning). "Bonus" percentages of the same kind add together before they multiply.

| Building | Where | Limit | Effect | Gold | Goods | Days |
|---|---|---|---|---|---|---|
| Royal palace | Capital | One | +20% tax, -50% corruption | 200 | 100 | 365 |
| Tax office | Any | One | +20% tax, -10% corruption; 0.5 gold a month upkeep | 100 | 50 | 180 |
| Farm | Not desert, not shore | Stackable | +50% food (+30% in mountains) | 50 | 40 | 120 |
| Irrigation | River | One | +50% food | 80 | 60 | 180 |
| Fishing port | Shore | One | +5 food a day, +30% food | 60 | 40 | 120 |
| Mine | Minerals | Stackable | +5 minerals a day, +50% minerals (+70% in mountains) | 60 | 40 | 150 |
| Workshop | Any | Stackable | 5 minerals into 5 goods and 5 equipment a day | 80 | 60 | 180 |
| Artisan guild | Any | One | +5 luxuries a day | 100 | 60 | 240 |

- The farm's "-20% output in mountain provinces" and the mine's "+20% in mountain provinces" are read as
  changes to the building's own bonus (+30% and +70%) *(my call)*. The flat +5 is unchanged.
- **Flat amounts are added after the percentages** (developer, 2026-12-03): a mine's or fishing port's +5
  is never multiplied by its own or any other bonus, nor by the harvest. Each extra mine adds about the same,
  so a building's worth is easy to read; the percentage grows in weight as infrastructure rises. A mountain
  province at infrastructure 1 makes 6.7 minerals a day with one mine and 12.4 with two.
- Every building, the royal palace included, uses a slot.
- A building's definition (where, limit, effects, costs, upkeep) is data in `common/buildings.json`, so a
  content change needs no code change. The effect kinds are a fixed set the schema knows: tax bonus,
  corruption cut, food bonus, food per day, minerals bonus, minerals per day, workshop, luxuries per day,
  upkeep.

### Construction

- Progress per day = (1 + the province's goods per day / 10) / base days. The building is finished when
  progress reaches 1 ([Buildings](../../design/05-buildings.md#construction)). A province at infrastructure 1
  with no workshop builds at 1.1x; at infrastructure 5, 1.5x.
- Raising infrastructure takes no building slot; when it finishes, it adds one. It does occupy the
  province's builders: while infrastructure is being raised nothing else is built there, and the other way
  round. It builds at the
  same speed rule, with a base of 180 days.
- Only the player's country builds in Phase 5. Other countries keep their starting buildings until the AI
  (Phase 13).

### Starting stocks *(my call)*

Every country starts with 100 gold, 100 goods, 0 minerals, 0 equipment, and half its food cap (3 months of
demand).

## UI

The mockups the developer picked from (2026-12-03) are the reference: layout A for the province panel, and the
top bar with gold and food tooltips. In words:

```
Top bar:  Gold 142 +8.2 | Food 1,210 −24 | Minerals 380 +95 | Equipment 40 +150 | Goods 520 +210 |
          Luxuries 64% | Manpower 0 (grey) | Stability 50 (grey) | the faction meter (grey)

Gold tooltip:                       Province panel (Koskenmaa, layout A):
  Gold · +8.2 last month              Koskenmaa
  Tax (24 provinces)     +15.2        Mountains · Cold · Minerals · Owner: Seirone
    lost to corruption    −3.0        PROVINCE        Population 28,000   Infrastructure 2/5 [Raise]
  Building upkeep (8)     −4.0        PRODUCES PER MONTH   Gold +0.15  Food +36 (eats 55) ...
  Tax comes from free population.     BUILDINGS · 3 OF 5 SLOTS   Mine, Tax office,
  See Gold and tax (link).              Workshop (building, 112 days left) [progress bar]
                                      BUILD   Mine 60 gold · 40 goods · 150 days [Build]
                                              Farm (grey: not on a shore) ...
```

- Top-bar changes are colored up (green) and down (red). Numbers use the language's number format (thousands
  separators), through the localization layer.
- **Tooltips** are a new component, not the browser's `title`: they show after a short delay, stay open while
  the mouse is over the number or the tooltip itself, and close when it leaves both. Buttons keep their
  existing name-and-hotkey tooltips.
- A link in a tooltip opens the wiki side panel at that article (the same as following a link in the wiki).
- The Economy side panel (E) stays empty in Phase 5 *(my call)*: the top-bar tooltips carry the breakdown,
  and the panel gains the tax rate with Phase 6.

## Data

| File | Change | PR |
|---|---|---|
| `common/terrain.json` | Each terrain and feature gains its farming modifier; a new `minerals` feature | 5a |
| `common/economy.json` (new) | Tax, corruption, eating, storage, harvest, luxury demand, population change rates and starting stocks | 5a |
| `common/buildings.json` (new) | The eight buildings above and the infrastructure costs | 5a (effects), used by 5b (costs) |
| `map/provinces.json` | `minerals` added to the chosen provinces' features | 5a |
| `scenarios/149/scenario.json` | `population` (province → number), `infrastructure` (province → level; absent means 1), `buildings` (province → building IDs) | 5a |
| `localization/en/*.yaml` | Building names, resource-line names, refusal reasons, tooltip text, wiki articles | 5a, 5b |

- **Which provinces have minerals** *(my call)*: every land mountain province and about a third of the hill
  provinces, chosen once and then edited by hand like the rest of the map.
- The population numbers and minerals are written once by a throwaway script that is not committed: the map
  stays edited by hand (AGENTS.md).
- All new data is checked by Zod with errors that name the file and the field: a population that isn't a
  positive whole number, an infrastructure level outside 1-5, a building that doesn't exist or can't stand in
  that province, more buildings than slots, a scenario population for a sea zone.

## Non-goals

- **Slaves**, tax level, stability and its effects, advisors, and war's effect on population: Phase 6
  and Phase 9. Famine events: Phase 7.
- **Cores.** Every owned province counts as a core; the non-core tax penalty arrives with conquest (Phase 9).
- **Food for soldiers and equipment use:** Phase 9. **Trade income, foreign luxuries, luxury variety, the
  merchant guild and trading port:** Phase 8. **Research and the university:** Phase 11. **Coal:** Phase 12.
- **The other nine buildings** (barrack, stable, merchant guild, trading port, university, patrol office,
  fortress, shipyard, military port).
- **Building upgrades** through research: Phase 11.
- **Cancelling or demolishing** a building or a construction.
- **Domestic trade** shipping goods to a province that is building.
- **Famine and other events:** Phase 7.
- **Other countries building:** they produce, but don't build until the AI (Phase 13).
- **Save and load:** Phase 14. The state stays plain data so it can be saved then.
- **The Economy side panel's content.**

## Anti-goals

- **Numbers that disagree.** The top bar, its tooltip, and the province panel read the same record and the
  same rules; a tooltip's lines always add up to the number it explains.
- **Tuning values in code.** Every number above is data.
- **A game that differs between runs.** No `Math.random`; the harvest uses the game's dice; countries and
  provinces are processed in a fixed order.
- **A slow game at speed 5.** A day of economy for every country stays well under a millisecond's share of a
  frame on the developer's machine.
- **Visible text outside the localization files.**
- **A building button that silently does nothing.** A refused command always says why.

## Testing

- **Sim unit tests** with small hand-made rules: tax and corruption for each building combination, farming
  with stacked modifiers and the cap, eating and shortage, storage cap and spoilage, the harvest roll's
  odds over many seeds, workshops with too few minerals, the month rollover, population growth, moving
  away (shared by surplus, staying when nothing has a surplus) and deaths, construction speed, every command
  refusal.
- **Base-pack tests** pin the real data: every land province has a population and sea zones none; every
  capital starts at infrastructure 5 with a royal palace; the minerals count; every building in the
  scenario can stand where it is.
- **UI tests:** the top bar shows a known stock and change; a tooltip's lines and link; the province panel's
  sections; the Build list's greyed reasons (5b).
- **E2E:** gold and food change after a month runs; the gold tooltip opens and its link opens the wiki (5a);
  building a mine pays for it, finishes, and raises the province's minerals (5b).

## Docs to update

- [Resources and Economy](../../design/04-resources-economy.md), [Buildings](../../design/05-buildings.md),
  [Government](../../design/06-government.md) (population and its growth, moving away and deaths; tax;
  corruption; the 5x population and per-person rates): the values this phase uses stop
  being "Proposed"; record the calls marked *(my call)* above, also as decided.
- [Map and Provinces](../../design/03-map-and-provinces.md): the `minerals` feature and population in the
  scenario.
- [UI and Controls](../../design/17-ui-controls.md): the top bar with real values, tooltips with wiki links,
  the province panel's sections, Build and Raise.
- [Roadmap](../../design/roadmap.md): Phase 5 built.
- `AGENTS.md`: adding a province now also needs its population in the scenario.

## Left to the builder

- How the state is shaped (per-province and per-country records), and how the UI reads it each day.
- The exact lines of each tooltip, as long as they add up and cover the sources in [Rules](#rules).
- The tooltip's delay and look; the wiki articles' wording.
- How the throwaway script picks the third of hill provinces with minerals (any fixed choice).
