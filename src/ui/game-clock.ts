import type { SpeedTable } from '../data/content/load-content'
import {
  advanceDay,
  applyCommand,
  type Command,
  type CommandResult,
  type GameRules,
  type GameState,
} from '../sim'
import type { Speed } from './ui-state'

/**
 * The most real time one frame may count. After a freeze or sleep the game loses the time rather than
 * racing through the missed days.
 */
export const MAX_FRAME_SECONDS = 0.25

/** Keeps accumulated days from landing a hair under a whole day through floating-point error. */
const EPSILON = 1e-9

/**
 * Turns real time into game days at fixed speeds, the same on every computer. A partial day carries over
 * across frames, speed changes and holds, so x1's two seconds per day are exact over time.
 */
export class GameClock {
  private current: GameState
  private pendingDays = 0

  constructor(
    private readonly rules: GameRules,
    private readonly speeds: SpeedTable,
    state: GameState,
  ) {
    this.current = state
  }

  get state(): GameState {
    return this.current
  }

  /** Applies a player's command at once, paused or not; a refusal leaves the state as it was. */
  apply(country: string, command: Command): CommandResult {
    const result = applyCommand(this.current, this.rules, country, command)
    if (result.ok) this.current = result.state
    return result
  }

  /** Counts a frame of `realSeconds`. Returns how many days ran (none while held). */
  tick(realSeconds: number, running: boolean, speed: Speed): number {
    if (!running) return 0
    this.pendingDays += Math.min(realSeconds, MAX_FRAME_SECONDS) * this.speeds[speed - 1]!
    const days = Math.floor(this.pendingDays + EPSILON)
    for (let i = 0; i < days; i++) this.current = advanceDay(this.current, this.rules)
    this.pendingDays = Math.max(0, this.pendingDays - days)
    return days
  }
}
