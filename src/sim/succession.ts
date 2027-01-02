import type { ShipType } from './navy-rules'
import { recordCrowned } from './records'
import { nextFloat, type DiceState } from './dice'
import type { Fixed } from './fixed'
import type { Commander } from './military'
import {
  ageOf,
  heirOf,
  marriageDayFor,
  rollBorn,
  rollTrait,
  type Dynasty,
  type Person,
  type Ruler,
} from './dynasty'
import type { Sex } from './dynasty-rules'
import type { ColonyResponse } from './faction-rules'
import type { CountryState, Headline, HeadlineBody } from './economy-state'
import type { GameRules, GameState } from './game'
import { addModifier, monthsToDays } from './modifiers'
import { endBrokenMarriages } from './diplomacy-day'
import type { PeaceTermId } from './war'
import type { LogEntry } from './world-log'

// The crown passing: who leaves the family, who is crowned, and what the player and the chronicle hear of
// it. Everything the dice decide here is drawn in the order each function's comment gives.

/** A person as they were at a moment, for a pop-up or the chronicle after they have gone. */
export interface PersonSnapshot {
  given: string
  sex: Sex
  /** The ruler's regnal number; 0 for anyone else. */
  regnal: number
  trait: string
  age: number
  role: 'ruler' | 'spouse' | 'child'
}

/** A family moment the player reads, with one button. */
export type Notice =
  | {
      notice: 'coronation' | 'crisis'
      country: string
      ruler: PersonSnapshot
      before: PersonSnapshot
      how: 'died' | 'abdicated'
    }
  | { notice: 'birth' | 'death'; country: string; person: PersonSnapshot }
  | { notice: 'plot'; country: string; plot: string; outcome: string; person: PersonSnapshot }
  /** A treaty of the player's that ended by itself; `country` is the player, `with` the other side. */
  | {
      notice: 'treatyEnded'
      country: string
      treaty: 'nonAggression' | 'customsUnion' | 'royalMarriage'
      with: string
    }
  /** A commander of the player's gone of sickness or age, or killed or captured with an annihilated army. */
  | {
      notice: 'commanderGone'
      country: string
      commander: Commander
      how: 'died' | 'retired' | 'killed' | 'captured'
    }
  /** Rebels rose in one of the player's provinces in revolt. */
  | { notice: 'rebelsRose'; country: string; province: string; regiments: number }
  /** Rebels left unbeaten took the province: to the country it was taken from, or unowned (null). */
  | { notice: 'brokeAway'; country: string; province: string; to: string | null }
  /** A great revolt rose: its provinces, its rebel regiments (defectors included) and its wait in months. */
  | {
      notice: 'greatRevoltRose'
      country: string
      cause: string
      provinces: readonly string[]
      regiments: number
      months: number
    }
  /** Every rebel army of a great revolt was beaten. */
  | { notice: 'greatRevoltBeaten'; country: string; cause: string }
  /** A great revolt's provinces broke away together: to a country, or unowned (null). */
  | {
      notice: 'greatRevoltBrokeAway'
      country: string
      cause: string
      provinces: readonly string[]
      to: string | null
    }
  /**
   * A battle the player's armies fought ended: who won, the soldiers each side lost in it, and whether
   * the beaten side retreated or was annihilated. `enemy` is a country ID or the rebels.
   */
  | {
      notice: 'battle'
      country: string
      province: string
      won: boolean
      enemy: string
      lost: Fixed
      enemyLost: Fixed
      loserFate: 'retreated' | 'annihilated'
    }
  /** A naval battle the player fought, at sea in `zone`: ships sunk on each side. */
  | {
      notice: 'navalBattle'
      country: string
      zone: string
      won: boolean
      enemy: string
      sunk: number
      enemySunk: number
      loserFate: 'retreated' | 'sunk'
    }
  /** A mercenary regiment's contract runs out on day `ends`, in army `army`. */
  | { notice: 'contractEnding'; country: string; unit: string; army: string; ends: number }
  /** The player's side took a province by siege; `occupied` is false when it was its own side's, retaken. */
  /** An admiral of the player's gone of sickness or age, or killed or captured with a sunk fleet. */
  | {
      notice: 'admiralGone'
      country: string
      admiral: Commander
      how: 'died' | 'retired' | 'killed' | 'captured'
    }
  /** A ship finished at a shipyard: at most one a month per shipyard. */
  | { notice: 'shipFinished'; country: string; province: string; ship: ShipType }
  /** The player's base regiments sent home (and those in training cancelled) once no war or great revolt remained. */
  | { notice: 'wentHome'; country: string; regiments: number }
  /** A province's integration finished: it is a core of its owner now. */
  | { notice: 'integrated'; country: string; province: string }
  /** A pirate fleet appeared on one of the player's sea routes. */
  | { notice: 'piratesAppeared'; country: string; zone: string; ships: number }
  /** Pirates sank the player's cargo ships this week, named by the zone where most sank. */
  | { notice: 'piratesSank'; country: string; zone: string; ships: number }
  /** Hostile ships sank transports of the player's landing in `zone`, with the soldiers aboard. */
  | { notice: 'transportsSunk'; country: string; zone: string; ships: number; soldiers: Fixed }
  /** An army of the player's lost at sea with every transport, or every soldier. */
  | { notice: 'lostAtSea'; country: string; number: number; zone: string }
  /** An army of the player's came ashore from a landing. */
  | { notice: 'landed'; country: string; army: string; number: number; province: string }
  /** An army of the player's stranded in `from` went home to `province`. */
  | {
      notice: 'broughtHome'
      country: string
      army: string
      number: number
      from: string
      province: string
    }
  /** Peace signed with the whole enemy side: the provinces taken and the terms. */
  | {
      notice: 'peace'
      country: string
      /** The beaten side's leader. */
      with: string
      provinces: readonly string[]
      terms: readonly PeaceTermId[]
      /** Set when the player's side gave the provinces and terms. */
      lost?: true
      /** Made because a side's war support was spent: the player's side ('us') or the enemy's ('them'). */
      capitulated?: 'us' | 'them'
    }
  /** A research project finished; `next` is the project its category moved on to, or null. */
  | { notice: 'researchFinished'; country: string; project: string; next: string | null }
  /** The treasury was empty, so the research boost switched off. */
  | { notice: 'researchBoostOff'; country: string }
  /** A task of the player's met in time, or failed at its deadline. */
  /** A task met or failed; `outcome` is its gamble's, when its effects had one. */
  | { notice: 'taskDone' | 'taskFailed'; country: string; task: string; outcome?: string }
  /** A member left the player's federation. */
  | { notice: 'memberLeft'; country: string; member: string }
  /** The player's shore struck by another's Raiders (`took`: they got away with its tax). */
  | { notice: 'raided'; country: string; by: string; province: string; took: boolean }
  /** The player's sea trade struck by pirates seemingly of `by`. */
  | { notice: 'estranged'; country: string; by: string }
  /** Pirates seemingly the player's struck `victim`, who blames the player. */
  | { notice: 'framed'; country: string; victim: string }
  /** `by`'s pirates, dressed as `as`'s, were caught striking the player's trade or wearing its colors. */
  | { notice: 'estrangementExposed'; country: string; by: string; as: string }
  /** This year's emigrants from the mainland to the colonies. */
  | { notice: 'emigrated'; country: string; people: number }
  /** The natives of an explored province answered. */
  | { notice: 'explored'; country: string; province: string; response: ColonyResponse }
  /** A province settled as a new colony. */
  | { notice: 'settled'; country: string; province: string }
  /** A site lost: its land was taken, or no colony borders it any more. */
  | { notice: 'siteLost'; country: string; province: string }
  /** Land that broke away settled: `core` when it came back as the settler's core, else a non-core. */
  | { notice: 'landSettled'; country: string; province: string; core: boolean }
  /** A settling of land that broke away lost: the land was taken, or none of the country's land borders it. */
  | { notice: 'landSiteLost'; country: string; province: string }
  /** An event's or decision's own notice: its text under `notice.<id>`. */
  | { notice: 'message'; country: string; id: string }
  /** The coalition formed against the player: the faction's other countries turned on it. */
  | { notice: 'coalition'; country: string; faction: string }
  /**
   * A war the player is in began: `ours` is the player's side; who joined each side and who refused, every list
   * without the player.
   */
  | {
      notice: 'warDeclared'
      country: string
      ours: 'attackers' | 'defenders'
      attackers: readonly string[]
      defenders: readonly string[]
      refused: readonly string[]
    }
  /** News from the world log that touches the player: its line. */
  | { notice: 'world'; country: string; entry: LogEntry }

/** A coronation or election that didn't pop up for the player. */
export interface ChronicleEntry {
  day: number
  country: string
  kind: 'crowned' | 'elected'
  ruler: PersonSnapshot
}

export function snapshot(
  rules: GameRules,
  dynasty: Dynasty,
  person: Person,
  day: number,
): PersonSnapshot {
  const role =
    person.id === dynasty.ruler.id ? 'ruler' : person.id === dynasty.spouse?.id ? 'spouse' : 'child'
  return {
    given: person.given,
    sex: person.sex,
    regnal: role === 'ruler' ? dynasty.ruler.regnal : 0,
    trait: person.trait,
    age: ageOf(rules, person, day),
    role,
  }
}

/** How many of the player's headlines are kept. */
export const HEADLINES_KEPT = 20

/** `h` added to the player's headlines on today's date, the oldest dropped past HEADLINES_KEPT. */
export function headline(state: GameState, h: HeadlineBody): GameState {
  const player = state.player
  if (player === null) return state
  const here = state.countries[player]
  if (!here) return state
  const headlines = [...here.headlines, { day: state.day, ...h } as Headline].slice(-HEADLINES_KEPT)
  return { ...state, countries: { ...state.countries, [player]: { ...here, headlines } } }
}

/**
 * The player's headline for `country`'s new claim on `on`: `claimJustified` or `claimGained` (by `how`) when
 * `country` is the player, `claimOnUs` when `on` is; else `state` unchanged.
 */
export function noteClaim(
  state: GameState,
  country: string,
  on: string,
  how: 'justified' | 'gained',
): GameState {
  if (state.player === null) return state
  if (country === state.player) {
    return headline(state, {
      kind: how === 'justified' ? 'claimJustified' : 'claimGained',
      country: on,
    })
  }
  return on === state.player ? headline(state, { kind: 'claimOnUs', country }) : state
}

/**
 * `notice` queued for the player at `at` (after anything already waiting, by default), with an instance no
 * other waiting pop-up has; unchanged without a player.
 */
export function notify(state: GameState, notice: Notice, at: number | null = null): GameState {
  const player = state.player
  if (player === null) return state
  const here = state.countries[player]
  if (!here) return state
  let n = here.pending.length
  while (here.pending.some((p) => p.instance === `notice-${state.day}-${n}`)) n++
  const waiting = {
    kind: 'notice' as const,
    instance: `notice-${state.day}-${n}`,
    day: state.day,
    ...notice,
  }
  const pending = [...here.pending]
  pending.splice(at ?? pending.length, 0, waiting)
  return { ...state, countries: { ...state.countries, [player]: { ...here, pending } } }
}

function withDynasty(state: GameState, country: string, dynasty: Dynasty): GameState {
  const here: CountryState = state.countries[country]!
  return { ...state, countries: { ...state.countries, [country]: { ...here, dynasty } } }
}

/**
 * A child or the spouse leaves the family (dies, or goes); the ruler leaving crowns the heir. With
 * `announce`, the player hears of a death in their own family. Someone not in the family changes nothing.
 */
export function leaveFamily(
  state: GameState,
  rules: GameRules,
  country: string,
  person: string,
  how: 'died' | 'left',
  announce: boolean,
): GameState {
  const dynasty = state.countries[country]?.dynasty
  if (!dynasty) return state
  if (person === dynasty.ruler.id) {
    return crown(state, rules, country, how === 'died' ? 'died' : 'abdicated')
  }
  const leaving =
    dynasty.children.find((c) => c.id === person) ??
    (dynasty.spouse?.id === person ? dynasty.spouse : undefined)
  if (!leaving) return state
  const before = snapshot(rules, dynasty, leaving, state.day)
  // A widowed ruler gets the marriage offer some months on.
  const marriage = rules.dynasty.marriage.delayMonths
  const after: Dynasty =
    before.role === 'spouse'
      ? {
          ...dynasty,
          spouse: null,
          marriageDay: marriageDayFor(rules, dynasty.ruler, state.day, marriage),
        }
      : {
          ...dynasty,
          children: dynasty.children.filter((c) => c.id !== person),
          chosenHeir: dynasty.chosenHeir === person ? null : dynasty.chosenHeir,
        }
  let s = withDynasty(state, country, after)
  if (announce && how === 'died' && country === state.player) {
    s = notify(s, { notice: 'death', country, person: before })
  }
  return s
}

/** A name of `sex` from `culture`, avoiding `avoid` while the list allows. */
export function rollName(
  rules: GameRules,
  culture: string,
  sex: Sex,
  dice: DiceState,
  avoid: readonly string[] = [],
): [string, DiceState] {
  const all = rules.dynasty.cultures[culture]?.[sex] ?? []
  const fresh = all.filter((n) => !avoid.includes(n))
  const list = fresh.length > 0 ? fresh : all
  const [roll, next] = nextFloat(dice)
  return [list[Math.floor(roll * list.length)]!, next]
}

/** A whole age from `range`, both ends included. */
function rollAge(dice: DiceState, [low, high]: readonly [number, number]): [number, DiceState] {
  const [roll, next] = nextFloat(dice)
  return [low + Math.floor(roll * (high - low + 1)), next]
}

/** Sex (unless given), name, age within `range`, birthday, then trait: someone new to the family. */
export function rollNewcomer(
  state: GameState,
  rules: GameRules,
  culture: string,
  range: readonly [number, number],
  id: string,
  sex: Sex | null,
  dice: DiceState,
): [Person, DiceState] {
  let d = dice
  let chosen: Sex
  if (sex === null) {
    let roll: number
    ;[roll, d] = nextFloat(d)
    chosen = roll < 0.5 ? 'male' : 'female'
  } else chosen = sex
  const [given, d1] = rollName(rules, culture, chosen, d)
  const [age, d2] = rollAge(d1, range)
  const [born, d3] = rollBorn(rules, d2, age, state.day)
  const [trait, d4] = rollTrait(rules, d3)
  return [{ id, given, sex: chosen, born, trait }, d4]
}

/**
 * A ruler for `country`, of its realm's culture, if it has no family: as an order's Grand Master or a new
 * house's founder (sex, name, age, birthday, trait), regnal number 1, with no spouse or children. A country
 * with a family or no ruler changes nothing.
 */
export function foundDynasty(state: GameState, rules: GameRules, country: string): GameState {
  const here = state.countries[country]
  const realm = rules.dynasty.realms[country]
  if (!here || here.dynasty || !realm || realm.government === 'none') return state
  const order = realm.government === 'order'
  const range = order ? rules.dynasty.electionAge : rules.dynasty.crisis.age
  const [founder, dice] = rollNewcomer(
    state,
    rules,
    realm.culture ?? '',
    range,
    `${country}-0`,
    null,
    state.dice,
  )
  const ruler: Ruler = { ...founder, regnal: 1 }
  const dynasty: Dynasty = {
    house: null,
    ruler,
    spouse: null,
    children: [],
    chosenHeir: null,
    regnal: { [ruler.given]: 1 },
    plotCooldowns: {},
    marriageDay: order ? null : marriageDayFor(rules, ruler, state.day, 0),
    nextId: 1,
  }
  return recordCrowned(withDynasty({ ...state, dice }, country, dynasty), country, null)
}

/**
 * The ruler gone: the heir is crowned; with no heir a relative of the house (sex, name, age, birthday,
 * trait; then a spouse: name, age, birthday, trait) and a succession crisis; an order elects a Grand Master
 * (sex, name, age, birthday, trait). The new ruler's siblings and the old ruler's spouse leave the family.
 * The player hears of their own and the announced countries' coronations; the rest go to the chronicle.
 */
export function crown(
  state: GameState,
  rules: GameRules,
  country: string,
  how: 'died' | 'abdicated',
): GameState {
  // A royal marriage ends with the crown, whichever path passed it: an event or a command as well as a day.
  const old = state.countries[country]?.dynasty?.ruler ?? null
  const passed = passCrown(state, rules, country, how)
  const crowned = passed.countries[country]?.dynasty?.ruler ?? null
  const counted = crowned !== null && crowned !== old ? recordCrowned(passed, country, old) : passed
  return endBrokenMarriages(counted)
}

function passCrown(
  state: GameState,
  rules: GameRules,
  country: string,
  how: 'died' | 'abdicated',
): GameState {
  const dynasty = state.countries[country]?.dynasty
  const realm = rules.dynasty.realms[country]
  if (!dynasty || !realm) return state
  const culture = realm.culture ?? ''
  const before = snapshot(rules, dynasty, dynasty.ruler, state.day)
  let dice = state.dice
  let nextId = dynasty.nextId
  let next: Person
  let spouse: Person | null = null
  let crisis = false
  const heir = realm.government === 'order' ? null : heirOf(dynasty)
  if (heir) {
    next = heir.person
  } else {
    const range =
      realm.government === 'order' ? rules.dynasty.electionAge : rules.dynasty.crisis.age
    ;[next, dice] = rollNewcomer(state, rules, culture, range, `${country}-${nextId++}`, null, dice)
    if (realm.government !== 'order') {
      crisis = true
      const sex: Sex = next.sex === 'male' ? 'female' : 'male'
      ;[spouse, dice] = rollNewcomer(
        state,
        rules,
        culture,
        rules.dynasty.crisis.age,
        `${country}-${nextId++}`,
        sex,
        dice,
      )
    }
  }
  const regnalNumber = (dynasty.regnal[next.given] ?? 0) + 1
  const ruler: Ruler = { ...next, regnal: regnalNumber }
  const crowned: Dynasty = {
    ...dynasty,
    ruler,
    spouse,
    children: [],
    chosenHeir: null,
    regnal: { ...dynasty.regnal, [next.given]: regnalNumber },
    // A single new ruler of a house gets the marriage offer at once, or on coming of age.
    marriageDay:
      spouse === null && realm.government !== 'order'
        ? marriageDayFor(rules, ruler, state.day, 0)
        : null,
    nextId,
  }
  let s: GameState = withDynasty({ ...state, dice }, country, crowned)
  if (crisis) {
    const { stabilityTarget, months } = rules.dynasty.crisis
    const here = s.countries[country]!
    s = {
      ...s,
      countries: {
        ...s.countries,
        [country]: addModifier(here, {
          from: 'dynasty',
          source: 'crisis',
          kind: 'stabilityTarget',
          amount: stabilityTarget,
          province: null,
          until: s.day + monthsToDays(rules, months),
        }),
      },
    }
  }
  const newRuler = snapshot(rules, crowned, ruler, s.day)
  const popsUp =
    s.player !== null && (country === s.player || rules.dynasty.announced.includes(country))
  if (popsUp) {
    return notify(s, {
      notice: crisis ? 'crisis' : 'coronation',
      country,
      ruler: newRuler,
      before,
      how,
    })
  }
  const entry: ChronicleEntry = {
    day: s.day,
    country,
    kind: realm.government === 'order' ? 'elected' : 'crowned',
    ruler: newRuler,
  }
  return { ...s, chronicle: [entry, ...s.chronicle].slice(0, rules.dynasty.chronicleLength) }
}
