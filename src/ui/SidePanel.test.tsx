// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import type { ActionId } from '../data/key-bindings'
import { SidePanel } from './SidePanel'
import { PANELS } from './ui-state'

afterEach(cleanup)

test('a side panel shows its title and phase, and its close button toggles it closed', () => {
  const seen: ActionId[] = []
  render(<SidePanel panel="economy" onAction={(a) => seen.push(a)} />)
  expect(screen.getByRole('heading', { name: 'Economy' })).toBeTruthy()
  expect(screen.getByText('Coming in Phase 5')).toBeTruthy()
  fireEvent.click(screen.getByTitle('Close (Esc)'))
  expect(seen).toEqual(['panel.economy'])
})

test.each(PANELS.map((p) => [p.id, p.title, p.phase] as const))(
  'panel %s is titled %s and says Coming in Phase %i',
  (id, title, phase) => {
    render(<SidePanel panel={id} onAction={() => {}} />)
    expect(screen.getByRole('heading', { name: title })).toBeTruthy()
    expect(screen.getByText(`Coming in Phase ${phase}`)).toBeTruthy()
  },
)
