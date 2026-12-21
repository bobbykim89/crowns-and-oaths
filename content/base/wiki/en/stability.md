---
title: Stability
topic: government
order: 1
keywords: stability, unrest, order, target, happiness, mood, local stability, modifier, happy, unhappy, contentment
---

Stability, from 0 to 100, is how settled your country is. It shows in the top bar; hover it to see where it
is heading and why.

## Where it is heading

Stability always moves toward a **target**. The target starts at 50, and how you run the country moves it:

| Cause             | Change to the target                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------ |
| Tax level         | Very low +20, Low +10, Moderate 0, High −10, Very high −20                                             |
| Happy people      | Up to +10, for the share of those who can be happy who are                                             |
| Unhappy people    | Up to −20, for the share of your people who are                                                        |
| Negative treasury | −10 while your gold is below zero                                                                      |
| Chief of interior | +2 for each star (see [Advisors](wiki:advisors))                                                       |
| The ruler         | Their trait: Pious +10, Tyrant −10… (see [Rulers and traits](wiki:rulers-and-traits)); −5 in a regency |
| Events, decisions | For some months, as each says (see [Events](wiki:events))                                              |
| Succession crisis | −20 for 24 months (see [Succession](wiki:succession))                                                  |

The tax level counts by the days you held it last month, so switching on the last day gains little (see
[Tax level](wiki:tax-level)). Happy and unhappy people count last month's needs met, each weighed by the tax
its people pay (see [Social classes](wiki:social-classes)). A month your people go short of food or goods
makes them unhappy and lowers the target: half of them unfed is −10. Luxuries bought from other countries
add variety on top (see [Luxuries](wiki:luxuries)).

On the 1st of each month stability moves **up to 2 points** toward its target.

## Sudden changes

Some things push stability at once, on the same 1st, after it moves:

- **The harvest:** on 1 January, a bountiful harvest gives +5 and a poor one −5.
- **Events:** what the month's [events](wiki:events), [plots](wiki:plots) and choice of heir gave or took.
  The tooltip shows them as they happen, before the 1st.

Stability never goes below 0 or above 100. The tooltip lists last month's change step by step.

## What it does

Every point away from 50 changes things by 0.4%: at 100, +20%; at 0, −20%.

- **Tax** from every province.
- **Everything your provinces make:** food, minerals, goods, luxuries, and what workshops use and make.
  Since building speed comes from a province's goods, low stability also slows building.
- **Corruption** goes the other way: at 100 it takes a fifth less, at 0 a fifth more.

## Local stability

Each of your provinces has its own stability: your country's, plus its own causes.

- A **patrol office** adds 20 (see [Buildings](wiki:buildings)).
- A province whose own farms fell short of what its people ate loses up to 20, for the share it fell short.
- An event may change it for some months: a revolt takes 20 for 6 months (see [Events](wiki:events)).
- A **governor's office** adds 5.
- Its people's contentment against your country's: a province whose people are happier than your country's
  as a whole gains the difference, an unhappier one loses it.

The province panel shows it; hover it for its causes. Below 30 a province may revolt (see
[Revolts](wiki:revolts)). The Stability map mode ({key:mapMode.stability}) colors your land by local
stability, red to yellow to green.
