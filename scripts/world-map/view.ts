// Shows part of a sketch sheet at full size with its extracted strokes in red and a numbered grid, to read
// coordinates for the trace's seeds and hand-drawn borders.
// Run: pnpm exec tsx scripts/world-map/view.ts <sheet-id> <x0> <y0> <width> <height> <out.png> [labelled.png]
import { readFileSync } from 'node:fs'
import { decode } from 'fast-png'
import { SHEETS } from './sheets'
import { Canvas, dilate, inkMask, longStrokes, readJpegGray } from './raster'

const DIGITS: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '001', '001', '001'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
}

function text(c: Canvas, x: number, y: number, s: string, color: number, scale = 3) {
  ;[...s].forEach((ch, k) => {
    DIGITS[ch]?.forEach((row, ry) =>
      [...row].forEach((bit, rx) => {
        if (bit !== '1') return
        for (let dy = 0; dy < scale; dy++)
          for (let dx = 0; dx < scale; dx++)
            c.set(x + (k * 4 + rx) * scale + dx, y + ry * scale + dy, color)
      }),
    )
  })
}

const [id, x0s, y0s, ws, hs, out, labelled] = process.argv.slice(2)
const sheet = SHEETS.find((s) => s.id === id)!
const gray = readJpegGray(sheet.photo)
const [x0, y0, w, h] = [x0s, y0s, ws, hs].map(Number) as [number, number, number, number]
const joined = dilate(
  inkMask(gray, sheet.threshold, sheet.ignore),
  gray.width,
  gray.height,
  sheet.join,
)
const strokes = longStrokes(joined, gray.width, gray.height, sheet.minStroke)
const overlay = labelled ? decode(readFileSync(labelled)) : null
const c = new Canvas(w, h)
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    const gx = x0 + x
    const gy = y0 + y
    if (gx >= gray.width || gy >= gray.height) continue
    const i = gy * gray.width + gx
    const v = gray.data[i]!
    let color = v * 65793
    if (overlay) {
      const o = (gy * overlay.width + gx) * overlay.channels
      const mix = (k: number) => Math.round((overlay.data[o + k]! + v) / 2)
      color = (mix(0) << 16) | (mix(1) << 8) | mix(2)
    }
    if (strokes[i] && v > 120) color = 0xff8080
    if (gx % 50 === 0 || gy % 50 === 0)
      color = gx % 100 === 0 || gy % 100 === 0 ? 0x0066ff : 0x99ccff
    c.set(x, y, color)
  }
}
for (let gx = Math.ceil(x0 / 100) * 100; gx < x0 + w; gx += 100)
  text(c, gx - x0 + 3, 3, String(gx), 0xcc0000)
for (let gy = Math.ceil(y0 / 100) * 100; gy < y0 + h; gy += 100)
  text(c, 3, gy - y0 + 3, String(gy), 0xcc0000)
c.save(out!)
