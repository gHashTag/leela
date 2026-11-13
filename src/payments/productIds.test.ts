import { existsSync, readFileSync } from 'fs'
import { join } from 'path'

import {
  BUNDLE_ID,
  PRODUCT_IDS,
  SUBSCRIPTION_GROUP_NAME
} from './productIds'

/**
 * The code, the StoreKit configuration and (later) App Store Connect must
 * name the same products with the same strings.
 *
 * This test reads the `.storekit` file itself — the JSON Xcode parses for
 * every local purchase run — and holds its subscription group against
 * `productIds.ts`. A product ID retyped differently in the config, a period
 * dropped, or a group renamed fails here, before it fails as an empty
 * paywall on a device.
 *
 * The file lives next to the Xcode project, outside `src/`: the path is
 * resolved by walking up, the way the sibling `leela` checkout is found in
 * `src/theme/theme.test.ts`, so the test survives the repository moving.
 */

const storekitPath = ((): string => {
  let dir = __dirname
  while (dir !== join(dir, '..')) {
    const candidate = join(dir, 'ios', 'storekit', 'leela.storekit')
    if (existsSync(candidate)) return candidate
    dir = join(dir, '..')
  }
  throw new Error('ios/storekit/leela.storekit not found above this test')
})()

const config = JSON.parse(readFileSync(storekitPath, 'utf8'))

const subscriptions: ReadonlyArray<Record<string, unknown>> =
  config.subscriptionGroups?.[0]?.subscriptions ?? []

describe('the StoreKit configuration against the code', () => {
  it('exists on disk', () => {
    expect(existsSync(storekitPath)).toBe(true)
  })

  it('carries the subscription group the app names', () => {
    const group = config.subscriptionGroups?.[0]
    expect(group?.name).toBe(SUBSCRIPTION_GROUP_NAME)
  })

  it('defines exactly the product IDs the code knows', () => {
    const ids = subscriptions.map((sub) => sub.productID)
    expect(ids).toContain(PRODUCT_IDS.monthly)
    expect(ids).toContain(PRODUCT_IDS.yearly)
    expect(subscriptions.length).toBe(2)
  })

  it('makes both products recurring in the documented periods', () => {
    const byId = new Map(subscriptions.map((sub) => [sub.productID, sub]))
    expect(byId.get(PRODUCT_IDS.monthly)?.recurringSubscriptionPeriod).toBe('P1M')
    expect(byId.get(PRODUCT_IDS.yearly)?.recurringSubscriptionPeriod).toBe('P1Y')
    for (const sub of subscriptions) {
      expect(sub.type).toBe('RecurringSubscription')
    }
  })

  it('gives every subscription a localisation a player can read', () => {
    for (const sub of subscriptions) {
      const localizations = sub.localizations as ReadonlyArray<{
        displayName?: string
        description?: string
        locale?: string
      }>
      expect(localizations.length).toBeGreaterThan(0)
      for (const loc of localizations) {
        expect(loc.displayName?.length ?? 0).toBeGreaterThan(0)
        expect(loc.description?.length ?? 0).toBeGreaterThan(0)
        expect(loc.locale?.length ?? 0).toBeGreaterThan(0)
      }
    }
  })

  it('does not include products from another application', () => {
    for (const sub of subscriptions) {
      expect(String(sub.productID)).toContain(BUNDLE_ID)
    }
  })
})
