import notifee from '@notifee/react-native'
import messaging from '@react-native-firebase/messaging'
import { AppRegistry } from 'react-native'
import { I18nManager } from 'react-native'

import { NativeModules } from 'react-native'

import { name as appName } from './app.json'
import App from './src/AppWithProviders'
import { captureException } from './src/constants'

// The paywall screenshot harness: only reachable when the launch environment
// carries LEELA_PAYWALL_SHOT, so the shipped app never loads it. See
// `shot.paywall.js` and `scripts/shots.sh`.
// The paywall screenshot harness: mounted only while `shot.mode.json` says
// "paywall" — a file Metro bundles, so flipping it and relaunching switches
// the app between the harness and the real thing deterministically. In the
// shipped bundle the file is flipped back to "app" and the harness never
// loads. See `shot.paywall.js` and `scripts/shots.sh`.
const SHOT_MODE =
  require('./shot.mode.json').mode === 'paywall'
    ? require('./shot.paywall').default
    : null

// While the harness is mounted, the push/notification init below is skipped —
// a permission dialog has no place in a picture of the paywall.
import {
  displayNotification,
  notificationActionsHandler
} from './src/utils/notifications'
import { setCategories } from './src/utils/notifications/NotificationHelper'
import './src/i18n'

try {
  I18nManager.allowRTL(false)
} catch (error) {
  captureException(error)
}

if (!SHOT_MODE) {
  setCategories()

  try {
    messaging().setBackgroundMessageHandler(displayNotification)
    messaging().onMessage(displayNotification)
  } catch (error) {
    console.log(
      '[leela] Firebase messaging unavailable in this build:',
      error.message
    )
  }

  notifee.onBackgroundEvent((e) => notificationActionsHandler(e, true))
  notifee.onForegroundEvent((e) => notificationActionsHandler(e, false))
}

AppRegistry.registerComponent(
  appName,
  () => SHOT_MODE || App
)
