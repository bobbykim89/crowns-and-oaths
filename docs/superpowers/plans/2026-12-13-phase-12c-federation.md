# Phase 12c: Seirone and Kush Unification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Seirone coal and the Northern Federation (membership, Federation Dominance, bribes, the
cavalry gate, members leaving and refusing, the federation events, the yearly Council meeting, tasks,
Aravell's unrest, Reclaim Aravell, Leave or stay), and give the Kush kingdoms unification (the coalition, Claim
the Kush Throne, Form the Kush Empire).

**Architecture:** Coal is a sixth stock with its own ledger, made by mines in `coal` provinces and burned
daily by the player's regiments when its faction burns coal; last month's met share feeds production, army
mobility and the Battle Engines' attack. Federation membership moves from rules into
`DiplomacyState.federation`, so every implied pact, union, access and docking right follows it. Federation
Dominance is an ordinary 12a country meter on the `seirone` faction, with one new trigger (`memberLeaves`).
Tasks, flags and yearly events are new generic event tools; the Council meeting, the federation events and
the decisions are data. Kush unification is code (the coalition) plus two decisions and a country `style`
(name and titles) that the UI reads everywhere it names a country.

**Tech Stack:** TypeScript, React, Vitest, Playwright, Zod (via `src/data/zod.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-11-phase-12-faction-mechanics-design.md` (Intent; Decided; the shared
machinery; "Rules: Seirone and Kush unification (12c)"; UI; Data; Non-goals; Anti-goals; Testing; Names still
open). Builds on 12a and 12b, merged as PR #34 and #35 (their plans in `docs/superpowers/plans/` name the
machinery). Design sources: `docs/design/15-faction-mechanics.md` (Seirone), `14-events-decisions.md`
(Seirone's events, the Council, the decisions), `08-diplomacy.md` (the federation).

## Global Constraints

- `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`; rules take
  their data as arguments; randomness only through `src/sim/dice.ts`.
- Every number is a tuning value in `content/base/` (`common/factions.json` unless named), never in code.
  Amounts are `Fixed` (millionths); meter values are Fixed points.
- Every string the player reads is a localization key in `content/base/localization/en/` named in
  `src/ui/text-keys.ts`: event, task, decision, notice, band and style texts included.
- Zod: `import { z } from '../zod'`. TDD: each step's test is written and seen to fail before the code.
- **Player only (spec):** only the player's meters move and only the player's bands and bonuses count. Every
  federation, Aravell and Kush event and decision carries `isPlayer`. Coal burns and gives its effects only for
  the player (see Decisions 2). Membership, its implied treaties and the coalition's pacts are world state and
  apply to everyone.
- **Anti-goals (spec):** a meter that only shows a number; a number a meter or coal changes without its line
  in the tooltip; the base game breaking (determinism, the speed budget, no great revolt in a reasonable
  player's first five years); text in code.
- **Coal (spec):** 1 coal a day per mine in a `coal` province, Deep Mining's efficiency applying. Burned only
  by Seirone: 0.05 a day per regiment, 0.5 per Battle Engines regiment. Met share = burned ÷ wanted over the
  month. Fully met: production +10% and army mobility +10%, both × the met share; below 50% met, production
  −10% instead (mobility still × the share). Battle Engines fight at half attack below 50% met. Coal is a trade
  good (its value in Decisions 3).
- **Federation (spec):** members at the start: `seirone`, `dagoria`, `white_mountain`, `ipiron`, `sarga`.
  Federation Dominance 0–100, start 50, drift −1 (−0.5 after Stay). Bribe a member: 50 gold, +5, once a year
  per member. Below 30: the federation cavalry (`dagorian_nomads`, `knights_of_the_white_mountain`) can't be
  recruited or hired ("The federation won't send its riders"); each month a 2% chance the member with the
  lowest relation with Seirone leaves, losing the federation's pact, customs union, access and docking.
  Refusing: when Seirone calls its allies to war, an allied member with relation below 50, or with dominance
  below 40, refuses (the alliance breaks, as today) and dominance −5.
- **Council meeting (spec):** once a year at a random time; friendship (always), non-aggression among members
  (40+), customs union among members (60+), Reclaim Aravell (90+: alliances among all members, a war claim on
  Aidmir, every member joins Seirone's next war on Aidmir).
- **Kush (spec):** the coalition when a Kush player kingdom holds more than 1.5× its starting provinces, or
  takes Claim the Kush Throne: every other Kush kingdom −20 relation with it and defensive pacts with its Kush
  neighbors; notice "The Kush kingdoms unite against you". Claim the Kush Throne: a whole Kush region,
  stability 40+, 200 gold; war claims on every Kush kingdom, +10% manpower, the coalition. Form the Kush
  Empire: every province of the five Kush regions; name "Kush Empire", ruler Emperor (Empress) of the Kush
  Lands, +10% manpower, +10% trade income, +10% research, −10 relation with Muberk, a notice. Caste rigidity
  stays.

## Decisions this plan makes (for the developer to check)

1. **Coal provinces** (the spec leaves them to the builder): Seirone `koskenmaa`, `drewnowo`, `kaskimaa`;
   Dagoria `kozlak`, `velgara`; the White Mountain `heiligenfels`, `weissfels`; Sarga `hallmar`; elsewhere
   Muberk's `ferahkent`, Leon's `montaraz`, the Black Forest's `uhlenhorst`. 11 in all. A mine may now stand on
   `minerals` **or** `coal` (`where.anyFeatures`); in a coal-only province it makes coal and no minerals.
2. **Coal is the player's**, like meters: the player burns it only if its faction is in `coal.burners`
   (`["seirone"]`), and only the player gets its bonuses and penalties. Any country mines and trades it. The
   met share comes from last month's ledger; with no last month (the first month) or nothing wanted, it is 1.
3. **Coal's trade value is 0.2** and the starting stock 0 for everyone. **Seirone starts with one mine in
   `kaskimaa`** (scenario `buildings`), so 1 coal a day meets its 6 regiments' 0.3 and the start isn't a
   shortage. The base-pack pin on starting buildings allows it.
4. **A regiment is every regiment of the country's armies**, mercenaries included, wherever it stands.
5. **The coal production term** joins `worked` (beside stability, the ruler, slave labor and the faction), so
   it reaches farming, minerals, coal, goods, equipment and luxuries, with a "Coal" line in each output's
   tooltip. Mobility: `armyMobility` × (1 + the coal term). Battle Engines' strength × 0.5 in `sidePower`,
   with a "Coal shortage" note in the battle tooltip.
6. **Membership is state:** `DiplomacyState.federation: string[]`, started from
   `rules.start.relations.federation`. `isFederation(state, a, b)` reads it; every caller passes state.
7. **The cavalry gate reuses 12b's unit gate** (`gate: { meter: 'federationDominance', atLeast: 30 }`). A
   country whose faction has no such meter still passes; **a country whose faction has the meter but whose
   state no longer holds it (Seirone after Leave) is refused** with the same text.
8. **Refusals are checked before the usual call formula**, for allies that are members when the caller has
   the meter. A refusal costs −5 dominance each. The Reclaim pledge (Decisions 12) overrides both.
9. **Bribes are four decisions** (`bribe_dagoria`, `bribe_white_mountain`, `bribe_ipiron`, `bribe_sarga`),
   each 50 gold, +5 dominance, +10 relation with that member, 12-month cooldown, needing that member and Seirone
   in the federation (condition `federation`).
10. **New event tools** (each with its Zod schema, content checks, tooltip line and wiki link):
    - Conditions: `federation` (`country` is a member; default the event's country; `is` false for not),
      `flag` (`id`, `is`), `ownsRegions` (`regions`, `every`: every province of every listed region, or of at
      least one), `holdsIn` (`country` owns at least one province of `region`).
    - Effects: `flag` (`id`, `set`), `task` (`task`), `treaty` (`kind`, `among: 'federation'`: signed between
      every pair of members), `regionModifier` (a modifier on `country`'s provinces in `region`), `coreTime`
      (`region`, `years`: the country's conquests there core in that many years), `cores` (`region`: the
      country's provinces there become cores at once), `notice` (`id`: a notice to the player), `meterDrift`
      (`meter`, `percent`: the meter's drift scaled from now on), `leaveFederation`, `coalition`, `style`
      (`name`, `titles`). `claim` gains `every: true` (every country of a faction, bordering or not). `bonus`
      accepts the new stats `manpower` and `research` (percent).
11. **Tasks** are data in `content/base/common/tasks.json`: `{ id, months, condition, success, failure }`.
    Conditions: `dominance` (the player's naval dominance at least `atLeast` in any zone touching a shore
    province of `touching`), `armyIn` (an army of the player's stands in a province owned by `country`),
    `wait` (met when the deadline comes). Checked every day; met → success effects and a notice; at the
    deadline unmet → failure effects and a notice. 12d adds infrastructure.
12. **The Reclaim pledge** is the flag `federation_pledge`: while set, every member allied with Seirone joins
    its next war on Aidmir regardless of refusal; it clears when that war starts.
13. **"Non-aggression" and "customs union" among members are signed as real treaties** (members already
    have them implied and can't fight each other; signed ones survive a member leaving).
14. **Yearly events:** an event with `yearly: true` (weight 0) is scheduled on a random day of each year for
    the player (rolled on the 1st of January, and at the start); on that day it fires if its conditions hold.
    State `CountryState.yearly: Record<eventId, day>`.
15. **Aravell stirs:** the exiles' event, paid, gives Seirone a claim on Aidmir, `localStability` −15 on
    Aidmir's Aravell provinces for 60 months, and `coreTime` Aravell 5 years (permanent).
16. **Leave or stay** are two once-only decisions after Reclaim Aravell, each setting the flag
    `federation_choice` that the other needs unset. Leave: `leaveFederation` (Seirone) and the meter removed
    from Seirone's state. Stay: `meterDrift` 50%.
17. **The coalition fires once** per player (`FactionState.coalition: boolean`), checked on the 1st and by
    the `coalition` effect. Pacts are signed with `withTreaty` (no cost).
18. **Country style:** `CountryState.style: { name: string; titles: string } | null`. The UI reads names
    through one helper, `countryName(game, text, id)` (`country.<style.name ?? id>.name`), and titles through
    `titleKey(titles, role, sex)` where `titles` is the style's or the government. Text
    `country.kush_empire.name` "Kush Empire" (placeholder, spec "Names still open") and
    `ui.title.kushEmpire.*` ("Emperor {name} of the Kush Lands" / "Empress {name} of the Kush Lands").
19. **Weights and cooldowns:** the federation, Aravell and Kush-unification events weigh 4 with a 36-month
    cooldown (as Muberk's and Aidmir's); the Council meeting is yearly.

## Review Focus

1. **A member leaving while Seirone's army stands in its land, or while it is Seirone's co-belligerent:**
   expected: no throw; the army is not destroyed and can march home (access is gone for new moves); the
   ex-member stays in the war it was in. Test in Task 3.
2. **The first month and a sudden surge in regiments:** the met share is 1 until a month closes; a month with
   more wanted than burned gives the share it earned; a stock at 0 burns nothing and records what was wanted.
   Expected: no negative stock, no division by zero with no regiments. Test in Task 2.
3. **A task whose target vanishes:** the Knights' serf rebellion task (an army in the White Mountain's land)
   when the White Mountain has no provinces left. Expected: it fails at its deadline with its failure
   effects, nothing throws. Test in Task 4.
4. **Leave the federation, then everything that read membership:** the cavalry is refused with its reason,
   bribes and the Council never come, the top bar and Faction panel show no dominance, the four members stay a
   federation among themselves. Test in Task 6.
5. **Claim the Kush Throne and then growing past 1.5×:** expected: the coalition fires once (pacts and −20
   once), and Form the Kush Empire still works after it; a Kush region lost after the Empire is formed keeps
   the style. Test in Task 7.

---

### Task 1: Coal, the resource

**Files:**
- Create: `content/base/wiki/en/coal.md`
- Modify: `src/sim/economy-rules.ts` (`StockId`, `STOCK_IDS`, `BuildingEffects.coalPerDay`, building
  `where.anyFeatures`, `buildProblem`), `src/sim/economy-state.ts` (`Ledger.coal`, `emptyLedger`,
  `startingCountries`), `src/sim/economy-day.ts` (mined coal, `structuredLedger`), `src/sim/province-output.ts`
  (`ProvinceOutput.coal`), `src/sim/research-rules.ts` (`EFFICIENCY_EFFECTS` gains `coalPerDay`),
  `src/sim/trade-rules.ts` (`TRADE_GOODS`), `src/sim/test-rules.ts`, `src/data/content/schemas.ts`,
  `economy-content.ts`, `trade-content.ts`, `test-pack.ts`, `src/ui/economy-view.ts` (`ARTICLES`, `lines`,
  province output), `src/ui/text-keys.ts` (`RESOURCE_IDS`), `src/ui/trade-view.ts`, `content/base/common/`
  (`terrain.json` feature `coal`, `buildings.json` mine, `trade.json`, `economy.json`),
  `content/base/map/provinces.json` (Decisions 1), `content/base/scenarios/149/scenario.json` (the `kaskimaa`
  mine), localization (`map.yaml`, `trade.yaml`, `ui.yaml`), `src/data/content/base-pack.test.ts`
- Test: `src/sim/province-output.test.ts`, `src/sim/economy-day.test.ts`, `src/sim/trade-day.test.ts`,
  `src/ui/economy-view.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces: `StockId` includes `'coal'`; `Ledger.coal: { mined: Fixed; trade: Fixed; pirates: Fixed; burned:
  Fixed }` and `Ledger.coalWanted: Fixed` (outside the stock objects, so `ledgerChange` ignores it);
  `ProvinceOutput.coal: Fixed`; `rules.economy` building `where.anyFeatures: readonly string[]`.

- [ ] **Step 1: Write the failing tests**
  - `province-output.test.ts` "a mine in a coal province makes a coal a day, Deep Mining applying": a test
    province with feature `coal` and one mine: `coal` is `fixed(1)` × the province's worked factor; with
    `building.mine.efficiency` +10% it is 1.1 ×; no coal feature, 0; a coal-only province makes no minerals.
  - `economy-day.test.ts` "mined coal joins the stock and the month's ledger": a day later `stock.coal` and
    `month.coal.mined` rose by the province's `coal`.
  - `trade-day.test.ts` "coal is traded like minerals": a route buying coal moves it and books `month.coal.trade`.
  - `economy-rules` build test "a mine may stand on minerals or coal": `buildProblem` null on either, refused
    on neither.
  - `economy-view.test.ts` "a province's output lists its coal": a coal province with a mine shows a `coal`
    output.
  - `base-pack.test.ts`: "coal lies in 11 provinces" (the Decisions 1 list exactly); "Seirone starts with a
    mine in Kaskimaa" (extend the starting-buildings pin: the only non-palace, non-trade/port/fortress building
    is that mine).
- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm vitest run src/sim/province-output.test.ts src/sim/economy-day.test.ts src/sim/trade-day.test.ts src/ui/economy-view.test.ts src/data/content/base-pack.test.ts`
  Expected: FAIL (no `coal` stock, feature, or effect).
- [ ] **Step 3: Implement the stock, the feature, the mine and the trade good**
  `coalPerDay: 1` on the mine (data); `ProvinceOutput.coal = features.includes('coal') ? worked(coalPerDay) :
  0`. Trade value 0.2. Text: `resource.coal.name` "Coal", `feature.coal.name` "Coal", `trade.good.coal.name`,
  the `ui.trade.what.{buy,sell}.coal` and `ui.trade.note.full.coal` keys, the top bar's coal lines
  (`econCoalMined`, `econCoalBurned`, trade, pirates). `ARTICLES.coal = 'coal'`. Wiki `coal.md` (topic
  economy, after minerals-and-goods; the article-order pin updated).
- [ ] **Step 4: Run the tests to see them pass**
  Run: the Step 2 command. Expected: PASS. Then `pnpm typecheck`.
- [ ] **Step 5: Commit**
  `git commit -m "feat(coal): coal, a resource mined in coal provinces and traded"`

### Task 2: Burning coal

**Files:**
- Create: `src/sim/coal.ts`, `src/sim/coal.test.ts`
- Modify: `src/sim/faction-rules.ts` (`FactionRules.coal: CoalRules`), `src/data/content/faction-content.ts`,
  `content/base/common/factions.json` (`coal` section), `src/sim/economy-day.ts` (burn), `src/sim/province-output.ts`
  (the coal term in `worked`), `src/sim/army-paths.ts` (`armyMobility`), `src/sim/battles.ts` (`sidePower`),
  `src/sim/military.ts` (`PowerBreakdown.coalShort: boolean`), `src/ui/economy-view.ts` (coal notes on outputs,
  the coal tooltip's met share), the battle tooltip's view (the `src/ui` file reading `PowerBreakdown`), the army
  mobility tooltip, `src/sim/index.ts`, localization `ui.yaml`
- Test: `src/sim/coal.test.ts`, `src/sim/army-paths.test.ts`, `src/sim/battles.test.ts`,
  `src/ui/economy-view.test.ts`

**Interfaces:**
- Produces (in `src/sim/coal.ts`):
  - `type CoalRules = { burners: readonly string[]; perRegiment: Fixed; perUnit: Readonly<Record<string,
    Fixed>>; production: Fixed; mobility: Fixed; shortBelow: Fixed; shortProduction: Fixed; weakUnits:
    readonly string[] }` (data: `burners ["seirone"]`, `perRegiment 0.05`, `perUnit { battle_engines: 0.5 }`,
    `production 10`, `mobility 10`, `shortBelow 50`, `shortProduction -10`, `weakUnits ["battle_engines"]`).
  - `burnsCoal(state: GameState, rules: GameRules, country: string): boolean` (the player, its faction a burner).
  - `coalWanted(state, rules, country): Fixed` (a day's want).
  - `coalMetShare(state, rules, country): Fixed` (ONE when not a burner, no last month, or nothing wanted).
  - `coalProduction(state, rules, country): Fixed` (`production × share`, or `shortProduction` below
    `shortBelow`); `coalMobility(state, rules, country): Fixed` (`mobility × share`); `coalShort(state, rules,
    country): boolean` (share below `shortBelow`).

- [ ] **Step 1: Write the failing tests** (`coal.test.ts` unless named)
  - "a burner wants 0.05 a regiment and 0.5 a Battle Engines regiment a day": 6 regiments, 2 of them engines →
    `fixed(0.05) * 4 + fixed(0.5) * 2`; a non-player Seirone, or a non-burner player, wants 0.
  - "a day burns what the stock holds, up to what is wanted": stock 1, want 1.2 → stock 0, `month.coal.burned`
    −1, `month.coalWanted` 1.2; stock 0 → nothing burned, wanted still booked; never negative.
  - "the met share comes from last month": last month burned 0.6 of 1.2 → 50%; the first month → ONE; no
    regiments (wanted 0) → ONE.
  - "fully met: +10% production and mobility; below half: −10% production": share ONE → `coalProduction`
    `percent(10)`, `coalMobility` `percent(10)`; share 0.6 → 6% and 6%; share 0.4 → −10% and 4%; `coalShort`
    true below 0.5.
  - `province-output.test.ts` "the coal term joins production": a burner player's province output × (1 + 10%).
  - `army-paths.test.ts` "coal speeds a burner's armies": `armyMobility` × 1.1 at full share.
  - `battles.test.ts` "Battle Engines fight at half attack in a coal shortage": the engine regiment's strength
    halves and `PowerBreakdown.coalShort` is true; other units unchanged.
  - Review Focus 2: "a surge of regiments in a month doesn't break the share": 40 new regiments mid-month with
    0 stock → share for that month = burned ÷ wanted < ONE, no negative stock.
  - `economy-view.test.ts` "outputs and the coal tooltip name coal": a burner's goods tooltip notes "Coal +10%";
    the top bar coal tooltip shows "Met 100%"; below half "Coal shortage −10%".
  - `economy-view.test.ts` "the top bar shows coal for a country that burns it": the player `seirone` has a
    `coal` stat; a player whose faction doesn't burn coal has none.
- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm vitest run src/sim/coal.test.ts src/sim/army-paths.test.ts src/sim/battles.test.ts src/sim/province-output.test.ts src/ui/economy-view.test.ts`
  Expected: FAIL (`coal.ts` missing).
- [ ] **Step 3: Implement `src/sim/coal.ts` and wire it** into `runEconomyDay` (burn after production, before
  trade), `worked`, `armyMobility`, `sidePower`. Text keys: `provinceCoal` ("Coal {percent}%"),
  `econCoalMet` ("Met {percent}% last month"), `econCoalShort`, `battleCoalShort` ("Coal shortage: Battle
  Engines at half attack"), the mobility line.
- [ ] **Step 4: Run the tests to see them pass**
  Run: the Step 2 command, then `pnpm vitest run src/sim src/ui` (Expected: PASS).
- [ ] **Step 5: Commit**
  `git commit -m "feat(coal): Seirone burns coal for production, speed and its Battle Engines"`

### Task 3: Federation membership and Federation Dominance

**Files:**
- Modify: `src/sim/diplomacy.ts` (`DiplomacyState.federation`, `startingDiplomacy`, `isFederation(state, a, b)`,
  `hasTreaty`), every caller (`treaties.ts`, `war-commands.ts`, `army-paths.ts`, `navy.ts`, `war-sides.ts`,
  `src/ui/diplomacy-view.ts`), `src/sim/war-sides.ts` (refusals), `src/sim/military.ts` (`unitGateProblem`),
  `src/sim/faction-rules.ts` (`MeterTrigger` `memberLeaves`), `src/sim/meters.ts` (`METER_TRIGGERS`),
  `src/sim/event-rules.ts` / `event-effects.ts` / `src/data/content/event-schemas.ts` / `event-content.ts`
  (condition `federation`), `src/ui/event-view.ts`, `src/data/content/faction-content.ts`,
  `content/base/common/factions.json` (the `seirone` meter), `units.json` (two gates), `decisions.json`
  (four bribes), localization (`factions.yaml`, `decisions.yaml`, `units.yaml`, `ui.yaml`), wiki
  `federation-dominance.md`, `federation.md`, `units.md`, `decisions.md`
- Create: `src/sim/federation.ts`, `src/sim/federation.test.ts`
- Test: `src/sim/federation.test.ts`, `src/sim/war-sides.test.ts`, `src/sim/military.test.ts`,
  `src/sim/meters.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces:
  - `DiplomacyState.federation: readonly string[]`; `isFederation(state: GameState, a: string, b: string):
    boolean`; `federationMembers(state): readonly string[]`.
  - `leaveFederation(state: GameState, rules: GameRules, country: string): GameState` (in `federation.ts`:
    removes it; nothing else, since the implied treaties follow).
  - Condition `{ kind: 'federation'; country: string | null; is: boolean }`.
  - Trigger `{ kind: 'memberLeaves'; below: Fixed; chancePercent: Fixed }` (data: below 30, 2%).
  - Seirone's meter `federationDominance`: min 0, max 100, start 50, drift −1, bands from 0 "Fractured", 30
    "Contested", 60 "Leading", 90 "Total" (placeholder names, no stat effects: its effects are the gate,
    leaving, refusing and the Council's subjects, each named in the Faction panel's band text).

- [ ] **Step 1: Write the failing tests**
  - `federation.test.ts` "membership is state and a member can leave": `isFederation(state, 'seirone',
    'sarga')` true at the start; after `leaveFederation(…, 'sarga')` false, and the implied pact, union,
    access (`mayEnter`) and docking (`mayDock`) between them are gone; the others keep theirs; embassies stay.
  - Review Focus 1: "a member leaving with Seirone's army in its land": no throw; the army stays where it is
    and `stepDays` toward Seirone's land works.
  - `meters.test.ts` "below 30 a member may leave each month": with the dice forced to hit 2%, the member with
    the lowest relation to Seirone leaves and the player gets the notice `memberLeft`; at 30, never; a
    non-player Seirone, never.
  - `military.test.ts` "the federation cavalry needs dominance 30": refused below 30 with
    `unit.dagorian_nomads.gated` (hire) and `unit.knights_of_the_white_mountain.gated` (recruit); allowed at
    30; refused when Seirone's state has no `federationDominance` (Decisions 7).
  - `war-sides.test.ts` "an allied member refuses below relation 50 or dominance 40": Seirone allied with
    Sarga at relation 49 → Sarga refuses, the alliance breaks, dominance −5; at 50 and dominance 40, joins; at
    dominance 39, refuses.
  - `base-pack.test.ts` "Seirone's Federation Dominance and the bribes load": the meter's numbers above, the
    gates on both units, four bribe decisions (50 gold, meter +5, relation +10, cooldown 12, `isPlayer`,
    `federation` of the member and of Seirone).
- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm vitest run src/sim/federation.test.ts src/sim/meters.test.ts src/sim/military.test.ts src/sim/war-sides.test.ts src/data/content/base-pack.test.ts`
  Expected: FAIL.
- [ ] **Step 3: Implement** membership state and every caller; the trigger (rolled through `dice`); the gate
  change; the refusal in `war-sides.ts` `call`; the condition; the data and text (`notice.memberLeft` "{country}
  has left the federation", the four decisions' names "Bribe Dagoria" etc., `unit.<id>.gated` "The federation
  won't send its riders", band names). Wiki `federation-dominance.md` (government, after caste-rigidity) and
  `federation.md` (diplomacy: members, implied treaties, leaving, refusing).
- [ ] **Step 4: Run the tests to see them pass**
  Run: the Step 2 command, then `pnpm vitest run src` (Expected: PASS).
- [ ] **Step 5: Commit**
  `git commit -m "feat(federation): membership as state, Federation Dominance, bribes, the cavalry gate, leaving and refusing"`

### Task 4: Tasks, flags and yearly events

**Files:**
- Create: `src/sim/tasks.ts`, `src/sim/tasks.test.ts`, `content/base/common/tasks.json`
- Modify: `src/sim/event-rules.ts` (`TaskRules`, `TaskCondition`, conditions `flag`, effects `flag`, `task`;
  `GameEvent.yearly`), `src/sim/economy-state.ts` (`CountryState.flags: readonly string[]`, `tasks:
  readonly OpenTask[]`, `yearly: Readonly<Record<string, number>>`), `src/sim/event-effects.ts`,
  `src/sim/event-firing.ts` (yearly scheduling and firing), `src/sim/game.ts` (the daily task check; the new
  year's scheduling), `src/data/content/event-schemas.ts` / `event-content.ts` / `load-content.ts` (tasks file,
  checks), `src/ui/event-view.ts` (effect lines), `src/ui/faction-view.ts` and `FactionPanel.tsx` (open tasks),
  localization (`events.yaml` `task.<id>.name`, `ui.yaml`), wiki `events.md`
- Test: `src/sim/tasks.test.ts`, `src/sim/event-firing.test.ts`, `src/ui/faction-view.test.ts`,
  `src/data/content/event-content.test.ts`

**Interfaces:**
- Produces:
  - `type TaskCondition = { kind: 'dominance'; touching: string; atLeast: Fixed } | { kind: 'armyIn'; country:
    string } | { kind: 'wait' }`.
  - `type TaskRules = { id: string; months: number; condition: TaskCondition; success: readonly Effect[];
    failure: readonly Effect[] }` in `rules.events.tasks`.
  - `type OpenTask = { task: string; until: number }`.
  - `tasksDay(state: GameState, rules: GameRules): GameState` (the player's open tasks: met → success and
    notice `taskDone`; at `until` unmet → failure and notice `taskFailed`).
  - `scheduleYearly(state, rules): GameState` (for the player, a day in the coming year per `yearly` event,
    through `dice`); `yearlyDay(state, rules): GameState` (fires today's, if conditions hold).
  - Effect `{ kind: 'task'; task: string }`; effect `{ kind: 'flag'; id: string; set: boolean }`; condition `{
    kind: 'flag'; id: string; is: boolean }`.

- [ ] **Step 1: Write the failing tests** (`tasks.test.ts` unless named)
  - "a task starts with its deadline and succeeds when met": effect `task` adds `{ task, until: today + months
    }`; with dominance 75 in a zone touching the target's shore the next day → success effects applied, task
    gone, notice `taskDone`.
  - "a task fails at its deadline": unmet on `until` → failure effects, notice `taskFailed`.
  - "an army in the named country's land meets `armyIn`"; "`wait` succeeds at the deadline, not before".
  - Review Focus 3: "a task whose country has no land fails at its deadline": `armyIn` a country with no
    provinces → failure at `until`, no throw.
  - "flags set and test": effect `flag` set then condition `flag` `is: true` holds; unset, `is: false` holds.
  - `event-firing.test.ts` "a yearly event fires once a year on its rolled day": over 3 years exactly 3 firings
    (conditions holding), on days the dice give; a yearly event whose conditions fail that day is skipped.
  - `faction-view.test.ts` "the Faction panel lists open tasks with months left": "Pirate problems: 7 months
    left".
  - `event-content.test.ts`: an unknown task id in a `task` effect, and an unknown `touching`/`country`, are
    load errors.
- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm vitest run src/sim/tasks.test.ts src/sim/event-firing.test.ts src/ui/faction-view.test.ts src/data/content/event-content.test.ts`
  Expected: FAIL.
- [ ] **Step 3: Implement** `tasks.ts`, the state fields (`newGame` empty), the schemas and checks, `tasksDay`
  after `militaryDay` and `yearlyDay` with the events in `advanceDay`, scheduling at `newGame` and on each 1
  January, the effect lines (`effectTask` "Starts a task: {task} ({months} months)", `effectFlag` none: flags
  are silent), the panel list.
- [ ] **Step 4: Run the tests to see them pass**
  Run: the Step 2 command, then `pnpm vitest run src` (Expected: PASS).
- [ ] **Step 5: Commit**
  `git commit -m "feat(events): tasks with deadlines, flags and yearly events"`

### Task 5: The federation events and the Council meeting

**Files:**
- Create: `content/base/common/events/federation.json`
- Modify: `content/base/common/tasks.json` (pirate problems, serf rebellion, overseas slave trade, the winter
  repayment), `src/sim/event-rules.ts` / `event-effects.ts` / schemas / content (effect `treaty`),
  `src/sim/treaties.ts` (`withTreaty(state, kind, a, b): GameState`, no cost), `src/sim/war-sides.ts` (the
  pledge), localization (`events.yaml`, `ui.yaml`), wiki `federation.md`
- Test: `src/sim/event-effects.test.ts`, `src/sim/war-sides.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: Task 3's condition `federation` and meter; Task 4's tasks, flags, `yearly`.
- Produces: effect `{ kind: 'treaty'; treaty: TreatyKind; among: 'federation' }` (signed by `withTreaty` between
  every pair of current members, already-held pairs skipped); the `relation` effect gains `among: 'federation'`
  (the change between every pair of current members) beside its `with`.

- [ ] **Step 1: Write the failing tests**
  - `event-effects.test.ts` "a treaty among the federation binds every pair": `alliance` among five members →
    10 alliances; run twice → still 10.
  - `war-sides.test.ts` "the Reclaim pledge brings every allied member into the war on Aidmir": flag
    `federation_pledge` set, Sarga allied at relation 10 → joins; the flag is clear once the war is declared; a
    war on Leon doesn't use it.
  - `base-pack.test.ts` "the federation events load and are the player's": ids `federation_financial_problem`,
    `federation_pirate_problems`, `federation_stop_slave_trade`, `federation_harsh_winter`,
    `federation_serf_rebellion`, `federation_overseas_slave_trade`, `federation_council`; every one `who`
    `['seirone']`, `isPlayer` and `federation` (Seirone a member); the Council `yearly`, weight 0, its four
    options gated at dominance 0/40/60/90 with a `blocked` reason; overseas needs flag `slave_trade_banned`;
    the winter event needs months 12, 1 or 2.
- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm vitest run src/sim/event-effects.test.ts src/sim/war-sides.test.ts src/data/content/base-pack.test.ts`
  Expected: FAIL.
- [ ] **Step 3: Write the events** (weight 4, cooldown 36, `isPlayer`, `federation`), each help option +5
  dominance and +15 relation with its member, each refuse option −5 and −15:
  - Financial problem (Ipiron): pay 2 months of tax, `routeRelationship` Ipiron +5.
  - Pirate problems (Sarga): task `sarga_pirates` (12 months, `dominance` touching `sarga` 75): success +5
    dominance, +15 Sarga; failure −5, −15.
  - Stop slave trade: ban → flag `slave_trade_banned`, +15 Sarga and Ipiron, −15 White Mountain, +5 dominance;
    refuse → the reverse.
  - Harsh winter (Dagoria, months 12/1/2): 30 days of food and 20 goods, +15 Dagoria, +5 dominance, task
    `dagoria_repays` (`wait`, 3 months; success: 2 months of tax in gold).
  - Knights and serf rebellion: task `serf_rebellion` (6 months, `armyIn` `white_mountain`): success gold 2
    months of tax, +15, +5 dominance; failure −15, −5.
  - Overseas slave trade (flag `slave_trade_banned`): task `overseas_raid` (12 months, `dominance` touching
    `aidmir` 75): success 3 months of tax, +15 White Mountain, +5; refuse/failure −15, −5.
  - The Council meeting (`yearly`): friendship (relation +10 between every pair of members: `relation` with
    `among: 'federation'`, added the same way as `treaty`), non-aggression (40+, `treaty nonAggression`),
    customs union (60+, `treaty customsUnion`), Reclaim Aravell (90+, `treaty alliance`, `claim` on `aidmir`,
    flag `federation_pledge`).
  Texts in `events.yaml` (placeholders for the developer to polish, plain English, no names invented beyond the
  design doc's).
- [ ] **Step 4: Run the tests to see them pass**
  Run: the Step 2 command, then `pnpm vitest run src` (Expected: PASS).
- [ ] **Step 5: Commit**
  `git commit -m "feat(federation): the federation events, tasks and the yearly Council meeting"`

### Task 6: Aravell's unrest, Reclaim Aravell, Leave or stay

**Files:**
- Modify: `content/base/common/events/federation.json` (the exiles), `decisions.json` (`reclaim_aravell`,
  `leave_federation`, `stay_in_federation`), `src/sim/event-rules.ts` / `event-effects.ts` / schemas / content
  (conditions `ownsRegions`, `holdsIn`; effects `regionModifier`, `coreTime`, `cores`, `notice`,
  `meterDrift`, `leaveFederation`), `src/sim/ownership.ts` (`cedeProvince` reads the country's `coreTimes`),
  `src/sim/economy-state.ts` (`CountryState.coreTimes: Readonly<Record<string, number>>`),
  `src/sim/faction-rules.ts` (`MeterState.driftPercent`; meter removal), `src/sim/meters.ts` (drift × percent),
  `src/ui/event-view.ts`, localization, wiki `reclaim-aravell.md`, `decisions.md`
- Test: `src/sim/event-effects.test.ts`, `src/sim/meters.test.ts`, `src/sim/ownership.test.ts`,
  `src/data/content/base-pack.test.ts`, `src/ui/faction-view.test.ts`

**Interfaces:**
- Produces:
  - Conditions `{ kind: 'ownsRegions'; regions: readonly string[]; every: boolean }` (the event's country) and
    `{ kind: 'holdsIn'; country: string; region: string }`.
  - Effects `{ kind: 'regionModifier'; country: string; region: string; modifier: ModifierKind; amount: Fixed;
    months: number }`, `{ kind: 'coreTime'; region: string; years: number }`, `{ kind: 'cores'; region: string
    }`, `{ kind: 'notice'; id: string }`, `{ kind: 'meterDrift'; meter: string; percent: Fixed }`, `{ kind:
    'leaveFederation' }` (the country leaves and its `federationDominance` is removed from its state).

- [ ] **Step 1: Write the failing tests**
  - `event-effects.test.ts`: "`ownsRegions` every and any"; "`holdsIn`"; "`regionModifier` lands on the other
    country's provinces there"; "`cores` makes the region's provinces cores at once"; "`notice` reaches the
    player"; "`leaveFederation` removes the country and its dominance meter".
  - `ownership.test.ts` "a coreTime shortens conquests there": Seirone with `coreTimes.aravell = 5` takes an
    Aravell province → `coresOn` 5 years on; elsewhere the usual 10.
  - `meters.test.ts` "a drift percent scales the drift": −1 at 50% → −0.5 a month.
  - Review Focus 4, `faction-view.test.ts` / `military.test.ts` / `event-firing.test.ts`: "after Leave":
    cavalry refused with its reason, the bribe decisions' `federation` condition fails, the Council never
    fires, `factionView` shows no meter, and `isFederation` still binds the other four.
  - `base-pack.test.ts` "Reclaim Aravell and the choice load": `reclaim_aravell` once, `isPlayer`, `ownsRegions
    ['aravell'] every`, effects `cores aravell`, stability +20, `notice reclaimedAravell`; `leave_federation`
    and `stay_in_federation` once, need `hasDecision reclaim_aravell` and flag `federation_choice` false, set
    it; Leave carries `leaveFederation`, Stay `meterDrift federationDominance 50`. The exiles' event:
    `holdsIn aidmir aravell`, paying 100 gold gives `claim aidmir`, `regionModifier aidmir aravell
    localStability -15 60`, `coreTime aravell 5`.
- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm vitest run src/sim/event-effects.test.ts src/sim/ownership.test.ts src/sim/meters.test.ts src/ui/faction-view.test.ts src/data/content/base-pack.test.ts`
  Expected: FAIL.
- [ ] **Step 3: Implement** the conditions, effects, state fields, data and text (`notice.reclaimedAravell`
  "Seirone has reclaimed its homeland", the decisions' names and texts, effect lines). Wiki
  `reclaim-aravell.md` (government).
- [ ] **Step 4: Run the tests to see them pass**
  Run: the Step 2 command, then `pnpm vitest run src` (Expected: PASS).
- [ ] **Step 5: Commit**
  `git commit -m "feat(seirone): Aravell's unrest, Reclaim Aravell and the choice to leave or stay"`

### Task 7: Kush unification

**Files:**
- Create: `src/sim/kush-coalition.ts`, `src/sim/kush-coalition.test.ts`
- Modify: `src/sim/faction-rules.ts` (`FactionState.coalition`, `FACTION_STATS` `manpower`, `research`;
  `FactionRules.coalition: { faction: string; growth: Fixed; relation: Fixed }`), `src/sim/manpower.ts`
  (`manpowerOf` × (1 + `manpower`)), `src/sim/research.ts` (`researchPoints` × (1 + `research`)),
  `src/sim/economy-state.ts` (`CountryState.style`), `src/sim/event-rules.ts` / `event-effects.ts` / schemas /
  content (effects `coalition`, `style`, `claim.every`), `src/sim/game.ts` (the monthly check), `decisions.json`
  (`claim_kush_throne`, `form_kush_empire`), `factions.json` (`coalition`), localization (`decisions.yaml`,
  `countries.yaml` `country.kush_empire.name`, `ui.yaml` `ui.title.kushEmpire`, notices), wiki
  `kush-unification.md`, `decisions.md`
- Test: `src/sim/kush-coalition.test.ts`, `src/sim/manpower.test.ts`, `src/sim/research.test.ts`,
  `src/sim/event-effects.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces:
  - `coalitionDay(state, rules): GameState` (on the 1st: the player, of the coalition's faction, holding more
    than `growth` × its starting provinces, with `coalition` false → `formCoalition`).
  - `formCoalition(state, rules, country): GameState` (every other country of the faction −20 relation with it
    and a defensive pact with each bordering country of the faction other than `country`, through `withTreaty`;
    notice `kushCoalition`; `coalition` true; a second call does nothing).
  - Effects `{ kind: 'coalition' }`, `{ kind: 'style'; name: string; titles: string }`; `claim` `{ on: string;
    every?: true }`.
  - `CountryState.style: { name: string; titles: string } | null`.

- [ ] **Step 1: Write the failing tests**
  - `kush-coalition.test.ts`: "the coalition forms past 1.5× the starting provinces": 10 starting, 15 → none,
    16 → formed (relations −20, pacts between bordering kingdoms, notice); "it forms once"; "a non-Kush player
    never triggers it".
  - Review Focus 5: "Claim the Kush Throne forms it, growth later doesn't again, the Empire still forms":
    `coalition` effect then 2× provinces → relations moved once; `form_kush_empire`'s effects apply; losing a
    region after keeps `style`.
  - `manpower.test.ts` "a manpower bonus raises the maximum" (+10%); `research.test.ts` "a research bonus raises
    the points" (+10%); both player only.
  - `event-effects.test.ts` "a claim on every country of a faction": `claim kush every` → a claim on each of
    the other 11 kingdoms, bordering or not; "`style` sets the name and titles".
  - `base-pack.test.ts` "the Kush throne and the Empire load": `claim_kush_throne` once, `isPlayer`,
    `ownsRegions` the five Kush regions `every: false`, stability 40+, gold −200, effects `claim kush every`,
    `bonus manpower 10`, `coalition`; `form_kush_empire` once, `ownsRegions` the five `every: true`, effects
    `style kush_empire kushEmpire`, bonuses manpower, trade.income and research +10, relation Muberk −10,
    `notice kushEmpire`; `coalition` data `{ faction: 'kush', growth: 1.5, relation: -20 }`.
- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm vitest run src/sim/kush-coalition.test.ts src/sim/manpower.test.ts src/sim/research.test.ts src/sim/event-effects.test.ts src/data/content/base-pack.test.ts`
  Expected: FAIL.
- [ ] **Step 3: Implement** the coalition, stats, effects, decisions and text (`notice.kushCoalition` "The Kush
  kingdoms unite against you", `notice.kushEmpire` "The Kush Empire is proclaimed"). Wiki
  `kush-unification.md` (government).
- [ ] **Step 4: Run the tests to see them pass**
  Run: the Step 2 command, then `pnpm vitest run src` (Expected: PASS).
- [ ] **Step 5: Commit**
  `git commit -m "feat(kush): the coalition, Claim the Kush Throne and Form the Kush Empire"`

### Task 8: Country names and titles through the style

**Files:**
- Create: `src/ui/country-name.ts`, `src/ui/country-name.test.ts`
- Modify: every UI call site that builds `country.${id}.name` (about 30: `faction-text.ts`, `diplomacy-view.ts`,
  `war-view.ts`, `event-view.ts`, …; find them with `grep -rn "country.\${" src/ui`), `src/ui/text-keys.ts`
  (`titleKey(titles: string, role, sex)`), `src/ui/family-view.ts`
- Test: `src/ui/country-name.test.ts`, `src/ui/family-view.test.ts`, `src/ui/diplomacy-view.test.ts`

**Interfaces:**
- Consumes: Task 7's `CountryState.style`.
- Produces: `countryName(game: GameState, text: Text, id: string): string` and `rulerTitles(game, rules, id):
  string` (the style's `titles`, else the government).

- [ ] **Step 1: Write the failing tests**
  - `country-name.test.ts` "a styled country is named by its style": `madhyavar` styled `kush_empire` → "Kush
    Empire"; unstyled → its own name.
  - `family-view.test.ts` "the Kush Empire's ruler is Emperor of the Kush Lands": the ruler's name reads
    "Emperor {name} of the Kush Lands"; a woman, "Empress …".
  - `diplomacy-view.test.ts` "the diplomacy panel names a styled country by its style".
- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm vitest run src/ui/country-name.test.ts src/ui/family-view.test.ts src/ui/diplomacy-view.test.ts`
  Expected: FAIL.
- [ ] **Step 3: Implement** the helper and replace every call site (the grep finds none left building the key
  by hand except the helper and `load-content.ts`).
- [ ] **Step 4: Run the tests to see them pass**
  Run: the Step 2 command, then `pnpm vitest run src/ui` (Expected: PASS).
- [ ] **Step 5: Commit**
  `git commit -m "feat(ui): a country's style names it and titles its ruler everywhere"`

### Task 9: The base game holds; docs, wiki and e2e

**Files:**
- Create: `tests/e2e/federation.spec.ts`
- Modify: `src/data/content/base-pack.test.ts`, `tests/e2e/layout.spec.ts` (if a count moves),
  `docs/design/15-faction-mechanics.md` ("As built in Phase 12c"), `14-events-decisions.md`, `08-diplomacy.md`
  (membership as state), `04-resources-economy.md` (coal), `10-units.md` (the cavalry gate), `17-ui-controls.md`
  (tasks in the Faction panel, the coal entry), `docs/design/roadmap.md` (12c built), wiki articles touched
  above plus `trade.md`, `minerals-and-goods.md`, `faction-meters.md`, `events.md`
- Test: `src/data/content/base-pack.test.ts`, `tests/e2e/federation.spec.ts`

- [ ] **Step 1: Write the failing tests**
  - `base-pack.test.ts`:
    - "every faction's starting gold holds" still passes; Seirone's first-month tax unchanged from master
      (coal touches production, not tax) — pin it.
    - "two years as Seirone and as Madhyavar" are deterministic and in the speed budget (the existing two-year
      helper).
    - "five years as Seirone with a reasonable player": bribes each member once a year, answers events with the
      help option, builds one more mine in a coal province: Federation Dominance never falls below 30, no member
      leaves, the coal met share stays at least 50%.
    - "the wiki's articles and order" gains coal, federation-dominance, federation, reclaim-aravell,
      kush-unification.
  - `tests/e2e/federation.spec.ts` (content copied with `defaultCountry` `seirone`, as `slaves.spec.ts` does):
    the top bar shows a coal entry; opening the Faction panel and taking "Bribe Sarga" raises Federation
    Dominance from 50 to 55 in the top bar.
- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm vitest run src/data/content/base-pack.test.ts` and `pnpm build:e2e && pnpm exec playwright test tests/e2e/federation.spec.ts`
  Expected: FAIL (the five-year run and e2e until the data and UI agree; then fix only data or a real bug).
- [ ] **Step 3: Make them pass**; write the docs ("As built in Phase 12c" lists every value above and
  Decisions 1–19 as built) and the wiki.
- [ ] **Step 4: Run the whole ready check**
  Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`
  Expected: all pass.
- [ ] **Step 5: Commit**
  `git commit -m "test(federation): the base game holds with Seirone and Kush unification; docs and e2e"`
