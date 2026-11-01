import { setFirestore } from '@rumo/core/firestore'
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore'

const env = import.meta.env
const useEmulators = env.VITE_FIREBASE_EMULATORS === 'true'

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY ?? (useEmulators ? 'emulator' : undefined),
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? (useEmulators ? 'demo-rumo' : undefined),
  appId: env.VITE_FIREBASE_APP_ID,
}

export const isFirebaseConfigured = Boolean(config.apiKey && config.projectId)

const init = () => {
  const app = initializeApp(config)
  const auth = getAuth(app)
  // Every read and write goes through a local IndexedDB copy first, so the app
  // works offline and syncs in real time when it's back online
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    ignoreUndefinedProperties: true,
  })

  // the shared code (lists, tasks, live data) reads and writes through this instance
  setFirestore(db)

  if (useEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }

  return { auth, db }
}

export const firebase = isFirebaseConfigured ? init() : null
