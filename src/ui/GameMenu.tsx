import { useState } from 'react'
import type { ActionId } from '../data/key-bindings'
import { comingNote } from './action-info'
import { ConfirmDialog } from './ConfirmDialog'
import { useText } from './content-context'
import { GameButton } from './GameButton'
import { buttonTooltip } from './hotkey-label'
import { UI_TEXT } from './text-keys'

interface GameMenuProps {
  onAction: (action: ActionId) => void
  onExit: () => void
  /** Leaves the game for the title screen, once the player says so. */
  onExitToTitle: () => void
  /** Ends the campaign, once the player says so; only after they kept playing past the year 500. */
  onEndCampaign?: () => void
  /** Opens the Save dialog. */
  onOpenSave: () => void
  /** Opens the Load screen. */
  onOpenLoad: () => void
}

/**
 * The modal game menu. Its backdrop covers the whole window, dimming the map and catching every click;
 * the input controller blocks the keyboard and the map at the same time.
 */
export function GameMenu({
  onAction,
  onExit,
  onExitToTitle,
  onEndCampaign,
  onOpenSave,
  onOpenLoad,
}: GameMenuProps) {
  const text = useText()
  const [asking, setAsking] = useState<'leave' | 'end' | null>(null)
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
          onPress={onOpenSave}
        />
        <GameButton
          label={t(UI_TEXT.load)}
          tooltip={buttonTooltip(text, t(UI_TEXT.load), null)}
          onPress={onOpenLoad}
        />
        <GameButton
          label={t(UI_TEXT.settings)}
          tooltip={buttonTooltip(text, t(UI_TEXT.settings), null, later)}
          disabled
          onPress={() => {}}
        />
        {onEndCampaign && (
          <GameButton
            label={t(UI_TEXT.yearEndEnd)}
            tooltip={t(UI_TEXT.yearEndEnd)}
            onPress={() => setAsking('end')}
          />
        )}
        <GameButton
          label={t(UI_TEXT.exitToTitle)}
          tooltip={t(UI_TEXT.exitToTitle)}
          onPress={() => setAsking('leave')}
        />
        <GameButton
          label={t(UI_TEXT.exitGame)}
          tooltip={buttonTooltip(text, t(UI_TEXT.exitGame), null)}
          onPress={onExit}
        />
      </div>
      {asking === 'leave' && (
        <ConfirmDialog
          question={t(UI_TEXT.leaveAsk)}
          yes={t(UI_TEXT.leave)}
          no={t(UI_TEXT.stay)}
          onYes={onExitToTitle}
          onNo={() => setAsking(null)}
        />
      )}
      {asking === 'end' && onEndCampaign && (
        <ConfirmDialog
          question={t(UI_TEXT.endCampaignAsk)}
          yes={t(UI_TEXT.yearEndEnd)}
          no={t(UI_TEXT.stay)}
          onYes={onEndCampaign}
          onNo={() => setAsking(null)}
        />
      )}
    </div>
  )
}
