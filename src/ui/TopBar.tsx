import type { ActionId } from '../data/key-bindings'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import { buttonTooltip } from './hotkey-label'
import { RESOURCE_IDS, resourceNameKey, UI_TEXT } from './text-keys'
import type { UiState } from './ui-state'

interface TopBarProps {
  state: UiState
  /** Today's date, from the game clock. */
  date: string
  onAction: (action: ActionId) => void
}

/** Resources, stability and the faction meter on the left; the date and speed controls on the right. */
export function TopBar({ state, date, onAction }: TopBarProps) {
  const text = useText()
  const { t } = text
  // Phase 1 placeholders: nothing changes until the economy exists (Phase 5).
  return (
    <header className="top-bar">
      <div className="top-bar-stats">
        {RESOURCE_IDS.map((id) => (
          <span key={id} className="stat">
            {t(UI_TEXT.resource, { name: t(resourceNameKey(id)), value: 0, change: '+0' })}
          </span>
        ))}
        <span className="stat">{t(UI_TEXT.stability, { value: 50 })}</span>
        <span className="stat">{t(UI_TEXT.factionMeter, { value: 50 })}</span>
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
