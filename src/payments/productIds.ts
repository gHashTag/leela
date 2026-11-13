/**
 * The payment identifiers, in one place.
 *
 * These strings cross four systems — App Store Connect, RevenueCat, the
 * StoreKit testing configuration and this code — and a mismatch anywhere
 * surfaces as an empty paywall in production, the one failure nobody can
 * debug from a log. ASC freezes a product ID when it is saved; RevenueCat
 * requires a 1:1 match with it; the StoreKit config drives local runs. So
 * the values are written here once, and `productIds.test.ts` holds every
 * other copy to this file.
 *
 * When the external setup happens, these are the strings to type into ASC —
 * exactly, with no retyping anywhere else.
 */

export const BUNDLE_ID = 'xyz.ghashtag.dharma'

export const PRODUCT_IDS = {
  monthly: 'xyz.ghashtag.dharma.pro.monthly',
  yearly: 'xyz.ghashtag.dharma.pro.yearly'
} as const

/** The subscription group in ASC and in the StoreKit configuration. */
export const SUBSCRIPTION_GROUP_NAME = 'Leela Pro'

/** The RevenueCat entitlement that is the only key to Pro. */
export const PRO_ENTITLEMENT = 'pro plan'

/** The RevenueCat offering the paywall reads. */
export const OFFERING_IDENTIFIER = 'default'
