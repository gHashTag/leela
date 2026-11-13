/**
 * The screenshot harness for the paywall.
 *
 * Registered from `index.js` only when `LEELA_PAYWALL_SHOT` is set in the
 * launch environment (`simctl launch ... LEELA_PAYWALL_SHOT=1`), so the app
 * itself never reaches this file in normal runs. It mounts the real
 * SubscriptionScreen inside the providers it needs, with demo packages from
 * the same RevenueCat context the screen reads — so a screenshot is the
 * screen, not a drawing of it.
 */
import React from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { Text, View } from 'react-native'
import SplashScreen from 'react-native-splash-screen'
import { NavigationContainer, DarkTheme } from '@react-navigation/native'

import { NativeModules } from 'react-native'
import { RevenueCatContext } from './src/providers/RevenueCatProvider'
import { SubscriptionScreen } from './src/screens/SubscriptionScreen'
// Which screen the harness mounts; flipped between captures.
import shotScreen from './shot.screen.json'
import { WelcomeScreen } from './src/screens/WelcomeScreen'
import i18n from './src/i18n'

// Demo plan names: the screen reads `$rc_<tier>.title` per package, keys a
// real RevenueCat offering would name its own way.
i18n.addResourceBundle('en', 'translation', {
  '$rc_monthly': { title: 'One month' },
  '$rc_annual': { title: 'One year' },
  '$rc_halfyear': { title: 'Half a year' }
})

console.log('[leela] SHOT HARNESS MODULE loaded')

const DEMO_PACKAGES = [
  { identifier: '$rc_monthly', product: { priceString: '$2.99' } },
  { identifier: '$rc_annual', product: { priceString: '$19.99' } },
  { identifier: '$rc_halfyear', product: { priceString: '$11.99' } }
]

const value = {
  packages: DEMO_PACKAGES,
  isLoading: false,
  user: { pro: false },
  purchasePackage: async () => {},
  restorePermissions: async () => ({})
}

// `simctl launch … -LEELA_SHOT_SCREEN_WELCOME` photographs the welcome
// screen instead; the default is the paywall.
const LAUNCH_ARGUMENTS =
  NativeModules.PlatformConstants?.launchArguments ?? []
const WELCOME =
  Array.isArray(LAUNCH_ARGUMENTS) && LAUNCH_ARGUMENTS.includes('LEELA_SHOT_SCREEN_WELCOME')

const ShotPaywall = () => {
  React.useEffect(() => {
    SplashScreen.hide()
  }, [])
  console.log('[leela] SHOT HARNESS ACTIVE — screen:', shotScreen.screen)
  return (
    <SafeAreaProvider>
      <NavigationContainer theme={DarkTheme}>
        <RevenueCatContext.Provider value={value}>
          {shotScreen.screen === 'welcome' ? (
            <WelcomeScreen navigation={{ navigate: () => {} }} />
          ) : (
            <SubscriptionScreen />
          )}
        </RevenueCatContext.Provider>
      </NavigationContainer>
    </SafeAreaProvider>
  )
}

export default ShotPaywall
