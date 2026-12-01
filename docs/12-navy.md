# Navy

## Requirements

- A **Military port** is needed to have a navy, and a **Shipyard** to build warships (see
  [Buildings](05-buildings.md)).
- Each military port has a **cap** on how many warships it can hold: **25**, upgradable through research to
  **50**.

## Ships

| Ship | Role | Terrain | Notes |
|---|---|---|---|
| **Caravel** | Exploration, patrols, escort | Shore and deep sea, no penalty | Small and nimble. Protects the capital ships. Can also serve as a cargo ship. |
| **Carrack** | Capital ship | Shore and deep sea | Slow but powerful, expensive but worth it. Vulnerable to ramming and close combat, so it needs caravels alongside to reach its full potential. Can also serve as a cargo ship. |
| **Galley** | Coastal warship | **Shore only**, can't enter deep ocean | Oar-powered, mobile. Specializes in ramming and close combat. Attack bonus in shore provinces. **Warship only**, never cargo. |

> **Proposed (tuning values):**
>
> | Ship | Attack | Defense | Hull (HP) | Speed | Upkeep/month | Gold cost |
> |---|---|---|---|---|---|---|
> | Caravel | 3 | 3 | 20 | 8 | 0.5 gold, 0.2 food | 20 |
> | Carrack | 8 | 6 | 50 | 5 | 1.5 gold, 0.5 food | 60 |
> | Galley | 5 (+50% on shore) | 3 | 25 | 7 | 0.4 gold, 0.3 food | 15 |
>
> Carracks take +50% damage from galleys in close combat unless the fleet has at least one caravel per
> carrack.

## Building and maintaining ships

- The player chooses which type each shipyard builds.
- Turning a ship into a warship needs the **ship**, **manpower** for the crew, and extra **military
  equipment** to refit it and train the crew.
- Warships cost **gold and food** upkeep. Bigger ships cost more.
- **Losses aren't replaced automatically.** On a military port, you set how many of each ship type use it as
  their **home port**, and the port then trains replacements for lost ships automatically.

## Operation range

- Ships have a limited **operation range**. They must return to a friendly port to restock, which lets them
  operate farther out.

> **Proposed:** A fleet can operate for 60 days (tuning value) away from a friendly port before its attack
> and defense drop by 50%. Friendly ports include your own, and allies' ports with an alliance or defensive
> pact.

## Naval power and dominance

```
naval power     = sum( attack x terrain modifier x number of ships of that type )
naval dominance = my naval power / (my naval power + enemy naval power) x 100
```

Dominance is measured per sea tile. It grows over time while you patrol a tile.

## Naval missions

| Mission | What it does |
|---|---|
| **Convoy** | Pick an existing trade route. The fleet protects cargo ships along it and engages any enemy ships or pirates it spots approaching. |
| **Patrol** | Patrol chosen shore and deep-sea tiles. Builds naval dominance over time. Automatically attacks pirates and enemy ships it spots. |
| **Maritime raid** | Attack enemy cargo ships and take their supplies. Successful raids earn **gold and food**. Raiders try to escape if the cargo has a convoy, but are forced to fight if the convoy is faster than they are. |
| **Landing support** | Needs **75%+ naval dominance** on the target province. Provides artillery support that greatly reduces the landing penalty. |

### Efficiency

- **One fleet covering a large area is inefficient.** A fleet patrolling 3 tiles visits them one at a time,
  so dominance falls on the other two until it comes back.
- **Multi-fleet operations:** you can assign several military ports to the same operation. With 3 ports on a
  3-tile patrol, each fleet takes one tile. If one finds an enemy, the other two come to help. This is more
  efficient than a single fleet.

```mermaid
flowchart LR
    subgraph Single[One fleet, 3 tiles]
        F1[Fleet] --> T1[Tile A]
        T1 --> T2[Tile B]
        T2 --> T3[Tile C]
        T3 --> T1
    end
    subgraph Multi[Three fleets, 3 tiles]
        P1[Fleet 1] --> A[Tile A]
        P2[Fleet 2] --> B[Tile B]
        P3[Fleet 3] --> C[Tile C]
        B -. enemy spotted, others come to help .-> A
        B -.-> C
    end
```

## Naval battles

> **Proposed:** Naval battles use the same daily loop as land battles (see
> [Battle and War](11-battle-and-war.md#the-daily-loop)): daily dice, power from ship attack and defense,
> **hull** in place of headcount, and a morale bar. Terrain modifiers: galleys get +50% on shore tiles, and
> carracks get +10% in deep sea. A sunk ship is gone and must be rebuilt.

## Landings

- You can send troops to a chosen enemy province. They automatically follow the path with the **strongest
  naval dominance**. If that path lacks enough dominance, enemy fleets may attack the transports.
- Landing troops suffer **-50% attack and defense**.
- **Landing support** reduces this penalty to as little as **-20%**.
- **Pirate Mercenaries** (Mercia) have a landing bonus and can land on any enemy shore.

```mermaid
flowchart TD
    Order[Order landing on enemy province] --> Path[Route follows strongest naval dominance]
    Path --> Safe{Enough dominance along the path?}
    Safe -- no --> Intercept[Enemy fleet may attack the transports]
    Safe -- yes --> Land[Troops land]
    Intercept --> Land
    Land --> Support{Landing support at 75%+ dominance?}
    Support -- yes --> Pen20[Landing penalty down to -20%]
    Support -- no --> Pen50[Landing penalty -50%]
```

## Upgrades

- Ships are upgraded through **research**.
- One research gives ships **gunpowder weapons**. This greatly improves the attack of caravels and carracks,
  and gives galleys some attack bonus, but makes refitting and upkeep more expensive.
- After the gunpowder upgrade, **caravels become stronger than galleys**, which makes galleys mostly
  obsolete. Before it, galleys are a cheap but effective coastal defense.

## Admirals

- Admirals work like army commanders: a random **1-6** stat (see [Units](10-units.md#commanders)), giving
  attack and defense bonuses, with a salary.

## Pirates

> **Proposed:** Pirates are an AI-controlled non-country force. Pirate fleets spawn in sea areas with low
> naval dominance, raid cargo, and trigger the "Pirate invasion" event on unprotected shores (see
> [Events](14-events-decisions.md#random-events)). Mercia's raider fleets are pirates in disguise.
