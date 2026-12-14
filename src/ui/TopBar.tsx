import type { ActionId } from '../data/key-bindings'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import { buttonTooltip } from './hotkey-label'
import { BreakdownView } from './Breakdown'
import type { StatView } from './economy-view'
import type { StabilityView } from './stability-view'
import { UI_TEXT } from './text-keys'
import { Sized, longest } from './Sized'
import { Tooltip } from './Tooltip'
import type { UiState } from './ui-state'

interface TopBarProps {
  state: UiState
  /** Today's date, from the game clock. */
  date: string
  /** The year's longest date, from `widestGameDate`: the room the date keeps so the speed buttons hold still. */
  widestDate?: string
  /** The player's resources, from `topBarView`. */
  stats: readonly StatView[]
  /** The player's national stability, from `stabilityView`. */
  stability: StabilityView
  /** The player's diplomatic power, from `diplomacyStat`. */
  diplomacy: StatView
  /** The player's research a day, from `researchStat`. */
  research: StatView
  /** The player's main faction meter, from `topBarMeter`; none shows the grey placeholder. */
  faction?: StatView | null
  /** With no `faction`: whether to show the grey placeholder (a faction with no meters yet) or nothing. */
  placeholder?: boolean
  /** An event waits for an answer: the clock shows paused, and Pause can't start it. */
  held?: boolean
  onAction: (action: ActionId) => void
}

/** Resources, stability and the faction meter on the left; the date and speed controls on the right. */
export function TopBar({
  state,
  date,
  widestDate,
  stats,
  stability,
  diplomacy,
  research,
  faction = null,
  placeholder = true,
  held = false,
  onAction,
}: TopBarProps) {
  const text = useText()
  const { t } = text
  const paused = state.paused || held
  const speedTexts = [
    t(UI_TEXT.pausedSpeed, { speed: state.speed }),
    t(UI_TEXT.speed, { speed: state.speed }),
  ]
  return (
    <header className="top-bar">
      <div className="top-bar-stats">
        {stats.map((stat) =>
          stat.breakdown ? (
            <Tooltip key={stat.id} content={<BreakdownView breakdown={stat.breakdown} />}>
              <Stat stat={stat} testId={`stat-${stat.id}`} />
            </Tooltip>
          ) : (
            <Stat key={stat.id} stat={stat} testId={`stat-${stat.id}`} />
          ),
        )}
        <Tooltip content={<BreakdownView breakdown={stability.breakdown} />}>
          <Stat stat={stability} testId="stat-stability" />
        </Tooltip>
        <Tooltip content={<BreakdownView breakdown={diplomacy.breakdown!} />}>
          <Stat stat={diplomacy} testId="stat-diplomacy" />
        </Tooltip>
        <Tooltip content={<BreakdownView breakdown={research.breakdown!} />}>
          <Stat stat={research} testId="stat-research" />
        </Tooltip>
        {faction ? (
          <Tooltip content={<BreakdownView breakdown={faction.breakdown!} />}>
            <Stat stat={faction} testId="stat-faction" onClick={() => onAction('panel.faction')} />
          </Tooltip>
        ) : placeholder ? (
          /* A country whose faction has no meter yet keeps the placeholder. */
          <span className="stat greyed">{t(UI_TEXT.factionMeter, { value: 50 })}</span>
        ) : null}
      </div>
      <div className="top-bar-time">
        {widestDate === undefined ? (
          <span data-testid="date">{date}</span>
        ) : (
          <Sized widest={widestDate}>
            <span data-testid="date">{date}</span>
          </Sized>
        )}
        <GameButton
          label={t(paused ? UI_TEXT.play : UI_TEXT.pause)}
          widestLabel={longest([t(UI_TEXT.play), t(UI_TEXT.pause)])}
          tooltip={
            held ? t(UI_TEXT.eventWaiting) : buttonTooltip(text, t(UI_TEXT.pause), 'speed.pause')
          }
          onPress={() => onAction('speed.pause')}
        />
        <Sized widest={longest(speedTexts)}>
          <span className="speed-display" data-testid="speed-display">
            {paused ? speedTexts[0] : speedTexts[1]}
          </span>
        </Sized>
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

/** One stat: its text, with the change colored up or down. */
function Stat({
  stat,
  testId,
  onClick,
}: {
  stat: Pick<StatView, 'text' | 'change' | 'direction' | 'warning'> & { greyed?: boolean }
  testId: string
  /** Clicking it opens what it summarizes (the faction meter, its panel); its hotkey does too. */
  onClick?: () => void
}) {
  const classes = [
    'stat',
    onClick ? 'clickable' : '',
    stat.direction === 'none' ? '' : stat.direction,
    stat.greyed ? 'greyed' : '',
    stat.warning ? 'warning' : '',
  ]
  const at = stat.change === null ? -1 : stat.text.lastIndexOf(stat.change)
  return (
    <span className={classes.filter(Boolean).join(' ')} data-testid={testId} onClick={onClick}>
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
