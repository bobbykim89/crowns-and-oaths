import {
  fixed,
  heritageStatKind,
  percent,
  REGION_STATS,
  type HeritageEffect,
  type HeritageStatContext,
  type HeritagesRules,
} from '../../sim'
import { z } from '../zod'

// Heritage from common/heritage.json: each heritage's countries and its effects, turned into the rules'
// millionths. An effect reads `percent` as a ratio and `add` as an amount, as research's do.

export const HERITAGE_FILE = 'common/heritage.json'

type Report = (file: string, field: string | null, message: string) => void

const id = z.string().regex(/^[a-z][a-z0-9_]*$/)
const regions = z.array(id).min(1).optional()
const effectSchema = z.union([
  z.strictObject({ stat: z.string(), percent: z.number(), regions }),
  z.strictObject({ stat: z.string(), add: z.number(), regions }),
])
type EffectFile = z.infer<typeof effectSchema>

export const heritageSchema = z.strictObject({
  heritages: z.array(
    z.strictObject({
      id,
      countries: z.array(id).min(1),
      effects: z.array(effectSchema),
    }),
  ),
})
export type HeritageFile = z.infer<typeof heritageSchema>

function toEffect(e: EffectFile): HeritageEffect {
  return {
    stat: e.stat,
    amount: 'percent' in e ? percent(e.percent) : fixed(e.add),
    regions: e.regions ?? null,
  }
}

export function toHeritageRules(file: HeritageFile): HeritagesRules {
  const of: Record<string, { id: string; effects: HeritageEffect[] }> = {}
  for (const h of file.heritages) {
    const heritage = { id: h.id, effects: h.effects.map(toEffect) }
    for (const c of h.countries) of[c] = heritage
  }
  return { of }
}

export function checkHeritage(
  file: HeritageFile,
  known: HeritageStatContext & {
    countries: ReadonlySet<string>
    regions: ReadonlySet<string>
  },
  report: Report,
): void {
  const ids = new Set<string>()
  const owned = new Set<string>()
  file.heritages.forEach((h, i) => {
    const where = `heritages.${i}`
    if (ids.has(h.id)) report(HERITAGE_FILE, where, `"${h.id}" is listed twice`)
    ids.add(h.id)
    for (const c of h.countries) {
      if (!known.countries.has(c))
        report(HERITAGE_FILE, `${where}.countries`, `unknown country "${c}"`)
      else if (owned.has(c)) report(HERITAGE_FILE, `${where}.countries`, `"${c}" has two heritages`)
      owned.add(c)
    }
    h.effects.forEach((e, j) => {
      const field = `${where}.effects.${j}`
      const kind = heritageStatKind(e.stat, known)
      if (kind === null) report(HERITAGE_FILE, field, `unknown stat "${e.stat}"`)
      else if (('percent' in e ? 'percent' : 'add') !== kind) {
        report(HERITAGE_FILE, field, `${e.stat} takes ${kind}`)
      }
      if (!e.regions) return
      if (!REGION_STATS.has(e.stat)) report(HERITAGE_FILE, field, `"${e.stat}" can't name regions`)
      for (const r of e.regions) {
        if (!known.regions.has(r))
          report(HERITAGE_FILE, `${field}.regions`, `unknown region "${r}"`)
      }
    })
  })
}

/** The text every heritage needs: its name and description. */
export function heritageTextKeys(file: HeritageFile | undefined): string[] {
  if (!file) return []
  return file.heritages.flatMap((h) => [`heritage.${h.id}.name`, `heritage.${h.id}.description`])
}
