import type { WorldRules } from '../../sim/world-log'
import type { AiFile } from './ai-schemas'

/** The world's rules and, from Phase 13, the AI's: one file. */
export const AI_FILE = 'common/ai.json'

export function toWorldRules(file: AiFile): WorldRules {
  return { logEntries: file.world.logEntries }
}
