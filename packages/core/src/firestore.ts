import type { Firestore } from 'firebase/firestore'

/**
 * The Firestore instance the shared code reads and writes. Each app sets it up
 * its own way (the Mac with an offline IndexedDB cache, the phone with its own)
 * and hands it over once, before anything loads.
 */
let current: Firestore | null = null

export const setFirestore = (db: Firestore) => {
  current = db
}

export const getFirestore = () => {
  if (!current) throw new Error('setFirestore() must be called before using the database')
  return current
}
