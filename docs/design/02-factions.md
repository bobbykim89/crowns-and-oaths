# Factions

Lore is in [World and Lore](01-world-and-lore.md). Each faction's unique meter is in
[Faction Mechanics](15-faction-mechanics.md).

## Faction list

Every country uses the same data shape and has a `playable` flag, so a minor can be made playable later by
changing data, not code. *(Proposed)*

| Faction | Type | Playable | Government head | Signature mechanic | Special units |
|---|---|---|---|---|---|
| Kingdom of Seirone | Major | Yes | King / Queen | Federation Dominance, Coal | Battle Engines, Rangers |
| Aidmir Empire | Major | Yes | Emperor | Slaves, Legitimacy | Eccitian Legionary |
| Kingdom of Leon | Major | Yes | King / Queen | Bond with Colonies, colonization | Hussar |
| Duchy of Mercia | Major | Yes | Duke / Duchess (symbolic) | Merchant Council power | Pirate Mercenary |
| Muberk Empire | Major | Yes | Emperor (and Patriarch) | Balance of Power | Siege Artillery |
| Kush kingdoms (~12) | Major group | Yes, every one | King / Queen | Caste rigidity, unification | War Elephants, Battlemages |
| Dagorian nomads | Minor (Northern Federation) | No | Chieftain *(Proposed)* | — | supplies Dagorian Nomads cavalry to Seirone |
| Order of the White Mountain | Minor (Northern Federation) | No | Grand Master *(Proposed)* | — | supplies Knights of the White Mountain to Seirone |
| Duchy of Ipiron | Minor (Northern Federation) | No | Duke | — | — |
| Kingdom of Sarga | Minor (Northern Federation) | No | King | — | — |
| Black Forest Tribes | Minor | No | Tribal council *(Proposed)* | — | — |
| Eccitia (Free Tribes) | Minor | No | Tribal council *(Proposed)* | — | supplies Eccitian Legionaries to Aidmir |
| The Steppe People | Minor, no faction | No | — | — | — |
| The Archipelago Natives *(working name)* | Minor, no faction | No | — | — | — |

All minors have **their own AI and provinces**. They can go to war, be attacked, and be annexed.

## Kush kingdoms

Aidmir's slaves and legitimacy and the Kush kingdoms' caste rigidity were built in Phase 12b (see
[Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-12b)); Free Aravell and Free Midland are dormant
countries that wake when Aidmir's slaves break away.

- There are **about 12 Kush kingdoms of different sizes**, and the player can pick **any** of them.
- The Kush lands are divided into **4–5 regions**. Conquering every province in a region gives the conqueror
  cores on that region. Controlling every region unlocks the decision to form the **Kush Empire** (see
  [Faction Mechanics](15-faction-mechanics.md#kush-kingdoms)).

> **Proposed:** All Kush kingdoms share one identity: the caste rigidity mechanic, unit roster
> and event pool. (Since Phase 20b each has luxuries of its own, by its provinces.) They differ in size, position and starting values (caste rigidity, treasury, army). Each
> starts with a random ruler trait. They begin in a web of alliances and active rivalries, so there is
> conflict from day one, and every Kush AI's goal is reunification.

The 12 kingdoms as built in Phase 4c (2026-12-03), with *(Proposed)* names in an Indian flavor. Each sits
inside one Kush region; sizes are land provinces at the start.

| Region | Kingdoms (capital, provinces) |
|---|---|
| North Kush | Tavrakand (Tavrakand, 5), Himesh (Himeshpur, 7) |
| White Kush | Shvetapur (Shvetapur, 8), Ambaral (Ambaral, 7), Kanthira (Kanthira, 5) |
| Central Kush | Madhyavar (Madhyavar, 7), Rajavanti (Rajavanti, 4), Devakshi (Devakshi, 3) |
| West Kush | Paschimar (Paschimar, 6), Gorvana (Gorvana, 4) |
| Southern Kush | Dakshavan (Dakshavan, 5), Taluvar (Taluvar, 5) |

Their starting rulers, as built in Phase 7b (2026-12-06), are *(Proposed)* names the developer can rename
in `content/base/localization/en/` (see [Leaders and Succession](07-leaders-succession.md)).

## Starting relations

From the original notes. "Northern Federation" covers Seirone and its fellow members.

| Faction | Friendly | Neutral | Hostile |
|---|---|---|---|
| Northern Federation | Kush, Leon, Black Forest | Muberk | Aidmir, Mercia, Eccitia |
| Aidmir | — | Eccitia, Kush, Leon | Northern Federation, Mercia, Muberk, Black Forest |
| Leon | Northern Federation, Black Forest | Aidmir, Kush, Eccitia | Muberk, Mercia |
| Mercia | — | Kush, Black Forest | Muberk, Aidmir, Leon, Eccitia |
| Muberk | Kush | Northern Federation, Black Forest | Aidmir, Leon, Mercia, Eccitia |
| Kush | Muberk, Northern Federation, Black Forest | Aidmir, Leon, Mercia, Eccitia | — |

- Muberk and Aidmir are hostile but **not at war** at the start. Muberk keeps testing the water.

```mermaid
graph LR
    NF[Northern Federation]
    AI[Aidmir]
    LE[Leon]
    ME[Mercia]
    MU[Muberk]
    KU[Kush]
    BF[Black Forest]
    EC[Eccitia]

    NF === KU
    NF === LE
    NF === BF
    LE === BF
    MU === KU
    KU === BF

    NF -. hostile .- AI
    NF -. hostile .- ME
    NF -. hostile .- EC
    AI -. hostile .- ME
    AI -. hostile .- MU
    AI -. hostile .- BF
    LE -. hostile .- MU
    LE -. hostile .- ME
    ME -. hostile .- MU
    ME -. hostile .- EC
    MU -. hostile .- EC
```

*Thick line = friendly. Dotted line = hostile. No line = neutral.*

Built in Phase 8a, `scenarios/149/relations.json` lists the factions, this table's attitudes and the pair
overrides below; every pair it doesn't name is neutral.

> **Proposed:** Starting relationship values (tuning values): friendly **70**, neutral **50**, hostile
> **20**. Hostile pairs start below 30, so they can justify war claims right away (see
> [Diplomacy](08-diplomacy.md)). Inside the Northern Federation: Seirone and the Dagorians start at 75;
> Ipiron and Sarga start at 70 with Seirone and 55 with the White Mountain (strained by the slave raids, but
> above the 50 a customs union needs); membership itself works as a defensive pact regardless of relationship;
> the White Mountain starts at 60 with Seirone.

## Dormant countries

Built in Phase 12a. A country in `countries.json` with `dormant: true` has no provinces at the start, but its
own color, roster, government and name. It exists for a [great revolt](06-government.md#great-revolts) to
break away to, and **wakes** when it does: it owns the provinces and gets a ruler, and from then on is an
ordinary country. Muberk has two, `muberk_patriarchs` (the Patriarch's faction) and `muberk_loyalists` (the
Emperor's). Aidmir's followed in 12b. Leon's, built in 12d, is `leon_free_colonies` (the Free Colonies, a
kingdom of Leon's culture and roster), where the colonies break away. Eccitia's Free Tribes are the existing
`eccitia`.

## Faction goals

The AI follows these goals (see [AI](16-ai.md)). They are also what a player of that faction is pushed
toward.

| Faction | Goal |
|---|---|
| Aidmir | Defend a falling empire: keep expanding (north, across the southern kingdom, and into the eastern empire, because the slave economy pushes outward) **and** hold what it has (legitimacy, and the slave population next to the free Aidmirii), which eats everything. This is the trap Aidmir is caught in. |
| Seirone | Dominate the Northern Federation and reclaim the motherland. Seirone is stuck because it depends on food trade. The only permanent fix is to march south and retake Aravell, but the members disagree about that, so Seirone must first dominate the federation. |
| Leon | Keep the colonies loyal and hold naval dominance. The bond with the colonies is weakening, yet they provide more people and resources than the mainland. Muberk and pirates threaten Leon, so it needs a strong navy to protect trade ships. |
| Mercia | Isolated on its islands with little room to expand, and most of the New World already belongs to Leon. Its aim is to dominate trade between east and west, take Leon's colonies, and profit from the mainland empires' quarrels. |
| Muberk | Rebuilt after collapse. Controlling the cross-continental trade is vital to the empire. Not too hostile toward Aidmir, but keeps testing the water. Leon, which broke away during the chaos, is another threat. The age of expansion is over; now the empire must be repaired. *(Proposed)* Starts with a claim on the **Midland**, which Aidmir holds, giving it a ready reason for war with Aidmir. |
| Kush kingdoms | Unite the blessed, resource-rich but divided land. Whoever unites it becomes the ruler of the world, but much stands in the way. |

### Each goal's test

Built in Phase 14a. Each faction's goal is data in `common/factions.json`: a test made of
conditions, all of which must hold. The test is checked when the campaign ends, and the summary says whether the
goal was achieved. How hard a country is to play is rated apart from its goal: see
[How hard each start is](#how-hard-each-start-is).

| Faction | Achieved when | Conditions |
|---|---|---|
| Seirone | It owns all 12 provinces of Aravell | `ownsRegion` aravell |
| Aidmir | It still holds every province it held on 1 January 149, and legitimacy is at least 20 in every region (out of its danger band) | `holdsStart`, `meterAtLeast` legitimacy 20 |
| Leon | None of its colonies broke away, and it holds 50 or more naval dominance on its colonial lanes | `noColonyBrokeAway`, `laneDominance` 50 |
| Mercia | It owns at least one province Leon held on 1 January 149 | `ownsStartOf` leon |
| Muberk | It owns the Midland | `ownsRegion` midland |
| Kush kingdoms | It has claimed the Kush throne | `tookDecision` claim_kush_throne |

The Northern Federation members, the Black Forest Tribes and Eccitia can't be played, and have no goal.

## How hard each start is

Built in Phase 20c. The kingdom a player picks is a difficulty of its own, beside the
[difficulty setting](00-overview.md#difficulty). Each playable country has 1 to 3 stars for how hard its **start** is:
land, resources, neighbours and friends. The goal isn't part of it. The stars are set by hand, in
`scenarios/149/scenario.json` (`stars`), because another scenario would start the same country differently.

| Stars | Countries | Rule |
|---|---|---|
| 1 | Seirone, Shvetapur, Kanthira | It mines a good share of its own ore and rarely loses much land |
| 2 | Muberk, Mercia, Himesh, Madhyavar, Ambaral, Tavrakand, Paschimar | Everyone else |
| 3 | Aidmir, Leon, Rajavanti, Gorvana, Devakshi, Dakshavan, Taluvar | It lost half its land or more in over 15% of worlds |

They come from 42 worlds of 20 years with the AI playing every country; the
[Phase 20c spec](../superpowers/specs/2027-01-01-phase-20c-difficulty-stars-design.md) has every country's figures. Measure them
again after a large balance change.

**The reasons** under the stars are worked out from the world the player is about to start (`src/sim/start-reasons.ts`),
so they can't go out of date. What makes the start harder comes first:

| | Reason | Shown when |
|---|---|---|
| − | Small: *n* provinces | It has 5 provinces or fewer |
| − | May break away: *n* provinces | Aidmir's conquered regions and Leon's colonies: the provinces its mechanic can make rise and leave |
| − | Unfriendly: *names* | Countries whose relationship with it is below 40 |
| − | Stronger neighbour: *names* | Countries on its land border with at least twice its soldiers, unless friendly |
| − | Worse trade terms, except with friends | It is [large](09-trade.md): 25 provinces or more |
| − | No ore of its own, or Mines *n*% of the ore it uses | It mines none, or less than its workshops and guilds use at full work |
| − | Grows less food than it eats | In a normal harvest |
| + | Large: *n* provinces | 25 provinces or more |
| + | No land neighbours | No other country's land touches its own |
| + | Friendly neighbours: *names* | Countries on its land border at a relationship of 60 or more |
| + | Mines all the ore it uses | |
| + | Grows more food than it eats | At least 110% of it, in a normal harvest |
| + | Luxuries of its own: *kinds* | Its provinces have luxuries of their own |

A reason names three countries at most, the ones on the border and then the larger first, and counts the rest. The
limits are in `common/difficulty.json` (`start`), but for the two that trade shares, in `common/trade.json` (`large`).
The reasons compare the countries at Journeyman: the difficulty setting doesn't change them, so a line on food or ore
can be off at other levels. Muberk's civil war isn't counted as breaking away, because it takes no fixed set of
provinces.

## Heritage

Built in Phase 16c. Many countries have a **heritage**, a small permanent passive: Island Nation (Mercia),
Exiles (Seirone), Slave Economy (Aidmir), Imperial Pluralism (Muberk), Land of Abundance (every Kush kingdom),
Explorers (Leon), Knightly State (the Order of the White Mountain), Forest Folk (the Black Forest tribes) and
Nomadic Tribes (Dagoria and the Steppe). The effects are in
[Faction Mechanics](15-faction-mechanics.md#as-built-in-phase-16c).

## Starting rulers

See [Leaders and Succession](07-leaders-succession.md#starting-rulers).
