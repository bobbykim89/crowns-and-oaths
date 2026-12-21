# Phase 18: Play-test revisions (Design)

Date: 2026-12-21. Status: awaiting the developer's approval.
Roadmap: a new Phase 18, ahead of art, sound and release (which becomes Phase 19). Source: the developer's
play-test of Seirone on 2026-12-21 (a save of 8 July 165) and the discussion that followed. Rules it changes:
[Units](../../design/10-units.md) and [Navy](../../design/12-navy.md) (what the panels show),
[Battle and War](../../design/11-battle-and-war.md) (the battle panel, captured provinces),
[UI and Controls](../../design/17-ui-controls.md) (side cards, the Decisions panel), [AI](../../design/16-ai.md)
(armies, settling), [Faction Mechanics](../../design/15-faction-mechanics.md) (the Federation, colonizing),
[Government](../../design/06-government.md) (land that breaks away). Builds on the merged Phases 1-17.

## Intent

Play-testing after Update 1 turned up eight things that get in the way of playing:

1. **Armies and fleets show no stats.** Their panels show soldiers and morale, but not how strong they are, with or
   without their commander.
2. **Battles hide their numbers.** Terrain, matchups, morale and the commander only appear in a tooltip.
3. **A captured province stops the clock.** A siege won is a pop-up; the player wants it as a side card, like the
   world news, and wants to hear when an enemy takes one of theirs.
4. **Missions are hard to follow.** An open task shows its months left in the Faction panel but not what it needs;
   an expedition shows only in its province.
5. **The AI scatters its armies.** It keeps many armies of 1-2 regiments, which spread wide and clutter the map.
6. **Land that breaks away is lost for good.** A province freed by rebels or a great revolt (outside the New
   World's native regions) becomes unowned and nobody can ever take it back, not even Leon its own colonies.
7. **The Federation falls apart whatever the player does.** Dominance drifts −12 a year; the Federation's events,
   which the player expects to hold it together, come about once a year because they share Seirone's event roll
   with a dozen kingdom events; bribes are the only steady lever, and below 30 members leave and take their bribes
   with them. In the play-test save three of four members had left by 164 and Dominance had sat at 0 since 163.
   The AI's Seirone has the same trouble: in the 50-year soak its Dominance is in danger 174, 452 and 175 months of
   600 (seeds 1-3).

The player should see the numbers that decide a fight, follow what they've been asked to do, keep playing while
provinces change hands, and hold the Federation together by answering its members.

## Delivery: three PRs

| PR | Branch | What it delivers | What the developer plays |
|---|---|---|---|
| **18a** | `phase-18/interface` | Army and fleet stats, the battle breakdown, captured provinces as side cards, the Ongoing section of the Decisions panel | Open an army and a fleet, watch a battle, take a province without the clock stopping, follow a Federation task |
| **18b** | `phase-18/ai-armies` | The AI gathers its small armies up to what supply allows; the soak counts small armies | Watch a long game: fewer stray 1-2 regiment armies |
| **18c** | `phase-18/settling` | Neighbours settle unowned land that broke away; the Federation's own event roll | Let a province break away and settle it; play Seirone by answering the Federation |

Each PR merges before the next starts, and each has its own plan.

## Decided with the developer (2026-12-21)

- The eight items above are the whole scope, in three PRs, interface first.
- **The Federation is held together mostly by answering its events and requests,** with gold on bribes an
  occasional extra.
- **The Federation's events get their own roll** (option A of two), about one every 3-4 months, with shorter
  cooldowns. Raising their weights in the shared roll was set aside: dry years would still come.
- **Settling extends colonizing** (option A of two): Leon's Settle order, stages, status and AI choice, open to any
  neighbour of unowned Old World land, with no exploring. A new decision per province was set aside.
- **A settled province is a non-core,** integrated like a conquered one, except that the country whose core it was
  gets it back as a core at once.
- **Helping with any Federation event counts at once** (option A of three, after the builder check): the helps that
  only start a task (pirate problems, serf rebellion, overseas slave trade) also give +5 Dominance when chosen; a
  task's success and failure keep their effects, so a failed task takes back what helping gave. A softer drift and
  smaller task penalties were set aside.
- **Leon's broken-away colonies can be settled** (option A of two, after the builder check): settling covers
  unowned land in Leon's colonial regions too; settled by Leon, a province there is a colony again and counts for
  its Bond. Leaving them lost for good was set aside.
- **Captured provinces become side cards** that never stop the clock; clicking one centres the map on the province.
- **Ongoing missions** sit at the top of the Decisions panel: every open task with what it needs and its time left,
  and every expedition or settling under way.
- **Army and fleet panels** show totals after the commander and the regiments' (ships') own stats; the battle panel
  shows each side's power line by line.

## Approaches

- **The Federation's events.**
  - **A (chosen):** a roll of their own. They become dependable, so answering them can hold Dominance.
  - **B:** raise their weights in Seirone's shared roll. Fewer changes, but they still compete with harvests and
    bandits, so long dry spells remain.
- **Settling unowned land.**
  - **A (chosen):** extend colonizing. Its map flow, months-left status and AI choice already exist, and the Ongoing
    section shows it for free.
  - **B:** a decision per broken-away province. Simpler alone, but outside the map flow and one more decision
    for each such province.
- Everything else has one sensible way: the AI fix lives in its army code, and the panels draw on numbers the rules
  already work out (the battle's power breakdown, tasks' conditions, colony sites).

## 18a: Interface

### Army panel

- **Totals** at the top, in the units battles use: **attack** = Σ over regiments of the unit's attack × soldiers ÷
  1,000, and **defense** likewise. Each then shows the factors that apply wherever the army fights, as separate
  lines: its commander (× (1 + 10% × offense) on attack, × (1 + 10% × defense) on defense), and any of the ruler's
  trait, research, heritage, faction and food shortage that apply to it today, then the result.
  Terrain, matchups, morale and the die depend on the battle and show only there.
- **Mobility** (the slowest regiment's) and **morale** (current / maximum) stay.
- **Regiments**, one row each: the unit's name, its own attack, defense and mobility (the unit's stats, no
  modifiers), its morale and its soldiers.
- Rebel armies show the same.

### Fleet panel

- The same layout: totals of the ships' attack and defense with the admiral's bonus as naval battles use it, then
  one row per ship with its own attack, defense and hull (current / maximum).

### Battle panel

- Each side shows its power worked out line by line, every factor that applies today on its own line (regiments,
  terrain, matchups, heritage, landing, morale, archers, trait, research, faction, fortress, food, commander, the
  die) and the power today. A factor that doesn't apply to either side is left out. The morale tooltip stays.
- The naval battle panel does the same with its own factors.

### Captured provinces

- When the player's side takes or retakes a province by siege, and when an enemy takes one of the player's
  provinces, a **side card** shows at the lower right, as world news does: "We took Villeas", "Villeas was taken
  by Aidmir". It never stops the clock; the siege pop-up goes.
- Clicking a card centres the map on the province. Cards follow the world news' rules (how long they show, how
  many at once); saves keep none.

### Ongoing missions

- An **Ongoing** section heads the Decisions panel while anything is under way. One line each, oldest first:
  - **a task:** its name, what it needs ("Naval dominance 75% in a sea zone off Sarga", "An army in Dagoria's
    land", or for a waiting task what happens at its end), and its time left in months;
  - **an expedition or settling:** the province, the stage and its months left.
- The Faction panel's task list moves here, so a task shows in one place.

## 18b: AI armies

- **Find out first** why the AI keeps armies of 1-2 regiments. Today an idle army merges with idle armies of its
  own in the same province while the merged army fits the supply limit; the plan names the cause (armies never
  idle together, recruits standing apart, splitting, or something else) before choosing the fix.
- **Gathering:** an AI army much smaller than the supply limit where it stands, not besieging, fighting, retreating
  or bound for a landing, moves to the nearest army of its country within a few steps whose merged size fits the
  supply limit there, and merges.
- **New regiments** join an army rather than stand alone.
- **Splitting** stays as it is: only an army too big for where it stands splits.
- **The soak** prints each great faction's armies of 1-2 regiments and their share of its armies at years 10, 20
  and 50.

## 18c: Settling and the Federation

### Settling unowned land

- **Where:** any unowned land province outside the New World's native regions (`jungle` and `unknown_land`, which
  stay Leon's to explore and colonize). This includes Leon's colonial regions (`leon_colonies`, `eastern_isles`,
  `unknown_archipelago`), where a colony freed by rebels becomes unowned.
- **Who:** any country with a land province bordering it, the AI included.
- **How:** the Settle order, as Leon's, with no exploring: 50 gold, 20 food and 1,000 manpower paid at the order,
  12 months (jungle and mountains 50% more, rounded up). One site per province: while one country settles it,
  others are refused.
- **Settled:** the province becomes the settler's, its people joined by the 1,000 settlers, its buildings kept. It
  is a non-core, integrated like a conquered province, unless it was the settler's core: then it is a core at once.
  This reuses what the rules already keep (my call, after the builder check): a ceded or freed province remembers
  the owner it had before it was first conquered (`conquest.from` in `src/sim/ownership.ts`), and that country gets
  it back as a core, as it does today when it retakes it.
- **Colonial or not** follows the region, as today: settled by Leon, a province in its colonial regions is a colony
  and counts for the Bond; elsewhere settled land is not colonial. Only Leon has a Bond, so another country
  settling in those regions changes nothing for it.
- **The AI** settles a bordering province when its gold covers its reserve and the cost, one at a time.
- **Shown:** the province panel of such land offers Settle to a neighbouring player, with its cost and months; the
  Ongoing section shows it under way.

### The Federation

- **The Federation's own roll:** its events (financial problem, pirate problems, stop the slave trade, harsh
  winter, serf rebellion, overseas slave trade) leave Seirone's shared roll and roll on their own while Seirone is
  a member, about one every 3-4 months. Each event's cooldown is short, about 6 months, so the pace holds while
  members leave and fewer events can fire (my call, after the builder check: five of the six need a particular
  member, and members never rejoin). The Council meeting stays yearly; the Aravell exiles event stays in the
  shared roll.
- **What answering is worth:** every help gives +5 Dominance when chosen, including the three that start a task
  (pirate problems, serf rebellion, overseas slave trade), which today give nothing until the task ends; a task's
  success and failure keep their effects. Tuned so that, over 10 years in seeds 1-3 with all four members in:
  - helping with every Federation event and meeting its tasks, with no bribes, raises Dominance from its start;
  - helping with every event but failing its tasks roughly holds it;
  - ignoring every event lets it fall below 30 within 2 years, as today.
- **Bribes** stay: 50 gold, +5 Dominance, +10 relation, once a year per member.
- **The AI's Seirone** answers the same events by its usual choice; the soak prints its Dominance's danger months
  against 17c's 174, 452 and 175, without asserting them (my call, after the builder check: the AI scores a task
  by a flat chance and never sends fleets or armies to meet one; teaching it to is not in this phase).

## Wiki and docs (every PR)

- **18a:** the armies, navy, battles and decisions wiki articles show the new panels; 10, 11, 12 and 17 get "As
  built in Phase 18a".
- **18b:** 16 gets "As built in Phase 18b".
- **18c:** a wiki article on settling (or the colonization article extended), the Federation article's events
  and odds; 06, 15 and 16 get "As built in Phase 18c".
- The roadmap gains Phase 18 (three PRs) before art, sound and release, renumbered 19.

## Non-goals

- Taking unowned land by force, or settling the New World's native regions as anyone but Leon.
- New Federation events, or changing what each event's options do beyond their roll, cooldown and the +5 on the
  task-starting helps.
- The AI pursuing tasks (sending fleets or armies to meet one).
- Changing battle, supply or siege rules: 18a only shows them; 18b only moves the AI's armies.
- Reworking the event pop-ups other than the siege notice.
- Reloading old saves: saves from other versions are refused until the release.

## Anti-goals

- **Numbers that disagree:** an army's or battle's shown power must be the number the rules use; a test checks
  the panel against the battle's own breakdown.
- **Missed captures:** a card replaces the pop-up, so no capture the player used to hear of goes unheard.
- **AI armies that won't fight:** gathering must not pull an army off a siege, out of a battle or away from
  defending its own land under attack.
- **A land grab:** settling never takes land someone owns, and never lets two countries settle one province.
- **A Federation that can't fail:** ignoring the members still loses it; only answering holds it.
- **A slow year:** the AI's gathering and settling keep a year of all-AI play within the existing timing tests.

## Completion criteria

For each PR, as well as the roadmap's "Done for every phase":

- **18a:** Component tests show an army's totals with and without a commander and its regiments' rows, a fleet's
  totals and ships, a battle's lines matching its power breakdown, a capture card (both ways) that doesn't stop
  the clock and centres the map, and the Ongoing section listing a task (with what it needs and months left) and
  an expedition. An e2e test takes a province by siege with the clock running and sees its card.
- **18b:** Unit tests pin gathering (moves to a nearby army and merges within supply; never from a siege, battle,
  retreat or landing) and recruits joining an army. The soak passes and prints the small-army counts, which fall
  against master's.
- **18c:** Unit tests pin settling (who may, the cost, the stages, one site per province, non-core or core back,
  not colonial) and the AI settling; the Federation's roll, cooldowns and the three Dominance targets. The soak
  passes and prints Seirone's danger months. An e2e test settles a broken-away province.
- All of `format:check`, `lint`, `typecheck`, `test`, `build`, `build:e2e` and `test:e2e` pass, and the soak
  passes, for each PR.

## Left to the builder

- Layout and styling of the new panel sections, within the sketches agreed in discussion.
- How the Federation's roll is written in the data, and the final roll and cooldown values that meet the targets.
- The gathering's "much smaller" and "a few steps", tuned in `ai.json` to the soak.
- Each new localization key and its English text.
