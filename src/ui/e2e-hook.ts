// End-to-end tests check navigation without reading pixels: an `e2e` build (`pnpm build:e2e`) exposes the
// camera as `globalThis.__e2e`. Production builds never install it, and Vite drops the code from them.

export interface E2EHook {
  camera(): { zoom: number; centerX: number; centerY: number }
  /** The province the map is highlighting under the cursor, or null. */
  hoveredProvince(): number | null
}

/** Installs `hook` as `globalThis.__e2e` in e2e builds only. Returns a function that removes it. */
export function installE2EHook(hook: E2EHook, mode: string = import.meta.env.MODE): () => void {
  if (mode !== 'e2e') return () => {}
  Object.assign(globalThis, { __e2e: hook })
  return () => {
    delete (globalThis as { __e2e?: E2EHook }).__e2e
  }
}
