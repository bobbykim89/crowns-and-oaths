import type { SpeedTable } from '../data/content/load-content'
import {
  advanceDay,
  applyCommand,
  campaignHeld,
  owedPeace,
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

  /** Replaces the game with `edit` of it. Only the e2e hook uses it, to fire an event on demand. */
  transform(edit: (state: GameState) => GameState): void {
    this.current = edit(this.current)
  }

  /**
   * Whether an event waits for the player's answer, the realm has fallen, the year-500 question waits, or
   * the player owes terms to an enemy that capitulated: the clock can't run until then.
   */
  get held(): boolean {
    if (campaignHeld(this.current) || owedPeace(this.current) !== null) return true
    const player = this.current.player
    return player !== null && (this.current.countries[player]?.pending.length ?? 0) > 0
  }

  /**
   * Counts a frame of `realSeconds`. Returns how many days ran (none while held). A day that leaves an event
   * waiting ends the frame, and the rest of it is lost, as time behind the game menu is.
   */
  tick(realSeconds: number, running: boolean, speed: Speed): number {
    if (!running || this.held) return 0
    this.pendingDays += Math.min(realSeconds, MAX_FRAME_SECONDS) * this.speeds[speed - 1]!
    const due = Math.floor(this.pendingDays + EPSILON)
    let days = 0
    while (days < due) {
      try {
        this.current = advanceDay(this.current, this.rules)
      } catch (error) {
        // A day that throws loses the rest of the frame, so trying again later runs one day, not a backlog.
        this.pendingDays = 0
        throw error
      }
      days++
      if (this.held) {
        this.pendingDays = 0
        return days
      }
    }
    this.pendingDays = Math.max(0, this.pendingDays - days)
    return days
  }
}
