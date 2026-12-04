import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

// A hover tooltip the mouse can move into, so its wiki links can be clicked. It renders into the nearest
// [data-tooltip-layer] (the app's screen; else the page body), so no panel's scrolling clips it, and when the
// game menu makes the screen inert the tooltip goes inert with it. React still counts it as inside its
// trigger for pointer events.

/** How long the mouse rests on a trigger before its tooltip shows. */
export const TOOLTIP_DELAY_MS = 300
/** How long the tooltip waits after the mouse leaves both the trigger and the tooltip. */
export const TOOLTIP_GRACE_MS = 150

/** Shows `content` beside `children` on hover; stays open while the mouse is on either. */
export function Tooltip({
  content,
  children,
  testId = 'tooltip',
}: {
  content: ReactNode
  children: ReactNode
  testId?: string
}) {
  const [place, setPlace] = useState<CSSProperties | null>(null)
  const anchor = useRef<HTMLSpanElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clear = () => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => clear, [])

  const enter = () => {
    clear()
    if (place !== null) return
    timer.current = setTimeout(() => {
      timer.current = null
      const box = anchor.current?.getBoundingClientRect()
      setPlace({ left: box?.left ?? 0, top: (box?.bottom ?? 0) + 4 })
    }, TOOLTIP_DELAY_MS)
  }
  const leave = () => {
    clear()
    if (place === null) return
    timer.current = setTimeout(() => {
      timer.current = null
      setPlace(null)
    }, TOOLTIP_GRACE_MS)
  }
  const close = () => {
    clear()
    setPlace(null)
  }

  return (
    <span ref={anchor} className="tooltip-anchor" onPointerEnter={enter} onPointerLeave={leave}>
      {children}
      {place !== null &&
        createPortal(
          <div
            role="tooltip"
            className="tooltip"
            data-testid={testId}
            style={place}
            onPointerEnter={enter}
            onPointerLeave={leave}
            onClick={close}
          >
            {content}
          </div>,
          anchor.current?.closest<HTMLElement>('[data-tooltip-layer]') ?? document.body,
        )}
    </span>
  )
}
