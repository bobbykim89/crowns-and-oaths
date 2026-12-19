# Phase 15c: Interface Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The interface fixes from the developer's play-test: the peace dialog works with the map and can be dragged, as can pop-ups; the player picks the regiments or ships to split off; the army and fleet panels assign their leader; a trade route can change its good or direction; the province panel gets tabs; world news becomes cards that don't stop the clock; and the Legitimacy map mode shows only for Aidmir.

**Architecture:** Mostly UI. The sim gains three small things: an optional regiment or ship list on the split commands, an `editRoute` trade command, and world news that doesn't name the player only logged, with no pop-up. The UI keeps the peace dialog's ticks and the province tab in `UiState`, so the map and the panels share them. News cards live only in React state, made from new World log entries, and are timed on the App's frame source. A small `useDrag` hook moves the peace dialog, the pop-ups and the card stack.

**Tech Stack:** TypeScript, React, PixiJS (the map renderer), Vitest (+ jsdom for components), Playwright for e2e, Zod for content.

**Spec:** `docs/superpowers/specs/2026-12-18-phase-15-war-interface-design.md`, section "Rules: interface (15c)" and the 15c completion criteria. Source: `docs/design/20-update-1.md` (the 15c sections from "The peace dialog and the map" to "News from abroad").

## Global Constraints

- The peace dialog outlines every takeable province in the player's color and fills the ticked ones. Clicking a takeable province ticks or unticks it; other map clicks do nothing while it is open. The camera moves; the clock stays paused. It is dragged by its title bar and opens centered every time; event and notice pop-ups drag the same way.
- Split: ticked regiments (ships) go to the new army (fleet), at least one and never all. The commander stays. Morale follows today's share rule. No split in battle or retreating. "Split in half" is today's rule. Fleets keep "Split off deep-water ships".
- Leader list: every hired commander (admiral) with their stats and their army ("Idle" when free), through the existing `assignCommander`/`unassignCommander` (`assignAdmiral`/`unassignAdmiral`). The last row, "No commander" ("No admiral"), unassigns.
- `editRoute { route, good, direction }`: international routes only. It keeps the id, merchants and relationship, costs **half** an opening's price, and is refused when the same partner, good and direction already has a route, or the gold is short.
- Province tabs: Overview, Buildings, Army, and Navy (coastal provinces only), for the player's own land province. A foreign province shows Overview only, with no tab row; sea zones and wasteland are unchanged. The chosen tab is kept across selections and falls back to Overview where it doesn't exist.
- News cards: world news that doesn't name the player. They sit at the lower right, last **10 s** of real time (paused while hovered or while the player has paused), hold at most **4** with the newest on top, and drag as one stack. Clicking a card opens the World log; × closes it. Cards are not saved.
- The Legitimacy button and hotkey work only for a country whose faction has a regional meter.
- `src/sim/` imports nothing from render, ui, input, app or data; no `Math.random`. Zod is imported from `src/data/zod.ts`.
- Visible text goes through localization keys in `content/base/localization/en/`, named in `src/ui/text-keys.ts`.
- TDD: watch each test fail before writing the code that passes it.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Decisions this plan makes (for the developer to check)

1. **The peace ticks move into `UiState`** (`peaceTicked`), cleared when the dialog opens or closes, so a map click and a row click change the same list. `PeaceDialog` becomes controlled.
2. **Peace colors on the map:** takeable provinces get an outline in the player's country color, drawn like the selection outline. Ticked ones also get a fill in that color at 45% opacity. Hovering a row brightens that province the way the pointer's hover does.
3. **Dragging:** a `useDrag` hook gives an offset applied with CSS `translate`, so the centering `transform` stays. Each pop-up is keyed by its instance, so the next one opens centered. Positions are never kept.
4. **Domestic routes have no good** (they carry a tax bonus to one province), so they get no Edit button. The cost lives in `trade.json` as `open.editPercent: 50`, matching the file's percent style, and is read into `TradeRules.open.editShare`. **There is no cargo refusal**: opening a route has no cargo check today, so "checked as for a new route" is no check. An edited sea route meets the same run-time cargo limit (`limit: 'cargo'`) as a new one. Editing to the route's own good and direction is refused ("No change"), so nothing is paid for it.
5. **An edited route** keeps `id`, `merchants`, `relationship`, `since`, `stopped`, `month` and `lastMonth`, and clears `limit` (the next day sets it again). The gold goes on the `routes` gold line, as opening does.
6. **News cards come from the World log.** The sim's `withNews` (and the Kush coalition's news) now notify only when the news names the player; otherwise they only log. The UI makes a card from each new log entry that touches the player, by the same `touchesPlayer` test the pop-up used, and doesn't name them. Entries already in the log when a game starts or loads never become cards.
7. **A card's 10 seconds run on the App's frame source** (the same `FrameSource` the clock uses, injectable in tests). They are paused while any card is hovered, while the player has paused the game, and while the game menu is open.
8. **Clicking a card opens the World log** only if it isn't already open (the World log action toggles; a card never closes it).
9. **The Army tab** lists every army standing in the province, any country's, the player's first; each row selects its army. **The Navy tab** shows Shipyard and Military port, or a line saying which building to build.
10. **The leader list** lists hired commanders in hiring order. The current leader's row is marked and disabled. "No commander" is disabled when the army has none. Every other row is disabled with its refusal (for example "In battle").
11. **Split greying:** the panel greys "Split selected" with "Tick at least one regiment" or "Leave at least one regiment"; the sim refuses the same lists with the same keys, plus an id that isn't in the army.
12. **Regional meters:** a new `hasRegionalMeter(rules, country)` in `faction-rules.ts`. The BottomBar hides the button, and App ignores the hotkey. A player who isn't Aidmir can't be in the mode, because the hotkey and the button are its only ways in.

## Review Focus

1. **While the peace dialog is open, a click on a province that can't be taken, or on an army, fleet or battle counter,** does nothing: no province panel and no army selected. Esc still closes the dialog unless a capitulation locks it. Pinned in Task 2.
2. **A game that starts or loads with news already in its World log shows no cards,** and a save made while cards show loads with none. Pinned in Task 7.
3. **A split naming a regiment or ship that isn't in it,** say one lost since the list opened, is refused and the state is unchanged. The panel drops ticks for regiments that are gone. Pinned in Task 3.
4. **The kept province tab:** Navy chosen, then a non-coastal province selected, shows Overview. Selecting a coastal one again shows Navy, because the fallback doesn't overwrite the choice. Pinned in Task 6.
5. **An edit that changes nothing, or that duplicates another route of the same partner, good and direction,** is refused and charges nothing. Pinned in Task 5.

---

### Task 1: Dragging the peace dialog and the pop-ups

**Files:**
- Create: `src/ui/use-drag.ts`, `src/ui/use-drag.test.tsx`
- Modify: `src/ui/PeaceDialog.tsx` (the `.panel-header` is the handle), `src/ui/EventPopup.tsx` (its title is the handle), `src/ui/App.tsx` (key `<EventPopup>` by `view.instance`), `src/ui/global.css` (`cursor: move` on the handles)
- Test: `src/ui/PeaceDialog.test.tsx`, `src/ui/EventPopup.test.tsx` (create it if there is none)

**Interfaces:**
- Produces: `useDrag(): { offset: { x: number; y: number }; handle: { onPointerDown: (e: React.PointerEvent) => void } }`. On pointerdown with the main button it listens on `window` for `pointermove` (offset += movement since the last event) and `pointerup` (stops). Clicks on buttons inside the handle don't start a drag (the target's `closest('button')`). The element applies `style={{ translate: `${offset.x}px ${offset.y}px` }}`.

- [ ] **Step 1: Write the failing tests**
  - `use-drag.test.tsx`, `test('dragging the handle moves the element by the pointer, and a button in it does not drag')`: render a tiny component using the hook. pointerDown on the handle at (10,10), pointerMove on window to (60,40), pointerUp: style `translate: 50px 30px`. pointerDown on a button inside the handle, then move: the offset is unchanged.
  - `PeaceDialog.test.tsx`, `test('the dialog drags by its title bar')`: pointerDown on `.panel-header` of `peace-dialog`, move by (−200, 0), up: `peace-dialog` has `translate: -200px 0px`.
  - `EventPopup.test.tsx`, `test('a pop-up drags by its title, and the next one opens centered')`: render App-less, `<EventPopup key={view.instance} …>`. Drag, then rerender with another instance: no `translate` offset (`0px 0px`).

- [ ] **Step 2: Run them**

Run: `pnpm exec vitest run src/ui/use-drag.test.tsx src/ui/PeaceDialog.test.tsx src/ui/EventPopup.test.tsx`
Expected: FAIL (no hook).

- [ ] **Step 3: Implement** as the Interfaces say.

- [ ] **Step 4: Run them, then `pnpm test`**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(ui): the peace dialog and pop-ups drag by their title"
```

---

### Task 2: The peace dialog on the map

**Files:**
- Modify: `src/ui/ui-state.ts` (`peaceTicked`, event `peaceToggle`), `src/ui/PeaceDialog.tsx` (controlled ticks, row hover), `src/ui/MapView.tsx` (props `peace`, `highlightProvinceId`), `src/render/map-renderer.ts` (`setPeace`, two Graphics layers redrawn on zoom like `pickedOutline`), `src/ui/App.tsx` (routing and props)
- Test: `src/ui/ui-state.test.ts`, `src/ui/PeaceDialog.test.tsx`, `src/ui/App.test.tsx`, `tests/e2e/war.spec.ts`

**Interfaces:**
- Consumes: Task 1's `useDrag` (the e2e drags the dialog aside before clicking the map).
- Produces:
  - `UiState.peaceTicked: readonly string[]`, set to `[]` by `openPeace` and `closePeace`. Event `{ type: 'peaceToggle'; province: string }` (ignored while the menu is open or no dialog is open).
  - `PeaceDialog` props replace its local list with `ticked: readonly string[]`, `onToggle(province: string)`, and `onHover(province: string | null)` (pointer enter/leave on a row).
  - `MapViewProps.peace: { outlined: ReadonlySet<number>; filled: ReadonlySet<number>; color: number } | null` and `MapViewProps.highlightProvinceId: number | null`. While it is non-null, MapView sends it to `renderer.setHover` instead of the pointer's hover.
  - `MapRenderer.setPeace(peace: MapViewProps['peace']): void`.
  - App passes `inputBlocked={state.menuOpen || asking || cancelling !== null}`, so `peaceWar` no longer blocks the map. While `peaceWar !== null`, `handleProvinceClick` dispatches `peaceToggle` for a takeable province's key and does nothing else. The counter handlers (army, fleet, battle, naval battle, right click) do nothing, as they do while picking.
  - The takeable keys come from sim `takeable(game, rules, war, sideIn(war, player))`. The outline color is the player's entry in `countryColors`.

- [ ] **Step 1: Write the failing tests**
  - `ui-state.test.ts`, `test('peace ticks toggle and clear when the dialog opens or closes')`.
  - `PeaceDialog.test.tsx`: update the existing tests to pass `ticked` and `onToggle` (a small stateful wrapper in the test file keeps their behavior). Add `test('a row reports hover and its tick goes to onToggle')`.
  - `App.test.tsx`: change "a peace taking a province recolors it on the map" to expect `mapProps.inputBlocked` false while the dialog is open. Add `test('while the peace dialog is open, the map shows the takeable provinces and a click ticks one')`:
    - `mapProps.peace.outlined` has 16;
    - `clickProvince(16)` presses `peace-province-hengara` and puts 16 in `peace.filled`;
    - hovering the row sets `mapProps.highlightProvinceId` to 16.
  - Add `test('while the peace dialog is open, other map clicks and counters do nothing')` (Review Focus 1): click the sea zone (41) and an army counter: no `province-panel`, no army panel, and the dialog stays. Esc closes it.
  - `war.spec.ts`: in the existing test, after `peace-dialog` is visible, drag its `.panel-header` 300 px to the left. Then click `spot('provinceCentre', 'villeas')` instead of the `peace-province-villeas` button, and expect that button to have `aria-pressed="true"` before the offer.

- [ ] **Step 2: Run the unit tests**

Run: `pnpm exec vitest run src/ui/ui-state.test.ts src/ui/PeaceDialog.test.tsx src/ui/App.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement** as the Interfaces say. The renderer draws the outline with the selection width and the fill at alpha 0.45, in layers under the selection outline.

- [ ] **Step 4: Run the unit tests, `pnpm test`, then `pnpm build:e2e && pnpm exec playwright test tests/e2e/war.spec.ts`**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(ui): the peace dialog outlines what it can take, and a map click ticks it"
```

---

### Task 3: Choosing what to split off

**Files:**
- Modify: `src/sim/military-commands.ts` (`splitArmy`), `src/sim/navy-commands.ts` (`splitFleet`), `src/ui/military-view.ts` (`ArmyView.splitList`), `src/ui/fleet-view.ts` (`FleetView.splitList`, `splitDeep`), `src/ui/ArmyPanel.tsx`, `src/ui/FleetPanel.tsx`, `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`, `content/base/localization/en/navy.yaml`
- Test: `src/sim/military.test.ts`, `src/sim/navy.test.ts`, `src/ui/ArmyPanel.test.tsx`, `src/ui/FleetPanel.test.tsx`

**Interfaces:**
- Produces:
  - `{ type: 'splitArmy'; army: string; regiments?: readonly string[] }`. With `regiments`, the new army takes exactly those, in the army's order; everything else stays. Refusals (after today's checks): `ui.military.refusal.splitNone` "Tick at least one regiment" (empty list), `ui.military.refusal.splitAll` "Leave at least one regiment" (every regiment listed), `ui.military.refusal.notInArmy` "Not in this army" (an unknown id). Morale: both armies `atMoraleShare(rules, …, moraleShare(rules, army))`, as today.
  - `{ type: 'splitFleet'; fleet: string; deepWater?: boolean; ships?: readonly string[] }`, the same, with `ui.navy.refusal.splitNone` "Tick at least one ship", `splitAll` "Leave at least one ship", and `notInFleet` "Not in this fleet". `ships` and `deepWater` together are refused as `notInFleet`.
  - `ArmyView.splitList: { id: string; text: string; soldiersText: string }[] | null`: one row per regiment, the unit's name and soldiers as the grouped list shows them; null when it isn't the player's. `FleetView.splitList: { id: string; text: string; hullText: string }[] | null`, and `FleetView.splitDeep: string | null` (the deep-water split's refusal text).
  - ArmyPanel: `army-split` now opens or closes the list `army-split-list`. Each row is a checkbox `army-split-<regimentId>`. Then come `army-split-selected` "Split selected", which sends `regiments` and is greyed by count with the keys above or by `actions.split`, and `army-split-half` "Split in half", which sends no list and is greyed by `actions.split`. Ticks of ids no longer in `splitList` are dropped. FleetPanel is the same with `fleet-split*`, plus `fleet-split-deep` "Split off deep-water ships" sending `deepWater: true`.
  - New keys: `ui.military.panel.splitSelected`, `ui.military.panel.splitHalf`, `ui.navy.panelText.splitSelected`, `ui.navy.panelText.splitHalf`, `ui.navy.panelText.splitDeep` "Split off deep-water ships", and the six refusals.

- [ ] **Step 1: Write the failing tests**
  - `military.test.ts`, `test('a split with a list takes exactly those regiments, the commander staying')`: a 4-regiment army with a commander; split `[r1, r3]` gives a new army with those two and no commander, the old army keeping r0, r2 and the commander, morale shared as in the existing split test.
  - `military.test.ts`, `test('a split list is refused when empty, whole, or naming a stranger')` (Review Focus 3): each case gives its key, and the state is unchanged.
  - `navy.test.ts`: the same two for fleets, plus `ships` with `deepWater` refused.
  - `ArmyPanel.test.tsx`: change the existing Split assertion. Add `test('Split opens the regiment list; Split selected sends the ticks, Split in half sends none')` and `test('Split selected is greyed with none or all ticked')`.
  - `FleetPanel.test.tsx`: the same, plus `test('Split off deep-water ships sends deepWater and greys when all ships are one kind')`.

- [ ] **Step 2: Run them**

Run: `pnpm exec vitest run src/sim/military.test.ts src/sim/navy.test.ts src/ui/ArmyPanel.test.tsx src/ui/FleetPanel.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement** as the Interfaces say. The AI's split calls stay as they are; they send no list.

- [ ] **Step 4: Run them, then `pnpm test`**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat: pick the regiments or ships to split off"
```

---

### Task 4: Choosing the leader from the army and fleet panels

**Files:**
- Modify: `src/ui/military-view.ts` (`ArmyView.leaders`), `src/ui/fleet-view.ts` (`FleetView.admirals`), `src/ui/ArmyPanel.tsx`, `src/ui/FleetPanel.tsx`, `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`, `content/base/localization/en/navy.yaml`
- Test: `src/ui/military-view.test.ts`, `src/ui/fleet-view.test.ts`, `src/ui/ArmyPanel.test.tsx`, `src/ui/FleetPanel.test.tsx`

**Interfaces:**
- Produces:
  - `LeaderChoice = { id: string | null; text: string; where: string; current: boolean; command: Command | null; refusal: string | null }`. `text` is `commanderText` (name, age, offense, defense). `where` is the army (fleet) they lead, by its name, or "Idle" (new key `ui.military.panel.leaderIdle`). `command` is `assignCommander { commander: id, army }`, or for the `id: null` row `unassignCommander { commander: <current> }`. Both are null for the current row and for "No commander" when there is none. `refusal` is the command's refusal text.
  - `ArmyView.leaders: LeaderChoice[] | null` (hired commanders in hiring order, then the "No commander" row; null when it isn't the player's). `FleetView.admirals: LeaderChoice[] | null`, the same with admirals, `assignAdmiral`/`unassignAdmiral`, and "No admiral".
  - ArmyPanel: the leader line is a `GameButton` `army-leader` that opens or closes the list `army-leaders`. Rows are `army-leader-<id>` and `army-leader-none`, each sending its `command`, greyed with its refusal, and pressed when `current`. FleetPanel: `fleet-admiral`, `fleet-admirals`, `fleet-admiral-<id>`, `fleet-admiral-none`. A foreign army or fleet keeps the plain text line.

- [ ] **Step 1: Write the failing tests**
  - `military-view.test.ts`, `test('the leader list: every commander with where they are, then No commander')`: two commanders, one leading army 2 and one idle. The rows for army 1 are the idle one (command `assignCommander`) and the army-2 one (`where` its name, the command swapping), then "No commander" with no command (army 1 has none).
  - `military-view.test.ts`, `test('a commander whose army is in battle is greyed with the reason')`.
  - `fleet-view.test.ts`: the same for admirals.
  - `ArmyPanel.test.tsx` and `FleetPanel.test.tsx`: `test('the leader line opens the list and a row sends its command')`.

- [ ] **Step 2: Run them**

Run: `pnpm exec vitest run src/ui/military-view.test.ts src/ui/fleet-view.test.ts src/ui/ArmyPanel.test.tsx src/ui/FleetPanel.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement** as the Interfaces say.

- [ ] **Step 4: Run them, then `pnpm test`**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(ui): pick an army's commander or a fleet's admiral from its panel"
```

---

### Task 5: Editing a trade route

**Files:**
- Modify: `content/base/common/trade.json` (`open.editPercent: 50`), `src/data/content/trade-content.ts`, `src/sim/trade-rules.ts` (`open.editShare`), `src/sim/trade.ts` (`editCost`), `src/sim/trade-commands.ts` (`editRoute`), `src/sim/test-rules.ts` and `src/data/content/test-pack.ts` (rules copies), `src/ui/ui-state.ts` (`routeEdit`), `src/ui/trade-view.ts`, `src/ui/TradePanel.tsx`, `src/ui/App.tsx`, `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/sim/trade.test.ts`, `src/data/content/base-pack.test.ts` (`trade.open`), `src/ui/trade-view.test.ts`, `src/ui/TradePanel.test.tsx`

**Interfaces:**
- Produces:
  - `editCost(state, rules, country): Fixed` = `mul(openingCost(state, rules, country, 'international'), rules.trade.open.editShare)`.
  - `{ type: 'editRoute'; route: string; good: TradeGood; direction: 'buy' | 'sell' }` in `TradeCommand` and `TRADE_COMMANDS`. Refusals, in order:
    - `ui.trade.noRoute` (not the country's route);
    - `ui.trade.editDomestic` "A domestic route trades no good";
    - `ui.trade.unknownGood`;
    - `ui.trade.unchanged` "No change";
    - `ui.trade.alreadyOpen` (another route has that partner, good and direction);
    - `ui.trade.needGold`.

    Apply as Decision 5.
  - `UiState.routeEdit: { route: string; good: TradeGood; direction: 'buy' | 'sell' } | null`. Event `{ type: 'routeEdit'; edit }` (null closes). `tradeView(game, rules, player, text, draft, edit)` gives the edited row `editor: { goods: { id: TradeGood; name: string }[]; good; direction; apply: TradeAction } | null`. The apply label is `ui.trade.editApply` "Change: {cost} gold"; its testId is `trade-edit-apply-<id>`.
  - TradePanel: an international row's `trade-edit-<id>` opens the editor with the route's good and direction. The editor has `<select data-testid="trade-edit-good-<id>">`, `trade-edit-buy-<id>` and `trade-edit-sell-<id>`, and the apply button. A domestic row has no Edit.

- [ ] **Step 1: Write the failing tests**
  - `trade.test.ts`, `test('editing a route changes its good and direction, keeps its relationship and merchants, and costs half an opening')`: a route at relationship 60 with 2 merchants, edited to another good and to sell. The id, relationship and merchants are kept, `limit` is null, and gold and `month.gold.routes` fall by `editCost`, which is half of `openingCost`.
  - `trade.test.ts`, `test('an edit is refused with its reason, and nothing is paid')` (Review Focus 5): a domestic route; an unchanged edit; a duplicate of another route; short gold; another country's route.
  - `base-pack.test.ts`: `trade.open` includes `editShare: percent(50)` (or the test's existing form).
  - `trade-view.test.ts`, `test("the route editor names the edit's cost and greys with the reason")`.
  - `TradePanel.test.tsx`, `test('Edit opens the editor; changing the good and direction sends routeEdit, and Change sends editRoute')` and `test('a domestic route has no Edit')`.

- [ ] **Step 2: Run them**

Run: `pnpm exec vitest run src/sim/trade.test.ts src/data/content/base-pack.test.ts src/ui/trade-view.test.ts src/ui/TradePanel.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement** as the Interfaces say.

- [ ] **Step 4: Run them, then `pnpm test`**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat: change a trade route's good or direction for half an opening's price"
```

---

### Task 6: Province tabs

**Files:**
- Modify: `src/ui/ui-state.ts` (`ProvinceTab`, `provinceTab`), `src/ui/ProvincePanel.tsx`, `src/ui/military-view.ts` (`provinceArmies`), `src/ui/App.tsx`, `src/ui/global.css`, `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Test: `src/ui/ui-state.test.ts`, `src/ui/ProvincePanel.test.tsx`, `src/ui/military-view.test.ts`, `src/ui/App.test.tsx`

**Interfaces:**
- Produces:
  - `type ProvinceTab = 'overview' | 'buildings' | 'army' | 'navy'`. `UiState.provinceTab` defaults to `'overview'` and is not reset by `select`. Event `{ type: 'provinceTab'; tab: ProvinceTab }`.
  - `provinceArmies(game, rules, key, text, player): { id: string; title: string; soldiersText: string }[]`: every army in the province, the player's first, then by country and number.
  - `ProvincePanel` gains these props: `own: boolean` (the player's land province), `tab: ProvinceTab`, `onTab(tab)`, `armies: …[] | null`, and `onSelectArmy(id)`. Its tabs are overview, buildings and army when `own`, plus navy when `province.features.includes('shore')`. It shows `tab` when that is one of them, else overview, and never calls `onTab` for a fallback.
  - The tab row is `province-tabs`, with buttons `province-tab-<tab>` (pressed when shown). The row is absent unless `own`.
  - **Overview:** the header lines, the relation and Diplomacy, the Province section (population through infrastructure and Raise), Produces per month, and the colony section.
  - **Buildings:** the slots heading, the buildings list, construction, and Build.
  - **Army:** Recruit and "Armies here" (`province-army-<id>` buttons, or "No armies here").
  - **Navy:** Shipyard, or `shipyard-needed` "Needs a shipyard: build one on the Buildings tab"; Military port, or `port-needed` "Needs a military port: build one on the Buildings tab".
  - Without `own`, everything Overview shows and nothing else.
  - Keys:
    - `ui.province.tab.overview` Overview, `ui.province.tab.buildings` Buildings, `ui.province.tab.army` Army, `ui.province.tab.navy` Navy;
    - `ui.province.armiesHere` Armies here, `ui.province.noArmies` No armies here;
    - `ui.province.needsShipyard`, `ui.province.needsMilitaryPort`.

- [ ] **Step 1: Write the failing tests**
  - `ui-state.test.ts`, `test('the province tab is kept when another province is selected')`.
  - `ProvincePanel.test.tsx`: tests that look at buildings, Build, Recruit, the shipyard or the port pass `own` and the tab they need. Add these tests:
    - `test('an own coastal province has four tabs, each showing its sections')`;
    - `test('a foreign province shows Overview with no tab row')`;
    - `test('a kept tab the province lacks shows Overview without changing the choice')` (Review Focus 4);
    - `test('the Navy tab says what to build when a building is missing')`;
    - `test('the Army tab lists the armies standing there and selects one')`.
  - `military-view.test.ts`, `test('provinceArmies lists the armies there, the player's first')`.
  - `App.test.tsx`, `test('the chosen province tab survives selecting another province')`.

- [ ] **Step 2: Run them**

Run: `pnpm exec vitest run src/ui/ui-state.test.ts src/ui/ProvincePanel.test.tsx src/ui/military-view.test.ts src/ui/App.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement** as the Interfaces say. App passes `own={selectedOwner === player && selected.kind === 'land'}` and `armies` for land provinces. `onSelectArmy` dispatches `selectArmy`.

- [ ] **Step 4: Run them, `pnpm test`, then `pnpm build:e2e && pnpm test:e2e`** (e2e specs that click build, recruit, shipyard or port buttons click their tab first)

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(ui): the province panel in tabs: Overview, Buildings, Army and Navy"
```

---

### Task 7: News cards

**Files:**
- Modify: `src/sim/world-log.ts` (`entryCountries`, `withNews`), `src/sim/kush-coalition.ts`, `src/ui/world-log-view.ts` (use `entryCountries`), `src/ui/App.tsx`, `src/ui/global.css`, `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Create: `src/ui/news-cards.ts`, `src/ui/news-cards.test.ts`, `src/ui/NewsCards.tsx`, `src/ui/NewsCards.test.tsx`, `tests/e2e/news.spec.ts`
- Test: `src/sim/world-log.test.ts` (or the file testing `withNews`), `src/ui/App.test.tsx`

**Interfaces:**
- Consumes: Task 1's `useDrag` (the stack is one draggable element).
- Produces:
  - Sim: `entryCountries(entry: LogEntry): readonly string[]` (moved from world-log-view's `countriesOf`). `withNews` notifies `world` only when `touchesPlayer` and `countries.includes(player)`. The Kush coalition's `world` branch does the same; its `coalition` notice is unchanged.
  - UI model (`news-cards.ts`):
    - `CARD_SECONDS = 10`, `MAX_CARDS = 4`;
    - `interface NewsCard { id: number; entry: LogEntry; left: number }`;
    - `newsEntries(game, rules, before: readonly LogEntry[]): LogEntry[]`: the entries of `game.log` not in `before` (by identity), that touch the player and don't name them;
    - `withNewCards(cards, entries, nextId): NewsCard[]`: newest first, at most 4;
    - `tickCards(cards, seconds): NewsCard[]`: subtracts and drops those at 0 or below.
  - `NewsCards({ cards, game, text, paused, onOpen(id), onClose(id), onHover(over: boolean) })`:
    - the stack is `news-cards`, at the lower right, draggable;
    - each card is `news-card`, showing the date and `logLine`, with a button `news-card-close` (key `ui.news.close` "Close");
    - clicking the card calls `onOpen`.
  - App:
    - keeps `cards` in `useState` and the last log seen in a ref, starting at the start game's log;
    - on each `game.log` change, adds cards;
    - subscribes to `frames` and ticks the cards unless one is hovered, `state.paused` or `state.menuOpen`;
    - `onOpen` removes the card and opens the World log when it isn't open (Decision 8).

- [ ] **Step 1: Write the failing tests**
  - Sim: `test('news that touches but does not name the player is logged, not a notice')`. Aidmir (a neighbour) declares on a third country: the log grows and `pending` doesn't. `test('news naming the player is still a world notice')`: a raid on the player.
  - `news-cards.test.ts`:
    - `test('new entries that touch but do not name the player become cards, newest first, at most four')`;
    - `test('cards tick down and close after 10 seconds')`;
    - `test('entries already logged never become cards')` (Review Focus 2).
  - `NewsCards.test.tsx`: `test('a card shows its news; clicking opens, × closes, hovering reports')`.
  - `App.test.tsx`:
    - `test('world news shows a card that closes by itself and never holds the clock')`, with manual frames: start the clock; transform the game through a news entry; a card shows; the date advances; after 10 s of frames, no card;
    - `test('the card waits while the player has paused')`;
    - `test('a game loaded with news in its log shows no cards')` (Review Focus 2).
  - `tests/e2e/news.spec.ts`, `test('news from abroad is a card that closes by itself without stopping the clock')`:
    - start a game and set speed 5;
    - play, then `declare` a war between a neighbour of Seirone and a country Seirone has no treaty with (check the scenario's treaties; Aidmir on Dagoria is the first choice);
    - see `news-card`, with `event-popup` count 0;
    - the date changes while the card shows;
    - within 15 s the card is gone.

- [ ] **Step 2: Run them**

Run: `pnpm exec vitest run src/sim/world-log.test.ts src/ui/news-cards.test.ts src/ui/NewsCards.test.tsx src/ui/App.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement** as the Interfaces say. Existing tests that expect a `world` notice for news not naming the player change to expect a log entry and no notice.

- [ ] **Step 4: Run them, `pnpm test`, then `pnpm build:e2e && pnpm exec playwright test tests/e2e/news.spec.ts`**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat: news from abroad is a card at the lower right that doesn't stop the clock"
```

---

### Task 8: The Legitimacy map mode for Aidmir only

**Files:**
- Modify: `src/sim/faction-rules.ts` (`hasRegionalMeter`), `src/ui/BottomBar.tsx` (prop `regionalMeter: boolean`), `src/ui/App.tsx` (pass it; ignore `mapMode.legitimacy` without it)
- Test: `src/sim/faction-rules.test.ts`, `src/ui/BottomBar.test.tsx`, `src/ui/App.test.tsx`

**Interfaces:**
- Produces: `hasRegionalMeter(rules: GameRules, country: string): boolean` = `metersOf(rules, country).some((m) => m.regional !== undefined)`.

- [ ] **Step 1: Write the failing tests**
  - `faction-rules.test.ts`, `test('only a faction with a regional meter has one')`: the base content's aidmir is true; seirone and leon are false.
  - `BottomBar.test.tsx`, `test('the Legitimacy button shows only with a regional meter')`. Update "F7 switches to the legitimacy mode…" to pass `regionalMeter`.
  - `App.test.tsx`, `test('F7 does nothing for a country without a regional meter')` (the default player): `mapProps` mode unchanged. With Aidmir, the mode changes.

- [ ] **Step 2: Run them**

Run: `pnpm exec vitest run src/sim/faction-rules.test.ts src/ui/BottomBar.test.tsx src/ui/App.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement** as the Interfaces say.

- [ ] **Step 4: Run them, then `pnpm test`**

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(ui): the Legitimacy map mode shows only for a country with a regional meter"
```

---

### Task 9: Wiki, design docs and the full check

**Files:**
- Modify the wiki articles in `content/base/wiki/en/` that the changes touch:
  - `panels-and-menu.md` (the province panel's tabs, the cards);
  - `armies.md` and `fleets.md` (Split lists, the leader list);
  - `commanders.md` and `admirals.md`;
  - `trade-routes.md` (Edit);
  - `peace.md` (ticking on the map, dragging);
  - `events.md` (pop-ups drag; news cards);
  - `world-log.md` (cards open it);
  - `map-modes.md` (Legitimacy only with a regional meter).
- Modify the design docs:
  - `docs/design/17-ui-controls.md` ("As built in Phase 15c", amending "Notices pop up with one button and hold the clock like events" for news cards);
  - `docs/design/09-trade.md` ("As built in Phase 15c": `editRoute`);
  - `docs/design/20-update-1.md` (drop "(Proposed)" in the 15c sections);
  - `docs/design/roadmap.md` (Phase 15 row: "15c interface (built <date>)").
- Test: `src/data/content/base-pack.test.ts` (links and placeholders)

- [ ] **Step 1: Write the articles and docs.** The as-built sections record Decisions 1–12 and every ledger Ruling.

- [ ] **Step 2: Run the soak**

Run: `pnpm test:soak > <workspace>/soak.txt 2>&1; grep -E "^seed|Tests " <workspace>/soak.txt`
Expected: PASS (17/17). The world-news change touches only the player's pending, so the AI runs shouldn't move. A failure is a finding: rule on it in the ledger.

- [ ] **Step 3: Run the full ready check**

Run: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`
Expected: all PASS.

- [ ] **Step 4: Commit**

```bash
git add -A content docs
git commit -m "docs: Phase 15c's interface in the wiki and design docs"
```
