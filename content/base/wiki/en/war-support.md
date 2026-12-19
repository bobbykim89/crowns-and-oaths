---
title: War support
topic: army
order: 8
keywords: war support, support, war fatigue, fatigue, capitulate, capitulation, exhaustion, casualties, occupation, 0, separate peace
---

War support is how long a country's people will bear a war, from 0 to 100. Every country starts the game at 100.
It wears down while the country is at war, one value for all its wars. The war-points box under the date, the
Military panel's war list (each side's leader) and the [peace](wiki:peace) dialog (the enemy leader's) show
it. Its tooltip in the Military panel lists last month's changes by cause.

## At war

On each 1st, a country at war changes by:

- **Time:** −0.5.
- **Casualties:** −1 for each 1% of its manpower (the most it can hold) lost the month before, in battle or
  to attrition (see [Supply and attrition](wiki:supply-and-attrition)).
- **Occupation:** −0.1 for each 1% of its own land, by [war points](wiki:war-points) weight, that enemies hold,
  and −0.2 for each 1% above half. So 30% held is −3, and 70% held is −9.
- **Winning:** while its side holds +25 war points or more in every war it fights, each loss above is halved.
- **Battles:** +1 for each land or naval battle it won that month, −1 for each it lost.

## War fatigue

When a country's last war ends, by a peace, a separate peace or a capitulation, its support is back at **100**
at once. What it had lost becomes **war fatigue**: a country that ends its wars at 40 has 60 fatigue, added to
any it still has, at most 100. Each point of fatigue costs **−0.2** to the
[stability](wiki:stability) target and **−0.2%** tax, so 60 fatigue is −12 and −12%. Fatigue fades by **5** on
each 1st, at war or at peace; the tooltips name it as War fatigue. It doesn't lower the support of a new war.

## Low support

When the enemy leader's support is **50** or lower, you may ask for provinces and terms whatever the war points.
Low support also makes them readier to accept: **Their war support is low** adds (100 − their support) ÷ 4 to
their answer. At 20 it adds +20.

## At 0

- **A war leader at 0 capitulates.** The other side's leader makes peace as if it held 100 war points. If you
  are the winner, the peace dialog opens with 100 points to spend and stays open until you send an offer, which
  is accepted. If you are the loser, a notice names the winner's terms and the peace is made.
- **An ally at 0** leaves the war by a separate peace with no terms (see
  [Wars between nations](wiki:wars-between-nations)).
- **Both leaders at 0** on the same 1st end the war in a peace with no terms.
