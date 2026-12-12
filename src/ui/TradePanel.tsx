import type { Command, TradeGood } from '../sim'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import { panelTitleKey, UI_TEXT } from './text-keys'
import type { TradeView } from './trade-view'
import type { TradeDraft } from './ui-state'
import { WikiLink } from './wiki-link'

interface TradePanelProps {
  view: TradeView
  /** The new route as chosen so far. */
  onDraft: (draft: TradeDraft) => void
  /** Opens a route, or stops, resumes, closes or staffs one. */
  onCommand: (command: Command) => void
  onClose: () => void
}

const DOMESTIC = 'province:'

/** The draft after choosing `value` in the partner list: a country, or one of our provinces. */
function withPartner(draft: TradeDraft, value: string): TradeDraft {
  if (value.startsWith(DOMESTIC))
    return { kind: 'domestic', province: value.slice(DOMESTIC.length) }
  return draft.kind === 'international'
    ? { ...draft, partner: value }
    : { kind: 'international', partner: value, good: 'food', direction: 'buy' }
}

/**
 * The Trade panel (T): merchants at work, each route with what it moved last month and why it moved less,
 * and a new route to open, each button greyed with why when it can't be used.
 */
export function TradePanel({ view, onDraft, onCommand, onClose }: TradePanelProps) {
  const { t } = useText()
  const { draft, open } = view.newRoute
  const partner = draft.kind === 'domestic' ? `${DOMESTIC}${draft.province}` : (draft.partner ?? '')
  return (
    <aside
      className="panel side-panel trade-panel"
      data-testid="trade-panel"
      data-map-cover="right"
    >
      <div className="panel-header">
        <h2>{t(panelTitleKey('trade'))}</h2>
        <CloseButton onClose={onClose} />
      </div>
      <p className="trade-merchants">
        <span data-testid="trade-merchants">{view.merchants}</span> <WikiLink article="merchants" />
      </p>
      {view.research.length > 0 && (
        <p className="muted" data-testid="trade-research">
          {view.research.join(t(UI_TEXT.listSeparator))}
        </p>
      )}
      {view.faction.length > 0 && (
        <p className="muted" data-testid="trade-faction">
          {view.faction.join(t(UI_TEXT.listSeparator))}
        </p>
      )}
      {view.cargo !== null && (
        <p className="trade-merchants">
          <span data-testid="trade-cargo">{view.cargo}</span> <WikiLink article="merchant-fleet" />
        </p>
      )}
      {view.routes.length === 0 ? (
        <p className="muted">{t(UI_TEXT.tradeNoRoutes)}</p>
      ) : (
        <ul className="trade-routes">
          {view.routes.map((route) => (
            <li key={route.id} className="trade-route" data-testid={`trade-route-${route.id}`}>
              <div className="trade-route-head">
                <strong>{route.name}</strong>
                <span>{route.what}</span>
                <span className="muted">{route.merchants}</span>
              </div>
              <div className="trade-route-line">{route.relationship}</div>
              {route.lastMonth !== '' && <div className="trade-route-line">{route.lastMonth}</div>}
              {route.cargo !== null && <div className="trade-route-line">{route.cargo}</div>}
              {route.note !== null && <div className="trade-route-note">{route.note}</div>}
              <div className="trade-route-actions">
                {route.actions.map((action) => (
                  <GameButton
                    key={action.testId}
                    label={action.label}
                    tooltip={action.tooltip}
                    disabled={action.disabled !== null}
                    testId={action.testId}
                    onPress={() => onCommand(action.command)}
                  />
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      <section className="province-section trade-new" data-testid="trade-new">
        <h3>
          {t(UI_TEXT.tradeNewRoute)} <WikiLink article="trade-routes" />
        </h3>
        <label className="trade-field">
          <span>{t(UI_TEXT.tradePartner)}</span>
          <select
            data-testid="trade-partner"
            value={partner}
            onChange={(e) => {
              // Let go of the keyboard, so the next letter typed isn't taken as a new choice.
              e.currentTarget.blur()
              onDraft(withPartner(draft, e.target.value))
            }}
          >
            {view.newRoute.partners.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        {draft.kind === 'international' && (
          <>
            <label className="trade-field">
              <span>{t(UI_TEXT.tradeGood)}</span>
              <select
                data-testid="trade-good"
                value={draft.good}
                onChange={(e) => {
                  e.currentTarget.blur()
                  onDraft({ ...draft, good: e.target.value as TradeGood })
                }}
              >
                {view.newRoute.goods.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="trade-direction">
              {(['buy', 'sell'] as const).map((direction) => (
                <GameButton
                  key={direction}
                  label={t(direction === 'buy' ? UI_TEXT.tradeBuy : UI_TEXT.tradeSell)}
                  tooltip={t(direction === 'buy' ? UI_TEXT.tradeBuy : UI_TEXT.tradeSell)}
                  pressed={draft.direction === direction}
                  testId={`trade-direction-${direction}`}
                  onPress={() => onDraft({ ...draft, direction })}
                />
              ))}
            </div>
          </>
        )}
        <div className={open.disabled === null ? 'trade-open' : 'trade-open greyed'}>
          <GameButton
            label={open.label}
            tooltip={open.tooltip}
            disabled={open.disabled !== null}
            testId={open.testId}
            onPress={() => onCommand(open.command)}
          />
          {open.disabled !== null && <span className="trade-route-note">{open.disabled}</span>}
        </div>
      </section>
    </aside>
  )
}
