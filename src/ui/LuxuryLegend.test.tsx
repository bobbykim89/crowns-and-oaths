// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { LuxuryLegend } from './LuxuryLegend'

afterEach(cleanup)
const content = await loadBaseContent()

test('the legend names each kind beside its color', () => {
  render(
    <ContentProvider content={content}>
      <LuxuryLegend kinds={content.map.luxuries} />
    </ContentProvider>,
  )
  const entries = screen.getAllByRole('listitem')
  expect(entries).toHaveLength(18)
  const spices = entries.find((e) => e.textContent === 'Spices')!
  const swatch = spices.querySelector<HTMLElement>('.luxury-swatch')!
  // #d9622b.
  expect(swatch.style.backgroundColor).toBe('rgb(217, 98, 43)')
})
