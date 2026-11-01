import type { User } from 'firebase/auth'
import { createContext, useContext } from 'react'

/** The signed-in user, for any screen inside the signed-in part of the app */
export const SessionContext = createContext<User | null>(null)

export const useSession = () => {
  const user = useContext(SessionContext)
  if (!user) throw new Error('useSession must be used inside a signed-in screen')
  return user
}
