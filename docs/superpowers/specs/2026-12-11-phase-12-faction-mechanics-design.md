# Phase 12: Faction Mechanics (Design)

Date: 2026-12-11. Status: awaiting the developer's approval.
Roadmap: [Phase 12](../../design/roadmap.md). Source docs: [Faction Mechanics](../../design/15-faction-mechanics.md)
(every meter and its proposed numbers), [Factions](../../design/02-factions.md) (goals, relations, the Kush
kingdoms), [Events and Decisions](../../design/14-events-decisions.md#national-events) (each faction's events
and decisions), [Government](../../design/06-government.md#rebels) (population, rebels, the great revolts),
[Diplomacy](../../design/08-diplomacy.md) (the federation, breaking treaties), [Navy](../../design/12-navy.md)
(raids, dominance, pirates), [Units](../../design/10-units.md) (Slave Infantry, the federation cavalry,
Eccitian Legionaries), [UI and Controls](../../design/17-ui-controls.md) (the top bar's faction meter). Builds
on the merged Phases 1-11.

## Intent

Until now every kingdom plays the same way with different numbers. Phase 12 gives each faction its **flaw as
its signature mechanic**, so that playing it feels like being that country at that moment in its history. The
developer described each one (2026-12-11):

- **Aidmir: defending a falling empire.** Busy with internal matters; much of the time the player spends
  gold, troops and attention on keeping order, not on expanding. The size of the slave population next to the
  free Aidmirii is always a worry. Neighbors test the water, pirates raid the shores, Muberk is quiet but must
  be watched, Seirone looks for unrest in the north to reclaim its homeland, and the Eccitians want to split
  away. The slave economy pushes Aidmir to expand, but holding what it has eats everything: **the trap Aidmir
  is caught in.**
- **Seirone: a people in exile who want to go home.** Most Seironians trace their roots to Aravell; they fled
  north to escape slavery, and many believe their struggle ends when they go home. The Kush are distant,
  profitable trade partners (the Black Forest lies between, so no rivalry). Mercian pirates raid as far as
  the north, so Seironians resent Mercia, but have no direct interest in it.
- **Leon: growing pains at a crossroads.** A young kingdom that expanded fast; many of its people moved to
  the New World for a better life, mixed with the locals and are slowly drifting apart. There are now more
  colonials than mainlanders (3.06M against 1.23M in the 149 scenario). Leon either gets over its growing
  pains and becomes a rising power, or fails and shrinks back to the periphery. It develops its colonies while
  Mercia and Muberk threaten, and keeps an eye on Aidmir.
- **Mercia: pirates and merchants on islands nobody can reach.** The sea protects it; only the great
  Aidmirii emperors ever conquered the isles. The land offers little, so the economy runs on trade and
  piracy, which is dangerous but very profitable; Leon's colonial cargo and Aidmir's and Muberk's ships are
  easy prey. Mercia needs room but the land is taken: the crown looks at Leon's colonies and at Eccitia, while
  the Merchant Council wants to stick with piracy and trade, which work. **That is where crown and Council
  clash.**
- **Muberk: a fragile peace.** The empire shrank after losing the war. It restored its ties with the Kush but
  is not on good terms with its neighbors. The Emperor and the Patriarch never stop quarreling. The empire
  wants to keep this fragile peace until it is ready to reclaim its former glory.
- **Kush: a rich land that keeps itself divided.** Far from everyone, the Kush kingdoms have always been busy
  with each other. When one rises, its neighbors ally against it, so no one has ruled all of Kush. Muberk has
  been a profitable trade partner for a century, and Seirone's merchants come through the Black Forest. Each
  kingdom chooses between a comfortable present and the hard road to unification. Kush slavery is woven into
  caste and religion, so it is **more stable** than Aidmir's enslavement of conquered regions.

**Every faction stands between a safe path and an ambitious one** (Aidmir: hold or expand; Muberk: peace or
glory; Leon: rise or shrink; Seirone: build the council or strike for Aravell; Mercia: piracy or conquest;
Kush: comfort or unification). Everyday play is emergent: the meters, levers and events push and pull. Where
the ambitious path is a real commitment, the faction has one **committing decision** that turns on its
rewards and its dangers.

The world stays still until the AI arrives in Phase 13. **The outside pressure reaches the player as events**:
border incidents, demands, raids, Seirone backing unrest in Aravell. Phase 12's events carry that pressure as
well as the internal meters.

"Readable systems" stays a pillar: every meter shows its value, its monthly change and that change's causes;
every effect a meter gives shows in the tooltip of the number it changes ("Balance of Power: +8% attack");
every new term links to the wiki.

## Delivery: four PRs

| PR | Branch | What it delivers | What the developer plays |
|---|---|---|---|
| **12a** | `phase-12/meters` | The shared machinery: factions in data, meters (drift, inputs, bands, effects), the meter event effect and conditions, the Faction panel and the top-bar meter, dormant countries, the **great revolt**. **Muberk:** Balance of Power, its events, the trade events, **Restore the Empire**, the civil war. **Mercia:** Merchant Council power, peacetime raids, the Raiders event, Council orders, the Royal Prerogative, cheap treaty breaking, **the Crown's Ambition** | Play Muberk and hold the balance through the events, or tip it into civil war and fight it out. Play Mercia, raid in peace and watch the Council grow until it orders you out of your war |
| **12b** | `phase-12/slaves` | **Free and slave population** (Aidmir and Kush), Slave Infantry from slaves, the slave share's weight on stability. **Aidmir:** legitimacy per region, suppression, pardons, the slave rebellion, **Eccitia** (Legionaries and the Free Tribes), Aidmir's events including the outside pressure. **Kush:** caste rigidity and its events | Play Aidmir and spend your years holding regions together while legitimacy slips and the neighbors probe |
| **12c** | `phase-12/federation` | **Seirone:** coal (a new resource, mines in coal provinces, trade), Federation Dominance and membership, bribes, the federation cavalry, members leaving and refusing, the federation events and the yearly Council meeting, **Reclaim Aravell** (the Council's subject and the decision), Aravell's unrest as events, tasks (an event's mission with a deadline). **Kush:** unification, the coalition against a rising kingdom, **Claim the Kush Throne**, **Form the Kush Empire** | Play Seirone, build the council and strike for Aravell. Play a Kush kingdom, claim the throne and fight the coalition |
| **12d** | `phase-12/colonies` | **Leon:** Bond with Colonies, emigration, exploring and settling native land, native responses, the expedition, the colonial link (dominance on the colonial sea lanes), the colonies breaking away | Play Leon at the crossroads: develop and hold the colonies, or lose them |

Each PR goes through the usual workflow (plan, approval, build, review, PR) and is play-testable on its own.
Until a faction's PR lands, its top-bar meter stays the grey placeholder.

## Decided with the developer (2026-12-11)

- **The feel of each faction** is as written in Intent; where the docs disagree, Intent wins. In particular
  Aidmir keeps both "keep expanding" and "hold what it has": the slave economy pushes outward, holding eats
  everything. [Factions](../../design/02-factions.md#faction-goals)'s Aidmir goal is reworded to say so.
- **Safe versus ambitious:** emergent everyday play, plus one explicit committing decision where the
  ambitious path is a commitment: Seirone (the Council's Reclaim Aravell), Kush (Claim the Kush Throne),
  Muberk (Restore the Empire) and Mercia's crown (the Crown's Ambition). Leon has none: its crossroads is the
  bond itself.
- **Approach A** (see Approaches): the meters are one kind of thing in data; the special systems are code.
- **Order:** 12a Muberk and Mercia with the shared machinery; 12b Aidmir and Kush caste; 12c Seirone and Kush
  unification; 12d Leon.
- **Leon's colonies:** every building finished in a colony raises the bond, and a colony's manpower scales
  with the bond (100% of a mainland province's at bond 100, 50% at 50).

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | **Shared meters in data, special systems in code.** Each meter has a range, a start, a monthly drift, named inputs and bands that give named effects, read by the formulas that already exist (the research pattern). Events and decisions get one effect and one condition that work on any meter. One Faction panel shows any meter. Coal, slave population, colonization, great revolts, federation membership and Kush unification are code | The machinery comes first, in 12a. After it each faction is mostly data and events, a mod can tune or add a meter, and every meter reads the same way |
| B | Each faction its own module, panel and event effects | The first faction ships sooner; six meters look and behave six ways, events need an effect per meter, nothing carries to a mod |
| C | Meters as plain counters moved by events, all logic in event data | Least code; can't express continuous effects (Balance sliding from +5% to +15%), per-region legitimacy, or coal and slaves feeding production, and the tooltips can't say why a number changed |

## Goals

### 12a: meters, Muberk and Mercia

1. Countries have a **faction** in data; each faction names its meters; a country's meters live in its state.
2. Meters drift monthly by their inputs, sit in bands whose effects feed existing formulas, and show their
   value, change and causes in the top bar and the Faction panel.
3. Events and decisions can move a meter, test it, and use the new effects this phase needs (relations,
   claims, treaties, great revolts, forced peace).
4. A **great revolt** raises several provinces together with a shared army; beaten, it ends; unbeaten, its
   provinces break away together into a **dormant country** that wakes as a normal country.
5. Muberk's Balance of Power, events, trade events, Restore the Empire and civil war work.
6. Mercia's Council power, peacetime raids, Raiders, Council orders, the Royal Prerogative, the Crown's
   Ambition and cheap treaty breaking work.

### 12b: slaves, Aidmir and Kush caste

1. Provinces in Aidmir and Kush have a free and a slave population; every formula that reads population
   reads the right one.
2. Slave Infantry is recruited from slaves; the slave share weighs on stability (Aidmir) or doesn't (Kush).
3. Aidmir's legitimacy per region, suppression, pardons, slave rebellion, Eccitia and its events work.
4. Kush caste rigidity and its events work.

### 12c: Seirone and Kush unification

1. Coal is a resource: mined, traded, burned by Seirone's army, with its bonuses and penalties.
2. Federation Dominance, membership, bribes, the cavalry gate, leaving and refusing, the events and the
   yearly Council meeting work, with tasks.
3. Reclaim Aravell works as the Council's subject and as the decision, with Aravell's unrest as events.
4. The Kush coalition, Claim the Kush Throne and Form the Kush Empire work.

### 12d: Leon

1. Bond with Colonies, its effects, emigration and the colonial link work.
2. Exploring and settling native land, the natives' response and the expedition work.
3. The colonies can break away together.

## Rules: the shared machinery (12a)

Numbers below are **starting values in data** (`content/base/common/factions.json` and the files named),
adopted from the doc's *(Proposed)* tuning; the developer tunes them by playing.

### Who runs the meters

- **Only the player's country runs its meters** until Phase 13 *(an AI that can't respond would only drift
  into revolts nobody plays; the same rule as research and pirates)*. Other countries keep their starting
  meter values, frozen; nothing reads them except where a rule below says so, and their bands give no
  effects.
- **Faction events and decisions are the player's only** *(builder's call, 2026-12-11)*: each faction event
  and decision is gated to the player's country, so a frozen AI meter never passes a condition and no AI
  takes a default that opens a war. The outside pressure comes from the player's own faction's events (Aidmir's
  pool has "Mercian raiders on the coast", not AI Mercia raiding).
- **Slave population is a province fact, not a meter**: every country's formulas respect it (12b).

### Factions

- `countries.json` gains `faction`: `seirone`, `aidmir`, `leon`, `mercia`, `muberk`, `kush` (all 12
  kingdoms), `federation` (dagoria, white_mountain, ipiron, sarga), or none. Events' and decisions' `who` may
  name a faction as well as country ids.
- `factions.json` lists each faction's meters. A faction with no meters (the federation minors) has no
  Faction panel content.

### Meters

A meter is data:

| Field | Meaning |
|---|---|
| `id` | `balanceOfPower`, `councilPower`, `legitimacy`, `casteRigidity`, `federationDominance`, `bond` |
| `scope` | `country` (one value) or `region` (one value per region it covers: Aidmir's legitimacy) |
| `min`, `max`, `start` | Range and start; the scenario may override `start` per country (each Kush kingdom's rigidity) |
| `drift` | A flat change per month |
| `inputs` | Named monthly inputs with their amounts (see below) |
| `bands` | Value ranges, each with effects; an effect's amount is fixed or **slides linearly** across the band ("+5% at 61 to +15% at 85") |
| `covers` | For `bond`: which provinces its effects apply to (Leon's colonies); otherwise the whole country |

- **Monthly step, on the 1st**, after the economy's month: value += drift + Σ inputs, clamped to the range.
  Events and decisions move it at once.
- **Inputs** are a code registry, like research's stats: each input has a name, a formula and a line in the
  tooltip. 12a registers `perActiveTradeRoute` (Council) and `eventLean` (Balance's lean toward the side the
  last event favored, for 24 months); later PRs add theirs. An input in data that isn't registered is a load
  error.
- **Effects** use one stat registry shared with research: `researchBonus`'s call sites ask one lookup that
  sums research and faction bonuses, and the tooltip lists each source on its own line. 12a adds the stats it
  needs: `army.attack`, `army.defense` (research has them), `stability.target` (points), `trade.income`
  (percent of trade gold, tariffs included). Later PRs add `production`, `tax`, `manpower`, `luxuries`,
  `army.speed`. A band effect with an unregistered stat is a load error.
- **Triggers:** a meter may name what happens at a value (`belowRevolt`, `atZero`, `beyond`): a revolt risk,
  a great revolt, an event. Each is a named code hook, listed per faction below.

### Events and decisions: the new tools

- **Conditions:** `meterBelow` / `meterAtLeast` (with `region` for a regional meter; for an event on a
  province, the province's region), `faction`, `atWar`, `ownsRegion`, `hasDecision` (taken before).
- **Effects:** `meter` (move by an amount; regional meters use the event's province's region),
  `relation` (with a named country, a faction, or "the target"), `claim` (a war claim on a country, with
  the diplomacy system's expiry), `treaty` (sign or break a named treaty kind between named countries),
  `greatRevolt` (start one, by cause), `forcedPeace` (end the current war as a white peace), `slaves` (12b),
  `task` (12c), `declareWar` (below), `routeRelationship` (move the trade relationship of the player's
  routes with a named partner). Each effect shows in the option's tooltip as the existing ones do.
- **`declareWar`** *(builder's call)*: declares the war at once on a named country, with a claim the effect
  grants (so no unjustified-war stability cost), skipping the relation threshold and diplomatic power; a
  treaty in the way is broken at the breaker's normal cost (Mercia's cheap one). An event that carries it
  has the condition "not at war", since there is one war at a time.
- **A held decision** *(builder's call)*: a committing decision is **once only** (it can't be taken again),
  and the effects it names as lasting are **permanent** from then on, recorded by `hasDecision`. Restore the
  Empire, the Crown's Ambition, Claim the Kush Throne and Reclaim Aravell all work this way.
- **Faction events and decisions** live in `content/base/common/events/<faction>.json` and
  `decisions.json`, `who` naming the faction.

### Great revolts and dormant countries

- **A dormant country** is a country in `countries.json` with `dormant: true`: no provinces at the start,
  its own color, roster, government and name key. 12a adds Muberk's two (the Emperor's faction and the
  Patriarch's faction); 12b Aidmir's (a free Aravell, a free Midland); 12d Leon's colonies. Eccitia's Free
  Tribes are the existing `eccitia`.
- **A great revolt** has a cause, its provinces, a dormant country (or an existing one, for Eccitia) and
  its rebel armies:
  - Its provinces go into revolt together (outside the economy, as today).
  - Each gets rebels as today (1 regiment per 10,000 people), plus, for a **civil war**, a share of the
    player's army that defects: a third of each army's regiments (rounded down; at least one from any army of
    three or more), joining the rebels of the risen province nearest to that army.
  - Rebel armies don't march (no AI), pay nothing and take no attrition, as today.
  - **Beaten:** when every army of the revolt has been beaten, it ends: its provinces come back to the
    economy with +5 local stability for 12 months, and its cause's ending applies (the civil war resets the
    Balance to 50).
  - **Unbeaten:** after its cause's wait (6 months; the slave rebellion 1 month, see 12b) its provinces still
    risen break away together to the dormant country, which **wakes**: it owns them, its rebel armies become
    its armies, it gets a ruler (generated, like an heir), relations 20 with its former owner, and the
    former owner gets a claim on it. From then on it is a normal country.
  - **After a breakaway** *(builder's call)*: the cause's meter resets (Balance to 50; a lost region's
    legitimacy is gone with it, and a region retaken later starts at 30; the bond keeps covering any colonies
    left and resets to 30). The same cause can rise again later: its provinces go to the same country if it
    still exists, or wake it again if it was conquered.
  - The player hears it rise, and end or break away, as notices; the Government panel lists the great
    revolt with its provinces and armies.
- Only the player's provinces have great revolts (rebels already work that way).

### The Faction panel and the top bar

- The top bar's grey "Faction meter" placeholder becomes the player's main meter (value and monthly
  change). Its tooltip lists the change's causes and the current band's effects. A regional meter shows the
  lowest region ("Legitimacy: Aravell 34").
- Clicking it, or its hotkey, opens the **Faction panel**: every meter of the faction with its value, band,
  monthly change and causes, effects, a small scale showing the bands (as in the doc's diagrams), the
  faction's decisions with their conditions, and, for regional meters, one row per region.
- A map mode is not needed in 12a; 12b adds a **Legitimacy** map mode (regions shaded by value).

## Rules: Muberk (12a)

- **Balance of Power**, 0 (Patriarch) to 100 (Emperor), starts at 50.
  - Bands: **40-60 balanced**: +5% attack and defense, +5 stability. **61-85 Emperor strong**: attack and
    defense slide from +5% to +15%, stability from +5 to -10. **15-39 Patriarch strong**: stability slides
    from +5 to +15, attack and defense from +5% to -10%. **Beyond 85 or below 15**: civil war.
  - **Lean:** an event that favors a side also starts `eventLean`: 0.5 a month toward that side for 24
    months, replaced by the next such event.
- **Civil war** (a great revolt): above 85 the Patriarch's faction rises, below 15 the Emperor's. It takes
  about a third of the provinces: the provinces furthest from the capital by path, never the capital,
  until a third of the provinces are taken. Beating every army resets the Balance to 50; losing gives those
  provinces to the dormant faction's country.
- **Events** (`events/muberk.json`): from the doc: choose the Emperor's or the Patriarch's side; events that
  strengthen a side or cost gold, food or stability; **trade events** that raise the trade relationship of
  Muberk's routes with one partner and lower another's (`routeRelationship`, firing only while Muberk has an
  active route with that partner, so the choke on Muberk's trade income is real), or cost gold or food to keep
  a route's relationship. Plus the outside
  pressure: Aidmir's border garrisons, a Kush embassy asking for favor, Leonese ships in Muberk's waters.
  About 10 events.
- **Restore the Empire** (decision, Muberk's committing one): needs the Balance between 40 and 60, stability
  50 or more, 300 gold, not at war; once only. Effects: war claims on Aidmir (the Midland claim refreshed)
  and on Leon; **permanently** +10% attack, and **while at war, the Balance leans 0.5 a month toward the
  Emperor** (war empowers him), so a long war risks the civil war; relations -15 with Aidmir, Leon and Mercia.
  Its events: the Patriarch preaches against the war.

## Rules: Mercia (12a)

- **Merchant Council power**, 1-100, starts at 55. Drift +0.2 a month, `perActiveTradeRoute` +0.05 a month
  per active route, `raids` +1 a month per Mercian fleet that raided that month, Raiders successes +3.
  - Bands: **below 30**: -20% trade income. **30-69**: none. **70+**: +20% trade income, and Council orders
    can't be refused.
- **Peacetime raids:** Mercia's raid mission works at peace against any country it has no treaty with
  (today it needs a war). Each month a fleet raids at peace, relations with each victim fall by 2. Other
  countries' raids are unchanged.
- **Raiders** (event, from the doc): sabotage a neighbor (Aidmir, Leon or Muberk) with pirates disguised as
  merchants raiding a random shore province. Success chance starts at 70% and loses a third for each of a
  fortress, an army of the target's there and a fleet of the target's in a sea zone the province touches: 0%
  with all three. Success: gold (the province's 3 months of tax) and Council +3. Failure: relation -20 with
  the target, and if it falls below 30 the target gains a claim on Mercia.
- **Orders from the Merchant Council** (events while Council power is 50+): declare war on a rival
  (`declareWar`; one event per rival in data, Leon, Muberk or Aidmir, firing only at peace), end the current
  war (a forced white peace; only at war), embargo a country. Refusing costs 10 stability and -5 Council;
  at 70+ the refuse option is greyed ("The Council can't be refused"). Obeying pays gold at once *(builder's
  call: the doc pays "on success", which would need a war's outcome to be tracked back to the order)*.
- **The crown's land wars:** while Mercia is at war and Council power is 70+, trade income takes another -10%
  and the Council issues an "end the war" order on a 1-in-6 monthly chance.
- **The Royal Prerogative** (decision): 100 gold and -10 stability for Council -15; 3-year cooldown.
- **The Crown's Ambition** (decision, Mercia's committing one): needs Council power below 50 and 200 gold.
  Effects: war claims on Leon and on Eccitia; the Council's monthly drift doubles for 5 years (the merchants
  organize against the crown). The Estrangement event waits for Phase 13 (it needs wars between AIs).
- **Cheap treaty breaking:** when Mercia breaks a treaty the partner's relation falls by 15, not 30; every
  other country's still falls by 5. A per-country override in `diplomacy.json`.

## Rules: slaves, Aidmir and Kush caste (12b)

### Free and slave population

- Provinces of countries whose faction is `aidmir` or `kush` have a **slave population** beside the free
  one. The 149 scenario gives each such region a starting slave share; the shares are tuned so that
  Aidmir's and each Kush kingdom's starting monthly tax stays within ±10% of today's. The rule is on tax, not
  net gold: net moves further, since costs stay (the developer's ruling of 2026-12-13).
- **Slaves:** eat food; pay no tax; give no manpower; want no luxuries; add **slave labor**: the province's
  production (farms, mines, workshops) +1% per 2% of its people who are slaves. Growth and movement apply to
  both parts in proportion.
- **Slave Infantry** costs 1,000 slaves from the recruiting province instead of manpower; without 1,000
  slaves there, it can't be recruited ("Not enough slaves here"). Lost regiments don't return slaves.
- **Conquest:** Aidmir turns 30% of a conquered province's free people into slaves; a Kush kingdom turns
  rigidity × 0.2% (0-20%).
- **The slave share weighs on Aidmir:** national stability target -1 per 5% the country's slave share is
  above 30%, shown as "Slaves: -4". Kush pays nothing for its slaves.

### Aidmir's legitimacy

- **Regional**, 0-100, over every region where Aidmir owns provinces **except its home region `aidmir`**
  (the freemen rule there). Starts at 60, Eccitia 55. Drift -0.5 a month; a region whose slave share is above
  40% loses another 0.5.
- **Slave Infantry** recruited in a region: -2 there.
- **Suppression:** each month an army of only non-slave regiments stands in a region's province: +2 that
  region, and 1% of the army's men and 1% of the region's slaves die.
- **Pardon slaves** (event, on a province): free 10% of its slaves (they join the free population): +5
  legitimacy there, +2 stability.
- **Below 20:** each province in the region adds (20 - legitimacy) × 0.5% to its monthly revolt risk.
- **At 0:** the **slave rebellion**: a great revolt of the region's provinces, breaking away after 1 month
  unless an army of Aidmir's is in the region by then (it then waits the usual 6 months to be beaten). Aravell
  and the Midland go to their dormant countries; the Great Desert's to unowned land *(no country there)*.
- **Eccitia:** Eccitian Legionaries can only be hired while Eccitia's legitimacy is 50 or more ("Eccitia's
  loyalty is too low"). At 0 the great revolt hands the region back to the existing Free Tribes (`eccitia`).
- **The Legitimacy map mode** shades Aidmir's regions by value.
- **Events** (`events/aidmir.json`): Pardon slaves, Slave traders, the existing Freemen event, Eccitian
  unrest, and the outside pressure: Muberk's patrols at the border (a war-claim scare: pay to calm or lose
  relations), Seirone's agents in Aravell (Aravell legitimacy -5 unless you pay), neighbors probing a weak
  garrison, Mercian raiders on the coast (the existing pirate invasion). About 12 events.

### Kush caste rigidity

- **Country**, 0-100, start per kingdom in the scenario (40-80). Effects slide across the whole range:
  production +0% (0) to +20% (100); tax +20% (0) to +0% (100); stability target -10 (0) to +10 (100), so
  loose castes pay in stability for their tax (the developer's change of 2026-12-13; it was +10 to -10).
- **Loosening frees slaves:** when rigidity falls, each province's slave share falls to at most rigidity ×
  0.2% of its people, the freed joining the free population.
- **Events** (`events/kush.json`): loosening proposals (talent, taxation, too many slaves) with matching
  refusal penalties, a hardening one, Kush trade events, and events that grant claims on other Kush kingdoms.
  About 8 events.

## Rules: Seirone and Kush unification (12c)

### Coal

- **A new resource** with a stock, a top-bar entry and a trade value. Provinces with a new map feature
  `coal` (hand-placed in `map/provinces.json`, mostly in the north: Seirone, Dagoria, the White Mountain, a few
  elsewhere) make **1 coal a day per mine** there, beside its minerals. Deep Mining's efficiency applies.
- **Only Seirone burns coal:** 0.05 a day per regiment, 0.5 per Battle Engine regiment, drawn from the
  stock daily.
- **Met share** = coal burned ÷ coal wanted over the month. Fully met: +10% production and +10% army speed;
  both scale down with the met share; below 50% met, production -10% instead. Battle Engines fight at half
  attack while the met share is below 50%.
- Coal is a trade good: Seirone can buy it on routes like minerals.

### The federation

- **Membership becomes state:** the five members at the start; a member can leave (below). Every rule that
  reads `isFederation` reads the state.
- **Federation Dominance**, 0-100, starts at 50; drift -1 a month (-0.5 after staying, below).
- **Bribe** (a decision per member): 50 gold for +5, once a year per member.
- **Below 30:** the federation cavalry can't be recruited or hired (Dagorian Nomads, Knights of the White
  Mountain: "The federation won't send its riders"); each month a 2% chance one member (the lowest
  relation) **leaves**: it loses the federation's pact, customs union, access and docking with Seirone.
- **Refusing:** when Seirone calls its allies to war, an ally that is a member with relation below 50, or
  with dominance below 40, refuses (as today, a refusal breaks the alliance) and dominance -5.
- **Federation events** (`events/federation.json`), from the doc: Financial problem, Pirate problems (a
  task), Stop slave trade, Harsh winter, Knights and serf rebellion (a task), Overseas slave trade (a task,
  after the ban).
- **The yearly Council meeting** (an event once a year): Seirone picks the subject: friendship (always),
  non-aggression among members (40+), customs union among members (60+), **Reclaim Aravell** (90+):
  alliances among all members, a war claim on Aidmir, and every member joins Seirone's next war on Aidmir.
- **Tasks:** an event option can start a task: a condition (hold dominance 75+ in named zones, have an army in
  a named country's province, build infrastructure in a province) and a deadline; met in time, its success
  effects; else its failure effects. The Faction panel lists open tasks with their deadlines.
- **Aravell's unrest** (events, Seirone's committing path when Aidmir is not the player): exiles in Aravell
  ask for help; paying gives a claim on Aidmir and an "Aravell stirs" modifier making Aravell's provinces
  -15 local stability for Aidmir and conquered Aravell provinces core in 5 years instead of 10.
- **Reclaim Aravell** (decision): owns every Aravell province. Effects: cores on the region at once, +20
  stability, a global notice; then the **Leave or stay** decision: leave (dominance removed, cavalry lost, the
  federation continues among the others) or stay (dominance drift halves).

### Kush unification

- Cores on a whole Kush region already come from holding it (Phase 9c).
- **The coalition:** when a Kush player kingdom holds more than 1.5× its starting provinces, or takes Claim
  the Kush Throne, every other Kush kingdom drops its relation with it by 20 and signs defensive pacts with
  its Kush neighbors (a notice: "The Kush kingdoms unite against you"). Attacking one brings the others in
  through the defensive-pact rule that exists.
- **Claim the Kush Throne** (decision, Kush's committing one): needs a whole Kush region, stability 40+, 200
  gold. Effects: war claims on every Kush kingdom, +10% manpower, the coalition at once.
- **Form the Kush Empire** (decision): owns every province of the five Kush regions. Effects: the country's
  name becomes the Kush Empire, its ruler's title Emperor (Empress) of the Kush Lands, +10% manpower, +10%
  trade income, +10% research, relation -10 with Muberk, a global notice. Caste rigidity stays.

## Rules: Leon (12d)

- **Bond with Colonies**, 0-100, starts at 60; drift -0.5 a month (the cultures drift apart). Covers Leon's
  **colonies**: the `leon_colonies` and `eastern_isles` regions and every province Leon settles.
  - **Manpower follows the bond** *(developer, 2026-12-11)*: a colony gives its manpower × bond ÷ 100. At 100
    it gives as much as a mainland province of its size, at 50 half, at 0 none. The top bar's manpower
    tooltip shows the line ("Bond with Colonies 62: colonies give 62% of their manpower").
  - Bands: **50+**: the colonies' production and luxuries +10%, sliding to +25% at 100. **Below 20:** each
    colony adds (20 - bond) × 0.5% to its monthly revolt risk. **0:** the colonies break away together (a
    great revolt to the dormant colonial country, 6 months).
  - Inputs: **+2 per building finished in a colony**, infrastructure levels included *(developer,
    2026-12-11: every building counts, not only infrastructure)*; +3 per colony settled; and **the colonial
    link**: -1 a month while Leon's average dominance over the colonial sea lanes (named zones in data) is
    below 50%.
- **Emigration:** each year the mainland loses 0.2% of its people to the colonies (doubled while
  stability is below 40), spread over the colonies by population.
- **Colonization** (Leon only), on unowned land next to a Leon colony (the jungle and the Unknown Land):
  - **Explore:** 30 gold, 10 food, 4 months. Then the natives respond: 40% welcome, 40% trade, 20% resist
    (a native rebel army appears there and must be beaten).
  - **Settle:** 50 gold, 20 food, 1,000 manpower, 12 months; the province becomes Leon's colony with a
    starting population.
  - Jungle and mountain provinces cost and take 50% more.
- **Events** (`events/leon.json`): Request from colonies (a task), the Expedition (also a decision, 5-year
  cooldown; 25% / 50% / 25%), colonial grievances, and the outside pressure: Mercian raiders on the colonial
  lanes, Muberk's demands at sea, Aidmir's envoys. About 8 events.

## UI

- **Top bar:** the faction meter as above; a coal entry for Seirone (12c).
- **Faction panel:** as above; one hotkey (a free letter, listed in the controls wiki article and the Esc
  menu's key list).
- **Province panel:** free and slave population (12b), legitimacy for Aidmir's regions (12b), "colony" and the
  explore and settle actions for Leon (12d).
- **Military panel:** Slave Infantry's slave cost, the cavalry and Legionary gates with their reasons.
- **Navy panel:** a raid at peace shows its relation cost (12a).
- **Government panel:** great revolts with their provinces, armies and countdown.
- Every new visible string goes through localization keys.

## Data

- `content/base/common/factions.json`: factions, meters, bands, inputs, triggers, faction-level settings
  (Mercia's break cost lives in `diplomacy.json`).
- `countries.json`: `faction`, `dormant`; the dormant countries.
- `scenarios/149/scenario.json`: meter starts that differ (Kush rigidity), slave shares by region (12b), the
  colonial sea lanes (12d).
- `map/provinces.json`: the `coal` feature (12c).
- `events/<faction>.json`, `decisions.json`.
- Zod schemas in `src/data/content/`; load errors for unknown meters, inputs, stats, factions, regions,
  zones and dormant countries.

## Non-goals

- AI countries running their meters (Phase 13); Estrangement and any war between two AIs; the Kush Empire's
  own event chain; Muberk's AI switching to containment.
- Attacking a fellow federation member (stays impossible, as today); a member rejoining; Seirone restyling
  itself the Kingdom of Aravell.
- The coal supply depot (Battle Engines simply need coal).
- Society classes beyond free and slave (after the MVP).
- New art: the panel and map mode use the existing UI style.

## Anti-goals

- **A meter that only shows a number.** Each one must change play: its bands feed real formulas, its levers
  are things the player does, its failure has teeth.
- **An unreadable number.** Every value a meter changes shows that meter's line in its tooltip; every
  monthly change lists its causes.
- **Breaking the base game.** With the slave split, every faction's starting monthly tax stays within ±10%
  of today's; a two-year run of each faction stays deterministic and inside today's speed budget.
- **A still world that punishes for nothing.** Without the AI, no faction's meter falls into a great revolt
  in the first five years if the player plays reasonably (uses the levers the faction has).
- **Text in code.** Faction names, meter names, band names and all event text are localization keys.

## Testing

- **Unit:** each meter's monthly step with its inputs and clamp; bands' sliding effects at the edges; each
  stat's formula with a faction bonus beside research; each new condition and effect; great revolts (rise,
  defectors, beaten, broken away, the dormant country waking); per PR, its faction rules.
- **Base pack:** factions and meters load; each faction's two-year ledger adds up; Aidmir's and the Kush
  kingdoms' starting tax within ±10% (12b); the five-year anti-goal run per faction with a scripted
  "reasonable player" (pays the bribe, suppresses, takes the obvious event options); determinism from one
  seed; the speed budget.
- **e2e:** per PR one flow: 12a Muberk's Balance moved by an event into the Emperor band, the attack line
  in the battle tooltip; 12b Aidmir recruits Slave Infantry and Aravell's legitimacy falls by 2; 12c Seirone's
  coal top-bar entry and the bribe raising dominance; 12d Leon explores and settles a jungle province.

## Docs to update

Per PR, the docs it settles: 15 (an "As built" section per faction, *(Proposed)* values made decided), 14
(the events and decisions as built), 06 (slave population, great revolts), 02 (Aidmir's goal reworded; the
dormant countries), 08 (Mercia's break cost; the federation as state), 12 (peacetime raids), 04 (coal), 10
(the unit gates), 17 (the Faction panel and its key), the roadmap; wiki articles for every meter, the great
revolt, slaves, coal, the federation, colonization and each committing decision.

## Names still open

The developer names these later; each ships as a placeholder in `localization/en/` the developer can rename:
- **The Patriarch's name** (Muberk) and the two civil-war factions' names.
- **The Kush Empire's name** (placeholder "Kush Empire").
- The dormant countries: a free Aravell, a free Midland, Leon's colonial country.

## Left to the builder

- Data layout inside `factions.json`, the meter state's shape, the input and trigger registries.
- How the one bonus lookup sums research and faction sources at the existing call sites.
- The great revolt's state shape, which risen province a defecting army joins on ties, and how the dormant
  country's ruler is generated (as an heir is today).
- Exact event texts and the events' weights and cooldowns, within the counts above.
- The Faction panel's layout within the existing panel style; the hotkey letter.
- Which provinces get the `coal` feature (a handful in the north, a few elsewhere), the colonial sea-lane
  zones, and the starting slave shares, within the ±10% tax rule.
