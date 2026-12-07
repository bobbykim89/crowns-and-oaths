import { daysInYear } from './calendar'
import { nextFloat } from './dice'
import { ageOf, heirOf, rollTrait, type Dynasty, type Person } from './dynasty'
import type { Sex } from './dynasty-rules'
import { fireEvent } from './event-firing'
import { ONE, type Fixed } from './fixed'
import type { GameRules, GameState } from './game'
import { monthsToDays } from './modifiers'
import { leaveFamily, notify, rollName, snapshot } from './succession'

// Each day in every royal family: a child may be born and anyone may die, each by a yearly chance spread
// over the year's days. The crown passes when the ruler dies. An heir's bad nature shows at revealAge, and a
// single ruler's marriage offer comes when it is due.

/** The yearly chance that someone `age` years old dies. */
function deathChance(rules: GameRules, age: number): Fixed {
  const { death, childDeath, adultAge } = rules.dynasty
  if (age < adultAge) return childDeath
  let chance = 0
  for (const band of death) if (age >= band.from) chance = band.chance
  return chance
}

/**
 * Each ruled country in rules order: the birth roll (when the mother is within the ages), and on a birth the
 * sex, the name and the trait; then a death roll for the ruler, the spouse and each child, eldest first.
 * Children who died leave first, then the spouse, then the ruler, so the crown never goes to someone who
 * died the same day. Then, on the heir's revealAge birthday, a trait among natureShows' fires that event about
 * them; and a single ruler whose offer is due has it put off by retryMonths, then gets it.
 */
export function dynastyDay(state: GameState, rules: GameRules): GameState {
  const year = daysInYear(rules.calendar)
  /** A yearly chance tried for one day. */
  const today = (roll: number, yearly: Fixed) => roll * ONE * year < yearly
  let s = state
  for (const id of rules.countries) {
    const start = s.countries[id]?.dynasty
    if (!start) continue
    let dynasty: Dynasty = start
    let dice = s.dice

    const { birth } = rules.dynasty
    const mother = dynasty.ruler.sex === 'female' ? dynasty.ruler : dynasty.spouse
    if (dynasty.spouse && mother) {
      const age = ageOf(rules, mother, s.day)
      if (age >= birth.motherFrom && age <= birth.motherTo) {
        let roll: number
        ;[roll, dice] = nextFloat(dice)
        if (today(roll, birth.chance)) {
          let sexRoll: number, given: string, trait: string
          ;[sexRoll, dice] = nextFloat(dice)
          const sex: Sex = sexRoll < 0.5 ? 'male' : 'female'
          const living = [dynasty.ruler, dynasty.spouse, ...dynasty.children].map((p) => p.given)
          ;[given, dice] = rollName(
            rules,
            rules.dynasty.realms[id]?.culture ?? '',
            sex,
            dice,
            living,
          )
          ;[trait, dice] = rollTrait(rules, dice)
          const child: Person = { id: `${id}-${dynasty.nextId}`, given, sex, born: s.day, trait }
          dynasty = {
            ...dynasty,
            children: [...dynasty.children, child],
            nextId: dynasty.nextId + 1,
          }
          s = { ...s, dice, countries: { ...s.countries, [id]: { ...s.countries[id]!, dynasty } } }
          if (id === s.player) {
            s = notify(s, {
              notice: 'birth',
              country: id,
              person: snapshot(rules, dynasty, child, s.day),
            })
          }
        }
      }
    }

    const dead: string[] = []
    for (const p of [
      dynasty.ruler,
      ...(dynasty.spouse ? [dynasty.spouse] : []),
      ...dynasty.children,
    ]) {
      let roll: number
      ;[roll, dice] = nextFloat(dice)
      if (today(roll, deathChance(rules, ageOf(rules, p, s.day)))) dead.push(p.id)
    }
    s = { ...s, dice }
    const children = dynasty.children.filter((c) => dead.includes(c.id)).map((c) => c.id)
    const order = [
      ...children,
      ...(dynasty.spouse && dead.includes(dynasty.spouse.id) ? [dynasty.spouse.id] : []),
      ...(dead.includes(dynasty.ruler.id) ? [dynasty.ruler.id] : []),
    ]
    for (const who of order) s = leaveFamily(s, rules, id, who, 'died', true)

    const { natureShows, marriage, revealAge } = rules.dynasty
    const heir = heirOf(s.countries[id]!.dynasty!)?.person
    if (heir && heir.born + revealAge * year === s.day && natureShows.traits.includes(heir.trait)) {
      s = fireEvent(s, rules, id, natureShows.event, null, heir.id)
    }
    const now = s.countries[id]!.dynasty!
    if (now.spouse === null && now.marriageDay !== null && now.marriageDay <= s.day) {
      const later = { ...now, marriageDay: s.day + monthsToDays(rules, marriage.retryMonths) }
      s = { ...s, countries: { ...s.countries, [id]: { ...s.countries[id]!, dynasty: later } } }
      s = fireEvent(s, rules, id, marriage.event, null, now.ruler.id)
    }
  }
  return s
}
