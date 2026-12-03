// Every map-navigation tuning value, in one place. See the Phase 1 spec's camera table.

/** Closest zoom, in screen pixels per world unit. */
export const MAX_ZOOM = 4
/** Zoom multiplier for one wheel notch or one tap of a zoom key. */
export const ZOOM_STEP = 1.15
/** Keyboard and edge-scroll pan speed, in screen pixels per second. */
export const PAN_SPEED = 900
/** Edge-scrolling starts when the cursor is this many pixels from a window edge. */
export const EDGE_MARGIN = 12
/** How long a zoom key must be held, in seconds, before zooming continues smoothly. */
export const ZOOM_HOLD_DELAY = 0.25
/** Zoom multiplier per second while a zoom key is held. */
export const ZOOM_HOLD_RATE = 2
/** How far, in pixels, the middle or right button must move before it counts as a drag. */
export const DRAG_THRESHOLD = 4
/** Wheel delta, in pixels, that counts as one notch. */
export const WHEEL_PIXELS_PER_NOTCH = 100
/** Longest frame, in seconds, that movement uses, so a stall doesn't make the map jump. */
export const MAX_FRAME_SECONDS = 0.1
/** How long the map takes, in seconds, to slide clear of an opening panel or back when one closes. */
export const SLIDE_SECONDS = 0.2
/** How far right of the province panel, in screen pixels, a clicked point lands when the panel would hide it. */
export const REVEAL_MARGIN = 48
