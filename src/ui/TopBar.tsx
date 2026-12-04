import type { ActionId } from '../data/key-bindings'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import { buttonTooltip } from './hotkey-label'
import type { StatView } from './economy-view'
import { UI_TEXT } from './text-keys'
import { Tooltip } from './Tooltip'
import type { UiState } from './ui-state'
import { WikiLink } from './wiki-link'

interface TopBarProps {
  state: UiState
  /** Today's date, from the game clock. */
  date: string
  /** The player's resources, from `topBarView`. */
  stats: readonly StatView[]
  onAction: (action: ActionId) => void
}

/** Resources, stability and the faction meter on the left; the date and speed controls on the right. */
export function TopBar({ state, date, stats, onAction }: TopBarProps) {
  const text = useText()
  const { t } = text
  return (
    <header className="top-bar">
      <div className="top-bar-stats">
        {stats.map((stat) =>
          stat.breakdown ? (
            <Tooltip key={stat.id} content={<StatBreakdown stat={stat} />}>
              <Stat stat={stat} />
            </Tooltip>
          ) : (
            <Stat key={stat.id} stat={stat} />
          ),
        )}
        {/* Placeholders until Phase 6. */}
        <span className="stat greyed">{t(UI_TEXT.stability, { value: 50 })}</span>
        <span className="stat greyed">{t(UI_TEXT.factionMeter, { value: 50 })}</span>
      </div>
      <div className="top-bar-time">
        <span data-testid="date">{date}</span>
        <GameButton
          label={t(state.paused ? UI_TEXT.play : UI_TEXT.pause)}
          tooltip={buttonTooltip(text, t(UI_TEXT.pause), 'speed.pause')}
          onPress={() => onAction('speed.pause')}
        />
        <span className="speed-display" data-testid="speed-display">
          {t(state.paused ? UI_TEXT.pausedSpeed : UI_TEXT.speed, { speed: state.speed })}
        </span>
        <GameButton
          label="<"
          tooltip={buttonTooltip(text, t(UI_TEXT.slowDown), 'speed.down')}
          onPress={() => onAction('speed.down')}
        />
        <GameButton
          label=">"
          tooltip={buttonTooltip(text, t(UI_TEXT.speedUp), 'speed.up')}
          onPress={() => onAction('speed.up')}
        />
      </div>
    </header>
  )
}

/** One resource: its text, with the change colored up or down. */
function Stat({ stat }: { stat: StatView }) {
  const classes = [
    'stat',
    stat.direction === 'none' ? '' : stat.direction,
    stat.greyed ? 'greyed' : '',
  ]
  const at = stat.change === null ? -1 : stat.text.lastIndexOf(stat.change)
  return (
    <span className={classes.filter(Boolean).join(' ')} data-testid={`stat-${stat.id}`}>
      {at < 0 ? (
        stat.text
      ) : (
        <>
          {stat.text.slice(0, at)}
          <span className="stat-change">{stat.change}</span>
          {stat.text.slice(at + stat.change!.length)}
        </>
      )}
    </span>
  )
}

/** A resource's tooltip: how last month added up, notes, and a link to its wiki article. */
function StatBreakdown({ stat }: { stat: StatView }) {
  const breakdown = stat.breakdown!
  return (
    <div className="breakdown">
      <div className="breakdown-title">{breakdown.title}</div>
      {breakdown.rows.length > 0 && (
        <table>
          <tbody>
            {breakdown.rows.map((row) => (
              <tr key={row.label}>
                <td>{row.label}</td>
                <td className="breakdown-value">{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {breakdown.notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
      {breakdown.article && (
        <p>
          <WikiLink article={breakdown.article} />
        </p>
      )}
    </div>
  )
}
