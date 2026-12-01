# Design: Organizing the Game Design Docs

Date: 2026-11-30
Status: awaiting approval

## Intent

Turn the Obsidian notes in `~/Obsidian Vault/Unnamed Game Idea/` (10 files, ~56 KB) into an organized
set of game design documents in `docs/`, one file per subject, with diagrams. These docs become the
source that development phases (specs + implementation plans) are written from.

## Goals / non-goals

- **Goal:** every rule in the notes lands in exactly one place; contradictions are resolved; gaps are
  filled with clearly marked proposals; open items are collected in one list.
- **Goal:** readable in Obsidian, VS Code, and GitHub.
- **Non-goal:** choosing the engine, writing code, or producing data files (YAML etc.). Those come later.
- **Non-goal:** modifying the original Obsidian notes. They stay untouched.
- **Anti-goal:** silently inventing rules. Anything not from the notes or this conversation is marked.

## Approaches considered

- **A. Markdown docs + Mermaid diagrams, numbers in tables inside the docs.** ← chosen. Renders natively
  in Obsidian, easy to edit, no premature data-format decision.
- **B. Same docs, but numeric content in YAML data files.** Rejected for now: engine undecided, harder to
  read/edit in Obsidian. Natural to do during development.
- Single large GDD file: rejected, user asked for one file per subject.

## Conventions

- Each rule is tagged **Decided** (from notes or conversation) or **(Proposed)** (filled in by Claude).
  Untagged prose = Decided. Proposed items use a `> **Proposed:**` callout or a `(Proposed)` suffix.
- Spelling: **Seirone**, **Aidmir**, **Mercia** (a Duchy ruled by a Duke/Duchess).
- Diagrams in Mermaid (flowcharts, state diagrams, relation graphs).
- Numbers that are tuning placeholders say so ("tuning value").

## File layout (`docs/`)

| File | Content | Main sources |
|---|---|---|
| README.md | index, reading order, Decided/Proposed legend | — |
| 00-overview.md | vision ("EU4-lite in a fantasy world"), campaign shape, difficulty, scope | System, conversation |
| 01-world-and-lore.md | history, each faction's lore | Lore |
| 02-factions.md | 5 majors, 12 Kush kingdoms, minors, starting relations diagram, goals | Lore, Game Logic |
| 03-map-and-provinces.md | terrain farming modifiers, regions, cores, New World, map placeholder | Interior, conversation |
| 04-resources-economy.md | all resources, luxury goods by faction, resource flow diagram | Game Logic |
| 05-buildings.md | infrastructure, building slots, building table | Interior |
| 06-government.md | tax, income/expenses, corruption, stability, advisors, population, rebels | Interior, proposals |
| 07-leaders-succession.md | 12 traits incl. Pious, heirs, succession | Leader |
| 08-diplomacy.md | diplomatic power and actions | Exterior |
| 09-trade.md | trade types, relationship, income | Trading |
| 10-units.md | unit roster, stats, morale, terrain modifiers, commanders, mercenaries | Units |
| 11-battle-and-war.md | daily battle loop, morale bar, casualties, sieges, attrition, war score, peace | Units, conversation |
| 12-navy.md | ships, missions, dominance, landing, admirals | Navy |
| 13-research.md | four categories and starter trees | Interior, proposals |
| 14-events-decisions.md | event types, all listed events, decisions system | Events, conversation |
| 15-faction-mechanics.md | each faction's unique meter, Leon colonization, Kush unification, Seirone reclaim | Game Logic, conversation |
| 16-ai.md | how faction goals drive AI behavior | Game Logic, proposals |
| 17-ui-controls.md | main screens, map-based faction select, hotkeys, speed/pause | System, proposals |
| 18-tech-workflow.md | engine (open), agentic workflow, CI, branch rules | System |
| glossary.md | terms (core, dominance, war score, etc.) | — |
| open-questions.md | everything still undecided | — |

## Decisions made in conversation

**Campaign**
- Sandbox. Starts 1 Jan 149, Second Age. At 1 Jan 500 the player chooses to stop or continue.
  Game ends early if the player is eliminated.
- Difficulty: Novice / Apprentice / Normal-tier / Expert / Master, giving resource production
  bonuses on easy and penalties on hard.

**Factions**
- Playable: Seirone, Aidmir, Leon, Mercia, Muberk, and ~12 Kush kingdoms of varying size (all pickable).
- Kush lands split into 4–5 regions. Owning a whole region grants cores on it. Owning all regions
  unlocks the decision to form the **Kush Empire**, with the ruler titled Emperor of the Kush Lands.
- Northern Federation members (Ipiron, Sarga, Dagorian nomads, Order of White Mountain) are non-playable
  for now but are real AI countries with provinces. They can be attacked or annexed.
- After reclaiming the Northern Kingdom, Seirone chooses: leave the federation or keep friendship.
- Leon only can explore/settle native lands in the New World. Colonies hug the coasts. The south is
  too cold to settle, and the interior is slowed by jungle and mountains. Colonies captured by others
  become ordinary conquered provinces.

**Battle**
- Battles last multiple days with a dice roll per day.
- Dice squeezed: 1→×0.75, 2→×0.85, 3–4→×1.0, 5→×1.15, 6→×1.25 (face names unchanged).
- Each army has a morale bar. It drains daily (faster from artillery, cavalry charges, battlemages),
  and the army retreats at zero.

**Contradictions resolved**
- Spelling Seirone / Aidmir. War reparations = 10% tax for **4 years**.
- 12th leader trait = **Pious** (+stability, −research).
- Hussar: strong vs siege/artillery, weak vs pikemen and heavy cavalry.
- Negative gold → stability damage (plus legitimacy for Aidmir).
- A chosen heir **cannot** be changed unless the heir dies.
- "Cohesion meter" = Federation Dominance.
- Mercia ruled by a Duke/Duchess.
- Muberk–Aidmir: hostile relations, not at war at start.
- Muberk Siege Artillery needs an active trade route with any Kush kingdom.

## Proposals Claude will fill in (marked Proposed)

- Middle difficulty named **Journeyman**; modifiers +20/+10/0/−10/−20% on food, minerals, consumer
  goods, military equipment. Only the player is affected.
- Elimination = owning no provinces.
- Cores: non-core provinces have −50% tax, reduced manpower, stability penalty, and rebel risk. Cores
  come from region rules or ~10 years of ownership.
- Decisions: a general system of one-time unlockable actions (Kush Empire, Reclaim Northern Kingdom, …).
- Kush kingdoms share caste mechanic, roster, luxuries, and events. They differ by size and position,
  and their AI goal is reunification.
- Leaving the federation removes the dominance meter and federation cavalry access. Staying slows
  dominance decay. Attacking a member while inside costs heavy dominance.
- All minors use the same data shape as majors, with a `playable` flag.
- Battle math: daily power per side, both sides lose headcount with losses scaled by the power gap,
  reinforcements join the next day, annihilation if beaten in the first 2 days or retreating below 10%
  headcount. Morale max varies by unit tier, and morale recovers out of combat.
- New World: colonies, native provinces (unowned, native population), frozen wasteland (impassable).
  Explore → settle → new colony. Golden city stays in events.
- Population, sieges, supply/attrition, rebels, diplomatic power numbers, research starter trees,
  AI behavior, UI screens/hotkeys.

## Left open (goes in open-questions.md)

- Game name
- Engine
- Map (user will sketch; map file gets a placeholder and a list of what the sketch should show)
- Background music
- Expanded random event list (notes say "need to expand")
- Tuning of all numeric placeholders
