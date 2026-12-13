---
title: Legitimacy
topic: government
order: 15
keywords: legitimacy, aidmir, region, regions, suppression, suppress, garrison, slave rebellion, pardon, eccitia, legionaries, free aravell, free midland
---

Aidmir rules its conquests by force, and they know it. **Legitimacy** is Aidmir's
[faction meter](wiki:faction-meters), kept **per region**: one value, 0 to 100, for each region where you own
provinces, except your homeland, where the freemen rule. Every region starts at 60, Aidmirian Eccitia at 55.
A region you take later starts at 30 on the next 1st. Lose the last province of a region and its legitimacy is
gone; retake it and it starts again at 30.

The top bar shows your lowest region, and the Faction panel ({key:panel.faction}) every region with its
value, its band and what moves it. The Legitimacy map mode ({key:mapMode.legitimacy}) colors each of your
provinces by its region's legitimacy, and the province panel shows it.

## Bands

| Legitimacy | Band       | Effects                                                         |
| ---------- | ---------- | --------------------------------------------------------------- |
| 0–19       | Rebellious | Each province's monthly [revolt](wiki:revolts) risk +10% to +0% |
| 20–49      | Restless   | None                                                            |
| 50–100     | Loyal      | None                                                            |

## What moves it

On the 1st of each month each region:

- loses **0.5** (drift), and 0.5 more while more than 40% of its people are [slaves](wiki:slaves);
- gains **2** while one of your armies stands in it, idle and ashore, with no Slave Infantry: the army is
  **suppressing** it, and that month 1% of its soldiers and 1% of the region's slaves die. An army with even
  one Slave Infantry regiment doesn't suppress; the Faction panel's region row says so.

Raising Slave Infantry in a region costs 2 there. Aidmir's [events](wiki:events) move it too: pardons raise
it, and your neighbors' agents and patrols wear it down.

## The slave rebellion

When a region's legitimacy reaches **0** its slaves rise: a [great revolt](wiki:great-revolts) of all your
provinces there. It breaks away after **1 month**, unless one of your armies is in the region by then; it
then waits the usual 6 months to be beaten. Aravell breaks away as **Free Aravell**, the Midland as **Free
Midland**, Aidmirian Eccitia goes back to Eccitia, the Free Tribes, and the Great Desert to no one. Beat
it and the region's legitimacy returns to 30.

## Eccitia's loyalty

The **Eccitian Legionaries** ([mercenaries](wiki:mercenaries)) can only be hired while Aidmirian Eccitia's
legitimacy is 50 or more.
