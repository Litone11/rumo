import { onAuthStateChanged, type User } from 'firebase/auth'
import { useEffect, useState } from 'react'
import { firebase } from '../lib/firebase'

/** The signed-in user, null when signed out, undefined while Firebase restores the session. */
export function useAuth() {
  const [user, setUser] = useState<User | null | undefined>(firebase ? undefined : null)

  useEffect(() => {
    if (!firebase) return
    return onAuthStateChanged(firebase.auth, setUser)
  }, [])

  return user
}
