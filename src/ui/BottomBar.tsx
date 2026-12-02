import type { ActionId } from '../data/key-bindings'
import type { MapModeId } from '../render/map-modes'
import { GameButton } from './GameButton'
import { buttonTooltip } from './hotkey-label'
import { PANELS, type UiState } from './ui-state'

/** The six map modes. Only the ones with a `mode` work in Phase 1. */
const MAP_MODE_BUTTONS: readonly { name: string; action: ActionId; mode?: MapModeId }[] = [
  { name: 'Political', action: 'mapMode.political', mode: 'political' },
  { name: 'Terrain', action: 'mapMode.terrain', mode: 'terrain' },
  { name: 'Trade routes', action: 'mapMode.tradeRoutes' },
  { name: 'Naval dominance', action: 'mapMode.navalDominance' },
  { name: 'Relationship', action: 'mapMode.relationship' },
  { name: 'Stability', action: 'mapMode.stability' },
]

interface BottomBarProps {
  state: UiState
  onAction: (action: ActionId) => void
}

/** One button per side panel on the left; the map-mode buttons on the right. */
export function BottomBar({ state, onAction }: BottomBarProps) {
  return (
    <footer className="bottom-bar">
      <nav className="bottom-bar-panels" aria-label="Panels">
        {PANELS.map((panel) => (
          <GameButton
            key={panel.id}
            label={panel.title}
            tooltip={buttonTooltip(panel.title, panel.action)}
            pressed={state.openPanel === panel.id}
            onPress={() => onAction(panel.action)}
          />
        ))}
      </nav>
      <nav className="bottom-bar-modes" aria-label="Map modes">
        <span>Map modes:</span>
        {MAP_MODE_BUTTONS.map((b) => (
          <GameButton
            key={b.action}
            label={b.name}
            tooltip={buttonTooltip(
              b.name,
              b.action,
              b.mode ? undefined : 'Coming in a later phase',
            )}
            disabled={!b.mode}
            pressed={b.mode ? state.mapMode === b.mode : undefined}
            onPress={() => onAction(b.action)}
          />
        ))}
      </nav>
    </footer>
  )
}
