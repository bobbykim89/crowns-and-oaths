# Phase 6: Government (Design)

Date: 2026-12-04. Status: approved by the developer (2026-12-04).
Roadmap: [Phase 6](../../design/roadmap.md). Source docs: [Government](../../design/06-government.md) (tax level,
corruption, stability, advisors, population, rebels), [Resources and Economy](../../design/04-resources-economy.md)
(manpower, luxuries), [Buildings](../../design/05-buildings.md) (patrol office), [UI and Controls](../../design/17-ui-controls.md)
(Government panel, stability map mode). Builds on the merged Phases 1-5.

## Intent

Phase 5 made the provinces produce; Phase 6 gives the country a **mood** and the player **levers** on it.
Stability rises and falls with how the country is run (the tax level, food, luxuries, the treasury), and it
feeds back into tax, production and corruption. When a province's stability falls too low it can revolt and
stop working for its owner. The player steers with the tax level, advisors and the patrol office.

The numbers Phase 5 recorded but gave no effect (food shortage, a negative treasury, luxuries met) now
matter, and the top bar's greyed stability and manpower come alive.

"Readable systems" stays a pillar ([Overview](../../design/00-overview.md#pillars)): stability's tooltip says
where it is, where it is heading and why, and every term links to the wiki.

The developer judges the phase by playing: raise the tax and watch gold rise and stability sink toward its
new target; let food run out and watch a province revolt; lower the tax or feed the country to win it back,
and build patrol offices to keep it from happening again; hire an advisor and see the bonus and the salary.

## Delivery: two PRs

| PR | Branch | What it delivers | What the developer sees |
|---|---|---|---|
| **6a** | `phase-6/stability` | National and local stability, the tax level, stability's effects on tax, production and corruption, revolts, the patrol office, the Stability map mode, the Government panel's stability and tax sections | Stability in the top bar moving toward a target; the tax-level buttons; provinces revolting and recovering; F6 coloring the map |
| **6b** | `phase-6/advisors` | Advisors (hire, fire, salary, yearly candidates), manpower | The Advisors section of the Government panel; Manpower in the top bar |

Each PR goes through the usual workflow (plan, approval, build, review, PR) and is play-testable on its own.

## Decided with the developer (2026-12-04)

- **Revolts take the province** (B): a revolting province pays no tax, produces nothing for its owner and
  can't build, until its stability recovers. Breaking away and fighting rebels arrive with armies (Phase 9).
- **Slaves wait for Phase 12** (faction mechanics), since they come from conquest and feed slave infantry,
  legitimacy and caste rigidity. Until then everyone is free population.
- **Stability walks toward a target** (A): lasting causes set where it is heading; each month it moves a few
  points toward that target; one-off events push it directly.
- **Two PRs**, 6a and 6b, as above.
- Agreed as proposed: the Government panel layout below; the tax level as a command applied at once;
  only the three advisors that do something now (interior, treasury, justice); one per type; 3 candidates
  per type with stats 1-5 from the dice, refreshed every 1 January; salary 1 gold a month per stat point; no
  hiring fee; firing is free; advisors don't age or die until Phase 7; manpower shown in the top bar; the
  Stability map mode (F6) working; the patrol office buildable; local stability = national + the patrol
  office + the province's own food shortfall; tooltips and wiki articles for every new number.
- **Revolts come from mismanagement** (B, after the builder check showed the first numbers made them almost
  impossible): the threshold is 30 local stability, and food bites twice as hard (-20 locally for a province
  fully short, -20 nationally for a month with nothing to eat). High or Very high tax with hungry provinces
  brings revolts within a year or two; a well-fed country at Moderate tax never revolts.

## Approaches

| Approach | Trade-off | Chosen? |
|---|---|---|
| **A target stability walks toward**: target = 50 + lasting causes; it moves up to 2 points a month toward the target; one-off events push it directly | Readable ("46, heading to 40") and keeps the doc's sizes (very high tax -20); two numbers to explain | **Yes** (developer, 2026-12-04) |
| Monthly nudges: each cause adds or takes points every month, drift pulls back toward 50 | Where it settles is wherever nudges balance drift: hard to read; the doc's -20 would have to become about -2 a month | No |
| No memory: stability is always 50 + today's causes | Simplest, but no momentum; switching the tax level is a free trick | No |

| Approach | Trade-off | Chosen? |
|---|---|---|
| **A revolting province leaves its owner's economy** until its stability recovers | A real consequence the player can fight with the levers they have; no new countries mid-game | **Yes** (developer, 2026-12-04) |
| Revolt risk only, nothing rises until Phase 9 | Safest, but only warnings | No |
| The province breaks away into a new rebel country after 6 months | Needs countries created mid-game and gives the player no way to stop it but stability | No |

## Goals

### 6a: stability and revolts

1. **National stability**, 0-100, every country starting at its target (50 with nothing else). Recomputed on
   the 1st of each month (see [Stability](#stability)).
2. **The tax level**, five steps, Moderate at the start for everyone. The player sets theirs with a
   **command** (`setTaxLevel`), applied at once like Build, even while paused. Tax uses it from the next
   day; stability's target uses it at the next month's close.
3. **Stability's effects**: on tax, on every kind of production, and on corruption (see [Effects](#effects)).
4. **Local stability** per owned province = national + its local causes. Shown in the province panel.
5. **Revolts**: rolled monthly in provinces below the threshold; a revolting province leaves its owner's
   economy until its local stability recovers (see [Revolts](#revolts)).
6. **The patrol office** joins the Build list (+20 local stability, upkeep).
7. **The top bar's stability** shows the value and last month's change, with a tooltip of the target and its
   causes, and the one-off pushes.
8. **The Government panel (G)** gains stability (with its tooltip), the tax-level buttons, and the list of
   provinces in revolt (clicking one selects it).
9. **The Stability map mode (F6)** colors land by local stability and marks provinces in revolt.
10. **The province panel** shows local stability (tooltip: national + local causes), the monthly revolt risk,
    and "In revolt" with what it means.
11. **The wiki** gains Stability, Tax level and Revolts articles; Gold and tax, Food, Luxuries and Buildings
    gain what changed.

### 6b: advisors and manpower

1. **Advisors**: chiefs of interior, treasury and justice; one hired per type at most. Each type offers 3
   candidates, rolled with the game's dice on the start date and every 1 January. Hiring and firing are
   **commands**. Salaries are taken daily from gold as their own ledger line.
2. **Their effects**: interior adds to stability's target, treasury to tax, justice cuts corruption (see
   [Advisors](#advisors-6b)).
3. **The Government panel's Advisors section**: each type's advisor (name, stars, bonus, salary, Fire) or its
   candidates (Hire).
4. **Manpower** in the top bar: what the country could draft, with a tooltip.
5. **The wiki** gains Advisors and Manpower articles.

## Rules

All numbers are **tuning values** in data (`content/base/common/`), never in code, and whole numbers of
millionths in the state, as in Phase 5. Values marked *(my call)* fill gaps in the design docs.

### Stability

- **Target** = 50 + the sum of its lasting causes, clamped to 0-100:

  | Cause | Change to the target |
  |---|---|
  | Tax level | Very low +20, Low +10, Moderate 0, High -10, Very high -20, averaged over the days of the month just ended *(my call: switching just before the 1st gains nothing)* |
  | Luxuries | +10 x last month's share of luxury demand met *(my call)* |
  | Negative treasury | -10 while gold is below 0 at the month's close *(my call)* |
  | Chief of interior (6b) | +2 x stat (+2 to +10) |

- **Movement:** on the 1st of each month, national stability moves toward the target by up to **2 points**
  *(my call)*.
- **One-off pushes**, applied after the movement on the same 1st *(my call)*:
  - **Food shortage:** -20 x last month's unmet share of food demand (a month with half the demand unmet is
    -10) (developer, 2026-12-04).
  - **The harvest**, on 1 January: bountiful +5, poor -5, for the harvest just rolled for the new year
    *(my call)*. So on 1 January the order is: close the month (movement, food push), roll the harvests,
    then the harvest push, then revolts.
- The result is clamped to 0-100. The month's record keeps the target, its causes, the movement and the
  pushes, so the tooltip shows exactly how last month's change was made.
- **Starting value:** each country starts at its target on the start date (50: Moderate tax, no luxuries
  record yet, positive treasury).
- Unowned land has no stability.

### Local stability

Local stability = national + local causes, clamped to 0-100, recomputed with national on the 1st:

| Local cause | Change |
|---|---|
| Patrol office | +20 *(the doc's "+20%" read as points, per its own note)* |
| Own food shortfall | -20 x the province's own shortfall share last month (what its farming fell short of what its people ate, as a share of what they ate) (developer, 2026-12-04) |

(Non-core, garrisons and war join in Phase 9.)

### Effects

Stability's modifier = (stability - 50) x 0.4%: +20% at 100, -20% at 0 (the doc's "2% per 5 points", read
as a straight line) *(my call)*. Phase 6 uses **national** stability for the economy and **local** stability
only for revolts *(my call)*.

- **Tax** per province = Phase 5's tax x (1 + tax level) x (1 + stability modifier) (6b: the chief of
  treasury's bonus adds to the building tax bonus). Tax level: Very low -40%, Low -20%, Moderate 0, High
  +20%, Very high +40%.
- **Luxuries met** add a tax bonus: +10% x last month's share met *(my call)*, added to the building tax
  bonus.
- **Production** x (1 + stability modifier): farming, mining, goods from infrastructure, luxuries made, and
  workshops' whole recipe (the minerals they use as well as the goods and equipment they make, so low
  stability wastes nothing). Food eaten, upkeep and salaries are not production. The modifier is applied in
  each province's daily output, so it also reaches construction speed, which reads the province's goods:
  low stability slows building *(my call)*.
- **Corruption** rate x (1 - stability modifier) joins Phase 5's product before the clamp (stability 100:
  x0.8; stability 0: x1.2). (6b: the chief of justice x (1 - 4% x stat).)

### Revolts

- **Risk:** on the 1st, each owned province not in revolt with local stability below **30** rolls a revolt
  with chance **(30 - local) x 0.5%** (15% at 0), with the game's dice, in province order (threshold:
  developer, 2026-12-04; the doc's 30 for unhappy provinces).
- **In revolt**, the province is outside its owner's economy: it pays no tax, produces nothing, its people
  don't eat from the national store, its buildings cost no upkeep, its population doesn't change, it can't
  start a construction, and any construction there pauses. It keeps its owner on the political map.
  *(my call: "outside the economy" rather than a list of exceptions.)*
- **Its local stability while in revolt** keeps the local causes it had when it rose: its own food shortfall
  stays at its last month's value (it makes and eats nothing for its owner, so there is no new value), and
  a patrol office already there keeps its +20. So a revolt is ended by raising **national** stability (the
  tax level, luxuries, food, and in 6b the chief of interior); a patrol office prevents revolts but can't be
  built in one already rising *(my call)*.
- **Recovery:** on the 1st, a province in revolt whose local stability is at or above **30** after that
  month's recompute stops revolting *(my call: recovery has no roll, so the player can plan for it)*.
- A province entering or leaving revolt changes nothing else in Phase 6 (no stability hit to the nation).
  Rebel armies, fighting and breaking away arrive in Phase 9.

### Advisors (6b)

| Advisor | Effect (stat 1-5) |
|---|---|
| Chief of interior | Stability target +2 x stat |
| Chief of treasury | Tax +2% x stat, added to the tax bonus |
| Chief of justice | Corruption x (1 - 4% x stat) |

- **Candidates:** 3 per type, rolled on the start date and each 1 January, replacing unhired candidates.
  Stats from the dice with chances 1: 30%, 2: 30%, 3: 20%, 4: 15%, 5: 5% *(my call)*. Names from a name list
  in the localization files (a given name and a family name).
- **Salary:** 1 gold a month x stat, taken daily as a 30th, as its own gold ledger line ("Advisors").
- **Hire** (command): takes a candidate for an empty post; refused if the post is filled or the candidate is
  gone. **Fire** (command): empties the post at once. No hiring fee.
- Only the player hires in Phase 6; other countries have no advisors until the AI (Phase 13).
- Advisors don't age, retire or die until Phase 7.

### Manpower (6b)

- **Draftable share** = 5% + 1% per 10 stability above 50 (-1% per 10 below), clamped to 1-10%, of the
  country's population (everyone is free until Phase 12). Provinces in revolt don't count.
- **Manpower** = draftable share x population, recomputed monthly with stability. Losses and the 10-year
  refill arrive with recruitment in Phase 9, so in Phase 6 manpower is always its maximum.

### The patrol office

| Building | Where | Limit | Effect | Gold | Goods | Days | Upkeep |
|---|---|---|---|---|---|---|---|
| Patrol office | Any | One | +20 local stability | 80 | 40 | 180 | 0.5 gold a month |

Costs and time are *my call*, in line with the tax office.

## UI

```
Top bar:  … Luxuries 64% | Manpower 12,400 (6b) | Stability 46 −2 | faction meter (grey until Phase 12)

Stability tooltip:                      Government panel (G):
  Stability · −2 last month               GOVERNMENT
  Heading to 40                           Stability 46 (−2 last month)   [tooltip as left]
    Base                    50              Tax level  [Very low] [Low] (Moderate) [High] [Very high]
    Tax level: High        −10                         High: tax +20%, stability target −10
    Luxuries (0% met)       +0            ADVISORS (6b)
  Moved toward target       −2              Chief of treasury  Aldo Venn ★★★  Tax +6%  3 gold/month [Fire]
  Food shortage              0              Chief of interior  — empty —   candidates … [Hire]
  See Stability (link).                   IN REVOLT · 2
                                            Koskenmaa, Drewnowo  (click to select)

Province panel (own or another country's):
  PROVINCE   Population 28,000   Infrastructure 2 / 5 [Raise]
             Stability 38  (tooltip: national 46, own food shortfall −8)
             Revolt risk: none  |  2% a month  |  In revolt: pays and makes nothing until stability reaches 30
```

- The tax-level buttons are one control: the current level pressed; each button's tooltip gives its tax and
  stability effect.
- The Stability map mode colors land provinces from red (0) through yellow (50) to green (100) by local
  stability; provinces in revolt are drawn in a dark red distinct from the scale; unowned land, sea and
  wasteland as in the other modes. It recolors when stability changes (monthly), not every frame.
- The Economy side panel (E) stays empty *(my call; the Phase 5 spec said it would gain the tax rate, but the
  UI doc's Government panel owns tax)*.

## Data

| File | Change | PR |
|---|---|---|
| `common/government.json` (new) | Tax levels, stability causes, movement and pushes, effects, revolt threshold and risk, local causes | 6a |
| `common/buildings.json` | The patrol office, with a new effect kind: local stability | 6a |
| `common/advisors.json` (new) | Advisor types, effects per stat, stat chances, salary per stat, candidates per type | 6b |
| `common/government.json` | Manpower share, per stability step, bounds | 6b |
| `localization/en/*.yaml` | Tax-level names, stability lines, revolt text, panel text, advisor types, advisor names, wiki articles | 6a, 6b |

All checked by Zod with errors that name the file and field (for example a tax level list that isn't five
steps with Moderate at 0, a chance table that doesn't add up to 100, a threshold outside 0-100).

## Non-goals

- **Slaves** and everything that depends on them: Phase 12.
- **Rebel armies, fighting rebels, provinces breaking away**, garrisons and war's effect on stability:
  Phase 9.
- **Rulers, traits (Dissolute, Tyrant), ageing, advisors dying or retiring**: Phase 7.
- **Chiefs of commerce and exterior**: Phase 8, with trade and diplomacy.
- **Festivals, famine and disaster events**: Phase 7.
- **Recruiting with manpower, its losses and refill**: Phase 9.
- **Other countries setting tax or hiring**: Phase 13 (AI). They stay at Moderate tax with no advisors.
- **Non-core penalties**: Phase 9.
- **Save and load**: Phase 14.

## Anti-goals

- **Numbers that disagree.** The top bar, the Government panel, the province panel and the map mode read the
  same state; stability's tooltip adds up to last month's change.
- **A revolt the player can't see coming.** Every province below the threshold shows its risk; the map mode
  shows where.
- **A revolt the player can't end.** Every revolt ends when local stability reaches the threshold, and the
  tax level, luxuries and food (and in 6b the chief of interior) all raise national stability. Patrol
  offices built beforehand keep provinces out of revolt.
- **Tuning values in code, `Math.random`, visible text outside localization**, as in Phase 5.
- **A refused command that says nothing.**

## Testing

- **Sim unit tests:** the target and its causes; movement capped at 2 and stopping at the target; the
  pushes; clamping; local stability; each effect on tax, production and corruption; the tax-level command;
  revolt odds over many seeds; a revolting province's economy (no tax, no food either way, no upkeep, no
  growth, paused construction); recovery; (6b) candidate rolls and refresh, hire and fire refusals,
  salaries in the ledger, each advisor's effect, manpower at several stabilities.
- **Ledger:** over a year with a revolt and (6b) advisors, every month's lines still add up to each stock's
  change.
- **Base-pack tests:** every country starts at 50; no province starts in revolt; the patrol office loads.
- **UI tests:** the stability tooltip adds up; the tax buttons send the command; the province panel's risk
  and revolt text; the map mode's colors; (6b) Hire and Fire.
- **E2E:** set the tax to Very high and watch stability fall over months (6a); hire an advisor and see the
  salary line (6b).

## Docs to update

- [Government](../../design/06-government.md): tax level, stability (target model, causes, effects, local
  stability), revolts as built, advisors and manpower (6b): no longer Proposed where built; slaves moved to
  Phase 12.
- [Resources and Economy](../../design/04-resources-economy.md): luxuries' stability and tax bonus;
  manpower (6b).
- [Buildings](../../design/05-buildings.md): the patrol office as built.
- [UI and Controls](../../design/17-ui-controls.md): stability and manpower in the top bar, the Government
  panel, the Stability map mode.
- [Roadmap](../../design/roadmap.md): Phase 6 built; slaves noted under Phase 12.

## Left to the builder

- How stability's monthly record is shaped, and where local stability is stored or recomputed.
- The exact tooltip lines, as long as they add up.
- The map mode's exact colors.
- The name list's names and size.
- The wiki articles' wording.
