import type { Command } from '../sim'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import type { DiplomacyView } from './diplomacy-view'
import { GameButton } from './GameButton'
import { HeritageSection } from './HeritageSection'
import { panelTitleKey } from './text-keys'
import { Tooltip } from './Tooltip'
import { WikiLink } from './wiki-link'

interface DiplomacyPanelProps {
  view: DiplomacyView
  /** Shows a country's relationship and actions below the list. */
  onSelect: (country: string) => void
  /** Improves, proposes, breaks or embargoes. */
  onCommand: (command: Command) => void
  onClose: () => void
}

const ARROWS = { up: '▲', down: '▼' } as const

/**
 * The Diplomacy panel (F): diplomatic power, every other country by relationship with its treaties, and
 * the selected country's relationship, wars and truces, and actions, each greyed with why when it can't be
 * used.
 */
export function DiplomacyPanel({ view, onSelect, onCommand, onClose }: DiplomacyPanelProps) {
  const { t } = useText()
  const { selected } = view
  return (
    <aside
      className="panel side-panel diplomacy-panel"
      data-testid="diplomacy-panel"
      data-map-cover="right"
    >
      <div className="panel-header">
        <h2>{t(panelTitleKey('diplomacy'))}</h2>
        <CloseButton onClose={onClose} />
      </div>
      <p className="diplomacy-power" data-testid="diplomacy-power">
        {view.power}
      </p>
      <ul className="diplomacy-rows">
        {view.rows.map((row) => (
          <li key={row.country}>
            <button
              type="button"
              className="diplomacy-row"
              aria-pressed={selected?.country === row.country}
              data-testid={`diplomacy-row-${row.country}`}
              // Never takes focus from a mouse press, as GameButton: keys stay with the hotkeys.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelect(row.country)}
            >
              <span className="diplomacy-row-name">{row.name}</span>
              <span className="diplomacy-row-relation">
                {row.relation}
                {row.arrow && ` ${ARROWS[row.arrow]}`}
              </span>
              <span className="diplomacy-row-treaties">{row.treaties}</span>
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <section className="province-section diplomacy-detail" data-testid="diplomacy-detail">
          <h3>{selected.name}</h3>
          <p data-testid="diplomacy-relation">{selected.relation}</p>
          {selected.drift !== '' && <p className="muted">{selected.drift}</p>}
          {selected.heritage !== null && (
            <HeritageSection view={selected.heritage} testId="diplomacy-heritage" />
          )}
          {selected.wars.map((line) => (
            <p key={line} data-testid="diplomacy-war">
              {line}
            </p>
          ))}
          {selected.truces.map((line) => (
            <p key={line} className="muted" data-testid="diplomacy-truce">
              {line}
            </p>
          ))}
          {selected.treaties.map((line) => (
            <p key={line} className="muted" data-testid="diplomacy-treaty">
              {line}
            </p>
          ))}
          {selected.claim !== '' && (
            <p data-testid="diplomacy-claim">
              {selected.claim} <WikiLink article="claims" />
            </p>
          )}
          {selected.stage !== null && (
            <p data-testid="diplomacy-stage">
              <Tooltip content={selected.stage.description}>
                <span>{selected.stage.name}</span>
              </Tooltip>{' '}
              <WikiLink article="ai-aims" />
            </p>
          )}
          {selected.theirClaim !== '' && (
            <p data-testid="diplomacy-their-claim">
              {selected.theirClaim} <WikiLink article="claims" />
            </p>
          )}
          {selected.insulted !== '' && (
            <p className="muted" data-testid="diplomacy-insulted">
              {selected.insulted} <WikiLink article="relationships" />
            </p>
          )}
          <ul className="diplomacy-actions">
            {selected.actions.map((action) => {
              const note = action.disabled ?? action.verdict
              return (
                <li key={action.testId} className={action.disabled === null ? '' : 'greyed'}>
                  <GameButton
                    label={action.label}
                    tooltip={action.tooltip}
                    disabled={action.disabled !== null}
                    testId={action.testId}
                    onPress={() => onCommand(action.command)}
                  />
                  {note !== null && <span className="diplomacy-note">{note}</span>}
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </aside>
  )
}
