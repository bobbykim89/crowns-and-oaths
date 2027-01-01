# Phase 20c: difficulty stars for each country

Agreed with the developer on 2027-01-01. The last of three steps toward **uneven resources**: 20a let every resource be
traded by need, 20b gave small kingdoms something to live by, and 20c shows the player what that means for the country
they pick.

## Why

The developer wants the kingdom a player picks to be a difficulty of its own, beside the difficulty setting, so that
players who like a challenge can choose a harder kingdom. Faction select has shown stars since Phase 14a, but:

- **They were drafts,** set before trade, elite armies, luxuries and middlemen existed.
- **They rate factions, not countries.** All 12 Kush kingdoms share three stars, though Shvetapur has 8 provinces and
  some ore of its own, and Gorvana has 4 and none.
- **They don't say why.** A player can't tell what makes a country hard.

## Goals

- **Each playable country has its own stars, 1 to 3,** for how hard its *start* is: land, resources, neighbours and
  friends (the developer).
- **Faction select lists the reasons,** worked out from the country's real start (the developer).

## Non-goals

- Rating how hard the *goal* is. The goal keeps its own line.
- Changing any country's start, the five difficulty levels, or the AI.
- Showing stars on the map, or sorting or filtering countries by them.
- Keeping the measuring script in the project, or adding a soak check for the ratings.

## Anti-goals

- **A reason that isn't true in the world the player is about to start.**
- **A wall of text.** Each reason is one short line.

## Approaches

1. **Stars set by hand, reasons worked out by the game: chosen by the developer.** The developer controls each rating,
   and the reasons can't go out of date. A large balance change can leave a rating outdated, so the ratings should be
   measured again after one.
2. **Everything from a formula.** Nothing to keep up by hand, but the start's figures miss too much: Leon starts large
   and with plenty of ore, yet lost half its land or more in 52% of the worlds measured.
3. **Everything written by hand.** The richest text, but 17 descriptions to write, translate and correct whenever the
   map or economy changes.

## The ratings

Approved by the developer on 2027-01-01.

| Stars | Countries | Rule |
|---|---|---|
| ★☆☆ | Seirone, Shvetapur, Kanthira | It mines a good share of its own ore and rarely loses much land |
| ★★☆ | Muberk, Mercia, Himesh, Madhyavar, Ambaral, Tavrakand, Paschimar | Everyone else |
| ★★★ | Aidmir, Leon, Rajavanti, Gorvana, Devakshi, Dakshavan, Taluvar | It lost half its land or more in over 15% of worlds |

They come from 42 worlds of 20 years on `master` at `5054a68`, with the AI playing every country:

| Country | Provinces at the start | After 20 years (median) | Lost any land | Lost half or more | Grew |
|---|---|---|---|---|---|
| Seirone | 10 | 15 | 12% | 2% | 81% |
| Aidmir | 54 | 37 | 90% | 17% | 2% |
| Leon | 32 | 16 | 98% | 52% | 0% |
| Mercia | 4 | 4 | 33% | 14% | 29% |
| Muberk | 39 | 39 | 43% | 0% | 48% |
| Tavrakand | 5 | 5 | 38% | 5% | 21% |
| Himesh | 7 | 7 | 31% | 0% | 40% |
| Shvetapur | 8 | 8 | 19% | 0% | 45% |
| Ambaral | 7 | 7 | 31% | 2% | 12% |
| Kanthira | 5 | 5 | 33% | 0% | 40% |
| Madhyavar | 7 | 8 | 21% | 5% | 60% |
| Rajavanti | 4 | 3 | 64% | 36% | 17% |
| Devakshi | 3 | 3 | 40% | 19% | 14% |
| Paschimar | 6 | 5 | 52% | 14% | 26% |
| Gorvana | 4 | 3 | 52% | 36% | 24% |
| Dakshavan | 5 | 4 | 60% | 17% | 21% |
| Taluvar | 5 | 4.5 | 50% | 17% | 19% |

No playable country was wiped out in any world. A player doesn't play like the AI, so the figures are a guide. Mercia
and Paschimar sit one world below the ★★★ line; Aidmir, Dakshavan and Taluvar sit just above it.

## What the player sees

In faction select's summary, above the goal, the stars and then the reasons: what makes the start harder (−)
first, then what makes it easier (+).

```
Leon                                         Gorvana
Ruler: ...                                   Ruler: ...
Mechanic: Bond with Colonies                 Mechanic: Caste rigidity

How hard the start is: ★★★                   How hard the start is: ★★★
 − May break away: 16 provinces               − Small: 4 provinces
 − Unfriendly: Muberk, Mercia                 − No ore of its own
 − Worse trade terms, except with friends     + Grows more food than it eats
 − Grows less food than it eats               + Luxuries of its own: dyes, exotic animals
 + Large: 32 provinces
 + Mines all the ore it uses
 + Luxuries of its own: silver, coffee,
   chocolate

Goal: ...                                    Goal: ...
```

"Difficulty to play" becomes "How hard the start is", so it can't be taken for the difficulty setting below it.

## The reasons

Each is worked out from the world Play will start, for the chosen country. They show in this order, and one that
doesn't hold is left out.

| | Reason | Shown when |
|---|---|---|
| − | Small: *n* provinces | It has 5 provinces or fewer |
| − | May break away: *n* provinces | Its faction's mechanic can make provinces rise and leave: Aidmir's conquered regions (Legitimacy) and Leon's colonies (the bond). *n* counts the provinces the mechanic covers |
| − | Unfriendly: *names* | Countries with land whose relationship with it is below 40 |
| − | Stronger neighbour: *names* | Countries on its land border with at least twice its soldiers, unless friendly |
| − | Worse trade terms, except with friends | It is large by the trade rules (25 provinces or more) |
| − | No ore of its own | It mines no minerals |
| − | Mines *n*% of the ore it uses | It mines some, but less than it uses |
| − | Grows less food than it eats | In a normal harvest, it grows less than 100% of what it eats |
| + | Large: *n* provinces | It is large by the trade rules |
| + | No land neighbours | No other country's land touches its own |
| + | Friendly neighbours: *names* | Countries on its land border that are friendly |
| + | Mines all the ore it uses | It mines at least what it uses, and mines some |
| + | Grows more food than it eats | In a normal harvest, it grows at least 110% of what it eats |
| + | Luxuries of its own: *kinds* | Its provinces have luxuries of their own |

- **Friendly** means a relationship of 60 or more, the trade rules' own limit (`large.friendlyFrom`).
- **Names:** at most three, then "and *n* more". Countries on the land border come first, then the ones with more
  provinces.
- **A normal harvest,** not the one rolled for the first year, because one poor year isn't how hard a start is.
- **Ore use** is what its workshops and guilds would use at full work on the first day. Seirone starts with neither, so
  it mines all it uses.

## Data

- **Stars move from the faction's goal to the scenario:** `stars` in `scenarios/149/scenario.json`, by country, because
  another scenario would start the same country differently. `goal.stars` in `common/factions.json` goes away.
- Loading reports a playable country with no stars, stars for an unknown country or one that can't be played, and
  stars other than 1, 2 or 3.
- **The reasons' limits** (5 provinces, 40 relationship, twice the soldiers, 110% food, three names) go in
  `common/difficulty.json`. The large country and friendly limits stay in `common/trade.json`.

## Left to the builder

- The names of files and functions. The reasons are worked out in `src/sim/`, and their text in `src/ui/`.
- The final wording of each line, through localization keys.
- The colours of − and +. The sign itself must carry the meaning, so it reads without colour.

## Testing

- Each reason: a country where it shows and one where it doesn't, at its limit and one step past it.
- Names: border countries first, three at most, then the count.
- The harvest rolled for the first year doesn't change the reasons.
- The base pack: the 17 ratings above; and the reasons of Leon, Gorvana, Mercia and Seirone, as this spec has them.
- Each loading problem above.
- E2E: choosing another Kush kingdom changes the stars and reasons. In the smallest window the game allows, the summary
  scrolls and Play can be reached.

## Docs and wiki

- [Factions](../../design/02-factions.md): the stars leave the goals' table and get their own, by country, with the rule
  and how they were measured.
- [UI and Controls](../../design/17-ui-controls.md): faction select's summary.
- [Overview](../../design/00-overview.md): the second kind of difficulty.
- [Roadmap](../../design/roadmap.md): 20c built, which completes Phase 20.
- Wiki: the **Difficulty** article explains the stars and the reasons; **The end of a campaign** no longer says the
  goal has stars.
