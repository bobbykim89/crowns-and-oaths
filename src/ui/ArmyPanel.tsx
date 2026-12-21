import { useState } from 'react'
import type { Command } from '../sim'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import type { ArmyView } from './military-view'
import { LeaderList } from './LeaderList'
import { SplitList } from './SplitList'
import { StrengthSection } from './StrengthSection'
import { UI_TEXT } from './text-keys'
import { WikiLink } from './wiki-link'

interface ArmyPanelProps {
  view: ArmyView
  /** Splits, merges, stops or disbands the army. */
  onCommand: (command: Command) => void
  /** Shows the province it stands in. */
  onSelectProvince: (key: string) => void
  /** Shows the battle it fights in. */
  onSelectBattle: (battle: string) => void
  /** Clears the selection, which closes the panel. */
  onClose: () => void
}

const ORDERS = [
  { id: 'split', type: 'splitArmy', label: UI_TEXT.militarySplit, tip: UI_TEXT.militarySplitTip },
  { id: 'merge', type: 'mergeArmies', label: UI_TEXT.militaryMerge, tip: UI_TEXT.militaryMergeTip },
  { id: 'stop', type: 'stopArmy', label: UI_TEXT.militaryStop, tip: UI_TEXT.militaryStopTip },
  {
    id: 'disband',
    type: 'disbandArmy',
    label: UI_TEXT.militaryDisband,
    tip: UI_TEXT.militaryDisbandTip,
  },
] as const

/**
 * The selected army, on the left over the map: where it is and where it goes (or the battle it fights), its
 * soldiers and morale, its commander, regiments and costs (none for the rebels), and (for the player's own)
 * its orders, each greyed with why.
 */
export function ArmyPanel({
  view,
  onCommand,
  onSelectProvince,
  onSelectBattle,
  onClose,
}: ArmyPanelProps) {
  const { t } = useText()
  const [splitting, setSplitting] = useState(false)
  return (
    <aside className="panel army-panel" data-testid="army-panel" data-map-cover="left">
      <div className="panel-header">
        <h2>{view.title}</h2>
        <CloseButton onClose={onClose} />
      </div>
      <button
        type="button"
        className="link-button"
        data-testid="army-where"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() =>
          view.battle === null ? onSelectProvince(view.province) : onSelectBattle(view.battle)
        }
      >
        {view.whereText}
      </button>
      {view.atSea && <WikiLink article="landings" />}
      {view.siegeNotes.length > 0 && (
        <p className="muted" data-testid="army-siege-research">
          {view.siegeNotes.join(t(UI_TEXT.listSeparator))}
        </p>
      )}
      <p>
        {t(UI_TEXT.militarySoldiersLabel)} <span className="number">{view.soldiersText}</span>
      </p>
      <div className="army-morale">
        <span>
          {t(UI_TEXT.militaryMoraleLabel)} <span className="number">{view.morale.text}</span>
        </span>
        <div
          className="progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(view.morale.share * 100)}
        >
          <div className="progress-fill" style={{ width: `${view.morale.share * 100}%` }} />
        </div>
      </div>
      <section className="province-section">
        <h3>
          {t(UI_TEXT.militaryCommanderHeading)} <WikiLink article="commanders" />
        </h3>
        {view.leaders ? (
          <LeaderList
            prefix="army-leader"
            listId="army-leaders"
            line={view.commander?.text ?? t(UI_TEXT.militaryPanelNoCommander)}
            leaders={view.leaders}
            onCommand={onCommand}
          />
        ) : (
          <p className={view.commander ? undefined : 'muted'}>
            {view.commander?.text ?? t(UI_TEXT.militaryPanelNoCommander)}
          </p>
        )}
      </section>
      <StrengthSection
        attack={view.strength.attack}
        defense={view.strength.defense}
        article="battles"
        testId="army-strength"
      />
      <section className="province-section">
        <h3>
          {t(UI_TEXT.militaryRegimentsHeading)} <WikiLink article="units" />
        </h3>
        <ul className="army-regiments">
          {view.regiments.map((r) => (
            <li key={r.text}>
              <div className="army-regiment">
                <span>{r.text}</span>
                <span className="muted unit-stats">{r.statsText}</span>
              </div>
              <span className="number">{r.soldiersText}</span>
            </li>
          ))}
        </ul>
      </section>
      {view.upkeepText !== null && (
        <section className="province-section">
          <h3>
            {t(UI_TEXT.militaryCostsHeading)} <WikiLink article="supply-and-attrition" />
          </h3>
          <p>{view.upkeepText}</p>
          <p>{view.supplyText}</p>
          {view.supplyNotes.length > 0 && (
            <p className="muted" data-testid="army-supply-research">
              {view.supplyNotes.join(t(UI_TEXT.listSeparator))}
            </p>
          )}
        </section>
      )}
      {view.actions && (
        <div className="army-orders">
          {ORDERS.map((order) => {
            const refusal = view.actions![order.id]
            // Split opens the list of regiments to choose from.
            const split = order.id === 'split'
            return (
              <GameButton
                key={order.id}
                label={t(order.label)}
                tooltip={refusal ?? t(order.tip)}
                disabled={refusal !== null}
                pressed={split ? splitting : undefined}
                testId={`army-${order.id}`}
                onPress={() =>
                  split ? setSplitting(!splitting) : onCommand({ type: order.type, army: view.id })
                }
              />
            )
          })}
        </div>
      )}
      {view.actions && view.splitList && splitting && (
        <SplitList
          prefix="army-split"
          rows={view.splitList.map((r) => ({
            id: r.id,
            label: `${r.text} · ${r.soldiersText}`,
          }))}
          refusal={view.actions.split}
          noneText={t(UI_TEXT.militarySplitNone)}
          allText={t(UI_TEXT.militarySplitAll)}
          selectedLabel={t(UI_TEXT.militarySplitSelected)}
          halfLabel={t(UI_TEXT.militarySplitHalf)}
          halfTip={t(UI_TEXT.militarySplitTip)}
          onSplit={(regiments) =>
            onCommand(
              regiments === null
                ? { type: 'splitArmy', army: view.id }
                : { type: 'splitArmy', army: view.id, regiments },
            )
          }
        />
      )}
    </aside>
  )
}
