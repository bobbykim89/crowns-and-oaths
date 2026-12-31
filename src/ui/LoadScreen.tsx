import { useCallback, useEffect, useRef, useState } from 'react'
import type { GameSavesApi } from '../app/save-api'
import { decodeSave, type SaveStamp } from '../data/saves/save-file'
import type { GameState } from '../sim'
import { ConfirmDialog } from './ConfirmDialog'
import { useContent } from './content-context'
import { GameButton } from './GameButton'
import { refusalText, saveRows, type SaveRow } from './save-list-view'
import { UI_TEXT } from './text-keys'

interface LoadScreenProps {
  saves: GameSavesApi
  /** What a save must match to load in this build. */
  stamp: SaveStamp
  /** A save was loaded: play it. */
  onLoad: (game: GameState) => void
  onBack: () => void
  /** In a game: ask before loading, since progress since the last save is lost. */
  askFirst: boolean
  /** On the title screen, where no hotkeys run: the screen listens for Esc itself. */
  escapeKey: boolean
}

/** Every save, newest first: load one, or delete one after a question. A save that can't load says why. */
export function LoadScreen({ saves, stamp, onLoad, onBack, askFirst, escapeKey }: LoadScreenProps) {
  const content = useContent()
  const { t } = content.text
  const [rows, setRows] = useState<SaveRow[] | null>(null)
  const [asking, setAsking] = useState<{ kind: 'load' | 'delete'; row: SaveRow } | null>(null)

  const refresh = useCallback(() => {
    let current = true
    saves.list().then(
      (entries) => {
        if (current) setRows(saveRows(entries, content, stamp))
      },
      () => {
        if (current) setRows([])
      },
    )
    return () => {
      current = false
    }
  }, [saves, content, stamp])
  useEffect(refresh, [refresh])

  useEffect(() => {
    if (!escapeKey) return
    // Esc answers an open question with no, and only otherwise backs out.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (asking !== null) setAsking(null)
      else onBack()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [escapeKey, onBack, asking])

  // A read still going when the screen closes must load nothing: the player has gone elsewhere.
  const open = useRef(true)
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])

  const load = (row: SaveRow) => {
    setAsking(null)
    void saves
      .read(row.file)
      .catch(() => null)
      .then((save) => {
        if (!open.current) return
        const loaded =
          save === null
            ? ({ ok: false, refusal: { kind: 'damaged' } } as const)
            : decodeSave(save.header, save.state, stamp, content.rules)
        if (loaded.ok) return onLoad(loaded.game)
        // It changed since the list was read: show why it can't load.
        const reason = refusalText(content, loaded.refusal)
        setRows(
          (all) => all?.map((r) => (r.file === row.file ? { ...r, refusal: reason } : r)) ?? null,
        )
      })
  }
  const remove = (row: SaveRow) => {
    setAsking(null)
    void saves
      .remove(row.file)
      .catch(() => {})
      .then(refresh)
  }

  return (
    <div className="menu-backdrop">
      <div
        className="panel game-menu load-screen"
        role="dialog"
        aria-modal="true"
        aria-label={t(UI_TEXT.savesTitle)}
        data-testid="load-screen"
      >
        <h2>{t(UI_TEXT.savesTitle)}</h2>
        {rows !== null && rows.length === 0 && <p>{t(UI_TEXT.savesNone)}</p>}
        <ul className="save-list">
          {rows?.map((row) => (
            <li
              key={row.file}
              className={row.refusal === null ? 'save-row' : 'save-row refused'}
              data-testid="save-row"
            >
              <SaveRowText row={row} />
              <div className="save-row-buttons">
                {row.refusal === null && (
                  <GameButton
                    label={t(UI_TEXT.savesLoad)}
                    tooltip={t(UI_TEXT.savesLoad)}
                    onPress={() => (askFirst ? setAsking({ kind: 'load', row }) : load(row))}
                  />
                )}
                <GameButton
                  label={t(UI_TEXT.savesDelete)}
                  tooltip={t(UI_TEXT.savesDelete)}
                  onPress={() => setAsking({ kind: 'delete', row })}
                />
              </div>
            </li>
          ))}
        </ul>
        <GameButton label={t(UI_TEXT.savesBack)} tooltip={t(UI_TEXT.savesBack)} onPress={onBack} />
      </div>
      {asking?.kind === 'load' && (
        <ConfirmDialog
          question={t(UI_TEXT.savesLoadAsk, { name: asking.row.name })}
          yes={t(UI_TEXT.savesLoad)}
          no={t(UI_TEXT.stay)}
          onYes={() => load(asking.row)}
          onNo={() => setAsking(null)}
        />
      )}
      {asking?.kind === 'delete' && (
        <ConfirmDialog
          question={t(UI_TEXT.savesDeleteAsk, { name: asking.row.name })}
          yes={t(UI_TEXT.savesDelete)}
          no={t(UI_TEXT.savesCancel)}
          onYes={() => remove(asking.row)}
          onNo={() => setAsking(null)}
        />
      )}
    </div>
  )
}

/** A save's name, kind, country and dates, and why it can't load: the text of a row in a save list. */
export function SaveRowText({ row }: { row: SaveRow }) {
  return (
    <div className="save-row-text">
      <strong>{row.name}</strong>
      {row.kind !== null && <span className="save-kind">{row.kind}</span>}
      {row.country !== null && (
        <span>
          {row.country} · {row.date}
        </span>
      )}
      {row.savedAt !== null && <span>{row.savedAt}</span>}
      {row.refusal !== null && <span className="save-refusal">{row.refusal}</span>}
    </div>
  )
}
