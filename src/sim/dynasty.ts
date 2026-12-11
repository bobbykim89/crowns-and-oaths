import { daysInYear } from './calendar'
import { nextFloat, type DiceState } from './dice'
import type { Sex } from './dynasty-rules'
import type { CountryState } from './economy-state'
import { ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { monthsToDays } from './modifiers'

// The royal families in the game state: each ruled country's ruler, spouse and children, with birth days
// and traits, and what the ruler's trait does. All plain data.

export interface Person {
  /** `${country}-${n}`: never reused within a country. */
  id: string
  /** A name ID from the culture's list; its text is `name.given.<id>`. */
  given: string
  sex: Sex
  /** The day number of their birth. */
  born: number
  /** Rolled at birth, shown from revealAge. */
  trait: string
}

export interface Ruler extends Person {
  regnal: number
}

export interface Dynasty {
  /** Null for an order. */
  house: string | null
  ruler: Ruler
  spouse: Person | null
  /** Eldest first. */
  children: readonly Person[]
  /** The named heir's ID, locked while they are in the family; null for primogeniture. */
  chosenHeir: string | null
  /** The highest regnal number used for each given name. */
  regnal: Readonly<Record<string, number>>
  /** Whether a daughter may be named heir over a son. */
  successionLaw: boolean
  /** Person ID → the first day a plot may target them again. */
  plotCooldowns: Readonly<Record<string, number>>
  /** The day the marriage offer comes; null while married or when none is due. */
  marriageDay: number | null
  /** The number in the next person ID, `${country}-${nextId}`. */
  nextId: number
}

/** Whole years from `person`'s birth to `day`. */
export function ageOf(rules: GameRules, person: Pick<Person, 'born'>, day: number): number {
  return Math.floor((day - person.born) / daysInYear(rules.calendar))
}

/** A trait by the odds, walking the traits in data order; the last takes any rounding left over. */
export function rollTrait(rules: GameRules, dice: DiceState): [string, DiceState] {
  const { traits } = rules.dynasty
  const [roll, next] = nextFloat(dice)
  let running = 0
  for (const t of traits) {
    running += t.chance
    if (roll * ONE < running) return [t.id, next]
  }
  return [traits[traits.length - 1]!.id, next]
}

/** A birth day that makes `age` exact on `day`, at a day of the year picked with the dice. */
export function rollBorn(
  rules: GameRules,
  dice: DiceState,
  age: number,
  day: number,
): [number, DiceState] {
  const year = daysInYear(rules.calendar)
  const [roll, next] = nextFloat(dice)
  return [day - age * year - Math.floor(roll * year), next]
}

const opposite = (sex: Sex): Sex => (sex === 'male' ? 'female' : 'male')

/**
 * When a ruler single from `day` gets the marriage offer: `months` later, but never before their adultAge
 * birthday.
 */
export function marriageDayFor(
  rules: GameRules,
  ruler: Pick<Person, 'born'>,
  day: number,
  months: number,
): number {
  const adult = ruler.born + rules.dynasty.adultAge * daysInYear(rules.calendar)
  return Math.max(day + monthsToDays(rules, months), adult)
}

/**
 * Every ruled country's starting family, countries in rules order: for each, the ruler (birthday, then the
 * trait if the data leaves it out), the spouse (birthday, trait), then each child (birthday, trait).
 */
export function withDynasties(state: GameState, rules: GameRules): GameState {
  let dice = state.dice
  const countries: Record<string, CountryState> = { ...state.countries }
  for (const id of rules.countries) {
    const realm = rules.dynasty.realms[id]
    if (!realm || realm.government === 'none') continue
    const start = rules.start.dynasties[id]
    if (!start) throw new Error(`no starting dynasty for "${id}"`)
    let n = 0
    const person = (given: string, sex: Sex, age: number, set: string | null): Person => {
      let born: number
      let trait: string
      ;[born, dice] = rollBorn(rules, dice, age, state.day)
      if (set === null) [trait, dice] = rollTrait(rules, dice)
      else trait = set
      return { id: `${id}-${n++}`, given, sex, born, trait }
    }
    const { ruler } = start
    const crowned: Ruler = {
      ...person(ruler.given, ruler.sex, ruler.age, ruler.trait),
      regnal: ruler.regnal,
    }
    const spouse = start.spouse
      ? person(start.spouse.given, opposite(ruler.sex), start.spouse.age, null)
      : null
    const children = start.children.map((c) => person(c.given, c.sex, c.age, null))
    countries[id] = {
      ...countries[id]!,
      dynasty: {
        house: start.house,
        ruler: crowned,
        spouse,
        children,
        chosenHeir: null,
        regnal: { [ruler.given]: ruler.regnal },
        successionLaw: start.successionLaw,
        plotCooldowns: {},
        // A widowed ruler of a house gets the offer `delayMonths` in.
        marriageDay:
          spouse === null && realm.government !== 'order'
            ? marriageDayFor(rules, crowned, state.day, rules.dynasty.marriage.delayMonths)
            : null,
        nextId: n,
      },
    }
  }
  return { ...state, dice, countries }
}

/** The eldest of `people` by birth, or undefined. */
function eldest(people: readonly Person[]): Person | undefined {
  return people.reduce<Person | undefined>(
    (a, b) => (a === undefined || b.born < a.born ? b : a),
    undefined,
  )
}

/** Who inherits: the chosen heir, else the eldest son, else the eldest daughter; null with no children. */
export function heirOf(
  dynasty: Dynasty,
): { person: Person; why: 'chosen' | 'eldestSon' | 'eldestDaughter' } | null {
  const chosen = dynasty.children.find((c) => c.id === dynasty.chosenHeir)
  if (chosen) return { person: chosen, why: 'chosen' }
  const son = eldest(dynasty.children.filter((c) => c.sex === 'male'))
  if (son) return { person: son, why: 'eldestSon' }
  const daughter = eldest(dynasty.children.filter((c) => c.sex === 'female'))
  if (daughter) return { person: daughter, why: 'eldestDaughter' }
  return null
}

/** Whether the ruler is under age, so a regency rules. */
export function isRegency(rules: GameRules, dynasty: Dynasty, day: number): boolean {
  return ageOf(rules, dynasty.ruler, day) < rules.dynasty.adultAge
}

/**
 * What the ruler adds today: the trait's stability, corruption, production, diplomacy, trade, attack,
 * defense and research; in a regency only its stability penalty; nothing without a ruler.
 */
export function rulerEffects(
  state: GameState,
  rules: GameRules,
  country: string,
): {
  stability: Fixed
  corruption: Fixed
  production: Fixed
  diplomacy: Fixed
  trade: Fixed
  attack: Fixed
  defense: Fixed
  research: Fixed
} {
  const none = {
    stability: 0,
    corruption: 0,
    production: 0,
    diplomacy: 0,
    trade: 0,
    attack: 0,
    defense: 0,
    research: 0,
  }
  const dynasty = state.countries[country]?.dynasty
  if (!dynasty) return none
  if (isRegency(rules, dynasty, state.day)) {
    return { ...none, stability: rules.dynasty.regencyStability }
  }
  const trait = rules.dynasty.traits.find((t) => t.id === dynasty.ruler.trait)
  if (!trait) return none
  return {
    stability: trait.stability,
    corruption: trait.corruption,
    production: trait.production,
    diplomacy: trait.diplomacy,
    trade: trait.trade,
    attack: trait.attack,
    defense: trait.defense,
    research: trait.research,
  }
}

/**
 * What naming `person` heir costs: nothing for the heir primogeniture already names; a daughter while a son
 * lives costs the daughter push and needs the succession law; anyone else passed over costs the passOver push.
 */
export function heirCost(
  rules: GameRules,
  dynasty: Dynasty,
  person: string,
): { stability: Fixed; needsLaw: boolean } {
  const born = heirOf({ ...dynasty, chosenHeir: null })
  if (born?.person.id === person) return { stability: 0, needsLaw: false }
  const named = dynasty.children.find((c) => c.id === person)
  if (named?.sex === 'female' && dynasty.children.some((c) => c.sex === 'male')) {
    return { stability: rules.dynasty.heirCost.daughter, needsLaw: true }
  }
  return { stability: rules.dynasty.heirCost.passOver, needsLaw: false }
}
