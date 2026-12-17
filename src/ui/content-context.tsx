import { createContext, useContext, type ReactNode } from 'react'
import type { GameContent } from '../data/content/load-content'
import type { Text } from '../data/localization'

// The loaded content pack, for every component under the app, in the player's language. A language change
// swaps its text and names; its rules and map shapes never change while the game runs.

const ContentContext = createContext<GameContent | null>(null)

export function ContentProvider({
  content,
  children,
}: {
  content: GameContent
  children: ReactNode
}) {
  return <ContentContext value={content}>{children}</ContentContext>
}

/** The loaded content pack. Only components under a ContentProvider may call it. */
export function useContent(): GameContent {
  const content = useContext(ContentContext)
  if (!content) throw new Error('useContent outside a ContentProvider')
  return content
}

/** The text in the player's language, from the loaded content pack. */
export function useText(): Text {
  return useContent().text
}
