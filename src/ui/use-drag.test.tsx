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

// The map area is 400 × 300 at the window's corner; the handle starts at (100, 100), 50 × 20.
const rect = (left: number, top: number, width: number, height: number) =>
  ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
  }) as DOMRect
function renderInArea() {
  render(
    <div data-testid="area" data-drag-area>
      <Box />
    </div>,
  )
  screen.getByTestId('area').getBoundingClientRect = () => rect(0, 0, 400, 300)
  screen.getByTestId('handle').getBoundingClientRect = () => rect(100, 100, 50, 20)
}

test('the handle stays inside its drag area, so nothing is dragged out of reach', () => {
  renderInArea()
  drag(screen.getByTestId('handle'), 900, 900)
  expect(screen.getByTestId('box').style.translate).toBe('250px 180px')
  cleanup()
  renderInArea()
  drag(screen.getByTestId('handle'), -900, -900)
  expect(screen.getByTestId('box').style.translate).toBe('-100px -100px')
})
