import {
  BASE_POSTER_HEIGHT,
  MAX_CONTENT_WIDTH,
  MAX_POSTER_HEIGHT,
  MIN_POSTER_HEIGHT,
  PAGE_PADDING,
  paywallLayout,
  type PaywallLayout,
  type Window
} from './layout'

/**
 * The paywall, on every rectangle it can be handed.
 *
 * The layout was a list of constants written for one tall phone. These tests
 * hand the function **every window the app can plausibly be given** — every
 * iPhone from the SE's 320 points through the 13-inch iPad Pro, the iPads in
 * both orientations, the Androids people actually install this on, split-
 * screen slivers, and a few rectangles nobody owns — and assert the *shape*
 * of the answer, not a table of numbers:
 *
 * - the column fits inside the page margins, everywhere, always;
 * - the photograph stays inside its clamp band and inside the viewport;
 * - a device's class is what its short side says it is;
 * - turning a device sideways never grows the photograph;
 * - the answer depends on the window alone (a function, not a memory).
 */

const COMPACT: ReadonlyArray<{ name: string; w: number; h: number }> = [
  { name: 'iPhone SE 1st (small Androids of this size)', w: 320, h: 568 },
  { name: 'Android small', w: 320, h: 480 }
]

const PHONES: ReadonlyArray<{ name: string; w: number; h: number }> = [
  { name: 'Android mid', w: 360, h: 640 },
  { name: 'Android Pixel', w: 412, h: 915 },
  { name: 'iPhone 8 / SE 2nd / 3rd', w: 375, h: 667 },
  { name: 'iPhone 8 Plus', w: 414, h: 736 },
  { name: 'iPhone X / 11 Pro', w: 375, h: 812 },
  { name: 'iPhone 12–16', w: 390, h: 844 },
  { name: 'iPhone 14/15/16 Pro Max', w: 430, h: 932 }
]

const TABLETS: ReadonlyArray<{ name: string; w: number; h: number }> = [
  { name: 'iPad mini', w: 744, h: 1133 },
  { name: 'iPad Air', w: 820, h: 1180 },
  { name: 'iPad Pro 11"', w: 834, h: 1194 },
  { name: 'iPad Pro 13"', w: 1024, h: 1366 }
]

const EVERY_DEVICE: ReadonlyArray<Window> = [
  ...COMPACT.map(({ w, h }) => ({ width: w, height: h })),
  ...COMPACT.map(({ w, h }) => ({ width: h, height: w })),
  ...PHONES.map(({ w, h }) => ({ width: w, height: h })),
  ...PHONES.map(({ w, h }) => ({ width: h, height: w })),
  ...TABLETS.map(({ w, h }) => ({ width: w, height: h })),
  ...TABLETS.map(({ w, h }) => ({ width: h, height: w })),
  { width: 500, height: 500 }, // split-screen-ish square
  { width: 600, height: 300 }, // landscape sliver
  { width: 200, height: 200 }, // a rectangle nobody owns
  { width: 5000, height: 5000 } // a rectangle nobody owns, the other way
]

describe('the column', () => {
  it('always fits inside the page margins', () => {
    for (const window of EVERY_DEVICE) {
      const layout = paywallLayout(window)
      expect(layout.contentWidth).toBeLessThanOrEqual(window.width - 2 * PAGE_PADDING)
    }
  })

  it('always leaves a column a person can read', () => {
    for (const window of EVERY_DEVICE) {
      const layout = paywallLayout(window)
      expect(layout.contentWidth).toBeGreaterThan(150)
    }
  })

  it('is capped on wide surfaces, so a tablet reads as a column', () => {
    for (const { w, h } of TABLETS) {
      for (const window of [
        { width: w, height: h },
        { width: h, height: w }
      ]) {
        expect(paywallLayout(window).contentWidth).toBe(MAX_CONTENT_WIDTH)
      }
    }
  })

  it('fills a portrait phone edge to edge inside the margins, compact ones included', () => {
    for (const { w, h } of [...COMPACT, ...PHONES]) {
      expect(paywallLayout({ width: w, height: h }).contentWidth).toBe(
        w - 2 * PAGE_PADDING
      )
    }
  })

  it('caps a phone turned sideways, like any wide surface', () => {
    for (const { w, h } of [...COMPACT, ...PHONES]) {
      expect(paywallLayout({ width: h, height: w }).contentWidth).toBeLessThanOrEqual(
        MAX_CONTENT_WIDTH
      )
    }
  })
})

describe('the photograph', () => {
  it('stays inside its clamp band, on every device', () => {
    for (const window of EVERY_DEVICE) {
      const { posterHeight } = paywallLayout(window)
      expect(posterHeight).toBeGreaterThanOrEqual(MIN_POSTER_HEIGHT)
      expect(posterHeight).toBeLessThanOrEqual(MAX_POSTER_HEIGHT)
    }
  })

  it('never takes more than a third of the viewport, unless the clamp floor says otherwise', () => {
    for (const window of EVERY_DEVICE) {
      const { posterHeight } = paywallLayout(window)
      const byViewport = Math.floor(window.height * 0.3)
      expect(posterHeight).toBeLessThanOrEqual(Math.max(MIN_POSTER_HEIGHT, byViewport))
    }
  })

  it('is smaller on a compact phone than the base it was written for', () => {
    const base = paywallLayout({ width: 390, height: 844 }).posterHeight
    for (const { w, h } of COMPACT) {
      expect(paywallLayout({ width: w, height: h }).posterHeight).toBeLessThan(base)
    }
  })

  it('is answered compactly for every listed compact device, both orientations', () => {
    for (const { w, h } of COMPACT) {
      expect(paywallLayout({ width: w, height: h }).deviceClass).toBe('phone-compact')
      expect(paywallLayout({ width: h, height: w }).deviceClass).toBe('phone-compact')
    }
  })

  it('never grows when the device turns sideways', () => {
    for (const { w, h } of [...COMPACT, ...PHONES, ...TABLETS]) {
      const portrait = paywallLayout({ width: w, height: h })
      const landscape = paywallLayout({ width: h, height: w })
      expect(landscape.posterHeight).toBeLessThanOrEqual(portrait.posterHeight)
    }
  })

  it('on the tall phone it was written for, it is the base height', () => {
    expect(paywallLayout({ width: 390, height: 844 }).posterHeight).toBe(BASE_POSTER_HEIGHT)
  })
})

describe('the device class', () => {
  it('is what the short side says: 600 up is a tablet', () => {
    expect(paywallLayout({ width: 744, height: 1133 }).deviceClass).toBe('tablet')
    expect(paywallLayout({ width: 1133, height: 744 }).deviceClass).toBe('tablet')
    expect(paywallLayout({ width: 599, height: 1200 }).deviceClass).not.toBe('tablet')
    expect(paywallLayout({ width: 1200, height: 599 }).deviceClass).not.toBe('tablet')
  })

  it('under 360 points of short side is compact, whatever the orientation', () => {
    expect(paywallLayout({ width: 320, height: 568 }).deviceClass).toBe('phone-compact')
    expect(paywallLayout({ width: 568, height: 320 }).deviceClass).toBe('phone-compact')
    expect(paywallLayout({ width: 359, height: 700 }).deviceClass).toBe('phone-compact')
    expect(paywallLayout({ width: 360, height: 700 }).deviceClass).toBe('phone')
  })

  it('names every listed phone a phone and every listed tablet a tablet', () => {
    for (const { w, h } of PHONES) {
      expect(paywallLayout({ width: w, height: h }).deviceClass).toBe('phone')
    }
    for (const { w, h } of TABLETS) {
      expect(paywallLayout({ width: w, height: h }).deviceClass).toBe('tablet')
    }
  })
})

describe('landscape', () => {
  it('is answered for every device', () => {
    for (const { w, h } of [...COMPACT, ...PHONES, ...TABLETS]) {
      expect(paywallLayout({ width: w, height: h }).landscape).toBe(false)
      expect(paywallLayout({ width: h, height: w }).landscape).toBe(true)
    }
  })
})

describe('the function itself', () => {
  it('answers the same question with the same answer', () => {
    const window: Window = { width: 414, height: 896 }
    const first: PaywallLayout = paywallLayout(window)
    expect(paywallLayout(window)).toEqual(first)
  })

  it('survives degenerate windows without throwing and inside every clamp', () => {
    for (const window of [
      { width: 0, height: 0 },
      { width: -100, height: 50 },
      { width: 1, height: 1 },
      { width: Number.MAX_SAFE_INTEGER, height: 10 }
    ]) {
      const layout = paywallLayout(window)
      expect(layout.posterHeight).toBeGreaterThanOrEqual(MIN_POSTER_HEIGHT)
      expect(layout.posterHeight).toBeLessThanOrEqual(MAX_POSTER_HEIGHT)
      expect(layout.contentWidth).toBeGreaterThan(0)
    }
  })
})
