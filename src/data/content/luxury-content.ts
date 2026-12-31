import { fixed, type LuxuryRules } from '../../sim'
import { z } from '../zod'
import { color, textId, uniqueIds } from './schemas'

// The kinds of luxury a province may have of its own, from common/luxuries.json. Which province has which is on
// its entry in map/provinces.json.

export const LUXURY_FILE = 'common/luxuries.json'

export const luxuriesSchema = z
  .strictObject({
    /** Units a day the first guild makes in a province with a luxury, of that kind. */
    guildPerDay: z.number().min(0),
    kinds: z.array(
      z.strictObject({
        id: textId,
        /** Its color in the luxuries map mode. */
        color,
      }),
    ),
  })
  .superRefine((file, ctx) => uniqueIds(file.kinds, 'kinds', 'luxury', ctx))
export type LuxuriesFile = z.infer<typeof luxuriesSchema>

export function toLuxuryRules(file: LuxuriesFile): LuxuryRules {
  return { guildPerDay: fixed(file.guildPerDay), kinds: file.kinds.map((k) => k.id) }
}

export function luxuryTextKeys(file: LuxuriesFile | undefined): string[] {
  return file?.kinds.map((k) => `luxury.${k.id}.name`) ?? []
}
