# Payments: external acceptance

Binary criteria. Each line is checked once, in order; the push happens only
when every line before it is checked.

## App Store Connect

- [ ] Subscription group `Leela Pro` exists.
- [ ] `xyz.ghashtag.dharma.pro.monthly` (P1M) created, status **Ready to Submit**.
- [ ] `xyz.ghashtag.dharma.pro.yearly` (P1Y) created, status **Ready to Submit**.

## RevenueCat

- [ ] Both ASC products imported (Import Products, not typed by hand).
- [ ] Both attached to entitlement `pro plan`.
- [ ] Offering `default` built with packages `monthly` and `annual`.
- [ ] `default` is set as **Current**.

## Xcode

- [ ] Synced `.storekit` configuration created from ASC and attached to the
      `leela` scheme's LaunchAction.
- [ ] The hand-written local configuration is NOT the active source of the
      release scheme (one active configuration per scheme).

## TestFlight sandbox

- [ ] Purchase monthly → Apple sheet reads `[Environment: Sandbox]`.
- [ ] Purchase lands → RevenueCat → Customers: sandbox user holds active
      `pro plan`.
- [ ] App grants Pro only after the fresh `CustomerInfo` showed the active
      entitlement (the code path the e2e suite holds).
- [ ] Restore on a second device with the same Sandbox Apple Account returns
      `pro plan`.
- [ ] Cancelling the sheet shows nothing, reports nothing, paywall stays.

## Sentry

- [ ] No error events from `userCancelled` purchases.
- [ ] No error events from the silent `syncPurchases()` at startup.

## Done

Every box checked → push the local commit chain (`660aa8ab` and forward) and
cut the release build.
