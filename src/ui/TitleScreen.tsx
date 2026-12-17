import { useText } from './content-context'
import { useButtonTooltip } from './settings-context'
import { GameButton } from './GameButton'
import { UI_TEXT } from './text-keys'

interface TitleScreenProps {
  /** Loads the newest save that can load; absent (greyed) when none can. */
  onContinue?: () => void
  onNewGame: () => void
  onLoad: () => void
  onQuit: () => void
}

/** The first screen: the game's name, and the way into a game or out of the window. */
export function TitleScreen({ onContinue, onNewGame, onLoad, onQuit }: TitleScreenProps) {
  const text = useText()
  const tooltipFor = useButtonTooltip()
  const { t } = text
  const later = t(UI_TEXT.comingPhase14)
  const waiting = (label: string) => (
    <GameButton
      label={label}
      tooltip={tooltipFor(label, null, later)}
      disabled
      onPress={() => {}}
    />
  )
  return (
    <div className="start-screen title-screen" data-testid="title-screen">
      <h1>{t(UI_TEXT.gameName)}</h1>
      <div className="title-buttons">
        <GameButton
          label={t(UI_TEXT.titleContinue)}
          tooltip={t(UI_TEXT.titleContinue)}
          disabled={onContinue === undefined}
          onPress={() => onContinue?.()}
        />
        <GameButton
          label={t(UI_TEXT.titleNewGame)}
          tooltip={t(UI_TEXT.titleNewGame)}
          onPress={onNewGame}
        />
        <GameButton label={t(UI_TEXT.load)} tooltip={t(UI_TEXT.load)} onPress={onLoad} />
        {waiting(t(UI_TEXT.settings))}
        <GameButton label={t(UI_TEXT.titleQuit)} tooltip={t(UI_TEXT.titleQuit)} onPress={onQuit} />
      </div>
    </div>
  )
}
