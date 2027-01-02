# Phase 22: an AI that spends by its aims

Asked for by the developer on 2027-01-01, after play-testing Leon: Muberk and Seirone had no army and did nothing. The
developer chose **priorities by stage** over only changing the import budgets.

## Why

In the developer's save (8 December 164) Muberk earned 128 gold in tax last month and lost 104 on trade. It had no gold,
no standing army, and an army budget of 1.9. Seirone was the same: 61 in tax, 39 lost on trade, no army. Three causes:

1. **Stages don't touch money.** Muberk was in Repair for the whole game, yet from January 162 to December 164 it
   finished no building. A stage only changes friends, rivals, whom to attack and how event choices are weighed.
2. **Imports can take everything.** Ore, goods and coal may cost 50% of a month's tax and luxuries another 50%. Much of
   the ore goes into equipment nobody uses: Muberk holds 71,000.
3. **Nothing limits the fees for opening routes.** In one trial Muberk paid 832 gold in fees in 30 months, and 73 for
   its regiments.

It isn't only this save: in ten AI-only worlds of 20 years, Muberk and Seirone each went over a year without an army in
4 of the 10.

## Goals

- **A country's stage decides where its money and attention go.** Muberk in Repair builds, trades and makes peace; in
  Expand it arms and looks outward (the developer).
- **Priorities shift with the situation:** war, a stronger rival, unhappy people.
- **Every stage leads somewhere.** A country that repairs itself moves on.
- **The player can see it** in the country's aims.

## Non-goals

- New stages, or new factions' stages. Countries without stages use one balanced set of priorities.
- Changing prices, what people need, or anything the player may do.
- Changing how the AI picks the best building, route or regiment within an area.

## Approaches

1. **Priorities by stage, adjusted each month: chosen by the developer.** Each stage has shares that are data, so they
   can be tuned for one country. It is easy to see why a country acts as it does.
2. **Every purchase compared on one scale.** The most flexible, but the hardest to balance or explain.
3. **Shared moods for every country,** chosen only by its situation. Simple, but Muberk, Leon and Mercia would start to
   feel alike.

## The rules

They apply to AI countries only.

**1. Four areas share the income.** Once a month a country takes its **free income**: last month's income, with what it
paid for imports added back, less the bills it can't avoid (buildings, advisors, cargo ships, reparations paid). It
splits that between army, navy, building and trade by its priorities.

**2. Each area has its own savings.** What an area doesn't spend stays saved for it, and no other area may use it. So
recruits can't spend the gold for a workshop, and a new route can't spend the gold for recruits.

| Area | Pays for | Saves up to |
|---|---|---|
| Army | regiments, commanders, recruiting | 300 |
| Navy | warships, admirals, shipbuilding, repairs | 300 |
| Building | buildings and infrastructure | 400 |
| Trade | ore, goods, coal and luxuries bought abroad, and fees for opening routes | 250 |

- **Imports may use all of trade's savings,** not only the month's share. They stop for the month once they have cost that.
- **A route that earns is an investment.** The fee for a route that sells, a middleman route or a domestic route comes
  from trade's savings first, then from building's. A route that buys has only trade's.
- **Elite units with full army savings.** A country whose army savings are full counts as rich, and trains its best units
  (Phase 21). Today that takes two years of bills in the treasury, which a country that spends its income never has.

- Gold past these limits is free for any area, so money one area can't use goes to the others.
- The savings replace the army's 40% and 60% shares, the navy's share and the two 50% import budgets. Building and
  recruiting no longer wait for six months of expenses in the treasury.
- When the treasury holds less than the savings add up to, all four shrink in proportion.
- Food and equipment bought in a crisis may use any savings.
- Savings are kept in the save file. An older save starts by splitting its treasury by the priorities.

**3. Each stage has priorities.** These are the trial's shares of free income, in percent:

| Country | Stage | Army | Navy | Building | Trade |
|---|---|---|---|---|---|
| Muberk | Repair | 25 | 5 | 45 | 25 |
| | Expand | 50 | 10 | 20 | 20 |
| Seirone | Dominate | 30 | 5 | 40 | 25 |
| | Reclaim | 50 | 5 | 20 | 25 |
| | Restored | 45 | 10 | 25 | 20 |
| Aidmir | Hold | 35 | 5 | 40 | 20 |
| | Push outward | 55 | 5 | 20 | 20 |
| Leon | Guard | 30 | 15 | 35 | 20 |
| | Strike back | 40 | 20 | 20 | 20 |
| Mercia | Raider | 30 | 20 | 25 | 25 |
| | Opportunist | 40 | 20 | 20 | 20 |
| Federation members | Defensive | 30 | 5 | 40 | 25 |
| | Assertive | 45 | 5 | 25 | 25 |
| Kush kingdoms | By temperament | 35 | 5 | 35 | 25 |
| | Unifier | 50 | 5 | 25 | 20 |
| Countries without stages | | 35 | 5 | 35 | 25 |

**4. The situation shifts them,** checked each month:

- **At war:** half of building's share and half of trade's go to the army.
- **Threatened** (at peace, and under half as strong as the strongest rival it arms against): a third of building's
  share goes to the army.
- **Unhappy** (its people got under 75% of the luxuries they wanted last month): a third of building's share goes to
  trade. War and threat come first. The first draft waited for stability below 40 and under half the luxuries, which
  left small kingdoms with no one to sell luxuries to.

**5. A stage that attacks no one makes friends.** Muberk's Repair joins Seirone's Dominate and the Federation's
Defensive in starting no wars. In such a stage a country:

- seeks a non-aggression pact with every land neighbour it isn't at war with, rivals included;
- once its friends are content, improves its relationship with neighbours and trade partners up to 60. That is also where
  large countries such as Muberk stop paying 25% more.

**6. Repair ends when the country is rebuilt.** Repair now asks for six months of army upkeep in gold, which a country
that spends its income never has. Instead it asks for an average of **2.5 buildings and infrastructure levels a
province**. Muberk has about 1.6 in the save. Its stability and balance of power conditions stay, and all must still hold
for 24 months. The ways back to Repair stay: a lost war, or stability below 20.

**7. Nothing made that nobody uses.**

- When the AI weighs buying ore or building a workshop, equipment it doesn't want counts only if one of its own routes
  sold some abroad last month.
- A workshop or guild counts on ore from a new route only if trade's savings can pay for one more merchant's worth.
- No new guild for luxuries to sell abroad while the country has luxuries of its own left unsold.

**8. The player sees it.** The description shown on a country's aims, and the wiki's articles on AI aims and the AI, say
what each stage puts first: "Repairing: building up its towns and trade, and keeping the peace".

**9. No army or advisor it can't afford.**

- **Advisors:** when their wages pass 33% of last month's income after the other bills, the costliest goes, one a month,
  while the gold can't carry six months of their pay. None is hired whose wage would take them past 25%. Both keep the
  same post from being filled and emptied over and over (the developer asked for that fix on 2027-01-02; 25% alone didn't
  bring it). In the trial a Mercia that had lost half its land paid 6 of its 7 gold a month
  to one advisor, and had no army for eight years.
- **No income, no army budget:** a country where no province earns, all its land being in revolt, budgets nothing for its
  army. Until now it went by last month's income and kept paying for a month.

## What the first trial showed

I tried rules 1 to 7 as first written, without the unhappy rule, in a throwaway copy: the same ten
AI-only worlds of 20 years before and after. Muberk's rows by stage come from 6 worlds before and 5 after.

| Average | Now | Trial |
|---|---|---|
| Muberk's regiments: in Repair / in Expand | 19 / 18 | 41 / 68 |
| Muberk's building, gold a month: Repair / Expand | 7 / 2 | 49 / 33 |
| Muberk's army and recruiting, gold a month: Repair / Expand | 28 / 29 | 50 / 100 |
| Worlds where Muberk reached Expand | 4 of 10 | 10 of 10 |
| Seirone's regiments | 10 | 28 |
| Aidmir's regiments | 29 | 79 |
| Worlds where Muberk / Seirone had no army for over a year | 4 / 4 | 0 / 0 |
| Buildings added in the world | 445 | 730 |
| **Wars in the world** | **41** | **28** |
| **Small kingdoms' trade, gold a month (years 11–20)** | **+1.3** | **−1.7** |

**In the developer's save** Muberk has no regiments after three years as the game is now. In the trial it loses five
provinces to Aidmir in the peace, then has 7 regiments after one year, 20 after three and 28 after five.

## What tuning changed

The first trial missed two targets: small kingdoms lost money on trade, and wars fell by a third. The shares stayed as
they are in rule 3. What fixed both was the later rules: routes that earn paid from building's savings, imports paid from
all of trade's savings, a wider unhappy rule, nothing made that nobody uses, and the limit on advisors. The final trial
has rules 1 to 4, 6, 7 and 9:

| Average of AI-only worlds, 20 years | Now (20 worlds) | Final trial (40 worlds) |
|---|---|---|
| Small kingdoms' trade, gold a month (years 11–20) | +1.14 ± 0.77 | +0.53 ± 0.32 |
| Wars in the world | 39.1 ± 1.5 | 33.7 ± 1.1 |
| Buildings added in the world | 450 | 596 |
| Worlds where Muberk / Seirone / Aidmir had no army for over a year | 10 / 7 / 4 of 20 | 0 / 0 / 0 of 40 |
| The same for Leon / Mercia | 5 / 1 of 20 | 2 / 2 of 40 |
| Worlds where Muberk reached Expand | 7 of 20 | 39 of 40 |

- **In the developer's save** Muberk has 6, 21, 15, 24 and 29 regiments after one to five years.
- **The soak** passes but for the two checks below. Small kingdoms used to buy minerals for equipment nobody used, and
  that made the Steppe rich: both figures came from that waste.
- **Giving the rules to the great powers only** was tried too: small kingdoms then lost about 3.8 gold a month, because
  the great powers stopped buying their luxuries.
- **The second PR will have fewer wars:** an earlier trial with its peace rules had 30.3, a little under the target of
  31, so it may need tuning of its own.

### As built (first PR)

| Average of 40 AI-only worlds, 20 years | Final trial | As built |
|---|---|---|
| Small kingdoms' trade, gold a month (years 11–20) | +0.53 ± 0.32 | +0.74 ± 0.26 |
| Wars in the world | 33.7 ± 1.1 | 34.2 ± 1.3 |
| Buildings added in the world | 596 | 605 |
| Worlds where Muberk / Seirone / Aidmir had no army for over a year | 0 / 0 / 0 | 0 / 0 / 0 |
| The same for Leon / Mercia | 2 / 2 | 1 / 1 |
| Worlds where Muberk reached Expand | 39 | 40 |

In the developer's save Muberk has 6, 15, 21, 24 and 22 regiments after one to five years, and Seirone
6, 15, 20, 20 and 10.

## Checks

- **Unit tests** for each rule, including: each area spending only its own savings, each shift, debt, a country's first
  month, an older save, and the player unaffected.
- **New soak checks,** each in at least 8 of 10 worlds over the first 20 years: Seirone, Aidmir, Leon and Muberk each go
  without an army for at most 12 months; and Muberk reaches Expand. Mercia is held to the first too, since rule 9.
- **Two existing soak checks change,** approved by the developer on 2027-01-01. Routes bring countries without mines at
  least 10% of the minerals they use on average, with no minimum for a world (it was 33%, and 25% in each). The Steppe
  has at least 8 regiments of cataphracts in year 40 (it was 20), as the median of the ten worlds (since 2027-01-02,
  approved by the developer: single worlds range from 3 to 57). Every other check stays; if one fails, the developer
  decides.
- **40 worlds** on the figures above, with small kingdoms' trade at 0 or more and at least 31 wars. 20 are too few: their
  average for trade moves by about half a gold.
- **The difficulty stars** measured again over 42 worlds, as Phase 20c asks after a large balance change. No star changes
  without the developer's approval.
- **The developer's save** replayed at the end.

## Two PRs

1. **Money:** rules 1 to 4, 6, 7 and 9, with the tuning and new soak checks.
2. **Peace and aims:** rule 5, rule 8 and the difficulty stars.

Each updates [AI](../../design/16-ai.md), [Trade](../../design/09-trade.md), the wiki and the
[roadmap](../../design/roadmap.md) for what it changes.

## Left to the builder

- Where the savings live in the state, and how they follow what was spent since the last think.
