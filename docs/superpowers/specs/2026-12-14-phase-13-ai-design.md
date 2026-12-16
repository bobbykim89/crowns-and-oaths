# Phase 13: AI (Design)

Date: 2026-12-14. Status: approved by the developer (2026-12-14).
Roadmap: [Phase 13](../../design/roadmap.md). Source docs: [AI](../../design/16-ai.md) (goal profiles, the
monthly turn, war and peace; all Proposed until now), [Factions](../../design/02-factions.md#faction-goals)
(each faction's goal), [Battle and War](../../design/11-battle-and-war.md#as-built-in-phase-9c) (what Phase 9
left for Phase 13: wars declared by others, separate peace, truces), [Diplomacy](../../design/08-diplomacy.md),
[Trade](../../design/09-trade.md), [Navy](../../design/12-navy.md#as-built-in-phase-10b) (dominance and pirates,
the player's only until now), [Faction Mechanics](../../design/15-faction-mechanics.md) (the meters, the player's
only until now; Estrangement), [Events and Decisions](../../design/14-events-decisions.md), [UI and
Controls](../../design/17-ui-controls.md). Builds on the merged Phases 1-12.

## Intent

Until now the player plays against a still world: other countries answer proposals and fight back, but never
act. Phase 13 makes **every faction live its own story while the player plays theirs**. The developer described
what that should look like (2026-12-14):

- **Wars between factions,** not only against the player.
- **Trade:** other countries setting up their own trade routes.
- **Diplomacy among themselves:** improving and damaging relations, forming alliances, non-aggression pacts and
  defensive pacts with each other.
- **Each faction's own problems:** the Aidmirii dealing with their internal troubles; the Leonese working on
  their colonies; Muberk focusing on trade while trying to keep a fragile peace; each Kush kingdom deciding
  whether to stay in the convenient present or try to unify the Kush lands; the Mercians raiding their
  neighbours, and the neighbours having headaches.

So the AI plays **each faction's character first and its best winning move second**: Kush kingdoms waver,
Mercia raids, Muberk keeps the peace even when war would pay. It plays by **the player's rules** (the same
commands, costs and refusals) and difficulty never changes it.

The player has to be able to **see** the living world without being flooded: notices for what touches them,
and a **world log** for everything else.

## Delivery: four PRs

| PR | Branch | What it delivers | What the developer plays |
|---|---|---|---|
| **13a** | `phase-13/wars` | **Wars between any countries:** several at once, any country declaring, both leaders offering peace, separate peace, truces. **The AI's turn** (goal profiles in data, the monthly think) and **the AI's armies:** recruiting, marching, besieging, fighting rebels, declaring war, making peace. **The coalition** watches every country, outsiders included. AI calls to arms and peace offers reach the player as dialogs. **Notices for what touches you and the world log** | Play anyone and watch wars break out and end around you; get declared on, called to arms by an ally, offered peace; see Aidmir pushing into Kush land and the Kush kingdoms band together |
| **13b** | `phase-13/economy` | **The AI's economy, trade and diplomacy:** building, tax level, advisors, research, trade routes (foreign and domestic), improving and damaging relations, proposing treaties to each other and to the player (a dialog), embargoes, breaking treaties | Watch other countries grow, trade and make friends and enemies; get offered alliances and pacts |
| **13c** | `phase-13/navies` | **Navies for everyone:** dominance for every country, pirates on every country's routes, the AI's fleets (building, patrol, convoy, raid, landings), Mercia's raids on its neighbours | Watch Leon guard its lanes and Mercia raid Muberk's and Aidmir's coasts; get raided |
| **13d** | `phase-13/factions` | **Every faction's mechanics for the AI:** meters, faction events and decisions, tasks, rebels and great revolts, colonization, the federation, Kush unification, with options chosen by profile. **Estrangement** (it needed wars between AIs) | Watch Aidmir fight its legitimacy, Leon settle and hold its colonies, Muberk balance, Seirone work the federation, Kush kingdoms choose comfort or unification |

Each PR goes through the usual workflow (plan, approval, build, a fresh whole-branch review, one fix pass, PR)
and is play-testable on its own. The order puts wars first because they are what the developer most wants to
see; factions come last because they lean on everything before them.

## Decided with the developer (2026-12-14)

- **The living world** is as written in Intent.
- **Character first:** the AI plays its faction's character, then its best move.
- **The coalition against a runaway:** the Kush kingdoms band together against any country that eats Kush
  land, **a runaway Aidmir included**, not only against the player's Kush kingdom.
- **Seeing it:** notices only for what touches the player; everything else in a **world log**.
- **Approach A** (see Approaches): goal profiles in data, scored each month.
- **Four PRs** in the order above.
- **Long wars end by war weariness**, in every war, the player's included (see Peace), not by a forced peace.
- **A truce stops declarations, not calls to arms:** after a peace, the two sides can't declare war on each
  other again for a while (the truce); but a country under truce can still be called into a war against its
  truce partner as an ally or by a defensive pact. The developer's example: Seirone and Aidmir are under truce,
  Aidmir declares war on the White Mountain, and Seirone is summoned into that war again.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | **Goal profiles in data.** Each faction (and generic kinds of country) has a profile in `common/ai.json`: weights for what it values, its friends and rivals, and its habits (Mercia's appetite for raids, a Kush kingdom's temperament, Muberk's love of peace). Each month every AI country lists the moves it could make as commands, scores them against its profile and issues the best few it can afford | Fits the rule that content changes need no code changes: a retune or a new faction is a data edit. Character lives in weights and habits, so it is softer than hand-written behaviour, which the habits make up for |
| B | Behaviour written per faction in code | Sharper personalities sooner; hard to tune, can't be modded, breaks the data rule |
| C | A simplified world for the AI (abstract wars and economies) | Cheap to run, but the AI would no longer play by the player's rules, which the AI design forbids |

Opening the existing systems to every country (rather than running a separate world for the AI) is the one
sensible way, for the reason in C.

## Goals

### 13a: wars, armies and the AI's turn

1. Any country can be at war with any other, in several wars at once; a war belongs to its two leaders.
2. Either leader can offer peace; a non-leader can make a separate peace; a peace starts a truce.
3. Every AI country thinks once a month by its profile; its armies act between thinks.
4. The AI declares war, raises and moves armies, besieges, fights rebels and makes peace; it damages its
   relationship with the country it means to fight (and improves it with friends), since claims and war need
   a relationship below 30.
5. The coalition forms against any country that grows too big in the Kush lands.
6. The player answers AI calls to arms and AI peace offers in dialogs, can be declared on, and can offer peace as
   the defender.
7. Notices for what touches the player; a world log for everything.

### 13b: economy, trade and diplomacy

The AI builds, sets its tax level, hires advisors, researches, opens trade routes, signs and breaks treaties
and embargoes, and proposes treaties to the player. (Improving and damaging relations arrive in 13a, which
needs them for war.)

### 13c: navies

Dominance and pirates for every country; the AI builds and runs fleets (patrol, convoy, raid) and lands armies
across water; Mercia raids its neighbours.

### 13d: factions

Every faction's meter, events, decisions, tasks, rebels, great revolts and special systems run for AI countries,
with choices made by profile; Estrangement is built.

## Rules: wars (13a)

### Several wars

- **`GameState.war.current` becomes a list of wars.** Each war keeps what it has now: its two leaders (attacker
  and defender), its sides, since, claimed, battles, the stalemate clock and its captives. Claims and peace
  terms stay shared lists.
- **One war per pair:** two countries are enemies in at most one war at a time. A declaration on a country you
  are already at war with is refused ("Already at war").
- **Joining:** the existing rules for who joins (Phase 9c) run for any declarer. In addition a country stays out,
  without penalty, of a war in which it would fight beside a country it is at war with elsewhere, or against a
  country it fights beside elsewhere ("Already in another war with them").
- **Everything that asked "the war"** asks the war between the two countries in question: hostility, battles,
  occupation (an occupation ends when its occupier and the province's owner are no longer at war), sieges, war
  points (each war its own), naval battles, captives, the no-claim penalty (per war), relationships frozen at 0,
  closed routes and embassies.
- **War points** stay the attackers', −100..100; the defenders read the same number negated.
- **Claims:** each country justifies at most one claim at a time (it is one at a time globally now).
- **Truces:** a peace starts a **5-year truce** between every pair of countries on opposite sides of the war.
  A declaration on a country under truce is refused ("Truce until <date>"); so is justifying a claim on it.
  A separate peace starts a truce between the leaver and the other side.
- **A truce doesn't stop calls to arms:** a country under truce with the declarer (or with the target) is still
  called into the war as an ally or a defensive-pact partner by the joining rules, and joins or refuses as it
  would without the truce. Joining ends the truce between it and the countries it now fights; a fresh one
  starts at the next peace. (Seirone, under truce with Aidmir, is summoned when Aidmir declares war on the
  White Mountain.)
- **Wars between AIs** run entirely on these rules; nothing is resolved off the map.

### Peace

- **Either leader may offer peace** to the other, under the Phase 9c rules seen from its side: the offerer's war
  points (the attackers' points, negated for the defender) must reach 50, or the war be in stalemate; terms take
  from the other side (provinces the offerer's side occupies, never a country's last; reparations, guaranteed
  trade, humiliation, returning captives) for no more than the points held; the answerer accepts by the
  existing factors from its side. **White peace** (no terms) is always possible to offer and is answered by the
  same rule (it costs nothing, so a side that is not ahead by more than its factors accepts).
- **War weariness:** from the start of a war's third year, the country answering any peace offer in it (white
  peace or terms) adds **+5 to its acceptance total for each full year beyond the second** (`war.weariness`:
  `afterYears: 2`, `perYear: 5`, data). It applies to every war, the player's included: in a long war the AI
  accepts the player's offers more readily, and its own offers grow more generous. With the war points bounded
  at ±100, every war can end; a war held at +30 ends in about 8 years once one side offers white peace. The
  peace answer's tooltip shows it as a factor ("War weariness +15").
- **Separate peace:** a country that is not a leader may leave its war with a white peace with the other side's
  leader. The leader accepts unless its side occupies one of the leaver's provinces (then it holds out for the
  main peace). The leaver's occupations end, its armies go home, and a truce starts.
- **Ceded provinces** go to the winning leader, as now (the attacker or the defender).
- **The player as defender** gets the War panel's peace offer as the attacker has it.

### The AI's turn

- **When:** each AI country thinks **once a month, on its own day** (its place in the country list, mod 28, + 1),
  so the work is spread over the month. A crisis (below) is checked at the think. Armies are reconsidered
  **every 5 days**, staggered, and at once when one arrives or its battle ends.
- **How:** the think lists candidate moves as **commands**, scores each against the country's **goal profile**,
  and issues the best it can afford, at most a few a month (the profile's `actionsPerMonth`). Commands go
  through `applyCommand` like the player's, so the AI is refused exactly as the player is. Ties break by the
  dice in `GameState`, so a game is the same for the same seed.
- **Crisis first:** negative gold, a food shortfall, rebels in its land, or a faction meter in its breaking band
  is handled before goals (in 13a: rebels and gold; the rest as their PRs land).
- **Who thinks:** every country that holds land and is not the player. Dormant countries think once they wake.
- **Switch:** a game can be started with the AI off (an option to `newGame`, for tests), never a player setting.

### Goal profiles

- `common/ai.json` holds a **profile per faction** (aidmir, seirone, leon, mercia, muberk, kush, federation) and
  **generic profiles** (`defensive` for the Black Forest, the Steppe and the archipelago natives; `rebel_state`
  for a woken dormant country), and which countries use which (a country's faction by default).
- A profile has:
  - **weights** for what it values: land, gold, trade income, stability, its faction meter, safety (its strength
    against its neighbours), relations with friends;
  - **friends** and **rivals** (countries or factions), from [Factions](../../design/02-factions.md#starting-relations);
  - **aggression** (how readily it declares war: the strength ratio it needs, 1.3 by default, and whether it
    attacks without a claim: never by default);
  - **habits:** named, data-driven tendencies that later PRs read (13c `raids`, 13d `temperament`), each with
    its numbers;
  - `actionsPerMonth`.
- The faction goals of [AI: Goal profiles](../../design/16-ai.md#goal-profiles) set each profile's weights; the
  exact numbers are tuning, settled by the soak tests (see Testing).

### The AI at war and in peace (armies)

- **Strength:** a side's strength is the soldiers of its armies weighted by their units' attack and defense, the
  same estimate the peace's "armies still stand" uses, extended to units' power.
- **Declaring war:** the AI declares only on a **rival or a neighbour it has a claim on**, when its side's
  strength (itself and the allies its declaration would call, by the joining rules) is at least the profile's
  ratio (1.3) times the target side's, it is in no other losing war, its gold covers 6 months of its army's
  upkeep, its stability is at least 30, its manpower pool holds at least half its maximum (`warManpowerPercent`,
  added after the developer's play-test on 2026-12-15, so a drained country rests between wars), and no truce
  stands. It **justifies a claim first** (a candidate move at
  the think) on the rival or neighbour it would most like to take land from; it never declares without a claim
  unless its profile says so.
- **Relations for war (13a):** claims and declarations need a relationship below 30, and most pairs start at a
  neutral 50 (Aidmir and the Kush kingdoms, the Kush kingdoms among themselves). So at its think the AI spends
  diplomatic power **damaging its relationship** with the rival or neighbour it means to take land from (by
  the existing improve and damage actions, 0.25 points a day), and **improving** it with its friends. This
  is the same action the player has; it arrives in 13a, not 13b.
- **Commanders and admirals for everyone:** commander candidates roll for every country, and an AI hires the
  best one it can afford for its largest army (13a); admirals likewise in 13c. AI commanders can be captured
  and ransomed like the player's. Without this the AI would fight every battle at a disadvantage.
- **Recruiting:** the AI keeps an army sized to its income and threat: it recruits while its upkeep is under its
  profile's share of income (by default 40%, more at war) and a rival's strength nearby exceeds its own; it
  disbands mercenaries first and then its weakest regiments when gold runs out.
- **Armies:** each army, at its reconsideration, picks the first of:
  1. **Retreat** to the nearest own province without an enemy army if a stronger enemy army is within 2
     provinces and it is not besieging a nearly fallen fortress.
  2. **Fight rebels** or an enemy army in its own land it is at least 1.2 times as strong as.
  3. **Retake** its own occupied provinces, nearest first.
  4. **Besiege** the most valuable reachable enemy province (capital first, then by war-point weight) not held by
     a stronger enemy army.
  5. In peace, **stand** at the province nearest its strongest rival's border (or its capital).
  Armies of one country that head for the same place merge while the merged army fits the province's supply
  limit. (Added after the developer's play-test on 2026-12-15, so stacks don't starve:) an army besieging or
  standing takes the best place whose supply holds it beside its country's armies numbered before it, and splits
  when no place does and it doesn't fit where it stands idle; at war with nothing to besiege it stands as in
  peace; a retreat makes for a safe province with supply to spare when there is one.
- **Peace:** the AI leader offers peace when its points reach 50 (taking the provinces its profile values most,
  then terms its profile prefers: Mercia guaranteed trade and reparations, Aidmir and Kush provinces), and
  offers white peace when its points fall to −50, its stability falls below 20, or the war passes 5 years
  (offering it again each 6 months after a refusal, so weariness can bring the answer round). It
  answers offers by the existing rule. A non-leader AI seeks a separate peace when its own provinces are
  occupied and it is not a defender's neighbour.
- **Rebels:** AI armies treat rebels as enemies (rule 2), so the AI fights them once they rise in its land
  (they rise in AI land from 13d).

### The coalition

- The coalition rule (`common/factions.json` `coalition`) watches **every country**, monthly:
  - a **Kush kingdom** that holds more than 1.5 times the provinces it started with (as now);
  - **any other country** that holds **3 or more provinces of the Kush regions it did not start with**
    (`outsiderProvinces: 3`, data).
- It forms **once per target**, as now: every Kush kingdom moves its relationship with the target by −20, and each
  two of them that border each other sign a defensive pact. Their AI profiles then treat the target as a rival.
- A runaway country attacking one coalition kingdom pulls in its pact partners by the existing joining rules.

### The player in the AI's wars

- **Declared on:** a notice, the war in the War panel, and the player's allies and pacts called as now.
- **Called to arms** by an AI ally: a **dialog** that pauses the game, Join or Refuse. The war starts at once
  without the player; **Join** adds the player to the side and applies the war's start to the player then
  (relationships to 0, treaties and routes cut, as at a declaration). Refusing breaks the alliance and costs 30
  relationship with the caller, as for an AI ally. The AI's strength check counts the player as the joining
  rule predicts for any ally (it can't know the answer). A defensive pact partner of the player who is
  attacked brings the player in automatically (the pact's point), with a notice.
- **Offered peace** by an AI leader: a dialog with the terms (provinces, terms), Accept or Refuse. The AI offers
  what its own rule asks for, not what the player's factors would accept (the player decides), and after a
  refusal it waits **6 months** before offering again in that war.
- **Asked for a separate peace** by an AI on the other side while the player leads: a dialog, Accept or Refuse,
  with the same 6-month wait. (When the player is not the leader, the AI leader answers by the rule.)
- **Separate peace** for the player: the War panel offers it when the player is not a leader.

### Notices and the world log

- **Touches the player:** something involving the player, a country the player has an alliance or a defensive
  pact with, or a country bordering the player by land. Those get a notice as today.
- **The world log** records, with the date: wars declared (who, on whom, with which allies), peace (with
  provinces ceded), separate peace, coalitions formed, and in later PRs treaties signed and broken, great
  revolts, colonies settled, raids, committing decisions taken. It keeps the last 500 entries. Each entry links
  to its country (and province, when it has one); a toggle shows only what touches the player.
- It is a new panel, **World log**, hotkey **L**, button in the bottom bar.

## Rules: economy, trade and diplomacy (13b)

- **Building:** at its think, if its gold covers 6 months of expenses plus the cost, the AI starts the project
  (building or infrastructure level) its profile scores best by payback (its output gain against cost, weighted:
  farms when food is short, trade buildings for trade-minded profiles, fortresses on a rival's border). At most
  one new project a month.
- **Tax level:** High while stability is 60 or more and no province revolts; Low below 30; otherwise Moderate.
- **Advisors:** hires the best candidate its profile wants when the upkeep leaves its gold rising; fires one when
  gold is negative.
- **Research:** whenever a slot is free, picks the research its profile weights most (military when a rival is
  stronger, commerce for trade-minded profiles). Research runs for every country.
- **Trade routes:** opens foreign and domestic routes when it has free merchants, choosing the best expected
  income, and only with partners not rivals. Cargo needs and routes' upkeep run for every country.
- **Relations** (from 13a): improving relations also serves the treaties it wants.
- **Treaties:** proposes the treaties its profile wants (non-aggression with strong neighbours it doesn't plan to
  fight, defensive pacts and alliances with friends against a common rival, customs unions with trade partners,
  embassies first) when the acceptance total says yes. Breaks a treaty only to declare war on its partner.
  Embargoes rivals when its profile says so.
- **Proposals to the player:** an AI proposes treaties to the player too, at most once per treaty kind per 12
  months: a **dialog** with Accept or Decline (declining costs nothing).

## Rules: navies (13c)

- **Dominance for every country** with fleets at sea, per sea zone, by the existing rule; kept only for zones a
  country has sailed (sparse). Landings, convoys and the colonial link read the right country's dominance.
- **Pirates** roll on every country's moving sea routes where that country's dominance is below 50, under the
  existing caps per body of water, and fight any country's ships.
- **The AI's fleets:** builds toward its profile's navy share of income (Leon, Mercia and Muberk high);
  patrols the zones of its routes, convoys its most valuable route, raids enemy shores in war, and lands armies
  where land paths don't reach the enemy. Ship replacements run for every country.
- **Mercia's raids:** Mercia's `raids` habit sends a fleet to raid a neighbour's shore in peace, under the
  peacetime raid rules of Phase 12a, on the neighbour the profile likes least; the raided country's relations
  and notices follow those rules.

## Rules: factions (13d)

- **Meters, triggers, tasks, great revolts, rebels and colonization** run for every country that holds them:
  every place gated to `state.player` in those systems is opened (rebels rise in AI land; AI armies fight them).
- **Faction events and decisions** lose their `isPlayer` condition where the AI should take them; the AI answers
  an event at once by **scoring each option** against its profile (gold, stability, its meter moving toward its
  profile's target band, relations with friends up and rivals down, claims and war by aggression), the default
  option breaking ties. Decisions are candidate moves at the think, scored the same way.
- **Per faction** (the habits and targets in each profile):
  - **Aidmir:** keeps legitimacy up region by region: suppresses with armies where it is low, pardons when it is
    lowest; expands against weak neighbours when legitimacy allows.
  - **Seirone:** bribes members to raise Federation Dominance, takes Reclaim Aravell when dominance allows,
    keeps food routes open.
  - **Leon:** explores and settles native land, accepts colony requests, invests in the colonies when the bond
    falls below 50, guards the colonial lanes.
  - **Mercia:** runs Raiders and **Estrangement**; its Council's orders bind the AI as they bind the player.
  - **Muberk:** picks options that pull the Balance of Power toward 50, keeps peace unless a rival is weak.
  - **Kush kingdoms:** each rolls a **temperament** at game start from the dice (content 50%, ambitious 35%,
    zealous 15%, data): content kingdoms seek pacts and join coalitions, ambitious ones claim the Kush throne
    when strong enough, zealous ones also form the Kush Empire as soon as they can. Caste rigidity follows war
    and peace (looser at war for production, rigid in peace for tax).
  - **Federation members, the Black Forest, Eccitia:** their profiles' friends and rivals; Eccitia revolts when
    Aidmir is weak (an existing system read for the AI).
- **Estrangement** (designed in [Events and Decisions](../../design/14-events-decisions.md#mercia)): a Mercian
  event option that disguises Mercian pirates as one neighbour attacking another's cargo; success damages the two
  neighbours' relationship (enough for war, by their AI), failure damages Mercia's with both and may give them
  claims on Mercia; a convoy makes failure very likely. Its numbers are tuning for the plan.

## UI

- **World log** panel (L), with the touches-you toggle (13a).
- **Dialogs** that pause: call to arms, peace offer and separate-peace request to the player (13a), treaty
  proposal to the player (13b).
- **War panel:** several wars (a list with one open at a time), the peace offer for either leader and separate
  peace, the truce dates (13a).
- **Diplomacy panel:** each country shows its wars and truces (13a), its treaties with others (13b).
- **Map:** the war map mode (or the existing political one) shows who is at war with whom when a country is
  selected (13a; the plan picks the cheapest readable form).

## Data

- `common/ai.json` (new): profiles, the country-to-profile table, and the habits.
- `common/military.json` `war`: `truceYears: 5`, `weariness: { afterYears: 2, perYear: 5 }`.
- `common/factions.json` `coalition`: `outsiderProvinces: 3`.
- Localization for every new notice, dialog, log entry and panel; wiki articles: **Wars between nations**
  (several wars, truces, war weariness, separate peace, calls to arms), **World log**, **The AI** (how other countries decide,
  in player terms) in 13a; additions per PR.

## Non-goals

- Rebel nations (rebels founding new countries).
- Difficulty changing the AI.
- An AI for the player's own country (automation, "let the AI play").
- AI personalities per ruler (the ruler's traits don't change the profile).
- The Manguito event (it doesn't exist yet; when it does, the AI ignores it).

## Anti-goals

- **A flood:** the player must never get a notice for a war on the far side of the world.
- **A rubber band:** the AI never gets resources, discounts or knowledge the player doesn't; no peeking at the
  player's orders.
- **A frozen or bankrupt AI:** a country that sits at negative gold for years, or never acts, is a bug.
- **Endless war:** the AI never stays at war with no path to peace; war weariness, the stalemate and the AI's
  white-peace offers end wars.
- **A slow game:** a year of the base game with every AI acting stays within the speed limit below.

## Testing

- **Unit tests** for every rule (several wars, joining conflicts, truces, both-side and separate peace, the
  coalition's outsider rule, each AI decision rule with a constructed state).
- **Soak tests** (headless, the AI on, the player null): 50 years on 3 seeds, asserting per PR:
  - 13a: at least 3 wars between AI countries per seed; every war ends within 15 years; no declaration under
    truce (calls to arms under truce allowed); the coalition forms against Aidmir in a constructed run where Aidmir takes Kush land; the same seed
    gives the same world log.
  - 13b: no AI below 0 gold for 12 months running; each major faction opens a trade route within 5 years; at least
    5 treaties signed among AIs in 20 years.
  - 13c: Leon and Mercia keep fleets at sea; Mercia raids at least once every 5 years; pirates appear on AI routes.
  - 13d: each faction's meter spends most of the run outside its breaking band; the Kush throne is claimed in some
    seeds and not all; Leon settles at least one colony in 30 years.
- **Speed:** a year of the base game with every AI acting stays under the base-pack timing tests' 2-second limit,
  aiming for under 1 second.
- **e2e:** declared on and answering a call to arms; the world log opening with entries; (13b) a proposal dialog.
- Existing tests that rely on a still world start the game with the AI off.

## Docs to update

[AI](../../design/16-ai.md) (Proposed to decided, as built per PR), [Battle and War](../../design/11-battle-and-war.md)
(several wars, truces, separate peace, the player as defender), [Diplomacy](../../design/08-diplomacy.md) (the
AI's diplomacy, proposals to the player), [Trade](../../design/09-trade.md), [Government](../../design/06-government.md)
(tax and advisors), [Buildings](../../design/05-buildings.md), [Navy](../../design/12-navy.md), [Research](../../design/13-research.md),
[Faction Mechanics](../../design/15-faction-mechanics.md) (meters for all, the coalition, Estrangement),
[Events and Decisions](../../design/14-events-decisions.md), [UI and Controls](../../design/17-ui-controls.md)
(world log, L, dialogs), [Roadmap](../../design/roadmap.md).

## Names still open

- The world log's in-game name ("World log" until the developer names it).

## Left to the builder

- How the war list, truces and the world log are stored.
- Profile weights and thresholds not fixed above (tuned by the soak tests).
- How a candidate move is scored inside the rules above, and how the army rules find paths cheaply.
- The cheapest readable way to show who is at war with whom on the map.
