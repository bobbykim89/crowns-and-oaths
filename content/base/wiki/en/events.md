---
title: Events
topic: government
order: 6
keywords: event, events, pop-up, popup, dilemma, choice, option, famine, plague, unrest, gamble, odds, modifier, notice, coronation, marriage, pirate invasion, pirates, task, tasks, deadline, yearly, drag, news card
---

Every few months something happens in your country: a famine, a plague, nobles who won't pay, a merchant
with a gift. Each event asks you to choose, and most choices cost something. Some have no good answer.

## The pop-up

An event opens a pop-up over the map. Under each option, one line per effect gives its real amounts, so you
know what you are paying before you choose. An option you can't pay is greyed, and its tooltip says why;
every event has at least one option you can always take. Drag a pop-up by its title to see the map behind it;
the next one opens in the middle again.

While an event waits, **the clock stops**: the speed shows paused and {key:speed.pause} does nothing until
you answer. The pop-up doesn't block anything else, so you can move the map, open panels and read the wiki
while you decide. A province event's title selects its province on the map. When two events come at once,
they wait their turn, oldest first.

## What things cost

Gold is counted in **months of tax**: last month's tax before corruption (before your first month ends, a
full month at today's rate), and never less than 10 gold. A choice weighs the same for a small country as for a large one.
Food is counted in days of eating, for the province or the whole country.

## What events do

- **Gold and food** are paid or received at once. The top bar's tooltips show them as an Events line.
- **Stability** changes come on the next 1st, with the month's other sudden changes (see
  [Stability](wiki:stability)).
- **Population** grows or shrinks at once in the event's province.
- **Timed changes** last for some months: to the stability target, a province's local stability, tax,
  farming or corruption. They show in the tooltips of the numbers they change, with the months left, and end
  on the first 1st after their time is up. A second one from the same event replaces the first; they don't
  add up.
- **A revolt** makes a province rise at once, and takes 20 from its local stability for 6 months; it lasts
  at least until those months are over, however settled the province is (see [Revolts](wiki:revolts)). A country-wide event names the province most likely to rise before you choose.
- **A plague** may spread to another of your provinces in the same region a month later. Each level of
  infrastructure above 1 lowers the chance, and a patrol office halves it. An infirmary halves the deaths a
  plague takes in its province (see [Buildings](wiki:buildings)).
- **Goods** are paid or received at once, like gold; an option that asks for more than you have is greyed.
- **Relations** may change with one country, or between every pair of [federation](wiki:federation) members.
  A council may sign a **treaty** between every pair of members that doesn't already hold one, at no cost.
- **A region's provinces** may take a timed change to their local stability, even another country's; your
  conquests in a region may core sooner, or your provinces there core at once (see [Cores](wiki:cores)).
- **A meter** may move, or drift faster or slower from then on (see [Faction meters](wiki:faction-meters)).
- **The tax level** may step down (see [Tax level](wiki:tax-level)), and **an advisor** may leave (see
  [Advisors](wiki:advisors)).

## Gambles

Some options are a gamble: "3 in 5: Stability +3 on the 1st", "2 in 5: Koskenmaa rises in revolt". The
lines give the odds and what each outcome does. After you choose, a second pop-up tells you how it went.

## Pirate invasion

On one of your shore provinces, pirates may land. The one option, **To arms!**, shows the odds: each
protection gives 30% to repel them (a fortress there, one of your armies there, and your
[naval dominance](wiki:naval-dominance) of 50 or more in a zone it touches). Repelled, they take nothing;
otherwise they take a month of tax, 30 days of the province's food and 3% of its people. See
[Pirates](wiki:pirates).

## The royal family

Some pop-ups come from your family rather than at random: a **marriage offer** to a single ruler, and the
heir's **nature showing** at 13 (see [Rulers and traits](wiki:rulers-and-traits) and [Plots](wiki:plots)).
A birth, a death, a coronation, a succession crisis or a plot's result pops up as a **notice** with one
button. Notices hold the clock too, until you have read them.

News from abroad that only touches you, such as a war between your neighbour and a far-off country, comes as a
**news card** at the lower right instead: it doesn't stop the clock and closes by itself after 10 seconds (see
[Panels and the game menu](wiki:panels-and-menu)). News that names you is still a notice.

## Tasks

Some answers set you a **task**: something to do before a deadline, such as holding the seas off a coast or
marching an army into another country's land. The pop-up's line says so: "Starts a task: Pirate problems (12
months)". Open tasks are listed under **Ongoing** in the Decisions panel ({key:panel.decisions}), with what each
needs and the months left. Meet one in
time and its reward comes at once, with a notice; when the deadline passes unmet, its failure comes instead.
A task that asks only for time is met when the months run out.

## Yearly events

A few events come **once a year**, on a day of the year chosen by chance, when you can take them that day:
a council that meets every year, for example. If one can't happen on its day, it waits for next year's.

## Other countries

Every country meets events, not only yours. Other rulers choose at once, without a pop-up: they take the
usual answer, or the first one they can pay.
