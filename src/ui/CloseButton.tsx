import type { ActionId } from '../data/key-bindings'
import { GameButton } from './GameButton'
import { buttonTooltip } from './hotkey-label'

/** A panel's close button. It sends Esc, which closes the side panel first, then the province panel. */
export function CloseButton({ onAction }: { onAction: (action: ActionId) => void }) {
  return (
    <GameButton
      label="×"
      tooltip={buttonTooltip('Close', 'menu.escape')}
      onPress={() => onAction('menu.escape')}
    />
  )
}
