import { createContext, useContext } from 'react'
import type { Lists } from './lists'

/** The user's areas and projects, plus each task's colour, for any component that needs them */
export const ListsContext = createContext<Lists | null>(null)

export const useLists = () => {
  const lists = useContext(ListsContext)
  if (!lists) throw new Error('useLists must be used inside <ListsContext.Provider>')
  return lists
}
