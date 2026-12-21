import type { BattleSideView, BattleView } from './battle-view'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import { textProvinceName } from './event-view'
import { UI_TEXT } from './text-keys'
import { Tooltip } from './Tooltip'
import { WikiLink } from './wiki-link'

interface BattlePanelProps {
  view: BattleView
  /** Shows one of the battle's armies. */
  onSelectArmy: (id: string) => void
  /** Shows the province it is fought in. */
  onSelectProvince: (key: string) => void
  /** Clears the selection, which closes the panel. */
  onClose: () => void
}

/**
 * The selected battle, on the left over the map in place of the army panel: where and which day, and the two
 * sides side by side: their soldiers, losses, morale, commander, the day's dice and power, and their armies.
 */
export function BattlePanel({ view, onSelectArmy, onSelectProvince, onClose }: BattlePanelProps) {
  const text = useText()
  return (
    <aside className="panel battle-panel" data-testid="battle-panel" data-map-cover="left">
      <div className="panel-header">
        <h2>
          {view.title} <WikiLink article="battles" />
        </h2>
        <CloseButton onClose={onClose} />
      </div>
      <p>
        <button
          type="button"
          className="link-button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onSelectProvince(view.province)}
        >
          {textProvinceName(text)(view.province)}
        </button>{' '}
        · {view.dayText}
      </p>
      <div className="battle-sides">
        <Side side={view.attacker} testId="battle-attacker" onSelectArmy={onSelectArmy} />
        <Side side={view.defender} testId="battle-defender" onSelectArmy={onSelectArmy} />
      </div>
    </aside>
  )
}

function Side({
  side,
  testId,
  onSelectArmy,
}: {
  side: BattleSideView
  testId: string
  onSelectArmy: (id: string) => void
}) {
  const { t } = useText()
  return (
    <section className="battle-side" data-testid={testId}>
      <p className="muted">{side.roleText}</p>
      <h3>{side.name}</h3>
      <p>
        {t(UI_TEXT.militarySoldiersLabel)} <span className="number">{side.soldiersText}</span>
      </p>
      <p>{side.lostText}</p>
      <div className="army-morale">
        <span>
          {t(UI_TEXT.militaryMoraleLabel)} <span className="number">{side.morale.text}</span>{' '}
          <WikiLink article="morale" />
        </span>
        <div
          className="progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(side.morale.share * 100)}
        >
          <div className="progress-fill" style={{ width: `${side.morale.share * 100}%` }} />
        </div>
      </div>
      {side.moraleLostText !== null && (
        <p>
          <Tooltip
            content={side.moraleTooltip.map((line) => (
              <div key={line}>{line}</div>
            ))}
          >
            <span>{side.moraleLostText}</span>
          </Tooltip>
        </p>
      )}
      <p>{side.commanderText}</p>
      {side.diceText !== null && <p>{side.diceText}</p>}
      {side.powerText !== null && (
        <>
          <p>
            <span className="number">{side.powerText}</span>
            {side.landing && (
              <>
                {' '}
                <WikiLink article="landings" />
              </>
            )}
          </p>
          {side.powerLines.length > 0 && (
            <ul className="power-lines muted" data-testid="battle-power-lines">
              {side.powerLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </>
      )}
      <ul className="battle-armies">
        {side.armies.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              className="link-button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelectArmy(a.id)}
            >
              {a.title}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
