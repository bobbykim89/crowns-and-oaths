import type { Command } from '../sim'
import { BreakdownView } from './Breakdown'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import type { GovernmentView } from './stability-view'
import { panelTitleKey, UI_TEXT } from './text-keys'
import { Tooltip } from './Tooltip'

interface GovernmentPanelProps {
  view: GovernmentView
  /** Gives the player's command: set the tax level. */
  onCommand: (command: Command) => void
  /** Selects a province in revolt by its key. */
  onSelectProvince: (key: string) => void
  onClose: () => void
}

/** The Government panel (G): stability, the tax level, and the provinces in revolt. */
export function GovernmentPanel({
  view,
  onCommand,
  onSelectProvince,
  onClose,
}: GovernmentPanelProps) {
  const { t } = useText()
  return (
    <aside
      className="panel side-panel government-panel"
      data-testid="government-panel"
      data-map-cover="right"
    >
      <div className="panel-header">
        <h2>{t(panelTitleKey('government'))}</h2>
        <CloseButton onClose={onClose} />
      </div>
      <section className="province-section">
        <p data-testid="government-stability">
          <Tooltip content={<BreakdownView breakdown={view.stability.breakdown} />}>
            <span className="number">{view.stability.text}</span>
          </Tooltip>
        </p>
      </section>
      <section className="province-section">
        <h3>{t(UI_TEXT.governmentTaxLevel)}</h3>
        <div className="tax-levels" role="group" aria-label={t(UI_TEXT.governmentTaxLevel)}>
          {view.taxLevels.map((level) => (
            <GameButton
              key={level.id}
              label={level.name}
              tooltip={level.tooltip}
              pressed={level.pressed}
              testId={`tax-${level.id}`}
              onPress={() => onCommand({ type: 'setTaxLevel', level: level.id })}
            />
          ))}
        </div>
        <p data-testid="tax-note">{view.taxNote}</p>
      </section>
      <section className="province-section">
        <h3>{t(UI_TEXT.governmentInRevolt, { count: view.revolts.length })}</h3>
        <ul className="revolt-list">
          {view.revolts.map((r) => (
            <li key={r.key}>
              <GameButton
                label={r.name}
                tooltip={t(UI_TEXT.governmentSelectProvince, { name: r.name })}
                testId={`revolt-${r.key}`}
                onPress={() => onSelectProvince(r.key)}
              />
            </li>
          ))}
        </ul>
      </section>
    </aside>
  )
}
