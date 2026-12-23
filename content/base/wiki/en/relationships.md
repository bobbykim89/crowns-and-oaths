---
title: Relationships
topic: diplomacy
order: 2
keywords: relationship, relations, opinion, friendly, hostile, neutral, baseline, drift, attitude, federation, kush, map mode, insult, insulted
---

Every two countries share one **relationship**, from 0 to 100: how well they get on. It is the same from
either side. The Diplomacy panel ({key:panel.diplomacy}) shows yours with every country, in whole points.

## Where it starts

Each pair starts by how their peoples see each other in 149:

| Attitude | Start | For example                                                           |
| -------- | ----- | --------------------------------------------------------------------- |
| Friendly | 70    | The Federation's members with each other, with Leon and with the Kush |
| Neutral  | 50    | The Kush kingdoms with each other; most countries far apart           |
| Hostile  | 20    | The Federation with Aidmir, Mercia and Eccitia; Leon with Muberk      |

Inside the Northern Federation a few pairs start apart: Seirone and the Dagorians 75, Ipiron and Sarga 55
with the White Mountain, the White Mountain 60 with Seirone.

The starting attitude also counts when a country weighs your proposals (see [Treaties](wiki:treaties)).

## Drift

A relationship's **baseline** is where it started. On the 1st of each month every relationship moves 1 point
back toward its baseline, unless someone is improving or damaging it (see [Diplomacy](wiki:diplomacy)). So a
relationship you raised slowly falls back once you stop; one you damaged slowly heals.

A royal marriage raises the pair's baseline by 15 while it lasts.

## Insults

When one side improves a relationship and the other damages it, the two cancel out and the relationship stays
where it is. An **insult** breaks that. **Insult** in the Diplomacy panel:

- Costs **20** diplomatic power, and the relationship drops by **20** at once.
- For **6 months**, the country you insulted can't improve its relationship with you. Any improve it had
  running stops. You may still improve it yourself.
- You can't insult the same country again for **12 months**, so it always gets a while to make up.
- It needs no embassy, breaks no treaty and gives no claim, and you can't insult a country you are at war with.

When a country insults you, a card at the lower right says so, and Improve stays greyed until the date it
gives. The AI insults the country it means to go to war with (see [The AI](wiki:the-ai)).

## Treaties and relationships

Breaking a treaty costs 30 with the partner and 5 with every other country. A customs union breaks by itself
when the relationship falls below 50, and an embargo needs one below 30 (see [Treaties](wiki:treaties)).

## The map mode

The Relationship map mode ({key:mapMode.relationship}) colors each country by its relationship with you: red at
0, yellow at 50, green at 100. Your own land keeps your color; unowned land is grey.

## In war

When a [war](wiki:war) starts, the relationship between every pair of countries on opposite sides drops to 0. It doesn't drift, and can't be improved or damaged, until the [peace](wiki:peace).
