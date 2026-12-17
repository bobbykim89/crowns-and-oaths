import { useEffect, useMemo, useState } from 'react'
import type { GameSavesApi, RawSaveEntry } from '../app/save-api'
import { readHeader } from '../data/saves/save-file'
import { currentStamp } from './build-info'
import { ConfirmDialog } from './ConfirmDialog'
import { useContent } from './content-context'
import { GameButton } from './GameButton'
import { SaveRowText } from './LoadScreen'
import { saveRows } from './save-list-view'
import { UI_TEXT } from './text-keys'

/** The longest save name, in characters. */
export const SAVE_NAME_MAX = 60

interface SaveDialogProps {
  saves: GameSavesApi
  /** The name the box starts with: the country and the date. */
  defaultName: string
  /** Saves the game under `name`; resolves false when it couldn't be written. */
  onSave: (name: string) => Promise<boolean>
  onBack: () => void
}

/**
 * Saves the game under a name, over the saves already made, newest first. A name already used by a named
 * save asks before saving over it.
 */
export function SaveDialog({ saves, defaultName, onSave, onBack }: SaveDialogProps) {
  const content = useContent()
  const { t } = content.text
  const stamp = useMemo(() => currentStamp(content), [content])
  // Null until the list arrives: until then nobody knows which names are taken, so Save waits.
  const [entries, setEntries] = useState<readonly RawSaveEntry[] | null>(null)
  const [name, setName] = useState(defaultName)
  const [asking, setAsking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let current = true
    saves.list().then(
      (list) => {
        if (current) setEntries(list)
      },
      () => {
        if (current) setEntries([])
      },
    )
    return () => {
      current = false
    }
  }, [saves])

  const rows = useMemo(() => saveRows(entries ?? [], content, stamp), [entries, content, stamp])
  const finalName = name.trim().slice(0, SAVE_NAME_MAX)
  const taken = (entries ?? []).some((e) => {
    const header = readHeader(e.header)
    return header?.kind === 'manual' && header.name === finalName
  })

  const save = () => {
    setAsking(false)
    setSaving(true)
    setFailed(false)
    void onSave(finalName).then((ok) => {
      setSaving(false)
      setFailed(!ok)
    })
  }
  const ready = finalName !== '' && !saving && entries !== null
  const trySave = () => {
    if (!ready) return
    if (taken) setAsking(true)
    else save()
  }

  return (
    <div className="menu-backdrop">
      <div
        className="panel game-menu save-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t(UI_TEXT.savesSaveTitle)}
      >
        <h2>{t(UI_TEXT.savesSaveTitle)}</h2>
        <ul className="save-list">
          {rows.map((row) => (
            <li
              key={row.file}
              className={row.refusal === null ? 'save-row' : 'save-row refused'}
              data-testid="save-row"
            >
              <SaveRowText row={row} />
            </li>
          ))}
        </ul>
        <label className="save-name">
          {t(UI_TEXT.savesName)}
          <input
            type="text"
            value={name}
            maxLength={SAVE_NAME_MAX}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            // Esc goes through to the hotkeys, which take the menu back to its buttons.
            onKeyDown={(e) => {
              if (e.key === 'Enter') trySave()
            }}
          />
        </label>
        {failed && (
          <p className="save-failed" role="alert">
            {t(UI_TEXT.savesFailed)}
          </p>
        )}
        <div className="confirm-buttons">
          <GameButton
            label={t(UI_TEXT.savesSave)}
            tooltip={t(UI_TEXT.savesSave)}
            disabled={!ready}
            onPress={trySave}
          />
          <GameButton
            label={t(UI_TEXT.savesBack)}
            tooltip={t(UI_TEXT.savesBack)}
            onPress={onBack}
          />
        </div>
      </div>
      {asking && (
        <ConfirmDialog
          question={t(UI_TEXT.savesOverwriteAsk, { name: finalName })}
          yes={t(UI_TEXT.savesOverwrite)}
          no={t(UI_TEXT.savesCancel)}
          onYes={save}
          onNo={() => setAsking(false)}
        />
      )}
    </div>
  )
}
