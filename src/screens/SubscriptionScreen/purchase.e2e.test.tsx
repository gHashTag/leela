import React from 'react'
import { Alert } from 'react-native'
import { act, render, waitFor } from '@testing-library/react-native'
import Purchases, { PURCHASES_ERROR_CODE } from 'react-native-purchases'

import { captureException, goBack } from '../../constants'
import { RevenueCatProvider } from '../../providers/RevenueCatProvider'
import { SubscriptionScreen } from './index'
import { captureException, goBack } from '../../constants'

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

// One press, once. `waitFor` would re-run an onPress repeatedly and consume
// the scripted SDK answers out of order.
const press = async (node: { props: { onPress: () => void } }) => {
  await act(async () => {
    node.props.onPress()
  })
}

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

// The two customer facts every test needs to set: what the SDK answered,
// and whether the `pro plan` entitlement is active in the customer that the
// provider re-reads afterwards.
const proCustomer = {
  customerInfo: {
    entitlements: { active: { 'pro plan': { identifier: 'pro plan' } } }
  }
}
const bareCustomer = {
  customerInfo: { entitlements: { active: {} } }
}
const withEntitlement = (info: Record<string, unknown>) => ({
  ...info,
  entitlements: {
    ...(info.customerInfo as Record<string, unknown> | undefined)?.entitlements,
    active: { 'pro plan': { identifier: 'pro plan' } }
  }
})

beforeEach(() => {
  ;(Purchases.getOfferings as jest.Mock).mockResolvedValue({
    current: { availablePackages: OFFERING_PACKAGES },
    all: {}
  })
  ;(Purchases.getCustomerInfo as jest.Mock).mockReset()
  ;(Purchases.getCustomerInfo as jest.Mock).mockResolvedValue(proCustomer.customerInfo)
  ;(Purchases.purchasePackage as jest.Mock).mockReset()
  ;(Purchases.purchasePackage as jest.Mock).mockResolvedValue({})
  ;(Purchases.syncPurchases as jest.Mock).mockClear()
  ;(Purchases.configure as jest.Mock).mockClear()
  ;(goBack as jest.Mock).mockClear()
  ;(captureException as jest.Mock).mockClear()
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
    ;(Purchases.getCustomerInfo as jest.Mock).mockResolvedValueOnce(proCustomer.customerInfo)

    screen.UNSAFE_queryByProps({ accessibilityLabel: 'Buy Pro' })
    await press(buyButton(screen)!)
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

    await press(buyButton(screen)!)
    // Cancellation is not an error: no alert, and no closing either.
    await act(async () => {})
    expect(Alert.alert).not.toHaveBeenCalled()
    expect(goBack).not.toHaveBeenCalled()
  })
})

describe('the order', () => {
  it('renders the available packages and arms the button', async () => {
    const screen = renderPaywall()
    await waitFor(() => expect(Purchases.getOfferings).toHaveBeenCalled())
    await waitFor(() => {
      const labels = screen
        .UNSAFE_queryAllByProps({ accessibilityRole: 'radio' })
        .map((node: { props: { accessibilityLabel?: string } }) =>
          String(node.props.accessibilityLabel)
        )
      for (const pack of OFFERING_PACKAGES) {
        expect(labels.some((label) => label.includes(pack.product.priceString))).toBe(
          true
        )
      }
      const buy = buyButton(screen)
      expect(buy).toBeTruthy()
      expect(buy!.props.disabled).toBeFalsy()
    })
  })

  it('grants access only after the entitlement is active', async () => {
    const screen = renderPaywall()
    await waitFor(() => expect(buyButton(screen)).toBeTruthy())
    // The SDK accepted, but the backend has not turned it into entitlements.
    ;(Purchases.purchasePackage as jest.Mock).mockResolvedValueOnce({})
    ;(Purchases.getCustomerInfo as jest.Mock).mockResolvedValueOnce(
      bareCustomer.customerInfo
    )

    await press(buyButton(screen)!)
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledTimes(1))
    expect(String((Alert.alert as jest.Mock).mock.calls[0][1])).toContain(
      'processed'
    )
    expect(goBack).not.toHaveBeenCalled()
  })

  it('treats an already-purchased product as possession, not failure', async () => {
    const screen = renderPaywall()
    await waitFor(() => expect(buyButton(screen)).toBeTruthy())
    ;(Purchases.purchasePackage as jest.Mock).mockRejectedValueOnce({
      code: PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR
    })
    ;(Purchases.getCustomerInfo as jest.Mock).mockResolvedValueOnce(
      proCustomer.customerInfo
    )

    await press(buyButton(screen)!)
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledTimes(1))
    expect(String((Alert.alert as jest.Mock).mock.calls[0][0])).toContain(
      'already have Pro'
    )
    expect(goBack).toHaveBeenCalledTimes(1)
    expect(captureException).not.toHaveBeenCalled()
  })

  it('restore returns Pro to this device and closes the paywall', async () => {
    const screen = renderPaywall()
    await waitFor(() => expect(buyButton(screen)).toBeTruthy())
    ;(Purchases.restorePurchases as jest.Mock).mockResolvedValueOnce(
      withEntitlement(proCustomer)
    )

    const restore = screen.UNSAFE_queryAllByProps({
      accessibilityRole: 'button'
    }).find((node: { props: { accessibilityLabel: string } }) =>
      node.props.accessibilityLabel.includes('Bought')
    )
    expect(restore).toBeTruthy()
    await press(restore!)
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledTimes(1))
    expect(String((Alert.alert as jest.Mock).mock.calls[0][0])).toContain(
      'restored'
    )
    expect(goBack).toHaveBeenCalledTimes(1)
  })

  it('tells the player plainly when restore finds nothing', async () => {
    const screen = renderPaywall()
    await waitFor(() => expect(buyButton(screen)).toBeTruthy())
    ;(Purchases.restorePurchases as jest.Mock).mockResolvedValueOnce(
      bareCustomer
    )

    const restore = screen.UNSAFE_queryAllByProps({
      accessibilityRole: 'button'
    }).find((node: { props: { accessibilityLabel: string } }) =>
      node.props.accessibilityLabel.includes('Bought')
    )
    await press(restore!)
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledTimes(1))
    expect(String((Alert.alert as jest.Mock).mock.calls[0][0])).toContain(
      'No active purchases'
    )
    expect(goBack).not.toHaveBeenCalled()
    expect(captureException).not.toHaveBeenCalled()
  })

  it('names the empty store and offers a retry, instead of a blank page', async () => {
    ;(Purchases.getOfferings as jest.Mock).mockResolvedValue({
      current: null,
      all: {}
    })
    const screen = renderPaywall()
    await waitFor(() => {
      expect(
        screen.UNSAFE_queryAllByProps({ accessibilityLabel: 'Try again' })
          .length
      ).toBeGreaterThan(0)
    })
    // And the retry asks the store again.
    const calls = (Purchases.getOfferings as jest.Mock).mock.calls.length
    await act(async () => {
      screen.UNSAFE_queryAllByProps({ accessibilityLabel: 'Try again' })[0].props.onPress()
    })
    await waitFor(() =>
      expect((Purchases.getOfferings as jest.Mock).mock.calls.length).toBeGreaterThan(calls)
    )
  })

  it('refuses a second tap while a purchase is in flight', async () => {
    const screen = renderPaywall()
    await waitFor(() => expect(buyButton(screen)).toBeTruthy())
    // A purchase that hangs — which is what Apple's sheet looks like from
    // inside while it is up.
    let release: (value?: unknown) => void = () => {}
    ;(Purchases.purchasePackage as jest.Mock).mockImplementationOnce(
      () => new Promise((resolve) => { release = resolve })
    )

    const button = buyButton(screen)!
    await press(button)
    // The first tap is in flight: the button is dimmed and refused, and a
    // second tap on it reaches nothing.
    await waitFor(() => expect(button.props.disabled).toBe(true))
    const calls = (Purchases.purchasePackage as jest.Mock).mock.calls.length
    await press(button)
    expect((Purchases.purchasePackage as jest.Mock).mock.calls.length).toBe(calls)

    // The purchase lands, the guard lifts, the paywall closes.
    release({})
    await waitFor(() => expect(goBack).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(button.props.disabled).toBe(false))
  })

  it('survives leaving the screen while a purchase is in flight', async () => {
    // A purchase that hangs forever - Apple's sheet abandoned mid-air. The
    // player leaves the paywall; nothing may crash on the way out, and the
    // next paywall they open must start with the button armed, not frozen
    // by the abandoned purchase.
    let release: (value?: unknown) => void = () => {}
    ;(Purchases.purchasePackage as jest.Mock).mockImplementationOnce(
      () => new Promise((resolve) => { release = resolve })
    )
    const first = renderPaywall()
    await waitFor(() => expect(buyButton(first)).toBeTruthy())
    await press(buyButton(first)!)
    await waitFor(() => expect(buyButton(first)!.props.disabled).toBe(true))

    let unmountError: unknown = null
    try {
      first.unmount()
    } catch (e) {
      unmountError = e
    }
    expect(unmountError).toBeNull()

    // Settle the abandoned purchase safely: nothing is listening anymore.
    await act(async () => {
      release({})
    })

    // A fresh paywall starts armed - no frozen state carried across mounts.
    const second = renderPaywall()
    await waitFor(() => expect(buyButton(second)).toBeTruthy())
    expect(buyButton(second)!.props.disabled).toBe(false)
  })

  it('never reports a cancellation to Sentry', async () => {
    const screen = renderPaywall()
    await waitFor(() => expect(buyButton(screen)).toBeTruthy())
    ;(Purchases.purchasePackage as jest.Mock).mockRejectedValueOnce({
      userCancelled: true
    })

    await press(buyButton(screen)!)
    await act(async () => {})
    expect(Alert.alert).not.toHaveBeenCalled()
    expect(captureException).not.toHaveBeenCalled()
    expect(goBack).not.toHaveBeenCalled()
  })
})

describe('the silent sync at startup', () => {
  it('reconciles purchases once at init, without any player-facing trace', async () => {
    // Mounting the paywall starts the provider; the silent reconciliation
    // runs exactly once, asks nothing, shows nothing, and is not the
    // player's restore.
    const screen = renderPaywall()
    await waitFor(() =>
      expect((Purchases.syncPurchases as jest.Mock).mock.calls.length).toBe(1)
    )
    expect(Alert.alert).not.toHaveBeenCalled()
    expect(captureException).not.toHaveBeenCalled()
    expect(screen.toJSON()).not.toBeNull()
  })

  it('reports a failed sync without blocking the app', async () => {
    ;(Purchases.syncPurchases as jest.Mock).mockRejectedValueOnce(
      new Error('network down')
    )
    const screen = renderPaywall()
    await waitFor(() =>
      expect((Purchases.syncPurchases as jest.Mock).mock.calls.length).toBe(1)
    )
    expect(captureException).toHaveBeenCalledTimes(1)
    // The paywall still renders: a failed quiet sync is a report, not a wall.
    expect(screen.toJSON()).not.toBeNull()
  })
})

describe('an offering that exists but carries no packages', () => {
  it('is the same observable recovery, not an empty list', async () => {
    ;(Purchases.getOfferings as jest.Mock).mockResolvedValue({
      current: { availablePackages: [] },
      all: {}
    })
    const screen = renderPaywall()
    await waitFor(() => {
      const retry = screen.UNSAFE_queryAllByProps({
        accessibilityLabel: 'Try again'
      })
      expect(retry.length).toBeGreaterThan(0)
      const plans = screen.UNSAFE_queryAllByProps({
        accessibilityRole: 'radio'
      })
      expect(plans.length).toBe(0)
    })
    // And the retry asks the store again.
    const calls = (Purchases.getOfferings as jest.Mock).mock.calls.length
    await act(async () => {
      screen.UNSAFE_queryAllByProps({ accessibilityLabel: 'Try again' })[0].props.onPress()
    })
    await waitFor(() =>
      expect((Purchases.getOfferings as jest.Mock).mock.calls.length).toBeGreaterThan(calls)
    )
  })
})
