---
title: War support
topic: army
order: 8
keywords: war support, support, capitulate, capitulation, exhaustion, casualties, occupation, 0, separate peace
---

War support is how long a country's people will bear a war, from 0 to 100. Every country starts the game at 100.
It wears down while the country is at war and comes back at peace. The war-points box under the date, the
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

Support carries over from one war to the next: a country that ends a war at 40 and starts another a month later
starts it at 45.

## At peace

On each 1st, a country at peace gains **+5**, up to 100.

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
