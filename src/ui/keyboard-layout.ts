import type { KeyboardLayout } from '../input/rebinding'

interface LayoutNavigator {
  keyboard?: { getLayoutMap(): Promise<ReadonlyMap<string, string>> }
}

/**
 * What each key position prints on the player's keyboard, read once at startup. Null when the browser
 * can't tell, which shows QWERTY names.
 */
export async function readKeyboardLayout(
  nav: Navigator = navigator,
): Promise<KeyboardLayout | null> {
  const keyboard = (nav as LayoutNavigator).keyboard
  if (!keyboard) return null
  try {
    return new Map(await keyboard.getLayoutMap())
  } catch {
    return null
  }
}
