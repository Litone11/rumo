import type { useLibrary } from '@rumo/core/useLibrary'
import { createContext, useContext } from 'react'

/** Everything the signed-in user has, live: what useLibrary returns */
export type Library = ReturnType<typeof useLibrary>

/** One live library for every screen, so pushing a list doesn't open new listeners */
export const LibraryContext = createContext<{ library: Library; today: Date } | null>(null)

export const useShared = () => {
  const shared = useContext(LibraryContext)
  if (!shared) throw new Error('useShared must be used inside the signed-in app')
  return shared
}
