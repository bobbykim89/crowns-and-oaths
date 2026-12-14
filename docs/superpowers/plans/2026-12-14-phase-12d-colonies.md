# Phase 12d: Leon and its Colonies Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Leon its crossroads: Bond with Colonies (its bands, manpower following the bond, its inputs and the
colonial link), emigration, exploring and settling native land with the natives' response, Leon's events (the
colonies' request, the Expedition, grievances, the outside pressure) and the colonies breaking away together.

**Architecture:** Bond is an ordinary 12a country meter on the `leon` faction with one new field, `covers`: its
band effects reach only the country's **colonies** (provinces in the covered regions, or settled by it), and
the colonies' manpower scales with its value. Its inputs read a monthly tally of buildings finished and colonies
settled, and the player's naval dominance on the colonial lanes. Colonization is code: a per-province site
(`exploring` → `explored` → `settling`) moved by two commands and a daily step; resisting natives are a rebel army
on unowned land. The breakaway is a 12a great revolt to a new dormant country. Events, the Expedition decision
and the two tasks are data, with three small new event tools.

**Tech Stack:** TypeScript, React, Vitest, Playwright, Zod (via `src/data/zod.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-11-phase-12-faction-mechanics-design.md` (Intent; Decided; the shared
machinery; "Rules: Leon (12d)"; UI; Data; Non-goals; Anti-goals; Testing; Names still open). Builds on 12a, 12b
and 12c, merged as PR #34, #35 and #36 (their plans in `docs/superpowers/plans/` name the machinery). Design
sources: `docs/design/15-faction-mechanics.md` (Leon), `14-events-decisions.md` (Leon's events, the Expedition).

## Global Constraints

- `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`; rules take
  their data as arguments; randomness only through `src/sim/dice.ts`.
- Every number is a tuning value in `content/base/` (`common/factions.json` unless named), never in code.
  Amounts are `Fixed` (millionths); meter values are Fixed points.
- Every string the player reads is a localization key in `content/base/localization/en/` named in
  `src/ui/text-keys.ts`: event, task, decision, notice, band, cause and country texts included.
- Zod: `import { z } from '../zod'`. TDD: each step's test is written and seen to fail before the code.
- **Player only (spec):** only the player's meters move and only the player's bands count. Every Leon event and
  decision carries `isPlayer`. Manpower following the bond, the colonial link and emigration apply only to the
  player (Decisions 4). Colony sites belong to the country that made them; only Leon's faction may explore.
- **Anti-goals (spec):** a meter that only shows a number; a number the bond changes without its line in the
  tooltip; the base game breaking (determinism, the speed budget, no great revolt in a reasonable player's first
  five years); text in code.
- **Bond (spec):** 0–100, start 60, drift −0.5 a month. Covers the `leon_colonies` and `eastern_isles` regions and
  every province Leon settles. A colony gives its manpower × bond ÷ 100. Bands: **50+** the colonies' production
  and luxuries +10%, sliding to +25% at 100; **below 20** each colony adds (20 − bond) × 0.5% to its monthly
  revolt risk; **0** the colonies break away together (a great revolt to the dormant colonial country, 6
  months). Inputs: +2 per building finished in a colony (infrastructure levels included); +3 per colony settled;
  −1 a month while Leon's average dominance over the colonial sea lanes is below 50%.
- **Emigration (spec):** each year the mainland loses 0.2% of its people to the colonies (doubled while stability
  is below 40), spread over the colonies by population.
- **Colonization (spec):** Leon only, on unowned land next to a Leon colony (the jungle and the Unknown Land).
  Explore: 30 gold, 10 food, 4 months; then 40% welcome, 40% trade, 20% resist (a native rebel army appears and
  must be beaten). Settle: 50 gold, 20 food, 1,000 manpower, 12 months; the province becomes Leon's colony.
  Jungle and mountain provinces cost and take 50% more.
- **Events (spec):** `events/leon.json`: Request from colonies (a task), the Expedition (also a decision, 5-year
  cooldown; 25% / 50% / 25%), colonial grievances, and the outside pressure: Mercian raiders on the colonial
  lanes, Muberk's demands at sea, Aidmir's envoys. About 8 events.
- **Names still open (spec):** Leon's colonial country ships as the placeholder "The Free Colonies".

## Decisions this plan makes (for the developer to check)

1. **Branch `phase-12/leon`** (the developer approved it), not the spec's `phase-12/colonies`.
2. **A colony** is a province its owner holds in a region the owner's covering meter names, or one it settled
   (`ProvinceState.colony: true`, set by settling). Changing owner clears the flag: a settled colony someone else
   takes is ordinary land, and stays so if Leon takes it back. A covered-region province is a colony whenever Leon
   holds it.
3. **`covers` on a meter** (`{ regions, manpower }`): its band effects reach only the colonies, never the
   country; it may use `production`, `luxuries` (new, percent) and `revolt.risk`. `luxuries` and `revolt.risk`
   stay province stats: only a regional or covering meter may use them (a load error otherwise).
4. **Player only:** colony manpower × bond ÷ 100, the link input and emigration count only for the player, like
   coal. An AI Leon keeps its full manpower and nobody emigrates.
5. **The colonial lanes** are `sapphire_sea` (touches Leon and its colonies) and `colonial_strait`, in
   `scenarios/149/scenario.json` as `colonialLanes` (the spec's place for them). Leon's one starting fleet holding
   Sapphire Sea makes the average 50%, which is not below 50%. With no lanes listed the input gives 0.
6. **The tally:** buildings finished in a colony and colonies settled are counted in `FactionState.tally`
   (`{ built, settled }`) as they happen and moved into the meter on the 1st (as inputs, so the Faction panel lists
   them as this month's causes), then reset.
7. **Natives' responses:** **welcome**: settling there takes half as long; **trade**: 25 gold at once;
   **resist**: a rebel army of max(1, ⌊people ÷ 20,000⌋) regiments (`natives.peoplePerRegiment`, its own value, so
   a jungle province raises 3–5, not 7–10). It doesn't disband while the site says `resist`; it doesn't march;
   beaten, it is gone and settling is open.
8. **A settled colony** keeps the natives' people and gains the 1,000 settlers (the manpower spent); it is a
   **core at once**, with no buildings and its infrastructure as it was. Explored land stays explored. Several sites may run
   at once, one per province. Jungle and mountains raise gold, food, manpower and months by 50%, rounded up.
9. **A site ends** if its province gains an owner, or no Leon colony borders it any more, before it finishes:
   nothing is refunded, and a notice says so.
10. **The breakaway:** cause `leon_colonies_rising` → dormant `leon_free_colonies` (government `kingdom`,
    culture and roster `leon`), wait 6 months, no defectors, bond reset to 30 (the 12a rule). Its provinces are
    every colony Leon holds when the bond is at 0 on a 1st.
11. **Emigration** runs on 1 January, after the month closes: each mainland province (Leon's, not a colony, not
    outside the economy) loses round(people × 0.2%) (0.4% below stability 40); the total is shared over the
    colonies not outside the economy by population (`shareOut`), slaves and free changing together. A notice
    says how many left. No colonies or no mainland: nobody moves.
12. **New event tools** (each with its Zod schema, content checks, tooltip line): condition `colony` (the event's
    province is a colony of its owner) and `infrastructureBelowMax`; effect `equipment` (like `goods`: taken up
    front, "Not enough equipment"); task condition `infrastructure` (the task's province, still the player's,
    has a higher infrastructure level than when the task began). `OpenTask` gains `province` and `level`, set
    when a province event's option starts a task.
13. **The Expedition** pays 50 gold, 10 equipment and 30 days of the country's food, sets the flag
    `expedition_out` and starts the task `expedition` (`wait`, 12 months), whose success clears the flag and rolls
    a gamble: **best** 25% (200 gold, 60 days of food, bond +8), **normal** 50% (80 gold, bond +2), **worst** 25%
    (bond −5, stability −5). The event and the decision (`leon_expedition`, 60-month cooldown) both need the flag
    unset, so only one expedition is out at a time.

## Review Focus

1. **A colony changing hands:** a settled colony taken by Mercia in a peace is ordinary land (no bond effects, no
   manpower scaling); taken back by Leon it stays ordinary; a `leon_colonies` province taken back is a colony
   again. Test in Task 1.
2. **A site whose land changes under it:** the only bordering colony breaks away mid-settle; the site ends with a
   notice and the province stays unowned. Test in Task 6.
3. **Leon's army on native land:** an army entering unowned jungle with no natives fights nothing, besieges
   nothing and occupies nothing; with resisting natives it fights them and, winning, opens settling. Test in
   Task 6.
4. **Bond at 0 on two 1sts running:** the colonies' revolt rises once; the second 1st waits (a cause already
   risen waits). With no colonies left, nothing rises and nothing throws. Test in Task 4.
5. **Emigration with odd shapes:** Leon with no colonies, or only colonies; a mainland province of 1 person;
   colonies all in revolt. People are never lost or made up (Σ before = Σ after). Test in Task 5.

---

### Task 1: Colonies and the covering meter

**Files:**
- Modify: `src/sim/faction-rules.ts` (`MeterRules.covers`, `FACTION_STATS.luxuries`, `PROVINCE_STATS`, `isColony`,
  `coloniesOf`), `src/sim/economy-state.ts` (`ProvinceState.colony?: true`), `src/sim/ownership.ts`
  (`cedeProvince` drops `colony`), `src/sim/meters.ts` (`factionLines` skips covering meters;
  `provinceFactionLines` adds them on colonies), `src/sim/province-output.ts` (production and luxuries read the
  province's lines), `src/data/content/faction-content.ts` (schema and checks), `content/base/common/factions.json`
  (the bond meter), `content/base/localization/en/factions.yaml`, `src/ui/faction-text.ts`,
  `src/ui/economy-view.ts`, `src/ui/text-keys.ts`, `src/sim/test-rules.ts` (`withColonies`)
- Test: `src/sim/colonies.test.ts` (new), `src/sim/province-output.test.ts`, `src/sim/stability.test.ts`,
  `src/data/content/faction-content.test.ts`, `src/ui/economy-view.test.ts`

**Interfaces:**
- Produces:
  - `MeterRules.covers?: { regions: readonly string[]; manpower: boolean }`
  - `isColony(state: GameState, rules: GameRules, province: string): boolean`: true when the owner has a covering
    meter and the province is in one of its regions or has `colony: true`
  - `coloniesOf(state: GameState, rules: GameRules, country: string): string[]` (map order)
  - `coveringMeter(rules: GameRules, country: string): MeterRules | undefined`
  - `PROVINCE_STATS: ReadonlySet<string>` = `revolt.risk`, `luxuries` (replaces `REGIONAL_STATS`)
  - `provinceFactionNotes(game, rules, province, stat, text): string[]` in `src/ui/faction-text.ts`
  - test helper `withColonies(edit?)`: `testRules()` with `north`'s faction `leon` holding the bond meter as in
    data, covering region `east`, colonization regions `['east']`; `c` owned by `north` (a colony), `d` unowned
    (next to `a` and `c`); `colonialLanes: ['south_sea']`

- [ ] **Step 1: Write the failing tests**

```ts
// src/sim/colonies.test.ts
test('a colony is a province of a covered region, or one its owner settled', () => {
  const rules = withColonies()
  let s = newGame(rules, 1, 'north')
  expect(coloniesOf(s, rules, 'north')).toEqual(['c'])
  s = { ...s, provinces: { ...s.provinces, d: { ...s.provinces.d!, owner: 'north', colony: true } } }
  expect(isColony(s, rules, 'd')).toBe(true)
  expect(isColony(s, rules, 'a')).toBe(false)
})
test('a settled colony that changes hands is ordinary land, even back with its settler', () => {
  // d settled by north, ceded to south, ceded back: not a colony. c (covered region) ceded and back: a colony.
  expect(isColony(back, rules, 'd')).toBe(false)
  expect(isColony(back, rules, 'c')).toBe(true)
})
test("the bond's bands reach only the colonies", () => {
  // bond 100: c's production lines include { meter: 'bond', amount: percent(25) }; a's none; factionBonus 0.
  expect(provinceFactionLines(s, rules, 'c', 'production')).toEqual([{ meter: 'bond', amount: percent(25) }])
  expect(provinceFactionLines(s, rules, 'a', 'production')).toEqual([])
  expect(factionBonus(s, rules, 'north', 'production')).toBe(0)
})
test('the bond slides from +10% at 50 to +25% at 100, and gives nothing below 50', () => {
  // at 50 → percent(10), 75 → percent(17.5), 100 → percent(25), 49 → no line
})
test("an AI's bond gives nothing", () => { /* north not the player: no lines */ })
```

```ts
// src/sim/province-output.test.ts
test("a colony's production and luxuries carry the bond's band", () => {
  // stability at base, no ruler bonus: c's farming at bond 100 = at bond 40 × 1.25; its luxuries × 1.25 × 1.25
  // (production's term, then luxuries')
})
// src/sim/stability.test.ts
test('a colony below bond 20 adds (20 − bond) × 0.5% to its revolt risk', () => {
  // bond 10: provinceFactionBonus(c, 'revolt.risk') = percent(5); a: 0
})
// src/data/content/faction-content.test.ts
test('luxuries is only for a regional or covering meter', () => { /* a plain meter using it: a load problem */ })
test("a meter's covered region must exist", () => { /* covers.regions ['nowhere']: a load problem */ })
// src/ui/economy-view.test.ts
test("a colony's output tooltip names the bond's bonus", () => {
  // bond 100: c's farming breakdown notes include 'Bond with Colonies +25%'; a's don't
})
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm vitest run src/sim/colonies.test.ts src/sim/province-output.test.ts src/sim/stability.test.ts src/data/content/faction-content.test.ts src/ui/economy-view.test.ts`
Expected: FAIL (`isColony` not exported; `covers` unknown to the schema; no `luxuries` stat).

- [ ] **Step 3: Implement**

- `faction-rules.ts`: the interfaces above. `luxuries: 'percent'` in `FACTION_STATS`.
- `meters.ts`: `factionLines` skips a meter with `covers`. `provinceFactionLines` adds, for a covering meter of the
  owner (player only), its band at the meter's value when `isColony(province)`.
- `province-output.ts`: `worked` adds `provinceFactionBonus(state, rules, key, 'production')`; luxuries become
  `mul(worked(luxuries), ONE + provinceFactionBonus(…, 'luxuries'))`.
- `cedeProvince`: the province's `colony` is dropped on every change of owner.
- `faction-content.ts`: `covers: { regions: string[], manpower?: boolean }` (manpower defaults false); a covered
  region that isn't on the map, and a `PROVINCE_STATS` stat on a meter that is neither regional nor covering, are
  load problems.
- `factions.json`, the `leon` faction:

```json
{
  "id": "bond", "min": 0, "max": 100, "start": 60, "drift": -0.5,
  "covers": { "regions": ["leon_colonies", "eastern_isles"], "manpower": true },
  "bands": [
    { "from": 0, "effects": [{ "stat": "revolt.risk", "percent": 10, "to": 0 }] },
    { "from": 20, "effects": [] },
    { "from": 50, "effects": [
      { "stat": "production", "percent": 10, "to": 25 },
      { "stat": "luxuries", "percent": 10, "to": 25 }
    ] }
  ]
}
```

  (Task 3 adds its inputs, Task 4 its trigger.)
- Text: `meter.bond.name` "Bond with Colonies"; band names `separatist` / `distant` / `loyal` under
  `meter.bond.band`; a colony's output tooltip line through `provinceFactionNotes` ("Bond with Colonies +25%").

- [ ] **Step 4: Run them to verify they pass**, then `pnpm test` (the full suite; base-pack pins on Leon's starting
  output may move: Leon's colonies at bond 60 gain +13% production, which is the spec's rule; update the pin with
  that reason in the commit).

- [ ] **Step 5: Commit**: `feat(colonies): Bond with Colonies reaches only Leon's colonies`

### Task 2: Manpower follows the bond

**Files:**
- Modify: `src/sim/manpower.ts` (`draftablePeople`), `src/ui/economy-view.ts` (manpower tooltip),
  `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/sim/manpower.test.ts`, `src/ui/economy-view.test.ts`

**Interfaces:**
- Consumes: `coveringMeter`, `isColony` (Task 1).
- Produces: `colonyManpowerShare(state, rules, country): Fixed | null`: value ÷ max of the player's covering meter
  with `manpower: true`; null otherwise.

- [ ] **Step 1: Write the failing tests**

```ts
test("a colony's people count toward manpower by the bond", () => {
  // withColonies, north the player: bond 60 → draftablePeople = a + b + e + ⌊c × 0.6⌋; bond 100 → all; 0 → none of c
})
test("an AI's colonies count in full", () => { /* north not the player: c in full */ })
test('the manpower tooltip names the bond', () => {
  // notes include 'Bond with Colonies 62: colonies give 62% of their manpower'
})
```

- [ ] **Step 2: Run, expect FAIL** (`colonyManpowerShare` missing; people unscaled).
- [ ] **Step 3: Implement**: in `draftablePeople`, a colony's free people × the share, rounded down, before the
  non-core cut. Tooltip key `ui.manpower.covered`: `'{meter} {value}: colonies give {percent}% of their manpower'`.
- [ ] **Step 4: Run, expect PASS**, then `pnpm test`. A base-pack pin on Leon's starting manpower (if any) drops by the
  spec's rule: colonies 3.06M at 60%.
- [ ] **Step 5: Commit**: `feat(colonies): a colony's manpower follows the bond`

### Task 3: The bond's inputs and the colonial link

**Files:**
- Modify: `src/sim/faction-rules.ts` (`MeterInput` kinds, `FactionState.tally`), `src/sim/meters.ts`
  (`METER_INPUTS`, the tally's reset after the month's step), `src/sim/construction.ts` (counts a colony's
  finished building or level), `src/sim/game.ts` (`GameRules.start.colonialLanes`),
  `src/data/content/faction-content.ts`, `src/data/content/load-content.ts` and the scenario schema,
  `content/base/scenarios/149/scenario.json`, `content/base/common/factions.json`, `src/ui/faction-view.ts`
  (`CAUSE_TEXT`), `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/sim/meters.test.ts`, `src/sim/construction.test.ts`, `src/data/content/load-content.test.ts`,
  `src/ui/faction-view.test.ts`

**Interfaces:**
- Produces:
  - `MeterInput` gains `{ kind: 'colonyBuildings'; amount: Fixed }`, `{ kind: 'coloniesSettled'; amount: Fixed }`,
    `{ kind: 'colonialLink'; below: Fixed; amount: Fixed }` (`below` in dominance points, data `"below": 50`)
  - `FactionState.tally?: { built: number; settled: number }`
  - `countColonyWork(state, rules, country, kind: 'built' | 'settled'): GameState`: adds one for the player only
  - `laneDominance(state, rules): Fixed`: the average of the player's dominance over `rules.start.colonialLanes`
    in Fixed points as `dominanceOf` gives them; 0 with none listed
- Consumed by Task 6 (`countColonyWork(…, 'settled')`).

- [ ] **Step 1: Write the failing tests**

```ts
test('each building finished in a colony raises the bond 2 on the 1st', () => {
  // a mine finishing in c and an infrastructure level in c in one month → causes include
  // { cause: 'colonyBuildings', amount: fixed(4) }; the 1st moves bond by drift + 4; tally resets to 0
})
test('a building finished on the mainland counts nothing', () => { /* finish in a: tally unchanged */ })
test('each colony settled raises the bond 3', () => { /* tally.settled 1 → cause coloniesSettled +3 */ })
test('the link costs 1 a month while the lanes average below 50%', () => {
  // dominance south_sea 40 → cause colonialLink −1; 50 → none; no lanes listed → none
})
test('the scenario names its colonial lanes, each a sea zone', () => { /* 'nowhere': a load problem */ })
test('the Faction panel names the bond causes', () => {
  // 'Buildings finished in colonies +4', 'Colonies settled +3', 'Colonial lanes −1'
})
```

- [ ] **Step 2: Run, expect FAIL**.
- [ ] **Step 3: Implement**: the inputs read `tally` and `laneDominance`; `metersMonth` clears `tally` after the
  triggers; `advanceConstruction` calls `countColonyWork` when a building or level finishes in a colony. Data:

```json
"inputs": [
  { "kind": "colonyBuildings", "amount": 2 },
  { "kind": "coloniesSettled", "amount": 3 },
  { "kind": "colonialLink", "below": 50, "amount": -1 }
]
```

  and `"colonialLanes": ["sapphire_sea", "colonial_strait"]` in `scenario.json` (one line, before `meters`).
  Causes text: `colonyBuildings: Buildings finished in colonies`, `coloniesSettled: Colonies settled`,
  `colonialLink: Colonial lanes (dominance below 50%)`.
- [ ] **Step 4: Run, expect PASS**; `pnpm test`.
- [ ] **Step 5: Commit**: `feat(colonies): buildings, new colonies and the colonial lanes move the bond`

### Task 4: The colonies break away

**Files:**
- Modify: `src/sim/faction-rules.ts` (`MeterTrigger` `coloniesRise`), `src/sim/meters.ts` (`METER_TRIGGERS`),
  `content/base/common/factions.json` (trigger, cause), `content/base/common/countries.json`
  (`leon_free_colonies`), `content/base/localization/en/countries.yaml`, `src/data/content/faction-content.ts`
- Test: `src/sim/colonies.test.ts`, `src/data/content/base-pack.test.ts` (dormant count)

**Interfaces:**
- Produces: `MeterTrigger` `{ kind: 'coloniesRise'; atMost: Fixed; cause: string }`: at or below `atMost`, its
  cause rises in every colony the country holds (`startGreatRevolt`).

- [ ] **Step 1: Write the failing tests**

```ts
test('at bond 0 the colonies rise together and break away after 6 months', () => {
  // bond 0 on a 1st: greatRevolts [{ cause: 'leon_colonies_rising', provinces: ['c'] }]; rebels in c;
  // unbeaten 6 months: c owned by the dormant country, awake; bond reset to 30
})
test('a second 1st at 0 raises nothing more', () => { /* greatRevolts length stays 1 */ })
test('with no colonies the bond at 0 raises nothing', () => { /* c ceded away: no revolt, no throw */ })
test('beaten, the revolt ends and the bond is 30', () => {})
```

  Base pack: the dormant countries pin gains `leon_free_colonies`.
- [ ] **Step 2: Run, expect FAIL**.
- [ ] **Step 3: Implement**. Data: trigger `{ "kind": "coloniesRise", "atMost": 0, "cause": "leon_colonies_rising" }`;
  cause `{ "id": "leon_colonies_rising", "to": "leon_free_colonies", "waitMonths": 6, "defectOneIn": 0, "reset":
  { "meter": "bond", "value": 30 } }`; country line `{"id":"leon_free_colonies","color":"#c9a227","playable":false,
  "government":"kingdom","culture":"leon","roster":"leon","dormant":true}` with name "The Free Colonies"
  (placeholder) and its ruler titles as `free_aravell`'s.
- [ ] **Step 4: Run, expect PASS**; `pnpm test`.
- [ ] **Step 5: Commit**: `feat(colonies): at bond 0 the colonies break away together`

### Task 5: Emigration

**Files:**
- Create: `src/sim/emigration.ts`
- Modify: `src/sim/faction-rules.ts` (`FactionRules.emigration`), `src/sim/game.ts` (1 January, after
  `closeMonth`), `src/sim/succession.ts` (`Notice` `emigrated`), `src/data/content/faction-content.ts`,
  `content/base/common/factions.json`, `src/ui/event-view.ts`, `src/ui/text-keys.ts`, `ui.yaml`
- Test: `src/sim/emigration.test.ts`

**Interfaces:**
- Produces: `FactionRules.emigration: { faction: string; share: Fixed; belowStability: Fixed; times: number } |
  null` (data `{ "faction": "leon", "percent": 0.2, "belowStability": 40, "times": 2 }`);
  `emigrationYear(state, rules): GameState`; notice `{ notice: 'emigrated'; country; people: number }`.

- [ ] **Step 1: Write the failing tests**

```ts
test('each 1 January 0.2% of the mainland moves to the colonies by population', () => {
  // a 100,000, b 50,000, e 50,000 → 200 + 100 + 100 leave; c gains 400; Σ people unchanged; a notice of 400
})
test('below stability 40 twice as many leave', () => { /* 0.4% */ })
test('nobody moves without colonies, without a mainland, or for an AI', () => {})
test('colonies in revolt take nobody; with all in revolt, nobody moves', () => {})
test('a province of 1 person loses nobody, and people are never lost', () => { /* Σ before = Σ after */ })
```

- [ ] **Step 2: Run, expect FAIL**.
- [ ] **Step 3: Implement** per Decisions 11, with `shareOut` from `month.ts` and `withPopulation` so slaves and
  free move by their shares. Notice text: `'{people} people left the mainland for the colonies.'`
- [ ] **Step 4: Run, expect PASS**; `pnpm test`.
- [ ] **Step 5: Commit**: `feat(colonies): the mainland emigrates to the colonies each year`

### Task 6: Exploring and settling native land

**Files:**
- Create: `src/sim/colonization.ts`, `src/sim/colony-commands.ts`
- Modify: `src/sim/faction-rules.ts` (`FactionRules.colonization`), `src/sim/game.ts` (`GameState.colonization`,
  `advanceDay` after `advanceConstruction`), `src/sim/commands.ts` (dispatch), `src/sim/rebels.ts`
  (`raiseRebels` takes `peoplePerRegiment`; `rebelsDay` keeps resisting natives), `src/sim/succession.ts`
  (notices `explored`, `settled`, `siteLost`), `src/sim/index.ts` (exports), `src/data/content/faction-content.ts`,
  `content/base/common/factions.json`
- Test: `src/sim/colonization.test.ts`

**Interfaces:**
- Consumes: `isColony`, `coloniesOf` (Task 1), `countColonyWork` (Task 3), `cedeProvince`, `raiseRebels`.
- Produces:
  - `FactionRules.colonization: ColonizationRules | null`:
    `{ factions: string[]; regions: string[]; explore: SiteCost; settle: SiteCost & { manpower: number };
    harder: { terrains: string[]; percent: Fixed }; responses: { id: 'welcome' | 'trade' | 'resist'; chance:
    Fixed; settleTime?: Fixed; gold?: Fixed }[]; natives: { peoplePerRegiment: number } }`,
    `SiteCost = { gold: Fixed; food: Fixed; months: number }`
  - `GameState.colonization: Readonly<Record<string, ColonySite>>`,
    `ColonySite = { country: string; stage: 'exploring' | 'explored' | 'settling'; until: number | null;
    response: 'welcome' | 'trade' | 'resist' | null }`
  - `ColonyCommand = { type: 'explore'; province: string } | { type: 'settle'; province: string }`,
    `isColonyCommand`, `colonyCommandRefusal(state, rules, country, command): Refusal | null`,
    `applyColonyCommand`
  - `siteCost(rules, province, stage: 'explore' | 'settle', response): { gold; food; manpower; months }`
  - `colonizable(state, rules, country, province): boolean`
  - `colonizationDay(state, rules): GameState`

Data:

```json
"colonization": {
  "factions": ["leon"],
  "regions": ["jungle", "unknown_land"],
  "explore": { "gold": 30, "food": 10, "months": 4 },
  "settle": { "gold": 50, "food": 20, "manpower": 1000, "months": 12 },
  "harder": { "terrains": ["jungle", "mountains"], "percent": 50 },
  "responses": [
    { "id": "welcome", "percent": 40, "settleTimePercent": 50 },
    { "id": "trade", "percent": 40, "gold": 25 },
    { "id": "resist", "percent": 20 }
  ],
  "natives": { "peoplePerRegiment": 20000 }
}
```

- [ ] **Step 1: Write the failing tests** (with `withColonies`; `d` is plains, so a `withColonies` edit makes it jungle
  for the harder cases)

```ts
test('Leon explores unowned land next to a colony: 30 gold, 10 food, 4 months', () => {
  // explore d: stock −30 gold −10 food (ledger lines), site { stage: 'exploring', until: day + 4 months }
})
test('exploring is refused: not Leon, owned land, not next to a colony, outside the regions, already a site, too poor', () => {
  // each refusal's reason: 'ui.colony.notLeon' | 'ui.colony.owned' | 'ui.colony.notNext' | 'ui.colony.notNative'
  // | 'ui.colony.site' | 'ui.event.needGold' | 'ui.event.needFood'
})
test('jungle costs and takes 50% more', () => { /* 45 gold, 15 food, 6 months; settle 75, 30, 1,500, 18 */ })
test('explored, the natives answer 40/40/20 by the dice', () => {
  // a seed for each: welcome → site explored; trade → +25 gold; resist → rebels ⌊people ÷ 20,000⌋ in d
})
test("resisting natives don't disband, march or take land", () => { /* 60 days on: same army in d, d unowned */ })
test("Leon's army beats the natives and settling opens", () => {
  // army in d → battle → natives annihilated; settle no longer refused 'ui.colony.natives'
})
test("an army on native land with no natives fights, besieges and occupies nothing", () => {})
test('settling: 50 gold, 20 food, 1,000 manpower, 12 months; welcome halves the time', () => {})
test('settled, the province is a core colony of Leon with its people and the settlers, and the bond tally +1', () => {
  // d.owner 'north', d.colony true, d.conquest null, population before + 1,000, tally.settled 1, notice 'settled'
})
test('a site whose land is taken, or no longer borders a colony, ends with a notice and no refund', () => {})
```

- [ ] **Step 2: Run, expect FAIL**.
- [ ] **Step 3: Implement** per Decisions 7–9. The response roll uses `nextFloat` in the order of `responses`.
  `rebelsDay` keeps a rebel army on unowned land whose site's response is `resist`. Settling calls `cedeProvince`
  then sets `colony: true`, `conquest: null`, the population, and `countColonyWork(…, 'settled')`. Refusal text
  keys go in Task 7 with the UI.
- [ ] **Step 4: Run, expect PASS**; `pnpm test`.
- [ ] **Step 5: Commit**: `feat(colonies): Leon explores and settles native land`

### Task 7: The province panel's colony actions

**Files:**
- Create: `src/ui/colony-view.ts`
- Modify: `src/ui/ProvincePanel.tsx` (prop `colony?: ColonyView | null`), `src/ui/App.tsx`,
  `src/ui/event-view.ts` (the three notices), `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/ui/colony-view.test.ts`, `src/ui/ProvincePanel.test.tsx`

**Interfaces:**
- Consumes: Task 6's exports.
- Produces: `colonyView(game, rules, text, player, province): ColonyView | null`,
  `ColonyView = { line: string | null; action: { label: string; cost: string; command: ColonyCommand;
  refusal: string | null } | null; status: string | null }`

- [ ] **Step 1: Write the failing tests**

```ts
test("a colony shows 'Colony · Bond with Colonies 60'", () => {})
test('native land next to a colony offers Explore with its cost, greyed with its reason', () => {
  // label 'Explore', cost '30 gold · 10 food · 4 months'; too poor → refusal 'Not enough gold'
})
test("exploring shows the months left; explored shows the natives' answer and Settle", () => {
  // 'Exploring: 3 months left'; 'The natives trade with us'; Settle '50 gold · 20 food · 1,000 manpower · 12 months'
})
test('resisting natives grey Settle until beaten', () => { /* refusal 'The natives resist: beat their army first' */ })
test('no colony view for another faction, or land no colony borders', () => {})
// ProvincePanel.test.tsx
test('the province panel shows the colony line and its action button, and the button gives the command', () => {})
```

- [ ] **Step 2: Run, expect FAIL**.
- [ ] **Step 3: Implement**. The button is a `GameButton` with the cost and the refusal in its tooltip, as the build
  buttons are; a wiki link to `colonization`. Notices: explored (`'Our explorers reached {province}: {answer}.'`),
  settled (`'{province} is our newest colony.'`), siteLost (`'Our settlers left {province}.'`).
- [ ] **Step 4: Run, expect PASS**; `pnpm test`.
- [ ] **Step 5: Commit**: `feat(colonies): the province panel explores and settles`

### Task 8: Leon's events, the Expedition and the colonies' request

**Files:**
- Create: `content/base/common/events/leon.json`
- Modify: `src/sim/event-rules.ts` (conditions `colony`, `infrastructureBelowMax`; effect `equipment`;
  `TaskCondition` `infrastructure`), `src/sim/event-effects.ts` (the conditions, `equipment`, `upfrontCost` and
  `paymentProblem` with equipment, `task` recording `province` and `level`), `src/sim/economy-state.ts`
  (`OpenTask.province?`, `level?`), `src/sim/tasks.ts`, `src/data/content/event-schemas.ts`,
  `src/data/content/event-content.ts`, `content/base/common/tasks.json`, `content/base/common/decisions.json`,
  `content/base/localization/en/events.yaml`, `ui.yaml`, `src/ui/event-view.ts` (effect lines), `src/ui/text-keys.ts`
- Test: `src/sim/event-effects.test.ts`, `src/sim/tasks.test.ts`, `src/data/content/load-content.test.ts`,
  `src/ui/event-view.test.ts`

**Interfaces:**
- Consumes: `isColony` (Task 1).
- Produces: `Condition` `{ kind: 'colony' }`, `{ kind: 'infrastructureBelowMax' }`; `PlainEffect`
  `{ kind: 'equipment'; amount: Fixed }`; `TaskCondition` `{ kind: 'infrastructure' }`; refusal
  `'ui.event.needEquipment'`.

Events (each `who: ["leon"]`, weight 4, cooldown 36, `isPlayer`, default the second option):

| id | scope | conditions | options |
|---|---|---|---|
| `leon_colony_request` | province | `colony`, `infrastructureBelowMax`, flag `colony_request` unset | **accept**: flag `colony_request`, task `colony_request`; **ignore**: bond −3 |
| `leon_expedition` | country | flag `expedition_out` unset | **send**: gold −50, equipment −10, food −30 days, flag `expedition_out`, task `expedition`; **stay**: nothing |
| `leon_grievances` | country | bond below 50 | **concede**: gold −1 month of tax, bond +5; **refuse**: bond −5 |
| `leon_governor` | country | — | **colonial_born**: bond +8, stability −3; **mainland_noble**: bond −4, stability +3 |
| `leon_mercian_raiders` | province | `colony`, `shore` | **escort**: gold −0.5 month of tax, bond +2; **let_be**: local stability −10 for 6 months, bond −3 |
| `leon_muberk_demands` | country | — | **pay**: gold −1 month of tax, relation Muberk +10; **refuse**: relation Muberk −15, bond +2 |
| `leon_aidmir_envoys` | country | — | **welcome**: relation Aidmir +15, bond −2; **send_away**: relation Aidmir −10 |
| `leon_colonial_fair` | country | bond at least 50 | **attend**: gold −20, bond +4; **decline**: nothing |

Tasks (`tasks.json`): `colony_request` (12 months, `infrastructure`; success bond +5 and flag `colony_request`
cleared; failure bond −5 and the flag cleared); `expedition` (12 months, `wait`; success the flag `expedition_out`
cleared and the gamble of Decisions 13; failure only clears the flag, and never runs, since `wait` is met at its
deadline). Decision
`leon_expedition` (`who: ["leon"]`, 60-month cooldown, conditions `isPlayer`, flag `expedition_out` unset; effects
as the event's **send**).

- [ ] **Step 1: Write the failing tests**

```ts
test('the colony condition holds for a colony province, and infrastructureBelowMax below the max level', () => {})
test('equipment is taken up front: not enough refuses the option', () => {
  // equipment 5, effect −10 → paymentProblem 'ui.event.needEquipment'; enough → stock −10, ledger events −10
})
test("a province event's task remembers its province and level, and is met when a level is built there", () => {
  // accept on c at level 2 → OpenTask { province: 'c', level: 2 }; c reaches 3 → success, bond +5, flag cleared
})
test('the infrastructure task fails when the province is lost before a level is built', () => {})
test('one expedition at a time: the decision is refused while one is out', () => {})
test('the expedition returns after 12 months with one of its three outcomes', () => {
  // three seeds → best (gold +200, bond +8) / normal (+80, +2) / worst (bond −5, stability −5); flag cleared
})
test("Leon's events load and each option's effects show in its tooltip", () => {})
```

- [ ] **Step 2: Run, expect FAIL**.
- [ ] **Step 3: Implement**. Texts in `events.yaml` under `event.<id>` (title, body, options) and `task.<id>`; the
  decision under `decision.leon_expedition`. Effect line `'{amount} equipment'`.
- [ ] **Step 4: Run, expect PASS**; `pnpm test`.
- [ ] **Step 5: Commit**: `feat(colonies): Leon's events, the Expedition and the colonies' request`

### Task 9: The base game, e2e, docs and wiki

**Files:**
- Modify: `src/data/content/base-pack.test.ts`, `src/ui/e2e-hook.ts` (`finishSite`), `docs/design/15-faction-mechanics.md`
  ("As built in Phase 12d"), `docs/design/14-events-decisions.md`, `docs/design/06-government.md` (the colonies'
  great revolt), `docs/design/02-factions.md` (the dormant colonial country), `docs/design/17-ui-controls.md`
  (the province panel's colony actions), `docs/design/roadmap.md` (12d built; Phase 12 done),
  `content/base/wiki/en/faction-meters.md`, `great-revolts.md`, `manpower.md`, `population.md`
- Create: `tests/e2e/colonies.spec.ts`, `content/base/wiki/en/bond-with-colonies.md`, `content/base/wiki/en/colonization.md`
- Test: those files

**Interfaces:**
- Consumes: everything above.
- Produces: e2e hook `finishSite(province: string, response: 'welcome' | 'trade' | 'resist' | null): void`: the
  player's site there finishes tomorrow, an exploration answering `response`.

- [ ] **Step 1: Write the failing tests**

```ts
// base-pack.test.ts
test("Leon's bond loads: 60, covering its 16 colonies", () => {
  // newGame as leon: meterValue bond 60; coloniesOf(leon) has 16 entries (14 leon_colonies + 2 eastern_isles)
})
test('the colonial lanes are Sapphire Sea and the Colonial Strait', () => {})
test("Leon can explore Ombrasi on the first day, and not Tolavu", () => {
  // ombrasi borders costa_serena; tolavu is archipelago_natives' land → 'ui.colony.owned'
})
// 'leon' joins the two-year run's test.each (adds up, deterministic)
test('five years as Leon with a reasonable player keeps its colonies', () => {
  // On the first day it moves its fleet to sapphire_sea; it answers each event with the option that raises
  // the bond most (else the default). Every month: bond > 0; at the end greatRevolts [], 16+ colonies,
  // at least one leon_ event asked. Logs the lowest bond.
})
test('a year of the base game as Leon runs in well under a second', () => {})
```

```ts
// tests/e2e/colonies.spec.ts
test('Leon explores and settles Ombrasi, and the bond rises for the new colony', async () => {
  // a pack copy starting as Leon; zoom to Ombrasi, click it; Explore; finishSite('ombrasi', 'welcome');
  // Play a day; the panel says 'The natives welcome us'; Settle; finishSite('ombrasi', null); Play a day;
  // the panel shows 'Colony'; the Faction panel lists 'Colonies settled +3'
})
```

- [ ] **Step 2: Run, expect FAIL** (`pnpm vitest run src/data/content/base-pack.test.ts`; `pnpm build:e2e && pnpm
  exec playwright test tests/e2e/colonies.spec.ts`).
- [ ] **Step 3: Implement** the hook behind `import.meta.env.MODE === 'e2e'`, the articles (the bond: its scale,
  bands, inputs, manpower, the link, the breakaway, emigration; colonization: explore, the answers, settle, the
  costs, jungle and mountains; both linked from `faction-meters.md`), and the docs' as-built sections with the
  values above. Make the spec's *(Proposed)* Leon values decided where built.
- [ ] **Step 4: Run, expect PASS**, then the ready check: `pnpm format:check && pnpm lint && pnpm typecheck &&
  pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`.
- [ ] **Step 5: Commit**: `test(colonies): the base game holds with Leon's colonies; docs, wiki and e2e`
