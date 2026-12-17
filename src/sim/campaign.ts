import { toDayNumber } from './calendar'
import type { GameRules, GameState } from './game'

// How a campaign ends: the player's realm falls, or the year 500 comes.

/** Where the campaign stands: whether the player's realm has fallen, and the year-500 question. */
export interface CampaignState {
  /** The player's country owned no province at a day's end: the game is over. */
  fallen: boolean
  /** Before 1 January 500, asking on it until answered, and kept once the player plays on. */
  yearEnd: 'ahead' | 'asking' | 'kept'
}

export const CAMPAIGN_START: CampaignState = { fallen: false, yearEnd: 'ahead' }

/**
 * The day's end for the campaign: a player who owns no province has fallen, and on 1 January 500 the year-500
 * question is asked, once. A fall the same day comes first, and the question isn't asked. With no player,
 * nothing ends.
 */
export function campaignDay(state: GameState, rules: GameRules): GameState {
  const player = state.player
  if (player === null || state.campaign.fallen) return state
  if (!Object.values(state.provinces).some((p) => p.owner === player)) {
    return { ...state, campaign: { ...state.campaign, fallen: true } }
  }
  const year500 = toDayNumber(rules.calendar, { year: 500, month: 1, day: 1 })
  if (state.campaign.yearEnd === 'ahead' && state.day >= year500) {
    return { ...state, campaign: { ...state.campaign, yearEnd: 'asking' } }
  }
  return state
}

/** Whether the campaign stops the clock: the realm has fallen, or the year-500 question waits. */
export function campaignHeld(state: GameState): boolean {
  return state.campaign.fallen || state.campaign.yearEnd === 'asking'
}
