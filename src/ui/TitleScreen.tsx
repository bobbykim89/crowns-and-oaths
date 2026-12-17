import { useText } from './content-context'
import { GameButton } from './GameButton'
import { buttonTooltip } from './hotkey-label'
import { UI_TEXT } from './text-keys'

interface TitleScreenProps {
  onNewGame: () => void
  onQuit: () => void
}

/** The first screen: the game's name, and the way into a game or out of the window. */
export function TitleScreen({ onNewGame, onQuit }: TitleScreenProps) {
  const text = useText()
  const { t } = text
  const later = t(UI_TEXT.comingPhase14)
  const waiting = (label: string) => (
    <GameButton
      label={label}
      tooltip={buttonTooltip(text, label, null, later)}
      disabled
      onPress={() => {}}
    />
  )
  return (
    <div className="start-screen title-screen" data-testid="title-screen">
      <h1>{t(UI_TEXT.gameName)}</h1>
      <div className="title-buttons">
        {waiting(t(UI_TEXT.titleContinue))}
        <GameButton
          label={t(UI_TEXT.titleNewGame)}
          tooltip={t(UI_TEXT.titleNewGame)}
          onPress={onNewGame}
        />
        {waiting(t(UI_TEXT.load))}
        {waiting(t(UI_TEXT.settings))}
        <GameButton label={t(UI_TEXT.titleQuit)} tooltip={t(UI_TEXT.titleQuit)} onPress={onQuit} />
      </div>
    </div>
  )
}
