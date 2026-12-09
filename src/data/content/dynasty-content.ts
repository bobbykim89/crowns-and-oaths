import {
  fixed,
  LATER_TRAIT_EFFECTS,
  ONE,
  percent,
  type DynastyRules,
  type GovernmentKind,
  type LaterTraitEffect,
  type Sex,
  type StartDynasty,
  type Trait,
} from '../../sim'
import type { DynastiesFile, DynastyFile, TraitsFile } from './dynasty-schemas'
import { toEffect } from './event-content'

// The royal families, turned into the rules' millionths, and the checks that span them and other files.

type Report = (file: string, field: string | null, message: string) => void

export const DYNASTY_FILES = {
  traits: 'common/traits.json',
  dynasty: 'common/dynasty.json',
  dynasties: 'scenarios/149/dynasties.json',
} as const

const COUNTRIES_FILE = 'common/countries.json'

/** A country as countries.json gives it, for the dynasty's purposes. */
export interface CountryRealm {
  id: string
  government: GovernmentKind
  culture?: string | undefined
}

export function toTraits(file: TraitsFile): Trait[] {
  return file.traits.map((t) => {
    const later: Partial<Record<LaterTraitEffect, number>> = {}
    for (const effect of LATER_TRAIT_EFFECTS) {
      const value = t[effect]
      if (value !== undefined && value !== 0) later[effect] = percent(value)
    }
    return {
      id: t.id,
      chance: Math.round(ONE / t.oneIn),
      stability: fixed(t.stability ?? 0),
      corruption: percent(t.corruption ?? 0),
      production: percent(t.production ?? 0),
      diplomacy: percent(t.diplomacy ?? 0),
      trade: percent(t.trade ?? 0),
      attack: percent(t.attack ?? 0),
      defense: percent(t.defense ?? 0),
      later,
    }
  })
}

export function toDynastyRules(
  file: DynastyFile,
  traits: TraitsFile,
  countries: readonly CountryRealm[],
): DynastyRules {
  return {
    realms: Object.fromEntries(
      countries.map((c) => [
        c.id,
        {
          government: c.government,
          culture: c.government === 'none' ? null : (c.culture ?? null),
        },
      ]),
    ),
    cultures: file.cultures,
    traits: toTraits(traits),
    death: file.deathPercentByAge.map((b) => ({ from: b.from, chance: percent(b.percent) })),
    childDeath: percent(file.childDeathPercent),
    birth: {
      chance: percent(file.birth.percent),
      motherFrom: file.birth.motherFrom,
      motherTo: file.birth.motherTo,
    },
    revealAge: file.revealAge,
    adultAge: file.adultAge,
    regencyStability: fixed(file.regencyStability),
    crisis: {
      stabilityTarget: fixed(file.crisis.stabilityTarget),
      months: file.crisis.months,
      age: file.crisis.age,
    },
    electionAge: file.electionAge,
    heirCost: { passOver: fixed(file.heirCost.passOver), daughter: fixed(file.heirCost.daughter) },
    announced: file.announced,
    chronicleLength: file.chronicleLength,
    marriage: file.marriage,
    natureShows: file.natureShows,
    plots: file.plots.map((p) => ({
      id: p.id,
      target: p.target,
      cooldownYears: p.cooldownYears,
      effects: p.effects.map(toEffect),
    })),
  }
}

export function toStartDynasties(file: DynastiesFile): Record<string, StartDynasty> {
  return Object.fromEntries(
    Object.entries(file.dynasties).map(([id, d]) => [
      id,
      {
        house: d.house ?? null,
        successionLaw: d.successionLaw,
        ruler: { ...d.ruler, trait: d.ruler.trait ?? null },
        spouse: d.spouse ?? null,
        children: d.children ?? [],
      },
    ]),
  )
}

const opposite = (sex: Sex): Sex => (sex === 'male' ? 'female' : 'male')

/** Countries' cultures, the great powers announced, and each starting family against its culture and traits. */
export function checkDynasties(
  countries: readonly CountryRealm[],
  dynasty: DynastyFile,
  traits: TraitsFile,
  dynasties: DynastiesFile,
  report: Report,
): void {
  const realms = new Map(countries.map((c) => [c.id, c]))
  countries.forEach((c, i) => {
    if (c.government === 'none') return
    if (c.culture === undefined) {
      report(COUNTRIES_FILE, `countries.${i}.culture`, 'a ruled country needs a culture')
    } else if (!Object.hasOwn(dynasty.cultures, c.culture)) {
      report(COUNTRIES_FILE, `countries.${i}.culture`, `unknown culture "${c.culture}"`)
    }
  })
  for (const id of dynasty.announced) {
    const realm = realms.get(id)
    if (!realm) report(DYNASTY_FILES.dynasty, 'announced', `unknown country "${id}"`)
    else if (realm.government === 'none') {
      report(DYNASTY_FILES.dynasty, 'announced', `"${id}" has no ruler`)
    }
  }

  const file = DYNASTY_FILES.dynasties
  const traitIds = new Set(traits.traits.map((t) => t.id))
  for (const c of countries) {
    if (c.government !== 'none' && !Object.hasOwn(dynasties.dynasties, c.id)) {
      report(file, `dynasties.${c.id}`, 'missing')
    }
  }
  for (const [id, d] of Object.entries(dynasties.dynasties)) {
    const at = `dynasties.${id}`
    const realm = realms.get(id)
    if (!realm) {
      report(file, at, 'unknown country')
      continue
    }
    if (realm.government === 'none') {
      report(file, at, 'has no ruler')
      continue
    }
    if (realm.government === 'order') {
      if (d.house !== undefined) report(file, `${at}.house`, 'an order has no house')
      if (d.spouse !== undefined) report(file, `${at}.spouse`, 'an order has no spouse')
      if (d.children !== undefined && d.children.length > 0) {
        report(file, `${at}.children`, 'an order has no children')
      }
    } else if (d.house === undefined) {
      report(file, `${at}.house`, 'missing')
    }
    if (d.ruler.trait !== undefined && !traitIds.has(d.ruler.trait)) {
      report(file, `${at}.ruler.trait`, `unknown trait "${d.ruler.trait}"`)
    }
    const culture = realm.culture === undefined ? undefined : dynasty.cultures[realm.culture]
    if (!culture) continue
    const checkName = (field: string, given: string, sex: Sex) => {
      if (!culture[sex].includes(given)) {
        report(file, field, `"${given}" is not a ${sex} name of culture "${realm.culture}"`)
      }
    }
    checkName(`${at}.ruler.given`, d.ruler.given, d.ruler.sex)
    if (d.spouse) checkName(`${at}.spouse.given`, d.spouse.given, opposite(d.ruler.sex))
    const parents = [d.ruler.age, ...(d.spouse ? [d.spouse.age] : [])]
    d.children?.forEach((child, i) => {
      checkName(`${at}.children.${i}.given`, child.given, child.sex)
      if (parents.some((p) => child.age > p - dynasty.adultAge)) {
        report(file, `${at}.children.${i}.age`, 'older than a parent can allow')
      }
    })
  }
}

/** The dynasty's events exist as country events of weight 0, and nature shows names known traits. */
export function checkDynastyEvents(
  dynasty: DynastyFile,
  traits: TraitsFile,
  events: readonly { id: string; scope: string; weight: number }[],
  report: Report,
): void {
  const file = DYNASTY_FILES.dynasty
  for (const [field, id] of [
    ['marriage.event', dynasty.marriage.event],
    ['natureShows.event', dynasty.natureShows.event],
  ] as const) {
    const event = events.find((e) => e.id === id)
    if (!event) report(file, field, `unknown event "${id}"`)
    else if (event.scope !== 'country' || event.weight !== 0) {
      report(file, field, `"${id}" must be a country event of weight 0`)
    }
  }
  const known = new Set(traits.traits.map((t) => t.id))
  for (const id of dynasty.natureShows.traits) {
    if (!known.has(id)) report(file, 'natureShows.traits', `unknown trait "${id}"`)
  }
}

/** The English keys the families need: trait names, every culture's names, the houses, and the plots. */
export function dynastyTextKeys(
  traits: TraitsFile | undefined,
  dynasty: DynastyFile | undefined,
  dynasties: DynastiesFile | undefined,
): string[] {
  const names = new Set<string>()
  for (const culture of Object.values(dynasty?.cultures ?? {})) {
    for (const id of [...culture.male, ...culture.female]) names.add(id)
  }
  const houses = new Set<string>()
  for (const d of Object.values(dynasties?.dynasties ?? {})) if (d.house) houses.add(d.house)
  return [
    ...(traits?.traits.map((t) => `trait.${t.id}.name`) ?? []),
    ...[...names].map((id) => `name.given.${id}`),
    ...[...houses].map((id) => `name.house.${id}`),
    ...(dynasty?.plots.flatMap((p) => [
      `plot.${p.id}.name`,
      `plot.${p.id}.button`,
      ...p.effects.flatMap((e) =>
        e.kind === 'gamble' ? e.outcomes.map((o) => `plot.${p.id}.outcome.${o.id}`) : [],
      ),
    ]) ?? []),
  ]
}
