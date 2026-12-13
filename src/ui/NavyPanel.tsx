import type { Command } from '../sim'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import type { NavyPanelView } from './navy-view'
import { panelTitleKey, UI_TEXT } from './text-keys'
import { WikiLink } from './wiki-link'

interface NavyPanelProps {
  view: NavyPanelView
  /** Hires, assigns or dismisses an admiral. */
  onCommand: (command: Command) => void
  /** Shows a fleet in the left panel. */
  onSelectFleet: (fleet: string) => void
  onClose: () => void
}

/**
 * The Navy panel (N): the merchant fleet's cargo against what the sea routes need, the player's fleets with
 * what each is doing (clicking one selects it), the ships building and refitting, admirals and candidates,
 * and the costs.
 */
export function NavyPanel({ view, onCommand, onSelectFleet, onClose }: NavyPanelProps) {
  const { t } = useText()
  return (
    <aside
      className="panel side-panel military-panel"
      data-testid="navy-panel"
      data-map-cover="right"
    >
      <div className="panel-header">
        <h2>{t(panelTitleKey('navy'))}</h2>
        <CloseButton onClose={onClose} />
      </div>
      <section className="province-section" data-testid="navy-merchant">
        <h3>
          {t(UI_TEXT.navyMerchantHeading)} <WikiLink article="merchant-fleet" />
        </h3>
        <p>{view.merchant.cargo}</p>
        <p>{view.merchant.ships}</p>
        {view.merchant.transports && <p>{view.merchant.transports}</p>}
      </section>
      <section className="province-section">
        <h3>
          {t(UI_TEXT.navyFleetsHeading)} <WikiLink article="fleets" />
        </h3>
        {view.fleets.length === 0 && <p className="muted">{t(UI_TEXT.navyNoFleets)}</p>}
        <ul className="military-list">
          {view.fleets.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                className="link-button military-army"
                data-testid={`navy-fleet-${f.id}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onSelectFleet(f.id)}
              >
                <span>{f.name}</span> <span className="number">{f.summary}</span>{' '}
                <span className="muted">{f.doing}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="province-section" data-testid="navy-operations">
        <h3>
          {t(UI_TEXT.navyOperationsHeading)} <WikiLink article="operations" />
        </h3>
        {view.operations.length === 0 && <p className="muted">{t(UI_TEXT.navyOperationsNone)}</p>}
        <ul className="military-list">
          {view.operations.map((op) => (
            <li key={op.id} data-testid={`navy-operation-${op.id}`}>
              <span>{op.label}</span> <span className="muted">{op.fleets}</span>{' '}
              <GameButton
                label={t(UI_TEXT.navyOperationEnd)}
                tooltip={t(UI_TEXT.navyOperationEndTip)}
                testId={`navy-operation-end-${op.id}`}
                onPress={() => onCommand({ type: 'endOperation', operation: op.id })}
              />
              {op.note !== null && (
                <p className="muted" data-testid={`navy-operation-note-${op.id}`}>
                  {op.note}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section className="province-section">
        <h3>
          {t(UI_TEXT.navyBuildingHeading)} <WikiLink article="ships" />
        </h3>
        {view.building.length === 0 && <p className="muted">{t(UI_TEXT.navyNothingBuilding)}</p>}
        <ul className="military-list">
          {view.building.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      </section>
      <section className="province-section">
        <h3>
          {t(UI_TEXT.navyAdmiralsHeading)} <WikiLink article="admirals" />
        </h3>
        {view.admirals.hired.length === 0 && <p className="muted">{t(UI_TEXT.navyNoAdmirals)}</p>}
        <ul className="military-list">
          {view.admirals.hired.map((a) => (
            <li key={a.id} className="military-commander">
              <span>{a.text}</span>
              <select
                data-testid={`navy-assign-${a.id}`}
                value={a.fleet ?? ''}
                onChange={(e) => {
                  e.currentTarget.blur()
                  onCommand(
                    e.target.value === ''
                      ? { type: 'unassignAdmiral', admiral: a.id }
                      : { type: 'assignAdmiral', admiral: a.id, fleet: e.target.value },
                  )
                }}
              >
                <option value="">{t(UI_TEXT.navyNoFleet)}</option>
                {view.fleets.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <GameButton
                label={t(UI_TEXT.navyDismiss)}
                tooltip={t(UI_TEXT.navyDismiss)}
                testId={`navy-dismiss-${a.id}`}
                onPress={() => onCommand({ type: 'dismissAdmiral', admiral: a.id })}
              />
            </li>
          ))}
        </ul>
        {view.admirals.candidates.length > 0 && (
          <>
            <h4>{t(UI_TEXT.navyCandidatesHeading)}</h4>
            <ul className="military-list">
              {view.admirals.candidates.map((c) => (
                <li key={c.id} className="military-row">
                  <span>{c.text}</span>
                  <GameButton
                    label={t(UI_TEXT.navyHire)}
                    tooltip={c.refusal ?? t(UI_TEXT.navyHire)}
                    disabled={c.refusal !== null}
                    testId={`navy-hire-${c.id}`}
                    onPress={() => onCommand({ type: 'hireAdmiral', candidate: c.id })}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <section className="province-section" data-testid="navy-costs">
        <h3>
          {t(UI_TEXT.navyCostsHeading)} <WikiLink article="navy" />
        </h3>
        <p>{view.costs}</p>
        {view.research.length > 0 && (
          <p className="muted" data-testid="navy-costs-research">
            {view.research.join(t(UI_TEXT.listSeparator))}
          </p>
        )}
      </section>
    </aside>
  )
}
