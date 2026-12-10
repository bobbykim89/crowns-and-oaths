import type { InputController } from './controller'
import { isTextEntryTarget, type KeyInput } from './keys'

const MIDDLE_BUTTON = 1
const RIGHT_BUTTON = 2

/**
 * Feeds real DOM events to the controller. This is the only file in src/input that touches the DOM.
 * Returns a function that removes every listener it added.
 */
export function attachInput(controller: InputController, mapHost: HTMLElement): () => void {
  const toKeyInput = (e: KeyboardEvent): KeyInput => ({
    code: e.code,
    key: e.key,
    ctrl: e.ctrlKey || e.metaKey,
    alt: e.altKey,
    repeat: e.repeat,
    inTextField: isTextEntryTarget(document.activeElement as HTMLInputElement | null),
  })

  const onKeyDown = (e: KeyboardEvent) => {
    if (controller.keyDown(toKeyInput(e))) e.preventDefault()
  }
  const onKeyUp = (e: KeyboardEvent) => controller.keyUp(toKeyInput(e))
  const onBlur = () => controller.blur()
  const onFocus = () => controller.focus()
  const onPointerMove = (e: PointerEvent) => controller.pointerMove(e.clientX, e.clientY, e.buttons)
  const onMouseLeave = () => controller.pointerLeave()
  const onWindowResize = () => controller.windowResize(window.innerWidth, window.innerHeight)
  const onPointerDown = (e: PointerEvent) => {
    controller.pointerDown(e.button, e.clientX, e.clientY)
    if (e.button === MIDDLE_BUTTON || e.button === RIGHT_BUTTON) {
      e.preventDefault() // stops middle-click autoscroll
      mapHost.setPointerCapture(e.pointerId)
    }
  }
  const onPointerUp = (e: PointerEvent) =>
    controller.pointerUp(e.button, e.clientX, e.clientY, e.shiftKey)
  const onPointerCancel = () => controller.pointerCancel()
  const onContextMenu = (e: MouseEvent) => e.preventDefault()
  const onWheel = (e: WheelEvent) => {
    e.preventDefault() // also stops Ctrl+wheel from zooming the page
    const rect = mapHost.getBoundingClientRect()
    controller.wheel(e.deltaY, e.deltaMode, e.clientX - rect.left, e.clientY - rect.top)
  }
  const resizeObserver = new ResizeObserver(() =>
    controller.viewResize(mapHost.clientWidth, mapHost.clientHeight),
  )

  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  window.addEventListener('focus', onFocus)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('resize', onWindowResize)
  document.documentElement.addEventListener('mouseleave', onMouseLeave)
  mapHost.addEventListener('pointerdown', onPointerDown)
  mapHost.addEventListener('pointercancel', onPointerCancel)
  mapHost.addEventListener('lostpointercapture', onPointerCancel)
  mapHost.addEventListener('contextmenu', onContextMenu)
  mapHost.addEventListener('wheel', onWheel, { passive: false })
  resizeObserver.observe(mapHost)

  onWindowResize()
  if (document.hasFocus()) controller.focus()
  else controller.blur()

  return () => {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', onBlur)
    window.removeEventListener('focus', onFocus)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('resize', onWindowResize)
    document.documentElement.removeEventListener('mouseleave', onMouseLeave)
    mapHost.removeEventListener('pointerdown', onPointerDown)
    mapHost.removeEventListener('pointercancel', onPointerCancel)
    mapHost.removeEventListener('lostpointercapture', onPointerCancel)
    mapHost.removeEventListener('contextmenu', onContextMenu)
    mapHost.removeEventListener('wheel', onWheel)
    resizeObserver.disconnect()
  }
}
