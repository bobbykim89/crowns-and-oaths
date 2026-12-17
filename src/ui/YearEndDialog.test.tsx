// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { loadBaseContent } from '../../tests/support/base-content'
import { ContentProvider } from './content-context'
import { YearEndDialog } from './YearEndDialog'

afterEach(cleanup)

const content = await loadBaseContent()

test('the year-500 dialog ends the campaign or keeps playing', () => {
  const pressed: string[] = []
  render(
    <ContentProvider content={content}>
      <YearEndDialog onEnd={() => pressed.push('end')} onKeep={() => pressed.push('keep')} />
    </ContentProvider>,
  )
  expect(screen.getByRole('dialog', { name: 'The year 500' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Keep playing' }))
  fireEvent.click(screen.getByRole('button', { name: 'End campaign' }))
  expect(pressed).toEqual(['keep', 'end'])
})
