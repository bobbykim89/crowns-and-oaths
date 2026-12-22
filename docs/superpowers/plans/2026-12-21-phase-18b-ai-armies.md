# Phase 18b: AI Armies Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The AI stops scattering 1-2 regiment armies. Small armies merge even when an enemy is near, gather to a nearby bigger army of their own, and new regiments are raised beside the country's main army.

**Architecture:** All rule changes live in `src/sim/ai-armies.ts` (`armyOrder` and `recruitProvince`), with two new tuning values in `content/base/common/ai.json`. The soak gains a small-army count, recorded on today's code first so the change can be measured against it.

**Tech Stack:** TypeScript, Vitest, Zod (content schemas).

**Spec:** `docs/superpowers/specs/2026-12-21-phase-18-playtest-revisions-design.md` (section "18b: AI armies"; also Anti-goals and Completion criteria)

## Why the AI keeps small armies (found before planning, as the spec asks)

A throwaway run of 20 all-AI years (seed 1) sampled the great factions' armies every 30 days:

- **1-2 regiment armies are about a fifth of all armies:** 5.5 of 28.6 on average.
- **Most new armies are recruits standing apart:** of 297 new armies, **224** were a newly trained regiment with no idle army in its province, and **73** were splits. The AI recruits at its capital, and at war its armies are away, so each recruit forms its own army and is then ordered off alone.
- **Small armies beside their own don't merge when an enemy is near:** of 216 samples of an idle small army sharing a province with idle armies of its own country:
  - in **181**, the merged army would have fitted the supply limit, yet the army's order was "stay put";
  - in **179**, a stronger hostile army was within `retreatWithin` steps.

  `armyOrder` asks the retreat rule first. A 1-2 regiment army is weaker than nearly any enemy, so it counts as threatened. If it already stands somewhere safe, the retreat rule says "hold", and the merge rule after it never runs. Small armies retreat to the same safe province and pile up there unmerged. This is the play-tester's "many small armies in one province".
- **A merge is all or nothing:** idle armies sharing a province merge only if all of them fit the limit together; 35 samples had too many to merge. This plan leaves that rule as it is. Gathering never sends an army where it would not fit, so the problem doesn't grow.

## Decisions this plan makes (for the developer to check)

1. **Merging comes before the retreat rule.** An idle army with idle armies of its own beside it merges with them, when the merged army fits the supply, even with a stronger enemy near. The merged army decides whether to flee at its next order, a few days later.
2. **Gathering.** It applies to an AI army that:
   - has regiments ≤ `gather.percent` (25%) of the supply limit where it stands (3 or fewer at a typical limit of 12);
   - is not running a siege where it stands, not fighting, not retreating and not bound for a landing.

   Such an army marches to the nearest army of its own country within `gather.within` (3) steps it can march, when that army:
   - is idle;
   - isn't retreating, fighting or bound for a landing;
   - has more regiments (ties: the lower number);
   - would still fit its province's supply with every regiment of the country there plus this army's.

   On arrival, the merge rule joins them. Gathering comes after the rules to fight in its own land and to retake it, and before besieging, landing, holding a region down and standing on the border.

   So a small army still defends its own land and finishes a siege it has begun, but no longer sets out alone for a new siege or post while a bigger army of its own is close. An army with no such army near (a small country's only army, say) acts as it does today.
3. **Where recruits are raised.** The AI recruits in its own province nearest its largest army (most regiments; ties to the lower number; the army may stand anywhere, even in enemy land) that accepts the unit, with ties going to map order. With no army, it recruits at the capital, as today. A recruit that finishes training beside an idle army joins it, as it already does. One that finishes after the army has moved stands within a few steps of it, so the gathering rule brings it in.
4. **Splitting is unchanged.**
5. **The soak's small-army figure.** For each great faction, the figure covers every country of that faction. It is the average over samples taken every 30 days, from the start to years 10, 20 and 50, of:
   - its armies of 1-2 regiments;
   - all its armies;
   - the first as a share of the second.

   The great factions are `factionOf` the soak's five `MAJORS`. An average is used because a single year-end snapshot misses wartime, when most small armies exist. The figure is printed only; nothing is asserted against it. The plan records today's figures in Task 1, and Task 5 compares against them.

## Global Constraints

- `src/sim` imports nothing from `src/render`, `src/ui`, `src/input` or `src/app`; no `Math.random`.
- Data is JSON checked by Zod schemas in `src/data/content/`; import `z` from `src/data/zod.ts`.
- TDD: each test is watched failing before the code that passes it.
- Spec anti-goal: gathering never pulls an army off a siege, out of a battle, or away from defending its own land under attack.
- Spec anti-goal: a year of all-AI play stays within the existing timing tests (`src/data/content/base-pack.test.ts`).
- Spec non-goal: no change to battle, supply or siege rules; 18b only moves the AI's armies.
- Before any push: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm build:e2e && pnpm test:e2e`, then `pnpm test:soak`.

## Review Focus

- **A country whose only army is small** (Sarga with a single 2-regiment army): it has nothing to gather to, so it besieges, stands and defends as today and never freezes. *(Task 3 test)*
- **A small army in its own land beside beatable rebels while a bigger army of its own is near:** it goes to fight the rebels first. *(Task 3 test)*
- **Two small armies of one country a few steps apart:** only one moves, so they never pass each other on the road. *(Task 3 test)*
- **A bigger army whose province is nearly full:** the small army doesn't go there to starve. *(Task 3 test)*
- **A lone army under threat with no army beside it:** it still retreats as before; merging first changes nothing for it. *(Task 2: the existing retreat test, kept as it is)*

---

### Task 1: The soak counts small armies (today's figures first)

**Files:**
- Modify: `src/data/content/ai-soak.test.ts` (`Run`, `run`, the printing test near line 441)

**Interfaces:**
- Produces: `Run.smallArmies: Map<string, { years: number; small: number; all: number }[]>`, keyed by great faction id. Each entry is the average per sample from the start to that year (10, 20, 50; only the years within the run).

- [ ] **Step 1: Add the count.**
  - In `run`, every 30th day, for each great faction (the `factionOf` of each of `MAJORS`; countries grouped by `factionOf`), add up its countries' armies (rebels are no one's) and those with 1-2 regiments.
  - At years 10, 20 and 50 (each within `years`), store the average small and all per sample.
  - In the existing test that prints the armies' figures (`seed ${seed}: … year 20 …`), also print one line per year, for example:

    `seed 1: small armies to year 10: seirone 0.4/6.1 (7%), aidmir 2.9/14.0 (21%), …`
- [ ] **Step 2: Run** `pnpm vitest run src/data/content/ai-soak.test.ts`. Expected: PASS, and it prints the year-10 line.
- [ ] **Step 3: Record today's figures.**
  - Run `pnpm test:soak`. Copy the three seeds' small-army lines for years 10, 20 and 50 into the ledger as `Baseline: …`, and into this plan's Task 5 Step 3, replacing the placeholder there.
  - These are master's figures: no rule has changed yet.
- [ ] **Step 4: Commit.** `git commit -m "test: the soak counts each great faction's armies of 1-2 regiments"`

### Task 2: Idle armies merge before a threat holds them

**Files:**
- Modify: `src/sim/ai-armies.ts` (`armyOrder`: the merge block moves above `retreat`; the doc comment's rule order)
- Test: `src/sim/ai-armies.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces: `armyOrder`'s rule order: early returns, then merge, then retreat, then fight, retake, gather (Task 3), and the rest as today.

- [ ] **Step 1: Write the failing test** `"idle armies beside each other merge even with a stronger enemy near"`:
  - **Setup:** north at war with south. North's levies `army-1` and `army-2` stand idle in `a`; south's `army-3` of five knights stands in `d`, one step away.
  - **Expect:** `armyOrder(s, rules, army(s, 'army-1'))` equals `{ type: 'mergeArmies', army: 'army-1' }`. Today it is `null`: north's levy already stands in its own province, and the retreat rule holds it.
  - The existing retreat test (`'an army retreats from a stronger enemy two provinces away…'`) stays as it is. It pins that a lone levy, with no army beside it, still retreats to `c`.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/ai-armies.test.ts`. Expected: the new test FAILS (`null`).
- [ ] **Step 3: Implement.** Move the `if (idle && companions.length > 0 && merged <= limit) {…}` block, with what it needs (`idle`, `limit`, `companions`, `merged`, `target`'s lazy helpers), above `const fled = retreat(…)`. Rewrite the doc comment so its list of rules starts with merging.
- [ ] **Step 4: Run** `pnpm vitest run src/sim/ai-armies.test.ts src/sim/ai-landings.test.ts src/sim/ai.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: AI armies beside each other merge before a nearby enemy holds them"`

### Task 3: Small armies gather to a bigger army nearby

**Files:**
- Modify:
  - `src/sim/ai-armies.ts` (`armyOrder`; a new `gatherTarget`);
  - `src/sim/ai-rules.ts` (`AiRules.gather`);
  - `src/data/content/ai-schemas.ts`, `src/data/content/ai-content.ts`, `content/base/common/ai.json`, `src/data/content/test-pack.ts`, `src/data/content/ai-content.test.ts`.
- Test: `src/sim/ai-armies.test.ts`, `src/data/content/ai-content.test.ts`

**Interfaces:**
- Produces:
  - `AiRules.gather: { percent: number; within: number }`: whole numbers. The JSON `"gather": { "percent": 25, "within": 3 }` uses the same in both the base pack and the test pack.
  - `function gatherTarget(state: GameState, rules: GameRules, army: Army, steps: Map<string, number>): string | null` (module-private): the province to gather to, or null.

- [ ] **Step 1: Write the failing tests** in `ai-armies.test.ts`. These use the test map, where `a`–`b`–`e` is a line and `a` and `b` each feed 20 of north's regiments.
  - `"a small army marches to a bigger army of its own nearby, and merges on arriving"`:
    - North's `army-1` (1 levy) stands in `e`, and `army-2` (5 levies) in `a`, two steps away. Expect `armyOrder` for `army-1` to give `{ type: 'moveArmy', army: 'army-1', to: 'a' }`.
    - With `army-1` placed idle in `a`, expect `mergeArmies`.
  - `"it gathers only within a few steps"`: the same, with `withRules((r) => { r.ai.gather.within = 1 })`. Expect `armyOrder` for `army-1` not to be a `moveArmy` to `a`.
  - `"only the smaller (on a tie, the later) army moves: two small armies never cross"`:
    - North levies `army-1` in `a` and `army-2` in `b`. Expect `army-2` → `moveArmy` to `a`, and `army-1`'s order not to be a `moveArmy` to `b`.
  - `"an army that isn't much smaller than its supply limit doesn't gather"`:
    - `army-1` (6 levies, 30% of 20) in `e` and `army-2` (10 levies) in `a`. Expect `army-1`'s order not to be a `moveArmy` to `a`.
  - `"it doesn't gather where the merged army would pass the supply limit"`:
    - `army-2` (20 levies) in `a` and `army-1` (1 levy) in `b`. Expect no `moveArmy` to `a`.
  - `"it never leaves a siege it runs, a battle, a retreat or a landing"`:
    - **Siege:** north at war with south. North's `army-1` (1 levy) stands in `d`, with `provinces.d` holding `siege: { country: 'north', days: 3 }` (use `withProvince`), and `army-2` (5 levies) in `a`. Expect `army-1`'s order not to be a `moveArmy` to `a`.
    - **Retreat, battle, landing:** `army-1` with `retreating: true`, in a battle (`addBattle`), or on a landing (the helper used in `ai-landings.test.ts`). Each gives `null`.
  - `"a small army fights rebels in its own land before gathering"`:
    - North's `army-1` (1 knight) in `b`, rebels (1 levy) in `e`, and `army-2` (5 levies) in `a`. Expect `army-1` → `moveArmy` to `e`.
  - `"a country's only army, small, acts as before"`:
    - South's lone levy at peace. Expect the same order as with `gather.within = 0`, computed in the test by both calls.
- [ ] **Step 2: Write the failing content test** in `ai-content.test.ts`: the base pack's `ai.gather` equals `{ percent: 25, within: 3 }`, and a file with `"within": -1` is refused.
- [ ] **Step 3: Run** `pnpm vitest run src/sim/ai-armies.test.ts src/data/content/ai-content.test.ts`. Expected: FAIL (`gather` is undefined, and no `moveArmy`).
- [ ] **Step 4: Implement.**
  - **Schema:** `gather: z.object({ percent: z.number().int().min(0).max(100), within: z.number().int().min(0) })`. Carry it through `ai-content.ts` and the test pack.
  - **In `armyOrder`, after the retake rule:**
    - it doesn't gather while running a siege where it stands (`state.provinces[army.province]?.siege?.country === army.country`);
    - otherwise, when `army.regiments.length * 100 <= rules.ai.gather.percent * limit`, it takes `gatherTarget(state, rules, army, reached())`, and a target gives `goTo(army, target)`.
  - **`gatherTarget`:** picks the nearest (by `steps`, ties to map order via `nearest`) province within `gather.within` steps that holds an army meeting Decision 2. That province must have `supplyLimit` ≥ the country's regiments there + `army.regiments.length`.
- [ ] **Step 5: Run** `pnpm vitest run src/sim/ src/data/content/ai-content.test.ts`. Expected: PASS.
- [ ] **Step 6: Commit.** `git commit -m "feat: small AI armies gather to a bigger army of their own nearby"`

### Task 4: The AI raises recruits beside its main army

**Files:**
- Modify: `src/sim/ai-armies.ts` (`recruitProvince`)
- Test: `src/sim/ai-armies.test.ts`

**Interfaces:**
- Produces: `recruitProvince(state, rules, country, unit)`. It returns the own province nearest its largest army that accepts `unit`. With no army, it returns the capital if that accepts the unit, else the own province nearest the capital that does. It returns null when none accepts the unit.

- [ ] **Step 1: Write the failing test** `"the AI recruits in its own province nearest its largest army"`. North is threatened by south's ten knights in `c`, and is rich and manned (`setStock`, `earning`, `manned`).
  - With north's `army-1` (3 levies) in `e` and `army-2` (1 levy) in `a`: the first `recruit` move's province is `e`.
  - With `army-1` in `d` (unowned, a step from `a`): it is `a`.
  - With no north army: it is `a`, the capital.
  - The existing south test (`province: 'c'`) still passes.
- [ ] **Step 2: Run** `pnpm vitest run src/sim/ai-armies.test.ts`. Expected: the `e` case FAILS (it gets `a`).
- [ ] **Step 3: Implement** `recruitProvince` as above.
  - **Largest army:** the most regiments, ties to the lower number, among the country's armies.
  - **Distance:** `stepsFrom(rules, largest.province, () => true)`, then `nearest` over the own provinces whose `recruitProblem` is null.
- [ ] **Step 4: Run** `pnpm vitest run src/sim/`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: the AI raises its recruits beside its largest army"`

### Task 5: The soak's figures, timing, and docs

**Files:**
- Modify: `docs/design/16-ai.md` ("As built in Phase 18b"), `content/base/wiki/en/the-ai.md` (the Armies section), `content/base/common/ai.json` (only if Step 3 calls for tuning), `docs/design/roadmap.md` (18b built)

- [ ] **Step 1: Run** `pnpm vitest run src/data/content/base-pack.test.ts` alone. Expected: PASS, the timing tests included.
- [ ] **Step 2: Run** `pnpm test:soak`. Expected: PASS.
- [ ] **Step 3: Compare** each faction's small-army share at years 10, 20 and 50 against the baseline (master at 504ac3a, small/all armies averaged to each year):

  | Seed | Year | Seirone | Aidmir | Leon | Mercia | Muberk |
  | --- | --- | --- | --- | --- | --- | --- |
  | 1 | 10 | 0.1/1.1 (6%) | 1.0/10.0 (9%) | 1.6/5.9 (28%) | 0.0/1.0 (0%) | 3.2/8.9 (36%) |
  | 1 | 20 | 0.1/1.2 (6%) | 0.9/9.6 (9%) | 1.0/4.8 (20%) | 0.0/1.1 (2%) | 2.0/7.6 (26%) |
  | 1 | 50 | 0.2/1.4 (15%) | 1.7/14.7 (11%) | 0.6/3.6 (16%) | 0.5/1.6 (32%) | 1.7/9.0 (19%) |
  | 2 | 10 | 0.0/1.0 (5%) | 2.1/11.6 (18%) | 1.0/5.7 (18%) | 0.0/1.0 (0%) | 2.3/8.1 (28%) |
  | 2 | 20 | 0.2/1.0 (17%) | 1.3/12.8 (10%) | 0.6/4.0 (15%) | 0.5/1.5 (29%) | 1.8/9.1 (19%) |
  | 2 | 50 | 0.2/1.0 (20%) | 0.9/16.8 (5%) | 0.5/2.2 (25%) | 2.3/3.6 (63%) | 2.5/10.3 (24%) |
  | 3 | 10 | 0.2/1.3 (14%) | 2.2/14.4 (16%) | 0.8/5.4 (15%) | 0.1/0.8 (18%) | 3.9/9.7 (40%) |
  | 3 | 20 | 0.1/1.7 (6%) | 1.6/14.7 (11%) | 0.5/4.2 (13%) | 0.1/0.9 (8%) | 2.0/7.9 (25%) |
  | 3 | 50 | 0.1/1.4 (5%) | 0.9/17.5 (5%) | 0.4/2.9 (14%) | 0.0/1.0 (3%) | 1.0/7.2 (15%) |
  - **Expected:** the share falls for the factions that had small armies, and no faction rises by more than a few points.
  - **If a faction doesn't fall:** tune `gather.percent` (up to 35) or `gather.within` (up to 4) in `ai.json`, rerun, and ledger each value tried. Then update the content test's values to match.
- [ ] **Step 4: Update the docs:**
  - **The wiki's "Armies" paragraph:** armies beside each other merge even with an enemy near; a small army joins a bigger army of its own a few steps away; recruits are raised beside the main army.
  - **Doc 16, "As built in Phase 18b":** the cause found (with the figures above), Decisions 1-5, and the before and after figures.
  - **The roadmap's Phase 18 row:** "18b AI armies (built <date>)".
- [ ] **Step 5: Run** `pnpm test` and `pnpm format:check`. Expected: PASS.
- [ ] **Step 6: Commit.** `git commit -m "docs: Phase 18b's gathering armies in the AI wiki article and design doc"`

## After the last task

Run the final whole-branch review as the executing skill says. Before any push, run the ready check and the soak (Global Constraints).
