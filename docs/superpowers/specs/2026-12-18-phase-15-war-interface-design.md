# Phase 15: War and interface (Design)

Date: 2026-12-18. Status: awaiting the developer's approval.
Roadmap: [Phase 15](../../design/roadmap.md). Source doc: [Update 1](../../design/20-update-1.md#project-15-war-and-interface),
approved by the developer on 2026-12-18 with its (Proposed) fills. Rules it changes: [Battle and War](../../design/11-battle-and-war.md)
(war points, peace, cores, as built in Phase 9c), [AI](../../design/16-ai.md) (peace moves), [Trade](../../design/09-trade.md)
(routes), [UI and Controls](../../design/17-ui-controls.md) (notices, the province panel, map modes). Builds on the merged
Phases 1-14.

## Intent

Play-testing found wars broken: occupying all of an enemy's land doesn't end a war, a province costs one or two
points, and the score is hidden in a panel. Phase 15 makes wars end and makes their prizes matter:

- **War support** wears down over a war, faster with casualties and lost land, and a leader at 0 capitulates.
- **A province's value** follows its people, infrastructure and buildings, and taking it costs twice what holding
  it earns, so one peace takes part of an enemy, not all of it.
- **Integration** replaces the automatic core after 10 years: some years after the conquest, the owner pays gold
  and waits to make the province a core.

The rest is interface fixes from the same play-test: the war-points box, the peace dialog on the map, choosing
regiments to split, assigning commanders from the army, editing trade routes, province tabs, news from abroad
that doesn't stop the clock, and a Legitimacy map mode only for Aidmir.

## Delivery: three PRs

| PR | Branch | What it delivers | What the developer plays |
|---|---|---|---|
| **15a** | `phase-15/war-support` | **War support** and capitulation, **province value** and the peace cost, the support acceptance factor replacing weariness, the AI's peace moves, the **war-points box** | Fight a war to its end: watch support fall, see the box, force a capitulation or suffer one |
| **15b** | `phase-15/integration` | **Cores and integration**: the wait, gold and months, pausing and cancelling, the Overview button, the Economy panel's list, the AI integrating, the Exiles event | Conquer a province, wait, integrate it, and see its penalties end |
| **15c** | `phase-15/interface` | The **peace dialog on the map** and dragging, **choosing regiments to split**, the **commander list**, **editing trade routes**, **province tabs**, **news cards**, the **Legitimacy button** for Aidmir only | Play an ordinary campaign and use each fix |

Each PR goes through the usual workflow (plan, approval, build, a fresh whole-branch review, one fix pass, PR)
and is play-testable on its own. 15a comes first because it is what play-testing found broken; 15b next because
it is the other half of what a peace gives; 15c's fixes stand alone.

## Decided with the developer (2026-12-18)

The developer approved Update 1's Project 15 as written, including every (Proposed) fill. The trade routes map
mode is put off ([Open Questions](../../design/open-questions.md#7-the-trade-routes-map-mode)).

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen in Update 1)** | **War support per country**, wearing down at war and recovering at peace; capitulation at 0 | A country fighting two wars tires of both, which matches "war fatigue". One number to show and tune |
| B | War support per war | A country could fight a second war fresh while losing the first; two numbers per country in the box |
| C | No support; steeper weariness only | Simplest, but nothing forces a peace, which is the bug play-testing found |

One sensible way for the smaller choices:

- **Province weight stays the measure of both war points and peace cost.** Changing the weight keeps today's rule
  that occupying everything is 100 points; the ×2 lives only in the cost.
- **News cards are chosen by what the news is about**, not by a new kind of news: world news that doesn't name the
  player becomes a card, and everything else stays a pop-up.

## Rules: war support and peace (15a)

All numbers are tuning values in `content/base/common/military.json` under `war.support`, `war.weights` and
`war.peace`, checked by Zod.

### War support

- **One value per country**, from 0 to 100. Every country starts the game at 100. A country in two wars tires
  of both.
- **On each 1st, a country at war** changes by the sum of:
  - **time:** −0.5;
  - **casualties:** −1 per 1% of its maximum manpower lost the month before, in land battles and outside them
    (attrition), as the campaign tally counts them;
  - **occupation:** −0.1 per 1% of its own war weight held by enemies in any of its wars, and −0.2 for each 1%
    above 50% (so 30% held is −3, 70% held is −9);
  - **winning:** while it is on a side holding +25 points or more in every war it fights, each loss above is
    halved;
  - **battles:** +1 for each land or naval battle it won that month, −1 for each it lost.
- **When a country's last war ends** (a peace, a separate peace or a capitulation), its support goes back to 100
  at once, and what it had lost becomes **war fatigue**: fatigue = 100 − its support, added to any fatigue it
  still has, at most 100. (Developer's ruling, 2026-12-18: this replaced carrying support over between wars and
  the +5 a month at peace, which let a country just beaten to 0 be declared on and capitulate again with no
  fighting.)
- **War fatigue** costs **−0.2 stability target** and **−0.2% tax** per point (−20 and −20% at 100), as timed
  modifiers named "War fatigue", and fades by **5 a month** on each 1st, at war or at peace. It doesn't lower
  the support of a new war.
- Shown, rounded to a whole number, in the war-points box, the Military panel's war list (each side's leader) and
  the peace dialog (the enemy leader's). Its tooltip lists last month's changes by cause.

### Capitulation

- **A war leader at 0 capitulates.** On that 1st, after support is changed, the other side's leader makes a peace
  as if it held **100 points**:
  - an AI winner makes its usual demand (below), which the loser signs;
  - the player as winner gets the peace dialog, open with 100 points to spend; it can't be closed without sending
    an offer, which is accepted;
  - the player as loser gets a notice naming the winner's terms, with one button (Accept), and the peace is made.
  - A peace with no terms is a white peace.
- **An ally (not a leader) at 0** makes a separate white peace and leaves the war, as a separate peace does today.
- When both leaders of a war reach 0 on the same 1st, the war ends in a white peace.
- The existing capitulation at 100 war points stays: an offer costing 100 or less is accepted.

### Province value and the peace cost

- **A province's weight** (replacing the weights 1, 2 and 4):
  `population ÷ 100,000 × (1 + 0.25 × infrastructure) + 0.5 × buildings`, doubled for its owner's capital, never
  below 0.5. `buildings` counts the buildings standing in the province. The weight is kept in Fixed so its sums are
  exact.
- War points don't change their rule: a province is worth 100 × its weight ÷ its side's total weight, so occupying
  everything an enemy side owns is still exactly 100.
- **Taking a province in a peace costs twice its value** (`war.peace.provinceCostTimes`: 2). Terms cost as today.
- **Offering terms** stays open from 50 points or after a stalemate, and also opens when the enemy leader's war
  support is 50 or lower (my call: otherwise a war could wear the enemy down with no way to ask for land).

### Acceptance

- **War weariness is removed** (the `weariness` factor and its data).
- **New factor, "Their war support is low":** `(100 − the enemy leader's support) ÷ 4`, shown when above 0. At
  support 20 it adds +20.
- The other factors stay as they are.

### The AI

- The AI's **white peace after 5 years** rule is removed (`ai.peace.whiteYears`); its white peace at −50 points or
  below 20 stability stays.
- A leader demands at `demandAt` points or more as today, and also when the enemy leader's support is 50 or lower;
  its demand fills to what the enemy will sign, and the doubled province cost makes it take less.
- Followers leave a losing war as today; at 0 support they leave at once (above).

### The war-points box

- **Where:** under the date and speed controls, top right, shown while the player is at war.
- **Each line,** one per war the player fights: the enemy leader's color and name, the player's side's points
  (green above 0, red below), and both leaders' support: "Muberk · +34 · Support 72 / 45". With more than three
  wars, the three with the most points either way and "+2 more".
- **Clicking a line** opens the peace dialog for that war when the player leads their side and may offer peace,
  and the Military panel at that war otherwise.

### Wiki and docs (15a)

- A new **War support** article; the **Peace** and **War points** articles rewritten for province value, the ×2
  cost and the new factor. The base-pack test checks every link.
- [Battle and War](../../design/11-battle-and-war.md) and [AI](../../design/16-ai.md) get "As built in Phase 15a"
  sections; Update 1's (Proposed) marks on what was built are removed.

## Rules: integration (15b)

Data in `military.json` under `war.cores`, replacing `years`.

- **A core** fully belongs to its owner: every starting province, a settled colony, a province returned to the
  country it was taken from, the provinces of a whole Kush region one country holds, and Aravell after Reclaim
  Aravell. These shortcuts stay as built.
- **A non-core** is any other province gained in a peace or by a breakaway. Its penalties stay as built: −50% tax,
  half its people count toward manpower, −10 local stability, no recruiting.
- **The automatic core after 10 years is removed.** A save holds no old timer to honor, since saves from other
  versions are refused.
- **Integration can start** 5 years (`afterYears`) after the province changed hands. A country's own wait for a
  region (today's `coreTimes`, set by an event) replaces the 5 years there.
- **Seirone's Exiles event** sets that wait to 0 for Aravell, so its Aravell conquests can start integrating at
  once (today: they become cores after 5 years).
- **Cost:** 1 gold per 2,000 people in the province (`peoplePerGold`), at least 25 (`minGold`), paid when it
  starts. **Time:** 12 months (`baseMonths`) plus 1 month per 25,000 people (`peoplePerMonth`), counted when it
  starts and rounded down. A province of 150,000: 75 gold and 18 months.
- **It pauses** on any day the province is occupied by an enemy or held by rebels, and resumes when it is free.
- **It ends with no refund** when the province changes owner, or when the player cancels it.
- **When it completes,** the province becomes a core on that day and its penalties end. The player gets a notice
  (their own news, so it stops the clock: "Integration of Vaskala is complete").
- **There is no limit** on how many run at once beyond the gold.
- **Commands:** `integrateProvince { province }` and `cancelIntegration { province }`, refused with reasons:
  not the player's, already a core, too soon ("Can start in 3 years"), not enough gold, occupied or in revolt,
  already integrating.
- **The AI** starts integrating its non-cores, the most populous first, when the gold is above its reserve (the
  reserve its economy already keeps), at most one start a month.

### On screen (15b)

- **The province panel** shows "Not a core" for a non-core with the penalties in its tooltip, and an **Integrate**
  button with its cost and time ("Integrate: 75 gold, 18 months"), greyed with the reason when refused. While it
  runs: "Integrating: 7 of 18 months" (with "Paused: occupied" when paused) and a **Cancel** button, which asks
  first ("Cancel integrating Vaskala? The 75 gold is not refunded.").
- **The Economy panel** lists the player's non-cores: each one's name, people, and either its integration's
  progress or when it can start. Clicking a row selects the province.
- **Wiki:** the **Cores** article is rewritten for integration.
- [Battle and War](../../design/11-battle-and-war.md) gets "As built in Phase 15b".

## Rules: interface (15c)

### The peace dialog on the map

- While the dialog is open, every province the player may take is **outlined** on the map in the player's color,
  and each ticked one is **filled** with it. Hovering a row in the list highlights its province.
- **Clicking a takeable province** on the map ticks or unticks it; other map clicks do nothing while the dialog is
  open. The camera moves as usual; the clock stays paused as today.
- The dialog is **dragged by its title bar** and opens centered every time. Event and notice pop-ups can be
  dragged the same way.

### Splitting armies and fleets

- **Split** in the army panel opens a list of the army's regiments, each with its unit, strength and a tick box,
  and the buttons **Split selected** and **Split in half** (today's rule, alternating by type).
- The new army takes the ticked regiments: at least one, never all (the button is greyed otherwise). The commander
  stays with the old army. The new army's morale follows the same share rule as today's split. An army in battle
  or retreating can't split, as today.
- **Fleets** get the same list for their ships, and keep **Split off deep-water ships** as a third button.
- `splitArmy` gains an optional `regiments` list and `splitFleet` an optional `ships` list; without one, they split
  in half as today.

### Assigning a commander from the army

- The leader line in the army panel becomes a button. It opens a list of every hired commander with their offense
  and defense and the army they lead ("Idle" when free). Clicking one runs the existing `assignCommander` (which
  swaps two commanders' armies, and is refused while either army is in battle). The list's last row is "No
  commander", which unassigns.
- The fleet panel does the same with admirals and `assignAdmiral`.
- Hiring stays in the Military and Navy panels.

### Editing a trade route

- An **Edit** button on an international route changes its good, its direction or both; on a domestic route, its
  good only, if a domestic route has a good to change (the plan checks; otherwise domestic routes get no Edit).
- The route keeps its id, its merchants and its **trade relationship**. Editing costs **half** an opening's price
  (`trade.editShare`: 0.5) and is refused, with a reason, when the same partner, good and direction already has a
  route, when the gold is short, or when a sea route's cargo needs, checked as for a new route, aren't met.
- New command: `editRoute { route, good, direction }`.

### Province tabs

- The province panel for the player's own land province gets four tabs: **Overview** (header, relation and
  Diplomacy, population, infrastructure, stability, revolt risk, legitimacy, production, colonization, and
  15b's integration), **Buildings** (slots, buildings and Build), **Army** (Recruit and the armies standing in the
  province), and **Navy** for a coastal province (Shipyard and Military port, each saying what it needs when the
  building is missing).
- A foreign province shows Overview only, with no tab row. Sea zones and wasteland are unchanged.
- The chosen tab is kept when another of the player's provinces is selected, and falls back to Overview when that
  province has no such tab.

### News from abroad

- **World news that doesn't name the player** (wars, peaces, alliances and the like between other countries)
  becomes a **news card** at the lower right instead of a pop-up, and doesn't hold the clock. Events, battles, the
  player's own news (anything naming the player) and anything with a choice stay pop-ups in the center that hold
  the clock.
- A card stays **10 seconds** of real time, paused while the pointer is over it or the game is paused by the
  player, then closes. Up to **four** show at once, newest on top; older ones close early to make room. The stack
  can be dragged as one.
- Clicking a card opens the World log and closes the card. Its × closes it. Every card's news is in the World log
  either way.
- Cards are not saved: a save loads with none showing.

### The Legitimacy map mode

- Its button and hotkey work only for a country whose faction has a regional meter (Aidmir today). For any other
  country the button is hidden and the hotkey does nothing.

### Wiki and docs (15c)

- The wiki's interface articles (the province panel, armies, fleets, trade routes, notices, map modes) are updated
  for what changed.
- [UI and Controls](../../design/17-ui-controls.md) and [Trade](../../design/09-trade.md) get "As built in Phase 15c".
  The decided rule "Notices pop up with one button and hold the clock like events" is amended for news cards.

## Non-goals

- The trade routes map mode change (open question 7).
- Projects 16 and 17 of Update 1 (rosters, mobilization, heritage, the class economy).
- Reloading old saves: saves from other versions are refused until the release.
- Balancing Kush war frequency or the economy follow-ups in memory; they are measured again after Project 17.

## Anti-goals

- A war that can't end: every war between two AI countries must end, and a player losing badly must be made to
  sign.
- A peace dialog the player can't escape except by capitulation: only a capitulation locks it open.
- News cards that hide something the player must act on: anything with a choice stays a pop-up.

## Completion criteria

For each PR, as well as the roadmap's "Done for every phase":

- **15a:** Unit tests pin each monthly support change (time, casualties, occupation with the doubling above 50%,
  the winning halving, battles, recovery at peace), capitulation for each case (AI-AI, player winning, player
  losing, an ally at 0, both leaders at 0), the new weight formula with its minimum and capital doubling, the ×2
  cost, the new acceptance factor, and the AI's demand at low enemy support. The AI soak keeps passing, and its
  report adds the longest war and the share of wars ended by capitulation; the plan records today's figures
  first, and the developer sees both. An e2e test shows the war-points box during a war.
- **15b:** Unit tests pin the wait, cost and months, pausing, cancelling on loss and by the player, completion, the
  region wait override (Exiles at 0), the refusals, and the AI's choice. An e2e test integrates a province.
- **15c:** Component tests cover the split list, the commander list, route editing, the tabs and the Legitimacy
  button; an e2e test ticks a province from the map in the peace dialog and sees a news card close by itself
  without stopping the clock.
- All of `format:check`, `lint`, `typecheck`, `test`, `build`, `build:e2e` and `test:e2e` pass.

## Left to the plan

- Where war support lives in the state, and how last month's casualties are read from the campaign tally.
- How the capitulation flag is held between the 1st and the player's answer.
- How news cards are kept apart from the pending pop-ups.
- Each new localization key and its English text.
