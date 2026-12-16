import { useCallback, useEffect, useRef, useState } from 'react'
import type { SpeedTable } from '../data/content/load-content'
import { formatGameDate, type Text } from '../data/localization'
import {
  currentDate,
  newGame,
  type Command,
  type CommandResult,
  type GameRules,
  type GameState,
} from '../sim'
import { aiAtStart } from './e2e-hook'
import { GameClock } from './game-clock'
import type { Speed } from './ui-state'

/** Calls `onFrame` with the real seconds since the previous frame; returns a function that stops it. */
export type FrameSource = (onFrame: (seconds: number) => void) => () => void

/**
 * Frames from the browser's animation loop. The first frame reports 0 seconds, and so does the first frame
 * after the page is shown again: the browser sends no frames while hidden, and that gap is not game time.
 */
export const animationFrames: FrameSource = (onFrame) => {
  let last: number | null = null
  const restart = () => (last = null)
  document.addEventListener('visibilitychange', restart)
  let id = requestAnimationFrame(function frame(now) {
    onFrame(last === null ? 0 : (now - last) / 1000)
    last = now
    id = requestAnimationFrame(frame)
  })
  return () => {
    cancelAnimationFrame(id)
    document.removeEventListener('visibilitychange', restart)
  }
}

interface GameClockOptions {
  rules: GameRules
  speeds: SpeedTable
  /** Formats the date for display. */
  text: Text
  /** The new game's dice seed. Read once, when the clock is first created. */
  seed: number
  /** The player's country, whose events wait for an answer. Read once, like the seed. */
  player: string
  /** A game to start from instead of a new one (tests). Read once, like the seed. */
  start?: GameState
  /** Whether time may pass: unpaused, no game menu, page visible. */
  running: boolean
  speed: Speed
  frames?: FrameSource
}

/** What the clock shows: today's date for display, and the game as it stands. */
export interface ClockView {
  date: string
  game: GameState
}

/** The clock's view, and a way to give it the player's commands. */
export interface GameClockControls extends ClockView {
  /** Applies a command at once, paused or not, and shows the result. */
  apply(country: string, command: Command): CommandResult
  /** Replaces the game with `edit` of it and shows the result. Only the e2e hook uses it. */
  transform(edit: (state: GameState) => GameState): void
}

/**
 * Runs the game clock on every frame and returns today's date and game state. It re-renders only when the
 * day changes or a command is applied, not on every frame.
 */
export function useGameClock({
  rules,
  speeds,
  text,
  seed,
  player,
  start,
  running,
  speed,
  frames = animationFrames,
}: GameClockOptions): GameClockControls {
  const clockRef = useRef<GameClock>(null)
  clockRef.current ??= new GameClock(
    rules,
    speeds,
    start ?? newGame(rules, seed, player, { ai: aiAtStart() }),
  )
  const view = (clock: GameClock): ClockView => ({
    date: formatGameDate(text, rules.calendar, currentDate(clock.state, rules)),
    game: clock.state,
  })
  // Frame callbacks read the latest values through this ref, so they never need resubscribing.
  const live = useRef({ running, speed })
  live.current = { running, speed }
  const [shown, setShown] = useState(() => view(clockRef.current!))

  useEffect(() => {
    const clock = clockRef.current!
    // One subscription per mount; the cleanup ends it, so StrictMode's remount can't leave two running.
    return frames((seconds) => {
      if (clock.tick(seconds, live.current.running, live.current.speed) > 0) setShown(view(clock))
    })
  }, [frames])

  const apply = useCallback(
    (country: string, command: Command) => {
      const clock = clockRef.current!
      const result = clock.apply(country, command)
      if (result.ok) setShown(view(clock))
      return result
    },
    // view reads only rules and text, which a game keeps for its whole life
    [],
  )
  const transform = useCallback((edit: (state: GameState) => GameState) => {
    const clock = clockRef.current!
    clock.transform(edit)
    setShown(view(clock))
    // view reads only rules and text, as above
  }, [])
  return { ...shown, apply, transform }
}

/** Whether the page is visible: not minimised, and not switched away from on the desktop. */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  return visible
}
