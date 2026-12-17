// The build ID stamped into the renderer: saves from another build are refused (Phase 14 spec, "Refused saves").

/**
 * The build ID for a build in `mode`: `CROWNS_BUILD_ID` when set, else the first 12 characters of the git
 * commit for a production build. Dev, e2e and unit-test builds stamp "test", so their saves load across
 * rebuilds; a production build whose commit can't be read stamps "unknown".
 */
export function buildId(
  mode: string,
  env: Record<string, string | undefined>,
  gitCommit: () => string,
): string {
  if (mode !== 'production') return 'test'
  const override = env['CROWNS_BUILD_ID']
  if (override) return override
  try {
    return gitCommit().trim().slice(0, 12)
  } catch {
    return 'unknown'
  }
}
