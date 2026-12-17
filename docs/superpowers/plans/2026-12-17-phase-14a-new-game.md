# Phase 14a: A New Game and Its End Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The app opens on a title screen. The player picks any of the 17 playable countries on the map and a difficulty, and plays until game over or year 500. The end-of-campaign summary then gives the game's verdict, from a campaign record every country keeps.

**Architecture:**
- **The rules gain three fields in `GameState`:**
  - `difficulty`, which changes the player's production in `provinceOutput`;
  - `campaign`, holding game over and the year-500 question, both of which hold the clock;
  - `records`, each country's campaign record, counted where things happen: `cedeProvince`, `crown`, `declareWar`, `makePeace`, the battle days, `closeMonth` and the effects.
- **Faction goals are data,** checked by `goalAchieved`.
- **The UI gains a `Shell` above `App`.** It switches between the title screen, faction select, the game and the summary. `App` takes its player from the game it is given instead of `content.defaultCountry`.

**Tech Stack:** TypeScript, React, PixiJS, Vitest, Playwright, Zod (via `src/data/zod.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-17-phase-14-game-flow-design.md`. The sections that apply:
- Intent;
- Delivery (14a);
- Decided with the developer;
- Goals 14a;
- "Rules: a new game (14a)", all of it;
- UI;
- Data (difficulty, goals; the 14a wiki articles);
- Non-goals and Anti-goals;
- Testing (the 14a items);
- Docs to update (overview, UI, factions, roadmap).

**Design sources:**
- `docs/design/00-overview.md`: Campaign shape and Difficulty.
- `docs/design/17-ui-controls.md`: Screens and Faction select.
- `docs/design/02-factions.md`: Faction goals.

## Global Constraints

- **Headless rules:** `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`. Rules take their data as arguments. Randomness comes only from `src/sim/dice.ts`. Amounts are `Fixed` (millionths).
- **Data, not code:** difficulty levels, goals, and which events count as plague or piracy are content. No event or decision ID is written into `src/sim/`.
- **Visible text:** every string the player reads is a localization key in `content/base/localization/en/`, named in `src/ui/text-keys.ts`. That includes difficulty names, star ratings and goal lines.
- **Zod and TDD:** use `import { z } from '../zod'`. Each step's test is written and seen to fail before the code.
- **Records for everyone (spec):** every country's record counts, AI or not, with the AI on or off. Pirates and rebels keep no record.
- **The AI is the same at every difficulty (spec):** difficulty changes only the player's production, and never gold.
- **Speed:** the "every AI acting" year in `src/data/content/base-pack.test.ts` stays under its limit. Measure after Tasks 3 and 4, and ledger the numbers.

## Decisions this plan makes (for the developer to check)

1. **Field names.** The spec's "tally" is `records` in code (`CountryRecord`), because `FactionState.tally` already exists as Leon's monthly colony-work count.
2. **Start income** (the spec's "monthly income on 1 January 149") is January 149's gold income, recorded when the first month closes. No month has closed on the first day.
3. **Gold earned** is the sum of a month's gold ledger lines that are above 0, added for every country at `closeMonth`.
4. **Kills on a shared side** are split each battle day among the side's countries, by the men each had that morning. The spec says "by the men each brought at the battle's start", but the start isn't kept per country, and the daily split comes to the same thing for a side that doesn't change. Ships sunk are split the same way, by ships.
5. **Soldiers drowned** in sunk transports count with attrition, under "lost outside battle". That means every loss that isn't in a land battle.
6. **"Plundered by raiders"** counts gold lost to a `raiders` effect, and also gold lost to raiding fleets (`raidDay`). Mercia's peacetime raids are the "Mercians cost you" the developer asked about. (The spec named the Raiders event only.)
7. **Which events count** is data. An event may carry `records: "plague"` (plague) or `records: "piracy"` (`pirate_invasion`). Population lost to a `plague` event's effects, spreads included, counts as plague deaths. Population lost to a `piracy` event counts as taken by pirates. A `piracy` event's `repel` effect that comes out repelled counts as piracy stopped.
8. **A colony broken away** (Leon's goal) is counted when rebels or a great revolt take a province that `isColony` said was a colony just before the cede. A colony ceded at a peace doesn't count.
9. **Aidmir's "legitimacy outside its danger band"** is the goal condition `meterAtLeast` with legitimacy at 20, the AI profile's danger line. For a regional meter it reads the lowest region.
10. **Faction select builds its preview world with `player: null`.** Play then calls `newGame` with the same seed and the chosen country. A test pins that the rulers are the same either way.
11. **e2e:** a new helper, `startNewGame(page)`, clicks New game, then Play (Seirone, Journeyman), then waits for the game. Every existing spec's `waitForMap(page)` that expects a game becomes `startNewGame(page)`.

## Review Focus

1. **A second game is fresh.** After Exit to title, New game and Play start on 1 January 149, with a new record and nothing left from the last game: no panels, no menu, no pending event. Test in Task 7.
2. **Difficulty never reaches gold or the AI.** Novice changes neither the player's tax nor an AI's production, only the player's goods. Test in Task 1.
3. **Game over and year 500 on the same day.** Game over wins: no year-500 question for a fallen realm. Test in Task 4.
4. **A fallen realm's summary.** It has no provinces, possibly no ruler, and a rank last of all. It renders without a gap or a crash. Test in Task 9.
5. **The preview's rulers are the game's.** The same seed with `player: null` and with the chosen country gives the same ruler, age and traits for every playable country, Kush kingdoms included. Test in Task 8.

---

### Task 1: Difficulty

**Files:**
- Create: `content/base/common/difficulty.json`, `src/sim/difficulty.ts`
- Modify:
  - content: `src/data/content/schemas.ts`, `load-content.ts`, `pack-files` list (wherever the common files are named);
  - rules: `src/sim/game.ts` (`GameRules.difficulty`, `GameState.difficulty`, the `newGame` option), `src/sim/province-output.ts` (`worked`, `farmingParts`), `src/sim/test-rules.ts`;
  - UI: `src/ui/economy-view.ts` (the farming row and `outputNotes`);
  - text: `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts`.
- Test: `src/sim/difficulty.test.ts`, `src/ui/economy-view.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces:
  - `GameRules.difficulty: { levels: readonly { id: string; production: Fixed }[]; default: string }`;
  - `GameState.difficulty: string`;
  - `newGame(rules, seed, player, { ai?, difficulty? })`, where `difficulty` defaults to `rules.difficulty.default`;
  - `difficultyProduction(state, rules, country): Fixed`, which is the level's `production` for the player and 0 for anyone else.

- [ ] **Step 1: Write the failing tests**
  - `the base pack has five levels, Journeyman by default`: the levels are novice 20%, apprentice 10%, journeyman 0, expert −10% and master −20%, and `default` is `journeyman`.
  - `Novice adds 20% to the player's production`: player Seirone at `novice` against `journeyman`. Seirone's Kaskimaa coal, a workshop province's goods, and a farm's food each come out × 1.2 of the stated base. The base is the `worked` multiplier with every other term equal.
  - `difficulty leaves the player's gold and the AI alone`: at `master`, Seirone's `provinceOutput(...).tax` and Aidmir's production equal their Journeyman values.
  - `the food breakdown shows a Difficulty row`: at `expert`, the player's farm province's food rows include `ui.economy.difficulty` with −10%. Another output's notes say "Difficulty −10%". At `journeyman`, neither appears.
- [ ] **Step 2: Run them to see them fail.** Run: `node_modules/.bin/vitest run src/sim/difficulty.test.ts src/ui/economy-view.test.ts src/data/content/base-pack.test.ts`. Expected: FAIL, with no `difficulty` in rules or state.
- [ ] **Step 3: Implement it.**
  - The schema is `{ levels: [{ id, productionPercent }], default }`, with `default` one of the levels (a load problem otherwise).
  - In `worked`, add `difficultyProduction` beside `ruler.production`. In `farmingParts`, give it its own part, as `ruler` has.
  - Text: the names under `ui.difficulty.<id>` (Novice, Apprentice, Journeyman, Expert, Master), and `ui.economy.difficulty: Difficulty`.
- [ ] **Step 4: Run the tests to see them pass,** then `pnpm test`. Fix tests whose hand-made rules now need `difficulty` by giving `test-rules.ts` a one-level default.
- [ ] **Step 5: Commit** `feat(difficulty): five levels change the player's production`.

### Task 2: The campaign record: rulers, provinces and wars

**Files:**
- Create: `src/sim/records.ts`
- Modify:
  - state: `src/sim/game.ts` (`GameState.records`, set in `newGame`);
  - rulers: `src/sim/succession.ts` (`passCrown`, `foundDynasty`), `src/sim/dynasty.ts` (`withDynasties`);
  - provinces: `src/sim/ownership.ts` (`cedeProvince`), `src/sim/rebels.ts` (`breakawayDay`), `src/sim/great-revolts.ts` (`breakAway`);
  - wars: `src/sim/war-sides.ts` (`declareWar`, `joinWar`), `src/sim/peace.ts` (`makePeace`, `separatePeace`).
- Test: `src/sim/records.test.ts`

**Interfaces:**
- Produces, in `records.ts`:

  ```ts
  export interface CountryRecord {
    rulers: number
    reignStart: number // day the current ruler took the throne
    longestReign: { given: string; regnal: number; days: number } | null // finished reigns only
    wars: { fought: number; won: number; lost: number; drawn: number }
    provinces: { gained: number; lost: number; most: number; mostDay: number }
    coloniesBrokeAway: number
    soldiers: { lostInBattle: Fixed; killed: Fixed; lostOutside: Fixed }
    battles: { won: number; lost: number; largestWon: Fixed }
    ships: { lost: number; sunk: number; cargoLost: number }
    piracyStopped: number
    takenByPirates: number
    plunderedByRaiders: Fixed
    plague: number
    goldEarned: Fixed
    largestArmy: { regiments: number; day: number }
    daysAtWar: number
    coloniesFounded: number
    greatRevolts: { faced: number; survived: number }
    start: { provinces: number; population: number; income: Fixed | null }
  }
  export function emptyRecord(day: number): CountryRecord
  export function withRecord(state: GameState, country: string, edit: (r: CountryRecord) => CountryRecord): GameState // no-op for PIRATES, REBELS and unknown IDs
  export function startingRecords(state: GameState, rules: GameRules): Readonly<Record<string, CountryRecord>>
  ```

  `GameState.records` is keyed by every ID in `rules.countries`.

- [ ] **Step 1: Write the failing tests** (in `records.test.ts`, with the base rules, the AI off):
  - `a new game records each country's start`: Seirone's `start.provinces` and `start.population` are its owned provinces and their population. `provinces.most` equals `start.provinces`, `rulers` is 1, and `start.income` is null.
  - `a ruler's death crowns a counted successor`: kill Seirone's ruler through `leaveFamily`, and `rulers` goes to 2. `longestReign` is the dead ruler's given name, regnal number and days reigned, and `reignStart` is today.
  - `a woken country counts its founder`: a great revolt that wakes a dormant country gives it `rulers` 1.
  - `a cede counts for both sides`: cede an Aidmir province to Seirone. Seirone's `gained` and Aidmir's `lost` each go up 1, and Seirone's `most` rises with its day.
  - `a colony lost to rebels breaks away; one ceded at peace doesn't`: Leon's colony taken in `breakawayDay` makes `coloniesBrokeAway` 1. The same colony ceded by `makePeace` leaves it at 0.
  - `a declared war counts for every country on its sides`: Aidmir declares on a Kush kingdom with an ally on each side, and all four get `wars.fought` +1. A player who joins later through `joinWar` gets +1 then.
  - `a peace with terms is won and lost; a white peace is drawn`: in `makePeace` with provinces, the receiving side's countries are `won` and the giving side's `lost`. With `isWhitePeace`, all of them are `drawn`.
  - `a separate peace is lost for the leaver only`.
- [ ] **Step 2: Run them to see them fail.** Run: `node_modules/.bin/vitest run src/sim/records.test.ts`. Expected: FAIL, with no `records`.
- [ ] **Step 3: Implement it.**
  - Count once at each chokepoint the hand-back names. `cedeProvince` is the only runtime owner change, `passCrown` the only succession, and `declareWar` and `joinWar` the only ways into a war.
  - The colony check runs in `breakawayDay` and `breakAway` before they call `cedeProvince`, because the cede clears the `colony` flag.
- [ ] **Step 4: Run the tests to see them pass,** then `pnpm test`. Fix the deep-equal state fixtures that now meet `records`.
- [ ] **Step 5: Commit** `feat(records): rulers, provinces and wars for every country`.

### Task 3: The campaign record: battles, the sea, plague and pirates

**Files:**
- Modify:
  - land: `src/sim/battle-day.ts` (`fightDay`, `endBattle`), `src/sim/military-day.ts` (`attritionDay`), `src/sim/landings-day.ts` (`sinkTransports`);
  - sea: `src/sim/naval-battles.ts` (`fightDay`, `endBattle`), `src/sim/pirates.ts` (`sinkCargoDay`), `src/sim/operations-day.ts` (`raidDay`);
  - events: `src/sim/event-effects.ts` (the `population`, `repel` and `raiders` cases), `src/sim/event-rules.ts` (`records?: 'plague' | 'piracy'` on an event);
  - faction story: `src/sim/colonization.ts` (`settled`), `src/sim/great-revolts.ts` (`startGreatRevolt`, `revoltNews` `'beaten'`);
  - content: `src/data/content/schemas.ts`, `content/base/common/events/kingdom.json` (`plague`: `"records": "plague"`; `pirate_invasion`: `"records": "piracy"`).
- Test: `src/sim/records.test.ts`

**Interfaces:**
- Consumes: `withRecord` (Task 2).
- Produces: the battle, sea, event and story fields of `CountryRecord` are kept up to date.

- [ ] **Step 1: Write the failing tests**
  - `a land battle day splits kills by the men each side's countries had`: Seirone (3000 men) and an ally (1000) fight Aidmir. The day's Aidmir losses L credit Seirone 0.75 L and the ally 0.25 L in `killed`, and each country's own `lostInBattle` is its armies' soldiers lost.
  - `a won battle counts for every country on the winning side, with the enemy's start as its size`: `battles.won` +1 each and `largestWon` = the loser side's `start`. The losers' `battles.lost` +1.
  - `rebels fight in the record but keep none`: a battle against REBELS moves the country's `battles` and `soldiers`, and no record exists for `rebels`.
  - `attrition and drowned soldiers are lost outside battle`.
  - `naval losses: own ships lost, enemy ships sunk split by ships, cargo lost to pirates`. Also `beating pirates is piracy stopped`: a naval battle pirates lose gives each winning country `piracyStopped` +1, and pirates keep no record.
  - `a piracy event's losses and repels count`: `pirate_invasion` raided takes the population difference into `takenByPirates`, and repelled adds `piracyStopped` 1.
  - `plague deaths count, spreads included`: answering `plague` with `run_its_course`, then its spread, adds both population losses to `plague`. A non-plague population effect adds nothing.
  - `plundered by raiders`: a successful `raiders` effect and a `raidDay` take add the gold to the victim's `plunderedByRaiders`.
  - `colonies founded and great revolts faced and survived`.
- [ ] **Step 2: Run them to see them fail.** Run: `node_modules/.bin/vitest run src/sim/records.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement it.**
  - Own losses come from diffing each army's soldiers (each fleet's ships) around the existing loss calls.
  - Effects find their event's `records` through `source.id` in `rules.events`.
- [ ] **Step 4: Run the tests to see them pass,** then `pnpm test`. Measure speed: `node_modules/.bin/vitest run src/data/content/base-pack.test.ts -t "every AI acting" --silent=false`, and ledger both numbers.
- [ ] **Step 5: Commit** `feat(records): battles, the sea, plague and pirates`.

### Task 4: Days, months and the campaign's end in the rules

**Files:**
- Create: `src/sim/campaign.ts`
- Modify:
  - `src/sim/game.ts`: `GameState.campaign`; `advanceDay` wraps its existing body (both return points) with `recordsDay`, then `campaignDay`;
  - `src/sim/month.ts` (`closeMonth`);
  - `src/sim/commands.ts`: `{ type: 'keepPlaying' }`;
  - `src/ui/game-clock.ts` (`held`).
- Test: `src/sim/campaign.test.ts`, `src/sim/records.test.ts`, `src/ui/game-clock.test.ts`

**Interfaces:**
- Produces:
  - `GameState.campaign: { fallen: boolean; yearEnd: 'ahead' | 'asking' | 'kept' }`;
  - `recordsDay(state, rules): GameState`, which adds `daysAtWar` (`inAnyWar`) and raises `largestArmy` (Σ regiments of `armiesOf`) for every country;
  - `campaignDay(state, rules): GameState`;
  - `campaignHeld(state): boolean`, true when fallen or asking;
  - `goldIncome(ledger): Fixed`;
  - the `keepPlaying` command, refused with `ui.campaign.refusal.notAsked` unless asking.

- [ ] **Step 1: Write the failing tests**
  - `days at war and the largest army are counted each day`.
  - `a closed month adds its gold income, and January 149's is the start income`: `goldEarned` grows by the sum of the positive gold lines, and `start.income` is set once, at the first close.
  - `the player who owns nothing has fallen that day`: cede the player's last province, and after the day `campaign.fallen` is true and the clock is held. With `player: null`, nothing falls.
  - `1 January 500 asks once`: advance to 31 December 499, then one day, and `yearEnd` is `'asking'` and held. `keepPlaying` makes it `'kept'`, and later years don't ask again. `keepPlaying` before then is refused.
  - `game over beats the year-500 question on the same day`: the player's last province is lost on 1 January 500, so `fallen` is true and `yearEnd` stays `'ahead'`.
  - `the clock doesn't run while the campaign holds it` (`game-clock.test.ts`).
- [ ] **Step 2: Run them to see them fail.** Run: `node_modules/.bin/vitest run src/sim/campaign.test.ts src/sim/records.test.ts src/ui/game-clock.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement it.** The 1 January 500 day is `toDayNumber(rules.calendar, { year: 500, month: 1, day: 1 })`. The refusal text goes in `ui.yaml`.
- [ ] **Step 4: Run the tests to see them pass,** then `pnpm test`. Measure speed as in Task 3, and ledger it.
- [ ] **Step 5: Commit** `feat(campaign): game over and the year-500 question`.

### Task 5: Faction goals and the world rank

**Files:**
- Create: `src/sim/goals.ts`
- Modify:
  - content: `src/data/content/schemas.ts`, `load-content.ts`, `content/base/common/factions.json` (a `goal` for seirone, aidmir, leon, mercia, muberk, kush);
  - rules: `src/sim/faction-rules.ts` (`FactionRules.goals`);
  - text: `content/base/localization/en/factions.yaml` (or the file that holds faction text: `faction.<id>.goal`).
- Test: `src/sim/goals.test.ts`, `src/data/content/base-pack.test.ts`

**Interfaces:**
- Produces:

  ```ts
  export type GoalCondition =
    | { kind: 'ownsRegion'; region: string }
    | { kind: 'holdsStart' }
    | { kind: 'meterAtLeast'; meter: string; value: Fixed } // a regional meter: its lowest region
    | { kind: 'noColonyBrokeAway' }
    | { kind: 'laneDominance'; atLeast: Fixed }
    | { kind: 'ownsStartOf'; country: string }
    | { kind: 'tookDecision'; decision: string }
  export interface FactionGoal { stars: 1 | 2 | 3; conditions: readonly GoalCondition[] }
  export function goalOf(rules: GameRules, country: string): FactionGoal | null
  export function goalAchieved(state: GameState, rules: GameRules, country: string): boolean | null // null: no goal
  export function worldRank(state: GameState, rules: GameRules, country: string): { rank: number; of: number }
  ```

  `worldRank` ranks the countries with land by provinces held, then by population. A country with none ranks `of + 1`.

- [ ] **Step 1: Write the failing tests**
  - Each condition passes and fails:
    - Seirone owning all 12 Aravell provinces against 11;
    - Aidmir holding its start, then not after one cede;
    - Aidmir's legitimacy with its lowest region at 20 against 19;
    - Leon with `coloniesBrokeAway` 0 against 1;
    - Leon's `laneDominance` at 50 against 49;
    - Mercia owning one Leon start province against none;
    - Muberk owning the Midland;
    - a Kush kingdom with `claim_kush_throne` taken.
  - `the base pack's goals`: the six factions have the table's conditions and stars (Seirone 2, Aidmir 3, Leon 2, Mercia 2, Muberk 1, Kush 3), and `federation` and the others have none.
  - `the world rank`: on a new game Aidmir ranks first by provinces, and a fallen country ranks last.
- [ ] **Step 2: Run them to see them fail.** Run: `node_modules/.bin/vitest run src/sim/goals.test.ts src/data/content/base-pack.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement it.**
  - A region, country, meter or decision the goal names must exist, else it's a load problem.
  - Draft the goal lines from `02-factions.md`, one sentence each, for the developer to edit (for example Seirone: "Retake Aravell, the motherland.").
- [ ] **Step 4: Run the tests to see them pass,** then `pnpm test`.
- [ ] **Step 5: Commit** `feat(goals): each faction's goal, as data`.

### Task 6: The faction-select map mode

**Files:**
- Modify: `src/render/map-modes.ts` (`MapModeId`, `MapColors.playable`, `mapColors`, `provinceColor`)
- Test: `src/render/map-modes.test.ts`

**Interfaces:**
- Produces:
  - `MapModeId` gains `'factionSelect'`. It is not in the map-mode buttons or hotkeys.
  - `MapColors.playable: ReadonlySet<string>`.
  - In `'factionSelect'` mode, a playable country's land is its political color. Another owner's land is that color mixed toward `DIM_TO` by `LAND_DIM`, as the naval mode dims land. Sea and unowned land are as in political mode.

- [ ] **Step 1: Write the failing test** `faction select greys countries that can't be played`: Seirone's province keeps Seirone's color, and an Eccitia province is dimmed.
- [ ] **Step 2: Run it to see it fail.** Run: `node_modules/.bin/vitest run src/render/map-modes.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run it to see it pass,** then `pnpm test`.
- [ ] **Step 5: Commit** `feat(map): the faction-select mode greys countries that can't be played`.

### Task 7: The shell, the title screen and Exit to title

**Files:**
- Create: `src/ui/Shell.tsx`, `src/ui/TitleScreen.tsx`, `src/ui/ConfirmDialog.tsx` (a small Yes/No dialog in the game-menu style, unless one already exists)
- Modify:
  - `src/ui/Root.tsx` (its default `AppComponent` becomes `Shell`);
  - `src/ui/App.tsx`: `player = game.player`, used in place of every `content.defaultCountry`. New props `startGame` (required in practice), `onExitToTitle`, and `onCampaignEnd(game: GameState, fallen: boolean)`;
  - `src/ui/GameMenu.tsx` (Exit to title above Quit);
  - `src/ui/use-game-clock.ts`;
  - `global.css`, `ui.yaml`, `text-keys.ts`.
- Test: `src/ui/Shell.test.tsx`, `src/ui/TitleScreen.test.tsx`, `src/ui/GameMenu.test.tsx`, `src/ui/App.test.tsx`, `src/ui/Root.test.tsx`

**Interfaces:**
- Consumes: `newGame` with `difficulty` (Task 1).
- Produces:
  - `type Screen = { kind: 'title' } | { kind: 'select' } | { kind: 'game'; start: GameState } | { kind: 'summary'; game: GameState; fallen: boolean }`;
  - `Shell({ windowApi, content, MapComponent?, frames? })`, which renders `App` with `key` set to a new number for each game, so a second game mounts fresh;
  - `TitleScreen({ onNewGame, onQuit })`, where Continue, Load and Settings are greyed with `UI_TEXT.comingPhase14`.

- [ ] **Step 1: Write the failing tests**
  - `the app opens on the title screen`: Root, once loaded, shows the game's name and the buttons Continue, New game, Load, Settings and Quit. The first, third and fourth are disabled, with the coming note.
  - `Quit on the title screen quits the window`.
  - `the game plays the country it was given`: App with a `startGame` for Leon shows Leon's stats in the top bar.
  - `Exit to title asks, then leaves`: the game menu shows Exit to title above Quit, and its dialog has Leave and Stay. Stay keeps the game, and Leave calls `onExitToTitle`.
  - `a second game is fresh`: in the Shell, play a game for some days with a panel open, exit, start another, and its date is 1 January 149, no panel is open, and the menu is closed.
- [ ] **Step 2: Run them to see them fail.** Run: `node_modules/.bin/vitest run src/ui/Shell.test.tsx src/ui/TitleScreen.test.tsx src/ui/GameMenu.test.tsx src/ui/App.test.tsx src/ui/Root.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement it.** The Exit to title question reads "Leave this game? Its progress will be lost." (Leave / Stay); 14b rewords it to "since your last save". Until Task 8, New game starts Seirone at Journeyman straight away. Task 8 puts faction select in between.
- [ ] **Step 4: Run the tests to see them pass,** then `pnpm test`.
- [ ] **Step 5: Commit** `feat(ui): the title screen and Exit to title`.

### Task 8: Faction select

**Files:**
- Create: `src/ui/FactionSelect.tsx`, `src/ui/faction-select-view.ts`
- Modify: `src/ui/Shell.tsx`, `src/ui/MapView.tsx` (if it needs a prop to drop the in-game overlays), `global.css`, `ui.yaml`, `text-keys.ts`
- Test: `src/ui/faction-select-view.test.ts`, `src/ui/FactionSelect.test.tsx`, `src/sim/game.test.ts`

**Interfaces:**
- Consumes: the `'factionSelect'` mode (Task 6), `goalOf` (Task 5), `rules.difficulty` (Task 1).
- Produces:
  - `factionSelectView(preview: GameState, rules, text, country): { name: string; ruler: { name: string; age: number; traits: string[] } | null; meter: string | null; stars: number | null; goal: string | null; playable: boolean }`;
  - `FactionSelect({ content, MapComponent, onPlay(start: GameState), onBack })`.

- [ ] **Step 1: Write the failing tests**
  - `the preview's rulers are the game's`: for seeds 1 to 3 and every playable country, `newGame(rules, s, null, { ai: true })` and `newGame(rules, s, country, { ai: true })` give the country the same ruler, born day and trait (`game.test.ts`).
  - `the summary of a country`:
    - Seirone shows its name, its ruler's name, age and trait, its meter name (Federation Dominance), 2 stars and its goal line;
    - a Kush kingdom shows the Kush goal and 3 stars;
    - Eccitia is `playable: false`.
  - `Seirone is chosen at first, and Journeyman`.
  - `clicking an unplayable country changes nothing; a playable one chooses it`: a stub map clicks an Eccitia province, then a Leon province, and the summary names Leon.
  - `Play starts the chosen country at the chosen difficulty`: choose Leon and Expert, then Play, and `onPlay`'s state has `player: 'leon'`, `difficulty: 'expert'` and `ai` on.
  - `Back returns to the title`.
- [ ] **Step 2: Run them to see them fail.** Run: `node_modules/.bin/vitest run src/ui/faction-select-view.test.ts src/ui/FactionSelect.test.tsx src/sim/game.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement it.**
  - The seed is rolled when the screen mounts, and the preview is built with `player: null`. The AI flag comes from `aiAtStart()`. Play calls `newGame(rules, seed, chosen, { ai, difficulty })`.
  - The chosen country's land goes to the map as `picked`, so it is outlined.
  - Each difficulty button's tooltip states its production change.
- [ ] **Step 4: Run the tests to see them pass,** then `pnpm test`.
- [ ] **Step 5: Commit** `feat(ui): faction select on the map, with difficulty`.

### Task 9: Year 500, game over and the summary

**Files:**
- Create: `src/ui/YearEndDialog.tsx`, `src/ui/SummaryScreen.tsx`, `src/ui/summary-view.ts`
- Modify: `src/ui/App.tsx` (the dialog while `yearEnd === 'asking'`; `onCampaignEnd(game, true)` once `fallen`), `src/ui/GameMenu.tsx` (End campaign when `yearEnd === 'kept'`, with its question), `src/ui/Shell.tsx`, `global.css`, `ui.yaml`, `text-keys.ts`
- Test: `src/ui/summary-view.test.ts`, `src/ui/SummaryScreen.test.tsx`, `src/ui/YearEndDialog.test.tsx`, `src/ui/GameMenu.test.tsx`, `src/ui/App.test.tsx`

**Interfaces:**
- Consumes: `CountryRecord` (Tasks 2-4), `goalAchieved`, `worldRank` and `goalOf` (Task 5), `campaign` and `keepPlaying` (Task 4).
- Produces: `summaryView(game, rules, text, country): { title: string; fallen: boolean; header: { country: string; ruler: string | null; date: string; difficulty: string }; goal: { line: string; achieved: boolean } | null; thenAndNow: Row[]; groups: { title: string; rows: Row[] }[] }`, where `Row = { label: string; value: string }`.

- [ ] **Step 1: Write the failing tests**
  - `the summary's groups`, from a hand-set record, in the order the spec gives:
    - Realm: rulers with the longest reign, provinces gained, lost and most with its year, gold earned, and years at war (days ÷ 365, one decimal);
    - War: wars fought, won, lost and drawn; battles won and lost, and the largest; soldiers lost in battle, killed, and lost outside battle; the largest army with its year;
    - Sea: ships lost, sunk and cargo lost; piracy stopped; taken by pirates; plundered by raiders;
    - Fate: plague deaths; the faction's story, as colonies founded for Leon, great revolts faced and survived for Aidmir, and the Kush throne for Kush.

    "Then and now" holds provinces, population, monthly income and the rank.
  - `the goal line says achieved or not`, and is null for a faction with no goal.
  - `a fallen realm's summary`: no provinces, no ruler and the last rank render with "The realm has fallen" as the title.
  - `the year-500 dialog`: End campaign calls `onCampaignEnd(game, false)`, and Keep playing applies `keepPlaying` and closes it.
  - `End campaign appears in the game menu only after Keep playing`, and asks first.
  - `game over shows the summary`: App calls `onCampaignEnd(game, true)` once `fallen`, and the Shell shows the summary with Back to title.
- [ ] **Step 2: Run them to see them fail.** Run: `node_modules/.bin/vitest run src/ui/summary-view.test.ts src/ui/SummaryScreen.test.tsx src/ui/YearEndDialog.test.tsx src/ui/GameMenu.test.tsx src/ui/App.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement it.**
  - The summary is the existing panel style, with two columns of groups, readable at the minimum window size.
  - Numbers are formatted with the existing number helpers. Soldiers and population are whole numbers, and gold uses the gold format.
- [ ] **Step 4: Run the tests to see them pass,** then `pnpm test`.
- [ ] **Step 5: Commit** `feat(ui): the year-500 choice, game over and the campaign summary`.

### Task 10: e2e

**Files:**
- Create: `tests/e2e/new-game.spec.ts`
- Modify: `tests/e2e/launch-app.ts` (`startNewGame`); every spec that calls `waitForMap(page)` to reach a game; `src/ui/e2e-hook.ts` (`fall()`, `yearEnd()`)
- Test: the whole e2e suite

**Interfaces:**
- Produces:
  - `startNewGame(page, opts?: { country?: { province: number }; difficulty?: string })`. It clicks New game; if `country` is given, it clicks that province on the faction-select map; if `difficulty` is given, it clicks that level; then it clicks Play and waits for the top bar.
  - The e2e hook's `fall()` cedes every province the player owns to null.
  - The e2e hook's `yearEnd()` sets the day to 31 December 499.

- [ ] **Step 1: Write `new-game.spec.ts`** with four cases:
  - start as Leon on Expert from the title screen, and the top bar shows Leon's treasury and the date 1 January 149;
  - Exit to title, then New game, then Play, gives a fresh 1 January 149;
  - `fall()` shows "The realm has fallen" and the summary, and Back to title returns to the title;
  - `yearEnd()` and one day bring the year-500 dialog, then End campaign shows the summary.
- [ ] **Step 2: Build, then run it to see it fail.** Run: `pnpm build:e2e && pnpm exec playwright test tests/e2e/new-game.spec.ts`. Expected: FAIL, with no hook functions or helper yet.
- [ ] **Step 3: Add the helper and hooks,** and move every existing spec to `startNewGame`. Specs that test the loading or error screen keep `firstWindow` only.
- [ ] **Step 4: Run the whole e2e suite.** Run: `pnpm build:e2e && pnpm test:e2e`. Expected: all pass, the 71 existing tests and the 4 new ones.
- [ ] **Step 5: Commit** `test(e2e): start every game from the title screen`.

### Task 11: The soak, the docs and the wiki

**Files:**
- Modify:
  - test: `src/data/content/ai-soak.test.ts`;
  - design docs: `docs/design/00-overview.md`, `17-ui-controls.md`, `02-factions.md`, `roadmap.md`;
  - wiki: `content/base/wiki/en/` (new `difficulty.md` and `end-of-campaign.md`; faction articles link their goal), plus the wiki index.
- Test: `src/data/content/ai-soak.test.ts`, `src/data/content/base-pack.test.ts`

- [ ] **Step 1: Add the soak check** `every country's record adds up`: for every country, after the run, `start.provinces + gained − lost` equals the provinces it owns. Every `soldiers` and `ships` value is at least 0. Run `pnpm test` and `pnpm test:soak`. Expected: PASS. A failure is a counting bug; find it with superpowers:systematic-debugging.
- [ ] **Step 2: Write the docs.**
  - `00-overview.md`: Difficulty and "eliminated" are decided, and Journeyman confirmed, as built in 14a.
  - `17-ui-controls.md`: Screens and Faction select, as built in Phase 14a. Add the summary's groups, and End campaign.
  - `02-factions.md`: each goal's test.
  - `roadmap.md`: Phase 14's row drops mods and languages, which go under "Not scheduled yet". 14a is built on its date.
  - Wiki: Difficulty (the table, what it changes and what it doesn't); The end of a campaign (year 500, End campaign, game over, the summary, each faction's goal).
- [ ] **Step 3: Run the base-pack test** for links and placeholders. Run: `node_modules/.bin/vitest run src/data/content/base-pack.test.ts`. Expected: PASS.
- [ ] **Step 4: Run the ready check.** Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e && pnpm test:soak`. Expected: all pass.
- [ ] **Step 5: Commit** `docs: Phase 14a's game flow, difficulty and campaign end`.
