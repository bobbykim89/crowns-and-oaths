import { expect, test, vi } from 'vitest'
import { loadContent } from './load-content'
import { testPack } from './test-pack'

// Should tracing ever leave a province with pixels but nothing to draw, the loader must report it rather
// than crash. Tracing never does this today, so the tracer is faked here to make it happen.
vi.mock('../map/trace', async (importOriginal) => {
  const real = await importOriginal<typeof import('../map/trace')>()
  return {
    ...real,
    traceProvinces: (...args: Parameters<typeof real.traceProvinces>) => {
      const traced = real.traceProvinces(...args)
      const provinces = traced.provinces.map((p, i) => (i === 1 ? { ...p, pieces: [] } : p))
      return { ...traced, provinces }
    },
  }
})

test('a province with pixels but no outline to draw is reported, not crashed on', () => {
  const result = loadContent(testPack())
  expect(result.ok ? [] : result.problems).toEqual([
    'map/provinces.png: "b" has no outline to draw; make it at least 2 pixels wide',
  ])
})
