import { useEffect, useRef, useState } from 'react'
import type { SpeedTable } from '../data/content/load-content'
import { formatGameDate, type Text } from '../data/localization'
import { currentDate, newGame, type GameRules } from '../sim'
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
  /** Whether time may pass: unpaused, no game menu, page visible. */
  running: boolean
  speed: Speed
  frames?: FrameSource
}

/**
 * Runs the game clock on every frame and returns today's date for display. It re-renders only when the
 * day changes, not on every frame.
 */
export function useGameClock({
  rules,
  speeds,
  text,
  seed,
  running,
  speed,
  frames = animationFrames,
}: GameClockOptions) {
  const clockRef = useRef<GameClock>(null)
  clockRef.current ??= new GameClock(rules, speeds, newGame(rules, seed))
  const format = (clock: GameClock) =>
    formatGameDate(text, rules.calendar, currentDate(clock.state, rules))
  // Frame callbacks read the latest values through this ref, so they never need resubscribing.
  const live = useRef({ running, speed })
  live.current = { running, speed }
  const [date, setDate] = useState(() => format(clockRef.current!))

  useEffect(() => {
    const clock = clockRef.current!
    // One subscription per mount; the cleanup ends it, so StrictMode's remount can't leave two running.
    return frames((seconds) => {
      if (clock.tick(seconds, live.current.running, live.current.speed) > 0) setDate(format(clock))
    })
  }, [frames])

  return date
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
