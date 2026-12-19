import { useCallback, useRef, useState, type MouseEvent, type PointerEvent } from 'react'

/** How far, in pixels, a press may move and still count as a click. */
const CLICK_SLOP = 3

/**
 * Drags an element by a handle: spread `handle` on the handle and apply `offset` with CSS `translate`, which
 * keeps any centering `transform`. A press on a button in the handle still clicks, unless it dragged. The
 * offset is never kept: a fresh element (a new key) starts where its CSS puts it.
 */
export function useDrag(): {
  offset: { x: number; y: number }
  handle: {
    onPointerDown: (e: PointerEvent) => void
    onClickCapture: (e: MouseEvent) => void
  }
} {
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const dragged = useRef(false)
  const onPointerDown = useCallback((e: PointerEvent) => {
    if (e.button !== 0) return
    const start = { x: e.clientX, y: e.clientY }
    let last = start
    dragged.current = false
    const move = (m: globalThis.PointerEvent) => {
      if (Math.abs(m.clientX - start.x) + Math.abs(m.clientY - start.y) > CLICK_SLOP) {
        dragged.current = true
      }
      const dx = m.clientX - last.x
      const dy = m.clientY - last.y
      last = { x: m.clientX, y: m.clientY }
      setOffset((o) => ({ x: o.x + dx, y: o.y + dy }))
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
