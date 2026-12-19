// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { useDrag } from './use-drag'

afterEach(cleanup)

let clicks = 0
function Box() {
  const { offset, handle } = useDrag()
  return (
    <div data-testid="box" style={{ translate: `${offset.x}px ${offset.y}px` }}>
      <div data-testid="handle" {...handle}>
        <button type="button" data-testid="button" onClick={() => clicks++}>
          ×
        </button>
      </div>
    </div>
  )
}

const drag = (target: Element, dx: number, dy: number) => {
  fireEvent.pointerDown(target, { button: 0, clientX: 10, clientY: 10 })
  fireEvent.pointerMove(window, { clientX: 10 + dx, clientY: 10 + dy })
  fireEvent.pointerUp(window, { clientX: 10 + dx, clientY: 10 + dy })
}

test('dragging the handle moves the element by the pointer', () => {
  render(<Box />)
  drag(screen.getByTestId('handle'), 50, 30)
  expect(screen.getByTestId('box').style.translate).toBe('50px 30px')
  drag(screen.getByTestId('handle'), -20, 0)
  expect(screen.getByTestId('box').style.translate).toBe('30px 30px')
})

test('a button in the handle still clicks, unless the press dragged', () => {
  clicks = 0
  render(<Box />)
  const button = screen.getByTestId('button')
  fireEvent.pointerDown(button, { button: 0, clientX: 10, clientY: 10 })
  fireEvent.pointerUp(window, { clientX: 10, clientY: 10 })
  fireEvent.click(button)
  expect(clicks).toBe(1)
  drag(button, 40, 0)
  fireEvent.click(button)
  expect(clicks).toBe(1)
  expect(screen.getByTestId('box').style.translate).toMatch(/^40px( 0px)?$/)
})
