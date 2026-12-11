# Research

Finishing a research project gives bonuses to units and buildings. Research takes a long time.

- The **Royal palace** produces a small amount of research every day. **Universities** (+5 per day each)
  speed research up.
- Research has **four categories**, each on its own tab: **Production**, **Military**, **Government**,
  **Commerce**.
- Each upgrade gives a **small incremental bonus**, and there is a **cap** on the total bonus.

| Category | Affects |
|---|---|
| **Production** | Farm, mine, workshop, artisan guild, fishing port, shipyard |
| **Military** | Military units and military buildings. Attack, defense and training time bonuses. |
| **Government** | Royal palace, tax office, university, patrol office |
| **Commerce** | Trading port, merchant guild, the cap on merchants per guild or port, and trading capacity |

Decided with the developer for Phase 11 (2026-12-10; spec
`docs/superpowers/specs/2026-12-10-phase-11-research-design.md`):

- The Royal palace gives **2** research a day; a university **5**, each further one **80%** of the one before.
  The Engineer trait gives **+15%** and Pious **−15%**; a regency none.
- One active project per category. Daily research is split evenly across the active projects; research with
  nowhere to go waits in a **pool** for the next pick.
- A level-I project costs **6,000** research, and each next level costs **50%** more (6,000 / 9,000 / 13,500 /
  20,250 / 30,375). Pacing: a handful of level-I projects in the first decade, a five-level line in about a
  generation, the whole starter tree in about a century.
- The **gold boost** adds **+50%** research for **0.1 gold** per extra point, and switches off when the treasury
  is at or below zero.
- Research is open for later systems: each effect is a named **stat** (`building.<id>.efficiency`,
  `shipyard.speed`) or an **unlock** (`heir.daughter`), so a later phase adds stats without changing the tree's
  shape. After the MVP the developer plans to extend the economy (serfs becoming workers and artisans), and
  research is meant to grow with it.

## Starter trees

Production and Government were built in Phase 11a as drawn below (see
[As built in Phase 11a](#as-built-in-phase-11a)); Mining Methods waits for coal.

> **Proposed (Military and Commerce, Phase 11b).** The notes name only a few research projects: the military
> port capacity increase, **gunpowder** weapons for ships, the Battle Engine siege upgrade and Seirone's mining
> methods. The Military and Commerce subgraphs below are a starting structure to fill in.

```mermaid
flowchart LR
    subgraph Production
        P1[Crop Rotation I-III: farm efficiency] --> P2[Irrigation Works]
        P3[Deep Mining I-III: mine efficiency] --> P4[Mining Methods: coal output, Seirone]
        P5[Workshop Methods I-V: up to +50%] --> P6[Master Artisans I-V: artisan guild up to 100%]
        P7[Fishing Fleets I-III]
        P8[Shipwright Guilds I-III: shipyard speed]
    end
    subgraph Military
        M1[Drill I-V: attack] --> M2[Formations I-V: defense]
        M3[Training Grounds I-III: training time] --> M4[Logistics: supply limit +]
        M5[Fortification I-III: fortress efficiency]
        M6[Naval Docks I-V: port capacity 25 to 50]
        M7[Gunpowder Weapons: ships] --> M8[Naval Gunnery I-III]
        M9[Battle Engine Siege Rig: Seirone only]
    end
    subgraph Government
        G1[Bureaucracy I-III: tax office efficiency] --> G2[Royal Administration: palace corruption]
        G3[Academies I-III: university output]
        G4[Policing I-III: patrol office efficiency]
        G5[Revision of Succession Law]
    end
    subgraph Commerce
        C1[Merchant Charters I-III: guild merchant cap] --> C2[Trade Contracts I-III: trade capacity]
        C3[Harbor Expansion I-III: trading port +20% income, +20% growth]
        C4[Customs Houses: tariff income]
    end
```

### Notable projects

| Project | Category | Effect |
|---|---|---|
| **Revision of Succession Law** | Government | Allows naming a daughter as heir. **Seirone and Mercia start with it done.** |
| **Gunpowder Weapons** | Military | Ships get gunpowder weapons: big attack boost for caravels and carracks, some for galleys, but more expensive refitting and upkeep. Caravels overtake galleys after this. |
| **Naval Docks I-V** | Military | Military port capacity from 25 up to 50 (+5 per level). |
| **Workshop Methods I-V** | Production | Workshop efficiency, up to +50%. |
| **Master Artisans I-V** | Production | Artisan guild efficiency, up to 100%. |
| **Harbor Expansion I-III** | Commerce | Trading port gets +20% trade income and +20% trade-relationship growth. |
| **Merchant Charters I-III** | Commerce | More merchants per guild or port. |
| **Mining Methods** | Production | Seirone: more coal production. |
| **Battle Engine Siege Rig** | Military | Seirone: Battle Engines can act as siege artillery. |

Faction-only projects are hidden for other factions, and bonus caps follow each building's own limit in
[Buildings](05-buildings.md) (workshop +50%, artisan guild +100%); both built in Phase 11a.

> **Proposed (Phase 11b):** +25% total attack or defense from research.

## As built in Phase 11a

Built 2026-12-10. Tuning values in `common/research.json` (points, levels, caps, lines and single projects),
`common/buildings.json` (the palace's and the university's research a day) and `common/traits.json`; starting
projects in `scenarios/149/research.json`.

- **Points:** each capital-only building with research a day (the royal palace) counts in full; every other
  (each university) at 80% of the one before, in map order. The ruler's trait multiplies the sum, and the boost
  multiplies that. Only the owner's provinces in its economy count, and only buildings that work (not in revolt,
  not occupied).
- **Tree:** Production — Crop Rotation I-III (farm +10%), Irrigation Works (13,500, irrigation +25%, needs Crop
  Rotation III), Deep Mining I-III (mine +10%), Workshop Methods I-V (workshop +10%), Master Artisans I-V
  (artisan guild +20%, each level needs Workshop Methods of its level), Fishing Fleets I-III (fishing port
  +10%), Shipwright Guilds I-III (shipyard speed +10%); 285,750 in all. Government — Bureaucracy I-III (tax
  office +10%), Royal Administration (13,500, royal palace +20%, needs Bureaucracy III), Academies I-III
  (university +10%), Policing I-III (patrol office +10%), Revision of Succession Law (9,000, unlocks naming a
  daughter heir); 108,000 in all. Seirone and Mercia start with the law.
- **Efficiency** multiplies every number of a building: tax, corruption cut (at most all of it), food,
  minerals, luxuries, local stability, research a day, and a workshop's goods and equipment but not the minerals
  it uses. A province's buildings take its owner's research. Caps: workshop +50%, artisan guild +100%.
- **Pacing check:** Seirone with no university, one from the second year and a second from the third earns
  about 35,000 research in the first decade (five or six level-I projects); Aidmir with a university in each of
  its 54 provinces, Academies III and Royal Administration, about 35 a day.
- **UI:** the Research panel (R), research a day in the top bar (amber with no project), research lines in the
  province output and local stability tooltips, the ledger's Research boost line, and two notices (a project
  finished, the boost switched off).

Decisions made in the 11a plan:

1. Which buildings take efficiency is derived, not listed: a building whose every number is one efficiency
   scales. A mod's new building gets it for free; the fortress joins when 11b hooks its defense.
2. The palace is any capital-only building with research a day; no building id in code.
3. University order for the falloff and the tooltip is map order.
4. Shipwright Guilds apply when a ship is ordered: its days are ⌈days ÷ (1 + speed)⌉, kept on the order for its
   refund share. Orders already queued don't speed up; refits are unchanged.
5. `research.json` keeps lines (expanded to `<line>_<n>`) and single projects apart; the four categories are
   the code's, the panel's tabs.
6. The split gives each active project an equal whole share; the remainder and any share past a project's need
   go to the pool. A pick, and the next level the day's step makes active, takes the pool at once, up to the
   project's remaining cost (the second added in the final review's fix pass).
7. Only the player researches; other countries keep their starting projects.
8. The research notice has no panel link (pop-ups link a province only); the family panel's refusal stays text.
