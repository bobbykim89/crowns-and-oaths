import { useState } from 'react'
import type { Command } from '../sim'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import type { FleetView } from './fleet-view'
import { GameButton } from './GameButton'
import { LeaderList } from './LeaderList'
import { SplitList } from './SplitList'
import { StrengthSection } from './StrengthSection'
import { UI_TEXT } from './text-keys'
import { WikiLink } from './wiki-link'

interface FleetPanelProps {
  view: FleetView
  /** Splits, merges, stops or rehomes the fleet, or puts it on a convoy or another operation. */
  onCommand: (command: Command) => void
  /** Starts picking sea zones on the map for the fleet's patrol, raid or landing support. */
  onPick: (kind: 'patrol' | 'raid' | 'support') => void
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
  onPick,
  onSelectPlace,
  onSelectBattle,
  onClose,
}: FleetPanelProps) {
  const { t } = useText()
  const [menuOpen, setMenuOpen] = useState(false)
  const [splitting, setSplitting] = useState(false)
  /** An Operation menu item chosen: patrol, raid and landing support pick zones; a convoy or a join orders at once. */
  const choose = (id: string) => {
    setMenuOpen(false)
    if (id === 'patrol' || id === 'raid' || id === 'support') return onPick(id)
    const [kind, target] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)]
    onCommand(
      kind === 'convoy'
        ? { type: 'startConvoy', fleet: view.id, route: target }
        : { type: 'joinOperation', fleet: view.id, operation: target },
    )
  }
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
      {view.operation && (
        <p data-testid="fleet-operation-line">
          {view.operation} <WikiLink article="operations" />
        </p>
      )}
      <section className="province-section">
        <h3>
          {t(UI_TEXT.navyAdmiralHeading)} <WikiLink article="admirals" />
        </h3>
        {view.admirals ? (
          <LeaderList
            prefix="fleet-admiral"
            listId="fleet-admirals"
            line={view.admiral ?? t(UI_TEXT.navyNoAdmiral)}
            leaders={view.admirals}
            onCommand={onCommand}
          />
        ) : (
          <p className={view.admiral ? undefined : 'muted'}>
            {view.admiral ?? t(UI_TEXT.navyNoAdmiral)}
          </p>
        )}
      </section>
      <StrengthSection
        attack={view.strength.attack}
        defense={view.strength.defense}
        article="naval-battles"
        testId="fleet-strength"
      />
      <section className="province-section">
        <h3>
          {t(UI_TEXT.navyShipsHeading)} <WikiLink article="ships" />
        </h3>
        <ul className="army-regiments">
          {view.ships.map((s) => (
            <li key={s.id}>
              <div className="army-regiment">
                <span>{s.text}</span>
                <span className="muted unit-stats">{s.statsText}</span>
              </div>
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
        {view.research.length > 0 && (
          <p className="muted" data-testid="fleet-costs-research">
            {view.research.join(t(UI_TEXT.listSeparator))}
          </p>
        )}
      </section>
      {view.operationMenu.length > 0 && (
        <div className="army-orders">
          <GameButton
            label={t(UI_TEXT.navyOperationMenu)}
            tooltip={t(UI_TEXT.navyOperationMenuTip)}
            pressed={menuOpen}
            testId="fleet-operation"
            onPress={() => setMenuOpen(!menuOpen)}
          />
          {menuOpen && (
            <ul className="military-list" role="menu">
              {view.operationMenu.map((item) => (
                <li key={item.id}>
                  <GameButton
                    label={item.label}
                    tooltip={item.refusal ?? item.label}
                    disabled={item.refusal !== null}
                    testId={`fleet-op-${item.id}`}
                    onPress={() => choose(item.id)}
                  />
                  {item.id === 'support' && <WikiLink article="landings" />}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {view.actions.length > 0 && (
        <div className="army-orders">
          {view.actions.map((action) => {
            const { type, tip } = COMMANDS[action.id]
            // Split opens the list of ships to choose from.
            const split = action.id === 'split'
            return (
              <GameButton
                key={action.id}
                label={action.label}
                tooltip={action.refusal ?? t(tip)}
                disabled={action.refusal !== null}
                pressed={split ? splitting : undefined}
                testId={`fleet-${action.id}`}
                onPress={() =>
                  split ? setSplitting(!splitting) : onCommand({ type, fleet: view.id })
                }
              />
            )
          })}
        </div>
      )}
      {view.splitList && splitting && (
        <SplitList
          prefix="fleet-split"
          rows={view.splitList.map((s) => ({ id: s.id, label: `${s.text} · ${s.hullText}` }))}
          refusal={view.actions.find((a) => a.id === 'split')?.refusal ?? null}
          noneText={t(UI_TEXT.navySplitNone)}
          allText={t(UI_TEXT.navySplitAll)}
          selectedLabel={t(UI_TEXT.navySplitSelected)}
          halfLabel={t(UI_TEXT.navySplitHalf)}
          halfTip={t(UI_TEXT.navySplitTip)}
          onSplit={(ships) =>
            onCommand(
              ships === null
                ? { type: 'splitFleet', fleet: view.id }
                : { type: 'splitFleet', fleet: view.id, ships },
            )
          }
        >
          <GameButton
            label={t(UI_TEXT.navySplitDeep)}
            tooltip={view.splitDeep ?? t(UI_TEXT.navySplitDeep)}
            disabled={view.splitDeep !== null}
            testId="fleet-split-deep"
            onPress={() => onCommand({ type: 'splitFleet', fleet: view.id, deepWater: true })}
          />
        </SplitList>
      )}
    </aside>
  )
}
