interface GameButtonProps {
  label: string
  tooltip: string
  onPress: () => void
  /** Shown dimmed and ignores clicks. Uses aria-disabled so the tooltip still appears. */
  disabled?: boolean
  /** For toggle buttons: whether the thing it controls is on. */
  pressed?: boolean
  testId?: string
}

/**
 * Every button in the game UI. It never takes focus from a mouse press, so a later Space or Enter can't
 * press it again: keys always go to the hotkeys.
 */
export function GameButton({
  label,
  tooltip,
  onPress,
  disabled,
  pressed,
  testId,
}: GameButtonProps) {
  return (
    <button
      type="button"
      className="game-button"
      title={tooltip}
      aria-disabled={disabled ? true : undefined}
      aria-pressed={pressed}
      data-testid={testId}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        if (!disabled) onPress()
      }}
    >
      {label}
    </button>
  )
}
