import type { GameSettingsApi } from '../../src/app/settings-api'

/** A settings file in memory for UI tests, merged as the main process merges it. */
export function memorySettings(initial: unknown = null): GameSettingsApi & { file: unknown } {
  const fake = {
    file: initial,
    read: () => Promise.resolve(fake.file),
    change(patch: Record<string, unknown>) {
      const current =
        typeof fake.file === 'object' && fake.file !== null && !Array.isArray(fake.file)
          ? fake.file
          : {}
      fake.file = { ...current, ...patch }
      return Promise.resolve()
    },
  }
  return fake
}
