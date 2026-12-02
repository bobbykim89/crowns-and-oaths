# Game Design Docs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Write the 22 Markdown design docs in `docs/` from the Obsidian notes plus the decisions in the approved design.

**Architecture:** One Markdown file per subject, Mermaid diagrams inline, numbers in tables. Every rule tagged Decided (default, untagged) or `(Proposed)`. A small Python checker in the scratchpad acts as the "test suite" for structure, spelling, links, and source coverage.

**Tech Stack:** Markdown, Mermaid (flowchart / stateDiagram-v2 / graph only — the subset Obsidian and GitHub both render), Python 3.13 for checks.

**Spec:** `docs/superpowers/specs/2026-11-30-game-design-docs-design.md`

**Sources:** `/home/manguito-lovebird/Obsidian Vault/Unnamed Game Idea/*.md` (read-only — never modify)

## Global Constraints

- Spelling: **Seirone**, **Aidmir**, **Mercia** (Duchy; Duke/Duchess). Never "Sairone", "Aidmar", "Seiron", "Firest".
- War reparations = 10% of tax income for **4 years** everywhere.
- 12 leader traits; 12th = **Pious** (+stability, −research).
- Proposed content marked with `> **Proposed:** …` callout or `(Proposed)` suffix. Untagged = Decided.
- Tuning numbers say "tuning value" when they are placeholders.
- Cross-links between docs use relative links (`[Battle](11-battle-and-war.md)`).
- Original Obsidian notes stay untouched. Not a git repo: no commit steps.

## Review Focus

1. A source-note rule silently dropped during reorganization → checker greps a list of key phrases per source note (Task 1 `COVERAGE` table) and each doc task adds its phrases.
2. Same rule stated twice with different numbers (e.g., reparations 3 vs 4 years) → checker forbids "3 years" near "reparation"; each rule lives in one file, other files link to it.
3. A Proposed item presented as decided → reviewer reads every new number not in the notes or the spec's decision list and confirms it is tagged.
4. Mermaid syntax that renders in one viewer but not another → diagrams limited to `flowchart`, `graph`, `stateDiagram-v2`; no HTML labels, quote labels containing parentheses.
5. Broken cross-links after a file rename → checker resolves every relative link.

---

### Task 1: Checker + index files (README, glossary, open-questions, 00-overview, 18-tech-workflow)

**Files:**
- Create: `<scratchpad>/check_docs.py`
- Create: `docs/design/README.md`, `docs/design/glossary.md`, `docs/design/open-questions.md`, `docs/design/00-overview.md`, `docs/design/18-tech-workflow.md`

**Interfaces:**
- Produces: `python3 <scratchpad>/check_docs.py docs` exits 0 when all checks pass, prints one line per failure. Checks: (a) all 22 files in the spec layout exist and start with `# `; (b) forbidden spellings absent; (c) every relative `.md` link resolves; (d) `COVERAGE` dict `{doc_filename: [phrases]}` — each phrase found case-insensitively in that doc; (e) every ```` ```mermaid ```` block's first line starts with `flowchart`, `graph`, or `stateDiagram-v2`.

- [ ] **Step 1:** Write `check_docs.py` with checks (a)–(e); `COVERAGE` seeded for Task 1 files: overview → `year 149`, `year 500`, `Journeyman`, `x5`, `eliminated`; tech-workflow → `TDD`, `branch protection`, `asset generator`, `single player`.
- [ ] **Step 2:** Run it on empty `docs/`. Expected: FAIL listing missing files.
- [ ] **Step 3:** Write the five files. README: index table linking all docs, reading order, legend. Glossary: core, region, decision, war score, morale, headcount, dominance, bond, legitimacy, balance of power, merchant council power, caste rigidity, stability, corruption, diplomatic power, trade relationship, naval dominance. Open-questions: name, engine (list candidates without choosing), map (what the sketch must show: provinces, regions, terrain, coasts/sea zones, capitals, Kush regions, New World zones, old Northern Kingdom region), music, random events to expand, tuning. Overview: vision, pillars, campaign timeline diagram, difficulty table (Proposed values), scope/modularity. Tech-workflow: System.md "Agentic workflow" + engine open.
- [ ] **Step 4:** Run checker. Expected: only "missing file" failures for Tasks 2–7 files.

### Task 2: World — 01-world-and-lore, 02-factions, 03-map-and-provinces

- [ ] **Step 1:** Add COVERAGE: lore → `Karic Priar`, `Aeslan`, `Aelexanza`, `Setrius`, `Marteu`, `golden fleet`; factions → `Ipiron`, `Sarga`, `Dagorian`, `White Mountain`, `Black Forest`, `Eccitia`, `Kush`, `playable`; map → `river`, `+50%`, `desert`, `-100%`, `core`, `frozen`, `native`.
- [ ] **Step 2:** Run checker. Expected: FAIL on these files.
- [ ] **Step 3:** Write files. Factions: table of playable/non-playable, starting relations `graph` (friendly/hostile edges), goals per faction, Kush kingdoms section (12, shared identity — Proposed details). Map: terrain farming table, regions, cores (Proposed penalties), New World land types, Mermaid region sketch placeholder + "awaiting user's sketch".
- [ ] **Step 4:** Run checker. Expected: no failures for these files.

### Task 3: Economy — 04-resources-economy, 05-buildings, 06-government, 09-trade

- [ ] **Step 1:** COVERAGE: resources → `1.5x`, `Clockworks`, `Coffee`, `Spices`, `Glassware`, `Silk`, `Whale`, `Manpower`; buildings → `Royal palace`, `Irrigation`, `Artisan Guild`, `Military port`, `25`, `50`; government → `Very high tax`, `corruption`, `Chief of justice`, `base at 50`, `population`, `rebel`; trade → `20`, `tariff`, `Domestic`, `Naval trading`.
- [ ] **Step 2:** Run checker → FAIL.
- [ ] **Step 3:** Write files. Resources doc gets resource-flow `flowchart` (provinces → minerals → workshop → equipment/consumer goods → units/construction; food → population/military; gold flows). Government gets Proposed population and rebel sections. Trade gets trade-relationship `stateDiagram-v2` (none → 20 → growing → 100; war → 0).
- [ ] **Step 4:** Run checker → pass for these files.

### Task 4: Military — 10-units, 11-battle-and-war, 12-navy

- [ ] **Step 1:** COVERAGE: units → every unit name in Units.md (Slave Infantry … Siege Artillery), `Muddy`, `mercenary`, `6mo`, `Commander`; battle → `×0.75`, `×1.25`, `morale bar`, `annihilat`, `war point`, `-100`, `humiliation`, `4 years`, `siege`, `attrition`, `claim`; navy → `Caravel`, `Carrack`, `Galley`, `Convoy`, `Patrol`, `Maritime raid`, `Landing support`, `75%`, `-50%`, `-20%`, `Admiral`.
- [ ] **Step 2:** Run checker → FAIL.
- [ ] **Step 3:** Write files. Units: roster table (tier, unit, factions, strengths, weaknesses), terrain modifier table, morale tiers (Proposed). Battle: daily loop `flowchart`, formula block with squeezed dice table, casualties/annihilation (Proposed), sieges + attrition (Proposed), war flow `stateDiagram-v2` (claim → war → peace/capitulation), peace terms table. Navy: missions, dominance formula, landing flow.
- [ ] **Step 4:** Run checker → pass.

### Task 5: Leaders, diplomacy, research — 07, 08, 13

- [ ] **Step 1:** COVERAGE: leaders → all 12 trait names incl. `Pious`, `1/22`, `1/11`, `Primogeniture`, `Revision of succession law`, `cannot`; diplomacy → `embassy`, `Non aggression`, `Defensive Pact`, `Customs Union`, `Alliance`, `Embargo`, `80`, `diplomatic power`; research → `Production`, `Military`, `Government`, `Commerce`, `gunpowder`, `Revision of succession law`.
- [ ] **Step 2:** Run checker → FAIL.
- [ ] **Step 3:** Write files. Diplomacy: relationship-threshold diagram (0–30 hostile actions, 50 embassy/NAP, 60 defensive/customs, 80 alliance) + Proposed DP numbers. Research: Proposed starter tree per category as `flowchart` with ~5–8 nodes each, including notes' named research.
- [ ] **Step 4:** Run checker → pass.

### Task 6: Events & faction mechanics — 14-events-decisions, 15-faction-mechanics

- [ ] **Step 1:** COVERAGE: events → `Pardon slaves`, `Slave traders`, `Runaway slaves`, `Financial problem`, `Harsh winter`, `Council meeting`, `Expedition`, `Raiders`, `Estrangement`, `Merchant Council`, `famine`, `harvest festival`, `Pirate invasion`, `Manguito`, `Decision`; faction mechanics → `Coal`, `Dominance`, `Legitimacy`, `Bond with Colonies`, `Balance of power`, `Merchant Council`, `Caste rigidity`, `Kush Empire`, `Emperor of the Kush Lands`, `Reclaim`, `colonization`.
- [ ] **Step 2:** Run checker → FAIL.
- [ ] **Step 3:** Write files. Events: taxonomy `graph`, all events in tables (trigger / options / effects). Decisions section listing Kush Empire, Reclaim Northern Kingdom, Leave/Stay federation. Faction mechanics: one section per faction with meter range, effects, a small diagram where it helps (Muberk balance spectrum, Kush unification `flowchart`, Leon explore → settle `flowchart`).
- [ ] **Step 4:** Run checker → pass.

### Task 7: AI & UI — 16-ai, 17-ui-controls

- [ ] **Step 1:** COVERAGE: ai → `goal`, `Manguito`, `difficulty`; ui → `space`, `pause`, `hotkey`, `faction select`, `map`.
- [ ] **Step 2:** Run checker → FAIL.
- [ ] **Step 3:** Write files (both mostly Proposed). AI: goal → priorities table per faction, decision loop `flowchart`. UI: screen list, map-based faction select text sketch, hotkey table.
- [ ] **Step 4:** Run checker → all checks pass, exit 0.

### Task 8: Final consistency pass

- [ ] **Step 1:** Re-read each source note against the docs; add any missed rule to its doc + COVERAGE.
- [ ] **Step 2:** Confirm every item in the spec's "Decisions made in conversation" and "Proposals" lists appears in a doc; fix gaps.
- [ ] **Step 3:** Run checker → exit 0. Report result and list of Proposed items to user.
