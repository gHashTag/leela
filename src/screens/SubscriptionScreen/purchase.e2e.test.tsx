import React from 'react'
import { Alert } from 'react-native'
import { render, waitFor } from '@testing-library/react-native'
import Purchases from 'react-native-purchases'

import { goBack } from '../../constants'
import { RevenueCatProvider } from '../../providers/RevenueCatProvider'
import { SubscriptionScreen } from './index'
import { goBack } from '../../constants'

/**
 * The purchase chain, end to end inside the app: a player taps **Buy Pro**,
 * the screen calls the provider, the provider calls the RevenueCat SDK, and
 * what the SDK answers decides what the player sees.
 *
 * `react-native-purchases` is the manual mock in `__mocks__/` — the same
 * module the SDK talks to in production, with its answers scripted here. The
 * provider is the real one: this file exercises the chain, not a stand-in for
 * it, so a rename on either side of the seam fails these tests before it
 * fails a paying player.
 */

jest.mock('../../constants', () => ({
  captureException: jest.fn(),
  goBack: jest.fn(),
  openURLEula: jest.fn(),
  openURLPolicy: jest.fn()
}))

jest.mock('@env', () => ({
  APPLE: 'appl_test_key',
  GOOGLE: 'goog_test_key'
}))

const monthly = {
  identifier: '$rc_monthly',
  product: { priceString: '$2.99' }
}

const renderPaywall = () =>
  render(
    <RevenueCatProvider>
      <SubscriptionScreen />
    </RevenueCatProvider>
  )

const buyButton = (screen: ReturnType<typeof renderPaywall>) =>
  screen.UNSAFE_queryAllByProps({ accessibilityRole: 'button' }).find(
    (node: { props: { accessibilityLabel: string } }) =>
      node.props.accessibilityLabel === 'Buy Pro'
  )

const OFFERING_PACKAGES = [
  {
    identifier: '$rc_monthly',
    packageType: 'MONTHLY',
    product: { priceString: '$2.99' }
  },
  {
    identifier: '$rc_annual',
    packageType: 'ANNUAL',
    product: { priceString: '$19.99' }
  }
]

beforeEach(() => {
  ;(Purchases.getOfferings as jest.Mock).mockResolvedValue({
    current: { availablePackages: OFFERING_PACKAGES },
    all: {}
  })
  ;(Purchases.purchasePackage as jest.Mock).mockClear()
  ;(Purchases.configure as jest.Mock).mockClear()
  ;(goBack as jest.Mock).mockClear()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('tapping Buy Pro', () => {
  it('reaches the RevenueCat SDK with the selected package', async () => {
    const screen = renderPaywall()
    await waitFor(() => expect(buyButton(screen)).toBeTruthy())
    ;(Purchases.purchasePackage as jest.Mock).mockResolvedValueOnce({})

    screen.UNSAFE_queryByProps({ accessibilityLabel: 'Buy Pro' })
    await waitFor(() => {
      buyButton(screen)!.props.onPress()
    })
    await waitFor(() => {
      expect(Purchases.purchasePackage).toHaveBeenCalledTimes(1)
      expect(Purchases.purchasePackage).toHaveBeenCalledWith(
        expect.objectContaining({ identifier: '$rc_monthly' })
      )
    })
    // A purchase that landed closes the paywall.
    await waitFor(() => expect(goBack).toHaveBeenCalledTimes(1))
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it('shows the error and keeps the paywall open when the SDK refuses', async () => {
    const screen = renderPaywall()
    await waitFor(() => expect(buyButton(screen)).toBeTruthy())
    ;(Purchases.purchasePackage as jest.Mock).mockRejectedValueOnce(
      new Error('Product not available')
    )

    await waitFor(() => {
      buyButton(screen)!.props.onPress()
    })
    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledTimes(1)
      const [title, message] = (Alert.alert as jest.Mock).mock.calls[0]
      expect(title).toBe('Error')
      expect(message).toContain('Product not available')
    })
    // A failed purchase must not read as a success: the paywall stays.
    expect(goBack).not.toHaveBeenCalled()
  })

  it('stays open when the player cancels', async () => {
    const screen = renderPaywall()
    await waitFor(() => expect(buyButton(screen)).toBeTruthy())
    ;(Purchases.purchasePackage as jest.Mock).mockRejectedValueOnce({
      userCancelled: true
    })

    await waitFor(() => {
      buyButton(screen)!.props.onPress()
    })
    // Cancellation is not an error: no alert, and no closing either.
    await waitFor(() => expect(Alert.alert).not.toHaveBeenCalled())
    expect(goBack).not.toHaveBeenCalled()
  })
})
