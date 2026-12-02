import type { ActionId } from '../data/key-bindings'
import { GameButton } from './GameButton'
import { buttonTooltip } from './hotkey-label'
import type { UiState } from './ui-state'

// Phase 1 placeholders: nothing changes until the economy exists (Phase 5).
const RESOURCES = ['Gold', 'Food', 'Minerals', 'Equipment', 'Goods', 'Luxuries', 'Manpower']

interface TopBarProps {
  state: UiState
  /** Today's date, from the game clock. */
  date: string
  onAction: (action: ActionId) => void
}

/** Resources, stability and the faction meter on the left; the date and speed controls on the right. */
export function TopBar({ state, date, onAction }: TopBarProps) {
  return (
    <header className="top-bar">
      <div className="top-bar-stats">
        {RESOURCES.map((name) => (
          <span key={name} className="stat">{`${name} 0 (+0)`}</span>
        ))}
        <span className="stat">Stability 50</span>
        <span className="stat">Faction meter: placeholder 50</span>
      </div>
      <div className="top-bar-time">
        <span data-testid="date">{date}</span>
        <GameButton
          label={state.paused ? 'Play' : 'Pause'}
          tooltip={buttonTooltip('Pause', 'speed.pause')}
          onPress={() => onAction('speed.pause')}
        />
        <span className="speed-display" data-testid="speed-display">
          {state.paused ? `Paused · x${state.speed}` : `x${state.speed}`}
        </span>
        <GameButton
          label="<"
          tooltip={buttonTooltip('Slow down', 'speed.down')}
          onPress={() => onAction('speed.down')}
        />
        <GameButton
          label=">"
          tooltip={buttonTooltip('Speed up', 'speed.up')}
          onPress={() => onAction('speed.up')}
        />
      </div>
    </header>
  )
}
