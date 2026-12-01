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

> **Proposed (tuning values):**
> - The Royal palace gives 2 research per day. The Engineer trait gives +15% and Pious gives -15%.
> - One active project per category. Daily research is split evenly across the active projects.
> - A level-1 project costs 300 research, and each next level costs 50% more.
> - Researchers can pay gold to speed up the current project ("research boost"), as listed under expenses
>   in the notes: 1 gold for 2 research, capped at +50% speed.

## Starter trees

> **Proposed.** The notes name only a few research projects: building efficiency upgrades, the military port
> capacity increase, **gunpowder** weapons for ships, the Battle Engine siege upgrade, Seirone's mining
> methods, and **Revision of Succession Law**. Everything else below is a starting structure to fill in.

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

> **Proposed:** Faction-only projects are hidden for other factions. Bonus caps follow each building's
> own limit in [Buildings](05-buildings.md) (workshop +50%, artisan guild 100%), and +25% total attack or
> defense from research.
