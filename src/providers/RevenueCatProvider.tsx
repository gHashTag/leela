import { APPLE, GOOGLE, RU_STORE } from '@env'
import React from 'react'
import { createContext, useContext, useEffect, useState } from 'react'
import { Platform } from 'react-native'
import Purchases, { LOG_LEVEL, PurchasesPackage } from 'react-native-purchases'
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

interface RevenueCatProps {
  purchasePackage?: (pack: PurchasesPackage) => Promise<boolean>
  restorePermissions?: () => Promise<CustomerInfo>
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

// Exported so a screenshot harness can hand the screen demo packages.
export const RevenueCatContext = createContext<RevenueCatProps>({
  purchasePackage: async () => false,
  restorePermissions: async () => ({}) as CustomerInfo,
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

  // Purchase a package
  //
  // This used to swallow every failure: a rejected purchase was reported to
  // Sentry and the promise resolved anyway, so SubscriptionScreen's own
  // `catch` was dead code — and its `goBack()` ran after a purchase that had
  // not happened, closing the paywall over a silent failure. The player saw a
  // tap do nothing. The answer is now `true` when the purchase landed and
  // `false` when it was cancelled — the one outcome that is not a failure —
  // and any other rejection is reported here and rethrown, so the screen can
  // speak and stay open.
  const purchasePackage = async (pack: PurchasesPackage): Promise<boolean> => {
    if (RU_STORE) {
      throw new Error('Purchases are not available in this storefront')
    }
    try {
      await Purchases.purchasePackage(pack)
      return true
    } catch (e: any) {
      if (e?.userCancelled) return false
      captureException(e, 'purchasePackage')
      throw e
    }
  }

  // Restore previous purchases
  const restorePermissions = async () => {
    try {
      const customer = await Purchases.restorePurchases()
      return customer ?? {}
    } catch (error) {
      captureException(error, 'restorePermissions')
      return {}
    }
  }

  const value = {
    restorePermissions,
    user,
    packages,
    purchasePackage
  }

  return (
    // @ts-expect-error
    <RevenueCatContext.Provider value={value}>
      {children}
    </RevenueCatContext.Provider>
  )
}
