# Phase 12b: Slaves, Aidmir and Kush Caste Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Aidmir and the Kush kingdoms a slave population, and build on it Aidmir's regional legitimacy
(suppression, pardons, the slave rebellion, Eccitia) and Kush caste rigidity, each with its events.

**Architecture:** Slaves are a province fact (`ProvinceState.slaves`, part of `population`), read by every
country's formulas: tax, manpower and luxuries count free people, production gains slave labor, Slave
Infantry spends slaves. Legitimacy is the first `scope: 'region'` meter: one value per covered region, inputs
worked out per region, band effects reaching that region's provinces (`revolt.risk`), and a trigger raising
the 12a great revolt per region. Caste rigidity is an ordinary country meter whose band slides `production`,
`tax` and `stability.target`, plus a trigger that caps the slave share.

**Tech Stack:** TypeScript, React, Vitest, Playwright, Zod (via `src/data/zod.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-11-phase-12-faction-mechanics-design.md` (Intent; Decided; the shared
machinery; "Rules: slaves, Aidmir and Kush caste (12b)"; UI; Data; Non-goals; Anti-goals; Testing; Names still
open). Builds on 12a, merged as PR #34 (`docs/superpowers/plans/2026-12-11-phase-12a-meters.md` for the
machinery's names).

## Global Constraints

- `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`; rules take
  their data as arguments; randomness only through `src/sim/dice.ts`.
- Every number is a tuning value in `content/base/` (`common/factions.json` unless named), never in code.
  Amounts are `Fixed` (millionths); meter values are Fixed points; people are whole numbers.
- Every string the player reads is a localization key in `content/base/localization/en/` named in
  `src/ui/text-keys.ts`, dormant-country, meter, band, region-row and event texts included.
- Zod: `import { z } from '../zod'`. TDD: each step's test is written and seen to fail before the code.
- **Player only (spec):** only the player's meters move, and only the player's bands give effects (country
  stats and `revolt.risk` alike). Every Aidmir and Kush event carries `isPlayer`. **Slaves are a province
  fact:** the split, its formulas, conquest and the slave stability cause apply to every country.
- **Anti-goals (spec):** a meter that only shows a number; a number a meter changes without its line in the
  tooltip; any other faction's starting gold changing; Aidmir's or a Kush kingdom's starting monthly gold
  moving more than ±10%; a great revolt in a reasonable player's first five years; text in code.
- **Slaves** (spec, plus the developer's 2026-12-12 ruling): slaves are part of `population`. They eat; give
  no manpower; want no luxuries; add slave labor, production × (1 + 0.5 × the province's slave share). Tax
  counts free people plus **the masters' cut: 0.8 of each slave** (tax base = free + 0.8 × slaves). Growth,
  movement and the `population` effect change both parts in proportion. A province passing to a country
  whose faction keeps no slaves frees them all.
- **Starting shares** by region (scenario `slaves`, percent): `aidmir` 15, `aravell` 45, `midland` 35,
  `aidmirian_eccitia` 30, `great_desert` 25; `north_kush` 12, `white_kush` 14, `central_kush` 10, `west_kush` 12,
  `southern_kush` 8, each Kush province then capped at its owner's rigidity × 0.2%. Applied to owned provinces
  only. Aidmir's national share at the start is 28.8%.
- **Conquest** (a province taken in a peace): Aidmir enslaves 30% of its free people; a Kush kingdom
  rigidity × 0.2%.
- **Slave Infantry** costs 1,000 slaves (one regiment's soldiers, `rules.military.regimentSize`) from the
  recruiting province instead of manpower; lost regiments return none; a cancelled order returns them to that
  province if its owner still holds it.
- **Aidmir's stability:** −1 per whole 5% of its national slave share above 30% (cause "Slaves").
- **Legitimacy**, regional, 0–100, every region where Aidmir owns a province except `aidmir`. Start 60,
  `aidmirian_eccitia` 55; a region gained later (new or retaken) starts at 30 on the next 1st. Drift −0.5;
  `slaveShare` −0.5 while the region's share is above 40%; `suppression` +2 (an idle army of the player's
  with no Slave Infantry stands in one of the region's provinces on the 1st; each such army loses 1% of its
  soldiers and the region's slaves 1%); Slave Infantry −2 in its region at the order; Pardon +5. Bands: from
  0 `revolt.risk` 10% → 0% (sliding: (20 − L) × 0.5% a month); from 20 none; from 50 none.
- **Slave rebellion:** at 0, a great revolt of the region's provinces; breaks away after 1 month, or 6 if an
  army of Aidmir's stands in the region when the month is up. Aravell → `free_aravell`, Midland →
  `free_midland` (both new dormant countries), Great Desert → unowned, `aidmirian_eccitia` → the existing
  `eccitia`. Beaten or broken away, the region's legitimacy resets to 30.
- **Eccitian Legionaries** can be hired only while `aidmirian_eccitia`'s legitimacy is 50 or more.
- **Caste rigidity**, country, 0–100, start per kingdom (scenario `meters`, 40–80), no drift. One band from 0:
  production +0% → +20%, tax +20% → +0%, stability +10 → −10, sliding over the whole range. When it falls,
  each of the country's provinces holds at most rigidity × 0.2% slaves; the rest are freed.

## Decisions this plan makes (for the developer to check)

1. **The masters' cut (developer, 2026-12-12)**, as Global Constraints: tax base = free + 0.8 × slaves. With
   the shares above Aidmir's first-month gold falls about 8%; the base-pack test pins ±10%. ("+1% tax per 1% of
   slaves" at 40% shares would still have cost about 11%, so the rule is written as a share of each slave.)
2. **`population` stays the province's whole people**; `slaves` is how many of them are slaves. Every reader
   that means "everyone" (food, rebels, the capital's weight, the map) is unchanged; tax, manpower and luxuries
   switch to free people.
3. **Slave labor scales everything `worked` scales** (farming, minerals, infrastructure goods, workshops,
   luxuries), beside stability and the ruler; the spec names farms, mines and workshops.
4. **Regional meter state:** `MeterState.regions` holds each covered region's value; `value` is kept equal to
   the lowest (the meter's `max` with none), so 12a's country-level reads (the top bar, conditions without a
   region) see the worst region. Regions are synced on the 1st, before the step: one no longer held is
   dropped, a new one starts at 30.
5. **Band effects of a regional meter reach only that region's provinces**, through one new stat,
   `revolt.risk`, read by `rollRevolts`. A province risen that way **stays risen while its region is below
   20**, unless its rebels are beaten (as today); otherwise it would recover the next 1st with no
   consequence.
6. **Suppression's costs** run after the month's step as part of the `suppression` input (a registry of input
   costs beside `METER_INPUTS`). Several armies in one region: +2 once, each army loses 1%, the slaves 1% once.
   Mercenaries count as non-slave regiments.
7. **The slave rebellion is a trigger** (`slaveRebellion`, one great-revolt cause per region in data). Its
   1-month wait grows to 6 if, on the day the month is up, any army of the country (in battle or not) stands in
   one of the region's provinces. **Beaten, the region resets to 30** (the spec names only the breakaway
   reset; without one the region at 0 would rise again the next 1st).
8. **Causes may name an existing country** (`eccitia`) as well as a dormant one: 12a's load check "not a
   dormant country" becomes "an unknown country". `wake` already skips the dynasty for a government `none`.
9. **New event tools:** condition `slaveShare` (`atLeast`/`below`; a province event's province, else the
   country), condition `inRegion` (a province event's province in one of the regions); effect `slaves`
   (`percent` of the slaves: negative frees, positive brings that many more; a province event's province, else
   each of the country's provinces); `meter` conditions and effects take an optional `region` (a province event
   defaults to its province's region; a country event moving a regional meter must name one, a load error
   otherwise); `claim` may name a faction: a claim on each country of it bordering the claimant.
10. **Moved, not copied:** the existing `freemen` event moves from `kingdom.json` to `events/aidmir.json` with
    `isPlayer` added; its id and text keys stay. Aidmir's "Mercian raiders on the coast" is the existing
    `pirate_invasion` (every player's), so no new event.
11. **Names:** `free_aravell` ("Free Aravell") and `free_midland` ("Free Midland") ship as placeholders
    (government `kingdom`, roster `minor`, culture `northern` for Aravell and, for the Midland, the culture
    `docs/design/01-world-and-lore.md` gives its people if one exists, else `aidmir`).
12. **The Legitimacy map mode is F7**, the next free key after F6; a player with no regional meter sees every
    province grey in it.
13. **Unit gates are data** (`gate: { meter, region, atLeast }` on a unit), with the refusal text
    `unit.<id>.gated` ("Eccitia's loyalty is too low"); 12c's federation cavalry reuses it.

## Review Focus

1. **A province changing hands:** an Aidmir province ceded to Seirone, or broken away to Free Aravell, then
   taken back by Aidmir in a peace. Expected: its slaves are freed on the way out (population unchanged) and
   30% of its free people enslaved on the way back. Test in Task 2.
2. **Cancelling Slave Infantry after the province is gone:** ordered in Villeas, Villeas lost in a breakaway,
   the order cancelled. Expected: gold and equipment refunded, the slaves not (no owner to return them to),
   nothing thrown. Test in Task 2.
3. **A region taken mid-month:** Aidmir conquers a Seirone province on the 10th. Expected: until the 1st no
   legitimacy exists there (its conditions fail, its effects and Slave Infantry's −2 do nothing, its rows don't
   show); on the 1st it starts at 30 and moves from the next. Test in Task 3.
4. **A slave rebellion at its month's end with Aidmir's army fighting the rebels there:** expected: the army
   counts as standing in the region, the wait becomes 6 months, and the revolt is not broken away mid-battle.
   Beaten, the region is at 30 and no second rebellion starts the next 1st. Test in Task 4.
5. **Suppression edge cases:** an army with one Slave Infantry regiment, an army marching through on the 1st,
   two armies in one region, an army at sea. Expected: only the idle, slave-free army ashore counts; two give
   +2 once, each loses 1%, the slaves 1% once. Test in Task 4.

---

### Task 1: Free and slave population

**Files:**
- Create: `src/sim/slaves.ts`, `src/sim/slaves.test.ts`
- Modify: `src/sim/economy-state.ts` (`ProvinceState.slaves`, `newGame`'s provinces), `src/sim/game.ts`
  (`GameRules.start.slaves`), `src/sim/faction-rules.ts` (`SlaveRules` in `FactionRules.slaves`),
  `src/sim/province-output.ts` (tax base, labor), `src/sim/manpower.ts` (`draftablePeople`),
  `src/sim/month.ts` (growth in proportion), `src/sim/event-effects.ts` (`population` effect in proportion),
  `src/data/content/schemas.ts` (scenario `slaves`), `src/data/content/faction-content.ts` (`slaves` section and
  checks), `src/data/content/load-content.ts`, `content/base/common/factions.json`,
  `content/base/scenarios/149/scenario.json`, `src/ui/economy-view.ts` (population, gold and food lines),
  localization, text keys, `src/sim/test-rules.ts`
- Test: `slaves.test.ts`, `province-output.test.ts`, `manpower.test.ts`, `month.test.ts`,
  `event-effects.test.ts`, `faction-content.test.ts`, `economy-view.test.ts`

**Interfaces:**
- Produces:
  - `ProvinceState.slaves: number` (0 ≤ slaves < population).
  - `interface SlaveRules { factions: readonly string[]; mastersTax: Fixed; labor: Fixed; conquest: readonly
    SlaveConquest[]; stability: readonly { faction: string; above: Fixed; step: Fixed; points: Fixed }[] }`,
    `type SlaveConquest = { faction: string; share: Fixed } | { faction: string; meter: string; perPoint: Fixed }`
    as `FactionRules.slaves` (Task 2 reads `conquest` and `stability`).
  - `keepsSlaves(rules, country: string | null): boolean`; `freePeople(here: ProvinceState): number`;
    `slaveShare(here: ProvinceState): Fixed`; `countrySlaveShare(state, rules, country): Fixed` (over its owned
    provinces); `withPopulation(here, population: number): ProvinceState` (slaves scaled in proportion, rounded
    half up, never ≥ the new population); `taxPeople(rules, here): number` (free + mastersTax × slaves, rounded).
  - `ProvinceOutput.farmingParts.slaves` and `ProvinceOutput.labor: Fixed` (the labor ratio applied).
  - `GameRules.start.slaves: Readonly<Record<string, Fixed>>` (region → share).
  - Test helper `withSlaves(state, province, slaves): GameState` in `test-rules.ts`.

- [ ] **Step 1: Write the failing tests:**
  - `slaves.test.ts`: "withPopulation keeps the slave share": 100,000 with 30,000 slaves grown to 101,000 → 30,300;
    shrunk to 1 → 0 slaves. "freePeople and slaveShare": 70,000 and 30%. "taxPeople counts 0.8 of each
    slave": 70,000 + 24,000.
  - `province-output.test.ts`: "slaves pay tax only through their masters' cut": a province of 100,000 with
    30,000 slaves pays 94% of the tax it paid with none; "slave labor adds half the slave share to production":
    with 30% slaves, farming, minerals and goods are × (1 + mod + ruler + 0.15) and `farmingParts.slaves` is the
    difference, the parts still summing to `farming`; "food counts everyone": `eaten` unchanged; "luxuries
    wanted count free people only".
  - `manpower.test.ts`: "slaves give no manpower": draftable people drop by the slaves.
  - `month.test.ts`: "growth and movement keep each province's slave share".
  - `event-effects.test.ts`: "a population effect keeps the slave share".
  - `faction-content.test.ts`: "the base pack's slaves load": `factions: ['aidmir','kush']`, `mastersTax` 0.8,
    `labor` 0.5; the 149 scenario gives Villeas (Aravell) 45% of its people as slaves, an Aidmir home province
    15%, a Seirone province 0; "slaves' mistakes are reported": an unknown faction in `slaves.factions`, an
    unknown region in the scenario's `slaves`, a share outside 0–100.
  - `economy-view.test.ts`: the population line reads "1,000,000 (Slaves 450,000 · 45%)"; the gold tooltip has
    the note "Slaves pay through their masters: 80% each"; the food tooltip has the row "Slave labor".
- [ ] **Step 2: Run; expected: FAIL.**
  Run: `pnpm vitest run src/sim/slaves.test.ts src/sim/province-output.test.ts src/sim/manpower.test.ts src/sim/month.test.ts src/sim/event-effects.test.ts src/data/content/faction-content.test.ts src/ui/economy-view.test.ts`
- [ ] **Step 3: Implement.** `newGame` sets `slaves = round(population × share(region))` for each owned land
  province whose owner `keepsSlaves`; unowned land and everyone else get 0 (the Kush cap joins in Task 5).
  `provinceOutput`: `monthlyTax` from `taxPeople`; `worked` gains `+ labor` where `labor = mul(rules.factions.
  slaves.labor, slaveShare(here))`; `luxuriesWanted` from `freePeople`. `month.ts` and the `population` effect go
  through `withPopulation`. Data: `factions.json` gains `"slaves": { "factions": ["aidmir","kush"],
  "mastersTaxPercent": 80, "laborPercent": 50, "conquest": [], "stability": [] }`; `scenario.json` gains `"slaves"`
  with Global Constraints' shares.
- [ ] **Step 4: Run; expected: PASS.** Then `pnpm test`; a 12a base-pack test that pinned a country's exact
  first-month gold (`every faction's starting gold is unchanged`) is narrowed to the countries with no slaves
  here and gets its ±10% form in Task 7.
- [ ] **Step 5: Commit** `feat(slaves): free and slave population, the masters' cut and slave labor`

### Task 2: Slave Infantry, conquest and the slave share's weight

**Files:**
- Modify: `src/sim/military-rules.ts` (`UnitRules.fromSlaves`), `src/sim/military.ts` (`recruitCost`,
  `recruitProblem`), `src/sim/military-commands.ts` (pay and refund slaves), `src/sim/peace.ts` (enslave on
  conquest), `src/sim/ownership.ts` (`cedeProvince` frees), `src/sim/slaves.ts` (`enslave`, `freeSlaves`,
  `slaveStability`), `src/sim/stability.ts` (cause `slaves`), `src/sim/economy-state.ts`
  (`StabilityRecord.causes.slaves`), `src/data/content/schemas.ts` (units: `fromSlaves`),
  `content/base/common/units.json`, `factions.json` (`conquest`, `stability`), `src/ui/military-view.ts` (the
  slave cost), `src/ui/stability-view.ts` (or where stability causes render), localization, text keys
- Test: `military.test.ts`, `peace.test.ts`, `ownership.test.ts`,
  `stability.test.ts`, `slaves.test.ts`, the military and stability view tests

**Interfaces:**
- Consumes: Task 1's `SlaveRules`, `keepsSlaves`, `freePeople`, `countrySlaveShare`.
- Produces:
  - `UnitRules.fromSlaves: boolean`; `recruitCost(rules, unit)` gains `slaves: number` (regiment size in people
    for a `fromSlaves` unit, manpower then 0).
  - `enslave(state, rules, province, share: Fixed): GameState` (that share of its free people become slaves);
    `freeSlaves(state, province, share: Fixed): GameState` (that share of its slaves become free; `ONE` frees
    all); `conquestShare(state, rules, country): Fixed` (0 for a faction with no `conquest` entry; a `meter` entry
    reads `meterValue` × `perPoint`, frozen values included).
  - `slaveStability(state, rules, country): Fixed` (−points × ⌊(share − above) ÷ step⌋, 0 at or below `above`).
  - Refusal `ui.military.refusal.slaves` ("Not enough slaves here").

- [ ] **Step 1: Write the failing tests:**
  - `military.test.ts`: "Slave Infantry costs a regiment of slaves, not manpower": cost `{ manpower: 0, slaves:
    1000 }`; "it can't be recruited without 1,000 slaves there" (999 → `ui.military.refusal.slaves`, the pool
    full).
  - `military.test.ts` (commands): "recruiting takes the slaves from the province (its population too)";
    "cancelling returns them to the province while its owner holds it" and "returns none once it is lost"
    (Review Focus 2); "a lost Slave Infantry regiment returns nothing".
  - `peace.test.ts`: "Aidmir enslaves 30% of a conquered province's free people"; "a Kush kingdom enslaves
    rigidity × 0.2%" (rigidity 60 → 12%); "a country whose faction keeps none enslaves nobody".
  - `ownership.test.ts`: "a province ceded to a country that keeps no slaves frees them" and, with `peace.test.ts`,
    Review Focus 1's round trip.
  - `stability.test.ts`: "Aidmir's slave share above 30% weighs on its target": 34.9% → 0, 35% → −1, 50% → −4,
    the cause `slaves`; "Kush pays nothing for its slaves" (a Kush test country at 50% → 0).
  - The views: the recruit row shows "1,000 slaves" for Slave Infantry; the stability tooltip has "Slaves −4".
- [ ] **Step 2: Run; expected: FAIL.**
- [ ] **Step 3: Implement.** `payRecruit`/`refundCost` carry `slaves`, taken from and returned to the
  province with `withSlaves`-style arithmetic (population and slaves together); `makePeace` calls `enslave` with
  the taker's `conquestShare` after each `cedeProvince`; `cedeProvince` frees every slave when the new owner
  doesn't `keepsSlaves` (unowned land included). Data: `slave_infantry` gets `"fromSlaves": true`;
  `factions.json`'s `slaves.conquest` `[{ "faction": "aidmir", "percent": 30 }]` (Task 5 adds the Kush entry
  with its meter; a `meter` entry naming a meter its faction lacks is a load error) and `slaves.stability`
  `[{ "faction": "aidmir", "abovePercent": 30, "stepPercent": 5, "points": -1 }]`. The Kush conquest test here
  uses test rules that give a test faction a rigidity meter.
- [ ] **Step 4: Run; expected: PASS.** Then `pnpm test`.
- [ ] **Step 5: Commit** `feat(slaves): Slave Infantry from slaves, conquest enslaves, and Aidmir feels its slave share`

### Task 3: Regional meters

**Files:**
- Modify: `src/sim/faction-rules.ts` (`MeterRules.scope`, `regional`; `MeterState.regions`), `src/sim/meters.ts`
  (per-region values, causes and step; `provinceFactionLines`, `moveMeter`), `src/sim/event-rules.ts`,
  `src/sim/event-effects.ts` (`region` on the meter condition and effect; `slaveShare`, `inRegion`, `slaves`;
  `claim` on a faction), `src/sim/stability.ts` (`rollRevolts` reads `revolt.risk`; the hold),
  `src/data/content/faction-content.ts`, `src/data/content/event-schemas.ts`, `src/data/content/event-content.ts`,
  `src/ui/faction-view.ts`, `src/ui/FactionPanel.tsx`, `src/ui/event-view.ts`, `src/ui/economy-view.ts` (the
  province's stability tooltip line), localization, text keys
- Test: `meters.test.ts`, `event-effects.test.ts`, `stability.test.ts`, `faction-content.test.ts`,
  `event-content.test.ts`, `faction-view.test.ts`, `FactionPanel.test.tsx`, `event-view.test.ts`

**Interfaces:**
- Consumes: Task 1's `slaveShare`, `freeSlaves`, `enslave`; 12a's meters and events.
- Produces:
  - `MeterRules.scope: 'country' | 'region'`; `MeterRules.regional: { except: readonly string[]; starts:
    Readonly<Record<string, Fixed>>; regained: Fixed } | null`; `MeterState.regions?: Readonly<Record<string,
    Fixed>>`.
  - `FACTION_STATS` gains `'revolt.risk': 'percent'` (a regional meter's, per province), `'production': 'percent'`
    and `'tax': 'percent'` (Task 5 hooks those two).
  - `MeterInput` gains `{ kind: 'slaveShare'; above: Fixed; amount: Fixed }` and `{ kind: 'suppression'; amount:
    Fixed; losses: Fixed }` (its formula in Task 4); `METER_INPUTS` formulas gain a last parameter `region: string
    | null`; `METER_INPUT_COSTS: Partial<Record<MeterInput['kind'], (state, rules, country, input, region) =>
    GameState>>`, run after the step.
  - `meterValue(state, rules, country, meter, region?: string | null)` (a regional meter without a region: its
    lowest); `meterRegions(state, rules, country, meter): readonly string[]` (the covered regions now held);
    `meterCauses(state, rules, country, meter, region?: string | null)`.
  - `moveMeter(state, rules, country, meter, amount: Fixed, region: string | null): GameState`: the player's
    only, clamped, a missing region does nothing; then the meter's `slaveCap` triggers (Task 5) at once.
    Effects and Slave Infantry's −2 go through it.
  - `provinceFactionLines(state, rules, province, stat): { meter: string; amount: Fixed }[]` and
    `provinceFactionBonus(...)`: the owner's (the player's) regional meters' band effects at the province's
    region.
  - Conditions `{ kind: 'meter'; …; region?: string }`, `{ kind: 'slaveShare'; atLeast?: Fixed; below?: Fixed }`,
    `{ kind: 'inRegion'; in: readonly string[] }`; effects `{ kind: 'meter'; …; region?: string }`,
    `{ kind: 'slaves'; share: Fixed }`; `claim.on` may be a faction.
  - `MeterView.regions: { region: string; name: string; value: string; change: string | null; causes: string[];
    band: string }[] | null`; the top bar names the lowest region ("Legitimacy: Aravell 34 (−1)").

- [ ] **Step 1: Write the failing tests** (test rules: north given a regional test meter over regions `r1`, `r2`,
  except `home`, start 60, `r2` 55, regained 30, drift −0.5, bands from 0 `revolt.risk` 10%→0, 20, 50):
  - `meters.test.ts`: "a regional meter holds one value per covered region, its value the lowest";
    "each region moves by its own causes on the 1st"; "slaveShare drains a region above its share only";
    "a region no longer held is dropped and a new one starts at 30 on the 1st" (Review Focus 3, with
    `meterValue` null for the new region until then); "only the player's regions move".
  - `meters.test.ts`: "a regional band reaches only its region's provinces": `provinceFactionBonus` for `revolt.
    risk` at 12 → 4%, at 20 → 0, in `home` → 0, for a non-player → 0.
  - `stability.test.ts`: "legitimacy below 20 adds to a province's revolt risk" (seeded dice: a province at
    full local stability rolls and can rise); "a province risen by it stays risen while its region is below
    20, and recovers once it is not".
  - `event-effects.test.ts`: "a meter condition and effect take the province event's region"; "a country event's
    regional effect names its region"; "a region not held: the condition fails and the effect does nothing";
    "slaveShare reads the province or the country"; "inRegion"; "slaves frees or adds a share" (−10% of 30,000 →
    27,000 slaves, population unchanged; +10% → 33,000 slaves, population +3,000); "a claim on a faction claims
    each bordering country of it".
  - `faction-content.test.ts`: a regional meter's unknown region in `except` or `starts`, and a regional meter's
    `revolt.risk` on a country meter, are load errors. `event-content.test.ts`: a country event's regional meter
    effect without `region` is a load error; an unknown region in `inRegion` too.
  - `faction-view.test.ts`: a regional meter has one row per region (name, value, change, causes, band) and the
    top bar reads "Legitimacy: R2 55"; `FactionPanel.test.tsx` shows the rows. `event-view.test.ts`: lines
    "Legitimacy in Aravell −5", "Frees 10% of the slaves", "10% more slaves", "Claims on bordering Kush
    kingdoms".
  - `economy-view.test.ts`: a province at legitimacy 12 shows "Legitimacy 12: revolt risk +4%" in its stability
    tooltip.
- [ ] **Step 2: Run; expected: FAIL.**
- [ ] **Step 3: Implement.** `startingFactions` fills a regional meter's `regions` from the provinces each
  country owns at the start. `metersMonth`: sync regions, then for a regional meter step each region by its own
  causes and clamp, set `value` to the lowest, then run `METER_INPUT_COSTS` and triggers per region (triggers
  receive the region; country meters pass null). `factionLines`/`factionBonus` skip regional meters.
  `rollRevolts`: risk = `revoltRisk(local)` + `provinceFactionBonus(province, 'revolt.risk')`; a province draws a
  die when either is above 0; the hold of Decision 5 joins `held`.
- [ ] **Step 4: Run; expected: PASS.** Then `pnpm test` (12a's meter tests keep passing: country meters are
  `scope: 'country'`, the default).
- [ ] **Step 5: Commit** `feat(factions): regional meters, with their bands reaching their provinces`

### Task 4: Aidmir's legitimacy, suppression, the slave rebellion and Eccitia

**Files:**
- Create: `src/sim/legitimacy.ts`, `src/sim/legitimacy.test.ts`
- Modify: `content/base/common/factions.json` (Aidmir's `legitimacy`; the four causes), `src/sim/meters.ts`
  (`suppression` formula and cost; `slaveRebellion` trigger), `src/sim/faction-rules.ts` (`GreatRevoltRules.
  garrisonWaitMonths`, `reset.region`; `MeterTrigger` `slaveRebellion`), `src/sim/great-revolts.ts`
  (`garrisoned`, the regional reset), `src/sim/military-commands.ts` (Slave Infantry −2; the gate in
  `mercenaryProblem`), `src/sim/military.ts` (the gate in `recruitProblem`), `src/sim/military-rules.ts`
  (`UnitRules.gate`), `src/data/content/schemas.ts` (units `gate`), `src/data/content/faction-content.ts` (causes
  may name any known country), `content/base/common/units.json`, `content/base/common/countries.json`
  (`free_aravell`, `free_midland`), localization (`countries`, `units`, `ui`), text keys
- Test: `legitimacy.test.ts`, `great-revolts.test.ts`, `meters.test.ts`, `military.test.ts`,
  `faction-content.test.ts`

**Interfaces:**
- Consumes: Task 3's regional machinery and `moveMeter`; 12a's `startGreatRevolt`, `greatRevoltDay`, `wake`.
- Produces:
  - `suppressors(state, rules, country, region): readonly Army[]`: the country's armies ashore in one of the
    region's provinces with an empty path, not retreating, no regiment `fromSlaves`.
  - `MeterTrigger` `{ kind: 'slaveRebellion'; atMost: Fixed; causes: Readonly<Record<string, string>> }` (region →
    cause), firing per region; `GreatRevoltRules.garrisonWaitMonths: number | null`; `GreatRevolt.garrisoned?:
    true`; `GreatRevoltRules.reset: { meter; value; region?: string } | null`.
  - `UnitRules.gate: { meter: string; region: string | null; atLeast: Fixed } | null`; `unitGateProblem(state,
    rules, country, unit): Refusal | null` (the country has the meter and it is below `atLeast`: refusal
    `unit.<id>.gated`; a country without the meter passes).

- [ ] **Step 1: Write the failing tests:**
  - `faction-content.test.ts`: "Aidmir's legitimacy loads": regional, except `['aidmir']`, start 60,
    `aidmirian_eccitia` 55, regained 30, drift −0.5, inputs `slaveShare` (above 40%, −0.5) and `suppression` (+2,
    losses 1%), the three bands, the trigger naming `aidmir_aravell_rising`, `aidmir_midland_rising`,
    `aidmir_desert_rising`, `aidmir_eccitia_rising` (wait 1, garrison 6, reset 30 in their region; to
    `free_aravell`, `free_midland`, null, `eccitia`); `free_aravell` and `free_midland` dormant; a new game as
    Aidmir has regions `aidmirian_eccitia` 55, `aravell` 60, `great_desert` 60, `midland` 60 and no `aidmir`.
  - `legitimacy.test.ts`: "Aravell, at 45% slaves, falls 1 a month with no lever"; "an idle army with no Slave
    Infantry in a region gives +2 and costs it 1% of its soldiers and the region 1% of its slaves" and Review
    Focus 5's cases; "Slave Infantry recruited in Aravell costs Aravell 2 at once".
  - `great-revolts.test.ts`: "a region at 0 rises as a slave rebellion, once"; "unanswered for a month, it breaks
    away to its country, which wakes"; "with an army in the region when the month is up it waits 6 months"
    (Review Focus 4, the army in battle there); "beaten, the region is at 30 and doesn't rise again the next 1st";
    "Eccitia's goes to the existing Free Tribes"; "the Great Desert's becomes unowned land, its slaves freed".
  - `military.test.ts` (commands): "Eccitian Legionaries can't be hired below 50 in Eccitia" (`unit.
    eccitian_legionary.gated`) and can at 50; "a country without the meter isn't gated".
- [ ] **Step 2: Run; expected: FAIL.**
- [ ] **Step 3: Implement and write the data.** The `slaveRebellion` trigger calls `startGreatRevolt` with
  every province the country owns in the region. In `greatRevoltDay`, on the day `since + waitMonths` is reached
  a revolt whose cause has `garrisonWaitMonths` and an army of the country in one of its provinces' regions
  becomes `garrisoned` and waits `since + garrisonWaitMonths`. `eccitian_legionary` gets `"gate": { "meter":
  "legitimacy", "region": "aidmirian_eccitia", "atLeast": 50 }`. The dormant countries per Decision 11.
  Localization in `factions.yaml`: `meter.legitimacy.name` "Legitimacy", bands "Rebellious", "Restless",
  "Loyal"; `greatRevolt.<cause>.name` for the four causes ("The Aravell slave rebellion", …); the input
  causes "Slave share" and "Suppression" beside 12a's in `faction-view.ts`'s `CAUSE_TEXT`.
- [ ] **Step 4: Run; expected: PASS.** Then `pnpm test`.
- [ ] **Step 5: Commit** `feat(aidmir): legitimacy, suppression, the slave rebellion and Eccitia's loyalty`

### Task 5: Kush caste rigidity

**Files:**
- Create: `content/base/common/events/kush.json`
- Modify: `content/base/common/factions.json` (Kush's `casteRigidity`; `slaves.conquest`'s Kush entry),
  `content/base/scenarios/149/scenario.json` (`meters` per kingdom), `src/sim/meters.ts` (`slaveCap` trigger),
  `src/sim/faction-rules.ts` (`MeterTrigger` `slaveCap`), `src/sim/province-output.ts` (`production`, `tax`),
  `src/sim/economy-state.ts` (`newGame` caps Kush slaves), `src/ui/economy-view.ts` (the two faction lines),
  localization (`events.yaml`, `factions`/meter names, `ui.yaml`), text keys
- Test: `meters.test.ts`, `province-output.test.ts`, `economy-view.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: Tasks 1-3.
- Produces: `MeterTrigger` `{ kind: 'slaveCap'; perPoint: Fixed }` (each of the country's provinces holds at most
  value × `perPoint` of its people as slaves; the rest freed); run on the 1st and by `moveMeter`.

- [ ] **Step 1: Write the failing tests:**
  - `meters.test.ts`: "rigidity's band slides across the whole range": at 0 production +0%, tax +20%, stability
    +10; at 50 +10%, +10%, 0; at 100 +20%, 0%, −10. "Loosening frees slaves down to the cap": rigidity 60 → 50
    with a province at 12% → 10%, the freed people free; "rising enslaves nobody".
  - `province-output.test.ts`: "the faction's production and tax join the province's formulas" (production in
    `worked` beside labor, `farmingParts.faction`; tax beside the building bonuses).
  - `economy-view.test.ts`: the gold tooltip "Caste rigidity +8%", the food tooltip row "Caste rigidity".
  - `base-pack.test.ts`: "the Kush kingdoms' rigidity and events load and are the player's": each of the 12
    kingdoms starts at its scenario value (ambaral 70, dakshavan 50, devakshi 40, gorvana 55, himesh 65,
    kanthira 45, madhyavar 80, paschimar 60, rajavanti 50, shvetapur 75, taluvar 45, tavrakand 60); no Kush
    province starts above its cap; 8 events in `events/kush.json`, each `who: ['kush']` with `isPlayer`.
- [ ] **Step 2: Run; expected: FAIL.**
- [ ] **Step 3: Implement and write the data.** The meter: `casteRigidity`, 0–100, start 60, no drift, one band
  from 0 with `production` 0→20, `tax` 20→0, `stability.target` 10→−10, trigger `slaveCap` 0.2%; its name
  "Caste rigidity" and its one band "Caste order" in `factions.yaml`; `slaves.conquest` gains `{ "faction":
  "kush", "meter": "casteRigidity", "percentPerPoint": 0.2 }`; `newGame` caps each Kush province's starting
  slaves at its owner's rigidity × 0.2%. The events
  (country scope, `isPlayer`):
  1. `kush_talent`: open the ranks (rigidity −10) / keep the castes (stability −3).
  2. `kush_tax_reform`: let the low castes trade (rigidity −10) / refuse (tax modifier −10% for 12 months).
  3. `kush_too_many_slaves` (`slaveShare` atLeast 10%): free the lowest caste (rigidity −10) / hold them
     (stability −5).
  4. `kush_temple_purity`: back the priests (rigidity +10, stability +3) / resist (stability −3).
  5. `kush_spice_caravans` (`hasRoute` any): invest (gold −1 month, every route +10) / tax them (gold +1 month,
     every route −10).
  6. `kush_muberk_merchants` (`hasRoute` muberk): welcome (routes with Muberk +15, relation Muberk +5) / tolls
     (gold +1 month, routes with Muberk −15).
  7. `kush_border_dispute`: press it (`claim` on `kush`, relation `kush` −5) / let it go (stability −2).
  8. `kush_royal_claim`: assert the claim (`claim` on `kush`, stability +2, relation `kush` −10) / renounce it
     (stability −2).
- [ ] **Step 4: Run; expected: PASS.** Then `pnpm test`.
- [ ] **Step 5: Commit** `feat(kush): caste rigidity, its band, the slave cap and its events`

### Task 6: Aidmir's events

**Files:**
- Create: `content/base/common/events/aidmir.json`
- Modify: `content/base/common/events/kingdom.json` (`freemen` moved out), `content/base/localization/en/
  events.yaml`, text keys if any
- Test: `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: Tasks 3-4's conditions and effects.

- [ ] **Step 1: Write the failing test** `base-pack.test.ts`: "Aidmir's events load and are the player's": 12
  events in `events/aidmir.json` (the 11 below and `freemen`), each `who: ['aidmir']` with `isPlayer`;
  `freemen` no longer in `kingdom.json`; `aidmir_pardon` frees 10% of the province's slaves and gives
  legitimacy +5 there and stability +2; `aidmir_seirone_agents`'s refusal moves Aravell's legitimacy by −5.
- [ ] **Step 2: Run; expected: FAIL.**
- [ ] **Step 3: Write the data.** Province events use their province's region:
  1. `aidmir_pardon` (province; legitimacy below 40; `slaveShare` atLeast 5%): pardon (slaves −10%, legitimacy
     +5, stability +2) / refuse (legitimacy −2).
  2. `aidmir_slave_traders` (province; `slaveShare` atLeast 5%): buy (gold −1 month, slaves +10%) / send them
     away (none).
  3. `aidmir_eccitian_unrest` (province; `inRegion` `aidmirian_eccitia`): concede (gold −1 month, legitimacy
     +5) / crack down (legitimacy −5, stability −2).
  4. `aidmir_overseers` (province; `slaveShare` atLeast 40%): punish them (gold −0.5 month, legitimacy +3) /
     ignore (legitimacy −3).
  5. `aidmir_rebellion_rumors` (province; legitimacy below 25): garrison (gold −1 month, legitimacy +5) /
     ignore (legitimacy −5).
  6. `aidmir_probing_neighbors` (province; legitimacy below 40): reinforce (gold −0.5 month) / let it be (local
     stability −10 for 6 months, legitimacy −3).
  7. `aidmir_muberk_patrols` (country): pay to calm it (gold −1 month, relation Muberk +5) / ignore (relation
     Muberk −15).
  8. `aidmir_seirone_agents` (country; legitimacy in `aravell` atLeast 0): pay the informers (gold −1 month) /
     refuse (legitimacy in `aravell` −5, relation Seirone −5).
  9. `aidmir_senate_expansion` (country; at peace): march north (`claim` on Seirone) / march east (`claim` on
     Muberk) / refuse (stability −5).
  10. `aidmir_masters_demand` (country): grant (slaves +5%, stability +2) / refuse (stability −3).
  11. `aidmir_freedmen_petition` (country; `slaveShare` atLeast 25%): grant (slaves −5%, stability +3) / refuse
      (stability −3).
  12. `freemen`, as today plus `isPlayer`.
- [ ] **Step 4: Run; expected: PASS.** Then `pnpm test`.
- [ ] **Step 5: Commit** `feat(aidmir): Aidmir's events: pardons, traders, Eccitia and the neighbors' pressure`

### Task 7: The Legitimacy map mode and the panels

**Files:**
- Modify: `src/render/map-modes.ts` (`'legitimacy'`, `legitimacyColor`), `src/render/map-renderer.ts`
  (`setLegitimacy`), `src/ui/MapView.tsx`, `src/ui/App.tsx` (the shades), `src/ui/ui-state.ts` (`MAP_MODES`),
  `src/data/key-bindings.ts` (`mapMode.legitimacy`: F7), `src/ui/BottomBar.tsx`, `src/ui/economy-view.ts` (the
  province's legitimacy row), `src/ui/military-view.ts` (the gate's reason on Legionaries' hire row),
  `content/base/wiki/en/map-modes.md`, `hotkeys.md`, localization, text keys
- Test: `map-modes.test.ts`, `ui-state.test.ts`, `key-bindings.test.ts`, `BottomBar.test.tsx`,
  `economy-view.test.ts`, the military view test

**Interfaces:**
- Consumes: `meterRegions`, `meterValue` (Task 3).
- Produces: `legitimacyShades(game, rules, player): ReadonlyMap<number, number>` (province id → its region's
  value; only the player's provinces in covered regions); `legitimacyColor(points)` on the stability scale.

- [ ] **Step 1: Write the failing tests:** F7 sets the mode; a covered province is colored by its region's value,
  the home region and other countries grey; a player with no regional meter gets an empty map; the province
  panel shows "Legitimacy 58" for an Aravell province of the player's; the Legionaries' hire row shows "Eccitia's
  loyalty is too low" when gated; the bottom bar's map-mode buttons gain one.
- [ ] **Step 2: Run; expected: FAIL.**
- [ ] **Step 3: Implement** in the stability mode's pattern.
- [ ] **Step 4: Run; expected: PASS.** Then `pnpm test`.
- [ ] **Step 5: Commit** `feat(ui): the Legitimacy map mode and legitimacy and slaves in the panels`

### Task 8: The base game holds, docs and e2e

**Files:**
- Modify: `src/data/content/base-pack.test.ts`, `tests/e2e/layout.spec.ts` (button count), wiki
  (`content/base/wiki/en/`: new `slaves.md`, `legitimacy.md`, `caste-rigidity.md`; edits `population.md`,
  `gold-and-tax.md`, `manpower.md`, `recruiting.md`, `mercenaries.md`, `great-revolts.md`, `revolts.md`,
  `faction-meters.md`), docs (`docs/design/15-faction-mechanics.md` As built 12b, `14-events-decisions.md`,
  `06-government.md`, `04-resources-economy.md`, `02-factions.md`, `10-units.md`, `17-ui-controls.md`,
  `roadmap.md`)
- Create: `tests/e2e/slaves.spec.ts`

- [ ] **Step 1: Write the failing tests:**
  - `base-pack.test.ts`: "every faction's starting gold holds": countries with no slaves exactly as with no
    meters and no slaves; Aidmir and each Kush kingdom within ±10% of the same (a `withoutSlaves(rules)` helper
    clears the scenario's shares and the factions' meters); "a two-year run as Aidmir and as Ambaral adds up and
    is the same twice from one seed" (`LONG_RUN`); "five years as Aidmir with a reasonable player starts no great
    revolt": on day 1 it recruits two Auxiliary Archers in Villeas (Aravell) and two in a Midland province, and
    answers each event with the option that raises legitimacy, else the default; every region stays above 0 and
    no great revolt starts (`LONG_RUN`); the same for Ambaral; "the speed test holds with Aidmir as the player".
  - `tests/e2e/slaves.spec.ts`: a copied content folder with `defaultCountry` `aidmir`; click Villeas
    (`provinceCentre`), click `recruit-slave_infantry`; press B: the Faction panel's Aravell row reads 58; the
    province panel shows the slaves fell by 1,000.
- [ ] **Step 2: Run; expected: FAIL.**
- [ ] **Step 3: Write the wiki articles** (each new term linked; the base-pack test checks links and
  placeholders) **and the docs.**
- [ ] **Step 4: Run the full ready check:** `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test &&
  pnpm build && pnpm build:e2e && pnpm test:e2e`; expected: all pass.
- [ ] **Step 5: Commit** `test(slaves): the base game holds with Aidmir and Kush; docs and e2e`
