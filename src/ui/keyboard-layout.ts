import type { KeyboardLayout } from '../input/rebinding'

interface LayoutNavigator {
  keyboard?: { getLayoutMap(): Promise<ReadonlyMap<string, string>> }
}

/** How long startup waits for the layout before going on with QWERTY names. */
const LAYOUT_WAIT_MS = 1000

/**
 * What each key position prints on the player's keyboard, read once at startup. Null when the browser
 * can't tell, or doesn't answer within a second, which shows QWERTY names.
 */
export async function readKeyboardLayout(
  nav: Navigator = navigator,
): Promise<KeyboardLayout | null> {
  const keyboard = (nav as LayoutNavigator).keyboard
  if (!keyboard) return null
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), LAYOUT_WAIT_MS)
  })
  try {
    const map = await Promise.race([keyboard.getLayoutMap(), late])
    return map === null ? null : new Map(map)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
