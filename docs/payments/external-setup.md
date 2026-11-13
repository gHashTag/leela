# Payments: external setup checklist

Everything that has to be true outside this repository before the paywall
works in TestFlight or production. The identifiers below are the **single
source of truth** — also written in `src/payments/productIds.ts` and held
against `ios/storekit/leela.storekit` by `src/payments/productIds.test.ts`.
Type them exactly; ASC freezes a product ID when it is saved, and a typo
there is the most expensive mistake on this list.

## Copy for the operator

```text
ASC subscription group name: Leela Pro
ASC monthly product ID:      xyz.ghashtag.dharma.pro.monthly
ASC yearly product ID:       xyz.ghashtag.dharma.pro.yearly
RevenueCat entitlement:      pro plan
RevenueCat offering:         default
RevenueCat package IDs:      monthly, annual
```

**Do not create products by hand in RevenueCat before the ASC products
exist.** Use RevenueCat's **Import Products** — it reads the ASC products
by their exact IDs and guarantees the 1:1 mapping this setup depends on.
A product ID typed differently in either system surfaces as an empty
paywall in production.

## Immutable identifiers

| What | Value |
|---|---|
| Bundle ID | `xyz.ghashtag.dharma` |
| Product: monthly | `xyz.ghashtag.dharma.pro.monthly` (P1M) |
| Product: yearly | `xyz.ghashtag.dharma.pro.yearly` (P1Y) |
| Subscription group | `Leela Pro` |
| RevenueCat entitlement | `pro plan` |
| RevenueCat offering | `default` |
| RevenueCat package identifiers | `monthly`, `annual` |

## Required agreements and statuses

- [ ] Paid Applications Agreement signed.
- [ ] Banking and tax information complete in ASC.
- [ ] Both products **Ready to Submit** (they reach this state with the
      metadata filled: display name, description, review screenshot).

## Sequence

1. **App Store Connect.** Create the two auto-renewable subscriptions in the
   group `Leela Pro`, with the product IDs above. Wait for
   **Ready to Submit** on both.
2. **RevenueCat.** Connect the App Store app; import both products by their
   exact IDs; create entitlement `pro plan` and attach both products;
   build offering `default` with packages `monthly` and `annual`; set it as
   **Current**. Without a Current offering the paywall renders its recovery
   state — «Plans are temporarily unavailable» with a retry button — by
   design.
3. **Synced StoreKit configuration.** In Xcode: File → New → File →
   StoreKit Configuration File → **Sync** this app's purchases from ASC.
   Replace `ios/storekit/leela.storekit` in the scheme with the synced file.
   Keep one active configuration per scheme — do not commit two competing
   configs. The local (hand-written) file may stay as `leela.local.storekit`
   for ASC-less development only, wired into nothing.
4. **TestFlight sandbox run.** Install the build, sign in with a Sandbox
   Apple Account, buy monthly. The Apple sheet must read
   `[Environment: Sandbox]`. Check RevenueCat → Customers: the sandbox
   customer holds an active `pro plan`. Then Restore on a second device.
5. **Only after all of the above is green:** push the local commit chain and
   cut the release build.

## Manual StoreKit QA (local run, before any external setup)

Run the app from Xcode with the `leela` scheme — the StoreKit configuration
is attached in the scheme's LaunchAction.

- [ ] Paywall shows both packages (monthly, yearly) with prices.
- [ ] Buy monthly → local StoreKit dialog → purchase → `granted`, Pro on.
- [ ] Buy yearly → `granted`.
- [ ] Cancel the dialog at the sheet → nothing happens: no alert, no Sentry,
      paywall stays where it was.
- [ ] Buy the already-active product → «You already have Pro.»
- [ ] Restore with an active subscription → «restored», paywall closes.
- [ ] Restore with no purchases → «No active purchases were found» — a
      sentence, not an error.
- [ ] Turn the network off / kill the process mid-purchase → the app does not
      hang, does not grant Pro without an entitlement, and the Buy button is
      usable again on the next launch.

## Done

The purchase is production-ready when all of the boxes above are checked and
the automated suite (`src/screens/SubscriptionScreen/purchase.e2e.test.tsx`,
`src/payments/productIds.test.ts`) is green.
