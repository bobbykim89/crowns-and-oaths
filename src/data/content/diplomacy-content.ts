import {
  fixed,
  pairKey,
  percent,
  TREATY_KINDS,
  type Attitude,
  type DiplomacyRules,
  type PairKey,
  type StartRelations,
  type TreatyKind,
  type TreatyRules,
} from '../../sim'
import type { DiplomacyFile, RelationsFile } from './diplomacy-schemas'

// Diplomacy turned into the rules' millionths, every pair's starting relationship worked out, and the
// checks that span the relations file and the countries.

type Report = (file: string, field: string | null, message: string) => void

export const DIPLOMACY_FILES = {
  diplomacy: 'common/diplomacy.json',
  relations: 'scenarios/149/relations.json',
} as const

export function toDiplomacyRules(file: DiplomacyFile): DiplomacyRules {
  const treaties = Object.fromEntries(
    TREATY_KINDS.map((kind): [TreatyKind, TreatyRules] => {
      const t = file.treaties[kind]
      return [
        kind,
        {
          cost: fixed(t.cost),
          threshold: t.threshold,
          needsEmbassy: t.embassy ?? false,
          years: t.years ?? null,
        },
      ]
    }),
  ) as Record<TreatyKind, TreatyRules>
  return {
    power: {
      cap: fixed(file.power.cap),
      start: fixed(file.power.start),
      perDay: fixed(file.power.perDay),
      perEmbassy: percent(file.power.embassyPercent),
    },
    driftPerMonth: fixed(file.driftPerMonth),
    action: {
      powerPerDay: fixed(file.relationAction.powerPerDay),
      pointsPerDay: fixed(file.relationAction.pointsPerDay),
    },
    embassyDiscount: percent(file.embassyDiscountPercent),
    treaties,
    customsUnionBreaksBelow: file.customsUnionBreaksBelow,
    royalMarriageBaseline: fixed(file.royalMarriageBaseline),
    embargo: { cost: fixed(file.embargo.cost), below: file.embargo.below },
    insult: {
      cost: fixed(file.insult.cost),
      points: fixed(file.insult.points),
      blockMonths: file.insult.blockMonths,
      againMonths: file.insult.againMonths,
    },
    breaking: {
      partner: fixed(file.breaking.partner),
      others: fixed(file.breaking.others),
      byCountry: Object.fromEntries(
        Object.entries(file.breaking.byCountry).map(([id, c]) => [
          id,
          { partner: fixed(c.partner) },
        ]),
      ),
    },
    acceptance: { ...file.acceptance, attitude: { ...file.acceptance.attitude } },
  }
}

/** Every country in exactly one faction; attitudes name factions, pairs and factions name countries. */
export function checkRelations(
  file: RelationsFile,
  countries: readonly string[],
  report: Report,
): void {
  const at = DIPLOMACY_FILES.relations
  const known = new Set(countries)
  const factionOf = new Map<string, string>()
  for (const [faction, members] of Object.entries(file.factions)) {
    members.forEach((id, i) => {
      if (!known.has(id)) {
        report(at, `factions.${faction}.${i}`, `unknown country "${id}"`)
      } else if (factionOf.has(id)) {
        report(at, 'factions', `"${id}" is in more than one faction`)
      } else {
        factionOf.set(id, faction)
      }
    })
  }
  for (const id of countries) {
    if (!factionOf.has(id)) {
      report(at, 'factions', `"${id}" is in no faction`)
    }
  }
  file.attitudes.forEach((a, i) => {
    a.between.forEach((faction, side) => {
      if (!Object.hasOwn(file.factions, faction)) {
        report(at, `attitudes.${i}.between.${side}`, `unknown faction "${faction}"`)
      }
    })
  })
  file.pairs.forEach((p, i) => {
    p.between.forEach((id, side) => {
      if (!known.has(id)) report(at, `pairs.${i}.between.${side}`, `unknown country "${id}"`)
    })
  })
  if (file.federation !== null && !Object.hasOwn(file.factions, file.federation)) {
    report(at, 'federation', `unknown faction "${file.federation}"`)
  }
}

/**
 * Every pair of different countries' starting value and attitude: the pair's own value when the file gives
 * one, otherwise its factions' attitude's value (neutral when not listed; either order).
 */
export function toStartRelations(
  file: RelationsFile,
  countries: readonly string[],
): StartRelations {
  const factionOf = new Map<string, string>()
  for (const [faction, members] of Object.entries(file.factions)) {
    for (const id of members) factionOf.set(id, faction)
  }
  const attitudes = new Map<string, Attitude>()
  for (const a of file.attitudes) {
    attitudes.set(pairKey(a.between[0], a.between[1]), a.attitude)
  }
  const overrides = new Map(file.pairs.map((p) => [pairKey(p.between[0], p.between[1]), p.value]))
  const value: Record<PairKey, number> = {}
  const attitude: Record<PairKey, Attitude> = {}
  countries.forEach((a, i) => {
    for (const b of countries.slice(i + 1)) {
      const key = pairKey(a, b)
      const feeling = attitudes.get(pairKey(factionOf.get(a)!, factionOf.get(b)!)) ?? 'neutral'
      attitude[key] = feeling
      value[key] = fixed(overrides.get(key) ?? file.values[feeling])
    }
  })
  const members = file.federation === null ? [] : (file.factions[file.federation] ?? [])
  return { value, attitude, federation: countries.filter((id) => members.includes(id)) }
}

/** The English text diplomacy needs: each treaty's name and the embargo's. */
export function diplomacyTextKeys(): string[] {
  return [...TREATY_KINDS, 'embargo'].map((kind) => `treaty.${kind}.name`)
}
