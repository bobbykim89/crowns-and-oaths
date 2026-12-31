# Phase 18h: equipment upkeep, guilds that use minerals, and richer coal mines

Agreed with the developer on 2026-12-23. It is the eighth PR of
[Phase 18](2026-12-21-phase-18-playtest-revisions-design.md), from the developer's play-test as Seirone.

## Why

The developer's Seirone save (20 July 190) holds resources it has no use for:

- **Minerals:** 644k in stock. Its 38 mines dig about 8,260 a month; its 13 workshops take about 2,340.
- **Equipment:** 250k in stock. Its workshops made about 1,540 last month. Equipment is spent only on
  recruiting, refilling, refits and repairs, so an army that stands still uses none.
- **Coal:** its 11 mines in coal provinces dig about 404 a month, 1.2 a day each after bonuses. Its 32 Battle
  Engines and 22 other regiments want about 513: 79% met. Supplying them fully takes about 14 mines, crowded
  into four provinces. Many of the 38 mines were built chasing coal, which is part of why minerals pile up.

The AI piles up equipment too. In the same save: Steppe 1.8M, Muberk 1.6M, Black Forest 980k, Aidmir 860k.
In a fresh AI game at year 20, Aidmir's workshops make about 4,500 equipment a month against equipped regiments
whose recruit cost is 75, and Himesh has workshops for 1,550 a month with no minerals to work them. The cause:
`dayWorth` in `src/sim/ai-economy.ts` values a workshop's equipment at its full trade value (0.2 gold) however
much the country holds, and counts a workshop's output whether or not there are minerals to make it.

## Goals

- **Equipment is used every month.** Armies need workshops running to stay at full strength, so workshops,
  minerals and the stock all matter.
- **Minerals have a second use.** Mineral-rich countries can turn spare minerals into luxuries.
- **Coal needs about half as many mines.**
- **The AI keeps its armies supplied** and stops building workshops it can't use or doesn't need.

## Non-goals

- Ships paying equipment upkeep. Fleets already spend equipment on repairs and refits (my call: the developer
  spoke of armies).
- Cutting mine output, or a storage cap on any stock. The developer chose to re-measure minerals after this
  phase and decide then.
- Changing what recruiting, refilling, refits or repairs cost.
- Changing which countries burn coal, or what coal does when burned.

## Anti-goals

- **Weakening countries that have no minerals.** A guild without minerals makes exactly what it makes today.
- **An AI army starving from day one.** Aidmir, Muberk and Leon start with equipped regiments and no workshops,
  so every country starts with a stock to carry it until its workshops run.
- **Relaxing an existing soak check to make this pass.** If one fails, the builder stops and asks the developer.

## Constraints

- AGENTS.md rules apply:
  - `src/sim` stays headless and uses no `Math.random`.
  - Tuning values are JSON checked by Zod.
  - Every visible string goes through a localization key named in `src/ui/text-keys.ts`.
  - TDD: watch each test fail first.
- **Saves:** older saves lack the new ledger lines, so they load with them at 0 (`withFieldsAdded` in
  `src/data/saves/save-file.ts`). The developer's save keeps its stocks and draws them down.
- **Speed:** the daily economy step and the yearly-speed tests stay within noise of master.

## Approaches

- **Chosen: one phase.** Upkeep raises the need for workshops, guilds compete with workshops for minerals, and
  the AI balances both, so they are tuned and measured together (the developer).
- **Not chosen: two phases** (upkeep and its AI first, then guilds and coal). The first would measure minerals
  piling up worse than ever, and its soak numbers would be redone once the second landed.
- **Not chosen: coal's data change first as its own PR.** It is the smallest fix, and a separate PR cycle buys
  little.
- **Chosen: equipment upkeep built on coal's pattern.** Each day the armies take what they want from the stock,
  the want and the take are booked, and last month's share met sets this month's strength. Players already know
  it from coal, and the code has the shape in `src/sim/coal.ts` and `economy-day.ts`.

## Equipment upkeep

Decided with the developer: each regiment uses its recruit equipment every month.

- **The amount.** A new class stat `equipmentUpkeep` in `content/base/common/units.json`: base 0, light
  infantry 0, light cavalry 0, auxiliary 5, heavy infantry 15, heavy cavalry 25. That's each class's recruit
  equipment, so it can be tuned apart from it later. A unit can override it in its `stats`, as with other
  stats.
  - The special-unit markup (`special.costPercent`, 20%) applies as it does to the recruit cost, so Battle
    Engines use 30 a month (my call).
- **Who pays (my calls):**
  - Every regiment in an army, at full upkeep whatever its strength, as gold upkeep is charged.
  - Not mercenaries: they pay their gold upkeep with its multiplier, and bring their own gear.
  - Not regiments still training.
  - Rebels pay nothing.
- **Daily, after the workshops:** the day's want is the country's regiments' monthly upkeep ÷ 30 (as building
  upkeep is turned into a day). The armies take it from the stock, as much as there is.
  - The ledger books what was taken on a new equipment line, `upkeep` (≤ 0).
  - It books the want on a new non-stock field, `equipmentWanted`, as `coalWanted` does.
- **The share met** is last month's take ÷ last month's want, capped at 100%. It counts as fully met before
  the first month ends, and in a month with no want.

## The shortage

Decided with the developer: units fight weaker in proportion to what's missing.

- **Strength:** every regiment that pays equipment upkeep (so not mercenaries, my call from the builder check:
  they bring their own gear) fights with its attack and defense
  × (1 − 50% × the share unmet). At 60% met that's 80%; at nothing met, 50%.
  - Tuning: `content/base/common/military.json`, for example `"equipmentShortage": { "strengthAtNonePercent":
    50 }`.
  - Units with no upkeep are untouched.
- **Where:** in `armySums` (`src/sim/battles.ts`), per regiment, beside coal's halving. The two multiply: a
  Battle Engine in a coal shortage with no equipment attacks at 25%.
- **The battle breakdown** shows it, as it shows the coal shortage today: a line naming the strength, when any
  of the army's regiments are weakened.

## Starting stock

- **Each country starts with 24 months of its starting regiments' upkeep in equipment**, on top of
  `economy.json`'s `start.equipment` (0 today). Tuning: `start.equipmentUpkeepMonths: 24`.
  - Aidmir starts with about 150 a month of upkeep (3,600 equipment), Muberk about 215 (5,160) and Leon about
    50 (1,200). Seirone and most others start with none.
- **A country that wakes mid-game gets the same** (my call, from the builder check): 24 months of the upkeep
  of the regiments it wakes with, added to its stock when `wake()` in `src/sim/great-revolts.ts` hands it its
  armies. Muberk's great revolts can hand heavy regiments to the Patriarchs or the Loyalists, who hold no
  equipment and no workshops.

## Artisan guilds use minerals

Decided with the developer: minerals add to a guild's output; they are never required.

- **A guild still makes 5 luxuries a day**, as today.
- **With 5 minerals a day it makes 5 more**, 10 in all. In `buildings.json`, for example
  `"effects": { "luxuriesPerDay": 5, "guild": { "mineralsPerDay": 5, "luxuriesPerDay": 5 } }`.
- **Guilds become stackable**, like workshops, so a mineral-rich country can build several in a province. Each
  still needs its 4,000 middle-class jobs filled.
- **Workshops take their minerals first** (my call: equipment keeps armies in the field; luxuries are a bonus).
  Guilds share what's left the same way workshops share today: every guild works at the same reduced share.
- **The extra luxuries count like any domestic luxuries.** They go through the same production modifiers as a
  guild's base 5 (staffing, stability, faction luxuries, coal's production change), into `luxuriesMade`. Like
  all luxuries they aren't stored, and can be sold on trade routes.
- **The ledger** books guilds' minerals on a new minerals line, `guilds` (≤ 0).
- **Province output** (`src/sim/province-output.ts`) gains the guild recipe beside `workshop`, so the UI and
  the AI read one source.

At the developer's save, Seirone's people want about 82 luxuries a day, so about 16 guilds covering them would
use about 80 minerals a day, about 40% of its spare minerals.

## Coal

Decided with the developer.

- **A mine in a coal province digs 2 coal a day** instead of 1. In `buildings.json`, the mine's `coalPerDay` is
  2. Deep Mining's bonus and stability still apply.
- **Effect:** Seirone's army in the developer's save would need about 7 mines instead of 14. Dagoria and Sarga
  have twice as much to sell.

## The AI

All my calls. The developer leaves how the AI copes to the build, provided it keeps its armies supplied.

- **Upkeep counts as need.** `equipmentWanted` in `ai-economy.ts` (today: waiting refills and repairs) adds
  `ai.economy.equipmentUpkeepMonths` (12) months of upkeep. Below that, `equipmentShort` is true, and
  `equipmentShortWeight` makes workshops worth building, as today.
- **Equipment in surplus is worth nothing.** Above `ai.economy.equipmentSurplusYears` (3) years of upkeep, plus a
  floor so a country with no equipped regiments can still save up to recruit some (the builder sets the floor
  from the soak), a workshop's equipment counts 0 in `dayWorth`. Minerals already work this way
  (`mineralsYears`).
- **A workshop counts only what it can make.** A projected workshop or guild counts its output at the share
  of minerals it would get. Minerals mined, plus a stock spread over `mineralsYears`, against the workshops' and
  guilds' needs after it is built. The builder's call how. Himesh's idle workshops are the case to stop.
- **Recruiting checks equipment upkeep.** An equipped unit is recruited only while the country's equipment
  upkeep after it stays within what its workshops make a month at today's share, plus a drawdown of stock
  above `equipmentUpkeepMonths` of upkeep. The builder sets the drawdown, as `idleGold` does for gold. It works
  beside today's gold-upkeep check, in the same loop.
- **Guilds:** `dayWorth` already values luxuries, and counts minerals at 0 while in surplus; it must count the
  guild recipe once province output carries it.
- **Luxuries beyond what its people want are worth nothing** (my call, from the builder check). Stackable
  guilds remove the one-per-province limit, and `dayWorth` values every luxury at full trade value, the same
  uncapped valuation behind the workshop flood. Guilds and workshops hire from the same middle class, so a guild
  flood would starve workshops of staff. A projected guild counts its luxuries only up to the country's unmet
  want (last month's want less what it made and bought, weighted as the needs are).

## The interface

- **Top bar, equipment tooltip:** upkeep a month, the share met last month, and in a shortage the strength
  equipped regiments fight at. It works like coal's tooltip (`ui.yaml` `coalMet`, `coalShort`).
- **Economy tab:**
  - an equipment line "Upkeep";
  - a minerals line "Artisan guilds";
  - the luxuries made include the guilds' extra.
- **Recruiting:** a unit's equipment upkeep a month shows next to its gold upkeep, where its costs show.
- **Buildings:** the artisan guild's description says it makes 5 luxuries a day, and 5 more with 5 minerals.
- **Battles:** the breakdown line above.

## How it's measured

- **Unit tests:**
  - the upkeep's daily take, booking and share met;
  - mercenaries and training regiments not paying;
  - the strength scaling and its stacking with coal;
  - the starting stock, and a woken country's stock;
  - mercenaries not weakened in a shortage;
  - guilds with full, partial and no minerals, after workshops;
  - stacking guilds;
  - 2 coal per mine;
  - each AI rule: a surplus workshop is worth less than today, an idle workshop isn't built, a guild beyond
    the people's want is worth only its unmet share, a recruit refused on equipment upkeep;
  - the UI lines;
  - loading a save without the new fields.
- **The soak:**
  - **Every existing check passes unrelaxed.**
  - **New check:** an AI country with equipped regiments meets at least 90% of its equipment upkeep in at
    least 90% of months from year 2 on. The builder may set the exact bar from the first run, and reports it.
  - The check counts every AI country with equipped regiments, woken ones included.
  - **Report** per seed, at years 20 and 40, each AI country's equipment and minerals stock, workshops and
    guilds, next to 18g's numbers.
- **The developer's save:** run 10 years from July 190 and report Seirone's and the big AI countries' minerals,
  equipment and coal met, against today's figures above.
- **The re-measure the developer asked for:** if minerals still pile up after this phase, bring the numbers to
  the developer with a proposal (such as a smaller mine bonus). Nothing is cut in this phase.

## Docs

- `docs/design/04-resources-economy.md`: "As built in Phase 18h" for upkeep, guilds and coal.
- `docs/design/10-units.md`: equipment upkeep and the shortage.
- `docs/design/05-buildings.md`: the guild and the mine.
- `docs/design/16-ai.md`: the AI's equipment and mineral rules.
- Wiki:
  - `minerals-and-goods.md`: guilds use minerals, and equipment upkeep;
  - `luxuries.md`: the guild's extra luxuries;
  - `coal.md`: 2 a day;
  - `units.md` and `battles.md`: upkeep and the shortage;
  - `buildings.md`: the guild;
  - `the-ai.md`: a line on supply.
- `docs/design/roadmap.md`: the 18h item in Phase 18's row.

## Left to the builder

- Field and key names, and where the upkeep and guild code lives (a new `src/sim/equipment.ts` beside
  `coal.ts` is the natural place).
- The equipment floor, the recruiting drawdown, and the exact soak bar, each set from measurement and
  reported.
- How the AI projects a new building's mineral share.
- Text wording within the meanings above.
