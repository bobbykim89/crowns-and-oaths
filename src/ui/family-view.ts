import { formatGameDate, type Text } from '../data/localization'
import {
  ageOf,
  commandRefusal,
  daysInYear,
  fromDayNumber,
  heirCost,
  heirOf,
  isRegency,
  LATER_TRAIT_EFFECTS,
  NO_TARGETS,
  toNumber,
  type Command,
  type Dynasty,
  type GameRules,
  type GameState,
  type LaterTraitEffect,
  type Person,
  type PersonSnapshot,
  type Refusal,
} from '../sim'
import type { Breakdown } from './economy-view'
import { effectLines, refusalText, textProvinceName } from './event-view'
import { REGENCY_LEFT, titleKey, traitEffectKey, UI_TEXT } from './text-keys'

// The royal family as the Government panel shows it, with titled names, ages, traits (hidden until they
// show), the buttons for naming an heir and the dark options, and the chronicle of coronations elsewhere.

const ARTICLE = 'rulers-and-traits'

/** The phase whose system each later trait effect waits for. */
const LATER_PHASE: Record<LaterTraitEffect, number> = {
  research: 11,
}

/** Why the heir is the heir. */
const WHY = {
  chosen: UI_TEXT.familyWhyChosen,
  eldestSon: UI_TEXT.familyWhyEldestSon,
  eldestDaughter: UI_TEXT.familyWhyEldestDaughter,
} as const

const ROMAN: readonly [number, string][] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
]

export function romanNumeral(n: number): string {
  let rest = n
  let out = ''
  for (const [value, numeral] of ROMAN) {
    while (rest >= value) {
      out += numeral
      rest -= value
    }
  }
  return out
}

/** "Queen Aldona II", "Prince Mindas", "Ilona": the title template for the government, role and sex. */
export function personName(
  text: Text,
  rules: GameRules,
  country: string,
  who: Pick<PersonSnapshot, 'given' | 'sex' | 'regnal' | 'role'>,
): string {
  const given = text.t(`name.given.${who.given}`)
  const name =
    who.role === 'ruler' && who.regnal >= 2
      ? text.t(UI_TEXT.titleRegnal, { given, numeral: romanNumeral(who.regnal) })
      : given
  const government = rules.dynasty.realms[country]?.government ?? 'none'
  if (government === 'none') return name
  // An order has only its Grand Master.
  if (government === 'order' && who.role !== 'ruler') return name
  return text.t(titleKey(government, who.role, who.sex), { name })
}

/** Where `person` stands in `dynasty`: their role, and the ruler's regnal number. */
function standing(dynasty: Dynasty, person: Person): Pick<PersonSnapshot, 'role' | 'regnal'> {
  if (person.id === dynasty.ruler.id) return { role: 'ruler', regnal: dynasty.ruler.regnal }
  return { role: person.id === dynasty.spouse?.id ? 'spouse' : 'child', regnal: 0 }
}

/** A family member of `country` by ID, with their title; null when they are no longer in the family. */
export function memberName(
  game: GameState,
  rules: GameRules,
  country: string,
  person: string | null,
  text: Text,
): string | null {
  const dynasty = game.countries[country]?.dynasty
  const found = findMember(game, country, person)
  if (!dynasty || !found) return null
  return personName(text, rules, country, { ...found, ...standing(dynasty, found) })
}

/** The ruler, spouse or child of `country` with this ID, or undefined. */
function findMember(game: GameState, country: string, person: string | null): Person | undefined {
  const dynasty = game.countries[country]?.dynasty
  if (!dynasty || person === null) return undefined
  return [dynasty.ruler, ...(dynasty.spouse ? [dynasty.spouse] : []), ...dynasty.children].find(
    (p) => p.id === person,
  )
}

/** A family member's trait as the player sees it, or '' when they are no longer in the family. */
export function memberTrait(
  game: GameState,
  rules: GameRules,
  country: string,
  person: string | null,
  text: Text,
): string {
  const found = findMember(game, country, person)
  return found ? visibleTrait(rules, found.trait, ageOf(rules, found, game.day), text) : ''
}

/** A trait as the player sees it: its name from revealAge on, otherwise "?". */
export function visibleTrait(rules: GameRules, trait: string, age: number, text: Text): string {
  return age >= rules.dynasty.revealAge
    ? text.t(`trait.${trait}.name`)
    : text.t(UI_TEXT.familyTraitHidden)
}

/** The trait's effects: those in force as rows, the later ones as muted notes "Research +15% (from Phase 11)". */
export function traitBreakdown(rules: GameRules, trait: string, text: Text): Breakdown {
  const found = rules.dynasty.traits.find((t) => t.id === trait)
  const signedWhole = (n: number) => text.number(n, { decimals: 0, signed: true })
  const signedPercent = (share: number) =>
    text.t(UI_TEXT.percent, { value: signedWhole(toNumber(share) * 100) })
  const rows = []
  if (found && found.stability !== 0) {
    rows.push({
      label: text.t(traitEffectKey('stability')),
      value: signedWhole(toNumber(found.stability)),
    })
  }
  if (found && found.corruption !== 0) {
    rows.push({
      label: text.t(traitEffectKey('corruption')),
      value: signedWhole(toNumber(found.corruption) * 100),
    })
  }
  if (found && found.production !== 0) {
    rows.push({
      label: text.t(traitEffectKey('production')),
      value: signedPercent(found.production),
    })
  }
  if (found && found.diplomacy !== 0) {
    rows.push({
      label: text.t(traitEffectKey('diplomacy')),
      value: signedPercent(found.diplomacy),
    })
  }
  if (found && found.trade !== 0) {
    rows.push({ label: text.t(traitEffectKey('trade')), value: signedPercent(found.trade) })
  }
  for (const effect of ['attack', 'defense'] as const) {
    if (found && found[effect] !== 0) {
      rows.push({ label: text.t(traitEffectKey(effect)), value: signedPercent(found[effect]) })
    }
  }
  const mutedNotes = LATER_TRAIT_EFFECTS.flatMap((effect) => {
    const amount = found?.later[effect]
    if (amount === undefined) return []
    return [
      text.t(UI_TEXT.traitLater, {
        effect: text.t(traitEffectKey(effect)),
        amount: signedPercent(amount),
        phase: LATER_PHASE[effect],
      }),
    ]
  })
  return { title: text.t(`trait.${trait}.name`), rows, notes: [], mutedNotes, article: ARTICLE }
}

export interface FamilyActionView {
  id: string
  label: string
  /** What it does, one line per effect, then why it is greyed. */
  tooltip: string
  disabled: string | null
  command: Command
  testId: string
}

export interface PersonView {
  id: string
  name: string
  age: string
  trait: string
  /** Null while the trait is hidden. */
  traitTooltip: Breakdown | null
  /** The whole line: "Queen Aldona II · 44 · Wise and Benevolent", or "Spouse: Prince Tadas · 46". */
  text: string
}

export interface FamilyView {
  house: string | null
  ruler: PersonView & { regency: string | null; actions: readonly FamilyActionView[] }
  spouse: PersonView | null
  heir: (PersonView & { why: string; actions: readonly FamilyActionView[] }) | null
  /** The other children, eldest first. */
  children: readonly (PersonView & { actions: readonly FamilyActionView[] })[]
}

/** `country`'s family as the Government panel shows it, or null for a country with no ruler. */
export function familyView(
  game: GameState,
  rules: GameRules,
  country: string,
  text: Text,
): FamilyView | null {
  const dynasty = game.countries[country]?.dynasty
  if (!dynasty) return null
  const { t } = text
  const provinceName = textProvinceName(text)

  /** A refusal as the player reads it, the chosen heir named. */
  const reason = (r: Refusal): string =>
    r.reason === UI_TEXT.familyLocked
      ? t(r.reason, { name: memberName(game, rules, country, r.params.name ?? null, text) ?? '' })
      : refusalText(text, r)

  const action = (id: string, label: string, lines: string[], command: Command, testId: string) => {
    const refusal = commandRefusal(game, rules, country, command)
    const disabled = refusal === null ? null : reason(refusal)
    return {
      id,
      label,
      tooltip: [...lines, ...(disabled === null ? [] : [disabled])].join('\n'),
      disabled,
      command,
      testId,
    }
  }

  const plotActions = (person: Person, target: 'child' | 'ruler'): FamilyActionView[] =>
    rules.dynasty.plots
      .filter((p) => p.target === target)
      .map((plot) => {
        const targets = { ...NO_TARGETS, person: person.id }
        const lines = effectLines(
          game,
          rules,
          country,
          targets,
          [{ kind: 'plot', plot: plot.id }],
          text,
          provinceName,
        )
        return action(
          plot.id,
          t(`plot.${plot.id}.button`),
          lines.map((l) => l.text),
          { type: 'plot', plot: plot.id, person: person.id },
          `plot-${plot.id}-${person.id}`,
        )
      })

  const nameHeirAction = (person: Person): FamilyActionView => {
    const cost = heirCost(rules, dynasty, person.id).stability
    const amount = text.number(toNumber(cost), { decimals: 0, signed: true })
    return action(
      'nameHeir',
      cost === 0 ? t(UI_TEXT.familyNameHeir) : t(UI_TEXT.familyNameHeirCost, { amount }),
      [cost === 0 ? t(UI_TEXT.familyNameHeirFree) : t(UI_TEXT.effectStability, { amount })],
      { type: 'nameHeir', person: person.id },
      `name-heir-${person.id}`,
    )
  }

  const personView = (person: Person): PersonView => {
    const age = ageOf(rules, person, game.day)
    const name = personName(text, rules, country, { ...person, ...standing(dynasty, person) })
    const trait = visibleTrait(rules, person.trait, age, text)
    const ageText = text.number(age, { decimals: 0 })
    return {
      id: person.id,
      name,
      age: ageText,
      trait,
      traitTooltip:
        age >= rules.dynasty.revealAge ? traitBreakdown(rules, person.trait, text) : null,
      text: t(UI_TEXT.familyPerson, { name, age: ageText, trait }),
    }
  }

  const year = daysInYear(rules.calendar)
  const ruler = dynasty.ruler
  const adult = ruler.born + rules.dynasty.adultAge * year
  const regency = isRegency(rules, dynasty, game.day)
    ? text.plural(REGENCY_LEFT, Math.ceil((adult - game.day) / year), {
        age: rules.dynasty.adultAge,
      })
    : null

  const spouse = dynasty.spouse
  const heir = heirOf(dynasty)
  const childView = (c: Person) => ({
    ...personView(c),
    actions: [nameHeirAction(c), ...plotActions(c, 'child')],
  })
  return {
    house:
      dynasty.house === null
        ? null
        : t(UI_TEXT.familyHouse, { house: t(`name.house.${dynasty.house}`) }),
    ruler: { ...personView(ruler), regency, actions: plotActions(ruler, 'ruler') },
    spouse: spouse
      ? (() => {
          const v = personView(spouse)
          return { ...v, text: t(UI_TEXT.familySpouse, { name: v.name, age: v.age }) }
        })()
      : null,
    heir: heir ? { ...childView(heir.person), why: t(WHY[heir.why]) } : null,
    children: dynasty.children.filter((c) => c.id !== heir?.person.id).map(childView),
  }
}

/** The coronations and elections that didn't pop up for the player, newest first. */
export function chronicleView(game: GameState, rules: GameRules, text: Text): string[] {
  return game.chronicle.map((entry) =>
    text.t(entry.kind === 'elected' ? UI_TEXT.chronicleElected : UI_TEXT.chronicleCrowned, {
      date: formatGameDate(text, rules.calendar, fromDayNumber(rules.calendar, entry.day)),
      ruler: personName(text, rules, entry.country, entry.ruler),
      country: text.t(`country.${entry.country}.name`),
    }),
  )
}
