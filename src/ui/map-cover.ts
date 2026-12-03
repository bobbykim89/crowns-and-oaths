import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from 'react'

// How much of the map view the open panels cover. Panels mark their root with `data-map-cover="left"` or
// `"right"`; the camera lets the map scroll out from under them (see src/input/camera.ts).

/** Screen pixels covered at the map view's left and right edges. */
export interface MapCover {
  left: number
  right: number
}

export const NO_COVER: MapCover = { left: 0, right: 0 }

/** Measures the marked panels inside `area` (the map area), relative to its edges. */
export function measureCover(area: Element): MapCover {
  const box = area.getBoundingClientRect()
  let left = 0
  let right = 0
  for (const panel of area.querySelectorAll('[data-map-cover="left"]')) {
    left = Math.max(left, panel.getBoundingClientRect().right - box.left)
  }
  for (const panel of area.querySelectorAll('[data-map-cover="right"]')) {
    right = Math.max(right, box.right - panel.getBoundingClientRect().left)
  }
  return { left, right }
}

/**
 * The cover of the panels inside the element `area` refers to, re-measured after every render (panels open
 * and close on renders) and when the window resizes. A new object only when a value changed.
 */
export function useMapCover(area: RefObject<Element | null>): MapCover {
  const [cover, setCover] = useState(NO_COVER)
  const update = useCallback(() => {
    if (!area.current) return
    const next = measureCover(area.current)
    setCover((now) => (now.left === next.left && now.right === next.right ? now : next))
  }, [area])
  useLayoutEffect(update)
  useEffect(() => {
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [update])
  return cover
}
