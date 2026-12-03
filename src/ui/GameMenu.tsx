import type { ActionId } from '../data/key-bindings'
import { comingNote } from './action-info'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import { buttonTooltip } from './hotkey-label'
import { UI_TEXT } from './text-keys'

interface GameMenuProps {
  onAction: (action: ActionId) => void
  onExit: () => void
}

/**
 * The modal game menu. Its backdrop covers the whole window, dimming the map and catching every click;
 * the input controller blocks the keyboard and the map at the same time.
 */
export function GameMenu({ onAction, onExit }: GameMenuProps) {
  const text = useText()
  const { t } = text
  const later = t(UI_TEXT.comingPhase14)
  const quickSaveNote = comingNote('game.quickSave')
  return (
    <div className="menu-backdrop">
      <div
        className="panel game-menu"
        role="dialog"
        aria-modal="true"
        aria-label={t(UI_TEXT.menuTitle)}
      >
        <GameButton
          label={t(UI_TEXT.resume)}
          tooltip={buttonTooltip(text, t(UI_TEXT.resume), 'menu.escape')}
          onPress={() => onAction('menu.escape')}
        />
        <GameButton
          label={t(UI_TEXT.save)}
          tooltip={buttonTooltip(
            text,
            t(UI_TEXT.save),
            'game.quickSave',
            quickSaveNote === null ? undefined : t(quickSaveNote),
          )}
          disabled
          onPress={() => {}}
        />
        <GameButton
          label={t(UI_TEXT.load)}
          tooltip={buttonTooltip(text, t(UI_TEXT.load), null, later)}
          disabled
          onPress={() => {}}
        />
        <GameButton
          label={t(UI_TEXT.settings)}
          tooltip={buttonTooltip(text, t(UI_TEXT.settings), null, later)}
          disabled
          onPress={() => {}}
        />
        <GameButton
          label={t(UI_TEXT.exitGame)}
          tooltip={buttonTooltip(text, t(UI_TEXT.exitGame), null)}
          onPress={onExit}
        />
      </div>
    </div>
  )
}
