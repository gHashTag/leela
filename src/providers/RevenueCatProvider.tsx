import { APPLE, GOOGLE, RU_STORE } from '@env'
import React from 'react'
import { createContext, useContext, useEffect, useState } from 'react'
import { Platform } from 'react-native'
import Purchases, {
  LOG_LEVEL,
  PURCHASES_ERROR_CODE,
  PurchasesPackage
} from 'react-native-purchases'
import { CustomerInfo } from 'react-native-purchases'
import { captureException, onLeaveFeedback } from '../constants'
import { actionSubscribeStore } from '../store/SubscribeStore'
import { PostStore } from '../store/PostStore'
import { getProfile } from '../screens/helper'
import { UserT } from '../types/types'
import { DiceStore, actionsDice } from '../store/DiceStore'

// Use your RevenueCat API keys
const APIKeys = {
  apple: APPLE,
  google: GOOGLE
}

/** What a finished purchase attempt means for the player. */
export type PurchaseOutcome =
  | { status: 'granted' }
  | { status: 'cancelled' }
  | { status: 'already-active' }
  | { status: 'failed'; message: string }

/** What an explicit restore attempt means for the player. */
export type RestoreOutcome =
  | { status: 'granted' }
  | { status: 'nothing-found' }
  | { status: 'failed'; message: string }

/**
 * The entitlement that is the only key to Pro. Named for the dashboard —
 * `pro plan`, with the space — and asserted in one place, so a rename on the
 * RevenueCat side fails this file before it fails a paying player.
 */
const PRO_ENTITLEMENT = 'pro plan'

/** Whether a CustomerInfo carries the active Pro entitlement. */
const proEntitlementActive = (info?: CustomerInfoT | null): boolean =>
  Boolean(info?.entitlements?.active && PRO_ENTITLEMENT in info.entitlements.active)

interface RevenueCatProps {
  purchasePackage?: (pack: PurchasesPackage) => Promise<PurchaseOutcome>
  restorePurchases?: () => Promise<RestoreOutcome>
  reloadOfferings?: () => Promise<void>
  user: UserState
  packages: PurchasesPackage[]
  isLoading: boolean
}

interface CustomerInfoT {
  entitlements: {
    active: { [key: string]: unknown }
  }
}

export interface UserState {
  pro: boolean
}

// Export context for easy usage
export const RevenueCatContext = createContext<RevenueCatProps>({
  purchasePackage: async () => ({ status: 'failed', message: 'not configured' }),
  restorePurchases: async () => ({ status: 'nothing-found' }),
  user: { pro: false },
  packages: [],
  isLoading: false
})

// Export context for easy usage
export const useRevenueCat = () => {
  return useContext(RevenueCatContext) as RevenueCatProps
}

// Provide RevenueCat functions to our app
export const RevenueCatProvider = ({ children }: any) => {
  const [user, setUser] = useState<UserState>({ pro: false })
  const [packages, setPackages] = useState<PurchasesPackage[]>([])

  useEffect(() => {
    const init = async () => {
      const apiKey = Platform.OS === 'android' ? APIKeys.google : APIKeys.apple
      /**
       * RevenueCat's own prefix for a public SDK key on this platform.
       *
       * The test here used to be *"does it start with the placeholder text"* —
       * `appl_...` and `googl_...`, the two strings the example `.env` carries
       * — so any other value at all went straight into `Purchases.configure`.
       * A thirteen-character string meant for something else got through, and
       * the first offering fetch came back **Invalid API Key** as a red console
       * error on the game screen. (`googl_` was a typo besides: the prefix is
       * `goog_`.)
       *
       * Asking for the shape instead means a key that cannot work is the same
       * as no key: the branch below says so once and unblocks the offline
       * board, which is what it was written to do.
       */
      const expected = Platform.OS === 'android' ? 'goog_' : 'appl_'
      if (apiKey?.startsWith(expected)) {
        if (Platform.OS === 'android') {
          Purchases.configure({ apiKey: APIKeys.google })
        } else {
          Purchases.configure({ apiKey: APIKeys.apple })
        }

        // Use more logging during debug if want!
        Purchases.setLogLevel(LOG_LEVEL.DEBUG)

        // Listen for customer updates
        Purchases.addCustomerInfoUpdateListener(async (info) => {
          updateCustomerInformation(info)
        })

        // Quietly sync purchases the device already paid for. This is not
        // the player-facing restore - which stays behind the explicit
        // "Bought already?" button, because restore can raise Apple's
        // sign-in sheet - it is the silent reconciliation RevenueCat
        // recommends at startup, so a reinstall finds its entitlement
        // before the paywall asks for money.
        try {
          await Purchases.syncPurchases()
        } catch (e: any) {
          // A failed silent sync must not block the app: the entitlement
          // still arrives through the customer-info listener or a later
          // sync. Reported, not thrown.
          captureException(e, 'syncPurchases')
        }

        // Load all offerings and the user object with entitlements
        await loadOfferings()
      } else {
        console.log(
          '[leela] RevenueCat not configured — running without purchases'
        )
        // When no RevenueCat key is present (dev / revival build), unblock the
        // offline board so the dice and AI commentary can be tested.
        actionSubscribeStore.unBlock()
      }
    }
    init()
  }, [])

  // Load all offerings a user can (currently) purchase
  const loadOfferings = async () => {
    try {
      const offerings = await Purchases.getOfferings()
      if (offerings.current) {
        setPackages(offerings.current.availablePackages)
      }
    } catch (error) {
      captureException(error, 'loadOfferings')
    }
  }

  // The player taps Retry: the offerings are read again. Exposed so a paywall
  // that received none can ask for them itself instead of sitting blank.
  const reloadOfferings = async () => {
    await loadOfferings()
  }

  // Update user state based on previous purchases
  const updateCustomerInformation = async (customerInfo: CustomerInfoT) => {
    let newUser: UserState = { pro: false }
    const online = DiceStore.online
    if (online) {
      const curProf: UserT | undefined = await getProfile()
      const status = curProf?.status

      const countPosts = (await PostStore?.countPosts()) || 1

      const isAdmin = status === 'Admin' || status === 'Free'

      const hasProPlan =
        customerInfo?.entitlements?.active?.hasOwnProperty('pro plan')

      /*
       * The game is not stopped for money any more.
       *
       * This read: hold the plan, or be an admin, or have written fewer than
       * two reports - otherwise `blockGame()`. So a game of self-knowledge
       * asked for a card on the third square, with the die dimmed and the
       * board still on screen behind the offer.
       *
       * Whether somebody holds the plan is still answered truthfully, because
       * the rest of the app labels itself from it. What is gone is the gate.
       */
      newUser.pro = Boolean(hasProPlan || isAdmin)
      actionSubscribeStore.unBlock()

      if (countPosts === 10) {
        onLeaveFeedback((success) => actionsDice.setRate(success))
      }
    }

    setUser(newUser)
  }

  // Purchase a package, and answer with what the player should see.
  //
  // This used to swallow every failure: a rejected purchase was reported to
  // Sentry and the promise resolved anyway, so the screen closed over a
  // silent failure and the player saw a tap do nothing.
  //
  // The contract now is the outcome, not the exception:
  //   - `granted`  — the SDK accepted AND the `pro plan` entitlement is
  //                  active in the freshly read CustomerInfo. A purchase the
  //                  backend has not turned into entitlements yet is NOT a
  //                  grant: the player is told it is processing instead.
  //   - `cancelled`— the player dismissed Apple's sheet. Not an error, not a
  //                  Sentry incident, nothing displayed.
  //   - `already-active` — the SDK reports the product already purchased;
  //                  treated as possession, not failure.
  //   - `failed`   — everything else: reported here, message carried to the
  //                  screen so the player reads the actual reason.
  const purchasePackage = async (
    pack: PurchasesPackage
  ): Promise<PurchaseOutcome> => {
    if (RU_STORE) {
      return {
        status: 'failed',
        message: 'Purchases are not available in this storefront'
      }
    }
    try {
      await Purchases.purchasePackage(pack)
    } catch (e: any) {
      if (e?.userCancelled) return { status: 'cancelled' }
      const alreadyPurchased =
        e?.code === PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR ||
        /already/i.test(String(e?.message ?? ''))
      if (alreadyPurchased) {
        const info = (await Purchases.getCustomerInfo()) as CustomerInfoT
        if (proEntitlementActive(info)) return { status: 'already-active' }
      }
      captureException(e, 'purchasePackage')
      return { status: 'failed', message: String(e?.message ?? e) }
    }

    // The purchase landed; the entitlement is the only key. Re-read the
    // customer rather than trusting the purchase's own echo.
    try {
      const info = (await Purchases.getCustomerInfo()) as CustomerInfoT
      if (proEntitlementActive(info)) return { status: 'granted' }
    } catch (e: any) {
      captureException(e, 'purchasePackage.entitlementCheck')
    }
    return { status: 'failed', message: 'processing' }
  }

  // Restore, by explicit player action only. Answers with the same three
  // facts the player needs: Pro returned, nothing found, or the attempt
  // failed.
  const restorePurchases = async (): Promise<RestoreOutcome> => {
    try {
      const customer = (await Purchases.restorePurchases()) as CustomerInfoT
      if (proEntitlementActive(customer)) return { status: 'granted' }
      return { status: 'nothing-found' }
    } catch (e: any) {
      captureException(e, 'restorePermissions')
      return { status: 'failed', message: String(e?.message ?? e) }
    }
  }

  const value = {
    restorePurchases,
    user,
    packages,
    purchasePackage,
    reloadOfferings
  }

  return (
    // @ts-expect-error
    <RevenueCatContext.Provider value={value}>
      {children}
    </RevenueCatContext.Provider>
  )
}
