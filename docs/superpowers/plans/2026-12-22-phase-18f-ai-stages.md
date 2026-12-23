# Phase 18f: AI Stages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each faction's AI moves through stages written in `ai.json`, each set off by conditions held for some months, so its aims change with its situation over a campaign.

**Architecture:** A profile gains an ordered `stages` list. A country's current stage (absent means the first) and its exits' month counts live in its `FactionState`. `profileOf` becomes a function of the state: the profile with the stage's overrides on top. A stage step at the start of each monthly think counts each exit's conditions and moves the country on, logging a `stageChanged` entry. Targeting reads the stage's `targets` and `claims`.

**Tech Stack:** TypeScript, Vitest, Zod (from `src/data/zod.ts`), React (diplomacy panel), YAML localization, Markdown wiki.

**Spec:** `docs/superpowers/specs/2026-12-22-phase-18e-living-ai-design.md`, Part 2 (Phase 18f). Part 1 shipped as PR #60.

## Global Constraints

- Game rules stay in `src/sim/`: headless, no `Math.random` (use `src/sim/dice.ts`), no imports from render, ui, input, app or data.
- Stages, their conditions and their numbers are data in `content/base/common/ai.json`, checked by Zod in `src/data/content/`.
- Stage names and descriptions the player reads are localization keys in `content/base/localization/en/`; UI keys are named in `src/ui/text-keys.ts`.
- Saves: a country's stage is game state. Older dev saves without it load in each country's first stage.
- Anti-goals: no constant war (truces stay 5 years; the soak's existing checks pass); no suicide (declaring still needs the stage's ratio, lowered only by the busy discount); no stages flipping month to month; no stage change on a fixed year; the player is a target like any other.
- TDD for every rule; the full ready check (`format:check`, `lint`, `typecheck`, `test`, `build`, `build:e2e`, `test:e2e`) and `pnpm test:soak` before push.

## Planning rulings (made here; the developer sees them in review)

1. **New condition kinds are folded where they fit.**
   - *Every region / anywhere:* `meterEverywhere` isn't needed. The event `meter` condition with no region and no province already reads the country's lowest region, so "60+ in every region" is `meter atLeast 60` and "below 30 anywhere" is `meter below 30`.
   - *Another country:* `countryAtWar` and `countryWeak` become one wrapper, `{ kind: 'of', country, conditions }`, which checks event conditions for a named country.
   - *Time at peace:* `peaceMonths` becomes `atWar: false` held for N months, using the exit's own `months`.
   - *Added:* `federationAtWar` (any current member at war) and `ownsHomeRegion` (every province of the region its starting capital stands in) for the Federation and the Kush.
2. **"Any of" is several exits.** Mercia's "a mainland power at war" is four exits, one per power, and the Federation's "Dominance 30+, or no member at war for 60 months" is two exits.
3. **`lostWar` reads the world log.** The log keeps 500 entries, ample for "within the last 12 months". A `peace` entry counts as lost when the country is on a side and `winner` leads the other side.
4. **Aidmir's Hold attacks rivals only.** Today Aidmir attacks rivals and neighbours. The spec's table has Push outward add neighbours, which only means something if Hold attacks rivals only. Aidmir's non-rival neighbours are few (Leon, Eccitia, some Kush), so this costs little early.
5. **Stage news is a world-log entry, not a headline.** It reaches the player as a news card when it touches them (a neighbour, ally or pact partner), like every other AI news item. `Headline` stays for provinces taken.
6. **Targets.** A stage may name `targets`:
   - `only`: candidates limited to these countries or factions (Seirone's Reclaim and Leon's Strike back);
   - `busyOnly`: only a target fighting another war (Mercia's Opportunist);
   - `first`: these win over the best score within the preferred set (Leon first for Mercia).
7. **Stage claims.** Seirone's old claim on Aravell is a stage field, `claims: ["aravell"]`: the regions the country holds old claims on while in that stage. `oldClaim` reads it, so `hasClaim`, war sides and the diplomacy view all see it.
8. **Leon's "1.2 while Muberk is busy".** This is Strike back's `ratio` 1.6: the busy discount (0.75) gives 1.2.
9. **Exits with no `months` in the spec use 1.** Seirone's Reclaim → Restored and the Kush's Unifier use the spec's 6. Spec stages with no way back (Federation Assertive, Leon Strike back, Kush Unifier, Seirone Restored) get none.

## Review Focus

1. **A condition about a country that's gone or holds no land** (`of`, for Aidmir or a mainland power) is false and never throws. Pinned in Task 2.
2. **A stage id the data no longer has** (an older save, or a renamed stage) reads as the first stage. So does a country with no `stage` field. Pinned in Task 1.
3. **Exit months count exactly.** A change happens at the think where the count reaches `months`, never earlier, and the count goes back to 0 the first month a condition fails. The player's country never steps, since it doesn't think. Pinned in Task 2.
4. **The Kush Unifier's rivals.** The `rivals: ["kush"]` faction name doesn't make the kingdom its own rival, and its `attacks` overrides the temperament's. Pinned in Task 1.
5. **Speed.** `profileOf` is called in every AI rule. The merged profile is cached per stage object, so a call allocates nothing. The base-pack timing tests stay at master's times. Checked in Task 6.

---

### Task 1: Stages in the data, and `profileOf` reading the stage

**Files:**
- Modify: `src/sim/ai-rules.ts` (types, `profileOf`, `stageOf`, `baseProfileOf`, `stageClaims`)
- Modify: `src/sim/faction-rules.ts` (`FactionState.stage`)
- Modify: `src/sim/ai-factions.ts` (`attacksOf`, `temperamentOf`)
- Modify: every caller of `profileOf` in `src/sim/ai*.ts` and their tests (the compiler lists them: 35 + 18)
- Modify: `src/data/content/ai-schemas.ts`, `src/data/content/ai-content.ts`, `src/data/content/test-pack.ts`, `src/sim/test-rules.ts` (`testProfile` gives `stages: []`)
- Test: `src/sim/ai-rules.test.ts` (create if absent), `src/data/content/ai-content.test.ts`

**Interfaces:**
- Produces (in `ai-rules.ts`):

```ts
export type StageCondition =
  | Condition
  | { kind: 'of'; country: string; conditions: readonly Condition[] }
  | { kind: 'goldMonths'; months: number }
  | { kind: 'lostWar'; months: number }
  | { kind: 'federationAtWar'; is: boolean }
  | { kind: 'ownsHomeRegion' }
export interface StageExit { to: string; months: number; when: readonly StageCondition[] }
export interface AiStage {
  id: string
  friends?: readonly string[]
  rivals?: readonly string[]
  attacks?: AiProfile['attacks']
  ratio?: Fixed
  weights?: Partial<AiWeights>
  /** Regions the country holds old claims on while in this stage. */
  claims: readonly string[]
  targets: { only: readonly string[] | null; busyOnly: boolean; first: readonly string[] }
  next: readonly StageExit[]
}
// AiProfile gains: stages: readonly AiStage[]  (empty: no stages)
export function baseProfileOf(rules: GameRules, country: string): AiProfile // today's profileOf
export function stageOf(state: GameState, rules: GameRules, country: string): AiStage | null
export function profileOf(state: GameState, rules: GameRules, country: string): AiProfile
export function stageClaims(state: GameState, rules: GameRules, country: string): readonly string[]
```

- Produces (in `faction-rules.ts`): `FactionState.stage?: { id: string; held: readonly number[] }`, where `held[i]` is the months exit `i` has held.
- `profileOf(state, rules, country)` is the base profile with the stage's `friends`, `rivals`, `attacks`, `ratio` and `weights` (merged over the base weights) on top. It's cached in a `WeakMap<AiStage, AiProfile>`.
- `attacksOf` returns the stage's `attacks`, else the temperament's, else the profile's.

- [ ] **Step 1: Write the failing tests** (`ai-rules.test.ts`). Use a test profile with two stages: `calm` (no overrides) and `bold` (`rivals: ['north']`, `attacks: 'rivalsAndNeighbours'`, `ratio: fixed(1.2)`, `weights: { land: fixed(9) }`).
  - `a country with no stage recorded is in its profile's first stage`: `stageOf(s, r, 'south')!.id === 'calm'`; `profileOf(s, r, 'south').rivals` equals the base rivals.
  - `a recorded stage's overrides sit on top of the profile`: with `factions.south.stage = { id: 'bold', held: [] }`, check rivals `['north']`, attacks `'rivalsAndNeighbours'`, ratio `fixed(1.2)`, `weights.land` `fixed(9)`, and the other weights unchanged.
  - `a stage id the data no longer has reads as the first stage`: `{ id: 'gone', held: [] }` gives `'calm'`.
  - `a profile without stages has no stage`: `stageOf` is null and `profileOf` equals `baseProfileOf`.
  - `a stage's attacks overrides the temperament's; without one the temperament's holds`: for a Kush-style profile with a temperament whose `attacks` is `'rivals'`.
  - `a stage naming its own faction as rivals doesn't make the country its own rival`: `rivals: ['kush']`, then `rivalOf(s, r, k1, k1)` is false and `rivalOf(s, r, k1, k2)` is true.
  - In `ai-content.test.ts`: `a stage exit to an unknown stage is refused`, and `stage numbers are read as fixed`.
- [ ] **Step 2:** Run `pnpm vitest run src/sim/ai-rules.test.ts src/data/content/ai-content.test.ts`. Expected: FAIL (no `stageOf`, no `stages`).
- [ ] **Step 3: Implement.**
  - The schema: `stages: z.array(stageSchema).default([])`. A stage condition is `conditionSchema` or one of the five new kinds; the `of` kind's `conditions` use `conditionSchema`. Check that every exit's `to` names a stage of the same profile, with a refine and an error naming the profile.
  - `ai-content` converts numbers with `fixed`, conditions with `toCondition`, and leaves out what a stage doesn't set.
  - Change every `profileOf(rules, c)` to `profileOf(state, rules, c)`. Where a function has no state (`rollTemperaments`'s kinds, schema-time checks), use `baseProfileOf`.
- [ ] **Step 4:** Run `pnpm vitest run src/sim src/data/content/ai-content.test.ts && pnpm typecheck`. Expected: PASS, with every existing AI test unchanged (no profile has stages yet).
- [ ] **Step 5: Commit:** `feat: AI profiles have stages, and a country's profile is its stage's`

### Task 2: Stage conditions, the monthly stage step and its news

**Files:**
- Create: `src/sim/ai-stages.ts`, `src/sim/ai-stages.test.ts`
- Modify: `src/sim/ai.ts` (`think` calls `stageStep` first)
- Modify: `src/sim/world-log.ts` (the `stageChanged` entry, in `entryCountries`)
- Modify: `src/ui/world-log-view.ts` and its test, `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`

**Interfaces:**
- Consumes: `StageCondition`, `StageExit`, `stageOf`, `FactionState.stage` (Task 1).
- Produces:
  - `stageConditionHolds(state: GameState, rules: GameRules, country: string, c: StageCondition): boolean`
  - `stageStep(state: GameState, rules: GameRules, country: string): GameState`
  - `LogEntry` `{ day: number; kind: 'stageChanged'; country: string; from: string; to: string }`
  - UI key `logStageChanged` = `ui.log.stageChanged`: "{country} sets new aims: {stage}." The stage's name comes from `aiStage.<profile>.<stage>.name`, where the profile is `baseProfileOf(rules, country).id`.
- How each condition kind is decided:
  - An event `Condition` uses `conditionHolds(state, rules, country, null, c)`.
  - `of` is false when the named country is missing or holds no land; otherwise every inner condition must hold for it.
  - `goldMonths`: gold ≥ `months` × `upkeepOf` (from `ai-armies`).
  - `lostWar`: a `peace` entry within `monthsToDays(months)` days in which the country fought (`sides`), with a `winner` on the other side.
  - `federationAtWar`: whether any `state.diplomacy.federation` member is at war, compared with `is`.
  - `ownsHomeRegion`: owns every province of the region of `rules.start.capitals[country]`; false without a starting capital.
- The step, at each think: for each exit `i`, `held[i]` is the last value + 1 if every condition holds, else 0. The first exit with `held[i] ≥ months` moves the country to its `to` with `held` reset to zeros, and logs `stageChanged` with `withNews` (named country: `[country]`). With no stages it returns `state` unchanged.

- [ ] **Step 1: Write the failing tests** (`ai-stages.test.ts`, test world; a profile `calm` → `bold` after `months: 3` on `stabilityAtLeast 50`).
  - `an exit changes the stage at the think its conditions have held for its months, not before`: three thinks at stability 60 give `calm, calm, bold` (check after each `stageStep`), with one `stageChanged` log entry `{ country: 'south', from: 'calm', to: 'bold' }`.
  - `the count goes back to 0 the first month a condition fails`: 60, 60, 40, 60, 60 gives `calm` after all five, with `held` `[2]`.
  - `of: a named country's conditions; a country gone or landless never meets them`: `of north atWar true` is true with north at war (`withWar`) and false for a landless north. `stageConditionHolds` doesn't throw for an id missing from `state.countries`.
  - `goldMonths, lostWar, federationAtWar and ownsHomeRegion`, one assertion pair each (holds, doesn't):
    - `lostWar`: put a `peace` entry in the log with `winner: 'north'` and south among the defenders, then check a day past `monthsToDays(12)`.
    - `ownsHomeRegion`: south owns every province of its capital's region, then not.
  - `the meter condition without a region reads the lowest region: 60+ everywhere, below 30 anywhere`: a regional meter at 70 and 65 holds `atLeast 60`; at 70 and 25 it holds `below 30`.
  - `the player's country never changes stage`: `aiDay` over 3 months with south as the player leaves `stageOf` at `calm`.
  - `world-log-view.test.ts`: a `stageChanged` entry reads "South sets new aims: Bold." (the test pack's localization gains the two stage names).
- [ ] **Step 2:** Run `pnpm vitest run src/sim/ai-stages.test.ts src/ui/world-log-view.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `ai-stages.ts`, the log entry and its view text, and the call at the top of `think`.
- [ ] **Step 4:** Run `pnpm vitest run src/sim src/ui && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit:** `feat: AI countries change stage when an exit's conditions have held for its months`

### Task 3: Targets and claims from the stage

**Files:**
- Modify: `src/sim/ai-targets.ts` (`warTarget`), `src/sim/war.ts` (`oldClaim`)
- Test: `src/sim/ai-targets.test.ts`, `src/sim/war.test.ts`

**Interfaces:**
- Consumes: `stageOf`, `stageClaims`, `AiStage.targets` (Task 1).
- Produces:
  - `warTarget` keeps only candidates named in `targets.only` (by country or faction, when it isn't null) and, with `busyOnly`, only `busy` ones. Within the preferred set, those named in `first` win before the best score.
  - `oldClaim(state, rules, country, on)` also counts provinces in `stageClaims(state, rules, country)` regions.

- [ ] **Step 1: Write the failing tests.**
  - `a stage's only names the one target it may pick`: `only: ['east']` gives `'east'` though north scores higher (`twoRivalsRules`).
  - `busyOnly passes over a rival at peace and takes one at war elsewhere`: null at peace; `'east'` once `withWar(s, ['east'], ['north'])` and south isn't in that war.
  - `first wins over a better score`: `first: ['east']` gives `'east'`.
  - In `war.test.ts`: `a stage's claims give an old claim on the holder of land in those regions, only while in that stage`. South is in a stage with `claims: ['<region of d>']` and north holds d, so `oldClaim` is true. In the first stage (no claims) it's false.
- [ ] **Step 2:** Run `pnpm vitest run src/sim/ai-targets.test.ts src/sim/war.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** Run `pnpm vitest run src/sim`. Expected: PASS.
- [ ] **Step 5: Commit:** `feat: a stage can narrow the AI's targets and grant claims`

### Task 4: The stages of each faction

**Files:**
- Modify: `content/base/common/ai.json` (the profiles `muberk`, `federation`, `seirone`, `aidmir`, `leon`, `mercia`, `kush`)
- Modify: `content/base/localization/en/diplomacy.yaml` (`aiStage.<profile>.<stage>.name` and `.description`)
- Test: `src/data/content/base-pack.test.ts`

**Interfaces:**
- Consumes: the schema of Task 1, the conditions of Task 2 and the targets and claims of Task 3.
- Produces: the stage ids Task 5 and the soak read: `muberk` [`repair`, `expand`], `federation` [`defensive`, `assertive`], `seirone` [`dominate`, `reclaim`, `restored`], `aidmir` [`hold`, `pushOutward`], `leon` [`guard`, `strikeBack`], `mercia` [`raider`, `opportunist`], `kush` [`temperament`, `unifier`].

The spec's table, in data. Unlisted fields keep the profile's. Gold months use `goldMonths`.

| Profile | Stage | Overrides | Exits (`to`, `months`, `when`) |
|---|---|---|---|
| muberk | repair | none | expand, 24: `stabilityAtLeast 50`, `goldMonths 12`, `meter balanceOfPower atLeast 15 below 85` |
| | expand | friends `[]`, rivals `aidmir, leon, mercia, eccitia, kush`, attacks `rivalsAndNeighbours`, ratio 1.3 | repair, 1: `lostWar 12`; repair, 6: `stabilityBelow 20` |
| federation | defensive | attacks `never` | assertive, 12: `of seirone [meter federationDominance atLeast 30]`; assertive, 60: `federationAtWar false` |
| | assertive | attacks `rivals` | none |
| seirone | dominate | attacks `never` | reclaim, 3: `meter federationDominance atLeast 30`, `of aidmir [anyOf: atWar true, stabilityBelow 30, meter legitimacy below 30 region aravell]` |
| | reclaim | claims `aravell`, targets only `aidmir`, ratio 1.3 | restored, 1: `ownsRegions [aravell] every` |
| | restored | rivals `aidmir, mercia`, attacks `rivalsAndNeighbours`, ratio 1.4 | none |
| aidmir | hold | attacks `rivals` (ruling 4) | pushOutward, 12: `meter legitimacy atLeast 60` |
| | pushOutward | attacks `rivalsAndNeighbours` | hold, 3: `meter legitimacy below 30` |
| leon | guard | none | strikeBack, 3: `meter bond atLeast 60`; strikeBack, 3: `of muberk [atWar true]` |
| | strikeBack | targets only `muberk`, ratio 1.6 (ruling 8) | none |
| mercia | raider | none | opportunist, 1: `of aidmir [atWar true]`; the same for `muberk`, `leon`, `seirone` |
| | opportunist | targets busyOnly, first `leon` | raider, 6: `of aidmir [atWar false]`, `of muberk [atWar false]`, `of leon [atWar false]`, `of seirone [atWar false]` |
| kush | temperament | none | unifier, 6: `ownsHomeRegion` |
| | unifier | rivals `kush`, attacks `rivalsAndNeighbours` | none |

Each stage gets a name and a one-sentence description in English, for example:
- `aiStage.muberk.repair`: "Repairing" / "Muberk is mending its realm and fights only its old rivals."
- `aiStage.muberk.expand`: "Expanding" / "Muberk is strong again and looking for land."

- [ ] **Step 1: Write the failing test** (`base-pack.test.ts`): `every faction's stages are the spec's, and each has an English name and description`. It asserts each profile's stage ids in order (the list above), every exit's `to` and `months` as in the table, `seirone`'s `reclaim` claims `['aravell']`, and `text.has('aiStage.<p>.<s>.name')` and `.description` for every stage.
- [ ] **Step 2:** Run `pnpm vitest run src/data/content/base-pack.test.ts -t "stages"`. Expected: FAIL.
- [ ] **Step 3:** Write the data and the text.
- [ ] **Step 4:** Run `pnpm vitest run src/data/content src/sim`. Expected: PASS. Existing tests that pinned Aidmir's `rivalsAndNeighbours`, Seirone's or the Federation's `rivals` attacks, or a Mercia war read the first stage now. Fix each by giving the test the stage it meant (recorded in the state), never by changing the assertion's meaning. Ledger each one.
- [ ] **Step 5: Commit:** `feat: Muberk, the Federation, Seirone, Aidmir, Leon, Mercia and the Kush move through stages`

### Task 5: The player sees each country's aims

**Files:**
- Modify: `src/ui/diplomacy-view.ts`, `src/ui/DiplomacyPanel.tsx`, `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Create: `content/base/wiki/en/ai-aims.md`
- Modify: `content/base/wiki/en/diplomacy.md`, `content/base/wiki/en/claims.md`, `content/base/wiki/en/the-ai.md` (links to `ai-aims`)
- Test: `src/ui/diplomacy-view.test.ts`, an e2e check in the existing diplomacy spec if one opens a country's panel

**Interfaces:**
- Consumes: `stageOf`, `baseProfileOf` (Task 1); the stage text keys (Task 4).
- Produces:
  - The selected country's view gains `stage: { name: string; description: string } | null`. It's null for the player's own country and for a profile without stages.
  - UI key `diplomacyStage` = `ui.diplomacy.stage`: "Aims: {stage}".
  - The panel renders `<p data-testid="diplomacy-stage">` with the name in a `Tooltip` holding the description, and a `WikiLink` to `ai-aims`.

- [ ] **Step 1: Write the failing tests** (`diplomacy-view.test.ts`, base game as Seirone).
  - `an AI country's aims show its stage, described in the tooltip`: Muberk shows "Aims: Repairing", with the description; after recording `expand`, it shows "Aims: Expanding".
  - `the player's own country shows no aims`.
- [ ] **Step 2:** Run `pnpm vitest run src/ui/diplomacy-view.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the view, the panel and the wiki article. "The AI's aims" covers stages and what sets them off, faction by faction in a short table, plus old claims (linking `claims`). Add links from `diplomacy`, `claims` and `the-ai`.
- [ ] **Step 4:** Run `pnpm vitest run src/ui src/data/content/base-pack.test.ts`. Expected: PASS (the base-pack test checks the wiki's links).
- [ ] **Step 5: Commit:** `feat: the diplomacy panel shows an AI country's aims, and the wiki explains them`

### Task 6: Soak checks, the developer's save, docs

**Files:**
- Modify: `src/data/content/ai-soak.test.ts`
- Modify: `docs/design/16-ai.md` ("As built in Phase 18f", and the goal profiles table), `docs/design/roadmap.md` (the Phase 18 row lists 18f)

**Interfaces:**
- Consumes: the `stageChanged` log entries (Task 2); the stage ids (Task 4).
- Produces: `Run.stages: Map<string, { day: number; to: string }[]>`, collected as entries appear. The log keeps 500 entries, so a count read at the end would miss some.

- [ ] **Step 1: Write the soak checks** (each runs only when `YEARS >= 50`, timeout `600_000`).
  - `seed %i: no country changes stage more than 6 times in 50 years`.
  - `every faction with stages reaches its second stage in some seed`: one test over `SEEDS` using the cached `soak(seed)`. For each of the seven profiles, some country of it reaches `stages[1].id` in some seed. Log what each faction reached, per seed.
- [ ] **Step 2:** Run `pnpm test:soak`. Expected: all checks PASS. The existing ones are the anti-goal gates (wars end within 15 years, no lasting debt, no broke armies, the Federation and navy checks, AI wars in the late game).
  - If a faction never reaches its second stage, or an existing check fails, tune that stage's numbers within the anti-goals and ledger it.
  - Never relax an existing check without the developer.
- [ ] **Step 3: Measure the developer's save.** Write a one-off scratch test (deleted after) loading `~/.config/crowns-and-oaths/saves/save-aefe915d50c9af6f.crowns` through `decodeSave`. Run ten years, listing each `warDeclared`, each `peace` with its provinces, and each `stageChanged`.
  - Before (18e on master): Mercia's wars only.
  - Expected: wars from Muberk or Kush kingdoms that change land.
  - Record the result in the ledger and the PR, whatever it is.
- [ ] **Step 4: Docs.**
  - `16-ai`: "As built in Phase 18f" (stages, the conditions, the rulings above, the soak's stage counts and the save's result) and the goal profiles table with each faction's stages.
  - The roadmap row.
  - Run `pnpm vitest run src/data/content/base-pack.test.ts`.
- [ ] **Step 5: Full ready check and timing.** Run the full ready check. Time the base-pack "stays fast" tests alone against master, which must be within noise.
- [ ] **Step 6: Commit:** `test: the soak checks every faction's stages; docs for 18f`
