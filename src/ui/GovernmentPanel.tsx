import type { ReactNode } from 'react'
import type { Command } from '../sim'
import type { AdvisorPostView, AdvisorRowView } from './advisors-view'
import { BreakdownView } from './Breakdown'
import { CloseButton } from './CloseButton'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import type { GovernmentView } from './stability-view'
import { panelTitleKey, UI_TEXT } from './text-keys'
import { Tooltip } from './Tooltip'

interface GovernmentPanelProps {
  view: GovernmentView
  /** The advisor posts, from `advisorsView`. */
  advisors: readonly AdvisorPostView[]
  /** Gives the player's command: set the tax level. */
  onCommand: (command: Command) => void
  /** Selects a province in revolt by its key. */
  onSelectProvince: (key: string) => void
  onClose: () => void
}

/** The Government panel (G): stability, the tax level, the advisors, and the provinces in revolt. */
export function GovernmentPanel({
  view,
  advisors,
  onCommand,
  onSelectProvince,
  onClose,
}: GovernmentPanelProps) {
  const { t } = useText()
  return (
    <aside
      className="panel side-panel government-panel"
      data-testid="government-panel"
      data-map-cover="right"
    >
      <div className="panel-header">
        <h2>{t(panelTitleKey('government'))}</h2>
        <CloseButton onClose={onClose} />
      </div>
      <section className="province-section">
        <p data-testid="government-stability">
          <Tooltip content={<BreakdownView breakdown={view.stability.breakdown} />}>
            <span className="number">{view.stability.text}</span>
          </Tooltip>
        </p>
      </section>
      <section className="province-section">
        <h3>{t(UI_TEXT.governmentTaxLevel)}</h3>
        <div className="tax-levels" role="group" aria-label={t(UI_TEXT.governmentTaxLevel)}>
          {view.taxLevels.map((level) => (
            <GameButton
              key={level.id}
              label={level.name}
              tooltip={level.tooltip}
              pressed={level.pressed}
              testId={`tax-${level.id}`}
              onPress={() => onCommand({ type: 'setTaxLevel', level: level.id })}
            />
          ))}
        </div>
        <p data-testid="tax-note">{view.taxNote}</p>
      </section>
      <section className="province-section">
        <h3>{t(UI_TEXT.governmentAdvisors)}</h3>
        {advisors.map((post) => (
          <div key={post.type} className="advisor-post" data-testid={`advisor-post-${post.type}`}>
            <h4>{post.title}</h4>
            {post.hired ? (
              <AdvisorRow
                row={post.hired}
                action={
                  <GameButton
                    label={t(UI_TEXT.advisorFire)}
                    tooltip={t(UI_TEXT.tooltipNote, {
                      text: t(UI_TEXT.advisorFire),
                      note: post.hired.name,
                    })}
                    testId={`fire-${post.type}`}
                    onPress={() => onCommand({ type: 'fireAdvisor', advisorType: post.type })}
                  />
                }
              />
            ) : (
              <>
                <p className="advisor-empty">{t(UI_TEXT.advisorEmpty)}</p>
                {post.candidates.map((row) => (
                  <AdvisorRow
                    key={row.id}
                    row={row}
                    action={
                      <GameButton
                        label={t(UI_TEXT.advisorHire)}
                        tooltip={t(UI_TEXT.tooltipNote, {
                          text: t(UI_TEXT.advisorHire),
                          note: row.name,
                        })}
                        testId={`hire-${row.id}`}
                        onPress={() => onCommand({ type: 'hireAdvisor', advisor: row.id })}
                      />
                    }
                  />
                ))}
              </>
            )}
          </div>
        ))}
      </section>
      <section className="province-section">
        <h3>{t(UI_TEXT.governmentInRevolt, { count: view.revolts.length })}</h3>
        <ul className="revolt-list">
          {view.revolts.map((r) => (
            <li key={r.key}>
              <GameButton
                label={r.name}
                tooltip={t(UI_TEXT.governmentSelectProvince, { name: r.name })}
                testId={`revolt-${r.key}`}
                onPress={() => onSelectProvince(r.key)}
              />
            </li>
          ))}
        </ul>
      </section>
    </aside>
  )
}

/** One advisor or candidate: name, stars, bonus and salary, then its button. */
function AdvisorRow({ row, action }: { row: AdvisorRowView; action: ReactNode }) {
  return (
    <div className="advisor-row">
      <span className="advisor-name">{row.name}</span>
      <span className="advisor-stars" role="img" aria-label={row.starsLabel}>
        {row.stars}
      </span>
      <span>{row.bonus}</span>
      <span>{row.salary}</span>
      {action}
    </div>
  )
}
