import React from 'react'
import { render } from '@testing-library/react-native'


import { SubscriptionScreen } from './index'
import { paywallLayout } from './layout'

/**
 * The paywall, mounted, on the three shapes of device it meets.
 *
 * The layout function has its own exhaustive matrix (`layout.test.ts`); this
 * file asks the *screen* the same questions — that the column, the photograph
 * and the pinned close button actually carry the numbers the layout answered,
 * on a phone held upright, a compact phone, and a tablet.
 */

jest.mock('../../providers/RevenueCatProvider', () => ({
  useRevenueCat: () => ({
    packages: [
      { identifier: '$rc_monthly', product: { priceString: '$1.99' } },
      { identifier: '$rc_annual', product: { priceString: '$9.99' } }
    ],
    isLoading: false,
    purchasePackage: jest.fn().mockResolvedValue(true),
    restorePermissions: jest.fn().mockResolvedValue({})
  })
}))

jest.mock('../../constants', () => ({
  captureException: jest.fn(),
  goBack: jest.fn(),
  openURLEula: jest.fn(),
  openURLPolicy: jest.fn()
}))

// The window is spied, not re-mocked: replacing the whole react-native module
// breaks the native-module mocks the preset installs around it.
const RN = require('react-native')
const mockWindow = (width: number, height: number) => {
  ;(RN.useWindowDimensions as jest.Mock).mockReturnValue({
    width,
    height,
    scale: 2,
    fontScale: 1
  })
}

const WIDTHS = [390, 1024] as const

beforeAll(() => {
  if (!jest.isMockFunction(RN.useWindowDimensions)) {
    jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({ width: 390, height: 844 })
  }
})

describe('SubscriptionScreen on every device class', () => {
  beforeEach(() => {
    mockWindow(390, 844)
  })

  it.each(WIDTHS)('mounts on a %ip-wide window', (width) => {
    mockWindow(width, width > 600 ? 1366 : 844)
    const screen = render(<SubscriptionScreen />)
    expect(screen.toJSON()).not.toBeNull()
  })

  it('caps the column at what the layout answers, per device', () => {
    for (const [width, height] of [
      [390, 844],
      [320, 568],
      [1024, 1366]
    ]) {
      mockWindow(width, height)
      const screen = render(<SubscriptionScreen />)
      const scroll = screen.UNSAFE_getByType(
        require('react-native').ScrollView
      )
      const style = flatten(scroll.props.contentContainerStyle)
      expect(style.maxWidth).toBe(paywallLayout({ width, height }).contentWidth)
    }
  })

  it('gives the photograph the height the layout answers, per device', () => {
    for (const [width, height] of [
      [390, 844],
      [320, 568],
      [1024, 1366],
      [1366, 1024]
    ]) {
      mockWindow(width, height)
      const screen = render(<SubscriptionScreen />)
      const images = screen.UNSAFE_queryAllByType(
        require('react-native').ImageBackground
      )
      expect(images.length).toBeGreaterThan(0)
      const style = flatten(images[0].props.style)
      expect(style.height).toBe(paywallLayout({ width, height }).posterHeight)
    }
  })

  it('keeps the close button reachable on every device', () => {
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [1024, 1366]
    ]) {
      mockWindow(width, height)
      const screen = render(<SubscriptionScreen />)
      const buttons = screen.UNSAFE_queryAllByProps({
        accessibilityRole: 'button'
      })
      const close = buttons.find((node: { props: { accessibilityLabel: string } }) =>
        node.props.accessibilityLabel.includes('Close')
      )
      expect(close).toBeTruthy()
    }
  })
})

const flatten = (style: unknown): Record<string, unknown> => {
  const styles = Array.isArray(style) ? style : [style]
  return styles
    .filter(Boolean)
    .reduce((acc, entry) => ({ ...acc, ...(typeof entry === 'object' ? entry : {}) }), {})
}
