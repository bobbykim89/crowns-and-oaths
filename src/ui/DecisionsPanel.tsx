import type { Command } from '../sim'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import type { DecisionRowView } from './decisions-view'
import { GameButton } from './GameButton'
import { panelTitleKey, UI_TEXT } from './text-keys'

interface DecisionsPanelProps {
  rows: readonly DecisionRowView[]
  /** Takes a decision. */
  onCommand: (command: Command) => void
  onClose: () => void
}

/** The Decisions panel (C): every decision the player's country could take, greyed with why when it can't. */
export function DecisionsPanel({ rows, onCommand, onClose }: DecisionsPanelProps) {
  const { t } = useText()
  return (
    <aside
      className="panel side-panel decisions-panel"
      data-testid="decisions-panel"
      data-map-cover="right"
    >
      <div className="panel-header">
        <h2>{t(panelTitleKey('decisions'))}</h2>
        <CloseButton onClose={onClose} />
      </div>
      {rows.map((row) => (
        <section
          key={row.id}
          className={`province-section decision${row.disabled === null ? '' : ' greyed'}`}
          data-testid={`decision-${row.id}`}
        >
          <h3>{row.name}</h3>
          <p>{row.text}</p>
          <ul className="decision-lines">
            {row.lines.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
          <GameButton
            label={t(UI_TEXT.decisionTake)}
            tooltip={
              row.reasons.length === 0
                ? row.name
                : t(UI_TEXT.tooltipNote, {
                    text: row.name,
                    note: row.reasons.join(t(UI_TEXT.listSeparator)),
                  })
            }
            disabled={row.disabled !== null}
            testId={`take-${row.id}`}
            onPress={() => onCommand({ type: 'takeDecision', decision: row.id })}
          />
          {row.disabled !== null && <p className="decision-reason">{row.disabled}</p>}
        </section>
      ))}
    </aside>
  )
}
