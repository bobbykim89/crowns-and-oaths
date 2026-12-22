# Phase 18c: Settling and the Federation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Any neighbour can settle unowned land that broke away (Leon's Settle order without exploring), and the Federation's events get their own roll, each help counting at once, so answering them holds Dominance.

**Architecture:** Settling extends `src/sim/colonization.ts`: land outside the colonization regions takes the existing `settle` command straight away from any country with land bordering it, and settles through `cedeProvince`, which already returns a province as a core to the country whose core it was. The AI gets a one-a-think `settleMove` beside `colonyMove`. The Federation's events move to a named roll (`rolls` in `events.json`, `roll` on each event) that `rollEvents` draws after the shared roll; the data gains the +5 helps, short cooldowns, and a content test plays Seirone by three answering policies to tune it.

**Tech Stack:** TypeScript, Vitest, Playwright, React, Zod (from `src/data/zod.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-21-phase-18-playtest-revisions-design.md` (section "18c: Settling and the Federation", plus "Wiki and docs", "Non-goals", "Anti-goals", "Completion criteria").

## Global Constraints

- Branch `phase-18/settling`; one PR against `master`.
- TDD: each test is written first and watched failing.
- `src/sim/` imports nothing from render, ui, input, app or data; no `Math.random` (dice from `src/sim/dice.ts`).
- Zod is imported from `src/data/zod.ts`.
- Every visible string is a localization key in `content/base/localization/en/`, named in `src/ui/text-keys.ts`.
- Settling: "any unowned land province outside the New World's native regions (`jungle` and `unknown_land`)"; "any country with a land province bordering it, the AI included"; "50 gold, 20 food and 1,000 manpower paid at the order, 12 months (jungle and mountains 50% more, rounded up)"; "One site per province".
- Settled: "the province becomes the settler's, its people joined by the 1,000 settlers, its buildings kept. It is a non-core, integrated like a conquered province, unless it was the settler's core: then it is a core at once."
- "Colonial or not follows the region, as today": settled by Leon, a province in its colonial regions is a colony and counts for the Bond; elsewhere settled land is not colonial.
- The Federation's six events (financial problem, pirate problems, stop the slave trade, harsh winter, serf rebellion, overseas slave trade) roll on their own "about one every 3-4 months", cooldowns "about 6 months"; the Council meeting stays yearly; the Aravell exiles event stays in the shared roll.
- "Every help gives +5 Dominance when chosen, including the three that start a task"; tasks' success and failure keep their effects; bribes unchanged.
- Non-goals: no taking unowned land by force, no settling native regions as anyone but Leon, no new Federation events, no AI pursuing tasks, no old-save loading.
- The soak passes and prints Seirone's danger months against 17c's 174, 452 and 175, without asserting them.
- Ready means `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e` and `pnpm test:soak` all pass.

## Review Focus

1. **E2e builds and the new roll:** `e2eRules` silences only the shared roll today; left alone, the Federation roll would pop events into every e2e test played as Seirone. Every named roll must be silenced too (Task 4 test).
2. **A broken-away site that loses its way:** when the settler no longer borders the land, or the land gains an owner, the site is lost the next day with no refund and the player told, as colonies' sites are (Task 1 test).
3. **Native land stays Leon's:** a non-Leon neighbour of jungle or unknown land is refused Settle, and Leon still has to explore native land first (Task 1 test).
4. **Leon's colonizing not slowed:** a broken-away site of Leon's must not count against its `colonizes.sites` limit for native land (Task 2 test).
5. **A second site:** the Settle button on land another country is settling is shown disabled with the reason; the command is refused, never paid (Task 3 test, and Task 1's refusal test).

---

### Task 1: Settling broken-away land (rules)

**Files:**
- Modify: `src/sim/colonization.ts` (new helpers; `colonizationDay` loss and settled branches)
- Modify: `src/sim/colony-commands.ts` (`colonyCommandRefusal` for `settle` off native land)
- Modify: `src/sim/succession.ts` (notice kinds `landSettled`, `landSiteLost`), `src/sim/world-log.ts` (log kind `landSettled`), `src/sim/index.ts` (exports)
- Modify: `content/base/localization/en/ui.yaml`, `src/ui/text-keys.ts` (refusals, notices, log line), plus the notice and log view code that maps kinds to keys (find it by `siteLost` / `colonySettled` in `src/ui/`)
- Test: `src/sim/settling.test.ts` (new)

**Interfaces:**
- Produces (in `colonization.ts`):
  - `nativeLand(rules: GameRules, province: string): boolean`: the province's region is one of `rules.factions.colonization.regions` (false with no colonization rules).
  - `bordersLand(state: GameState, rules: GameRules, country: string, province: string): boolean`: a neighbour of `province` is owned by `country`.
  - `settleProblem(state: GameState, rules: GameRules, country: string, province: string): string | null`: in order, `'ui.colony.notLeon'` with no colonization rules; `'ui.colony.native'` on native land; `'ui.colony.owned'` when owned; `'ui.colony.site'` when any site is there; `'ui.colony.notBorder'` when `!bordersLand`; else null.
- Produces (notices and log): notice `{ notice: 'landSettled'; country: string; province: string; core: boolean }`, notice `{ notice: 'landSiteLost'; country: string; province: string }`, log entry `{ day; kind: 'landSettled'; country: string; province: string }`.

- [ ] **Step 1: Write the failing tests** in `src/sim/settling.test.ts`. Fixture: `withRules` with `r.factions.colonization = COLONIZATION` (copy the constant from `colonization.test.ts`, regions `['wilds']`); on that map d is unowned (`east`), bordering north's a and south's c; north and south each get 500 gold, 500 food, 5,000 manpower. Tests:
  - `'a neighbour settles unowned land without exploring: 50 gold, 20 food, 1,000 manpower, 12 months'`: north's `{type:'settle', province:'d'}` succeeds; gold −50, food −20, manpower pool −1,000; the site is `{country:'north', stage:'settling', until: day + monthsToDays(12), response: null}`.
  - `'jungle or mountains cost and take half again'`: with d's terrain set to `'mountains'`: 75 gold, 30 food, 1,500 manpower, `monthsToDays(18)`.
  - `'only a country whose land borders it may settle'`: with b ceded to nobody, south's settle of b is refused `'ui.colony.notBorder'`; north's is allowed.
  - `'land someone owns is never settled'`: north's settle of c refused `'ui.colony.owned'`.
  - `'one site per province: a second country is refused and pays nothing'`: north settles d, then south's settle of d is refused `'ui.colony.site'` and south's stock is unchanged.
  - `'native land stays Leon's, explored first'`: with `withColonies` + COLONIZATION and south given land bordering g (push `'g'` into c's neighbours and `'c'` into g's), south's settle of g is refused `'ui.colony.native'`; north's (Leon's) settle of g, unexplored, is refused `'ui.colony.notExplored'` as today.
  - `'settled, land that was the settler's core comes back a core'`: b ceded to nobody (it remembers north), north settles b, advance past `until`: b's owner is north, `isCore` true, population = before + 1,000, its buildings kept (give b a building first), local stability recomputed (> 0), the log has `{kind:'landSettled', country:'north', province:'b'}`, and north (the player) has a `landSettled` notice with `core: true`.
  - `'settled, anyone else's land is a non-core to integrate'`: north settles d: owner north, `conquest` not null with an `integrateOn` in the future, `colony` absent, notice `core: false`.
  - `'settled by Leon in its colonial region, the land is a colony again'`: `withColonies` (d is north's colony in `east`, which the Bond covers); cede d to nobody; north settles it: `isColony` true and `isCore` true; south (bordering d by c) settling it instead gets it non-core and `isColony` false.
  - `'a site whose settler no longer borders it is lost, no refund, the player told'`: north settles d, then a is ceded to south: next day the site is gone, north's gold not refunded, and north has a `landSiteLost` notice.
  - `'a site whose land gains an owner is lost'`: north settles d, then d is ceded to south: next day the site is gone.

- [ ] **Step 2: Run them to watch them fail**

Run: `pnpm vitest run src/sim/settling.test.ts`
Expected: FAIL (settle of d refused `'ui.colony.notExplored'`; `nativeLand`/`settleProblem` not exported).

- [ ] **Step 3: Implement** the three helpers in `colonization.ts`, then:
  - `colonyCommandRefusal` (`settle`): with colonization rules and `!nativeLand`, refuse `settleProblem(...)` when non-null; native land keeps today's explored-site path. Costs are `siteCost(rules, province, 'settle', null)` (no response off native land), so `colonyCommandCost` needs no change.
  - `colonizationDay`: a site stays while its land is unowned and its country still reaches it: `bordersColony` on native land, `bordersLand` elsewhere. A lost site's notice is `siteLost` on native land, `landSiteLost` elsewhere.
  - Settling due off native land (a new `settledLand` beside `settled`): `cedeProvince(withoutSite(...), rules, province, country)` (it decides core or non-core; do not clear `conquest` or set `colony`), population + `siteCost(...).manpower`, local stability recomputed as `settled` does. When `isColony` holds for the settler afterwards, also `recordAdd(..., 'coloniesFounded')` and `countColonyWork(..., 'settled')`, as for a colony. Log `landSettled`; the player gets notice `landSettled` with `core: isCore(...)`; anyone else's is news (`withNews(..., [country])`).
  - Text (English is the builder's): refusals `ui.colony.native` ("Native land: only Leon settles it, after exploring"), `ui.colony.notBorder`; notices `landSettled` (title, text for core and for non-core) and `landSiteLost`; log line `landSettled` ("{country} settled {province}").

- [ ] **Step 4: Run the new tests and the colonization suites**

Run: `pnpm vitest run src/sim/settling.test.ts src/sim/colonization.test.ts src/sim/colonies.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit** — `git commit -m "feat: any neighbour settles unowned land that broke away"`

### Task 2: The AI settles

**Files:**
- Modify: `src/sim/ai-colonies.ts` (`settleMove`; `colonyMove` counts native sites only), `src/sim/ai.ts` (`ONE_EACH`)
- Test: `src/sim/ai-colonies.test.ts`

**Interfaces:**
- Consumes: `settleProblem`, `nativeLand` (Task 1); `colonyCommandRefusal`, `colonyCommandCost`.
- Produces: `settleMove(state: GameState, rules: GameRules, country: string): Command | null`: with colonization rules, and no site of its own off native land, the unowned non-native province it borders with `settleProblem` null whose settling costs least (ties to map order), as `{type:'settle', province}`, only when `colonyCommandRefusal` is null and its gold covers `rules.ai.reserveMonths × expensesOf(state, country)` + the cost. Placed in `ONE_EACH` right after `colonyMove`.

- [ ] **Step 1: Write the failing tests** (fixture as Task 1's, the AI on):
  - `'the AI settles land beside it that broke away'`: south with gold above reserve + 50 → `settleMove(s, rules, 'south')` is `{type:'settle', province:'d'}`.
  - `'it keeps its reserve'`: south's gold below reserve + 50 → null.
  - `'one at a time'`: north already settling d, and b ceded to nobody (it borders north's a and e) → `settleMove(s, rules, 'north')` is null.
  - `'never native land, unless it is Leon exploring'`: south bordering g (as Task 1) → null.
  - `'a broken-away site does not count against Leon's native sites'`: `withColonies` with Leon's `colonizes.sites` 1 and a broken-away site of north's on d: `colonyMove` still explores g.
  - `'a think issues the settle'`: `think(s, rules, 'south')` leaves a site of south's on d.

- [ ] **Step 2: Run them to watch them fail**

Run: `pnpm vitest run src/sim/ai-colonies.test.ts`
Expected: FAIL (`settleMove` not exported; `colonyMove` counts the broken-away site).

- [ ] **Step 3: Implement** `settleMove`, filtering to unowned non-native provinces before asking `settleProblem`, so a think stays cheap; in `colonyMove` count toward `sites` only sites on native land.

- [ ] **Step 4: Run the AI suites, including the timing tests**

Run: `pnpm vitest run src/sim/ai-colonies.test.ts src/sim/ai.test.ts src/sim/ai-armies.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit** — `git commit -m "feat: the AI settles land beside it that broke away, one at a time"`

### Task 3: Settle on the province panel, the e2e test and the wiki

**Files:**
- Modify: `src/ui/colony-view.ts` (`ColonyView.heading`), `src/ui/ProvincePanel.tsx` (heading and wiki link), `src/ui/text-keys.ts`, `content/base/localization/en/ui.yaml`
- Modify: `src/ui/e2e-hook.ts`, `src/ui/App.tsx` (hook `breakAway(province: string): void`, the province ceded to nobody)
- Create: `tests/e2e/settling.spec.ts`; `content/base/wiki/en/settling.md`
- Modify: `content/base/wiki/en/colonization.md`, `content/base/wiki/en/the-ai.md`, `content/base/wiki/en/revolts.md` (link to settling where land breaks away)
- Test: `src/ui/colony-view.test.ts`, `src/ui/ProvincePanel.test.tsx`, `src/ui/e2e-hook.test.ts`

**Interfaces:**
- Consumes: `nativeLand`, `bordersLand`, `settleProblem` (Task 1).
- Produces: `ColonyView` gains `heading: 'colony' | 'settle'`; for unowned non-native land, `colonyView` gives: the player's own site → the settling status (months left, as today); else, when the player borders it → `action` Settle with its cost and refusal (another's site shows `'ui.colony.site'`'s text, disabled); else null. Heading `'settle'` shows `UI_TEXT.settleHeading` ("Settling") with `<WikiLink article="settling" />`.

- [ ] **Step 1: Write the failing tests:**
  - `colony-view.test.ts`: `'a neighbouring player is offered Settle on land that broke away'` (non-Leon player, cost line "50 gold, 20 food, 1,000 manpower, 12 months" as the existing cost key renders it, `heading: 'settle'`); `'land another country is settling shows Settle refused'` (refusal text of `ui.colony.site`); `'a player whose land doesn't border it sees nothing'` (null); `'its own site shows the months left'`.
  - `ProvincePanel.test.tsx`: `'the settle heading names Settling and links the settling article'`.
  - `e2e-hook.test.ts`: `'breakAway leaves the province unowned, remembering its owner'`.
  - `tests/e2e/settling.spec.ts`: `'a province that broke away is settled back'`: new game (Seirone), `breakAway('torvik')`, select Torvik, the colony section shows "Settling" and the Settle button with its cost; click it; the section shows the months left; the Decisions panel's Ongoing lists Torvik's settling; `finishSite('torvik', null)`, next day: the "Torvik settled" notice, and the province panel names Seirone as owner with no integration line (a core).

- [ ] **Step 2: Run the unit tests to watch them fail**

Run: `pnpm vitest run src/ui/colony-view.test.ts src/ui/ProvincePanel.test.tsx src/ui/e2e-hook.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** the view, panel heading, hook and texts; write `settling.md` (topic `government`, after `colonization`): where (unowned land outside the Jungle and the Unknown Land, Leon's broken-away colonies included), who (any country bordering it, the AI too), cost and time, one site per province, what settling gives (core back for its old owner, else a non-core to integrate, see `wiki:cores`), colonial or not by region, and losing a site. Link it from `colonization.md`, `revolts.md` (land that breaks away) and `the-ai.md` (the AI settles).

- [ ] **Step 4: Run the unit tests, the base pack and the e2e test**

Run: `pnpm vitest run src/ui src/data/content/base-pack.test.ts && pnpm build:e2e && pnpm exec playwright test tests/e2e/settling.spec.ts tests/e2e/colonies.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit** — `git commit -m "feat: settle land that broke away from the province panel"`

### Task 4: The Federation's own roll

**Files:**
- Modify: `src/data/content/event-schemas.ts` (`rolls` in the config, `roll` on an event), `src/data/content/event-content.ts` (`toEvent`, `toEventRules`, `KnownIds.rolls`, `checkEvents`), `src/data/content/load-content.ts` (known rolls), `src/data/content/test-pack.ts`
- Modify: `src/sim/event-rules.ts` (`GameEvent.roll?: string`, `EventRules.rolls`), `src/sim/event-firing.ts` (`rollEvents`), `src/sim/test-rules.ts` (`rolls: {}`), `src/ui/e2e-hook.ts` (`e2eRules`)
- Test: `src/sim/event-firing.test.ts`, `src/data/content/load-content.test.ts`, `src/ui/e2e-hook.test.ts`

**Interfaces:**
- Produces: `EventRules.rolls: Readonly<Record<string, { oneInDays: number }>>` (empty when the file names none); `GameEvent.roll?: string`. Data: `events.json` gains optional `"rolls": { "<name>": { "oneInDays": n } }`; an event gains optional `"roll": "<name>"`.

- [ ] **Step 1: Write the failing tests:**
  - `event-firing.test.ts` (rules with a roll `club` of `oneInDays: 1` and an event `club_event` with `roll: 'club'`, `who: ['north']`, weight 4, cooldown 6):
    - `'a rolled event never comes from the shared roll'`: with the shared `oneInDays` 1 and the roll's 1e15, a year of `rollEvents` never fires `club_event`.
    - `'it comes from its own roll'`: with the shared roll silenced and its own at 1, it fires on the first day, then not again until its 6-month cooldown ends.
    - `'a roll draws only for a country its events name'`: south's dice are not drawn by it (compare south's events against the same rules without the roll).
    - `'its conditions still hold it'`: a condition unmet → never fires.
  - `load-content.test.ts`: `'an event naming an unknown roll is reported'` (`unknown roll "x"`); `'a rolled event can't be yearly or weight 0'` (schema issue).
  - `e2e-hook.test.ts`: `'e2e rules silence every named roll'`: each roll's `oneInDays` is 1e15.

- [ ] **Step 2: Run them to watch them fail**

Run: `pnpm vitest run src/sim/event-firing.test.ts src/data/content/load-content.test.ts src/ui/e2e-hook.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement.** In `rollEvents`, the shared draw leaves out events with a `roll`; then, per country, for each roll in `rules.events.rolls` (key order) with an event whose `who` matches the country, draw `nextFloat` and, under `1 / oneInDays`, pick by weight among that roll's events that can fire (the shared draw's code, moved into a helper both use) and `fireEvent` it. A roll with no event for the country draws no dice. The schema refuses a `roll` on a `yearly` event or one of weight 0.

- [ ] **Step 4: Run the event and content suites**

Run: `pnpm vitest run src/sim/event-firing.test.ts src/data/content src/ui/e2e-hook.test.ts`
Expected: PASS (the base pack names no roll yet).

- [ ] **Step 5: Commit** — `git commit -m "feat: events may roll on a named roll of their own"`

### Task 5: The Federation's events on their roll, tuned

**Files:**
- Modify: `content/base/common/events.json` (`"rolls": { "federation": { "oneInDays": 105 } }`), `content/base/common/events/federation.json` (six events: `"roll": "federation"`, `"cooldownMonths": 6`; `help` of pirate problems, serf rebellion and overseas slave trade gains `{ "kind": "meter", "meter": "federationDominance", "amount": 5 }`)
- Create: `src/data/content/federation-tuning.test.ts`
- Modify: `src/data/content/ai-soak.test.ts` (Seirone's line), `src/data/content/base-pack.test.ts` (pins), `content/base/wiki/en/federation.md`, `content/base/wiki/en/federation-dominance.md`
- Modify: `docs/design/06-government.md`, `docs/design/15-faction-mechanics.md`, `docs/design/16-ai.md` ("As built in Phase 18c"), `docs/design/roadmap.md` ("18c settling and the Federation (built on the day it is finished)")

**Interfaces:**
- Consumes: `rolls` and `roll` (Task 4).

- [ ] **Step 1: Write the failing tests:**
  - `base-pack.test.ts`: `'the Federation's six events roll on their own, every help counting at once'`: the six have `roll: 'federation'` and a cooldown of 3-9 months, the Council and `seirone_aravell_exiles` have none, `rules.events.rolls.federation.oneInDays` is between 90 and 120 (one every 3-4 months), and each of the six's help (`ban` for the slave trade) has a `federationDominance` +5 effect.
  - `federation-tuning.test.ts`: Seirone played headless with the AI off (`newGame(rules, seed, 'seirone')`), each day's pending events answered by a policy (Federation events: `help`/`ban`, or `refuse`; others: their default; an unaffordable choice falls back to `defaultChoice`), no bribes. Rules variants: members never leave (the `memberLeaves` trigger's chance 0: "all four members in"); "meets its tasks" sets the three Federation tasks' condition to `{ kind: 'wait' }`; "fails them" to a dominance touching Seirone at least 101 (never met). Seeds `SOAK ? [1, 2, 3] : [1]`, timeout 300 s, each value printed; the ignoring policy runs only its 2 years (ten years take about 10 s with the AI off, so `pnpm test` adds about 22 s). Tests per seed:
    - `'helping and meeting the tasks raises Dominance over 10 years'`: Dominance at year 10 > 50 (its start).
    - `'helping but failing the tasks roughly holds it'`: Dominance at year 10 between 35 and 65.
    - `'ignoring the members loses it within 2 years'`: Dominance below 30 on some day of the first 730.
  - `ai-soak.test.ts`: print `seed N: Seirone's Federation Dominance in danger M months (17c: 174, 452, 175)` from `r.meterDanger.get('seirone')`; no assertion.

- [ ] **Step 2: Run them to watch them fail**

Run: `pnpm vitest run src/data/content/base-pack.test.ts src/data/content/federation-tuning.test.ts`
Expected: FAIL (the pins; the help-and-fail and help-and-meet targets on today's data).

- [ ] **Step 3: Change the data** as listed above and add the `roll`'s config.

- [ ] **Step 4: Tune** with `SOAK=1 pnpm vitest run src/data/content/federation-tuning.test.ts --silent=false` until all three targets pass on seeds 1-3. Adjust `rolls.federation.oneInDays` (within 90-120) first, then single events' cooldowns (3-9 months). If no values in those bounds meet "roughly holds", ledger a ruling naming the closest values and their measured outcome, and keep the bounds. Record the chosen values and each seed's year-10 Dominance per policy in doc 15.

- [ ] **Step 5: Run the content suites and the soak**

Run: `pnpm vitest run src/data/content && pnpm test:soak --silent=false`
Expected: PASS; the soak prints Seirone's danger months for each seed.

- [ ] **Step 6: Docs and wiki.** `federation.md`'s events section: their own roll, about one every N months, each event at most once every M months, every help +5 at once (tasks still win or lose their own), the odds against ignoring them. `federation-dominance.md`: what holds it. Doc 06: land that breaks away can be settled. Doc 15: settling and the Federation's roll, with the tuning table. Doc 16: the AI settles, and Seirone's danger months before and after. Roadmap: 18c built.

- [ ] **Step 7: Commit** — `git commit -m "feat: the Federation's events roll on their own and every help counts at once"`, then the docs as `docs: Phase 18c in the wiki and design docs`.

### Task 6: Ready

- [ ] **Step 1:** Run the full ready check and the soak (Global Constraints). Expected: all pass.
- [ ] **Step 2:** Fix any failure test-first; commit.
