# Phase 18a: Interface Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the numbers that decide a fight (army, fleet and battle stats), turn captured provinces into side cards that never stop the clock, and list every ongoing mission at the top of the Decisions panel.

**Architecture:** Two new rules functions, `armyStrength` and `fleetStrength`, work out an army's and a fleet's standing power with the same arithmetic the battles use (shared helpers, so the panel can't disagree with a battle). The panels read them through their view models. A siege won no longer queues a pop-up: it records a `Headline` on the player's country, which the news stack shows as a card. A new `ongoingView` gathers open tasks and colony sites for the Decisions panel.

**Tech Stack:** TypeScript, React, Vitest, Playwright, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-21-phase-18-playtest-revisions-design.md`, sections "Intent" (items 1-4), "18a: Interface", "Wiki and docs" (18a), "Anti-goals" and the 18a completion criteria.

## Global Constraints

- `src/sim/` imports nothing from `src/render/`, `src/ui/`, `src/input/`, `src/app/` or `src/data/`; no `Math.random`.
- Visible text goes through localization keys in `content/base/localization/en/` named in `src/ui/text-keys.ts`.
- TDD: each test is written first and seen failing.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Army totals:** attack = Σ over regiments of the unit's attack × soldiers ÷ regiment size, then the factors that apply wherever the army fights, each on its own line, then the result. Terrain, matchups, morale and the die show only in battle.
- **Captured provinces:** a side card when the player's side takes or retakes a province by siege, and when an enemy takes one of the player's provinces. It never stops the clock. Clicking it centres the map on the province. Saves keep no cards.
- **Ongoing:** heads the Decisions panel while anything is under way. A task shows its name, what it needs and its months left; an expedition or settling shows its province, stage and months left. The Faction panel's task list moves here.
- **Anti-goals:** an army's or battle's shown power is the number the rules use; no capture the player used to hear of goes unheard.

## Decisions this plan makes (for the developer to check)

1. **Regiment rows stay grouped by unit type**, as today ("Heavy Pikemen ×2 · 1,950"), each with a line of the unit's own stats: "Attack 6 · Defense 10 · Mobility 3 · Morale 3". The spec says one row per regiment, but regiments of one unit have the same stats, and a 40-regiment army would need 40 rows. Ships likewise, by type: "Attack 8 · Defense 6".
2. **What the army totals count:** units, heritage on the units' tags, archers (attack only), the ruler's trait, research, faction, food shortage, a coal shortage's halving, and the army's own commander. Heritage on terrain, terrain, matchups, morale, landing, fortress and the die are battle-only.
3. **Fleet totals count** ships (attack or defense × hull share), the attack research, the range factor and the fleet's own admiral.
4. **Headlines live on the player's country** (`CountryState.headlines`, the last 20). The `siegeWon` notice and its pop-up text go. Cards: "We took Villeas", "We retook Villeas", "Dagoria took Villeas" (an ally), "Dagoria retook Villeas", "Villeas was taken by Aidmir". An occupation ending at a peace makes no card.
5. **Clicking a capture card** selects the province (its panel opens) and slides the map so the province sits in the middle of the part of the view the panels leave uncovered. A world-news card still opens the World log.
6. **Ongoing order:** soonest done first. Open tasks don't record when they began, so "oldest first" can't be read.
7. **The battle panel's power lines show on the panel**, each side listing only its own non-zero factors, as the tooltip does today; the tooltip goes.

## Review Focus

- **An army with no commander, or a commander with 0 in the stat:** the totals equal the units' figures and no commander line shows. *(Task 1 and Task 2 tests)*
- **A rebel army, or a pirate fleet, opened in its panel:** no trait, research or faction terms; totals still shown. *(Task 1 test)*
- **An army whose regiments all have 0 soldiers, or a fleet with every hull at 0:** totals 0, no division by zero. *(Task 1 test)*
- **Several captures on one day, one by an ally:** each its own card, the ally named. *(Task 4 test)*
- **A colony stage with a day left:** Ongoing shows "1 month left", never 0; a task met or failed today leaves the list. *(Task 5 test)*

---

### Task 1: An army's and a fleet's standing strength in the rules

**Files:**
- Modify: `src/sim/battles.ts` (extract the per-army arithmetic of `sidePower` into a helper both use), `src/sim/naval-battles.ts` (likewise for `navalSidePower`), `src/sim/index.ts` (export the new names)
- Test: `src/sim/battles.test.ts`, `src/sim/naval-battles.test.ts`

**Interfaces:**
- Produces:
  - `export interface ArmyStrength { units: Fixed; heritage: Fixed; archers: Fixed; trait: Fixed; research: Fixed; faction: Fixed; food: Fixed; coalShort: boolean; commander: Fixed; total: Fixed }` in `battles.ts`. The ratios are weighted as `PowerBreakdown`'s are; `commander` is a multiplier.
  - `export function armyStrength(state: GameState, rules: GameRules, army: Army, stat: 'attack' | 'defense'): ArmyStrength`
  - `export interface FleetStrength { ships: Fixed; research: Fixed; range: Fixed; admiral: Fixed; total: Fixed }` in `naval-battles.ts`
  - `export function fleetStrength(state: GameState, rules: GameRules, fleet: Fleet, stat: 'attack' | 'defense'): FleetStrength`

- [ ] **Step 1: Write the failing tests** in `battles.test.ts`:
  - `"an army's strength is its regiments' stat × soldiers, its standing bonuses and its commander"`: a two-regiment army with a commander of offense 3. Expect `armyStrength(...,'attack').units` to equal Σ attack × soldiers ÷ regiment size, `commander` to be `ONE + 3 × commanderPerPoint`, and `total` to equal `units × commander` when no other bonus applies.
  - `"an army alone in a battle with no terrain, full morale and nothing to match against has the strength the panel shows"`: put the army in a battle on a province where its units have no terrain effect, against an enemy that none of its units is strong or weak against, at full morale. Pick the roll whose `battle.dice` factor is `ONE`. Expect `sidePower(...).total` toBe `armyStrength(...).total`, for attacker and defender.
  - `"a rebel army has no trait, research or faction, and an army with no soldiers has strength 0"`: expect the rebel army's trait, research and faction to be 0; and with every regiment's soldiers at 0, `units` and `total` 0.
  - `"an army without a commander, or one with 0 in the stat, counts ×1"`: expect `commander` toBe `ONE` both ways.
- [ ] **Step 2: Write the failing tests** in `naval-battles.test.ts`:
  - `"a fleet's strength is its ships' stat × hull share, its range and its admiral"`: expect `ships`, `admiral` and `total` (ships × range × admiral, with research when attacking).
  - `"a fleet alone in a naval battle matches its strength when terrain and morale add nothing"`: `navalSidePower(...).total` toBe `fleetStrength(...).total` at the roll whose dice factor is `ONE`.
  - `"a pirate fleet has no research, and a fleet with every hull at 0 has strength 0"`.
- [ ] **Step 3: Run them.** `pnpm vitest run src/sim/battles.test.ts src/sim/naval-battles.test.ts`. Expected: FAIL, the functions are not defined.
- [ ] **Step 4: Implement** `armyStrength` and `fleetStrength`. Extract from `sidePower` the per-army loop into a helper that takes the battle-only inputs (terrain places, enemy regiments, morale penalty, landing, fortress) as parameters, so `armyStrength` calls it with none of them. Do the same for `navalSidePower`. `sidePower` and `navalSidePower` keep their signatures and results: every existing battle test must pass unchanged.
- [ ] **Step 5: Run** `pnpm vitest run src/sim/`. Expected: PASS.
- [ ] **Step 6: Commit.** `git commit -m "feat: an army's and a fleet's standing strength, worked out as battles do"`

### Task 2: Army and fleet panels show their stats

**Files:**
- Modify: `src/ui/military-view.ts` (`ArmyView`, `armyView`), `src/ui/ArmyPanel.tsx`, `src/ui/fleet-view.ts` (`FleetView`), `src/ui/FleetPanel.tsx`, `src/ui/battle-view.ts` (export the line formatter), `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`, the panels' CSS
- Test: `src/ui/military-view.test.ts`, `src/ui/ArmyPanel.test.tsx`, `src/ui/fleet-view.test.ts`, `src/ui/FleetPanel.test.tsx`

**Interfaces:**
- Consumes: `armyStrength`, `fleetStrength` (Task 1).
- Produces:
  - `export function strengthLines(text: Text, s: ArmyStrength, faction: string): string[]` in `battle-view.ts`: the same `battle.cause.*` lines the battle tooltip uses, each non-zero factor, then the commander, then `= total`.
  - `ArmyView.strength: { attack: { text: string; lines: string[] }; defense: { text: string; lines: string[] } }`. `text` is "Attack 46.8" and "Defense 52".
  - `ArmyView.regiments[i].statsText: string`.
  - `FleetView.strength` (same shape) and `FleetView.ships[i].statsText`.
  - Keys: `militaryStrengthAttack` ('Attack {value}'), `militaryStrengthDefense` ('Defense {value}'), `militaryRegimentStats` ('Attack {attack} · Defense {defense} · Mobility {mobility} · Morale {morale}'), `fleetShipStats` ('Attack {attack} · Defense {defense}'). A fleet's lines reuse the naval battle's cause keys.

- [ ] **Step 1: Write the failing view tests:**
  - `military-view.test.ts`, `"an army shows its attack and defense with each factor, its commander last"`: an army with a commander of offense 3. Expect `strength.attack.text` 'Attack 7.8' for the figures your fixture gives, and its lines to end with 'Commander ×1.3' and '= 7.8'.
  - `"without a commander the totals are the units' and no commander line shows"`.
  - `"each unit's row carries the unit's own stats"`: expect `regiments[0].statsText` toBe 'Attack 6 · Defense 10 · Mobility 3 · Morale 3' for a Heavy Pikemen fixture.
  - `fleet-view.test.ts`: `"a fleet shows its attack and defense with its admiral, and each ship type its stats"`.
- [ ] **Step 2: Write the failing component tests:** `ArmyPanel.test.tsx` `"the army panel shows attack and defense with their lines, and each unit's stats"` (by `data-testid="army-strength"`), and `FleetPanel.test.tsx` the same for `fleet-strength`.
- [ ] **Step 3: Run them.** `pnpm vitest run src/ui/military-view.test.ts src/ui/ArmyPanel.test.tsx src/ui/fleet-view.test.ts src/ui/FleetPanel.test.tsx`. Expected: FAIL.
- [ ] **Step 4: Implement.** The panels show a Strength section above Regiments. Each total sits on its own row with its lines listed under it, muted. Each regiment and ship row shows its stats line under its name. The faction line's name comes from `factionLineName`, as the battle does, for the player's own army only.
- [ ] **Step 5: Run** `pnpm vitest run src/ui/` and `pnpm vitest run src/data/content/` (localization keys). Expected: PASS.
- [ ] **Step 6: Commit.** `git commit -m "feat: army and fleet panels show their attack and defense and each unit's stats"`

### Task 3: The battle panels show their power line by line

**Files:**
- Modify: `src/ui/battle-view.ts` (`BattleSideView.powerTooltip` → `powerLines`), `src/ui/BattlePanel.tsx`, `src/ui/fleet-view.ts` (`NavalBattleSideView.powerTooltip` → `powerLines`), `src/ui/NavalBattlePanel.tsx`
- Test: `src/ui/battle-view.test.ts`, `src/ui/BattlePanel.test.tsx`, the naval battle tests in `src/ui/fleet-view.test.ts`

**Interfaces:**
- Produces: `BattleSideView.powerLines: string[]` and `NavalBattleSideView.powerLines: readonly string[]`, with the content `powerTooltip` has today.

- [ ] **Step 1: Write the failing tests:**
  - `BattlePanel.test.tsx`, `"each side lists its power's factors on the panel"`: after a day fought, the `battle-power-lines` list of the attacker holds 'Units …', 'Terrain −25%' (for a hills fixture), 'Commander ×1.3' and '= …', with no tooltip needed.
  - `battle-view.test.ts`, `"a side's power lines match its breakdown"`: rename the existing tooltip test to `powerLines`, and check the last line against `today.power.total`.
  - The naval equivalent, with `naval-power-lines`.
- [ ] **Step 2: Run them.** `pnpm vitest run src/ui/battle-view.test.ts src/ui/BattlePanel.test.tsx src/ui/fleet-view.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Under "Power 84.2", each side renders its lines as a list. Before the first day there are none.
- [ ] **Step 4: Run** `pnpm vitest run src/ui/`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: the battle panels list each side's power factors"`

### Task 4: Captured provinces become side cards

**Files:**
- Modify:
  - **rules:** `src/sim/economy-state.ts` (`CountryState.headlines`), `src/sim/succession.ts` (the `headline` helper; remove the `siegeWon` notice), `src/sim/sieges.ts`, `src/sim/index.ts`;
  - **cards:** `src/ui/news-cards.ts`, `src/ui/NewsCards.tsx`, `src/ui/event-view.ts` (drop the `siegeWon` case);
  - **map:** `src/input/controller.ts` (`focusOn`), `src/ui/MapView.tsx` (`focus` prop), `src/ui/App.tsx`;
  - **text:** `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`.
- Test: `src/sim/sieges.test.ts`, `src/ui/news-cards.test.ts`, `src/ui/NewsCards.test.tsx`, `src/input/controller.test.ts`, `tests/e2e/war.spec.ts`

**Interfaces:**
- Produces:
  - `export interface Headline { day: number; kind: 'took' | 'retook' | 'lost'; province: string; by: string }` (sim). `by` is the country that took it.
  - `CountryState.headlines: readonly Headline[]`: the player's newest 20, newest last. Every other country's stays empty.
  - `export function headline(state: GameState, h: Omit<Headline, 'day'>): GameState`, next to `notify`. It drops the oldest past `HEADLINES_KEPT = 20`.
  - `export type NewsItem = { kind: 'log'; entry: LogEntry } | { kind: 'headline'; headline: Headline }`; `NewsCard.item: NewsItem`, replacing `entry`.
  - `export function newHeadlines(game: GameState, before: readonly Headline[]): Headline[]`; `withNewCards(cards, items: readonly NewsItem[], nextId)`; `export function headlineLine(game: GameState, text: Text, h: Headline): string`.
  - `NewsStack` gains a prop `onShowProvince: (province: string) => void`.
  - `InputController.focusOn(point: Point): void`: slides the camera so `point` lands in the middle of the uncovered part of the view.
  - `MapViewProps.focus: { provinceId: number; seq: number } | null`: each new `seq` calls `focusOn` on the province's centre.
  - Keys: `newsTook` ('We took {province}'), `newsRetook` ('We retook {province}'), `newsAllyTook` ('{country} took {province}'), `newsAllyRetook` ('{country} retook {province}'), `newsLost` ('{province} was taken by {country}'). The `notice.siegeWon` keys go.

- [ ] **Step 1: Write the failing rules tests** in `sieges.test.ts`, replacing the `siegeWon` notice tests:
  - `"a siege the player's side wins adds a headline and no pop-up"`: the player takes Villeas. Expect `headlines` to end with `{ kind: 'took', province: 'villeas', by: player }`, and `pending` to be unchanged.
  - `"an ally's siege is the ally's headline, and retaking is 'retook'"`.
  - `"an enemy taking the player's province is a 'lost' headline"`.
  - `"two sieges won on one day add two headlines, and only the newest 20 are kept"`.
  - `"another country's siege between strangers adds nothing"`.
- [ ] **Step 2: Write the failing card tests:**
  - `news-cards.test.ts`, `"new headlines become cards beside world news, newest first"`: `newHeadlines` returns only those not in `before`, and `withNewCards` mixes both kinds of item.
  - `"a headline's line names the taker: we, an ally or the enemy"`: expect the five English lines above.
  - `NewsCards.test.tsx`, `"clicking a headline card shows its province; a world-news card opens the log"`.
- [ ] **Step 3: Write the failing camera test** in `controller.test.ts`: `"focusOn slides a point to the middle of the uncovered view"`. After `setCover(400, 0, null)`, then `focusOn(p)`, then `update` past the slide, `worldToScreen(camera, p).x` is within 1 of `(400 + viewWidth) / 2` and `y` of `viewHeight / 2`.
- [ ] **Step 4: Run them.** `pnpm vitest run src/sim/sieges.test.ts src/ui/news-cards.test.ts src/ui/NewsCards.test.tsx src/input/controller.test.ts`. Expected: FAIL.
- [ ] **Step 5: Implement.**
  - `sieges.ts` calls `headline` where it called `notify(…siegeWon…)`. It adds a `lost` headline when a province the player owns gets an occupier who isn't on the player's side.
  - `NewsStack` watches `game.countries[player].headlines` by identity, as it does the log. The headlines it first saw are never news.
  - `App` passes `onShowProvince`. It selects the province and bumps `focus`.
  - Remove the `siegeWon` notice from the union, from `event-view.ts` and from `ui.yaml`.
- [ ] **Step 6: Update the e2e test** in `tests/e2e/war.spec.ts`:
  - **Where:** the occupation in "justify a claim, declare war, occupy a province and take it in a peace".
  - **Replace** the popup wait (`'Villeas taken'` and its OK) with: a `news-card` containing 'We took Villeas' (timeout 120 s).
  - **The clock keeps running:** the top bar's date changes while the card shows.
  - **The card centres the map:** clicking it shows the province panel for Villeas.
- [ ] **Step 7: Run** `pnpm vitest run` (whole suite), then `pnpm build:e2e && pnpm exec playwright test tests/e2e/war.spec.ts tests/e2e/news.spec.ts`. Expected: PASS.
- [ ] **Step 8: Commit.** `git commit -m "feat: captured provinces are side cards that keep the clock running and show the province"`

### Task 5: Ongoing missions in the Decisions panel

**Files:**
- Create: `src/ui/ongoing-view.ts`, `src/ui/ongoing-view.test.ts`
- Modify: `src/ui/colony-view.ts` (export the months-left rule), `src/ui/DecisionsPanel.tsx`, `src/ui/App.tsx`, `src/ui/faction-view.ts` and `src/ui/FactionPanel.tsx` (remove `tasks`), `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/ui/ongoing-view.test.ts`, `src/ui/DecisionsPanel.test.tsx`, `src/ui/FactionPanel.test.tsx`, `src/ui/faction-view.test.ts`

**Interfaces:**
- Produces:
  - `export function siteMonthsLeft(game: GameState, rules: GameRules, until: number): number` in `colony-view.ts`: the fewest whole months covering the days left, at least 1. `colonyView` uses it too.
  - `export interface OngoingRow { id: string; title: string; need: string | null; leftText: string }`
  - `export function ongoingView(game: GameState, rules: GameRules, player: string, text: Text): OngoingRow[]`: the player's open tasks and its colony sites that are exploring or settling, soonest done first.
  - `DecisionsPanelProps.ongoing: readonly OngoingRow[]`.
  - **Keys:**
    - `ongoingHeading`: 'Ongoing';
    - `ongoingExploring`: 'Exploring {province}';
    - `ongoingSettling`: 'Settling {province}';
    - `ongoingLeft`: a plural, '{count} month left' / '{count} months left';
    - `ongoingAtEnd`: 'At its end: {effects}'.
  - **Reused:** task titles reuse `task.<id>.name`, `factionTaskIn` and `factionTaskInLevel`. The needs reuse `effectTaskDominance` and `effectTaskArmy`.

- [ ] **Step 1: Write the failing tests** in `ongoing-view.test.ts`:
  - `"a dominance task shows its name, what it needs and its months left"`: expect `{ title: 'Pirate problems', need: 'To do: naval dominance 75% in a sea zone off Sarga', leftText: '7 months left' }`.
  - `"an army task and a waiting task say what they need or what comes at their end"`.
  - `"an infrastructure task names its province and level and needs nothing more"`.
  - `"exploring and settling sites show with their months left, one day left showing 1 month"`.
  - `"rows run soonest done first, and a task met or a site finished is gone"`.
  - `"another country's tasks and sites, and a site only explored, are not listed"`.
- [ ] **Step 2: Write the failing component tests:**
  - `DecisionsPanel.test.tsx`, `"Ongoing heads the panel while anything is under way, and is absent otherwise"` (`data-testid="ongoing"` and `ongoing-row`).
  - `FactionPanel.test.tsx`: replace the task-list test with `"the Faction panel no longer lists tasks"`.
- [ ] **Step 3: Run them.** `pnpm vitest run src/ui/ongoing-view.test.ts src/ui/DecisionsPanel.test.tsx src/ui/FactionPanel.test.tsx src/ui/faction-view.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement.**
  - `App` passes `ongoingView(game, rules, player, text)` to the Decisions panel.
  - Remove `tasks` from the faction view and panel, and its now-unused key.
  - Change `ui.yaml`'s task explanation ("The Faction panel lists it.") to "The Decisions panel lists it under Ongoing."
- [ ] **Step 5: Run** `pnpm vitest run`. Expected: PASS.
- [ ] **Step 6: Commit.** `git commit -m "feat: the Decisions panel lists ongoing missions with what they need and the months left"`

### Task 6: Wiki and design docs

**Files:**
- Modify:
  - **wiki:** `content/base/wiki/en/armies.md`, `fleets.md`, `battles.md`, `naval-battles.md`, `sieges.md`, `decisions.md`, `events.md` (line 81: tasks now listed under Ongoing), `world-log.md` (captures as cards);
  - **design docs:** `docs/design/10-units.md`, `11-battle-and-war.md`, `12-navy.md`, `17-ui-controls.md`, `roadmap.md`.
- Test: `src/data/content/base-pack.test.ts` (wiki links and placeholders)

- [ ] **Step 1: Update the wiki:**
  - the army and fleet panels' Strength section and each unit's stats;
  - the battle panels' power lines;
  - captured provinces as cards that keep the clock running and show the province when clicked;
  - Ongoing in the Decisions panel.
- [ ] **Step 2: Update the design docs:**
  - **"As built in Phase 18a"** in 10, 11, 12 and 17, with this plan's Decisions 1-7.
  - **The roadmap:**
    - add Phase 18 "Play-test revisions" (three PRs: 18a interface, built 2026-12-21; 18b AI armies; 18c settling and the Federation) before art, sound and release;
    - renumber art, sound and release to 19;
    - add the mermaid chain's new node.
- [ ] **Step 3: Run** `pnpm test` and `pnpm format:check`. Expected: PASS.
- [ ] **Step 4: Commit.** `git commit -m "docs: Phase 18a's panels, battle lines, capture cards and Ongoing in the wiki and design docs"`

## After the last task

Run the final whole-branch review as the executing skill says. Before any push, run the ready check (`pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`) and the soak (`pnpm test:soak`).
