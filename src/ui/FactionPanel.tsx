import type { Command } from '../sim'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import type { FactionView } from './faction-view'
import { GameButton } from './GameButton'
import { HeritageSection } from './HeritageSection'
import { panelTitleKey, UI_TEXT } from './text-keys'

interface FactionPanelProps {
  /** Null: the player's faction has no meter yet. */
  view: FactionView | null
  /** Takes a decision. */
  onCommand: (command: Command) => void
  onClose: () => void
}

/**
 * The Faction panel (B): each meter as a scale of its bands with the value marked, the band it is in and
 * what that gives, what moves it each month; then the player's open tasks and the faction's own decisions.
 */
export function FactionPanel({ view, onCommand, onClose }: FactionPanelProps) {
  const { t } = useText()
  return (
    <aside
      className="panel side-panel faction-panel"
      data-testid="faction-panel"
      data-map-cover="right"
    >
      <div className="panel-header">
        <h2>{t(panelTitleKey('faction'))}</h2>
        <CloseButton onClose={onClose} />
      </div>
      {view === null ? (
        <p className="muted">{t(UI_TEXT.factionNone)}</p>
      ) : (
        <>
          {view.heritage !== null && (
            <section className="province-section">
              <HeritageSection view={view.heritage} testId="faction-heritage" />
            </section>
          )}
          {view.meters.map((m) => {
            return (
              <section key={m.id} className="province-section meter" data-testid={`meter-${m.id}`}>
                <h3>
                  {m.change === null
                    ? t(UI_TEXT.factionTopBarStill, { name: m.name, value: m.value })
                    : t(UI_TEXT.factionTopBar, { name: m.name, value: m.value, change: m.change })}
                </h3>
                <div className="meter-scale">
                  {m.scale.map((b) => (
                    <span
                      key={b.from}
                      data-testid="meter-band"
                      className={`meter-band${b.current ? ' current' : ''}`}
                      style={{ flexBasis: `${Math.round(b.share * 10000) / 100}%` }}
                    >
                      {b.name}
                    </span>
                  ))}
                  <span
                    className="meter-mark"
                    data-testid={`meter-mark-${m.id}`}
                    style={{ left: `${Math.round(m.position * 1000) / 10}%` }}
                  />
                </div>
                <p>{t(UI_TEXT.factionBand, { band: m.band })}</p>
                <ul className="meter-effects">
                  {m.effects.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <p className="muted">
                  {m.causes.length === 0 ? t(UI_TEXT.factionStill) : t(UI_TEXT.factionMoves)}
                </p>
                <ul className="meter-causes">
                  {m.causes.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                {m.regions !== null && (
                  <ul className="meter-regions">
                    {m.regions.map((r) => (
                      <li key={r.region} data-testid={`meter-region-${r.region}`}>
                        <strong>
                          {r.change === null
                            ? t(UI_TEXT.factionRegionStill, { region: r.name, value: r.value })
                            : t(UI_TEXT.factionRegion, {
                                region: r.name,
                                value: r.value,
                                change: r.change,
                              })}
                        </strong>{' '}
                        <span className="muted">{r.band}</span>
                        <ul className="meter-causes">
                          {r.causes.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                        {r.note && (
                          <p className="muted" data-testid={`meter-region-note-${r.region}`}>
                            {r.note}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
          {view.tasks.length > 0 && (
            <section className="province-section" data-testid="faction-tasks">
              <h3>{t(UI_TEXT.factionTasks)}</h3>
              <ul>
                {view.tasks.map((task, i) => (
                  <li key={i}>{task}</li>
                ))}
              </ul>
            </section>
          )}
          {view.decisions.length > 0 && <h3>{t(UI_TEXT.factionDecisions)}</h3>}
          {view.decisions.map((row) => (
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
        </>
      )}
    </aside>
  )
}
