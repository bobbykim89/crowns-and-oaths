# Crowns and Oaths: Game Design Documents

Design documents for **Crowns and Oaths** (working title), a grand strategy game: a single-player, "EU4-lite" sandbox set in a fantasy
world, starting on 1 January of year 149 of the Second Age.

These docs are the source of truth that development phases (specs and implementation plans) are written
from. They were reorganized from the original Obsidian notes (`Obsidian Vault/Unnamed Game Idea/`), which are
kept unchanged.

## How to read these docs

| Marker | Meaning |
|---|---|
| *(no marker)* | **Decided**: comes from the original notes or was decided in design discussion. |
| `(Proposed)` or a `> **Proposed:**` callout | Filled in to close a gap. Review it, then accept, change, or reject it. |
| "tuning value" | A placeholder number that is expected to change during balancing. |

Things nobody has decided yet are collected in [Open Questions](open-questions.md).

Development is split into phases; see the [Roadmap](roadmap.md).

## Index

Suggested reading order: overview, world, factions, then whatever subject you need.

| # | Document | What it covers |
|---|---|---|
| 00 | [Overview](00-overview.md) | Vision, campaign shape, difficulty, scope |
| 01 | [World and Lore](01-world-and-lore.md) | History of the world and each faction |
| 02 | [Factions](02-factions.md) | Playable factions, Kush kingdoms, minors, starting relations, goals |
| 03 | [Map and Provinces](03-map-and-provinces.md) | Terrain, regions, cores, the New World, map sketch placeholder |
| 04 | [Resources and Economy](04-resources-economy.md) | Gold, food, minerals, goods, luxuries, manpower |
| 05 | [Buildings](05-buildings.md) | Infrastructure, building slots, building list |
| 06 | [Government](06-government.md) | Tax, corruption, stability, advisors, population, rebels |
| 07 | [Leaders and Succession](07-leaders-succession.md) | Ruler traits, heirs, succession |
| 08 | [Diplomacy](08-diplomacy.md) | Diplomatic power, relationship, treaties, war declaration |
| 09 | [Trade](09-trade.md) | Trade routes, trade relationship, trade income |
| 10 | [Units](10-units.md) | Unit roster, stats, morale, terrain modifiers, commanders, mercenaries |
| 11 | [Battle and War](11-battle-and-war.md) | Daily battle loop, sieges, attrition, war points, peace |
| 12 | [Navy](12-navy.md) | Ships, naval missions, naval dominance, landings, admirals |
| 13 | [Research](13-research.md) | Research categories and starter trees |
| 14 | [Events and Decisions](14-events-decisions.md) | Event types, every listed event, the decisions system |
| 15 | [Faction Mechanics](15-faction-mechanics.md) | Each faction's unique meter, colonization, unification, reclaiming |
| 16 | [AI](16-ai.md) | How AI factions pursue their goals |
| 17 | [UI and Controls](17-ui-controls.md) | Screens, faction select, map navigation, hotkeys, in-game wiki |
| 18 | [Tech and Workflow](18-tech-workflow.md) | Tech stack (TypeScript, PixiJS, React, Electron), agentic development workflow, CI, branch rules |
| 19 | [Modding, Content and Localization](19-modding-content-localization.md) | Content packs for the base game, expansions, scenarios and mods; localization |
| 20 | [Update 1](20-update-1.md) | (Proposed) Play-test feedback, armies, heritage and the economy: Phases 15-17 |
| — | [Roadmap](roadmap.md) | Development phases and what each one delivers |
| — | [Glossary](glossary.md) | Terms used across the docs |
| — | [Open Questions](open-questions.md) | Everything still undecided |

## How the systems connect

```mermaid
flowchart LR
    Map[Provinces and terrain] --> Res[Resources]
    Res --> Build[Buildings]
    Build --> Res
    Res --> Gov[Government: tax, stability, corruption]
    Res --> Mil[Military: units, navy]
    Gov --> Mil
    Trade[Trade] --> Res
    Dip[Diplomacy] --> Trade
    Dip --> War[War]
    Mil --> War
    War --> Map
    Lead[Leaders and advisors] --> Gov
    Lead --> Mil
    Research[Research] --> Build
    Research --> Mil
    Events[Events and decisions] --> Gov
    Events --> Dip
    FM[Faction mechanics] --> Gov
    FM --> Mil
```

## Naming conventions

- Faction spellings: **Seirone**, **Aidmir**, **Leon**, **Mercia** (a Duchy ruled by a Duke or Duchess),
  **Muberk**, **Kush**.
- Unit names are capitalized as proper nouns (Heavy Pikemen, Knights of the Realm).
