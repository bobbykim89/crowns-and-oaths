# Phase 16a: Armies Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Units get role-shaped stats and a shape label, Aidmir gets Footmen and six minors get their own units (Forest Rangers among them), a unit is ordinary for its home country, base units are raised only for a war or a great revolt and go home when it ends, and the 149 starting armies trade their base regiments for light infantry.

**Architecture:** Mostly data. `units.json` gains an optional `shape` and `home` per unit, and `rosters.json` an optional `extends`, so the minors' rosters are the minor roster plus their own units. `recruitProblem` refuses base units when the country isn't `mobilized` (in a war, or facing a great revolt). A new daily step, `demobilizeDay`, keeps `military.mobilized` (the countries whose base units are called up). Once a listed country is no longer mobilized, it sends its base regiments home and cancels their training. It stays listed until none are left.

**Tech Stack:** TypeScript, React, Vitest (+ jsdom), Playwright for e2e, Zod for content.

**Spec:** `docs/superpowers/specs/2026-12-19-phase-16-armies-navies-heritage-design.md`, section "Rules: armies (16a)" and the 16a completion criteria. Source: `docs/design/20-update-1.md#project-16-armies-navies-and-heritage`.

## Global Constraints

- Stats (attack / defense, shape): Pikemen 5/5 Defensive; Heavy Pikemen 6/10 Defensive; Arquebusiers 10/6 Aggressive; Scouts 5/4; Pistolier 6/3 Aggressive; Dagorian Nomads 5/4; Questing Knights 8/9 Defensive; Knights of the Realm 9/8 Balanced; Cataphracts 9/6 Aggressive, **50 gold**, `terrainPenaltyPercent: 50` kept; Legionary and Halberdiers 8/8 Balanced; Imperial Knights and Knights of the White Mountain 10/7 Aggressive. Every other unit is unchanged. The shape changes no rule.
- Rosters: Aidmir adds Footman. White Mountain adds Knights of the White Mountain; Black Forest adds Forest Rangers; Eccitia adds Eccitian Legionary; Dagoria adds Dagorian Nomads and Scouts; Steppe adds Cataphracts and Scouts; Ipiron and Sarga add Pikemen and Heavy Pikemen. Archipelago natives and the dormant countries keep the plain minor roster.
- Home units: Dagorian Nomads (Dagoria), Eccitian Legionary (Eccitia) and Knights of the White Mountain (White Mountain) skip only the mercenary contract and the gate at home. A special unit keeps its special cost and stats.
- Forest Rangers (`forest_rangers`): special light infantry, 6 / 4, mobility 6, 12 months, the Rangers' tags. **+100% attack and defense in forest, +50% in jungle**, with no mountain bonus.
- Base units are units of class `base` (militia, conscripts, levy farmers, levies, slave infantry). Rebels are unaffected. A mercenary regiment is never a base regiment.
- "At war" (mobilized) is a declared war, or a great revolt in `state.greatRevolts` naming the country. Local rebels don't count. At peace a base recruit is refused with "Only in a war or a great revolt".
- On the first day a country is no longer mobilized: its base regiments are disbanded as an ordinary disband (manpower back up to the maximum; Slave Infantry return nothing), its base training is cancelled with Cancel's refund, empty armies are removed (their commander unassigned), and the player gets one notice. The AI gets none.
- Starting armies: every two base regiments in an entry become one regiment of the roster's cheapest non-special light infantry (lowest gold, ties by roster order), rounded up per entry. Muberk's Conscripts become Legionaries (14 become 7).
- `src/sim/` imports nothing from render, ui, input, app or data; no `Math.random`. Zod is imported from `src/data/zod.ts`.
- Visible text goes through localization keys in `content/base/localization/en/`, named in `src/ui/text-keys.ts`.
- TDD: watch each test fail before writing the code that passes it.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Decisions this plan makes (for the developer to check)

1. **Rosters extend the minor roster.** A roster may name `extends: "minor"`. Its units are the extended roster's units followed by its own, and only one level of `extends` is allowed. Seven new rosters (`white_mountain`, `black_forest`, `eccitia`, `dagoria`, `steppe`, `ipiron`, `sarga`) take the countries' `roster` in `countries.json`. Each needs a `roster.<id>.name` key.
2. **Home is on the unit:** `"home": ["dagoria"]`. A home country recruits the unit like any other. Hiring it as a mercenary is refused at home ("Not a mercenary"), and the Military panel lists it under Recruit, not Mercenaries.
3. **Demobilization runs daily** in `militaryDay`, after battles, sieges and great revolts and before attrition and upkeep. It keeps `military.mobilized`. A base regiment whose army is in a battle or at sea waits until the army is free. Its country stays in the list until it has no base regiments or base training left. So nothing is stranded, and a war ended by any path (peace, leaving, a revolt beaten or broken away) is covered. A war ends after the military step in a day (in `warDay` or the AI's step), so its base units go home on the next day's step.
4. **"Full refund" is Cancel's refund:** gold and equipment in full, manpower up to the pool's maximum, and Slave Infantry's slaves back to the province if it is still held. The spec's "manpower back to the pool, capped at the maximum" already caps disbanding the same way.
5. **An army that loses some regiments keeps its morale share** (`atMoraleShare`), as a split does.
6. **The notice** (`wentHome`) counts regiments disbanded plus regiments in training cancelled, once a day per country, for the player only. Its title is "Our levies go home". Its text is one: "{count} levy regiment went home: we have no war left to fight." and other: "{count} levy regiments went home: we have no war left to fight."
7. **The shape is its own tooltip line** ("Defensive"), keyed `unitShape.<shape>.name`. Units have no description key today, so Forest Rangers get a name key and their wiki text, and nothing more.
8. **The base-pack test "about one regiment per 10,000 manpower"** gives way to a pinned table of every country's starting regiments. The conversion halves base regiments on purpose.
9. **White Mountain's upkeep goes past a quarter of its tax** (1.00 gold against 0.86). Its 1 levy rounds up to a spearman, as the spec's rounding says. The test "standing armies cost under a quarter of each country's tax" lists it as a named exception, and the PR flags it to the developer. Every other country stays under (measured on master before this plan).

## Review Focus

1. **A peace while a base regiment's army is in a battle** (against rebels, say) **or at sea:** the regiment stays until the army is free, then goes home. Nothing crashes, and no battle or landing is left pointing at a missing army. Pinned in Task 6.
2. **A war that ends while another begins before the next step**, or a great revolt that starts as the war ends: the country stays mobilized and nothing goes home. Pinned in Task 6.
3. **An army that holds both standing and base regiments** keeps its standing regiments, its commander and its morale share. An army left empty is removed and its commander is unassigned, not dismissed. Pinned in Task 6.
4. **Slave Infantry going home** returns no manpower and no slaves, as disbanding does today. A base-class mercenary regiment stays. Pinned in Task 6.
5. **A home unit that is also gated** recruits at home even when the home country's faction has the gate's meter below the gate, while a gated foreign country is still refused, and Aidmir still hires Eccitian Legionaries only as mercenaries. Pinned in Task 4.

---

### Task 1: The soak reports the majors' armies (baseline)

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`

**Interfaces:**
- Produces: a `Run.armies: Map<string, { start: [regiments: number, upkeep: number]; year20: [number, number] }>` for `seirone`, `aidmir`, `leon`, `mercia` and `muberk`. Regiments count every regiment in the country's armies. Upkeep is the sum of `armyUpkeep` as a number. `year20` is taken on day `start + Math.min(20, YEARS) * 365` (the last day when `YEARS < 20`).

- [ ] **Step 1: Record it in `run()` and log it** as `seed N: armies at start: seirone 6 regiments 2.4 gold, …; year 20: …`, in the same `console.log` style as the wars line. Add no `expect`: it's a report. This is test-only reporting, so there is no RED step. The ledger records that.
- [ ] **Step 2: Run** `pnpm test:soak --silent=false > <workspace>/soak-before.txt 2>&1`. Expected: 17/17 pass. Copy the three "armies" lines into the ledger as `Baseline armies: …`.
- [ ] **Step 3: Commit** `test(soak): report the major countries' regiments and upkeep at the start and in year 20`.

### Task 2: Unit stats and shapes

**Files:**
- Modify: `content/base/common/units.json` (`stats` and `shape` per the Global Constraints; Cataphracts `"gold": 50`), `src/data/content/military-content.ts` (`shape: z.enum(UNIT_SHAPES).optional()`; `toUnitRules` sets `shape`; `militaryTextKeys` adds `unitShape.<s>.name` for each shape some unit uses), `src/sim/military-rules.ts` (`UNIT_SHAPES`, `UnitShape`, `UnitRules.shape`), `src/sim/test-rules.ts` (`testUnit` defaults `shape: null`), `src/ui/military-view.ts` (`recruitOptions` adds the shape line after the stats line), `src/ui/text-keys.ts` (`unitShapeNameKey`), `content/base/localization/en/military.yaml` (`unitShape: { aggressive: { name: Aggressive }, defensive: { name: Defensive }, balanced: { name: Balanced } }`)
- Test: `src/data/content/base-pack.test.ts`, `src/ui/military-view.test.ts`, `src/data/content/load-content.test.ts`

**Interfaces:**
- Produces: `export const UNIT_SHAPES = ['aggressive', 'defensive', 'balanced'] as const`, `type UnitShape`, `UnitRules.shape: UnitShape | null`, and `unitShapeNameKey(shape: string): string` → `` `unitShape.${shape}.name` ``.

- [ ] **Step 1: Write the failing tests.**
  - base-pack: `test('units have their Phase 16 stats and shapes')`. A helper `stat(id)` returns `[toNumber(attack), toNumber(defense), shape]`. Assert each row of the Global Constraints' stats line, plus `footman` `[6, 4, null]` and `levies` `[2, 2, null]` (unchanged). Also assert Cataphracts' `toNumber(gold)` is `50` and their `terrain.mountains.attack` is still `-percent(25)` (heavy cavalry's −50%, halved).
  - military-view: `test("a recruit option's tooltip names the unit's shape")`. Leon's Pikemen tooltip contains the line `Defensive`, and its Levy Farmers tooltip contains none of Aggressive, Defensive or Balanced.
  - load-content: a unit with `"shape": "sneaky"` is a load problem under `common/units.json`.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/base-pack.test.ts src/ui/military-view.test.ts src/data/content/load-content.test.ts -t "shape|Phase 16 stats"`. Expected: FAIL (no `shape`; old stats).
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** the same command, then `pnpm test`. Expected: PASS. Fix any older test that pinned the old stats to the new values, and ledger each fix.
- [ ] **Step 5: Commit** `feat: units get Phase 16 stats and a shape label`.

### Task 3: Rosters, Footmen for Aidmir, and Forest Rangers

**Files:**
- Modify: `content/base/common/rosters.json` (Aidmir's `footman` after `slave_infantry`; the seven minor rosters with `"extends": "minor"`), `content/base/common/countries.json` (those seven countries' `roster`), `content/base/common/units.json` (the `forest_rangers` unit after `rangers`: `class: lightInfantry`, the Rangers' tags, `special: true`, `stats {attack 6, defense 4, mobility 6, trainMonths 12}`. Terrain entries `{where: forest, who: {unit: forest_rangers}, attack: 100, defense: 100}` before the first forest entry and `{where: jungle, …, attack: 50, defense: 50}` before the first jungle entry), `src/data/content/military-content.ts` (`extends: textId.optional()` in `rostersSchema`; `rosterUnits`; checks; `toMilitaryRules` and `checkArmies` use `rosterUnits`), `content/base/localization/en/military.yaml` (`unit.forest_rangers.name: Forest Rangers`; `roster.<id>.name` for the seven: Dagoria, Order of the White Mountain, Ipiron, Sarga, Black Forest, Eccitia, Steppe)
- Test: `src/data/content/base-pack.test.ts`, `src/data/content/load-content.test.ts`

**Interfaces:**
- Produces: `export function rosterUnits(file: RostersFile): Map<string, string[]>`. Each roster's units: the extended roster's own units, then its own. `checkMilitary` reports on `common/rosters.json`, field `rosters.<i>.extends`, either `unknown roster "<id>"` or `"<id>" extends another roster`, when the extended roster itself extends one.

- [ ] **Step 1: Write the failing tests.**
  - base-pack: `test('each country recruits its Phase 16 roster')`. `rules.military.rosters[rules.military.countryRoster[c]]` equals, for `aidmir`, today's list with `footman` second. For each of the seven minors it equals `['levies', 'spearmen', 'horsemen', …adds]` in the Global Constraints' order (Dagoria `dagorian_nomads, scouts`; Steppe `cataphracts, scouts`; Ipiron and Sarga `pikemen, heavy_pikemen`). For `archipelago_natives`, `free_aravell` and `free_midland` it is `['levies', 'spearmen', 'horsemen']`.
  - base-pack: `test('Forest Rangers fight best in forest and jungle')`. `unitOf(rules, 'forest_rangers')` has attack 6, defense 4, mobility 6, `trainDays` 360, gold 24 (20 × 1.2) and `elite: true`. `terrain.forest` is `{attack: ONE, defense: ONE, mobility: 0}`, `terrain.jungle` is `{attack: ONE/2, defense: ONE/2, mobility: 0}`, and `terrain.mountains.attack` is `-percent(15)`.
  - load-content: a roster extending `"nowhere"` reports `unknown roster "nowhere"`. A roster extending a roster that extends `minor` reports `"<id>" extends another roster`. A starting army of `dagoria` with `scouts` loads with no problem, because `checkArmies` reads the extended roster.
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/base-pack.test.ts src/data/content/load-content.test.ts -t "roster|Forest Rangers|extends"`. Expected: FAIL.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** the same command, then `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Aidmir's Footmen, the minors' own units and Forest Rangers`.

### Task 4: A unit is ordinary for its home country

**Files:**
- Modify: `content/base/common/units.json` (`"home": ["dagoria"]` on `dagorian_nomads`, `["eccitia"]` on `eccitian_legionary`, `["white_mountain"]` on `knights_of_the_white_mountain`), `src/data/content/military-content.ts` (`home: z.array(textId).optional()`; `checkMilitary` reports an unknown country, and a home country whose roster lacks the unit; `toUnitRules` sets `home`), `src/sim/military-rules.ts` (`UnitRules.home`), `src/sim/test-rules.ts` (`testUnit` defaults `home: []`), `src/sim/military.ts` (`mercenaryFor`; `unitGateProblem` passes at home; `recruitProblem` uses `mercenaryFor`), `src/sim/military-commands.ts` (`mercenaryProblem` refuses `ui.military.refusal.notMercenary` when `!mercenaryFor`), `src/ui/military-view.ts` (the Mercenaries and Recruit lists split by `mercenaryFor(player, u)`)
- Test: `src/sim/military.test.ts`, `src/data/content/base-pack.test.ts`, `src/data/content/load-content.test.ts`

**Interfaces:**
- Produces: `UnitRules.home: readonly string[]` and `export function mercenaryFor(country: string, unit: UnitRules): boolean`, which is `unit.mercenary !== null && !unit.home.includes(country)`.
- `checkMilitary` reports on `common/units.json`, field `units.<i>.home`: `unknown country "<id>"`, or `not in the roster of its home "<id>"`.

- [ ] **Step 1: Write the failing tests.**
  - military.test (test rules; `sellsword` given `home: ['north']` and a `gate`): north's `recruitProblem` for `sellsword` is null with gold and manpower. Recruiting it puts a training regiment, with `mercenary: null` once trained. South's `recruitProblem` is `ui.military.refusal.mercenary`. North's `mercenaryProblem` is `ui.military.refusal.notMercenary`. The gate refuses south and passes north.
  - base-pack: `test('home units are ordinary at home and mercenaries elsewhere')`. Dagoria's `recruitProblem` for `dagorian_nomads` in `dagor` is null (with the gold `setStock` gives). Seirone's is `ui.military.refusal.mercenary`, and Seirone's `mercenaryProblem` is the gate refusal at federation dominance below 30. White Mountain recruits `knights_of_the_white_mountain` (gold and equipment set). Its faction has no meters, so the gate never bound it; the test-rules case above is what proves the skip. Eccitia recruits `eccitian_legionary` at its special cost: `recruitCost(...).gold` is 48 (40 × 1.2).
  - load-content: `"home": ["atlantis"]` reports `unknown country "atlantis"`. `"home": ["leon"]` on `dagorian_nomads` reports `not in the roster of its home "leon"`.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/military.test.ts src/data/content/base-pack.test.ts src/data/content/load-content.test.ts -t "home"`. Expected: FAIL.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** the same command, then `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: a unit is ordinary for its home country`.

### Task 5: Base units only in a war or a great revolt

**Files:**
- Modify: `src/sim/military.ts` (`mobilized`; `recruitProblem` refuses a base unit when not mobilized, after the mercenary and gate checks and before the cost checks), `src/ui/text-keys.ts` (`militaryRefusalPeace: 'ui.military.refusal.peace'`), `content/base/localization/en/ui.yaml` (`ui.military.refusal.peace: Only in a war or a great revolt`), the tests that recruit a base unit at peace (put the country at war with `withWar`, or recruit a standing unit; ledger each), `tests/e2e/armies.spec.ts` (recruit `pikemen`; expect `/Seirone: Pikemen ×1, \d+ days/`), `tests/e2e/slaves.spec.ts` (call the `war` hook on `seirone` before Aidmir recruits Slave Infantry)
- Test: `src/sim/military.test.ts`, `src/sim/ai-armies.test.ts`, `src/ui/military-view.test.ts`

**Interfaces:**
- Produces: `export function mobilized(state: GameState, country: string): boolean`, which is `inAnyWar(state, country) || state.greatRevolts.some((r) => r.country === country)`.

- [ ] **Step 1: Write the failing tests.**
  - military.test: `test('a base unit is raised only in a war or a great revolt')`. At peace, north's `recruitProblem` for `levy` is `ui.military.refusal.peace`, and `spear` is null. With `withWar(s, ['north'], ['south'])`, `levy` is null. With `greatRevolts: [{ cause: 'x', country: 'north', provinces: ['a'], since: 0, waiting: [] }]` and no war, `levy` is null. With a rebel army in north's province (a local revolt) and no war, it is still refused.
  - ai-armies.test: `test('at peace the AI recruits no base unit')`. North at peace, with a rival threat above its strength and gold for a levy but not a spear: `recruitMoves` gives no `recruit`. At war with the same gold, it recruits `levy`.
  - military-view.test: Leon's Recruit list at peace greys Levy Farmers with `Only in a war or a great revolt`.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/military.test.ts src/sim/ai-armies.test.ts src/ui/military-view.test.ts -t "base unit|great revolt"`. Expected: FAIL.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** `pnpm test`. Expected: PASS once the base-at-peace tests are moved to a war. Then `pnpm build:e2e && pnpm exec playwright test tests/e2e/armies.spec.ts tests/e2e/slaves.spec.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: base units are raised only in a war or a great revolt`.

### Task 6: Base regiments go home at peace

**Files:**
- Create: `src/sim/mobilization.ts`, `src/sim/mobilization.test.ts`
- Modify: `src/sim/military.ts` (`MilitaryState.mobilized: readonly string[]`, `[]` in `emptyMilitary`), `src/sim/military-day.ts` (call `demobilizeDay` on `fought` before attrition, so `beaten` and the rest read its result), `src/sim/succession.ts` (the `wentHome` notice), `src/ui/event-view.ts` (its view), `src/ui/text-keys.ts` (`noticeWentHomeTitle`, plural `WENT_HOME` with `.one` and `.other` in the plural key list), `content/base/localization/en/ui.yaml` (`ui.notice.wentHome`: the title and text of Decision 6)
- Test: `src/sim/mobilization.test.ts`, `src/ui/event-view.test.ts`, `tests/e2e/mobilization.spec.ts` (create)

**Interfaces:**
- Consumes: `mobilized` (Task 5); `applyMilitaryCommand` with `cancelTraining`, `returnToPool` and `withArmies` (military-commands); `armiesAtSea` (landings); `inBattle`, `atMoraleShare`, `moraleShare`, `unitOf`, `REBELS` (military); `notify` (succession).
- Produces: `export function demobilizeDay(state: GameState, rules: GameRules): GameState` and the notice `{ notice: 'wentHome'; country: string; regiments: number }`.

`demobilizeDay`, for each country in `state.countries` (key order):
- If it is mobilized and not listed, list it.
- If it is listed and no longer mobilized:
  - Cancel each of its base training entries through `cancelTraining`.
  - In each of its armies that is not in a battle and not at sea, drop the non-mercenary regiments of class `base`, returning their soldiers through `returnToPool` unless `fromSlaves`. A kept army gets `atMoraleShare` of its old share, and an emptied army is removed.
  - Unlist the country once it has no base regiment and no base training left.
  - If the country is the player and anything went home, `notify` with the count.

- [ ] **Step 1: Write the failing tests** in `mobilization.test.ts`, with test rules and `addArmy`. Each starts from a state where `demobilizeDay` has run once at war (so north is listed), then removes the war with `withoutWar` and runs `demobilizeDay` again:
  - `test('at peace base regiments go home and their manpower returns')`. Army `levy ×2, spear ×1` with commander `c1`: the army keeps only `spear`, keeps `c1` and keeps its morale share. North's `manpowerPool` rises by 2,000 (capped at its maximum). North is unlisted.
  - `test('an army of base regiments alone is removed and its commander unassigned')`. The army is gone, and `c1` is still in `military.commanders.north` with no army.
  - `test('base training is cancelled with Cancel's refund')`. A `levy` in training: gold +10 and manpower +1,000 back (up to the maximum), and the training is gone.
  - `test('slave infantry go home without manpower or slaves; a base mercenary stays')`. Give `levy` a `fromSlaves: true` copy as `slaveLevy` and a `levy` regiment with a mercenary contract: the pool and the province's slaves are unchanged, and the mercenary regiment stays.
  - `test('a base regiment in a battle or at sea waits until it is free')`. While its army is in a battle, it stays and north stays listed. After the battle is removed, the next call sends it home.
  - `test('when a great revolt ends, base regiments go home')`. North listed with only a great revolt naming it (no war): removing the revolt and running `demobilizeDay` sends its levies home.
  - `test('still at war, or facing a great revolt, nothing goes home')`. A second war, or a great revolt naming north, keeps everything. A country never listed (levies added at peace) is untouched.
  - `test('the player hears how many regiments went home; the AI does not')`. With `player: 'north'`, two regiments and one in training give one pending `wentHome` notice with `regiments: 3`. With `player: 'south'`, nothing is pending.
  - event-view.test: a `wentHome` notice with `regiments: 12` reads title `Our levies go home` and body `12 levy regiments went home: we have no war left to fight.`.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/mobilization.test.ts src/ui/event-view.test.ts -t "home|wentHome"`. Expected: FAIL (no module, no notice).
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** the same command, then `pnpm test`. Expected: PASS. Tests that make peace with levy armies and then read those armies may need the levies swapped for spears. Ledger each one.
- [ ] **Step 5: Write the e2e test** `tests/e2e/mobilization.spec.ts`, with Seirone and the AI off, calling the `war` and `battlePoints` hooks as `wars.spec.ts` calls its hooks, and making peace as `war.spec.ts` does:
  - The `war` hook on `aidmir`.
  - Recruit Militia in the capital (Army tab).
  - Play until the Military panel no longer shows Militia training (about 30 days), then pause.
  - `battlePoints` 60, then Make peace, then Offer, and OK the peace pop-up.
  - Play: a pop-up reads `went home`. OK it, and the Military panel lists no Militia.
- [ ] **Step 6: Run** `pnpm build:e2e && pnpm exec playwright test tests/e2e/mobilization.spec.ts`. Expected: PASS.
- [ ] **Step 7: Commit** `feat: base regiments go home when the last war or great revolt ends`.

### Task 7: The starting armies trade base regiments for light infantry

**Files:**
- Modify: `content/base/scenarios/149/armies.json` (by hand, one entry per line), `src/data/content/base-pack.test.ts`
- Test: `src/data/content/base-pack.test.ts`

- [ ] **Step 1: Write the failing test.** Replace `test('every country starts with about one regiment per 10,000 manpower, at least 2')` and `SHRUNK_FOR_UPKEEP` with `test("every country's starting regiments after the Phase 16 conversion")`. It sums `rules.start.armies` by country and unit and expects exactly:

  | Country | Regiments |
  |---|---|
  | seirone | pikemen 5 |
  | aidmir | footman 9, auxiliary_archers 15, imperial_knights 3 |
  | leon | pikemen 16, knights_of_the_realm 2 |
  | mercia | footman 3 |
  | muberk | legionary 7, auxiliary_archers 12, cataphracts 2 |
  | tavrakand, devakshi | footman 3 |
  | himesh, shvetapur | footman 7, cataphracts 1 |
  | ambaral, madhyavar | footman 7 |
  | kanthira, rajavanti, gorvana, dakshavan, taluvar | footman 4 |
  | paschimar | footman 5 |
  | dagoria, sarga, eccitia, archipelago_natives | spearmen 4 |
  | white_mountain, ipiron | spearmen 2 |
  | black_forest | spearmen 5 |
  | steppe | spearmen 8 |

  It also checks that no starting regiment is of class `base`. In `test("standing armies cost under a quarter of each country's tax")`, skip a named `OVER_QUARTER_TAX = ['white_mountain']` and expect that country over a quarter, so the exception can't go stale silently (Decision 9).
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/base-pack.test.ts -t "conversion|quarter"`. Expected: FAIL on the conversion test.
- [ ] **Step 3: Edit `armies.json`** per the table: per entry, base count ÷ 2 rounded up, added to that entry's light infantry. Leon's `leon` entry becomes `pikemen 13, knights_of_the_realm 2`, and `santa_clemencia` becomes `pikemen 3`. Muberk's entries become `legionary 5` and `legionary 2`.
- [ ] **Step 4: Run** `pnpm test`. Expected: PASS. Fix older tests that read a starting army's base regiments, and ledger each.
- [ ] **Step 5: Run the soak** `pnpm test:soak --silent=false > <workspace>/soak-after.txt 2>&1`. Expected: 17/17 pass. Ledger the "armies" lines as `After armies: …` beside the baseline. A soak failure is debugged (superpowers:systematic-debugging) before Task 8, never tuned away silently.
- [ ] **Step 6: Commit** `feat: the 149 armies trade base regiments for light infantry`.

### Task 8: Wiki and design docs

**Files:**
- Modify: `content/base/wiki/en/units.md`:
  - a "Unit stats" table of the units that differ from their class (attack, defense, shape), Forest Rangers included;
  - a "Shapes" paragraph;
  - Forest Rangers' forest and jungle bonus;
  - the minors' own units.
- Modify: `content/base/wiki/en/recruiting.md`:
  - base units only in a war or a great revolt;
  - home units.
- Modify: `content/base/wiki/en/armies.md`: going home at peace, the notice, and empty armies.
- Modify: `content/base/wiki/en/mercenaries.md`: Nomads and Eccitian Legionaries are ordinary at home.
- Modify: `docs/design/10-units.md` and `docs/design/11-battle-and-war.md`: "As built in Phase 16a", recording Decisions 1-9.
- Modify: `docs/design/16-ai.md`: the recruiting change.
- Modify: `docs/design/20-update-1.md`: drop "(Proposed)" from Project 16's armies items.
- Modify: `docs/design/roadmap.md`: Phase 16's row gains "Three PRs: 16a armies (built <date>); 16b navy; 16c heritage."
- Test: `src/data/content/base-pack.test.ts` (wiki links and placeholders, already there)

- [ ] **Step 1: Write the docs** above. Every number comes from the data (Task 2-7 tests).
- [ ] **Step 2: Run** `pnpm format:check && pnpm vitest run src/data/content/base-pack.test.ts`. Expected: PASS.
- [ ] **Step 3: Run the ready check** `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`. Expected: all pass.
- [ ] **Step 4: Commit** `docs: Phase 16a's armies in the wiki and design docs`.
