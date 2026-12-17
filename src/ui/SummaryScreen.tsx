import type { GameState } from '../sim'
import { useContent, useText } from './content-context'
import { GameButton } from './GameButton'
import { summaryView, type SummaryRow } from './summary-view'
import { UI_TEXT } from './text-keys'

interface SummaryScreenProps {
  /** The game as it ended; its player's country is the one summed up. */
  game: GameState
  onBack: () => void
}

function Rows({ rows }: { rows: readonly SummaryRow[] }) {
  return (
    <dl className="summary-rows">
      {rows.map((r) => (
        <div key={r.label}>
          <dt>{r.label}</dt>
          <dd>{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The end of a campaign, by year 500 or a fallen realm: the player's country and its whole record. */
export function SummaryScreen({ game, onBack }: SummaryScreenProps) {
  const content = useContent()
  const text = useText()
  const { t } = text
  const view = summaryView(game, content.rules, text, game.player ?? content.defaultCountry)
  return (
    <div className="summary-screen" data-testid="summary-screen">
      <div className="panel summary-panel">
        <h1>{view.title}</h1>
        <p className="summary-header">
          <strong>{view.header.country}</strong>
          {view.header.ruler !== null && <span>{view.header.ruler}</span>}
          <span>{view.header.date}</span>
          <span>{view.header.difficulty}</span>
        </p>
        {view.goal !== null && (
          <p className={view.goal.achieved ? 'summary-goal achieved' : 'summary-goal'}>
            {t(UI_TEXT.summaryGoal, {
              goal: view.goal.line,
              result: t(view.goal.achieved ? UI_TEXT.summaryAchieved : UI_TEXT.summaryNotAchieved),
            })}
          </p>
        )}
        <div className="summary-groups">
          <section>
            <h2>{t(UI_TEXT.summaryThenAndNow)}</h2>
            <Rows rows={view.thenAndNow} />
          </section>
          {view.groups.map((g) => (
            <section key={g.title}>
              <h2>{g.title}</h2>
              <Rows rows={g.rows} />
            </section>
          ))}
        </div>
        <GameButton
          label={t(UI_TEXT.summaryBack)}
          tooltip={t(UI_TEXT.summaryBack)}
          onPress={onBack}
        />
      </div>
    </div>
  )
}
