import AsyncStorage from '@react-native-async-storage/async-storage'
import { setFirestore } from '@rumo/core/firestore'
import { initializeApp } from 'firebase/app'
import * as FirebaseAuth from 'firebase/auth'
import { connectAuthEmulator, type Auth, type Persistence } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore } from 'firebase/firestore'
import { Platform } from 'react-native'

const env = process.env
const useEmulators = env.EXPO_PUBLIC_FIREBASE_EMULATORS === 'true'
// on a phone, the emulators run on the Mac: set its address on the network here
const emulatorHost = env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST ?? '127.0.0.1'

const config = {
  apiKey: env.EXPO_PUBLIC_FIREBASE_API_KEY ?? (useEmulators ? 'emulator' : undefined),
  authDomain: env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? (useEmulators ? 'demo-rumo' : undefined),
  appId: env.EXPO_PUBLIC_FIREBASE_APP_ID,
}

export const isFirebaseConfigured = Boolean(config.apiKey && config.projectId)

// Only the React Native build of firebase/auth has this; it keeps the session in AsyncStorage
type NativeAuth = { getReactNativePersistence?: (storage: typeof AsyncStorage) => Persistence }

const init = () => {
  const app = initializeApp(config)
  const nativePersistence = (FirebaseAuth as NativeAuth).getReactNativePersistence
  const auth: Auth =
    Platform.OS !== 'web' && nativePersistence
      ? FirebaseAuth.initializeAuth(app, { persistence: nativePersistence(AsyncStorage) })
      : FirebaseAuth.getAuth(app)
  const db = initializeFirestore(app, { ignoreUndefinedProperties: true })

  // the shared code (lists, tasks, live data) reads and writes through this instance
  setFirestore(db)

  if (useEmulators) {
    connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true })
    connectFirestoreEmulator(db, emulatorHost, 8080)
  }

  return { auth, db }
}

export const firebase = isFirebaseConfigured ? init() : null
