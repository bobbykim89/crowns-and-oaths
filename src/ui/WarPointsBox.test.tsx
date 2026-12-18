// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import type { WarBoxView } from './war-view'
import { WarPointsBox } from './WarPointsBox'

afterEach(cleanup)

const line = (war: string, trend: 'up' | 'down' | 'even', opensPeace: boolean) => ({
  war,
  color: 0xb8342f,
  name: `Enemy ${war}`,
  pointsText: trend === 'down' ? '-12' : '+34',
  trend,
  supportText: 'Support 72 / 45',
  opensPeace,
})

test('a line opens the peace dialog where it can, the Military panel otherwise', () => {
  const view: WarBoxView = {
    lines: [line('war-1', 'up', true), line('war-2', 'down', false)],
    moreText: '+2 more',
  }
  const peace: string[] = []
  let military = 0
  render(
    <WarPointsBox
      view={view}
      onOpenPeace={(war) => peace.push(war)}
      onOpenMilitary={() => military++}
    />,
  )
  const lines = screen.getAllByTestId('war-points-line')
  expect(lines).toHaveLength(2)
  expect(lines[0]!.textContent).toContain('Enemy war-1')
  expect(lines[0]!.textContent).toContain('Support 72 / 45')
  expect(lines[0]!.querySelector('.positive')?.textContent).toBe('+34')
  expect(lines[1]!.querySelector('.negative')?.textContent).toBe('-12')
  fireEvent.click(lines[0]!)
  fireEvent.click(lines[1]!)
  expect(peace).toEqual(['war-1'])
  expect(military).toBe(1)
  expect(screen.getByTestId('war-points-box').textContent).toContain('+2 more')
})
