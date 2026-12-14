import type { ReactNode } from 'react'

/** The longer of some texts. */
export function longest(texts: readonly string[]): string {
  return texts.reduce((a, b) => (b.length > a.length ? b : a))
}

/**
 * `children` in a box as wide as `widest` would be: the text sits over a hidden copy of the widest, so the
 * box keeps its width as the text changes and what follows it holds still.
 */
export function Sized({ widest, children }: { widest: string; children: ReactNode }) {
  return (
    <span className="sized">
      <span>{children}</span>
      <span className="sizer" aria-hidden="true">
        {widest}
      </span>
    </span>
  )
}
