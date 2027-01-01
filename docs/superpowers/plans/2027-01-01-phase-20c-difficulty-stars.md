# Phase 20c: difficulty stars for each country — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faction select rates how hard each country's start is, 1 to 3 stars, and lists the reasons, worked out from the world Play will start.

**Architecture:**
- **The stars are scenario data:** `stars` in `scenario.json`, by country, carried on the map's `Country` beside `playable` and `capital`. The faction's goal loses its stars.
- **`src/sim/start-reasons.ts`** (new) works out the reasons as plain data, from a game state and the rules. It knows no text.
- **`src/ui/faction-select-view.ts`** turns the reasons into lines of text, and `FactionSelect.tsx` shows them.

**Tech Stack:** TypeScript, Vitest, Playwright, Zod (via `src/data/zod.ts`), React, fixed point (`ONE = 1e6`).

**Spec:** [docs/superpowers/specs/2027-01-01-phase-20c-difficulty-stars-design.md](../specs/2027-01-01-phase-20c-difficulty-stars-design.md)

## Global Constraints

- **Branch:** `phase-20c/difficulty-stars`, from `master` at `5054a68`.
- **Headless sim:** `src/sim` imports nothing from render, ui, input, app or data, and never calls `Math.random`.
- **Text:** every visible string goes through a key in `content/base/localization/en/` named in `src/ui/text-keys.ts`.
- **TDD:** write each failing test first and watch it fail.
- **Limits in `common/difficulty.json`:** small is 5 provinces or fewer; unfriendly is a relationship below 40; a stronger neighbour has at least 2 times the soldiers; a food surplus is at least 110%; at most 3 names. `large.provinces` (25) and `large.friendlyFrom` (60) stay in `common/trade.json` and are read from there.
- **No country's start, no difficulty level and no AI rule changes.** No soak check or speed limit is touched.
- **E2E** always runs on the virtual screen: `pnpm test:e2e:hidden`, after the unit tests, not beside them.
- **Ask the developer before pushing.**
- **Commits** end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Decided here

- **The difficulty setting doesn't change the reasons.** They compare the countries at Journeyman's numbers, so pressing Master doesn't turn a food surplus into a shortage. The wiki says so.
- **Muberk's civil war isn't counted** under "May break away". It takes no fixed set of provinces, so there is no number to show before it starts.

## Review Focus

1. **A poor first harvest:** the reasons read the same whatever harvest was rolled, and the preview's own state is unchanged (Task 2).
2. **A country with no land neighbours and nine unfriendly ones** (Mercia): three names, then "and 6 more", and no crash for lack of a border (Tasks 2 and 3).
3. **The longest list in the smallest window** (Leon, 7 reasons, 1280 × 720): the summary scrolls, and a difficulty level and Play can still be pressed (Task 3).
4. **A country with no soldiers, or one that uses no ore:** no division by zero and no "Mines NaN%". Seirone uses none at the start and "Mines all the ore it uses" (Task 2).
5. **A content pack written before this change,** with `goal.stars` or no `stars`: the error screen names the file and field, not a blank rating (Task 1).

---

### Task 1: Each country's stars

**Files:**
- Modify: `src/data/content/{schemas,load-content,game-map,faction-content,test-pack}.ts`, `src/sim/goals.ts`, `src/ui/{faction-select-view.ts,FactionSelect.tsx}`, `content/base/scenarios/149/scenario.json`, `content/base/common/factions.json`
- Test: `src/data/content/{load-content,faction-content,base-pack}.test.ts`, `src/ui/faction-select-view.test.ts`

**Interfaces:**
- Produces:
  - `type Stars = 1 | 2 | 3` and `Country.stars: Stars | null` (null when it can't be played), in `game-map.ts`.
  - `factionSelectView(preview, rules, text, country, countries: readonly Country[])`: the last argument replaces the `playable` set, and `stars` comes from the country.
  - `FactionGoal` is `{ conditions }` only.

- [ ] **Step 1: Write the failing tests**
  - `load-content.test.ts`: in the assembled countries, `north` has `stars: 2` and the unplayable two have `stars: null` (the test pack's scenario gains `stars: { north: 2 }`). Then, with `scenarioWith`:

```ts
test('every playable country has stars, and no other', () => {
  expect(problems(scenarioWith((s) => (s.stars = {})))).toContain(
    `${SCENARIO}: stars.north: missing: it can be played`,
  )
  expect(problems(scenarioWith((s) => (s.stars = { north: 2, nobody: 1 })))).toContain(
    `${SCENARIO}: stars.nobody: unknown country`,
  )
  expect(problems(scenarioWith((s) => (s.stars = { north: 2, south: 1 })))).toContain(
    `${SCENARIO}: stars.south: it can't be played`,
  )
  expect(problems(scenarioWith((s) => (s.stars = { north: 4 }))).join()).toContain('stars.north')
})
```

  - `faction-content.test.ts`: the goal helper drops `stars: 2`; a goal that still has `stars` is a problem naming `goal`.
  - `base-pack.test.ts`: the goals table without stars, and a new test, `how hard each country's start is, by the 20c spec`:

```ts
expect(
  Object.fromEntries(content().map.countries.filter((c) => c.playable).map((c) => [c.id, c.stars])),
).toEqual({
  seirone: 1, shvetapur: 1, kanthira: 1,
  muberk: 2, mercia: 2, himesh: 2, madhyavar: 2, ambaral: 2, tavrakand: 2, paschimar: 2,
  aidmir: 3, leon: 3, rajavanti: 3, gorvana: 3, devakshi: 3, dakshavan: 3, taluvar: 3,
})
```

  - `faction-select-view.test.ts`: Seirone 1, Gorvana 3, Shvetapur 1, Eccitia `null` and not playable.

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/data/content/load-content.test.ts src/data/content/faction-content.test.ts src/data/content/base-pack.test.ts src/ui/faction-select-view.test.ts`
Expected: FAIL: `stars` is an unrecognized key in the scenario, and `Country` has none.

- [ ] **Step 3: Implement**
  - `scenarioSchema` gains `stars: z.record(textId, z.union([z.literal(1), z.literal(2), z.literal(3)])).default({})`. The three checks sit with the capitals' checks in `load-content.ts`. The default lets a pack without `stars` reach the clearer "missing" problem for each country.
  - `goalSchema`, `toGoal` and `FactionGoal` lose `stars`, and so does every goal in `factions.json`.
  - `scenario.json` gains one line, `"stars": {…}`, with the 17 values above in `countries.json` order.
  - Keep `playableCountries` for the map's greying.

- [ ] **Step 4: Run them again, with `pnpm typecheck`**

Expected: PASS, and no type errors.

- [ ] **Step 5: Commit** `feat: each country has its own stars, by scenario`

---

### Task 2: The reasons

**Files:**
- Create: `src/sim/start-reasons.ts`, `src/sim/start-reasons.test.ts`
- Modify: `src/sim/{difficulty,index,test-rules}.ts`, `src/data/content/{schemas,load-content,test-pack}.ts`, `content/base/common/difficulty.json`
- Test: `src/data/content/{base-pack,load-content}.test.ts`

**Interfaces:**
- Consumes: `dayFlows` (`first-day.ts`), `ownedBy`, `soldiersOf`, `relationOf`, `wholePoints`, `coloniesOf`, `neighboursOf`, `rules.trade.large`.
- Produces:

```ts
// difficulty.ts: DifficultyRules gains
start: {
  smallProvinces: number
  unfriendlyBelow: number
  /** A stronger neighbour has at least this many times its soldiers. */
  strongerTimes: Fixed
  /** Food grown over food eaten, from which it grows more than it eats. */
  foodSurplus: Fixed
  /** The most countries a reason names. */
  names: number
}

// start-reasons.ts
export type StartReason =
  | { kind: 'small' | 'breakaway' | 'large'; provinces: number }
  | { kind: 'unfriendly' | 'stronger' | 'friendly'; countries: readonly string[]; more: number }
  | { kind: 'worseTerms' | 'noOre' | 'foodShort' | 'noNeighbours' | 'allOre' | 'foodSurplus' }
  | { kind: 'someOre'; percent: number }
  | { kind: 'luxuries'; kinds: readonly string[] }

/** What makes `country`'s start harder and easier than others', each in the order the screen shows them. */
export function startReasons(
  state: GameState,
  rules: GameRules,
  country: string,
): { harder: readonly StartReason[]; easier: readonly StartReason[] }
```

  - `difficulty.json` gains `"start": { "smallProvinces": 5, "unfriendlyBelow": 40, "strongerTimes": 2, "foodSurplusPercent": 110, "names": 3 }`.

**Rules:**
- **Order:** harder is small, breakaway, unfriendly, stronger, worseTerms, noOre or someOre, foodShort. Easier is large, noNeighbours, friendly, allOre, foodSurplus, luxuries.
- **Names:** countries on the land border first, then by provinces, most first, then in `rules.countries` order. `more` is how many are left out. Only countries with land count.
- **Breakaway:** the country's provinces in a region that one of its faction's `slaveRebellion` triggers has a cause for, plus `coloniesOf` when it has a `coloniesRise` trigger. Left out at 0.
- **Stronger** leaves out friendly neighbours, and any neighbour without soldiers.
- **Ore:** `noOre` when it mines 0. `allOre` when it mines at least what it uses. Otherwise `someOre`, its percent rounded down, and at least 1.
- **Food:** `dayFlows` on a copy of the state where the country's `harvest` is `''`, which `province-output.ts` reads as a bonus of 0. Short below `ONE`, a surplus from `foodSurplus`, neither in between.
- **Luxuries:** each kind once, in map order.

- [ ] **Step 1: Write the failing tests**
  - `start-reasons.test.ts`, on `testRules()` worlds, each with a country that has the reason and one a step past its limit that doesn't: `small` at 5 and 6 provinces; `large` and `worseTerms` at the trade limit and one below; `unfriendly` at 39 and 40; `friendly` at 60 and 59; `stronger` at twice the soldiers and one soldier fewer, and not for a friendly neighbour; the three ore cases, with 0 used and some mined giving `allOre`; food at 99%, 100%, 109% and 110%; `noNeighbours`; `luxuries` once per kind.
  - `names: borders first, then the larger, and the rest counted`: five unfriendly countries, two on the border, give three names and `more: 2`.
  - `a country with no land and no soldiers has reasons without NaN or a crash`.
  - `base-pack.test.ts`, `why four starts are hard or easy, by the 20c spec`, as `kind` plus its figures:

```ts
// newGame(rules, 1, null, { ai: true })
leon: {
  harder: [
    { kind: 'breakaway', provinces: 16 },
    { kind: 'unfriendly', countries: ['muberk', 'mercia'], more: 0 },
    { kind: 'worseTerms' },
    { kind: 'foodShort' },
  ],
  easier: [
    { kind: 'large', provinces: 32 },
    { kind: 'allOre' },
    { kind: 'luxuries', kinds: ['silver', 'coffee', 'chocolate'] },
  ],
}
gorvana: {
  harder: [{ kind: 'small', provinces: 4 }, { kind: 'noOre' }],
  easier: [{ kind: 'foodSurplus' }, { kind: 'luxuries', kinds: ['dyes', 'exotic_animals'] }],
}
mercia: {
  harder: [
    { kind: 'small', provinces: 4 },
    { kind: 'unfriendly', countries: ['aidmir', 'muberk', 'leon'], more: 6 },
    { kind: 'foodShort' },
  ],
  easier: [
    { kind: 'noNeighbours' },
    { kind: 'allOre' },
    { kind: 'luxuries', kinds: ['wool', 'whale_meat', 'fine_woods'] },
  ],
}
seirone: {
  harder: [
    { kind: 'unfriendly', countries: ['aidmir', 'eccitia', 'mercia'], more: 0 },
    { kind: 'stronger', countries: ['aidmir'], more: 0 },
  ],
  easier: [
    { kind: 'friendly', countries: ['dagoria', 'sarga', 'white_mountain'], more: 0 },
    { kind: 'allOre' },
    { kind: 'luxuries', kinds: ['jewelry', 'furs', 'clockworks'] },
  ],
}
```

  - Also in the base pack: Aidmir's `breakaway` is 36; for each of the three harvests set on Leon and Gorvana, the reasons are equal and the state passed in is unchanged; for seeds 1 to 10, all 17 countries have at least one reason on each side, and every percent is 1 to 99.
  - `load-content.test.ts`: a `start` with a negative `names` or a missing field is a problem naming `common/difficulty.json`.

- [ ] **Step 2: Run them and watch them fail**

Run: `pnpm vitest run src/sim/start-reasons.test.ts src/data/content/base-pack.test.ts src/data/content/load-content.test.ts`
Expected: FAIL: `startReasons` doesn't exist, and `start` is an unrecognized key.

- [ ] **Step 3: Implement** as the rules above. If a base-pack country has no reason on one side for some seed, that is a finding about the limits: record it and keep the spec's limits, and drop only that assertion.

- [ ] **Step 4: Run them again, with `pnpm typecheck` and `pnpm lint`**

Expected: PASS.

- [ ] **Step 5: Commit** `feat: why a country's start is hard or easy, worked out from the start`

---

### Task 3: Faction select shows them

**Files:**
- Modify: `src/ui/{faction-select-view.ts,FactionSelect.tsx,text-keys.ts,global.css}`, `content/base/localization/en/ui.yaml`
- Create: `tests/e2e/faction-select.spec.ts`
- Test: `src/ui/faction-select-view.test.ts`, `src/ui/FactionSelect.test.tsx`

**Interfaces:**
- Consumes: `startReasons`, `countryName`, `luxuryNameKey`, `text.plural`.
- Produces: `FactionSummary` gains `harder: readonly string[]` and `easier: readonly string[]`, each line without its sign.

**Text** (`ui.factionSelect`):

| Key | English |
|---|---|
| `stars` | `'How hard the start is: {stars}'` |
| `harder`, `easier` | `'− {reason}'`, `'+ {reason}'` |
| `reason.small` (plural) | `'Small: {count} province'` / `'Small: {count} provinces'` |
| `reason.breakaway` (plural) | `'May break away: {count} province'` / `'…provinces'` |
| `reason.unfriendly` | `'Unfriendly: {names}'` |
| `reason.stronger` (plural) | `'Stronger neighbour: {names}'` / `'Stronger neighbours: {names}'` |
| `reason.worseTerms` | `'Worse trade terms, except with friends'` |
| `reason.noOre` | `'No ore of its own'` |
| `reason.someOre` | `'Mines {percent}% of the ore it uses'` |
| `reason.foodShort` | `'Grows less food than it eats'` |
| `reason.large` (plural) | `'Large: {count} province'` / `'Large: {count} provinces'` |
| `reason.noNeighbours` | `'No land neighbours'` |
| `reason.friendly` (plural) | `'Friendly neighbour: {names}'` / `'Friendly neighbours: {names}'` |
| `reason.allOre` | `'Mines all the ore it uses'` |
| `reason.foodSurplus` | `'Grows more food than it eats'` |
| `reason.luxuries` | `'Luxuries of its own: {kinds}'` |
| `reason.andMore` | `'{names} and {count} more'` |

Names and kinds are joined by `ui.list.separator`. The plural for `stronger` and `friendly` counts the named ones plus `more`. `allCodeKeys` lists every key, both plural forms included.

- [ ] **Step 1: Write the failing tests**
  - `faction-select-view.test.ts`: Mercia's `harder` is `['Small: 4 provinces', 'Unfriendly: Aidmir, Muberk, Leon and 6 more', 'Grows less food than it eats']`; Gorvana's `easier` is its two lines, with the luxuries' English names; Seirone's `harder` has `'Stronger neighbour: Aidmir'`.
  - `FactionSelect.test.tsx`: `choosing another country changes its stars and reasons`: Seirone shows ★☆☆; clicking Leon shows ★★★, `− May break away: 16 provinces` and `+ Large: 32 provinces`, harder lines before easier, all of them above the goal. Pressing Master changes none of them.
  - `tests/e2e/faction-select.spec.ts`: New game, click `gorvana`'s centre: ★★★ and "No ore of its own"; click `shvetapur`'s: ★☆☆. Then set the window to 1280 × 720 as `layout.spec.ts` does, choose Leon, press Expert and then Play, and the game starts as Leon.

- [ ] **Step 2: Run the unit tests and watch them fail**

Run: `pnpm vitest run src/ui/faction-select-view.test.ts src/ui/FactionSelect.test.tsx src/ui/text-keys.test.ts`
Expected: FAIL: `harder` is undefined and the text keys are missing.

- [ ] **Step 3: Implement.** The stars' line, then one `<ul class="start-reasons">` with a `<li>` for each line, classes `harder` and `easier`, above the goal. No bullets, a hanging indent so a wrapped line clears its sign, and the interface's existing bad and good colours. Work out the view once for each chosen country with `useMemo`, so pressing a difficulty level doesn't repeat it.

- [ ] **Step 4: Run the unit tests again, then the new e2e test**

Run: `pnpm vitest run src/ui && pnpm build:e2e && pnpm test:e2e:hidden tests/e2e/faction-select.spec.ts`
Expected: PASS. Take a screenshot of Leon at 1280 × 720 during the run and look at it: lines readable, nothing cut off.

- [ ] **Step 5: Commit** `feat: faction select says why a country's start is hard or easy`

---

### Task 4: Docs, wiki and the full check

**Files:**
- Modify: `docs/design/{00-overview,02-factions,04-resources-economy,17-ui-controls,roadmap}.md`, `content/base/wiki/en/{difficulty,end-of-campaign}.md`

- [ ] **Step 1: The design docs**
  - **02-factions:** the goals' table loses its Stars column and its two sentences about stars. A new section, "How hard each start is", has the ratings, the rule, the reasons with their limits, and how they were measured, linking to the spec for the table of figures. It says to measure them again after a large balance change.
  - **17-ui-controls:** the summary's stars and reasons replace "how hard it is to play" and the Kush kingdoms' shared stars.
  - **00-overview** and **04-resources-economy:** the country picked is a second kind of difficulty, shown by its stars.
  - **roadmap:** 20c built, with its date and a link to the spec. Phase 20 is done.

- [ ] **Step 2: The wiki**
  - **Difficulty:** a section, "How hard a country's start is", for the player: what the stars rate, that the goal isn't part of it, a table of the reasons, and that they don't change with the difficulty level. Add the keywords `stars`, `start`, `kingdom` and `country`.
  - **The end of a campaign:** the sentence about stars and the Stars column go; a link to **Difficulty** takes their place.

- [ ] **Step 3: The full ready check.** Run what doesn't depend on each other side by side, then the e2e tests alone.

Run: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`, then `pnpm build:e2e && pnpm test:e2e:hidden`
Expected: all pass. The base-pack test finds no broken wiki link or placeholder.

- [ ] **Step 4: Commit** `docs: the wiki and design docs for difficulty stars`

- [ ] **Step 5: The ten-world soak,** because game data and sim code changed. Nothing the AI reads did, so a failure is a finding to look into, not a number to adjust.
