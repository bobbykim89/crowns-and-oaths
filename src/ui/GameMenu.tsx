import type { ActionId } from '../data/key-bindings'
import { comingNote } from './action-info'
import { GameButton } from './GameButton'
import { buttonTooltip } from './hotkey-label'

interface GameMenuProps {
  onAction: (action: ActionId) => void
  onExit: () => void
}

const LATER = 'Coming in Phase 14'

/**
 * The modal game menu. Its backdrop covers the whole window, dimming the map and catching every click;
 * the input controller blocks the keyboard and the map at the same time.
 */
export function GameMenu({ onAction, onExit }: GameMenuProps) {
  return (
    <div className="menu-backdrop">
      <div className="panel game-menu" role="dialog" aria-modal="true" aria-label="Game menu">
        <GameButton
          label="Resume"
          tooltip={buttonTooltip('Resume', 'menu.escape')}
          onPress={() => onAction('menu.escape')}
        />
        <GameButton
          label="Save"
          tooltip={buttonTooltip(
            'Save',
            'game.quickSave',
            comingNote('game.quickSave') ?? undefined,
          )}
          disabled
          onPress={() => {}}
        />
        <GameButton
          label="Load"
          tooltip={buttonTooltip('Load', null, LATER)}
          disabled
          onPress={() => {}}
        />
        <GameButton
          label="Settings"
          tooltip={buttonTooltip('Settings', null, LATER)}
          disabled
          onPress={() => {}}
        />
        <GameButton label="Exit Game" tooltip={buttonTooltip('Exit Game', null)} onPress={onExit} />
      </div>
    </div>
  )
}
