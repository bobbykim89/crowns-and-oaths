import { useState } from 'react'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import { panelTitleKey, UI_TEXT } from './text-keys'
import type { WorldLogView } from './world-log-view'

interface WorldLogPanelProps {
  /** The log, all of it or only what touches the player. */
  view: (onlyTouching: boolean) => WorldLogView
  /** Opens the Diplomacy panel on a row's country. */
  onSelectCountry: (country: string) => void
  onClose: () => void
}

/**
 * The World log panel (L): what happened between the nations, newest first, each line opening the Diplomacy
 * panel on its first country. A toggle keeps only what touches the player.
 */
export function WorldLogPanel({ view, onSelectCountry, onClose }: WorldLogPanelProps) {
  const { t } = useText()
  const [onlyTouching, setOnlyTouching] = useState(false)
  const { rows } = view(onlyTouching)
  const label = t(UI_TEXT.logOnlyTouching)
  return (
    <aside
      className="panel side-panel world-log-panel"
      data-testid="world-log-panel"
      data-map-cover="right"
    >
      <div className="panel-header">
        <h2>{t(panelTitleKey('worldLog'))}</h2>
        <CloseButton onClose={onClose} />
      </div>
      <GameButton
        label={label}
        tooltip={label}
        pressed={onlyTouching}
        testId="world-log-touching"
        onPress={() => setOnlyTouching(!onlyTouching)}
      />
      {rows.length === 0 ? (
        <p className="muted" data-testid="world-log-empty">
          {t(UI_TEXT.logEmpty)}
        </p>
      ) : (
        <ul className="world-log">
          {rows.map((row, i) => (
            <li key={i} data-testid="world-log-row" className={row.touches ? 'touches' : undefined}>
              <span className="muted">{row.date}</span>
              <button
                type="button"
                className="link-button"
                data-testid="world-log-country"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onSelectCountry(row.country)}
              >
                {row.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}
