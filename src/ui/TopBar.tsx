import type { ActionId } from '../data/key-bindings'
import { GameButton } from './GameButton'
import { buttonTooltip } from './hotkey-label'
import type { UiState } from './ui-state'

// Phase 1 placeholders: nothing changes until the economy (Phase 5) and the clock (Phase 3) exist.
const RESOURCES = ['Gold', 'Food', 'Minerals', 'Equipment', 'Goods', 'Luxuries', 'Manpower']
const DATE = '1 January 149'

interface TopBarProps {
  state: UiState
  onAction: (action: ActionId) => void
}

/** Resources, stability and the faction meter on the left; the date and speed controls on the right. */
export function TopBar({ state, onAction }: TopBarProps) {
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
        <span data-testid="date">{DATE}</span>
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
