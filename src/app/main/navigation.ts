/**
 * Whether the window may navigate to `url`. Only the dev server's origin is allowed, and only in dev
 * (when `devServerUrl` is set). Origins are compared exactly, never by string prefix.
 */
export function isAllowedNavigation(url: string, devServerUrl: string | undefined): boolean {
  if (devServerUrl === undefined) return false
  try {
    return new URL(url).origin === new URL(devServerUrl).origin
  } catch {
    return false
  }
}
