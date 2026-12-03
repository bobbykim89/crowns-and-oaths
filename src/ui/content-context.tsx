import { createContext, useContext, type ReactNode } from 'react'
import type { GameContent } from '../data/content/load-content'
import type { Text } from '../data/localization'

// The loaded content pack, for every component under the app. It never changes while the game runs.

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

/** The English text, from the loaded content pack. */
export function useText(): Text {
  return useContent().text
}
