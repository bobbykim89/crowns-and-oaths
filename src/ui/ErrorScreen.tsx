interface ErrorScreenProps {
  /** Every problem found, each as "file: field: message". */
  problems: readonly string[]
  onQuit: () => void
}

/**
 * Shown when the content pack can't be loaded. Its words are built-in English, the one exception to
 * localization: the broken file may be the English text itself.
 */
export function ErrorScreen({ problems, onQuit }: ErrorScreenProps) {
  return (
    <div className="start-screen" role="alert" data-testid="error-screen">
      <h1>The game's data could not be loaded</h1>
      <ul className="error-problems">
        {problems.map((problem, i) => (
          <li key={i}>{problem}</li>
        ))}
      </ul>
      <button type="button" className="game-button" onClick={onQuit}>
        Quit
      </button>
    </div>
  )
}
