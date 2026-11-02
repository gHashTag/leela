import { SPACE } from '../../theme'

/**
 * What this page looks like, as a function of the window it is drawn in.
 *
 * The screen was built for one rectangle — a tall phone held upright — and
 * every number in it was a constant. On a tablet the column ran edge to edge,
 * a line of small print seventy centimetres wide; in landscape the photograph
 * ate two thirds of the viewport; on a320-point Android the poster took a
 * third of the screen before any words. Nothing here was wrong on the device
 * it was written on, which is exactly why the numbers moved out of the styles
 * into one function a test matrix can exhaust.
 *
 * Pure, and every value clamped: a device nobody owns must still get numbers
 * a page can be drawn with.
 */

/** The page's side margin — the shared ladder's, not this screen's. */
export const PAGE_PADDING = SPACE.md

/** The widest the reading column may ever run, on any surface. */
export const MAX_CONTENT_WIDTH = 560

/** The photograph's height, clamped to this band everywhere. */
export const MIN_POSTER_HEIGHT = 120
export const BASE_POSTER_HEIGHT = 220
export const MAX_POSTER_HEIGHT = 240

export type DeviceClass = 'phone-compact' | 'phone' | 'tablet'

export interface Window {
  width: number
  height: number
}

export interface PaywallLayout {
  /** `tablet` from a 600-point short edge on; Apple's own breakpoint. */
  deviceClass: DeviceClass
  landscape: boolean
  /** The widest the column may run, in points — already inside the margins. */
  contentWidth: number
  /** The photograph's height, in points — already inside the viewport. */
  posterHeight: number
}

/**
 * How the paywall lays itself out on one window.
 *
 * - The **column** is capped at `MAX_CONTENT_WIDTH` and centred: on a phone it
 *   still fills the screen (the cap exceeds it), on a tablet it reads as a
 *   column instead of a banner.
 * - The **poster** never takes more than 30% of the viewport's short side, so
 *   landscape and split-screen leave room for the words that follow it.
 */
export const paywallLayout = (window: Window): PaywallLayout => {
  const width = Math.max(0, Math.floor(window.width))
  const height = Math.max(0, Math.floor(window.height))
  const shortSide = Math.min(width, height)
  const landscape = width > height

  const deviceClass: DeviceClass =
    shortSide >= 600 ? 'tablet' : shortSide < 360 ? 'phone-compact' : 'phone'

  const inner = Math.max(1, width - 2 * PAGE_PADDING)
  const contentWidth = Math.min(MAX_CONTENT_WIDTH, inner)

  const byWidth = Math.min(BASE_POSTER_HEIGHT, Math.floor(inner * 0.9))
  const byHeight = Math.floor(height * 0.3)
  const posterHeight = Math.min(
    MAX_POSTER_HEIGHT,
    Math.max(MIN_POSTER_HEIGHT, Math.min(byWidth, byHeight))
  )

  return { deviceClass, landscape, contentWidth, posterHeight }
}
