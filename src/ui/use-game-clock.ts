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
  // The next frame is booked even when this one throws, so one broken frame can't stop the loop for good.
  let id = requestAnimationFrame(function frame(now) {
    try {
      onFrame(last === null ? 0 : (now - last) / 1000)
    } finally {
      last = now
      id = requestAnimationFrame(frame)
    }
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
  /** The error a day threw, or null. While set, no day runs. */
  failure: Error | null
  /** Lets days run again once the player has seen the failure. */
  dismissFailure(): void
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
  // Frame callbacks read the latest values through this ref, so they never need resubscribing.
  const live = useRef({ running, speed })
  live.current = { running, speed }
  const [game, setGame] = useState(() => clockRef.current!.state)

  // A day that threw: the clock stops there until the player has seen it, so the day isn't tried again on
  // every frame behind the message.
  const [failure, setFailure] = useState<Error | null>(null)
  const failed = useRef(false)

  useEffect(() => {
    const clock = clockRef.current!
    // One subscription per mount; the cleanup ends it, so StrictMode's remount can't leave two running.
    return frames((seconds) => {
      if (failed.current) return
      try {
        if (clock.tick(seconds, live.current.running, live.current.speed) > 0) setGame(clock.state)
      } catch (error) {
        failed.current = true
        console.error(error)
        // The days of this frame that did run still show.
        setGame(clock.state)
        setFailure(error instanceof Error ? error : new Error(String(error)))
      }
    })
  }, [frames])
  const dismissFailure = useCallback(() => {
    failed.current = false
    setFailure(null)
  }, [])

  const apply = useCallback((country: string, command: Command) => {
    const clock = clockRef.current!
    const result = clock.apply(country, command)
    if (result.ok) setGame(clock.state)
    return result
  }, [])
  const transform = useCallback((edit: (state: GameState) => GameState) => {
    const clock = clockRef.current!
    clock.transform(edit)
    setGame(clock.state)
  }, [])
  // The date follows the text at once, so a language changed mid-game shows on the next render, not the next day.
  const date = formatGameDate(text, rules.calendar, currentDate(game, rules))
  return { date, game, apply, transform, failure, dismissFailure }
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
