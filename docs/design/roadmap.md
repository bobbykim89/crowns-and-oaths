# Roadmap

Development is split into phases. Each phase ends with something new the developer can play-test, and is
built through the workflow in [Tech and Workflow](18-tech-workflow.md): Claude Code writes a spec and a plan
for the phase, implements it test-first, and opens a PR that the developer reviews and play-tests.

Only the phase being worked on has a detailed spec. Later phases are outlines and can change as play-testing
teaches us things. Agreed 2026-12-01.

## Phases

| # | Phase | What you can do at the end | Design docs |
|---|---|---|---|
| 1 | **App frame and map navigation** | Open the app on Windows, Mac or Linux. Move around and zoom a placeholder map with the mouse (edge-scrolling, dragging, wheel) and the keyboard (arrows, W A S D, + / -). See where every button sits and use every hotkey. Repository, CI and packaging are set up. | [UI and Controls](17-ui-controls.md), [Tech and Workflow](18-tech-workflow.md) |
| 2 | **In-game wiki** | Press H to open the wiki, search by keyword, follow links between articles. Starts with articles on the controls. | [UI and Controls](17-ui-controls.md#in-game-wiki) |
| 3 | **Simulation clock and game data** | Watch the date advance one day per tick. Pause and speeds 1-5 work for real. Behind the scenes: seeded dice, game data loaded from checked data files. Player commands moved to Phase 5 (2026-12-02). | [Overview](00-overview.md#campaign-shape) |
| 4 | **Provinces and map modes** | Click provinces to see owner, terrain and region. Switch between political and terrain map modes. The real world from the developer's sketch replaces the placeholder (291 provinces, built 2026-12-03). Behind the scenes: the base game loads as a content pack from disk, the 149 start becomes the first scenario, and visible text moves to localization keys (2026-12-02). Delivered as three PRs: 4a content packs and localization, 4b the province-image map, 4c the real world. | [Map and Provinces](03-map-and-provinces.md), [Factions](02-factions.md), [Modding](19-modding-content-localization.md) |
| 5 | **Economy and buildings** | Top-bar resources change with real numbers. Build buildings and watch tax, food, minerals, goods and luxuries flow. Behind the scenes: player commands, the first being building. Built 2026-12-04 as two PRs: 5a the economy, 5b building. | [Resources and Economy](04-resources-economy.md), [Buildings](05-buildings.md) |
| 6 | **Government** | Stability, corruption, advisors, population, manpower and rebels. Two PRs: 6a stability, the tax level, revolts, the patrol office and the Stability map mode (built 2026-12-04); 6b advisors and manpower (built 2026-12-04). Slaves moved to Phase 12 (2026-12-04). | [Government](06-government.md) |
| 7 | **Rulers, events and decisions** | Rulers age and die, heirs are born and chosen, event pop-ups fire, decisions can be taken. Two PRs: 7a events and decisions (built 2026-12-05); 7b the dynasty (built 2026-12-06). Done. | [Leaders and Succession](07-leaders-succession.md), [Events and Decisions](14-events-decisions.md) |
| 8 | **Diplomacy and trade** | Relations, diplomatic power, alliances and pacts, trade routes and embargoes. Two PRs: 8a diplomacy (built 2026-12-07); 8b trade (built 2026-12-07). | [Diplomacy](08-diplomacy.md), [Trade](09-trade.md) |
| 9 | **Armies and war** | Recruit and move armies, fight daily battles, siege, earn war points and make peace. Three PRs: 9a armies (built 2026-12-08); 9b battles (built 2026-12-09); 9c war and peace (built 2026-12-09). | [Units](10-units.md), [Battle and War](11-battle-and-war.md) |
| 10 | **Navy** | Build fleets, naval missions, convoys, raids and landings. Three PRs: 10a ships and fleets (built 2026-12-09); 10b dominance, missions and pirates (built 2026-12-10); 10c landings (built 2026-12-10). Done. | [Navy](12-navy.md) |
| 11 | **Research** | The research trees and what they unlock. Two PRs: 11a research (built 2026-12-10); 11b military and commerce (built 2026-12-11). Done. | [Research](13-research.md) |
| 12 | **Faction mechanics** | Each faction's unique meter: Federation Dominance and coal, legitimacy and slaves (slave population moved here from Phase 6), Bond with Colonies, Balance of Power, Merchant Council, caste rigidity. Kush unification. Four PRs: 12a the shared machinery, Muberk and Mercia (built 2026-12-11); 12b slaves, Aidmir and Kush caste (built 2026-12-12); 12c Seirone and Kush unification (built 2026-12-13); 12d Leon (built 2026-12-14). Done. | [Faction Mechanics](15-faction-mechanics.md) |
| 13 | **AI** | Other factions pursue their own goals: build, trade, ally, go to war. Four PRs: 13a wars (built 2026-12-15); 13b economy (built 2026-12-15); 13c navies (built 2026-12-16); 13d factions (built 2026-12-16). | [AI](16-ai.md) |
| 14 | **Full game flow** | Title screen, faction select, difficulty, save and load, autosave, the year-500 choice and game over, settings and key rebinding, and key names that follow the keyboard layout. Three PRs: 14a the new game and its end (built 2026-12-17); 14b saves (built 2026-12-17); 14c settings (built 2026-12-17). Done. | [Overview](00-overview.md), [UI and Controls](17-ui-controls.md), [Modding](19-modding-content-localization.md) |
| 15 | **War and interface** | Update 1, from the developer's play-testing notes: war support and capitulation, province value in a peace, integrating conquered provinces as cores, the war-points box, the peace dialog on the map, picking regiments to split, assigning commanders from the army, editing trade routes, province tabs, and news from abroad that doesn't stop the clock. Three PRs: 15a war support (built 2026-12-18); 15b integration (built 2026-12-18); 15c interface (built 2026-12-19). | [Update 1](20-update-1.md#project-15-war-and-interface) |
| 16 | **Armies, navies and heritage** | Update 1: new units and faction rosters, mobilization at war, the galleon, ship repair with equipment, and each faction's heritage. Three PRs: 16a armies (built 2026-12-19); 16b navy (built 2026-12-19); 16c heritage (built 2026-12-19). Done. | [Update 1](20-update-1.md#project-16-armies-navies-and-heritage) |
| 17 | **Economy** | Update 1: social classes with their own tax and needs, jobs that staff buildings, new buildings, mineral and population tuning, and the AI's valuation of it all. Three PRs: 17a classes and jobs (built 2026-12-20); 17b needs and new buildings (built 2026-12-20); 17c rebalance and the AI (built 2026-12-20). Done. | [Update 1](20-update-1.md#project-17-economy) |
| 18 | **Play-test revisions** | From the developer's play-testing: armies' and fleets' standing strength and units' stats, battle power on the panel, captured provinces as cards, Ongoing missions, the AI merging its small armies, neighbours settling unowned land, a Federation held by answering its events, demolishing buildings, an AI that keeps going to war through the late game, AI aims that change by stages, insults and cards for claims, and an economy where armies use equipment every month. Eight PRs: 18a interface (built 2026-12-21); 18b AI armies (built 2026-12-21); 18c settling and the Federation (built 2026-12-21); 18d demolishing buildings (built 2026-12-22); 18e a living AI: targets within reach, old claims, recruiting toward a lead (built 2026-12-22); 18f AI stages: each faction's aims change with its situation (built 2026-12-22); 18g insults, and cards for claims (built 2026-12-23); 18h the economy: equipment upkeep, artisan guilds using minerals, 2 coal a mine, an AI that keeps its armies supplied (built 2026-12-23). | [Phase 18 spec](../superpowers/specs/2026-12-21-phase-18-playtest-revisions-design.md) |
| 19 | **Art, sound and release** | Real art and music, polish, installers, and a Steam release if wanted, optionally with Steam Workshop for mods. Put off on 2026-12-17 until Update 1 is in. | [Tech and Workflow](18-tech-workflow.md) |
| 20 | **Uneven resources** | Countries unequal on purpose, so small kingdoms live by trade and the kingdom a player picks is its own difficulty. Comes before Phase 19. Three PRs: 20a trade in every resource, at prices that follow scarcity (built 2026-12-30); 20b who has what, and who deals with whom (built 2026-12-31: luxuries and partners, then middlemen); 20c difficulty stars for each country, with the reasons (built 2027-01-01). Done. | [Phase 20a spec](../superpowers/specs/2026-12-30-phase-20a-trade-design.md), [Phase 20b spec](../superpowers/specs/2026-12-31-phase-20b-luxuries-and-partners-design.md), [Phase 20c spec](../superpowers/specs/2027-01-01-phase-20c-difficulty-stars-design.md) |
| 21 | **Elite armies** | Rich AI countries train their best units, match their strongest neighbor's army in peace and swap their weakest regiments for better ones. Comes before 20b, since who has what is balanced best once armies reflect wealth. Built 2026-12-31. | [Phase 21 spec](../superpowers/specs/2026-12-30-phase-21-elite-armies-design.md) |
| 22 | **AI priorities** | AI countries spend by their aims and situation: shares of income for the army, the navy, buildings and trade, each with its own savings, so no great power is left without an army. Two PRs: money (built 2027-01-01); then peace and aims (friends in quiet stages, aims that say what a country puts first, difficulty stars measured again). | [Phase 22 spec](../superpowers/specs/2027-01-01-phase-22-ai-priorities-design.md) |

```mermaid
flowchart LR
    P1[1 App frame] --> P2[2 Wiki]
    P1 --> P3[3 Clock and data]
    P3 --> P4[4 Provinces]
    P4 --> P5[5 Economy]
    P5 --> P6[6 Government]
    P6 --> P7[7 Rulers and events]
    P5 --> P8[8 Diplomacy and trade]
    P6 --> P9[9 Armies and war]
    P9 --> P10[10 Navy]
    P5 --> P11[11 Research]
    P7 --> P12[12 Faction mechanics]
    P8 --> P12
    P9 --> P12
    P12 --> P13[13 AI]
    P13 --> P14[14 Full game flow]
    P14 --> P15[15 War and interface]
    P15 --> P16[16 Armies, navies and heritage]
    P16 --> P17[17 Economy]
    P17 --> P18[18 Play-test revisions]
    P18 --> P20[20 Uneven resources]
    P20 --> P21[21 Elite armies]
    P21 --> P19[19 Art and release]
```

The game starts to feel like a game around Phase 9. Until Phase 13, other factions don't act on their own,
so play-testing means playing any faction against a still world.

## Done for every phase

A phase is finished when all of these are true:

- Its spec's completion criteria are met.
- All tests pass in CI, along with linting and type checks.
- **From Phase 2 on:** the in-game wiki has articles for everything the phase adds.
- The design docs are updated wherever the phase changed or settled something, including `(Proposed)`
  items that became decided.
- The developer has play-tested it and merged the PR.

## Not scheduled yet

- **Mods and translations:** the mods folder, load order and a mod manager screen moved out of Phase 14
  (2026-12-17), and so did any language besides English. Settings' Language list (14c) already lists every
  language folder in the base pack, so a translation needs only its folder.
- **The Kush Empire name:** needed by Phase 12's Kush unification.
- **Calendar months:** real month names stand in until the developer names the Second Age's.
- **Muberk's Patriarch's name:** needed by Muberk's Balance of Power.
- **Music:** Phase 19.
