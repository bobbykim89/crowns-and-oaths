import type { Command, TradeGood } from '../sim'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import { panelTitleKey, UI_TEXT } from './text-keys'
import type { TradeView } from './trade-view'
import type { DealFilter, RouteEdit, TradeDraft } from './ui-state'
import { WikiLink } from './wiki-link'

interface TradePanelProps {
  view: TradeView
  /** The new route as chosen so far. */
  onDraft: (draft: TradeDraft) => void
  /** Opens a route's editor, changes its choice, or (null) closes it. */
  onEdit: (edit: RouteEdit | null) => void
  /** Narrows the best deals. */
  onFilter: (filter: DealFilter) => void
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

/** What a route does: buy from a partner, sell to it, or carry from one to another. */
const DIRECTIONS = ['buy', 'sell', 'middleman'] as const
type Direction = (typeof DIRECTIONS)[number]
const DIRECTION_TEXT: Readonly<Record<Direction, { label: string; tooltip: string }>> = {
  buy: { label: UI_TEXT.tradeBuy, tooltip: UI_TEXT.tradeBuy },
  sell: { label: UI_TEXT.tradeSell, tooltip: UI_TEXT.tradeSell },
  middleman: { label: UI_TEXT.tradeMiddleman, tooltip: UI_TEXT.tradeMiddlemanTooltip },
}

/** The draft turned to `direction`, its good kept: a country bought from is the seller, one sold to the buyer. */
function withDirection(
  draft: Exclude<TradeDraft, { kind: 'domestic' }>,
  direction: Direction,
): TradeDraft {
  const { good } = draft
  if (direction === 'middleman') {
    if (draft.kind === 'middleman') return draft
    const buys = draft.direction === 'buy'
    return {
      kind: 'middleman',
      seller: buys ? draft.partner : null,
      buyer: buys ? null : draft.partner,
      good,
    }
  }
  if (draft.kind === 'international') return { ...draft, direction }
  const partner = direction === 'buy' ? draft.seller : draft.buyer
  return { kind: 'international', partner, good, direction }
}

/** A labelled list to choose from, which lets go of the keyboard, so the next letter typed isn't a new choice. */
function Choice({
  label,
  testId,
  value,
  options,
  onChoose,
}: {
  label: string
  testId: string
  value: string
  options: readonly { value: string; label: string }[]
  onChoose: (value: string) => void
}) {
  return (
    <label className="trade-field">
      <span>{label}</span>
      <select
        data-testid={testId}
        value={value}
        onChange={(e) => {
          e.currentTarget.blur()
          onChoose(e.target.value)
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

/** A route's editor: the good, buy or sell, and Change with its cost, greyed with why. */
function RouteEditorView({
  id,
  editor,
  onEdit,
  onCommand,
}: {
  id: string
  editor: NonNullable<TradeView['routes'][number]['editor']>
  onEdit: (edit: RouteEdit) => void
  onCommand: (command: Command) => void
}) {
  const { t } = useText()
  const { good, direction, apply } = editor
  return (
    <div className="trade-edit" data-testid={`trade-editor-${id}`}>
      <label className="trade-field">
        <span>{t(UI_TEXT.tradeGood)}</span>
        <select
          data-testid={`trade-edit-good-${id}`}
          value={good}
          onChange={(e) => {
            e.currentTarget.blur()
            onEdit({ route: id, good: e.target.value as TradeGood, direction })
          }}
        >
          {editor.goods.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </label>
      <div className="trade-direction">
        {(['buy', 'sell'] as const).map((d) => (
          <GameButton
            key={d}
            label={t(d === 'buy' ? UI_TEXT.tradeBuy : UI_TEXT.tradeSell)}
            tooltip={t(d === 'buy' ? UI_TEXT.tradeBuy : UI_TEXT.tradeSell)}
            pressed={direction === d}
            testId={`trade-edit-${d}-${id}`}
            onPress={() => onEdit({ route: id, good, direction: d })}
          />
        ))}
      </div>
      <GameButton
        label={apply.label}
        tooltip={apply.tooltip}
        disabled={apply.disabled !== null}
        testId={apply.testId}
        onPress={() => onCommand(apply.command)}
      />
    </div>
  )
}

/** The best deals, narrowed by good and direction; choosing one fills in the new route. */
function BestDeals({
  view,
  onDraft,
  onFilter,
}: {
  view: TradeView
  onDraft: (draft: TradeDraft) => void
  onFilter: (filter: DealFilter) => void
}) {
  const { t } = useText()
  const { deals, dealFilter: filter } = view
  return (
    <section className="province-section" data-testid="trade-deals">
      <h3>
        {t(UI_TEXT.tradeDeals)} <WikiLink article="prices" />
      </h3>
      <div className="trade-direction">
        <select
          data-testid="trade-deals-good"
          aria-label={t(UI_TEXT.tradeGood)}
          value={filter.good ?? ''}
          onChange={(e) => {
            e.currentTarget.blur()
            const good = e.target.value === '' ? null : (e.target.value as TradeGood)
            onFilter({ ...filter, good })
          }}
        >
          <option value="">{t(UI_TEXT.tradeAllGoods)}</option>
          {view.newRoute.goods.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </select>
        {DIRECTIONS.map((d) => (
          <GameButton
            key={d}
            label={t(DIRECTION_TEXT[d].label)}
            tooltip={t(DIRECTION_TEXT[d].tooltip)}
            pressed={filter.direction === d}
            testId={`trade-deals-${d}`}
            onPress={() => onFilter({ ...filter, direction: filter.direction === d ? null : d })}
          />
        ))}
      </div>
      {deals.length === 0 ? (
        <p className="muted">{t(UI_TEXT.tradeDealsNone)}</p>
      ) : (
        <>
          <p className="trade-route-note">{t(UI_TEXT.tradeDealsNote)}</p>
          <table className="trade-deals">
            <thead>
              <tr>
                <th>{t(UI_TEXT.tradePartner)}</th>
                <th>{t(UI_TEXT.tradeDealColumn)}</th>
                <th>{t(UI_TEXT.tradePriceColumn)}</th>
                <th>{t(UI_TEXT.tradeFirstMonthColumn)}</th>
                <th>{t(UI_TEXT.tradeOnceGrownColumn)}</th>
              </tr>
            </thead>
            <tbody>
              {deals.map((d) => (
                <tr
                  key={d.testId}
                  data-testid={d.testId}
                  onClick={() =>
                    onDraft(
                      'seller' in d.offer
                        ? { kind: 'middleman', ...d.offer }
                        : { kind: 'international', ...d.offer },
                    )
                  }
                >
                  <td>
                    <button
                      type="button"
                      className="link-button"
                      onMouseDown={(e) => e.preventDefault()}
                    >
                      {d.partner}
                    </button>
                  </td>
                  <td>{d.deal}</td>
                  <td>{d.price}</td>
                  <td>{d.first}</td>
                  <td>{d.grown}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  )
}

/**
 * The Trade panel (T): merchants at work, each route with what it moved last month and why it moved less,
 * the best deals, a new route to open with what it would bring, and the goods others may sell us, each
 * button greyed with why when it can't be used.
 */
export function TradePanel({
  view,
  onDraft,
  onEdit,
  onFilter,
  onCommand,
  onClose,
}: TradePanelProps) {
  const { t } = useText()
  const { draft, open } = view.newRoute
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
              {route.price !== null && <div className="trade-route-line">{route.price}</div>}
              {route.lastMonth !== '' && <div className="trade-route-line">{route.lastMonth}</div>}
              {route.cargo !== null && <div className="trade-route-line">{route.cargo}</div>}
              {route.landing.map((line) => (
                <div key={line} className="trade-route-line">
                  {line}
                </div>
              ))}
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
                {route.edit !== null && (
                  <GameButton
                    label={t(UI_TEXT.tradeEdit)}
                    tooltip={t(UI_TEXT.tradeEditTooltip)}
                    pressed={route.editor !== null}
                    testId={`trade-edit-${route.id}`}
                    onPress={() =>
                      onEdit(route.editor !== null ? null : { route: route.id, ...route.edit! })
                    }
                  />
                )}
              </div>
              {route.editor !== null && (
                <RouteEditorView
                  id={route.id}
                  editor={route.editor}
                  onEdit={onEdit}
                  onCommand={onCommand}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <BestDeals view={view} onDraft={onDraft} onFilter={onFilter} />
      <section className="province-section trade-new" data-testid="trade-new">
        <h3>
          {t(UI_TEXT.tradeNewRoute)} <WikiLink article="trade-routes" />
        </h3>
        {draft.kind === 'middleman' ? (
          <>
            <Choice
              label={t(UI_TEXT.tradeSeller)}
              testId="trade-seller"
              value={draft.seller ?? ''}
              options={view.newRoute.countries}
              onChoose={(seller) => onDraft({ ...draft, seller })}
            />
            <Choice
              label={t(UI_TEXT.tradeBuyer)}
              testId="trade-buyer"
              value={draft.buyer ?? ''}
              options={view.newRoute.countries}
              onChoose={(buyer) => onDraft({ ...draft, buyer })}
            />
          </>
        ) : (
          <Choice
            label={t(UI_TEXT.tradePartner)}
            testId="trade-partner"
            value={
              draft.kind === 'domestic' ? `${DOMESTIC}${draft.province}` : (draft.partner ?? '')
            }
            options={view.newRoute.partners}
            onChoose={(value) => onDraft(withPartner(draft, value))}
          />
        )}
        {draft.kind !== 'domestic' && (
          <>
            <Choice
              label={t(UI_TEXT.tradeGood)}
              testId="trade-good"
              value={draft.good}
              options={view.newRoute.goods}
              onChoose={(good) => onDraft({ ...draft, good: good as TradeGood })}
            />
            <div className="trade-direction">
              {DIRECTIONS.map((d) => (
                <GameButton
                  key={d}
                  label={t(DIRECTION_TEXT[d].label)}
                  tooltip={t(DIRECTION_TEXT[d].tooltip)}
                  pressed={(draft.kind === 'middleman' ? 'middleman' : draft.direction) === d}
                  testId={`trade-direction-${d}`}
                  onPress={() => onDraft(withDirection(draft, d))}
                />
              ))}
            </div>
          </>
        )}
        {view.newRoute.forecast.length > 0 && (
          <div className="trade-forecast" data-testid="trade-forecast">
            {view.newRoute.forecast.map((line) => (
              <div key={line} className="trade-route-line">
                {line}
              </div>
            ))}
          </div>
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
      <section className="province-section" data-testid="trade-imports">
        <h3>{t(UI_TEXT.tradeImports)}</h3>
        <div className="trade-direction">
          {view.imports.map(({ good, accepted, action }) => (
            <GameButton
              key={good}
              label={action.label}
              tooltip={action.tooltip}
              pressed={accepted}
              disabled={action.disabled !== null}
              testId={action.testId}
              onPress={() => onCommand(action.command)}
            />
          ))}
        </div>
      </section>
    </aside>
  )
}
