import { useCallback, useRef, useState, type MouseEvent, type PointerEvent } from 'react'

/** How far, in pixels, a press may move and still count as a click. */
const CLICK_SLOP = 3

/**
 * Drags an element by a handle: spread `handle` on the handle and apply `offset` with CSS `translate`, which
 * keeps any centering `transform`. A press on a button in the handle still clicks, unless it dragged. Inside an
 * element marked `data-drag-area`, the handle stays within it. The offset is never kept: a fresh element (a
 * new key) starts where its CSS puts it.
 */
export function useDrag(): {
  offset: { x: number; y: number }
  handle: {
    onPointerDown: (e: PointerEvent) => void
    onClickCapture: (e: MouseEvent) => void
  }
} {
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const offsetRef = useRef(offset)
  const dragged = useRef(false)
  const onPointerDown = useCallback((e: PointerEvent) => {
    if (e.button !== 0) return
    const start = { x: e.clientX, y: e.clientY }
    const from = offsetRef.current
    // Inside a drag area (the map), the handle can't leave it: a dialog dragged under a bar would be out of
    // reach, and one that holds the clock would lock the game.
    const handleBox = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const area = (e.currentTarget as HTMLElement)
      .closest('[data-drag-area]')
      ?.getBoundingClientRect()
    const clamp = (d: number, min: number, max: number) => Math.min(Math.max(d, min), max)
    dragged.current = false
    const move = (m: globalThis.PointerEvent) => {
      if (Math.abs(m.clientX - start.x) + Math.abs(m.clientY - start.y) > CLICK_SLOP) {
        dragged.current = true
      }
      let dx = m.clientX - start.x
      let dy = m.clientY - start.y
      if (area) {
        dx = clamp(dx, area.left - handleBox.left, area.right - handleBox.right)
        dy = clamp(dy, area.top - handleBox.top, area.bottom - handleBox.bottom)
      }
      offsetRef.current = { x: from.x + dx, y: from.y + dy }
      setOffset(offsetRef.current)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }, [])
  const onClickCapture = useCallback((e: MouseEvent) => {
    if (!dragged.current) return
    dragged.current = false
    e.stopPropagation()
    e.preventDefault()
  }, [])
  return { offset, handle: { onPointerDown, onClickCapture } }
}
