// Pixel helpers for tracing the developer's map sketch. One-off tooling for Phase 4c: it's removed once the
// developer approves the map (see the Phase 4 spec), so it's kept simple and is checked by eye, not by tests
// (developer's decision, 2026-12-02).
import { readFileSync, writeFileSync } from 'node:fs'
import { encode } from 'fast-png'
import jpeg from 'jpeg-js'

export interface Gray {
  width: number
  height: number
  /** 0 (black) to 255 (white), row by row. */
  data: Uint8Array
}

export function readJpegGray(path: string): Gray {
  const img = jpeg.decode(readFileSync(path), { useTArray: true, formatAsRGBA: true })
  const data = new Uint8Array(img.width * img.height)
  for (let i = 0; i < data.length; i++) {
    data[i] = Math.round((img.data[i * 4]! + img.data[i * 4 + 1]! + img.data[i * 4 + 2]!) / 3)
  }
  return { width: img.width, height: img.height, data }
}

export type Rect = readonly [x0: number, y0: number, x1: number, y1: number]
export type Polyline = readonly (readonly [number, number])[]

/** Ink pixels (darker than `threshold`), outside the `ignore` rectangles. */
export function inkMask(gray: Gray, threshold: number, ignore: readonly Rect[]): Uint8Array {
  const { width, height, data } = gray
  const ink = new Uint8Array(width * height)
  for (let i = 0; i < ink.length; i++) ink[i] = data[i]! < threshold ? 1 : 0
  for (const [x0, y0, x1, y1] of ignore) {
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) ink[y * width + x] = 0
    }
  }
  return ink
}

/** Keeps only 8-connected ink strokes whose bounding box is at least `minLength` long on some side. */
export function longStrokes(
  ink: Uint8Array,
  width: number,
  height: number,
  minLength: number,
): Uint8Array {
  const seen = new Uint8Array(ink.length)
  const keep = new Uint8Array(ink.length)
  const stack = new Int32Array(ink.length)
  const members: number[] = []
  for (let s = 0; s < ink.length; s++) {
    if (!ink[s] || seen[s]) continue
    let top = 0
    let minX = width
    let maxX = 0
    let minY = height
    let maxY = 0
    members.length = 0
    stack[top++] = s
    seen[s] = 1
    while (top) {
      const i = stack[--top]!
      members.push(i)
      const x = i % width
      const y = (i / width) | 0
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
          const j = ny * width + nx
          if (ink[j] && !seen[j]) {
            seen[j] = 1
            stack[top++] = j
          }
        }
      }
    }
    if (Math.max(maxX - minX, maxY - minY) >= minLength) for (const i of members) keep[i] = 1
  }
  return keep
}

/** Draws a polyline into a mask, `thickness` pixels wide. */
export function drawPolyline(
  mask: Uint8Array,
  width: number,
  height: number,
  line: Polyline,
  thickness = 3,
): void {
  const r = thickness / 2
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, ay] = line[k]!
    const [bx, by] = line[k + 1]!
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)))
    for (let s = 0; s <= steps; s++) {
      const cx = ax + ((bx - ax) * s) / steps
      const cy = ay + ((by - ay) * s) / steps
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
        for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
          if (x >= 0 && y >= 0 && x < width && y < height && Math.hypot(x - cx, y - cy) <= r) {
            mask[y * width + x] = 1
          }
        }
      }
    }
  }
}

/** Grows a mask by `radius` pixels in every direction. */
export function dilate(
  mask: Uint8Array,
  width: number,
  height: number,
  radius: number,
): Uint8Array {
  const out = new Uint8Array(mask.length)
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue
    const x = i % width
    const y = (i / width) | 0
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const nx = x + dx
        const ny = y + dy
        if (
          nx >= 0 &&
          ny >= 0 &&
          nx < width &&
          ny < height &&
          dx * dx + dy * dy <= radius * radius
        ) {
          out[ny * width + nx] = 1
        }
      }
    }
  }
  return out
}

/** Every 4-connected area of non-wall pixels: an area number per pixel (-1 on walls) and each area's size. */
export function areas(
  wall: Uint8Array,
  width: number,
  height: number,
): { area: Int32Array; sizes: number[] } {
  const area = new Int32Array(wall.length).fill(-1)
  const sizes: number[] = []
  const stack = new Int32Array(wall.length)
  for (let s = 0; s < wall.length; s++) {
    if (wall[s] || area[s]! >= 0) continue
    const n = sizes.length
    let top = 0
    let size = 0
    stack[top++] = s
    area[s] = n
    while (top) {
      const i = stack[--top]!
      size++
      const x = i % width
      const y = (i / width) | 0
      const around = [
        x > 0 ? i - 1 : -1,
        x < width - 1 ? i + 1 : -1,
        y > 0 ? i - width : -1,
        y < height - 1 ? i + width : -1,
      ]
      for (const j of around) {
        if (j < 0 || wall[j] || area[j]! >= 0) continue
        area[j] = n
        stack[top++] = j
      }
    }
    sizes.push(size)
  }
  return { area, sizes }
}

/** An RGB image to write as PNG. */
export class Canvas {
  readonly rgb: Uint8Array
  constructor(
    readonly width: number,
    readonly height: number,
    background = 0xffffff,
  ) {
    this.rgb = new Uint8Array(width * height * 3)
    for (let i = 0; i < width * height; i++) this.setIndex(i, background)
  }
  setIndex(i: number, color: number): void {
    this.rgb[i * 3] = color >> 16
    this.rgb[i * 3 + 1] = (color >> 8) & 0xff
    this.rgb[i * 3 + 2] = color & 0xff
  }
  set(x: number, y: number, color: number): void {
    if (x >= 0 && y >= 0 && x < this.width && y < this.height)
      this.setIndex(y * this.width + x, color)
  }
  save(path: string): void {
    writeFileSync(
      path,
      encode({ width: this.width, height: this.height, data: this.rgb, channels: 3, depth: 8 }),
    )
  }
}

/** A labelled point inside an area of the sketch. Labels are numbered from 1. */
export interface Seed {
  x: number
  y: number
  label: number
}

/**
 * Grows every seed's label outward at the same speed (4-connected), through anything but walls; then lets
 * the labels grow over the walls too, so every pixel ends up labelled. Where a wall has a gap, the labels on
 * either side meet in the gap instead of one flooding the other. Pixels no seed can reach stay 0.
 */
export function growSeeds(
  wall: Uint8Array,
  width: number,
  height: number,
  seeds: readonly Seed[],
): Uint16Array {
  const labels = new Uint16Array(wall.length)
  let queue: number[] = []
  for (const s of seeds) {
    // A seed placed on a line moves to the nearest pixel clear of it.
    let i = -1
    for (let r = 0; r <= 20 && i < 0; r++) {
      for (let dy = -r; dy <= r && i < 0; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = Math.round(s.x) + dx
          const y = Math.round(s.y) + dy
          if (x >= 0 && y >= 0 && x < width && y < height && !wall[y * width + x]) {
            i = y * width + x
            break
          }
        }
      }
    }
    if (i < 0)
      throw new Error(`Seed for label ${s.label} at (${s.x}, ${s.y}) is deep inside a wall`)
    if (labels[i] && labels[i] !== s.label)
      throw new Error(`Two seeds share pixel (${s.x}, ${s.y})`)
    labels[i] = s.label
    queue.push(i)
  }
  const grow = (passWalls: boolean) => {
    while (queue.length) {
      const next: number[] = []
      for (const i of queue) {
        const x = i % width
        const around = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]
        for (const j of around) {
          if (j < 0 || j >= wall.length || labels[j]) continue
          if (wall[j] && !passWalls) continue
          labels[j] = labels[i]!
          next.push(j)
        }
      }
      queue = next
    }
  }
  grow(false)
  queue = []
  for (let i = 0; i < labels.length; i++) if (labels[i]) queue.push(i)
  grow(true)
  return labels
}
