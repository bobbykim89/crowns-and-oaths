import type { Command } from '../sim'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import type { FleetView } from './fleet-view'
import { GameButton } from './GameButton'
import { UI_TEXT } from './text-keys'
import { WikiLink } from './wiki-link'

interface FleetPanelProps {
  view: FleetView
  /** Splits, merges, stops or rehomes the fleet. */
  onCommand: (command: Command) => void
  /** Shows the sea zone or port it is in. */
  onSelectPlace: (key: string) => void
  /** Shows the naval battle it fights in. */
  onSelectBattle: (battle: string) => void
  /** Clears the selection, which closes the panel. */
  onClose: () => void
}

const COMMANDS = {
  split: { type: 'splitFleet', tip: UI_TEXT.navySplitTip },
  merge: { type: 'mergeFleets', tip: UI_TEXT.navyMergeTip },
  stop: { type: 'stopFleet', tip: UI_TEXT.navyStopTip },
  setHome: { type: 'setHomePort', tip: UI_TEXT.navySetHomeTip },
} as const

/**
 * The selected fleet, on the left over the map: where it is and where it sails (or the battle it fights), its
 * hull, morale and supplies, its admiral, ships and costs, and (for the player's own) its orders, each greyed
 * with why.
 */
export function FleetPanel({
  view,
  onCommand,
  onSelectPlace,
  onSelectBattle,
  onClose,
}: FleetPanelProps) {
  const { t } = useText()
  const bar = (share: number) => (
    <div
      className="progress"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(share * 100)}
    >
      <div className="progress-fill" style={{ width: `${share * 100}%` }} />
    </div>
  )
  return (
    <aside className="panel army-panel" data-testid="fleet-panel" data-map-cover="left">
      <div className="panel-header">
        <h2>
          {view.title} <WikiLink article="fleets" />
        </h2>
        <CloseButton onClose={onClose} />
      </div>
      <button
        type="button"
        className="link-button"
        data-testid="fleet-where"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() =>
          view.battle === null ? onSelectPlace(view.place) : onSelectBattle(view.battle)
        }
      >
        {view.where}
      </button>
      <div className="army-morale">
        <span className="number">{view.hull.text}</span>
        {bar(view.hull.share)}
      </div>
      <div className="army-morale">
        <span className="number">{view.morale.text}</span>
        {bar(view.morale.share)}
      </div>
      <p>{view.supplies}</p>
      <section className="province-section">
        <h3>
          {t(UI_TEXT.navyAdmiralHeading)} <WikiLink article="admirals" />
        </h3>
        <p className={view.admiral ? undefined : 'muted'}>
          {view.admiral ?? t(UI_TEXT.navyNoAdmiral)}
        </p>
      </section>
      <section className="province-section">
        <h3>
          {t(UI_TEXT.navyShipsHeading)} <WikiLink article="ships" />
        </h3>
        <ul className="army-regiments">
          {view.ships.map((s) => (
            <li key={s.id}>
              {s.text}
              {s.order && (
                <>
                  {' '}
                  <GameButton
                    label={s.order.label}
                    tooltip={
                      s.order.refusal ??
                      t(
                        s.order.kind === 'decommission'
                          ? UI_TEXT.navyDecommissionTip
                          : UI_TEXT.navyScrapTip,
                      )
                    }
                    disabled={s.order.refusal !== null}
                    testId={`fleet-${s.order.kind}-${s.type}`}
                    onPress={() => onCommand(s.order!.command)}
                  />
                </>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section className="province-section">
        <h3>
          {t(UI_TEXT.navyCostsHeading)} <WikiLink article="navy" />
        </h3>
        <p>{view.costs}</p>
      </section>
      {view.actions.length > 0 && (
        <div className="army-orders">
          {view.actions.map((action) => {
            const { type, tip } = COMMANDS[action.id]
            return (
              <GameButton
                key={action.id}
                label={action.label}
                tooltip={action.refusal ?? t(tip)}
                disabled={action.refusal !== null}
                testId={`fleet-${action.id}`}
                onPress={() => onCommand({ type, fleet: view.id })}
              />
            )
          })}
        </div>
      )}
    </aside>
  )
}
