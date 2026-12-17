import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { GameSavesApi } from '../app/save-api'
import type { GameContent } from '../data/content/load-content'
import { encodeState, newSaveHeader, type SaveKind } from '../data/saves/save-file'
import { fromDayNumber, type GameState } from '../sim'
import { currentStamp } from './build-info'
import { defaultSaveName } from './save-list-view'
import { UI_TEXT } from './text-keys'

/**
 * Saving the game as it stands. `save` writes a save of any kind: a named or quick save that works says
 * "Game saved", and a quick save or autosave that fails says it couldn't be saved (the Save dialog says that
 * itself). Each new year writes an autosave, unless the player turned it off, though not on the day the game
 * started or loaded.
 */
export function useSaving(options: {
  saves: GameSavesApi
  content: GameContent
  game: GameState
  gameRef: { current: GameState }
  showNotice: (text: string) => void
  /** Whether the year's turn writes an autosave: the player's setting. */
  autosave: boolean
}): { save(kind: SaveKind, name: string): Promise<boolean> } {
  const { saves, content, game, gameRef, showNotice, autosave } = options
  const stamp = useMemo(() => currentStamp(content), [content])
  const { t } = content.text

  const save = useCallback(
    async (kind: SaveKind, name: string) => {
      const now = gameRef.current
      const ok = await saves
        .write(newSaveHeader(now, stamp, kind, name, Date.now()), encodeState(now))
        .then(
          () => true,
          () => false,
        )
      if (ok && kind !== 'auto') showNotice(t(UI_TEXT.savesSaved))
      if (!ok && kind !== 'manual') showNotice(t(UI_TEXT.savesFailed))
      return ok
    },
    [saves, stamp, gameRef, showNotice, t],
  )

  // The year of the last day seen: a later year writes the autosave, however many days a frame ran.
  const yearOf = (day: number) => fromDayNumber(content.rules.calendar, day).year
  const seenYear = useRef<number | null>(null)
  const year = yearOf(game.day)
  const over = game.campaign.fallen
  useEffect(() => {
    const last = seenYear.current
    seenYear.current = year
    if (last === null || year <= last || over || !autosave) return
    void save('auto', defaultSaveName(gameRef.current, content))
  }, [year, over, autosave, save, gameRef, content])

  return { save }
}
