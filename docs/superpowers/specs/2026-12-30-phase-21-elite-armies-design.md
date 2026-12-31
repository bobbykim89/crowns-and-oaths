# Phase 21: rich countries field better armies

Agreed with the developer on 2026-12-30, after Phase 20a; approved and built on 2026-12-31. It comes **before Phase 20b**, because who has what, and who
deals with whom, can only be balanced once each country's army reflects its wealth.

## Why

- The developer, play-testing as Seirone, saw every AI country but Muberk train only light infantry. In that save the
  AI countries hold 620 light infantry regiments, 3 Imperial Knights and 1 regiment of cataphracts.
- The AI always picks the unit with the most attack and defense for its gold. Light infantry gives 0.50 a gold,
  Legionaries 0.40, cataphracts 0.30, so a rich country buys the same troops as a poor one. Muberk has no light
  infantry and picks Legionaries.
- Phase 20a's trade makes the Steppe rich: on average 34k gold in year 40 over seeds 1 to 10, and over 60k in three of
  them. It has nothing to spend it on. In peace an AI arms only to match its strongest rival, and the Steppe has none,
  so in those three seeds it still has 8 regiments of spearmen.

## Goals

- **A country that can afford elite units trains them** (the developer).
- **A rich country's gold becomes an army,** so gold keeps mattering.
- **A poor country keeps buying the most strength for its gold.**

## Non-goals

- Changing any unit's stats, cost or upkeep, or which units a country may train.
- Mixed armies: weighing terrain, matchups or auxiliaries. The AI still judges a unit by its attack and defense alone.
- Making rich countries more warlike. The Steppe, the Black Forest and the archipelago natives still never declare war.
- Emptying every treasury. A country with a small army and no better unit to train, such as the archipelago natives,
  still saves.
- The stockpiles of equipment, minerals and coal, and prices at their limits: Phase 20b.

## Anti-goals

- **An arms race without end.** Two rich neighbors must settle, not outbid each other forever.
- **Hollow armies.** Swapping regiments must never leave a country weak while the new ones train.
- **Spending into debt,** then disbanding what was just raised.
- **Relaxing an existing soak check to make this pass.** If one fails, stop and ask the developer.

## Constraints

- The rules in AGENTS.md: a headless `src/sim`, no `Math.random`, tuning values as JSON checked by Zod, each test
  watched failing first.
- No new save fields: whether a country is rich is read from its treasury each month.
- The yearly speed tests stay within their limits.

## Approaches

- **Chosen: elite units, swaps, and a bigger peacetime army, all only while rich.** Measured below.
- **Not chosen: elite units only.** The AI picks better recruits but never needs any: with no rival, the Steppe had
  the same 8 spearmen for 30 years in two of the three seeds tried.
- **Not chosen: weighing upkeep, manpower and supply into one score for every country.** It would need no notion of
  rich, but it changes what poor countries buy too, and each weight would need its own tuning.

## The rules

All of this is the AI's monthly recruiting (`recruitMoves` in `src/sim/ai-armies.ts`). The player's own country is
unchanged.

**Rich.** A country is rich while its gold is above `idleGold.months` (24) of its monthly bills. That is the line
above which it already draws gold down for its army, so no new number is needed. Buying and keeping better units raises
its bills and lowers its gold, so it stops being rich before the gold runs out. (Built: its army counts at no less than
its usual share of its income, or a country that just lost its army would have almost no bills and count as rich.)

**1. Better units.** While rich, it picks the **best** unit it may recruit instead of the best value: the most attack
and defense, and on a tie the dearer one. So the Black Forest trains Forest Rangers rather than spearmen, which have
the same attack and defense but no bonus in forest. If it can't keep up the best one's upkeep, equipment or reserve, it takes
the next, as today. Seirone passes over Battle Engines while its coal is short.

**2. A bigger army in peace.** While rich, it recruits up to the strength of its **strongest land neighbor**, rival or
not, where that is more than it would arm to today, and never past it. Two rich neighbors then match each other and
stop. (Built: were each to go even one regiment past the other, neighbors with different units would arm until
supply stopped them.)

**3. Swaps.** While rich, in peace, with nothing else to recruit, it replaces one regiment a
month at most:

- it disbands its weakest regiment that is worse than its best unit, then recruits that unit, both or neither. The
  old regiment's men come back first, so a small country with no men to spare can still swap;
- never while a **tenth** of its regiments (at least one) are already in training, so few are missing at a time;
- never a mercenary, nor a regiment in a battle or outside its own land;
- only while the new unit fits its army budget, its equipment supply and its gold reserve, as for any recruit.

A swap keeps the number of regiments and makes the army stronger, so a rich neighbor may recruit to match. That ends
once both have only their best units.

**When it stops being rich** it keeps its army and goes back to buying the best value. Only the existing crisis rule disbands
regiments, when upkeep passes its budget and its gold no longer covers six months of it.

## What it does

Measured on the finished code, every country played by the AI, seeds 1 to 20, year 40, on average. (Ten seeds swing too
much to judge by: Leon was 10% smaller over seeds 1 to 10 and 30% bigger over seeds 11 to 20.)

| | Phase 20a | With this phase |
|---|---|---|
| The Steppe's gold | 40k | 15k |
| All countries' gold | 84k | 40k |
| Regiments of heavy infantry or cavalry, all countries | 44 | 131 |

- **The Steppe** fields 26 to 102 cataphracts in 19 of the 20 seeds, where it had none. In seed 2 it is poor, and
  keeps 72 spearmen beside 5 cataphracts.
- **Hoarding shrinks but doesn't end:** in five seeds the Steppe still holds 25k to 49k.
- **Others that gain:** Shvetapur and Ambaral (war elephants) and the Black Forest (Forest Rangers).
- **Countries that stay poor stay as they are:** Aidmir's army is still mostly footmen.
- **The map stays balanced.** Provinces in year 40:

| | Leon | Mercia | Seirone | Aidmir | Muberk | The Steppe |
|---|---|---|---|---|---|---|
| Phase 20a | 11.2 | 3.1 | 12.8 | 42.4 | 46.3 | 14.0 |
| With this phase | 12.3 | 3.3 | 17.8 | 40.8 | 42.7 | 14.2 |

  Limiting rule 2 to countries that never declare war was tried and dropped: more seeds failed a soak check.

## Proof

**Changed while building** (the developer, 2026-12-31): the soak runs ten seeds instead of three. Checks on the world's
balance, the new one included, pass in at least 8 of them; checks that catch a bug pass in all. The minerals routes
bring are averaged over the seeds, with at least a quarter in each. The rest of this section is as first agreed.

- **Unit tests** for each rule: the best unit while rich and the best value otherwise; the tie; the fallback when the best
  is out of reach; the neighbor's strength as the goal; the swap's pair, its tenth and what it never touches; Battle
  Engines passed over while coal is short; two rich neighbors reaching a standstill.
- **The soak** (50 years, seeds 1–3) passes with every existing check, and gains one (my target): in year 40 the Steppe
  has at least **20** regiments of cataphracts in every seed.
- **Seeds 1 to 10,** 40 years, before and after, measured once for this phase and not kept in the soak (my targets):
  - the Steppe's gold is on average **less than half** of today's;
  - Leon and Mercia each hold on average at least **90%** of the provinces they hold today.
- **Printed by the soak, before and after:** each country's army by unit, gold and provinces in years 20 and 40.
- **The developer's save,** ten years on: what the rich countries field, against today.

## Texts

The wiki's "The AI" article and design docs 10 and 16 say how a rich country arms. The roadmap gains Phase 21, before
20b.

## Left to the builder

- Where the new code sits, and how the soak prints it.
- `swapSharePercent` (10) as a new value under `ai.json`, tuned within what the soak shows, each change recorded.
