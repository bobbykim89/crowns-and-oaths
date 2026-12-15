import { z } from '../zod'

// common/ai.json: the world's own rules (for now, how long the world log runs).

export const aiSchema = z.strictObject({
  world: z.strictObject({ logEntries: z.number().int().min(1) }),
})

export type AiFile = z.infer<typeof aiSchema>
