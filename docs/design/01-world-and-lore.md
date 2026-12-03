# World and Lore

The game takes place in the **Second Age**. The campaign opens on 1 January of year 149, counted from the
peace treaty that ended the First Age (see [The First Age](#the-first-age)). The lore below explains
why each faction starts where it does and what it wants. Gameplay effects are in
[Factions](02-factions.md) and [Faction Mechanics](15-faction-mechanics.md).

## The world at a glance

```mermaid
flowchart TB
    subgraph North[The North]
        Seirone[Kingdom of Seirone]
        NF["Federation members: Dagorians, White Mountain, Ipiron, Sarga"]
    end
    subgraph West[The West]
        Aidmir[Aidmir Empire, incl. Aravell]
        Eccitia[Eccitia, conquered by Aidmir]
    end
    BF[Black Forest Tribes]
    Desert[The great desert]
    subgraph East[The East]
        Muberk[Muberk Empire]
    end
    subgraph South[The South]
        Leon[Kingdom of Leon]
    end
    Mercia[Duchy of Mercia, the southern isles]
    NW["The New World: Leon's colonies, native lands, the Unknown Archipelago"]
    Kush[Kush Kingdoms, far east]

    Seirone --- NF
    NF -- fortified border, mountains --- Aidmir
    Aidmir --- Eccitia
    Aidmir -- blocked by --- BF
    Aidmir -- blocked by --- Desert
    NF -- secret trade via the Black Forest road --- Kush
    Muberk -- official trade route --- Kush
    Leon -- sea route --- NW
    Mercia -. pirates raid .- NW
```

*The diagram shows relationships, not real positions. The actual layout will come from the map sketch (see
[Map and Provinces](03-map-and-provinces.md)).*

## Real-world inspirations

Each faction draws its flavor from real history. This guides names, art, music and unit looks. The factions
are original and don't follow real history.

| Faction | Inspired by |
|---|---|
| Northern Federation (Seirone and members) | The Baltic peoples, Poland, Finland and the Teutonic Order, with a steampunk touch |
| Aidmir | The Roman Empire, with a Chinese flavor |
| Midland (now held by Aidmir) | The Byzantine Empire |
| Muberk | The Ottoman Empire |
| Leon | Spain, and its Latin American colonies (the New World) |
| Mercia | England |
| Kush kingdoms | Indian kingdoms before the Mughal Empire |

## The First Age

The **First Age** was the age of Muberk's expansion. At its peak the Muberk Empire had pushed out in every
direction: it held part of the **Kush lands**, bordered the **Black Forest**, ruled **Leon**, and had taken the
old **Midland Kingdom**, the gateway between west and east.

### The war that ended it

- Muberk's armies relied heavily on **gunpowder weapons**, but Muberk couldn't make gunpowder itself. It
  imported it from the Kush lands, and its own Kush subjects could produce only a limited amount.
- Muberk went to war with **Aidmir**, and Aidmir defended far better than expected. The longer the war went
  on, the lower Muberk's gunpowder supply fell.
- Muberk offered to pay more, but the **Kush kingdoms refused** to sell. They would not drain their own
  strategic reserves.
- The **Emperor of Muberk made the fatal decision to attack the Kush lands** to seize gunpowder, and Muberk was
  now fighting on two fronts.
- Worn down, Muberk faced **revolts across its subject lands** and the war became many-sided. Most subjects
  eventually agreed to stay under the crown in exchange for more autonomy. **Leon**, whose religion was
  completely different from Muberk's, refused and broke away entirely.
- Exhausted by the two-front war and the rebellions, Muberk signed the **Treaty of Aurelopolis**, named
  after the Midland city where it was signed:
  - the **Midland** territory was ceded to **Aidmir**
  - Muberk gave up its rule over the **Kush lands**
  - Muberk recognized **Leon's independence**
- **Muberk's historians record this treaty as the end of the First Age.** Their reckoning became the common
  calendar: year 1 of the Second Age follows the treaty.

```mermaid
flowchart TD
    Peak[Muberk at its peak: Kush lands, Midland, Leon] --> WarA[War with Aidmir]
    WarA --> Long[Aidmir holds, the war drags on]
    Long --> Short[Gunpowder runs low]
    Short --> Refuse[Kush kingdoms refuse to sell more]
    Refuse --> WarK[Muberk attacks the Kush lands: two fronts]
    WarK --> Revolt[Subject revolts: a many-sided war]
    Revolt --> Stay[Most subjects stay, for more autonomy]
    Revolt --> LeonOut[Leon refuses and breaks away]
    Stay --> Treaty
    LeonOut --> Treaty
    WarK --> Treaty[Treaty of Aurelopolis: Midland to Aidmir, Kush lands freed, Leon independent]
    Treaty --> Age2[End of the First Age, year 1 of the Second Age]
    Age2 --> Reform[Muberk reforms: autonomy for subjects, Emperor and Patriarch split]
```

### Muberk's reformation

After the treaty, Muberk reformed itself:

- Subject peoples were given **more autonomous government**. This is why Muberk handles many cultures,
  languages and religions well today.
- The Emperor had been seen as **appointed by the gods**. The reform split the secular ruler from the
  spiritual one, creating the **Patriarch** beside the Emperor. Their rivalry is today's
  [Balance of Power](15-faction-mechanics.md).

## The fall of Aravell, the Northern Kingdom

- The king of **Aravell**, the old **Northern Kingdom**, died without an heir. The council could not
  agree on a successor, and lords from different regions each claimed the throne. A civil war among them
  lasted decades, the kingdom split into warring duchies, and pillage and slaughter became normal.
- **Duke Karic Priar IV of Villeas**, a cousin of the late king, saw that his army would not hold out much
  longer. He planned a mass exile to the north for his family, the alchemists he sponsored, and his
  subjects. While he held the fortified southern border, his eldest son **Aeslan Priar** led the refugees
  into the unknown northern land.
- Karic held long enough for his people to escape, and died in the siege. Aeslan swore to reclaim the
  homeland.
- Meanwhile **King Setrius of Aidmir** (the western kingdom) finished conquering Eccitia, invaded
  Aravell, and defeated its lords one by one. He then declared himself **Emperor of the West**.
  Northern survivors fled north, and some reached Seirone.

## Kingdom of Seirone

- In their first northern winter, the exiles survived with help from the **Seiranii**, the people native to the
  north. Aeslan married the Seiranii chieftain's daughter. Their daughter **Aelexanza** became the first Queen of
  **Seirone**, the Seiranii name for their land: "home of the Seiranii".
- Every new ruler of Seirone swears an oath: be loyal to the land, be faithful to the Northern Federation,
  keep friendship with the Seiranii, sponsor the alchemists, and reclaim Aravell.
- The land is rich in **iron and coal** but poor for farming, so trade within the Northern Federation is
  essential to survival.
- Years of sponsoring alchemy and of struggling to unite the Seirone Valley gave Seirone far better
  technology and specialized units than its neighbors, but few soldiers to recruit.
- **Army:** several types of heavy infantry form the backbone. **Rangers** are multipurpose elite soldiers
  who specialize in infiltration and guerrilla warfare. Seirone can hire **Dagorian nomads** (strong light
  cavalry) and the **Order of the White Mountain** (strong heavy shock cavalry), but cavalry is expensive
  and scarce. Its special unit, **Battle Engines**, are primitive steam war machines that carry gunpowder
  missile weapons or charge as shock cavalry with flamethrowers.

## The Northern Federation

An alliance of the small northern nations, formed to defend against Aidmir. It works as a **defensive pact
plus trade union**. Seirone leads it, and a **council** meets every year to make major decisions.

| Member | What it wants |
|---|---|
| Kingdom of Seirone | Restore Aravell, which would end its food shortage. |
| Dagorian nomads | Keep their dominance over trade with the east. |
| Order of the White Mountain | Keep its unofficial income from selling slaves to Aidmir and its standing in the western half of the federation. |
| Duchy of Ipiron | Keep Seirone and the Dagorians dependent on its food, and stop the White Mountain knights from raiding its villages for slaves. |
| Kingdom of Sarga | Same as Ipiron. |

On the surface it is a military and customs alliance, but because the members want different things, it
rarely agrees on anything.

## Aidmir Empire (the Western Empire)

- Originally the western kingdom. It annexed Aravell and a large part of Eccitia.
- It won the **Midland**, the old gateway between west and east, from Muberk in the treaty that ended the
  First Age.
- **Setrius I the Great** expanded southwest and north through many campaigns. His son **Setrius II**
  pushed east to the great desert and the dark forest, and presided over Aidmir's golden age: vast fertile
  land, huge slave labor, and a splendid court culture of art and literature.
- Aidmir rulers traditionally **adopted** a capable man as heir, so the empire always had strong rulers.
  **Emperor Marteu II** broke that tradition and gave the crown to his illegitimate son by a beloved
  concubine. The empire's decline began there.
- A strong bureaucracy keeps the empire running even under an unfit emperor.
- The economy runs on **slave labor**, so the empire needs to keep expanding to grow. But it has stalled:
  mountains and the fortified Seirone border block the north, the Black Forest blocks the northeast, and the
  desert blocks the east.
- Revolts keep breaking out in different regions, and the imperial army is spread thin keeping order.
- **Army:** cheap, weak infantry plus strong elite cavalry. Its special unit, the **Eccitian Legionary**, is
  an elite heavy-infantry mercenary from Eccitia. It is strong against almost everything except Battle
  Engines and War Elephants, but it is very expensive and requires Aidmir to keep control of Eccitia.

## Kingdom of Leon (the Southern Kingdom)

- Once ruled by the Eastern Empire (Muberk). Leon's religion was completely different from Muberk's. When
  Muberk's subjects revolted at the end of the First Age, the others settled for more autonomy, but Leon
  refused and broke away. The treaty that ended the First Age recognized its independence.
- Stuck between two large empires, Leon turned to the sea. It found the **New World** (a land something like
  Australia) and colonized most of its coast. Many Leonese moved there because it seemed more livable and
  safer than home.
- Leon's colonies spread along the coastlines. They stopped expanding south because it became too cold to
  settle, and moving inland is largely blocked by jungle and mountains. Native lands remain unclaimed.
- After generations, the mainland and the colonies have drifted apart culturally. Mainlanders are
  matter-of-fact, a bit sardonic and mostly urban. Colonials live on rural plantations and are more
  traditional and religious, with strong family bonds.
- Leon has a rivalry with Mercia. **Keeping the colonies loyal and holding naval dominance** are its biggest
  tasks, because its real power comes from the colonies.
- **Army:** strong pike phalanxes, slow but very durable, mixed with very mobile, versatile light cavalry.
  Heavy cavalry exists but is expensive and suits Leon's mostly mountainous land poorly. Its special unit is
  the **Hussar**.

## Duchy of Mercia (the southern isles)

- Ruled by a **Duke** (or Duchess) who is mostly symbolic. The **Council of Merchants** holds the real
  power.
- Mercia's history includes ruling duchesses since the great **pirate duchess who sent Leon's golden fleet
  to the bottom of the sea**.
- No one trusts Mercia, but it serves as a counterweight. It often betrays allies for its own gain. It
  claims to value honor and chivalry but treats chaos as a ladder: it joins wars that have nothing to do
  with it, then signs a treaty and leaves once it has what it wanted.
- Because it sits on islands, the sea protects it despite its reputation. (Eliminating it early would make
  the game more predictable, but the sea makes that hard.)
- It sponsors **pirates** to raid trade ships between Leon and its colonies, and between Muberk and the Kush
  kingdoms.
- It wants a direct trade route with the Kush kingdoms, and wants to take Leon's colonies.
- **Army:** expensive but weak cavalry. Mobile light infantry trained in guerrilla tactics is the backbone.
  Its special unit is the **Pirate Mercenary**.

## Muberk Empire (the Eastern Empire)

- An aggressive expansionist empire driven by religious fervor.
- Its government is split between an **Emperor** and a **Patriarch**. Their rivalry causes internal quarrels
  and, at worst, civil war.
- After warring against the rest of the world, it declined and lost much territory: the Midland, its Kush
  lands and Leon (see [The First Age](#the-first-age)). It is slowly regaining its former glory. The age of
  expansion is over, and now is the time to repair the empire.
- It has a large population to draw soldiers from, and depends heavily on **trade between the far east and
  the west**.
- It is a multi-ethnic empire that handles different cultures, languages and religions well, which makes it
  more stable than Aidmir.
- **Army:** cheap conscripts as a meat shield, plus powerful elite infantry and artillery. Its special unit,
  **Siege Artillery**, breaks defensive lines and fortifications easily. It needs gunpowder that comes
  through trade with the Kush kingdoms. Muberk still can't make gunpowder itself, the same weakness that
  lost it the First Age.

## Kush Kingdoms (the far east)

- Little known to the rest of the world, which mostly knows them from myths. Only Muberk knows the official
  route there, though the Northern Federation trades with them in secret along the **Black Forest road**.
- A blessed land rich in resources, split into about a dozen small kingdoms that constantly fight each other
  or form alliances.
- Known for mysticism and philosophy, and very profitable trade.
- Whoever unites the whole region will have enormous power: "the ruler of the world."
- **Army:** cheap but nearly useless slave infantry, powerful heavy cavalry, and **War Elephants**. Their
  elite special unit, **Battlemages**, use chemical weapons like Greek fire disguised as magic.

## Minor peoples

### Black Forest Tribes

- Small, decentralized tribes living in the forest. They control the **Black Forest trade road**.
- The forest is extremely hard to break through militarily. The easier path is to stay on good terms with
  them so you can pass through.

### Eccitia

- Once had its own kingdom, until Aidmir destroyed it. Aidmir took most of the fertile land and enslaved the
  people.
- The **Free Tribes** want their land back. Many of them sell mercenaries (the Eccitian Legionaries) for
  gold.
- Aidmir's hold on Eccitia slowly weakens. If Aidmir fails to maintain it, the Free Tribes revolt to reclaim
  their homeland.

### The Steppe People

- Nomads of the Steppe, north of Muberk, who also hold the upper half of the Muberk Hills. A non-playable country of their own (decided 2026-12-03).

### The Archipelago Natives

*A working name; the developer may rename them.*

- Hostile natives who hold the **Unknown Archipelago** off the New World's coast. Explorers have never
  landed there. A non-playable country of their own, unlike the New World's other native lands, which are
  unowned (decided 2026-12-03).

### The Seiranii

*Called the Sami in the original notes; renamed 2026-11-30 so the setting doesn't borrow the name of the real
Sámi people.*

- The native people of the north who saved the Seirone exiles. They are bound to Seirone by its royal oath.

> **Proposed:** The Seiranii live inside Seirone's borders as part of its population rather than as a separate
> country. Their friendship shows up through Seirone's oath and events.
