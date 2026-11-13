import auth from '@react-native-firebase/auth'
import firestore from '@react-native-firebase/firestore'
import messaging from '@react-native-firebase/messaging'
import { makeAutoObservable } from 'mobx'
import { makePersistable } from 'mobx-persist-store'

import { captureException } from '../constants'
import { storageAdapter } from './storageAdapter'

export const MessagingStore = makeAutoObservable({
  path: ''
})

makePersistable(MessagingStore, {
  name: 'MessagingStore',
  properties: ['path'],
  storage: storageAdapter
})

const fetchBusinesses = () => {
  const requestUserPermission = async () => {
    // Same dev-only wait as `dailyQuotePush`: without it the permission sheet
    // lands on the welcome screen seconds after first launch, on top of the
    // screen a developer or a screenshot is looking at. Production is
    // untouched.
    if (__DEV__ && !process.env.JEST_WORKER_ID) {
      await new Promise((resolve) => setTimeout(resolve, 60_000))
    }
    const authStatus = await messaging().requestPermission()
    const enabled =
      authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
      authStatus === messaging.AuthorizationStatus.PROVISIONAL

    if (enabled) {
      messaging()
        .getToken()
        .then((token) => {
          return saveTokenToDatabase(token)
        })

      return messaging().onTokenRefresh((token) => {
        saveTokenToDatabase(token)
      })
    }
  }
  requestUserPermission()
}

const saveTokenToDatabase = async (token: string) => {
  const userUid = auth().currentUser?.uid
  try {
    if (userUid) {
      await firestore()
        .collection('Profiles')
        .doc(userUid)
        .update({
          tokens: firestore.FieldValue.arrayUnion(token)
        })
    }
  } catch (e) {
    captureException(e, 'saveTokenToDatabase')
  }
}

const delTokenOnSignOut = async () => {
  const userUid = auth().currentUser?.uid
  try {
    const token = await messaging().getToken()
    await firestore()
      .collection('Profiles')
      .doc(userUid)
      .update({
        tokens: firestore.FieldValue.arrayRemove(token)
      })
  } catch (error) {
    captureException(error, 'delTokenOnSignOut')
  }
}

export { saveTokenToDatabase, fetchBusinesses, delTokenOnSignOut }
