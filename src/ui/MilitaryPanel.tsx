import type { Command } from '../sim'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import type { MilitaryPanelView } from './military-view'
import { panelTitleKey, UI_TEXT } from './text-keys'
import { WikiLink } from './wiki-link'

interface MilitaryPanelProps {
  view: MilitaryPanelView
  /** Hires, assigns or dismisses a commander, hires or extends mercenaries, or cancels training. */
  onCommand: (command: Command) => void
  /** Shows an army in the left panel. */
  onSelectArmy: (army: string) => void
  /** Opens the peace dialog for the war with this id. */
  onMakePeace: (war: string) => void
  onClose: () => void
}

/**
 * The Military panel (M): the player's armies with what each is doing (clicking one selects it), regiments
 * in training, commanders and candidates, mercenaries for hire and on contract, and the costs; at war, the wars
 * on top, each with its sides, its war points and Make peace (a side's leader) or Separate peace
 * (anyone else); then the player's truces.
 */
export function MilitaryPanel({
  view,
  onCommand,
  onSelectArmy,
  onMakePeace,
  onClose,
}: MilitaryPanelProps) {
  const { t } = useText()
  return (
    <aside
      className="panel side-panel military-panel"
      data-testid="military-panel"
      data-map-cover="right"
    >
      <div className="panel-header">
        <h2>{t(panelTitleKey('military'))}</h2>
        <CloseButton onClose={onClose} />
      </div>

      {(view.war.wars.length > 0 || view.war.truces.length > 0) && (
        <section className="province-section" data-testid="military-war">
          <h3>
            {t(UI_TEXT.warHeading)} <WikiLink article="war" />
          </h3>
          {view.war.wars.map((war) => (
            <div className="military-war-row" key={war.war} data-testid={`military-war-${war.war}`}>
              <p>{war.sidesText}</p>
              <p
                className="number"
                title={war.pointsTooltip.join('\n')}
                data-testid="military-war-points"
              >
                {war.pointsText}
              </p>
              <p
                className="number"
                title={war.supportTooltip.join('\n')}
                data-testid="military-war-support"
              >
                {war.supportText}
              </p>
              {war.action === 'peace' ? (
                <GameButton
                  label={t(UI_TEXT.warMakePeace)}
                  tooltip={war.actionRefusal ?? ''}
                  disabled={war.actionRefusal !== null}
                  testId="military-make-peace"
                  onPress={() => onMakePeace(war.war)}
                />
              ) : (
                <GameButton
                  label={t(UI_TEXT.warSeparatePeace)}
                  tooltip={war.actionRefusal ?? ''}
                  disabled={war.actionRefusal !== null}
                  testId="military-separate-peace"
                  onPress={() => onCommand({ type: 'separatePeace', war: war.war })}
                />
              )}
            </div>
          ))}
          {view.war.truces.map((truce) => (
            <p className="muted" key={truce} data-testid="military-truce">
              {truce}
            </p>
          ))}
        </section>
      )}

      <section className="province-section">
        <h3>
          {t(UI_TEXT.militaryArmiesHeading)} <WikiLink article="armies" />
        </h3>
        {view.armies.length === 0 && <p className="muted">{t(UI_TEXT.militaryNoArmies)}</p>}
        <ul className="military-list">
          {view.armies.map((army) => (
            <li key={army.id}>
              <button
                type="button"
                className="military-army"
                data-testid={`military-army-${army.id}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onSelectArmy(army.id)}
              >
                <strong>{army.title}</strong>
                <span className="number">{army.strengthText}</span>
                <span>{army.whereText}</span>
                <span className="muted">{army.doingText}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="province-section">
        <h3>
          {t(UI_TEXT.militaryTrainingHeading)} <WikiLink article="recruiting" />
        </h3>
        {view.training.length === 0 && (
          <p className="muted">{t(UI_TEXT.militaryPanelNoTraining)}</p>
        )}
        <ul className="military-list">
          {view.training.map((row) => (
            <li key={row.id} className="military-row">
              <span>{row.text}</span>
              <GameButton
                label={t(UI_TEXT.militaryCancel)}
                tooltip={t(UI_TEXT.militaryCancelTip)}
                testId={`military-cancel-${row.id}`}
                onPress={() => onCommand({ type: 'cancelTraining', training: row.id })}
              />
            </li>
          ))}
        </ul>
      </section>

      <section className="province-section">
        <h3>
          {t(UI_TEXT.militaryCommandersHeading)} <WikiLink article="commanders" />
        </h3>
        {view.commanders.length === 0 && <p className="muted">{t(UI_TEXT.militaryNoCommanders)}</p>}
        <ul className="military-list">
          {view.commanders.map((c) => {
            const leads = c.army ?? ''
            return (
              <li key={c.id} className="military-commander">
                <span>{c.text}</span>
                <label className="military-assign">
                  <span>{t(UI_TEXT.militaryAssignLabel)}</span>
                  <select
                    data-testid={`military-assign-${c.id}`}
                    value={leads}
                    onChange={(e) => {
                      // Let go of the keyboard: a focused select would take the next letter typed
                      // (U for Unassigned) as a new choice.
                      e.currentTarget.blur()
                      onCommand(
                        e.target.value === ''
                          ? { type: 'unassignCommander', commander: c.id }
                          : { type: 'assignCommander', commander: c.id, army: e.target.value },
                      )
                    }}
                  >
                    <option value="">{t(UI_TEXT.militaryUnassigned)}</option>
                    {leads !== '' && <option value={leads}>{c.armyText}</option>}
                    {c.assignTo.map((a) => (
                      <option key={a.army} value={a.army}>
                        {a.title}
                      </option>
                    ))}
                  </select>
                </label>
                <GameButton
                  label={t(UI_TEXT.militaryDismiss)}
                  tooltip={t(UI_TEXT.militaryDismissTip)}
                  testId={`military-dismiss-${c.id}`}
                  onPress={() => onCommand({ type: 'dismissCommander', commander: c.id })}
                />
              </li>
            )
          })}
        </ul>
        {view.candidates.length > 0 && (
          <>
            <h4>{t(UI_TEXT.militaryCandidates)}</h4>
            <ul className="military-list">
              {view.candidates.map((c) => (
                <li key={c.id} className="military-row">
                  <span>
                    {c.text} <span className="muted">{c.salaryText}</span>
                  </span>
                  <GameButton
                    label={t(UI_TEXT.militaryHire)}
                    tooltip={t(UI_TEXT.militaryHireTip)}
                    testId={`military-hire-${c.id}`}
                    onPress={() => onCommand({ type: 'hireCommander', candidate: c.id })}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {(view.mercenaries !== null || view.contracts.length > 0) && (
        <section className="province-section">
          <h3>
            {t(UI_TEXT.militaryMercenariesHeading)} <WikiLink article="mercenaries" />
          </h3>
          <ul className="military-list">
            {(view.mercenaries ?? []).map((m) => (
              <li key={m.unit} className="military-row">
                <span>
                  {m.name} <span className="muted">{m.costText}</span>
                </span>
                <GameButton
                  label={t(UI_TEXT.militaryHire)}
                  tooltip={m.refusal ?? t(UI_TEXT.militaryMercenaryTip)}
                  disabled={m.refusal !== null}
                  testId={`military-mercenary-${m.unit}`}
                  onPress={() => onCommand({ type: 'hireMercenary', unit: m.unit })}
                />
              </li>
            ))}
            {view.contracts.map((c) => (
              <li key={c.regiment} className="military-row">
                <span>{c.text}</span>
                <GameButton
                  label={t(UI_TEXT.militaryExtend)}
                  tooltip={c.extendRefusal ?? t(UI_TEXT.militaryExtendTip)}
                  disabled={c.extendRefusal !== null}
                  testId={`military-extend-${c.regiment}`}
                  onPress={() => onCommand({ type: 'extendContract', regiment: c.regiment })}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="province-section" data-testid="military-costs">
        <h3>
          {t(UI_TEXT.militaryCostsHeading)} <WikiLink article="supply-and-attrition" />
        </h3>
        <p>{view.costs.upkeepText}</p>
        <p>{view.costs.equipmentText}</p>
        <p>{view.costs.foodText}</p>
        <p>{view.costs.manpowerText}</p>
      </section>
    </aside>
  )
}
