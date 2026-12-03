# The map fills the window; panels don't hide provinces (design)

A small change from the Phase 4c play-test (developer, 2026-12-03). Branch `phase-4/camera-panels`.

## Why

- Zoomed all the way out, the map sits in the middle of the window with black bars on the sides. It looks
  unfinished.
- The province panel (left, 280 px) opens when you click a province, and side panels (right, 360 px; the
  wiki 760 px) open over the map. The camera stops at the map's edge, so provinces at the map's left or
  right edge stay under a panel and can't be scrolled into view.

## Goals

1. **The furthest zoom fills the window.** The minimum zoom becomes the zoom at which the map covers the
   whole map view: `max(viewWidth / mapWidth, viewHeight / mapHeight)` instead of today's `min(...)`. On a
   widescreen window the map spans the full width and scrolls a little up and down. No black bars, at any
   window shape.
2. **Panels stay over the map, but the map can scroll out from under them** (option B, the developer's
   pick over pushing the map aside). While a panel is open, the camera's limit on that side moves to the
   panel's inner edge: the map's edge may scroll as far as the panel's edge, so every province can be
   brought into the uncovered part of the window. What shows behind the panel past the map's edge is
   hidden by the panel.
3. **A click never hides its own province.** When a click opens the province panel over the point that was
   clicked, the camera slides just far enough to put that point a small margin (tuning) to the right of
   the panel. Otherwise the camera doesn't move when a panel opens.
4. **Closing a panel puts the map back.** If the map's edge was scrolled into the space a panel covered,
   closing the panel slides the camera back so the map fills the window again.

## Approaches

| Approach | Trade-off | Chosen? |
|---|---|---|
| A: push the map: the map view narrows when a panel opens | Nothing is ever under a panel, but the map slides 280-760 px every time a panel opens or closes | No |
| **B: panels over the map; the camera's limits follow the open panels** | Moves only when needed (a click under the panel, a close that would show the edge); the map still draws behind panels | **Yes** (developer, 2026-12-03) |

## Decided here (Claude's calls)

- **Covered widths are measured** from the panels as drawn (left and right), not hard-coded, so the wiki,
  a narrow window and later panels work without changes. Only left and right: the top and bottom bars are
  outside the map view.
- **The zoom limit ignores panels:** the furthest zoom fills the whole map view, panels or not.
- **Slides are short and eased** (about 0.2 s, tuning), not jumps, so the map doesn't teleport under the
  cursor. Zoom, Home or a window resize during a slide takes over from it; panning during a slide moves the
  slide along with it, so the map never jumps (changed in the final review's fix pass, 2026-12-03).
- **"Click outside the map to close the province panel" goes away** from the wiki and the UI design doc:
  with the map always filling the window there is no outside to click. The panel's close button and Esc
  still close it. The code that handles a click off the map stays.
- The e2e test that clicks outside the map is replaced by one that scrolls a map-edge province out from
  under the open province panel.

## Non-goals

- Keyboard zoom and Home still use the center of the whole map view, not of the uncovered part.
- No change to edge-scrolling, dragging, hover or picking.
- No wrap-around map.

## Docs to update

- [UI and Controls](../../design/17-ui-controls.md): "The map can't be moved or zoomed out past its edges"
  becomes "the furthest zoom fills the window; the map can't move past its edges, except out from under an
  open panel". Drop "Clicking empty space outside the map closes it."
- Wiki: `moving-the-map.md` (the same rule, in player words) and `panels-and-menu.md` (drop "Click outside
  the map to close it"; name the close button and Esc).

## Left to the builder

- How the covered widths reach the camera, and the slide's easing.
- The margin and slide length values (tuning, in `src/input/tuning.ts`).
