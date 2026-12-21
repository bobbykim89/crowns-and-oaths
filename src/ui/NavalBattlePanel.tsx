import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import { textProvinceName } from './event-view'
import type { NavalBattleSideView, NavalBattleView } from './fleet-view'
import { WikiLink } from './wiki-link'

interface NavalBattlePanelProps {
  view: NavalBattleView
  /** Shows one of the battle's fleets. */
  onSelectFleet: (id: string) => void
  /** Shows the sea zone it is fought in. */
  onSelectPlace: (key: string) => void
  /** Clears the selection, which closes the panel. */
  onClose: () => void
}

/**
 * The selected naval battle, on the left over the map: where and which day, and the two sides side by side:
 * their hull, hull lost and ships sunk, morale, admiral, the day's dice and power, and their fleets.
 */
export function NavalBattlePanel({
  view,
  onSelectFleet,
  onSelectPlace,
  onClose,
}: NavalBattlePanelProps) {
  const text = useText()
  return (
    <aside className="panel battle-panel" data-testid="naval-battle-panel" data-map-cover="left">
      <div className="panel-header">
        <h2>
          {view.title} <WikiLink article="naval-battles" />
        </h2>
        <CloseButton onClose={onClose} />
      </div>
      <p>
        <button
          type="button"
          className="link-button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onSelectPlace(view.zone)}
        >
          {textProvinceName(text)(view.zone)}
        </button>{' '}
        · {view.dayText}
      </p>
      <div className="battle-sides">
        <Side side={view.attacker} testId="naval-attacker" onSelectFleet={onSelectFleet} />
        <Side side={view.defender} testId="naval-defender" onSelectFleet={onSelectFleet} />
      </div>
    </aside>
  )
}

function Side({
  side,
  testId,
  onSelectFleet,
}: {
  side: NavalBattleSideView
  testId: string
  onSelectFleet: (id: string) => void
}) {
  return (
    <section className="battle-side" data-testid={testId}>
      <p className="muted">{side.roleText}</p>
      <h3>{side.name}</h3>
      <p className="number">{side.hullText}</p>
      <p>{side.lostText}</p>
      <p>{side.sunkText}</p>
      <div className="army-morale">
        <span className="number">{side.morale.text}</span>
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
      {side.moraleLostText !== null && <p>{side.moraleLostText}</p>}
      <p>{side.admiralText}</p>
      {side.diceText !== null && <p>{side.diceText}</p>}
      {side.powerText !== null && (
        <>
          <p>
            <span className="number">{side.powerText}</span>
          </p>
          {side.powerLines.length > 0 && (
            <ul className="power-lines muted" data-testid="naval-power-lines">
              {side.powerLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </>
      )}
      <ul className="battle-armies">
        {side.fleets.map((f) => (
          <li key={f.id}>
            <button
              type="button"
              className="link-button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelectFleet(f.id)}
            >
              {f.title}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
