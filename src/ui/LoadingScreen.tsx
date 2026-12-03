/**
 * Shown while the content pack loads. Its only text is the game's name: the English text is part of what's
 * loading, so nothing here can come from it.
 */
export function LoadingScreen() {
  return (
    <div className="start-screen" data-testid="loading-screen">
      <h1>Crowns and Oaths</h1>
    </div>
  )
}
